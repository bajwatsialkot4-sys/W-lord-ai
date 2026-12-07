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

export interface MicrophoneDiagnosticResult {
  ok: boolean;
  status: 'granted' | 'denied' | 'unavailable' | 'busy' | 'insecure_context' | 'muted' | 'error';
  deviceCount: number;
  deviceLabel: string;
  isMuted: boolean;
  supportedConstraints: {
    autoGainControl: boolean;
    noiseSuppression: boolean;
    echoCancellation: boolean;
  };
  appliedSettings: {
    autoGainControl?: boolean;
    noiseSuppression?: boolean;
    echoCancellation?: boolean;
    sampleRate?: number;
    channelCount?: number;
  };
  message: string;
}

export interface MicrophoneCalibrationReading {
  volumePercent: number;
  dbfs: number;
  peakPercent: number;
  peakDbfs: number;
  noiseFloorDbfs: number;
  isTooQuiet: boolean;
  isMuted: boolean;
  disconnected: boolean;
  deviceLabel: string;
  supportedConstraints: MicrophoneDiagnosticResult['supportedConstraints'];
  appliedSettings: MicrophoneDiagnosticResult['appliedSettings'];
  recommendedMode: 'quiet' | 'normal' | 'noisy';
  verdict: string;
}

export interface MicrophoneCalibrationController {
  stop: () => Promise<void>;
}

function readAudioCapabilities(): MicrophoneDiagnosticResult['supportedConstraints'] {
  const supported =
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getSupportedConstraints === 'function'
      ? (navigator.mediaDevices.getSupportedConstraints() as Record<string, boolean | undefined>)
      : {};
  return {
    autoGainControl: Boolean(supported.autoGainControl),
    noiseSuppression: Boolean(supported.noiseSuppression),
    echoCancellation: Boolean(supported.echoCancellation),
  };
}

function buildAudioConstraintObject(
  supported: MicrophoneDiagnosticResult['supportedConstraints']
): MediaTrackConstraints | boolean {
  const audio: MediaTrackConstraints = {};
  if (supported.echoCancellation) audio.echoCancellation = { ideal: true };
  if (supported.noiseSuppression) audio.noiseSuppression = { ideal: true };
  if (supported.autoGainControl) audio.autoGainControl = { ideal: true };
  audio.channelCount = { ideal: 1 };
  return Object.keys(audio).length > 0 ? audio : true;
}

export async function checkAndRequestMicrophone(): Promise<MicrophoneDiagnosticResult> {
  const emptySupported = {
    autoGainControl: false,
    noiseSuppression: false,
    echoCancellation: false,
  };

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      ok: false,
      status: 'unavailable',
      deviceCount: 0,
      deviceLabel: '',
      isMuted: false,
      supportedConstraints: emptySupported,
      appliedSettings: {},
      message: 'Browser audio APIs are not available in this environment.',
    };
  }

  const host = window.location?.hostname || '';
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (window.isSecureContext === false && !isLocalhost) {
    return {
      ok: false,
      status: 'insecure_context',
      deviceCount: 0,
      deviceLabel: '',
      isMuted: false,
      supportedConstraints: emptySupported,
      appliedSettings: {},
      message: 'Microphone access requires HTTPS. Please open W LORD AI over HTTPS.',
    };
  }

  const supportedConstraints = readAudioCapabilities();

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      ok: false,
      status: 'unavailable',
      deviceCount: 0,
      deviceLabel: '',
      isMuted: false,
      supportedConstraints,
      appliedSettings: {},
      message: 'This browser does not allow microphone access via getUserMedia. Please use Text Chat below.',
    };
  }

  let audioInputsCount = -1;
  let firstDeviceLabel = '';
  if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter((d) => d.kind === 'audioinput');
      audioInputsCount = audioInputs.length;
      firstDeviceLabel = audioInputs[0]?.label || '';
      if (audioInputsCount === 0) {
        return {
          ok: false,
          status: 'unavailable',
          deviceCount: 0,
          deviceLabel: '',
          isMuted: false,
          supportedConstraints,
          appliedSettings: {},
          message: 'No microphone was found on this device. Connect a mic or use Text Chat below.',
        };
      }
    } catch {
      // Proceed to getUserMedia probe if enumerateDevices fails
    }
  }

  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const perm = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      if (perm.state === 'denied') {
        return {
          ok: false,
          status: 'denied',
          deviceCount: Math.max(0, audioInputsCount),
          deviceLabel: firstDeviceLabel,
          isMuted: false,
          supportedConstraints,
          appliedSettings: {},
          message:
            'Microphone permission is blocked in your browser settings. Allow microphone access and reload, or use Text Chat below.',
        };
      }
    } catch {
      // Safari/Firefox may reject 'microphone' in Permissions API; getUserMedia handles it below
    }
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: buildAudioConstraintObject(supportedConstraints),
    });
    const tracks = stream.getAudioTracks();
    if (tracks.length === 0) {
      return {
        ok: false,
        status: 'unavailable',
        deviceCount: 0,
        deviceLabel: '',
        isMuted: false,
        supportedConstraints,
        appliedSettings: {},
        message: 'Microphone stream opened without an active audio input track.',
      };
    }

    const activeTrack = tracks[0] as MediaStreamTrack & {
      getSettings?: () => MediaTrackSettings & {
        autoGainControl?: boolean;
        noiseSuppression?: boolean;
        echoCancellation?: boolean;
      };
      muted?: boolean;
      enabled?: boolean;
      label?: string;
    };
    const rawSettings =
      typeof activeTrack.getSettings === 'function' ? activeTrack.getSettings() : {};
    const appliedSettings = {
      autoGainControl:
        typeof rawSettings.autoGainControl === 'boolean' ? rawSettings.autoGainControl : undefined,
      noiseSuppression:
        typeof rawSettings.noiseSuppression === 'boolean' ? rawSettings.noiseSuppression : undefined,
      echoCancellation:
        typeof rawSettings.echoCancellation === 'boolean' ? rawSettings.echoCancellation : undefined,
      sampleRate: typeof rawSettings.sampleRate === 'number' ? rawSettings.sampleRate : undefined,
      channelCount:
        typeof rawSettings.channelCount === 'number' ? rawSettings.channelCount : undefined,
    };
    const isMuted = Boolean(activeTrack.muted || activeTrack.enabled === false);
    const resolvedLabel = activeTrack.label || firstDeviceLabel || 'Default Microphone';

    if (isMuted) {
      return {
        ok: false,
        status: 'muted',
        deviceCount: audioInputsCount > 0 ? audioInputsCount : tracks.length,
        deviceLabel: resolvedLabel,
        isMuted: true,
        supportedConstraints,
        appliedSettings,
        message: `Microphone (${resolvedLabel}) appears muted at the hardware or system level. Unmute it and try again.`,
      };
    }

    return {
      ok: true,
      status: 'granted',
      deviceCount: audioInputsCount > 0 ? audioInputsCount : tracks.length,
      deviceLabel: resolvedLabel,
      isMuted: false,
      supportedConstraints,
      appliedSettings,
      message: 'Microphone permission granted and audio input verified.',
    };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return {
        ok: false,
        status: 'denied',
        deviceCount: Math.max(0, audioInputsCount),
        deviceLabel: firstDeviceLabel,
        isMuted: false,
        supportedConstraints,
        appliedSettings: {},
        message:
          'Microphone permission was denied. Allow microphone access in your browser site settings, or continue with Text Chat below.',
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        ok: false,
        status: 'unavailable',
        deviceCount: 0,
        deviceLabel: '',
        isMuted: false,
        supportedConstraints,
        appliedSettings: {},
        message: 'No working microphone device was detected. You can use Text Chat below.',
      };
    }
    if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
      return {
        ok: false,
        status: 'busy',
        deviceCount: Math.max(0, audioInputsCount),
        deviceLabel: firstDeviceLabel,
        isMuted: false,
        supportedConstraints,
        appliedSettings: {},
        message:
          'Your microphone is currently busy in another app or phone call. Close other audio apps or use Text Chat below.',
      };
    }
    return {
      ok: false,
      status: 'error',
      deviceCount: Math.max(0, audioInputsCount),
      deviceLabel: firstDeviceLabel,
      isMuted: false,
      supportedConstraints,
      appliedSettings: {},
      message: err instanceof Error ? err.message : 'Unable to access the device microphone.',
    };
  } finally {
    // Always release the probe stream immediately so SpeechRecognition has uncontested mic hardware access (crucial on Android Chrome).
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
    }
  }
}

export async function startMicrophoneCalibrationMonitor(callbacks: {
  onReading: (reading: MicrophoneCalibrationReading) => void;
  onError: (message: string) => void;
}): Promise<MicrophoneCalibrationController | null> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    callbacks.onError('Browser audio calibration is unavailable here.');
    return null;
  }

  const supportedConstraints = readAudioCapabilities();
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let intervalId: number | null = null;
  let stopped = false;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: buildAudioConstraintObject(supportedConstraints),
    });
    const track = stream.getAudioTracks()[0];
    if (!track) {
      callbacks.onError('No audio track found on selected microphone.');
      return null;
    }

    const rawSettings = typeof track.getSettings === 'function' ? track.getSettings() : {};
    const appliedSettings = {
      autoGainControl:
        typeof rawSettings.autoGainControl === 'boolean' ? rawSettings.autoGainControl : undefined,
      noiseSuppression:
        typeof rawSettings.noiseSuppression === 'boolean' ? rawSettings.noiseSuppression : undefined,
      echoCancellation:
        typeof rawSettings.echoCancellation === 'boolean' ? rawSettings.echoCancellation : undefined,
      sampleRate: typeof rawSettings.sampleRate === 'number' ? rawSettings.sampleRate : undefined,
      channelCount:
        typeof rawSettings.channelCount === 'number' ? rawSettings.channelCount : undefined,
    };
    const deviceLabel = track.label || 'Active Microphone';

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      callbacks.onError('Web Audio AnalyserNode is not supported in this browser.');
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }

    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    const buffer = new Float32Array(analyser.fftSize);
    let peakDbfs = -90;
    let peakPercent = 0;
    let noiseFloorDbfs = -45;
    let sampleTicks = 0;
    let disconnected = false;

    track.addEventListener('ended', () => {
      disconnected = true;
    });

    const emitSample = () => {
      if (stopped) return;
      analyser.getFloatTimeDomainData(buffer);
      let sumSquares = 0;
      for (let i = 0; i < buffer.length; i++) {
        sumSquares += buffer[i] * buffer[i];
      }
      const rms = Math.sqrt(sumSquares / buffer.length);
      const dbfs = rms > 0.00001 ? Math.max(-90, Math.round(20 * Math.log10(rms))) : -90;
      // Map [-65 dBFS .. -10 dBFS] to natural human 0..100% meter without exaggerating digital noise
      const volumePercent = Math.max(0, Math.min(100, Math.round(((dbfs + 65) / 55) * 100)));

      sampleTicks += 1;
      if (dbfs > peakDbfs) peakDbfs = dbfs;
      if (volumePercent > peakPercent) peakPercent = volumePercent;
      if (sampleTicks <= 12 && dbfs < noiseFloorDbfs) {
        noiseFloorDbfs = dbfs;
      } else if (dbfs > -75) {
        noiseFloorDbfs = Math.round(noiseFloorDbfs * 0.92 + Math.min(noiseFloorDbfs, dbfs) * 0.08);
      }

      const isMuted = Boolean(track.muted || !track.enabled || (sampleTicks > 18 && peakDbfs <= -82));
      const isTooQuiet = !isMuted && sampleTicks > 16 && peakDbfs < -48;
      const recommendedMode: 'quiet' | 'normal' | 'noisy' =
        noiseFloorDbfs > -36 ? 'noisy' : isTooQuiet || peakDbfs < -35 ? 'quiet' : 'normal';

      let verdict = 'Speak a normal English sentence to check level...';
      if (disconnected || track.readyState === 'ended') {
        verdict = 'Microphone disconnected during test.';
      } else if (isMuted) {
        verdict = 'No signal detected — microphone appears muted or blocked.';
      } else if (sampleTicks > 14 && isTooQuiet) {
        verdict = 'Very quiet input detected — Quiet-Speech mode recommended (speak closer if possible).';
      } else if (noiseFloorDbfs > -36 && sampleTicks > 14) {
        verdict = 'Background noise detected — Noisy-Room sensitivity recommended.';
      } else if (peakPercent >= 25) {
        verdict = 'Good speaking level detected — ready for clear live listening.';
      }

      callbacks.onReading({
        volumePercent,
        dbfs,
        peakPercent,
        peakDbfs,
        noiseFloorDbfs,
        isTooQuiet,
        isMuted,
        disconnected,
        deviceLabel,
        supportedConstraints,
        appliedSettings,
        recommendedMode,
        verdict,
      });
    };

    intervalId = window.setInterval(emitSample, 90);
    emitSample();

    return {
      stop: async () => {
        stopped = true;
        if (intervalId !== null) {
          window.clearInterval(intervalId);
          intervalId = null;
        }
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect error
        }
        if (stream) {
          stream.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // Ignore track stop
            }
          });
        }
        if (audioCtx && audioCtx.state !== 'closed') {
          try {
            await audioCtx.close();
          } catch {
            // Ignore close error
          }
        }
      },
    };
  } catch (err) {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    callbacks.onError(err instanceof Error ? err.message : 'Unable to start microphone level test.');
    return null;
  }
}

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
let chunkWatchdogTimerId: number | null = null;
let cancelYieldTimerId: number | null = null;

function clearInterChunkTimer(): void {
  if (interChunkTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(interChunkTimerId);
    interChunkTimerId = null;
  }
}

function clearChunkWatchdog(): void {
  if (chunkWatchdogTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(chunkWatchdogTimerId);
    chunkWatchdogTimerId = null;
  }
}

function clearCancelYieldTimer(): void {
  if (cancelYieldTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(cancelYieldTimerId);
    cancelYieldTimerId = null;
  }
}

export function stopBrowserSpeech(): void {
  activeSpeechSessionId += 1;
  clearInterChunkTimer();
  clearChunkWatchdog();
  clearCancelYieldTimer();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel error
    }
  }
}

export function selectNaturalVoiceForText(
  text: string,
  voices: SpeechSynthesisVoice[],
  options?: { preferredVoiceURI?: string | null; preferLocal?: boolean }
): { voice: SpeechSynthesisVoice | null; lang: string } {
  const hasArabicUrduScript = /[\u0600-\u06FF]/.test(text);
  if (hasArabicUrduScript) {
    const urduVoices = (voices || []).filter((v) => /^ur([-_]|$)/i.test(v.lang));
    if (urduVoices.length > 0) {
      const localUrdu = urduVoices.find((v) => v.localService);
      const chosen = (options?.preferLocal && localUrdu) ? localUrdu : urduVoices[0];
      return { voice: chosen, lang: chosen.lang || 'ur-PK' };
    }
  }
  const enVoice = selectNaturalFemaleEnglishVoice(voices, options);
  return { voice: enVoice, lang: enVoice?.lang || 'en-US' };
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
    const wasBusy = Boolean(
      window.speechSynthesis.speaking || window.speechSynthesis.pending || window.speechSynthesis.paused
    );
    // Cancel any previous speech cleanly and assign a new monotonic session token
    stopBrowserSpeech();
    const sessionId = activeSpeechSessionId;

    const voices = window.speechSynthesis.getVoices();
    const selection = selectNaturalVoiceForText(clean, voices, {
      preferredVoiceURI: callbacks?.voiceURI,
      preferLocal: callbacks?.preferLocal,
    });
    const chosenVoice = selection.voice;

    const rate = typeof callbacks?.rate === 'number' ? callbacks.rate : 0.97;
    const pitch = typeof callbacks?.pitch === 'number' ? callbacks.pitch : 1.03;

    let startedNotified = false;
    let finished = false;

    const finishSession = (isError = false) => {
      if (sessionId !== activeSpeechSessionId || finished) return;
      finished = true;
      clearInterChunkTimer();
      clearChunkWatchdog();
      if (isError) {
        callbacks?.onError?.();
      } else {
        callbacks?.onEnd?.();
      }
    };

    const speakChunkAt = (index: number) => {
      if (sessionId !== activeSpeechSessionId || finished) return;
      if (index >= chunks.length) {
        finishSession(false);
        return;
      }

      const chunkText = chunks[index];
      const utterance = new SpeechSynthesisUtterance(chunkText);
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang || selection.lang;
      } else {
        utterance.lang = selection.lang;
      }

      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = 1.0;

      let chunkSettled = false;
      const advanceOrFinish = () => {
        if (chunkSettled || sessionId !== activeSpeechSessionId || finished) return;
        chunkSettled = true;
        clearChunkWatchdog();
        if (index + 1 >= chunks.length) {
          finishSession(false);
        } else {
          // Smooth conversational transition between clauses (38ms avoids choppy silence gaps)
          clearInterChunkTimer();
          interChunkTimerId = window.setTimeout(() => {
            interChunkTimerId = null;
            speakChunkAt(index + 1);
          }, 38);
        }
      };

      const words = chunkText.split(/\s+/).filter(Boolean).length;
      const watchdogMs = Math.max(5500, Math.round((words * 750) / Math.max(0.6, rate)) + 2500);
      clearChunkWatchdog();
      chunkWatchdogTimerId = window.setTimeout(() => {
        chunkWatchdogTimerId = null;
        if (sessionId !== activeSpeechSessionId || finished || chunkSettled) return;
        advanceOrFinish();
      }, watchdogMs);

      utterance.onstart = () => {
        if (sessionId !== activeSpeechSessionId || finished) return;
        callbacks?.onChunkStart?.(chunkText);
        if (!startedNotified) {
          startedNotified = true;
          callbacks?.onStart?.();
        }
      };

      utterance.onend = () => {
        advanceOrFinish();
      };

      utterance.onerror = (event) => {
        clearChunkWatchdog();
        if (sessionId !== activeSpeechSessionId || finished) return;
        const errCode = (event as unknown as { error?: string })?.error;
        if (errCode === 'interrupted' || errCode === 'canceled') {
          finishSession(false);
          return;
        }
        chunkSettled = true;
        finishSession(true);
      };

      if (window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Ignore resume errors
        }
      }
      window.speechSynthesis.speak(utterance);
    };

    if (wasBusy) {
      // Chromium drops synchronous speak() immediately following cancel(); brief 35ms yield fixes it
      cancelYieldTimerId = window.setTimeout(() => {
        cancelYieldTimerId = null;
        speakChunkAt(0);
      }, 35);
    } else {
      speakChunkAt(0);
    }
    return true;
  } catch {
    return false;
  }
}

const DOMAIN_HINT_TERMS =
  /\b(payoneer|hoodies?|t-?shirts?|jerseys?|tracksuits?|polo|sweatshirts?|joggers?|shorts?|jackets?|sialkot|moq|sublimation|embroidery|salman|arslan|wholesale|custom|sample|usa|uk|canada|europe|whatsapp|jersey|kits?)\b/i;

const KNOWN_ASR_MISHEARINGS =
  /\b(pay near|pay on ear|who dies|who dyes|tea shirt|seal coat|sial coat|see all coat|sub elimination|in broidery|poll oh)\b/i;

/**
 * Evaluates multiple Web Speech recognition alternatives (`maxAlternatives = 3`) so
 * quiet speech or non-native accents recover accurate W LORD domain terminology.
 */
export function pickBestSpeechAlternative(result: {
  length?: number;
  [altIndex: number]: { transcript?: string; confidence?: number } | undefined;
}): { transcript: string; confidence: number } {
  const firstText = result[0]?.transcript?.trim() || '';
  const firstConf = typeof result[0]?.confidence === 'number' ? result[0].confidence : 0.7;
  const altCount = typeof result.length === 'number' ? Math.min(3, result.length) : 1;
  if (altCount <= 1 || !firstText) {
    return { transcript: firstText, confidence: firstConf };
  }

  let bestText = firstText;
  let bestConf = firstConf;
  let bestScore =
    firstConf +
    (DOMAIN_HINT_TERMS.test(firstText) ? 0.28 : 0) -
    (KNOWN_ASR_MISHEARINGS.test(firstText) ? 0.32 : 0);

  for (let i = 1; i < altCount; i++) {
    const candidate = result[i];
    const text = candidate?.transcript?.trim() || '';
    if (!text) continue;
    const conf = typeof candidate?.confidence === 'number' ? candidate.confidence : firstConf * 0.9;
    const score =
      conf +
      (DOMAIN_HINT_TERMS.test(text) ? 0.28 : 0) -
      (KNOWN_ASR_MISHEARINGS.test(text) ? 0.32 : 0);
    if (score > bestScore + 0.05) {
      bestScore = score;
      bestText = text;
      bestConf = conf;
    }
  }

  return { transcript: bestText, confidence: bestConf };
}

const PROTECTED_SHORT_CUSTOMER_TURNS =
  /^(?:wait|hold on|stop|no|nope|yes|yeah|yep|okay|ok|canada|uk|usa|america|england|australia|germany|actually|repeat|sorry|pardon)$/i;

/**
 * Checks whether recognized microphone text is likely speakerphone bleed of the AI's own voice
 * rather than genuine customer speech, preventing false self-interruptions and phantom turns.
 */
export function isLikelyAiEchoTranscript(
  transcript: string,
  aiCurrentlySpokenText: string
): boolean {
  const cleanHeard = transcript
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanAi = aiCurrentlySpokenText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanHeard || !cleanAi) return false;
  if (cleanHeard === cleanAi) return true;

  // Never swallow genuine single-word customer barge-in/confirmations unless AI didn't include anything else and spoke that phrase verbatim
  if (PROTECTED_SHORT_CUSTOMER_TURNS.test(cleanHeard) && !cleanAi.includes(cleanHeard)) {
    return false;
  }

  if (cleanAi.includes(cleanHeard) && cleanHeard.length >= 4) return true;

  const heardWords = cleanHeard.split(' ').filter((w) => w.length >= 3);
  if (heardWords.length === 0) return false;
  const aiWordSet = new Set(cleanAi.split(' '));
  let overlap = 0;
  for (const w of heardWords) {
    if (aiWordSet.has(w)) overlap += 1;
  }
  return overlap / heardWords.length >= 0.72;
}

/**
 * Strips trailing words from the AI's currently/recently spoken utterance if microphone speakerphone
 * bleed caused them to prepend onto the start of a customer interruption.
 */
export function stripLeadingAiEcho(transcript: string, aiSpokenText: string): string {
  const cleanHeard = transcript.trim();
  const cleanAi = aiSpokenText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanHeard || !cleanAi) return cleanHeard;

  const heardTokens = cleanHeard.split(/\s+/);
  const aiTokens = cleanAi.split(' ');
  const aiWindow = new Set(aiTokens.slice(-18));

  let stripCount = 0;
  while (stripCount < Math.min(6, heardTokens.length - 1)) {
    const normTok = heardTokens[stripCount].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normTok || !aiWindow.has(normTok)) break;
    stripCount += 1;
  }

  return stripCount >= 2 ? heardTokens.slice(stripCount).join(' ').trim() : cleanHeard;
}

/**
 * Detects incomplete trailing syntax (e.g. "I want fifty", "Can you ship to", "and also")
 * so silence-commit gently waits extra time instead of interrupting mid-thought.
 */
export function isLikelyIncompleteSentence(bufferedText: string): boolean {
  const clean = bufferedText.trim().toLowerCase().replace(/[,;:\-]+$/, '');
  if (!clean || /[.?!]$/.test(bufferedText.trim())) return false;
  const words = clean.split(/\s+/);
  const last = words[words.length - 1] || '';
  if (!last) return false;
  if (
    /^\d{1,4}$/.test(last) ||
    /^(ten|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)$/.test(last)
  ) {
    return true; // Dangling number like "I want 50..." or "I need fifty..."
  }
  return /^(and|or|but|so|because|if|when|with|for|to|from|in|on|at|of|about|the|a|an|my|our|your|custom|make|ship|deliver|need|want|have|do|can|could|would|please)$/.test(
    last
  );
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
}
