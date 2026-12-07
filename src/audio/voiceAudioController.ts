import {
  checkAndRequestMicrophone,
  type MicrophoneDiagnosticResult,
} from '../utils/browserSpeech.ts';
import type { MicrophoneSensitivityMode } from '../types.ts';

export interface LiveAudioLevelReading {
  volumePercent: number;
  dbfs: number;
  noiseFloorDbfs: number;
  isSpeakingEnergy: boolean;
}

export interface LiveVadController {
  isActive: () => boolean;
  wasYielded: () => boolean;
  stop: () => Promise<void>;
}

export type SpeakingPace = 'fast' | 'normal' | 'slow';

/**
 * Classifies customer speaking rate strictly from word count and active speech duration
 * (words/sec) purely for endpointing pause timing and TTS cadence adaptation.
 * Never infers age, gender, emotion, or speaker identity from voice acoustics.
 */
export function classifySpeakingPace(wordCount: number, speechDurationMs: number): SpeakingPace {
  if (wordCount < 3 || speechDurationMs <= 0) return 'normal';
  const durationSec = Math.max(0.4, speechDurationMs / 1000);
  const wordsPerSec = wordCount / durationSec;
  if (wordsPerSec >= 3.1) return 'fast';
  if (wordsPerSec <= 1.55) return 'slow';
  return 'normal';
}

/**
 * Pure threshold helper used by the live Web Audio VAD monitor and unit verification.
 */
export function evaluateVadSpeechEnergy(params: {
  dbfs: number;
  noiseFloorDbfs: number;
  sensitivity: MicrophoneSensitivityMode;
}): boolean {
  const { dbfs, noiseFloorDbfs, sensitivity } = params;
  // Minimum SNR delta above the tracked ambient room floor
  const requiredSnrDb = sensitivity === 'quiet' ? 5 : sensitivity === 'noisy' ? 12 : 8;
  // Hard minimum RMS floor so electronic self-noise in a silent room never triggers false speech
  const minAbsoluteDb = sensitivity === 'quiet' ? -60 : sensitivity === 'noisy' ? -40 : -50;
  return dbfs >= minAbsoluteDb && dbfs >= noiseFloorDbfs + requiredSnrDb;
}

function buildLiveVadConstraints(): MediaTrackConstraints | boolean {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getSupportedConstraints !== 'function'
  ) {
    return true;
  }
  const sup = navigator.mediaDevices.getSupportedConstraints() as Record<string, boolean | undefined>;
  const audio: MediaTrackConstraints = {};
  if (sup.echoCancellation) audio.echoCancellation = { ideal: true };
  if (sup.noiseSuppression) audio.noiseSuppression = { ideal: true };
  if (sup.autoGainControl) audio.autoGainControl = { ideal: true };
  audio.channelCount = { ideal: 1 };
  return Object.keys(audio).length > 0 ? audio : true;
}

export async function verifyMicrophoneAccess(): Promise<MicrophoneDiagnosticResult> {
  return checkAndRequestMicrophone();
}

/**
 * Starts a non-blocking Web Audio RMS energy & ambient floor monitor during live calls so
 * barge-in / Case-2 overlap detection reacts in ~50ms rather than waiting ~600ms for ASR text.
 *
 * IMPORTANT hardware-safety rule: if a device/browser refuses concurrent mic capture alongside
 * SpeechRecognition (common on some Android builds), this controller gracefully shuts down
 * its monitor stream and never breaks SpeechRecognition.
 */
export async function startLiveVadMonitor(callbacks: {
  getSensitivity: () => MicrophoneSensitivityMode;
  onLevel?: (reading: LiveAudioLevelReading) => void;
  onSpeechStart?: () => void;
  onSpeechEnd?: () => void;
  onHardwareYielded?: (reason: string) => void;
}): Promise<LiveVadController | null> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let intervalId: number | null = null;
  let stopped = false;
  let yielded = false;
  let activeSpeech = false;
  let consecutiveActiveTicks = 0;
  let consecutiveSilentTicks = 0;
  let noiseFloorDbfs = -56;
  let warmupTicks = 0;

  const stopInternal = async (markYielded = false, reason = '') => {
    if (stopped) return;
    stopped = true;
    if (markYielded) yielded = true;
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      stream = null;
    }
    if (audioCtx && audioCtx.state !== 'closed') {
      try {
        await audioCtx.close();
      } catch {
        // Ignore AudioContext close error
      }
      audioCtx = null;
    }
    if (markYielded) {
      callbacks.onHardwareYielded?.(reason);
    }
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: buildLiveVadConstraints(),
    });
    if (stopped) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    const track = stream.getAudioTracks()[0];
    if (!track) {
      await stopInternal(true, 'no_audio_track');
      return null;
    }

    track.addEventListener('ended', () => {
      void stopInternal(true, 'track_ended');
    });

    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);

    const buffer = new Float32Array(analyser.fftSize);

    intervalId = window.setInterval(() => {
      if (stopped) return;
      if (track.readyState === 'ended') {
        void stopInternal(true, 'track_ended');
        return;
      }

      analyser.getFloatTimeDomainData(buffer);
      let sumSquares = 0;
      for (let i = 0; i < buffer.length; i++) {
        sumSquares += buffer[i] * buffer[i];
      }
      const rms = Math.sqrt(sumSquares / buffer.length);
      const dbfs = rms > 0.00001 ? Math.max(-90, Math.round(20 * Math.log10(rms))) : -90;
      const volumePercent = Math.max(0, Math.min(100, Math.round(((dbfs + 65) / 55) * 100)));

      warmupTicks += 1;
      if (warmupTicks <= 8 && dbfs > -82) {
        noiseFloorDbfs =
          warmupTicks === 1 ? Math.min(-42, dbfs) : Math.round(noiseFloorDbfs * 0.7 + dbfs * 0.3);
      } else if (!activeSpeech && dbfs > -82) {
        // Track ambient noise floor slowly downward/upward during silence
        noiseFloorDbfs = Math.round(noiseFloorDbfs * 0.94 + Math.min(dbfs, noiseFloorDbfs + 8) * 0.06);
      }

      const sensitivity = callbacks.getSensitivity();
      const speakingNow = evaluateVadSpeechEnergy({
        dbfs,
        noiseFloorDbfs,
        sensitivity,
      });

      callbacks.onLevel?.({
        volumePercent,
        dbfs,
        noiseFloorDbfs,
        isSpeakingEnergy: speakingNow,
      });

      if (speakingNow) {
        consecutiveActiveTicks += 1;
        consecutiveSilentTicks = 0;
        // Require 2 consecutive ~55ms frames (~110ms) to filter out desk taps / mouse clicks
        if (!activeSpeech && consecutiveActiveTicks >= 2) {
          activeSpeech = true;
          callbacks.onSpeechStart?.();
        }
      } else {
        consecutiveActiveTicks = 0;
        consecutiveSilentTicks += 1;
        if (activeSpeech && consecutiveSilentTicks >= 5) {
          activeSpeech = false;
          callbacks.onSpeechEnd?.();
        }
      }
    }, 55);

    return {
      isActive: () => !stopped,
      wasYielded: () => yielded,
      stop: () => stopInternal(false),
    };
  } catch {
    await stopInternal(true, 'concurrent_capture_unavailable');
    return null;
  }
}
