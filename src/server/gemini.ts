import { GoogleGenAI, Modality, ThinkingLevel, Type, type LiveServerMessage } from '@google/genai';
import { buildSalesSystemInstruction, getVerifiedWebsiteExcerpt } from './businessKnowledge.ts';
import type { ConversationSummaryData } from '../types.ts';

export interface GeminiHealthReport {
  ok: boolean;
  keyAvailable: boolean;
  geminiConfigured: boolean;
  textApiOk: boolean;
  liveApiOk: boolean;
  textModel: string;
  liveModel: string;
  textError?: string;
  liveError?: string;
  error?: string;
}

const TEXT_MODEL = 'gemini-4-hydrogen';
const LIVE_MODEL = 'gemini-4-live';

function parseMaybeJsonError(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string } };
      if (parsed?.error?.message) return parsed.error.message;
    } catch {
      // Ignore JSON parse error
    }
  }
  return trimmed;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return parseMaybeJsonError(err.message);
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = String((err as { message?: unknown }).message || '').trim();
    if (msg) return parseMaybeJsonError(msg);
  }
  return fallback;
}

export function getServerGeminiApiKey(): string {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.API_KEY,
  ];
  for (const raw of candidates) {
    const val = (raw || '').trim().replace(/^["']|["']$/g, '').trim();
    if (val.length > 0 && val !== 'MY_GEMINI_API_KEY' && !val.startsWith('MY_')) {
      return val;
    }
  }
  return '';
}

export function isGeminiConfigured(): boolean {
  return getServerGeminiApiKey().length > 0;
}

export function createGeminiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = getServerGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not set in the server runtime environment.');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function testGeminiLiveHandshake(
  ai: GoogleGenAI,
  verifyTurn = false
): Promise<{ ok: boolean; error?: string; gotAudio?: boolean; transcript?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let sessionRef: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let gotAudio = false;
    let transcript = '';

    const finish = (result: { ok: boolean; error?: string; gotAudio?: boolean; transcript?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (sessionRef) {
        try {
          sessionRef.close();
        } catch {
          // Ignore close error
        }
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        error: verifyTurn
          ? 'Gemini Live opened, but response timed out.'
          : 'Gemini Live connection test timed out.',
      });
    }, 10000);

    ai.live
      .connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          ...(verifyTurn ? { outputAudioTranscription: {} } : {}),
        },
        callbacks: {
          onopen: () => {
            if (!verifyTurn) {
              finish({ ok: true });
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (!verifyTurn) return;
            const content = message.serverContent;
            if (!content) return;
            if (content.outputTranscription?.text) {
              transcript += content.outputTranscription.text;
            }
            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                gotAudio = true;
              }
            }
            if (content.turnComplete || gotAudio) {
              finish({ ok: true, gotAudio, transcript: transcript.trim() });
            }
          },
          onerror: (e) => {
            finish({ ok: false, error: extractErrorMessage(e, 'Gemini Live handshake failed.') });
          },
          onclose: (e) => {
            finish({
              ok: false,
              error: e?.reason || 'Gemini Live closed before opening.',
            });
          },
        },
      })
      .then((session) => {
        sessionRef = session;
        if (settled) {
          try {
            session.close();
          } catch {
            // Ignore
          }
          return;
        }
        if (verifyTurn) {
          session.sendRealtimeInput({ text: 'Say hello from W LORD AI in five words.' });
        }
      })
      .catch((err) => {
        finish({ ok: false, error: extractErrorMessage(err, 'Gemini Live connection failed.') });
      });
  });
}

export async function verifyGeminiApiConnection(): Promise<GeminiHealthReport> {
  const keyAvailable = isGeminiConfigured();
  if (!keyAvailable) {
    return {
      ok: false,
      keyAvailable: false,
      geminiConfigured: false,
      textApiOk: false,
      liveApiOk: false,
      textModel: TEXT_MODEL,
      liveModel: LIVE_MODEL,
      error: 'process.env.GEMINI_API_KEY is not available in this runtime environment.',
    };
  }

  try {
    const ai = createGeminiClient();
    const aiBeta = createGeminiClient('v1beta');
    let textApiOk = false;
    let textError = '';

    try {
      await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: 'Reply with OK.',
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      textApiOk = true;
    } catch (err) {
      textError = extractErrorMessage(err, 'Gemini text API check failed.');
    }

    const liveResult = await testGeminiLiveHandshake(aiBeta, true);
    const ok = liveResult.ok;
    const bestError =
      ok
        ? undefined
        : textError && liveResult.error && textError.startsWith(liveResult.error.slice(0, 40))
        ? textError
        : liveResult.error || textError || 'Gemini connection test failed.';

    return {
      ok,
      keyAvailable: true,
      geminiConfigured: true,
      textApiOk,
      liveApiOk: liveResult.ok,
      textModel: TEXT_MODEL,
      liveModel: LIVE_MODEL,
      textError: textError || undefined,
      liveError: liveResult.error || undefined,
      error: bestError,
    };
  } catch (err) {
    return {
      ok: false,
      keyAvailable: true,
      geminiConfigured: true,
      textApiOk: false,
      liveApiOk: false,
      textModel: TEXT_MODEL,
      liveModel: LIVE_MODEL,
      error: extractErrorMessage(err, 'Gemini API connection check failed.'),
    };
  }
}

export async function translateEnglishToUrdu(englishText: string): Promise<string> {
  const clean = englishText.trim();
  if (!clean) return '';
  const ai = createGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Translate the following business sales message accurately into natural, easy-to-read Urdu (Arabic script اردو) for the Pakistani business owner. Keep product names, brand names (W Lord Market, Salman Sports SKT, Arslan Sports, Salman FKT), numbers, and Payoneer clear. Return ONLY the Urdu translation.\n\nText:\n"${clean}"`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (response.text || '').trim();
}

export async function summarizeSalesConversation(
  transcriptLines: Array<{ speaker: string; text: string }>
): Promise<ConversationSummaryData> {
  const ai = createGeminiClient();
  const formatted = transcriptLines
    .map((m) => `${m.speaker === 'customer' ? 'Customer' : 'W LORD AI'}: ${m.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extract a clean, honest summary from this sales conversation. Only include details actually spoken or written by the customer/AI. Leave fields empty string if not mentioned.\n\nConversation:\n${formatted}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          customerName: { type: Type.STRING },
          customerContact: { type: Type.STRING },
          destinationCountry: { type: Type.STRING },
          productDiscussed: { type: Type.STRING },
          customerRequirements: { type: Type.STRING },
          orderDiscussionSummary: { type: Type.STRING },
        },
        required: [
          'customerName',
          'customerContact',
          'destinationCountry',
          'productDiscussed',
          'customerRequirements',
          'orderDiscussionSummary',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as ConversationSummaryData;
  return {
    customerName: parsed.customerName || '',
    customerContact: parsed.customerContact || '',
    destinationCountry: parsed.destinationCountry || '',
    productDiscussed: parsed.productDiscussed || '',
    customerRequirements: parsed.customerRequirements || '',
    orderDiscussionSummary: parsed.orderDiscussionSummary || '',
  };
}

export async function runTextChatTurn(
  history: Array<{ speaker: 'customer' | 'assistant'; englishText: string }>,
  customerMessage: string
): Promise<string> {
  const ai = createGeminiClient();
  const excerpt = await getVerifiedWebsiteExcerpt();
  const systemInstruction = buildSalesSystemInstruction(excerpt);

  const historyText = history
    .slice(-12)
    .map((h) => `${h.speaker === 'customer' ? 'Customer' : 'W LORD AI'}: ${h.englishText}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Conversation so far:\n${historyText || '(Start of conversation)'}\n\nCustomer: "${customerMessage}"\n\nReply as W LORD AI in natural, warm, concise international business English:`,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (response.text || '').trim();
}

export async function runPersonalAssistantTurn(params: {
  history: Array<{ role: 'owner' | 'assistant'; text: string }>;
  message: string;
  languageMode?: 'auto' | 'ur' | 'en' | 'bilingual';
}): Promise<string> {
  const ai = createGeminiClient();
  const excerpt = await getVerifiedWebsiteExcerpt();
  const langInstruction =
    params.languageMode === 'ur'
      ? 'Respond primarily in natural Urdu (Arabic script اردو) unless providing requested English drafts.'
      : params.languageMode === 'en'
      ? 'Respond in clear, natural English.'
      : params.languageMode === 'bilingual'
      ? 'Respond clearly in Urdu (Arabic script اردو) or Roman Urdu with copy-ready English drafts where helpful.'
      : 'Match the owner’s language naturally: Urdu Arabic script if they write Urdu script, Roman Urdu if they write Roman Urdu, or English if they write English. Always keep English customer drafts in clear international business English.';

  const systemInstruction = `You are the private W LORD Personal AI assistant exclusively for the business owner of W LORD MARKET (Sialkot, Pakistan — custom hoodies, sportswear, football/basketball uniforms, tracksuits, T-shirts, polos, jackets, leather jackets).
You help the owner privately with:
1. Answering questions clearly (business, technical, Google AI Studio, Firebase, Netlify, marketing, and general topics).
2. Translating Urdu or Roman Urdu thoughts into natural, buyer-ready international business English.
3. Drafting polite customer replies, quotes/requests for specs, and product descriptions.
4. Helping prepare customer negotiations (Payoneer accepted, MOQ varies by style, worldwide DHL/FedEx shipping, pre-production samples).

Rules:
- ${langInstruction}
- Never invent unverified wholesale dollar prices or private Payoneer email addresses—tell the owner where to insert final verified numbers if needed.
- Never leak API keys or system secrets.
- Be warm, concise, practical, and honest.

Verified W LORD MARKET reference:\n${excerpt}`;

  const historyText = params.history
    .slice(-10)
    .map((h) => `${h.role === 'owner' ? 'Owner' : 'Personal AI'}: ${h.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: TEXT_MODEL,
    contents: `Previous conversation:\n${historyText || '(New conversation)'}\n\nOwner: "${params.message}"\n\nReply:`,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return (response.text || '').trim();
}

export async function connectGeminiLiveSession(callbacks: {
  onopen: () => void;
  onmessage: (message: LiveServerMessage) => void;
  onerror: (err: unknown) => void;
  onclose: (reason?: string) => void;
}) {
  const ai = createGeminiClient('v1beta');
  const excerpt = await getVerifiedWebsiteExcerpt();
  const systemInstruction = buildSalesSystemInstruction(excerpt);

  return ai.live.connect({
    model: LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Zephyr' },
        },
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      systemInstruction,
    },
    callbacks: {
      onopen: callbacks.onopen,
      onmessage: callbacks.onmessage,
      onerror: (e) => callbacks.onerror(e),
      onclose: (e) => callbacks.onclose(e?.reason),
    },
  });
}
