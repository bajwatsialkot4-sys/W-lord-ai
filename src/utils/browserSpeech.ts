export interface BrowserVoiceCapabilities {
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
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
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function detectBrowserVoiceCapabilities(): BrowserVoiceCapabilities {
  if (typeof window === 'undefined') {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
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
    recognitionConstructor: ctor,
  };
}

/**
 * Selects a friendly, calm, natural English voice from the browser's installed voices.
 * Avoids robotic/novelty voices wherever natural cloud/local voices are available.
 */
export function selectNaturalEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const englishVoices = voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  const preferredPatterns: RegExp[] = [
    /google us english/i,
    /google uk english female/i,
    /google uk english male/i,
    /microsoft (aria|jenny|guy|sonia|ryan).*natural/i,
    /natural/i,
    /\bsamantha\b/i,
    /\bkaren\b/i,
    /\bdaniel\b/i,
    /\ballison\b/i,
    /\bserena\b/i,
    /\bava\b/i,
  ];

  for (const pattern of preferredPatterns) {
    const match = pool.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  // Prefer US or UK English non-compact voice
  return (
    pool.find((v) => /^en[-_](US|GB)/i.test(v.lang) && !/compact|espeak|robot/i.test(v.name)) ||
    pool.find((v) => /^en[-_](US|GB)/i.test(v.lang)) ||
    pool[0]
  );
}

export function stopBrowserSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel error
    }
  }
}

export function speakNaturalEnglish(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof window.SpeechSynthesisUtterance === 'undefined'
  ) {
    return false;
  }

  const clean = text.trim();
  if (!clean) return false;

  try {
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    const chosenVoice = selectNaturalEnglishVoice(voices);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = 'en-US';
    }

    // Calm, friendly conversational cadence
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    let ended = false;
    const notifyEnd = () => {
      if (ended) return;
      ended = true;
      callbacks?.onEnd?.();
    };

    utterance.onstart = () => {
      callbacks?.onStart?.();
    };
    utterance.onend = notifyEnd;
    utterance.onerror = () => {
      if (!ended) {
        ended = true;
        callbacks?.onError?.();
      }
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
