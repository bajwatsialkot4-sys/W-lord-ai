import {
  isLikelyAiEchoTranscript,
  isLikelyIncompleteSentence,
  stripLeadingAiEcho,
} from '../utils/browserSpeech.ts';
import {
  classifySpeakingPace,
  type SpeakingPace,
} from '../audio/voiceAudioController.ts';
import type { MicrophoneSensitivityMode } from '../types.ts';

export type TurnPhase =
  | 'idle'
  | 'listening'
  | 'user_speaking'
  | 'thinking'
  | 'ai_speaking'
  | 'interrupted'
  | 'error'
  | 'ended';

export interface TurnManagerCallbacks {
  onPhaseChange?: (phase: TurnPhase) => void;
  onInterimChange?: (preview: string) => void;
  onCommitUserTurn: (finalText: string) => void | Promise<void>;
  onCancelAiPlayback: (reason: 'case1_barge_in' | 'case2_pre_speech_yield' | 'manual') => void;
}

export interface AdaptiveEndpointOptions {
  bufferedText: string;
  baseSilenceWindowMs: number;
  sensitivity: MicrophoneSensitivityMode;
  speakingPace?: SpeakingPace;
}

/**
 * Computes smart adaptive turn-commit wait time:
 * - Fast (~280-460ms) when the customer spoke a clear complete question/answer (tighter for fast cadence)
 * - Patient (~1250-1950ms) when trailing words indicate an unfinished clause, hesitation filler, or dangling number
 */
export function computeAdaptiveEndpointDelayMs(options: AdaptiveEndpointOptions): number {
  const clean = options.bufferedText.trim();
  const base = Math.max(600, Math.min(1800, options.baseSilenceWindowMs || 1000));
  const quietBonus = options.sensitivity === 'quiet' ? 120 : 0;
  const paceOffset =
    options.speakingPace === 'fast' ? -90 : options.speakingPace === 'slow' ? 180 : 0;

  if (!clean) return Math.max(420, Math.min(1500, Math.round(base * 0.7) + quietBonus + paceOffset));

  // Explicit hesitation filler or incomplete syntactic clause -> wait patiently
  if (
    isLikelyIncompleteSentence(clean) ||
    /\b(?:um+|uh+|er+|hmm+|like|you know)$/i.test(clean)
  ) {
    return Math.min(2000, base + 580 + quietBonus + Math.max(0, paceOffset));
  }

  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const endsWithPunctuation = /[.?!]$/.test(clean);
  const looksLikeCompleteQuestion =
    wordCount >= 3 &&
    /^(what|how|do|can|could|will|would|where|when|which|are|is|tell|give|show|make)\b/i.test(
      clean
    );
  const shortAffirmationOrEntity =
    wordCount <= 4 &&
    /^(yes|yeah|yep|sure|okay|ok|no|nope|canada|uk|usa|america|england|australia|germany|hoodies|t-shirts|jerseys|tracksuits|jackets|payoneer|sublimation|embroidery|screen print|both|wait|hold on|repeat|say that again)\b/i.test(
      clean
    );

  if (endsWithPunctuation || shortAffirmationOrEntity || (looksLikeCompleteQuestion && wordCount >= 5)) {
    return Math.max(260, Math.min(560, Math.round(base * 0.36) + quietBonus + paceOffset));
  }

  return Math.max(460, Math.min(1300, Math.round(base * 0.68) + quietBonus + paceOffset));
}

export interface PlaybackStartDecision {
  allowed: boolean;
  reason: 'ok' | 'blocked_user_already_speaking' | 'superseded_generation' | 'call_inactive';
}

export interface InterruptEvalResult {
  shouldInterrupt: boolean;
  cleanedTranscript: string;
  reason: 'user_speech' | 'ignored_ai_echo' | 'strict_echo_guard' | 'not_ai_speaking';
}

export class VoiceTurnManager {
  private phase: TurnPhase = 'idle';
  private callActive = false;
  private strictEchoGuard = false;
  private sensitivity: MicrophoneSensitivityMode = 'normal';
  private baseSilenceWindowMs = 1000;

  private vadSpeechActive = false;
  private lastSpeechActivityMs = 0;
  private currentUtteranceFirstSpeechMs = 0;
  private speakingPace: SpeakingPace = 'normal';
  private aiPlaybackStartedMs = 0;
  private aiPlaybackGraceMs = 420;
  private readonly postPlaybackEchoDecayMs = 1800;

  private activeResponseGeneration = 0;
  private activeAiUtterance = '';
  private recentAiUtterances: Array<{ text: string; endedAtMs: number }> = [];

  private pendingFinalParts: string[] = [];
  private lastInterim = '';
  private lastCommittedNorm = '';
  private lastCommittedAtMs = 0;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly callbacks: TurnManagerCallbacks;

  constructor(callbacks: TurnManagerCallbacks) {
    this.callbacks = callbacks;
  }

  getPhase(): TurnPhase {
    return this.phase;
  }

  getSpeakingPace(): SpeakingPace {
    return this.speakingPace;
  }

  getActiveGeneration(): number {
    return this.activeResponseGeneration;
  }

  getActiveAiUtterance(): string {
    return this.activeAiUtterance;
  }

  getBufferedPreview(): string {
    return [...this.pendingFinalParts, this.lastInterim].filter(Boolean).join(' ').trim();
  }

  setConfig(opts: {
    strictEchoGuard?: boolean;
    sensitivity?: MicrophoneSensitivityMode;
    baseSilenceWindowMs?: number;
  }): void {
    if (typeof opts.strictEchoGuard === 'boolean') this.strictEchoGuard = opts.strictEchoGuard;
    if (opts.sensitivity) this.sensitivity = opts.sensitivity;
    if (typeof opts.baseSilenceWindowMs === 'number') {
      this.baseSilenceWindowMs = opts.baseSilenceWindowMs;
    }
  }

  startCall(): void {
    this.callActive = true;
    this.resetBuffers();
    this.activeAiUtterance = '';
    this.recentAiUtterances = [];
    this.speakingPace = 'normal';
    this.activeResponseGeneration += 1;
    this.setPhase('listening');
  }

  endCall(): void {
    this.callActive = false;
    this.clearSilenceTimer();
    this.resetBuffers();
    this.activeAiUtterance = '';
    this.recentAiUtterances = [];
    this.activeResponseGeneration += 1;
    this.vadSpeechActive = false;
    this.setPhase('ended');
  }

  markError(): void {
    this.callActive = false;
    this.clearSilenceTimer();
    this.resetBuffers();
    this.activeAiUtterance = '';
    this.recentAiUtterances = [];
    this.activeResponseGeneration += 1;
    this.vadSpeechActive = false;
    this.setPhase('error');
  }

  isUserActivelySpeaking(nowMs = Date.now()): boolean {
    if (this.vadSpeechActive) return true;
    if (this.lastInterim.trim().length > 0) return true;
    if (this.pendingFinalParts.length > 0 && nowMs - this.lastSpeechActivityMs < 900) return true;
    return nowMs - this.lastSpeechActivityMs < 350;
  }

  /**
   * Called before processing/committing any turn to capture a monotonic token;
   * if the customer speaks again before TTS starts, that token is invalidated cleanly.
   */
  issueResponseGeneration(): number {
    this.activeResponseGeneration += 1;
    return this.activeResponseGeneration;
  }

  /**
   * Overlap Case 2 protection: Checks right before TTS begins whether the customer is
   * ALREADY speaking (via VAD energy or interim ASR). If so, yields the floor instead of talking over them.
   */
  requestStartAiPlayback(
    responseText: string,
    generationToken: number,
    nowMs = Date.now()
  ): PlaybackStartDecision {
    if (!this.callActive) {
      return { allowed: false, reason: 'call_inactive' };
    }
    if (generationToken !== this.activeResponseGeneration) {
      return { allowed: false, reason: 'superseded_generation' };
    }
    if (this.isUserActivelySpeaking(nowMs)) {
      // Case 2 Overlap: Customer already started speaking before AI playback began -> cancel & yield!
      this.activeAiUtterance = '';
      this.activeResponseGeneration += 1;
      this.callbacks.onCancelAiPlayback('case2_pre_speech_yield');
      this.setPhase('user_speaking');
      return { allowed: false, reason: 'blocked_user_already_speaking' };
    }

    this.activeAiUtterance = responseText;
    this.aiPlaybackStartedMs = nowMs;
    this.setPhase('ai_speaking');
    return { allowed: true, reason: 'ok' };
  }

  finishAiPlayback(generationToken?: number, nowMs = Date.now()): void {
    if (typeof generationToken === 'number' && generationToken !== this.activeResponseGeneration) {
      return;
    }
    this.recordEndedAiUtterance(this.activeAiUtterance, nowMs);
    this.activeAiUtterance = '';
    if (this.callActive && this.phase === 'ai_speaking') {
      this.setPhase(this.isUserActivelySpeaking(nowMs) ? 'user_speaking' : 'listening');
    }
  }

  private recordEndedAiUtterance(text: string, nowMs: number): void {
    const clean = text.trim();
    if (!clean) return;
    this.recentAiUtterances = this.recentAiUtterances.filter(
      (u) => nowMs - u.endedAtMs <= this.postPlaybackEchoDecayMs
    );
    this.recentAiUtterances.push({ text: clean, endedAtMs: nowMs });
    if (this.recentAiUtterances.length > 4) {
      this.recentAiUtterances = this.recentAiUtterances.slice(-4);
    }
  }

  /**
   * Handles real-time Web Audio VAD onset (~50-110ms) to interrupt TTS immediately
   * and guard Case-2 pre-speech overlap before ASR finalizes text.
   */
  handleVadSpeechStart(nowMs = Date.now()): boolean {
    this.vadSpeechActive = true;
    this.lastSpeechActivityMs = nowMs;
    this.clearSilenceTimer();

    if (this.phase === 'thinking') {
      // Customer resumed talking before AI response started speaking -> invalidate queued TTS token
      this.activeResponseGeneration += 1;
      this.callbacks.onCancelAiPlayback('case2_pre_speech_yield');
      this.setPhase('user_speaking');
      return true;
    }

    if (this.phase === 'ai_speaking') {
      if (this.strictEchoGuard) return false;
      // Avoid immediate speaker-click self-echo within initial 350ms speaker ramp-up unless confirmed by ASR
      if (nowMs - this.aiPlaybackStartedMs < this.aiPlaybackGraceMs) {
        return false;
      }
      this.interruptAi('case1_barge_in');
      return true;
    }

    if (this.phase === 'listening' || this.phase === 'interrupted') {
      this.setPhase('user_speaking');
    }
    return false;
  }

  handleVadSpeechEnd(nowMs = Date.now()): void {
    this.vadSpeechActive = false;
    this.lastSpeechActivityMs = nowMs;
    if (this.getBufferedPreview().length > 0 && this.silenceTimer === null) {
      this.scheduleSilenceCommit();
    }
  }

  /**
   * Evaluates an incoming ASR transcript delta (interim or final), performs AI self-echo
   * filtering, executes Case 1 barge-in when customer interrupts AI speech, and buffers cleanly.
   */
  handleRecognitionTranscript(params: {
    finalChunks: string[];
    interimChunk: string;
    nowMs?: number;
  }): InterruptEvalResult {
    const nowMs = params.nowMs ?? Date.now();
    const finalChunks = [...params.finalChunks];
    let interimChunk = params.interimChunk;
    const rawCombined = [...finalChunks, interimChunk].filter(Boolean).join(' ').trim();

    if (!rawCombined || !this.callActive) {
      return {
        shouldInterrupt: false,
        cleanedTranscript: '',
        reason: 'not_ai_speaking',
      };
    }

    let interruptResult: InterruptEvalResult = {
      shouldInterrupt: false,
      cleanedTranscript: rawCombined,
      reason: 'not_ai_speaking',
    };

    if (this.phase === 'ai_speaking' && this.activeAiUtterance) {
      if (this.strictEchoGuard) {
        return {
          shouldInterrupt: false,
          cleanedTranscript: '',
          reason: 'strict_echo_guard',
        };
      }
      if (isLikelyAiEchoTranscript(rawCombined, this.activeAiUtterance)) {
        return {
          shouldInterrupt: false,
          cleanedTranscript: '',
          reason: 'ignored_ai_echo',
        };
      }
      const cleaned = stripLeadingAiEcho(rawCombined, this.activeAiUtterance);
      const minChars = this.sensitivity === 'quiet' ? 2 : 3;
      if (cleaned.length < minChars) {
        return {
          shouldInterrupt: false,
          cleanedTranscript: '',
          reason: 'ignored_ai_echo',
        };
      }

      const spokenSnapshot = this.activeAiUtterance;
      for (let i = 0; i < finalChunks.length; i++) {
        finalChunks[i] = stripLeadingAiEcho(finalChunks[i], spokenSnapshot);
      }
      interimChunk = stripLeadingAiEcho(interimChunk, spokenSnapshot);
      this.interruptAi('case1_barge_in', nowMs);
      interruptResult = {
        shouldInterrupt: true,
        cleanedTranscript: cleaned,
        reason: 'user_speech',
      };
    } else {
      // Check post-TTS tail echo decay window (e.g. ASR emits final speakerphone bleed 300-1400ms after TTS finished)
      this.recentAiUtterances = this.recentAiUtterances.filter(
        (u) => nowMs - u.endedAtMs <= this.postPlaybackEchoDecayMs
      );
      for (const recent of this.recentAiUtterances) {
        if (isLikelyAiEchoTranscript(rawCombined, recent.text)) {
          return {
            shouldInterrupt: false,
            cleanedTranscript: '',
            reason: 'ignored_ai_echo',
          };
        }
        const stripped = stripLeadingAiEcho(rawCombined, recent.text);
        if (stripped !== rawCombined) {
          for (let i = 0; i < finalChunks.length; i++) {
            finalChunks[i] = stripLeadingAiEcho(finalChunks[i], recent.text);
          }
          interimChunk = stripLeadingAiEcho(interimChunk, recent.text);
          interruptResult.cleanedTranscript = stripped;
        }
      }

      if (this.phase === 'thinking') {
        // Case 2: User continued speaking while AI turn was finalizing before playback started
        this.activeResponseGeneration += 1;
        this.callbacks.onCancelAiPlayback('case2_pre_speech_yield');
      }
    }

    if (this.currentUtteranceFirstSpeechMs === 0) {
      this.currentUtteranceFirstSpeechMs = nowMs;
    }
    this.lastSpeechActivityMs = nowMs;
    this.setPhase('user_speaking');

    for (const chunk of finalChunks) {
      const trimmed = chunk.trim();
      if (!trimmed) continue;
      const last = this.pendingFinalParts[this.pendingFinalParts.length - 1];
      if (last !== trimmed && !(last && trimmed.startsWith(last) && trimmed.length > last.length)) {
        this.pendingFinalParts.push(trimmed);
      } else if (last && trimmed.startsWith(last) && trimmed.length > last.length) {
        this.pendingFinalParts[this.pendingFinalParts.length - 1] = trimmed;
      }
    }
    this.lastInterim = interimChunk.trim();

    const previewNow = this.getBufferedPreview();
    if (previewNow) {
      const wc = previewNow.split(/\s+/).filter(Boolean).length;
      if (wc >= 3) {
        this.speakingPace = classifySpeakingPace(
          wc,
          Math.max(500, nowMs - this.currentUtteranceFirstSpeechMs)
        );
      }
    }

    this.callbacks.onInterimChange?.(previewNow);
    this.scheduleSilenceCommit();
    return interruptResult;
  }

  interruptAi(
    reason: 'case1_barge_in' | 'case2_pre_speech_yield' | 'manual' = 'manual',
    nowMs = Date.now()
  ): void {
    this.activeResponseGeneration += 1;
    this.recordEndedAiUtterance(this.activeAiUtterance, nowMs);
    this.activeAiUtterance = '';
    this.callbacks.onCancelAiPlayback(reason);
    if (this.callActive) {
      this.setPhase('interrupted');
      this.setPhase(this.getBufferedPreview() || this.vadSpeechActive ? 'user_speaking' : 'listening');
    }
  }

  handleSpeechStartEvent(nowMs = Date.now()): void {
    if (this.currentUtteranceFirstSpeechMs === 0) {
      this.currentUtteranceFirstSpeechMs = nowMs;
    }
    this.lastSpeechActivityMs = nowMs;
    this.clearSilenceTimer();
    if (this.phase === 'thinking') {
      this.activeResponseGeneration += 1;
      this.callbacks.onCancelAiPlayback('case2_pre_speech_yield');
      this.setPhase('user_speaking');
    } else if (this.phase === 'listening') {
      this.setPhase('user_speaking');
    }
  }

  handleSpeechEndEvent(): void {
    if (this.getBufferedPreview().length > 0) {
      this.scheduleSilenceCommit();
    }
  }

  scheduleSilenceCommit(): void {
    this.clearSilenceTimer();
    const preview = this.getBufferedPreview();
    if (!preview) return;

    const waitMs = computeAdaptiveEndpointDelayMs({
      bufferedText: preview,
      baseSilenceWindowMs: this.baseSilenceWindowMs,
      sensitivity: this.sensitivity,
      speakingPace: this.speakingPace,
    });

    this.silenceTimer = setTimeout(() => {
      this.silenceTimer = null;
      const currentPreview = this.getBufferedPreview();
      if (!currentPreview || !this.callActive) return;

      const msSinceSpeech = Date.now() - this.lastSpeechActivityMs;
      if (this.vadSpeechActive || msSinceSpeech < 210) {
        this.scheduleSilenceCommit();
        return;
      }

      this.flushNow();
    }, waitMs);
  }

  flushNow(): void {
    this.clearSilenceTimer();
    const combined = this.getBufferedPreview().replace(/\s+/g, ' ').trim();
    this.resetBuffers();
    this.callbacks.onInterimChange?.('');

    if (!combined || !this.callActive) return;

    const normKey = combined.toLowerCase();
    const now = Date.now();
    if (normKey === this.lastCommittedNorm && now - this.lastCommittedAtMs < 2200) {
      return;
    }
    this.lastCommittedNorm = normKey;
    this.lastCommittedAtMs = now;

    this.setPhase('thinking');
    void this.callbacks.onCommitUserTurn(combined);
  }

  private resetBuffers(): void {
    this.pendingFinalParts = [];
    this.lastInterim = '';
    this.currentUtteranceFirstSpeechMs = 0;
  }

  private clearSilenceTimer(): void {
    if (this.silenceTimer !== null) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  private setPhase(next: TurnPhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.callbacks.onPhaseChange?.(next);
  }
}
