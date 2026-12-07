import {
  speakNaturalEnglish,
  stopBrowserSpeech,
  type SpeakOptions,
} from '../utils/browserSpeech.ts';

export type VoiceIdentityMode = 'browser_tts' | 'custom_cloned_voice';

export interface VoiceIdentityProfile {
  id: string;
  mode: VoiceIdentityMode;
  label: string;
  providerName: string;
  isClonedOwnerVoice: boolean;
  consentRecorded: boolean;
  ready: boolean;
  disclosureText: string;
}

export interface VoiceSpeakRequest extends SpeakOptions {
  text: string;
}

export interface VoiceIdentityProvider {
  getProfile(): VoiceIdentityProfile;
  isSupported(): boolean;
  speak(request: VoiceSpeakRequest): boolean;
  cancel(): void;
}

export class BrowserFemaleVoiceProvider implements VoiceIdentityProvider {
  private readonly profile: VoiceIdentityProfile = {
    id: 'browser_female_en_us',
    mode: 'browser_tts',
    label: 'Natural Female Support Voice (Device / Browser TTS)',
    providerName: 'Web Speech Synthesis (Browser / Local OS)',
    isClonedOwnerVoice: false,
    consentRecorded: false,
    ready: true,
    disclosureText:
      'Uses your browser or device installed English female speech synthesizer. Not a voice clone or human recording.',
  };

  getProfile(): VoiceIdentityProfile {
    return { ...this.profile };
  }

  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.SpeechSynthesisUtterance !== 'undefined'
    );
  }

  speak(request: VoiceSpeakRequest): boolean {
    if (!this.isSupported()) return false;
    return speakNaturalEnglish(request.text, request);
  }

  cancel(): void {
    stopBrowserSpeech();
  }
}

export interface CustomClonedVoiceConfig {
  profileLabel?: string;
  voiceId?: string;
  endpointUrl?: string;
  consentRecorded?: boolean;
  consentOwnerName?: string;
}

/**
 * Pluggable architecture slot for an authorized, owner-consented custom voice provider
 * (e.g. an external TTS/voice-cloning API returning playable audio). Kept cleanly isolated
 * from reasoning, memory, and turn-taking. Until configured with explicit owner consent and
 * a synthesis backend, `ready` stays false and output safely falls back to BrowserFemaleVoiceProvider.
 */
export class CustomClonedVoiceProvider implements VoiceIdentityProvider {
  private readonly config: CustomClonedVoiceConfig;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAbortController: AbortController | null = null;

  constructor(config: CustomClonedVoiceConfig = {}) {
    this.config = config;
  }

  getProfile(): VoiceIdentityProfile {
    const configured = Boolean(
      this.config.endpointUrl &&
        this.config.voiceId &&
        this.config.consentRecorded === true
    );
    return {
      id: this.config.voiceId || 'owner_custom_voice_slot',
      mode: 'custom_cloned_voice',
      label: this.config.profileLabel || 'Owner Voice Profile (Optional Future Slot)',
      providerName: configured ? 'Authorized Custom Voice Endpoint' : 'Unconfigured Voice Slot',
      isClonedOwnerVoice: true,
      consentRecorded: Boolean(this.config.consentRecorded),
      ready: configured,
      disclosureText: configured
        ? `Authorized owner voice slot (${this.config.consentOwnerName || 'Verified Consent'}). Requires server/external synthesis endpoint.`
        : 'Not active yet. Browser speech synthesis is not voice cloning. To use an owner voice later, connect a consented voice-synthesis endpoint without changing the conversation engine.',
    };
  }

  isSupported(): boolean {
    const profile = this.getProfile();
    return (
      profile.ready &&
      typeof window !== 'undefined' &&
      typeof fetch === 'function' &&
      typeof Audio !== 'undefined'
    );
  }

  speak(request: VoiceSpeakRequest): boolean {
    if (!this.isSupported() || !this.config.endpointUrl || !this.config.voiceId) {
      return false;
    }

    this.cancel();
    const controller = new AbortController();
    this.activeAbortController = controller;

    void (async () => {
      try {
        const res = await fetch(this.config.endpointUrl!, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voiceId: this.config.voiceId,
            text: request.text,
            rate: request.rate ?? 0.97,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          request.onError?.();
          return;
        }
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        const objectUrl = URL.createObjectURL(blob);
        const audio = new Audio(objectUrl);
        this.activeAudio = audio;
        audio.onplay = () => request.onStart?.();
        audio.onended = () => {
          URL.revokeObjectURL(objectUrl);
          if (this.activeAudio === audio) this.activeAudio = null;
          request.onEnd?.();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          if (this.activeAudio === audio) this.activeAudio = null;
          request.onError?.();
        };
        await audio.play();
      } catch {
        if (!controller.signal.aborted) {
          request.onError?.();
        }
      }
    })();

    return true;
  }

  cancel(): void {
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore audio pause errors
      }
      this.activeAudio = null;
    }
  }
}

export function createVoiceIdentityProvider(options?: {
  mode?: VoiceIdentityMode;
  customConfig?: CustomClonedVoiceConfig;
}): VoiceIdentityProvider {
  if (options?.mode === 'custom_cloned_voice') {
    const custom = new CustomClonedVoiceProvider(options.customConfig);
    if (custom.isSupported()) {
      return custom;
    }
  }
  return new BrowserFemaleVoiceProvider();
}
