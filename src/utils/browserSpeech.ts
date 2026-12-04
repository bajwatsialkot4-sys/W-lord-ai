export type OnDeviceSpeechAvailability =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported';

export interface BrowserVoiceCapabilities {
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  onDeviceApiSupported: boolean;
  recognitionConstructor: SpeechRecognitionCtor | null;
}

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  processLocally?: boolean;
  onstart: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = (new () => BrowserSpeechRecognition) & {
  available?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<string>;
  install?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<boolean>;
};

export interface VoiceCatalogAnalysis {
  englishVoices: SpeechSynthesisVoice[];
  recommendedVoice: SpeechSynthesisVoice | null;
  hasSuitableFemaleVoice: boolean;
  hasLocalEnglishVoice: boolean;
  selectedVoiceIsFemale: boolean;
  selectedVoiceIsLocal: boolean;
}

export interface SpeakOptions {
  voiceURI?: string | null;
  preferLocal?: boolean;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onChunkStart?: (chunkText: string) => void;
  onEnd?: () => void;
  onError?: () => void;
}

const FEMALE_NAME_HINTS =
  /\b(jenny|aria|ava|michelle|samantha|allison|zoe|victoria|nicky|karen|serena|sonia|libby|natasha|tessa|emma|joanna|salli|kimberly|kendra|ivy|claire|fiona|kate|moira|susan|zira|hazel|heera|raveena|female|woman)\b/i;

const KNOWN_US_FEMALE_HINTS =
  /\b(google us english|microsoft (jenny|aria|ava|michelle|ana|zira)|samantha|allison|ava|zoe|nicky|victoria|joanna|salli|kimberly|kendra|ivy|susan)\b/i;

const MALE_NAME_HINTS =
  /\b(male|man|daniel|guy|ryan|alex|fred|david|mark|george|james|thomas|matthew|joey|justin|brian|arthur|oliver|rishi|aaron|reed|rocko|grandpa|junior)\b/i;

const ROBOTIC_VOICE_HINTS =
  /\b(espeak|compact|eloquence|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|organ|trinoids|whisper|zarvox)\b/i;

export function detectBrowserVoiceCapabilities(): BrowserVoiceCapabilities {
  if (typeof window === 'undefined') {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
      onDeviceApiSupported: false,
      recognitionConstructor: null,
    };
  }

  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const ctor = win.SpeechRecognition || win.webkitSpeechRecognition || null;
  const ttsSupported =
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  return {
    speechRecognitionSupported: Boolean(ctor),
    speechSynthesisSupported: ttsSupported,
    onDeviceApiSupported: Boolean(ctor && typeof ctor.available === 'function'),
    recognitionConstructor: ctor,
  };
}

export async function checkOnDeviceEnglishAvailability(): Promise<OnDeviceSpeechAvailability> {
  const caps = detectBrowserVoiceCapabilities();
  if (!caps.recognitionConstructor || typeof caps.recognitionConstructor.available !== 'function') {
    return 'unsupported';
  }
  try {
    const status = await caps.recognitionConstructor.available({
      langs: ['en-US'],
      processLocally: true,
    });
    if (
      status === 'available' ||
      status === 'downloadable' ||
      status === 'downloading' ||
      status === 'unavailable'
    ) {
      return status;
    }
    return 'unavailable';
  } catch {
    return 'unsupported';
  }
}

export async function installOnDeviceEnglishPack(): Promise<boolean> {
  const caps = detectBrowserVoiceCapabilities();
  if (!caps.recognitionConstructor || typeof caps.recognitionConstructor.install !== 'function') {
    return false;
  }
  try {
    return await caps.recognitionConstructor.install({
      langs: ['en-US'],
      processLocally: true,
    });
  } catch {
    return false;
  }
}

export function isLikelyFemaleVoice(voice: SpeechSynthesisVoice): boolean {
  if (MALE_NAME_HINTS.test(voice.name)) return false;
  return FEMALE_NAME_HINTS.test(voice.name) || /google us english/i.test(voice.name);
}

export function scoreFemaleEnglishVoice(
  voice: SpeechSynthesisVoice,
  preferLocal = false
): number {
  let score = 0;
  const name = voice.name || '';
  const lang = (voice.lang || '').toLowerCase();

  if (!/^en([-_]|$)/i.test(lang)) return -1000;

  if (ROBOTIC_VOICE_HINTS.test(name)) score -= 80;
  if (MALE_NAME_HINTS.test(name)) score -= 120;

  // Prefer warm American English female voices first, then UK/AU/CA female voices
  if (KNOWN_US_FEMALE_HINTS.test(name)) score += 95;
  else if (FEMALE_NAME_HINTS.test(name)) score += 70;

  if (/natural|neural|online/i.test(name) && !MALE_NAME_HINTS.test(name)) score += 28;
  if (/^en[-_]us$/i.test(lang)) score += 30;
  else if (/^en[-_](gb|ca|au)$/i.test(lang)) score += 16;
  else score += 6;

  // Prefer installed local voices when offline or when local voices are high quality
  if (voice.localService) {
    score += preferLocal ? 85 : 14;
  } else if (preferLocal) {
    score -= 60;
  }

  if (voice.default && !MALE_NAME_HINTS.test(name)) score += 4;
  return score;
}

export function selectNaturalFemaleEnglishVoice(
  voices: SpeechSynthesisVoice[],
  options?: { preferredVoiceURI?: string | null; preferLocal?: boolean }
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const preferLocal = Boolean(options?.preferLocal);
  const englishVoices = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  if (options?.preferredVoiceURI) {
    const manual = pool.find((v) => v.voiceURI === options.preferredVoiceURI);
    if (manual && (!preferLocal || manual.localService)) {
      return manual;
    }
  }

  const ranked = [...pool].sort(
    (a, b) => scoreFemaleEnglishVoice(b, preferLocal) - scoreFemaleEnglishVoice(a, preferLocal)
  );
  return ranked[0] || null;
}

export function analyzeAvailableVoices(
  voices: SpeechSynthesisVoice[],
  options?: { preferredVoiceURI?: string | null; preferLocal?: boolean }
): VoiceCatalogAnalysis {
  const englishVoices = (voices || [])
    .filter((v) => /^en([-_]|$)/i.test(v.lang))
    .sort((a, b) => scoreFemaleEnglishVoice(b, false) - scoreFemaleEnglishVoice(a, false));

  const recommendedVoice = selectNaturalFemaleEnglishVoice(voices, options);
  const hasSuitableFemaleVoice = englishVoices.some(
    (v) => isLikelyFemaleVoice(v) && !ROBOTIC_VOICE_HINTS.test(v.name)
  );
  const hasLocalEnglishVoice = englishVoices.some((v) => v.localService);

  return {
    englishVoices,
    recommendedVoice,
    hasSuitableFemaleVoice,
    hasLocalEnglishVoice,
    selectedVoiceIsFemale: recommendedVoice ? isLikelyFemaleVoice(recommendedVoice) : false,
    selectedVoiceIsLocal: Boolean(recommendedVoice?.localService),
  };
}

/**
 * Splits a multi-sentence reply into natural conversational clauses so TTS pauses
 * gently between thoughts and never hits browser long-utterance cutoffs.
 */
export function splitIntoNaturalSpeechChunks(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const rawSentences = clean.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [clean];
  const merged: string[] = [];

  for (const part of rawSentences) {
    const piece = part.trim();
    if (!piece) continue;
    if (merged.length > 0 && (piece.length < 22 || merged[merged.length - 1].length < 24)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${piece}`.trim();
    } else {
      merged.push(piece);
    }
  }

  return merged.length > 0 ? merged : [clean];
}

let activeSpeechSessionId = 0;
let interChunkTimerId: number | null = null;

function clearInterChunkTimer(): void {
  if (interChunkTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(interChunkTimerId);
    interChunkTimerId = null;
  }
}

export function stopBrowserSpeech(): void {
  activeSpeechSessionId += 1;
  clearInterChunkTimer();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel error
    }
  }
}

export function speakNaturalEnglish(text: string, callbacks?: SpeakOptions): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof window.SpeechSynthesisUtterance === 'undefined'
  ) {
    return false;
  }

  const clean = text.trim();
  if (!clean) return false;

  const chunks = splitIntoNaturalSpeechChunks(clean);
  if (chunks.length === 0) return false;

  try {
    // Cancel any previous speech cleanly and assign a new monotonic session token
    stopBrowserSpeech();
    const sessionId = activeSpeechSessionId;

    const voices = window.speechSynthesis.getVoices();
    const chosenVoice = selectNaturalFemaleEnglishVoice(voices, {
      preferredVoiceURI: callbacks?.voiceURI,
      preferLocal: callbacks?.preferLocal,
    });

    const rate = typeof callbacks?.rate === 'number' ? callbacks.rate : 0.97;
    const pitch = typeof callbacks?.pitch === 'number' ? callbacks.pitch : 1.03;

    let startedNotified = false;
    let finished = false;

    const speakChunkAt = (index: number) => {
      if (sessionId !== activeSpeechSessionId || finished) return;
      if (index >= chunks.length) {
        finished = true;
        callbacks?.onEnd?.();
        return;
      }

      const chunkText = chunks[index];
      const utterance = new SpeechSynthesisUtterance(chunkText);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang;
      } else {
        utterance.lang = 'en-US';
      }

      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = 1.0;

      utterance.onstart = () => {
        if (sessionId !== activeSpeechSessionId) return;
        callbacks?.onChunkStart?.(chunkText);
        if (!startedNotified) {
          startedNotified = true;
          callbacks?.onStart?.();
        }
      };

      utterance.onend = () => {
        if (sessionId !== activeSpeechSessionId || finished) return;
        if (index + 1 >= chunks.length) {
          finished = true;
          callbacks?.onEnd?.();
        } else {
          // Subtle, natural conversational pause between sentences (110ms)
          clearInterChunkTimer();
          interChunkTimerId = window.setTimeout(() => {
            interChunkTimerId = null;
            speakChunkAt(index + 1);
          }, 110);
        }
      };

      utterance.onerror = () => {
        if (sessionId !== activeSpeechSessionId || finished) return;
        finished = true;
        callbacks?.onError?.();
      };

      window.speechSynthesis.speak(utterance);
    };

    speakChunkAt(0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether recognized microphone text is likely speakerphone bleed of the AI's own voice
 * rather than genuine customer speech, preventing false self-interruptions.
 */
export function isLikelyAiEchoTranscript(
  transcript: string,
  aiCurrentlySpokenText: string
): boolean {
  const cleanHeard = transcript.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const cleanAi = aiCurrentlySpokenText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanHeard || !cleanAi) return false;
  if (cleanAi.includes(cleanHeard) && cleanHeard.length >= 4) return true;

  const heardWords = cleanHeard.split(' ').filter((w) => w.length >= 3);
  if (heardWords.length === 0) return false;
  const aiWordSet = new Set(cleanAi.split(' '));
  let overlap = 0;
  for (const w of heardWords) {
    if (aiWordSet.has(w)) overlap += 1;
  }
  return overlap / heardWords.length >= 0.75;
}
