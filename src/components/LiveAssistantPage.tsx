import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PhoneCall,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  ShieldCheck,
  Radio,
  AlertCircle,
  Loader2,
  Hand,
  FlaskConical,
  Play,
  Square,
  CheckCircle2,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  Download,
  Activity,
  RotateCcw,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { signInWithPopup } from 'firebase/auth';
import {
  appendFirestoreMessage,
  createFirestoreConversation,
  googleProvider,
  makeFirestoreId,
  syncConversationBatchToFirestore,
  updateFirestoreConversation,
  auth,
} from '../firebase';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from '../data/salesLibrary';
import { matchCustomerInput, prewarmLibraryIndexAsync } from '../utils/matchingEngine';
import {
  composeContextualSalesReply,
  createInitialConversationMemory,
  type ConversationMemory,
} from '../brain/conversationalBrain';
import {
  startLiveVadMonitor,
  verifyMicrophoneAccess,
  type LiveAudioLevelReading,
  type LiveVadController,
} from '../audio/voiceAudioController';
import {
  BrowserFemaleVoiceProvider,
  CustomClonedVoiceProvider,
  type VoiceIdentityProvider,
} from '../voice/voiceIdentity';
import { VoiceTurnManager } from '../voice/turnManager';
import {
  buildRollingHandoffSummary,
  SessionContinuityManager,
} from '../voice/sessionContinuity';
import { extractRuleBasedSummary } from '../utils/urduAndSummary';
import {
  analyzeAvailableVoices,
  checkOnDeviceEnglishAvailability,
  detectBrowserVoiceCapabilities,
  installOnDeviceEnglishPack,
  isIOSDevice,
  pickBestSpeechAlternative,
  startMicrophoneCalibrationMonitor,
  type BrowserSpeechRecognition,
  type MicrophoneCalibrationController,
  type MicrophoneCalibrationReading,
  type OnDeviceSpeechAvailability,
} from '../utils/browserSpeech';
import { loadFullKnowledgeBaseInBackground } from '../utils/knowledgeLoader';
import {
  cacheSalesLibraryInBatches,
  enqueueLocalMessage,
  getBrowserStorageQuotaEstimate,
  getPendingSyncSnapshot,
  isConversationRemoteCreated,
  loadCachedSalesLibraryOffline,
  markConversationRemoteCreated,
  markConversationSynced,
  markMessageSynced,
  saveSessionCheckpoint,
  upsertLocalConversation,
} from '../utils/offlineStorage';
import type {
  LiveConnectionState,
  LiveMessage,
  MatchResult,
  MicrophoneSensitivityMode,
  SalesLibraryEntry,
} from '../types';

interface LiveAssistantPageProps {
  user: User | null;
  firestoreStatus: { reachable: boolean; offline: boolean; message: string };
  onRefreshFirestore: () => Promise<void>;
}

const QUICK_TEST_QUESTIONS = [
  'How much for 50 custom soccer jerseys?',
  'Can you manufacture hoodies and tracksuits with our logo?',
  'Do you deliver to the UK and USA?',
  'What is your minimum order quantity?',
  'Do you accept Payoneer payment?',
  'Are you ISO 9001 certified?',
];

const VOICE_PREF_KEY = 'wlord_preferred_voice_uri';
const SILENCE_PREF_KEY = 'wlord_silence_window_ms';
const RATE_PREF_KEY = 'wlord_speech_rate';
const MIC_SENSITIVITY_KEY = 'wlord_mic_sensitivity';
const REC_LANG_KEY = 'wlord_rec_lang';

function readStoredNumber(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) ? num : fallback;
  } catch {
    return fallback;
  }
}

function readStoredString(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function readStoredSensitivity(): MicrophoneSensitivityMode {
  const val = readStoredString(MIC_SENSITIVITY_KEY);
  return val === 'quiet' || val === 'noisy' || val === 'normal' ? val : 'normal';
}

export function LiveAssistantPage({
  user,
  firestoreStatus,
  onRefreshFirestore,
}: LiveAssistantPageProps) {
  const [workspaceMode, setWorkspaceMode] = useState<'call' | 'test'>('call');
  const [liveState, setLiveState] = useState<LiveConnectionState>('idle');
  const [micOn, setMicOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  // Smart Barge-In keeps mic active with echo-fingerprint + AEC VAD so customer can interrupt anytime.
  // Toggle to Strict Echo Guard if a loud 2-phone speakerphone feeds back TTS into the mic.
  const [strictEchoGuard, setStrictEchoGuard] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);

  const [statusMessage, setStatusMessage] = useState('Ready to start a live customer call');
  const [errorMsg, setErrorMsg] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [interimCustomer, setInterimCustomer] = useState('');
  const [textDraft, setTextDraft] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [savingSummary, setSavingSummary] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  // Voice & Smart Listening Preferences
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [preferredVoiceURI, setPreferredVoiceURI] = useState<string>(() =>
    readStoredString(VOICE_PREF_KEY)
  );
  const [silenceWindowMs, setSilenceWindowMs] = useState<number>(() =>
    readStoredNumber(SILENCE_PREF_KEY, 1000)
  );
  const [speechRate, setSpeechRate] = useState<number>(() => readStoredNumber(RATE_PREF_KEY, 0.97));
  const [micSensitivity, setMicSensitivity] = useState<MicrophoneSensitivityMode>(() =>
    readStoredSensitivity()
  );
  const [recognitionLang, setRecognitionLang] = useState<string>(
    () => readStoredString(REC_LANG_KEY) || 'en-US'
  );
  const [quietSpeechHint, setQuietSpeechHint] = useState(false);
  const [onDeviceSpeechStatus, setOnDeviceSpeechStatus] =
    useState<OnDeviceSpeechAvailability>('unsupported');
  const [installingVoicePack, setInstallingVoicePack] = useState(false);
  const [liveMicLevel, setLiveMicLevel] = useState<number | null>(null);

  // Microphone Test & Calibration state (runs only when user opens test outside live calls)
  const [isCalibratingMic, setIsCalibratingMic] = useState(false);
  const [micReading, setMicReading] = useState<MicrophoneCalibrationReading | null>(null);
  const [micCalibrationError, setMicCalibrationError] = useState('');
  const [isTestingDrawerVoice, setIsTestingDrawerVoice] = useState(false);

  // Offline / Slow Network & Sync Queue State
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSlowNetwork, setIsSlowNetwork] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [localLibraryCached, setLocalLibraryCached] = useState(false);
  const [storageInfoText, setStorageInfoText] = useState('');
  const [loadedKbEntries, setLoadedKbEntries] = useState<SalesLibraryEntry[]>(STARTER_SALES_LIBRARY);

  // Test Mode state
  const [testInput, setTestInput] = useState('');
  const [testResult, setTestResult] = useState<MatchResult | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);

  const voiceCaps = useMemo(() => detectBrowserVoiceCapabilities(), []);
  const libraryMeta = useMemo(() => getLibraryArchitectureMeta(loadedKbEntries), [loadedKbEntries]);
  const ownerVoiceSlotProfile = useMemo(() => new CustomClonedVoiceProvider().getProfile(), []);

  const voiceAnalysis = useMemo(
    () =>
      analyzeAvailableVoices(availableVoices, {
        preferredVoiceURI: preferredVoiceURI || null,
        preferLocal: !isOnline,
      }),
    [availableVoices, preferredVoiceURI, isOnline]
  );

  // Mutable refs for real-time audio pipeline, turn manager, voice identity & persistence
  const activeLibraryRef = useRef<SalesLibraryEntry[]>(STARTER_SALES_LIBRARY);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const vadMonitorRef = useRef<LiveVadController | null>(null);
  const calibrationCtrlRef = useRef<MicrophoneCalibrationController | null>(null);
  const voiceProviderRef = useRef<VoiceIdentityProvider>(new BrowserFemaleVoiceProvider());
  const turnManagerRef = useRef<VoiceTurnManager | null>(null);

  const restartTimerRef = useRef<number | null>(null);
  const recognitionStartTimeoutRef = useRef<number | null>(null);
  const isCallActiveRef = useRef(false);
  const isRecognizingRef = useRef(false);
  const isRestartingRef = useRef(false);
  const isAiSpeakingRef = useRef(false);
  const aiSpeakingUntilMsRef = useRef(0);
  const consecutiveNoSpeechRef = useRef(0);
  const consecutiveRecErrorsRef = useRef(0);
  const startupStallsRef = useRef(0);
  const transientNetworkRetryRef = useRef(0);
  const fatalRecStoppedRef = useRef(false);
  const forceLocalSpeechRef = useRef(false);
  const vadHardwareYieldedRef = useRef(false);

  // Conversation Memory for multi-turn context without repeated greetings/questions
  const conversationMemoryRef = useRef<ConversationMemory>(createInitialConversationMemory());
  const continuityRef = useRef<SessionContinuityManager | null>(null);

  const micOnRef = useRef(micOn);
  const speakerOnRef = useRef(speakerOn);
  const strictEchoGuardRef = useRef(strictEchoGuard);
  const silenceWindowRef = useRef(silenceWindowMs);
  const preferredVoiceURIRef = useRef(preferredVoiceURI);
  const speechRateRef = useRef(speechRate);
  const micSensitivityRef = useRef(micSensitivity);
  const recognitionLangRef = useRef(recognitionLang);
  const isOnlineRef = useRef(isOnline);
  const onDeviceSpeechStatusRef = useRef(onDeviceSpeechStatus);
  const userRef = useRef(user);

  const conversationIdRef = useRef<string | null>(null);
  const startedAtMsRef = useRef<number | null>(null);
  const messagesRef = useRef<LiveMessage[]>([]);
  const orderCounterRef = useRef(0);
  const syncMutexRef = useRef(false);
  const needsResyncRef = useRef(false);
  const createdRemoteConvIdsRef = useRef<Set<string>>(new Set());
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);

  // Warm up starter index immediately (0ms boot), then load all 50,000 entries asynchronously in background
  useEffect(() => {
    void (async () => {
      const stats = await cacheSalesLibraryInBatches(STARTER_SALES_LIBRARY, 40);
      const cached = await loadCachedSalesLibraryOffline();
      if (cached && cached.length >= STARTER_SALES_LIBRARY.length) {
        await prewarmLibraryIndexAsync(cached, 2000);
        activeLibraryRef.current = cached;
      } else {
        await prewarmLibraryIndexAsync(activeLibraryRef.current, 2000);
      }
      setLocalLibraryCached(stats.cached);

      // Hydrate full 50,000-entry KB from IndexedDB or /kb/*.json without blocking UI
      const fullKb = await loadFullKnowledgeBaseInBackground();
      if (fullKb.entries.length > activeLibraryRef.current.length) {
        await prewarmLibraryIndexAsync(fullKb.entries, 2000);
        activeLibraryRef.current = fullKb.entries;
        setLoadedKbEntries(fullKb.entries);
        setLocalLibraryCached(true);
      }

      const quota = await getBrowserStorageQuotaEstimate();
      if (quota.supported) {
        setStorageInfoText(`${quota.usageMB} MB used / ${quota.quotaMB} MB browser quota`);
      }
    })();
    void getPendingSyncSnapshot().then((snap) => setPendingSyncCount(snap.pendingCount));
    void checkOnDeviceEnglishAvailability().then((status) => {
      onDeviceSpeechStatusRef.current = status;
      setOnDeviceSpeechStatus(status);
    });
  }, []);

  // Load and track browser TTS voices dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    const refreshVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setAvailableVoices(list);
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  // Track browser online / offline / slow-connection status without interrupting speech
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const checkConnectionSpeed = () => {
      const nav = navigator as unknown as {
        connection?: { effectiveType?: string; downlink?: number };
      };
      const eff = nav.connection?.effectiveType;
      setIsSlowNetwork(eff === 'slow-2g' || eff === '2g');
    };

    const handleOnline = () => {
      setIsOnline(true);
      isOnlineRef.current = true;
      retryCountRef.current = 0;
      checkConnectionSpeed();
      void onRefreshFirestore();
      if (userRef.current) {
        void flushPendingToFirestore(userRef.current);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      isOnlineRef.current = false;
      setIsSlowNetwork(false);
    };

    checkConnectionSpeed();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const navConn = (
      navigator as unknown as {
        connection?: EventTarget;
      }
    ).connection;
    navConn?.addEventListener?.('change', checkConnectionSpeed);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      navConn?.removeEventListener?.('change', checkConnectionSpeed);
    };
  }, [onRefreshFirestore]);

  // Keep VoiceTurnManager synced with user sensitivity, echo guard & silence window
  function getTurnManager(): VoiceTurnManager {
    if (!turnManagerRef.current) {
      turnManagerRef.current = new VoiceTurnManager({
        onInterimChange: (preview) => setInterimCustomer(preview),
        onCancelAiPlayback: (reason) => {
          voiceProviderRef.current.cancel();
          isAiSpeakingRef.current = false;
          aiSpeakingUntilMsRef.current = 0;
          if (isCallActiveRef.current) {
            setLiveState('listening');
            setStatusMessage(
              reason === 'case2_pre_speech_yield'
                ? 'Customer speaking — yielding floor...'
                : reason === 'case1_barge_in'
                ? 'Customer interrupted — listening...'
                : 'AI voice stopped — Listening for customer'
            );
            if (micOnRef.current && !recognitionRef.current && !fatalRecStoppedRef.current) {
              scheduleRecognitionRestart(120);
            }
          }
        },
        onCommitUserTurn: (finalText) => {
          void processCustomerUtterance(finalText, 'voice');
        },
      });
    }
    return turnManagerRef.current;
  }

  useEffect(() => {
    micOnRef.current = micOn;
    if (!isCallActiveRef.current) return;
    if (!micOn) {
      stopRecognitionInstance();
      void stopLiveVadIfActive();
      setInterimCustomer('');
      if (!isAiSpeakingRef.current) {
        setStatusMessage('Microphone muted — Tap Mic ON or type below');
      }
    } else if (!isAiSpeakingRef.current || !strictEchoGuardRef.current) {
      fatalRecStoppedRef.current = false;
      consecutiveRecErrorsRef.current = 0;
      startRecognitionSession();
      void ensureLiveVadStarted();
    }
  }, [micOn]);

  useEffect(() => {
    speakerOnRef.current = speakerOn;
    if (!speakerOn) {
      voiceProviderRef.current.cancel();
      isAiSpeakingRef.current = false;
      aiSpeakingUntilMsRef.current = 0;
      turnManagerRef.current?.finishAiPlayback();
      if (isCallActiveRef.current) {
        setLiveState('listening');
        setStatusMessage(
          micOnRef.current
            ? 'Speaker muted — Listening for customer voice'
            : 'Speaker & Mic muted'
        );
        if (micOnRef.current) startRecognitionSession();
      }
    }
  }, [speakerOn]);

  useEffect(() => {
    strictEchoGuardRef.current = strictEchoGuard;
    turnManagerRef.current?.setConfig({ strictEchoGuard });
  }, [strictEchoGuard]);

  useEffect(() => {
    silenceWindowRef.current = silenceWindowMs;
    turnManagerRef.current?.setConfig({ baseSilenceWindowMs: silenceWindowMs });
    try {
      window.localStorage.setItem(SILENCE_PREF_KEY, String(silenceWindowMs));
    } catch {
      // Ignore storage error
    }
  }, [silenceWindowMs]);

  useEffect(() => {
    preferredVoiceURIRef.current = preferredVoiceURI;
    try {
      window.localStorage.setItem(VOICE_PREF_KEY, preferredVoiceURI);
    } catch {
      // Ignore storage error
    }
  }, [preferredVoiceURI]);

  useEffect(() => {
    speechRateRef.current = speechRate;
    try {
      window.localStorage.setItem(RATE_PREF_KEY, String(speechRate));
    } catch {
      // Ignore storage error
    }
  }, [speechRate]);

  useEffect(() => {
    micSensitivityRef.current = micSensitivity;
    turnManagerRef.current?.setConfig({ sensitivity: micSensitivity });
    try {
      window.localStorage.setItem(MIC_SENSITIVITY_KEY, micSensitivity);
    } catch {
      // Ignore storage error
    }
  }, [micSensitivity]);

  useEffect(() => {
    recognitionLangRef.current = recognitionLang;
    try {
      window.localStorage.setItem(REC_LANG_KEY, recognitionLang);
    } catch {
      // Ignore storage error
    }
  }, [recognitionLang]);

  useEffect(() => {
    userRef.current = user;
    if (user && isOnlineRef.current) {
      void flushPendingToFirestore(user);
    }
  }, [user]);

  useEffect(() => {
    let timer: number | undefined;
    let rotationCheckCounter = 0;
    if (liveState === 'listening' || liveState === 'processing' || liveState === 'ai_speaking') {
      timer = window.setInterval(() => {
        if (startedAtMsRef.current) {
          setElapsedSeconds(Math.floor((Date.now() - startedAtMsRef.current) / 1000));
        }
        rotationCheckCounter += 1;
        // Every 10s check whether a proactive quiet-gap ASR segment rotation is due (keeps 1-hour calls reliable)
        if (
          rotationCheckCounter % 10 === 0 &&
          isCallActiveRef.current &&
          micOnRef.current &&
          continuityRef.current &&
          turnManagerRef.current
        ) {
          const mgr = turnManagerRef.current;
          if (
            continuityRef.current.shouldProactivelyRotate({
              phase: mgr.getPhase(),
              bufferedPreview: mgr.getBufferedPreview(),
            })
          ) {
            const handoff = continuityRef.current.rotateSegment({
              reason: 'proactive_age',
              memory: conversationMemoryRef.current,
              messages: messagesRef.current,
            });
            const snap = continuityRef.current.toSnapshot();
            void saveSessionCheckpoint({
              id: snap.conversationId,
              snapshot: snap,
              summary: handoff.summaryData,
              updatedAtMs: Date.now(),
            });
            stopRecognitionInstance();
            scheduleRecognitionRestart(90);
          }
        }
      }, 1000);
    }
    return () => {
      if (timer) window.clearInterval(timer);
    };
  }, [liveState]);

  // Monitor mid-call microphone disconnect or revoked permissions cleanly
  useEffect(() => {
    if (typeof navigator === 'undefined') return undefined;
    const handleDeviceChange = async () => {
      if (!isCallActiveRef.current || !navigator.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasAudioInput = devices.some((d) => d.kind === 'audioinput');
        if (!hasAudioInput) {
          failVoiceSession(
            'Microphone disconnected',
            'Your microphone was disconnected during the call. Reconnect a microphone and tap Retry Voice Listening, or use Text Chat below.'
          );
        }
      } catch {
        // Ignore device enumeration failure
      }
    };

    const mediaDevices = navigator.mediaDevices;
    mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    let permStatus: PermissionStatus | null = null;
    const handlePermChange = () => {
      if (permStatus?.state === 'denied' && isCallActiveRef.current) {
        failVoiceSession(
          'Microphone permission revoked',
          'Microphone permission was revoked while listening. Re-enable permission in your browser settings, or use Text Chat below.'
        );
      }
    };
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      void navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          permStatus = status;
          permStatus.addEventListener?.('change', handlePermChange);
        })
        .catch(() => {
          // Ignore unsupported Permissions API query
        });
    }

    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        isCallActiveRef.current &&
        micOnRef.current &&
        !fatalRecStoppedRef.current &&
        !recognitionRef.current &&
        !(strictEchoGuardRef.current && isAiSpeakingRef.current)
      ) {
        scheduleRecognitionRestart(220);
        void ensureLiveVadStarted();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      permStatus?.removeEventListener?.('change', handlePermChange);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      isCallActiveRef.current = false;
      turnManagerRef.current?.endCall();
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      if (calibrationCtrlRef.current) {
        void calibrationCtrlRef.current.stop();
        calibrationCtrlRef.current = null;
      }
      void stopLiveVadIfActive();
      stopRecognitionInstance();
      voiceProviderRef.current.cancel();
    };
  }, []);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, interimCustomer]);

  function clearRecognitionStartTimeout() {
    if (recognitionStartTimeoutRef.current !== null) {
      window.clearTimeout(recognitionStartTimeoutRef.current);
      recognitionStartTimeoutRef.current = null;
    }
  }

  async function stopLiveVadIfActive() {
    if (vadMonitorRef.current) {
      const ctrl = vadMonitorRef.current;
      vadMonitorRef.current = null;
      await ctrl.stop();
    }
    setLiveMicLevel(null);
  }

  async function ensureLiveVadStarted() {
    if (
      !isCallActiveRef.current ||
      !micOnRef.current ||
      vadHardwareYieldedRef.current ||
      vadMonitorRef.current?.isActive()
    ) {
      return;
    }
    const ctrl = await startLiveVadMonitor({
      getSensitivity: () => micSensitivityRef.current,
      onLevel: (reading: LiveAudioLevelReading) => {
        if (!isCallActiveRef.current) return;
        setLiveMicLevel(reading.volumePercent);
      },
      onSpeechStart: () => {
        if (!isCallActiveRef.current || !micOnRef.current) return;
        getTurnManager().handleVadSpeechStart();
      },
      onSpeechEnd: () => {
        if (!isCallActiveRef.current) return;
        getTurnManager().handleVadSpeechEnd();
      },
      onHardwareYielded: () => {
        vadHardwareYieldedRef.current = true;
        vadMonitorRef.current = null;
        setLiveMicLevel(null);
      },
    });
    if (ctrl && isCallActiveRef.current && micOnRef.current) {
      vadMonitorRef.current = ctrl;
    } else if (ctrl) {
      await ctrl.stop();
    }
  }

  function stopRecognitionInstance() {
    clearRecognitionStartTimeout();
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    isRestartingRef.current = false;
    isRecognizingRef.current = false;
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onstart = null;
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore already stopped recognition
        }
      }
    }
  }

  function scheduleRecognitionRestart(delayMs = 280) {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
    }
    isRestartingRef.current = true;
    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null;
      isRestartingRef.current = false;
      if (!isCallActiveRef.current || !micOnRef.current || fatalRecStoppedRef.current) return;
      if (strictEchoGuardRef.current && isAiSpeakingRef.current) return;
      startRecognitionSession();
    }, delayMs);
  }

  function failVoiceSession(statusText: string, detailMessage: string) {
    fatalRecStoppedRef.current = true;
    isCallActiveRef.current = false;
    isRecognizingRef.current = false;
    isRestartingRef.current = false;
    turnManagerRef.current?.markError();
    void stopLiveVadIfActive();
    stopRecognitionInstance();
    setInterimCustomer('');
    setLiveState('error');
    setStatusMessage(statusText);
    setErrorMsg(detailMessage);
  }

  function startRecognitionSession() {
    if (!voiceCaps.recognitionConstructor) return;
    if (!isCallActiveRef.current || !micOnRef.current || fatalRecStoppedRef.current) return;
    if (recognitionRef.current || isRecognizingRef.current) return;

    try {
      const recognition = new voiceCaps.recognitionConstructor();
      // iOS Safari webkitSpeechRecognition drops streams in continuous=true; restart seamlessly in onend on iOS
      recognition.continuous = !isIOSDevice();
      recognition.interimResults = true;
      recognition.lang = recognitionLangRef.current || 'en-US';
      recognition.maxAlternatives = 3;

      const useLocalOnly =
        forceLocalSpeechRef.current ||
        (!isOnlineRef.current && onDeviceSpeechStatusRef.current === 'available');
      if (useLocalOnly) {
        recognition.processLocally = true;
      }

      recognitionRef.current = recognition;
      isRecognizingRef.current = true;

      // Resilient watchdog: if browser speech service stalls before onstart, yield concurrent VAD stream first and restart with capped backoff—never silently terminate multi-turn calls
      clearRecognitionStartTimeout();
      recognitionStartTimeoutRef.current = window.setTimeout(() => {
        recognitionStartTimeoutRef.current = null;
        if (recognitionRef.current === recognition && isCallActiveRef.current) {
          startupStallsRef.current += 1;
          if (!vadHardwareYieldedRef.current && vadMonitorRef.current?.isActive()) {
            vadHardwareYieldedRef.current = true;
            void stopLiveVadIfActive();
          }
          stopRecognitionInstance();
          const backoffMs = Math.min(2000, 350 * startupStallsRef.current);
          scheduleRecognitionRestart(backoffMs);
        }
      }, 6500);

      recognition.onstart = () => {
        clearRecognitionStartTimeout();
        isRecognizingRef.current = true;
        isRestartingRef.current = false;
        consecutiveRecErrorsRef.current = 0;
        startupStallsRef.current = 0;
        transientNetworkRetryRef.current = 0;
        if (isCallActiveRef.current && !isAiSpeakingRef.current) {
          setLiveState('listening');
          setStatusMessage(
            useLocalOnly
              ? 'Listening offline (on-device English)...'
              : micSensitivityRef.current === 'quiet'
              ? 'Listening patiently (Quiet-Speech sensitivity)...'
              : 'Listening...'
          );
        }
      };

      recognition.onspeechstart = () => {
        getTurnManager().handleSpeechStartEvent();
      };

      recognition.onspeechend = () => {
        getTurnManager().handleSpeechEndEvent();
      };

      recognition.onresult = (event) => {
        if (!isCallActiveRef.current || !micOnRef.current) return;
        consecutiveRecErrorsRef.current = 0;
        consecutiveNoSpeechRef.current = 0;
        startupStallsRef.current = 0;
        transientNetworkRetryRef.current = 0;
        setQuietSpeechHint(false);

        let interimChunk = '';
        const finalChunks: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const picked = pickBestSpeechAlternative(result);
          const text = picked.transcript.trim();
          if (!text) continue;

          if (
            micSensitivityRef.current === 'noisy' &&
            !result.isFinal &&
            text.length < 3 &&
            picked.confidence < 0.35
          ) {
            continue;
          }

          if (result.isFinal) {
            finalChunks.push(text);
          } else {
            interimChunk += (interimChunk ? ' ' : '') + text;
          }
        }

        if (finalChunks.length === 0 && !interimChunk) return;

        getTurnManager().handleRecognitionTranscript({
          finalChunks,
          interimChunk,
        });
      };

      recognition.onerror = (event) => {
        clearRecognitionStartTimeout();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          failVoiceSession(
            'Microphone permission denied',
            'Microphone access was blocked. Allow microphone permission in your browser site settings, or use Text Chat below.'
          );
          return;
        }
        if (event.error === 'audio-capture') {
          // If live Web Audio VAD held a competing stream on strict Android hardware, release it first and recover
          if (!vadHardwareYieldedRef.current && vadMonitorRef.current?.isActive()) {
            vadHardwareYieldedRef.current = true;
            void stopLiveVadIfActive();
            stopRecognitionInstance();
            scheduleRecognitionRestart(240);
            return;
          }
          failVoiceSession(
            'Microphone unavailable',
            'Microphone capture failed or is busy in another app. Check your device microphone, or use Text Chat below.'
          );
          return;
        }
        if (event.error === 'network') {
          if (onDeviceSpeechStatusRef.current === 'available' && !forceLocalSpeechRef.current) {
            forceLocalSpeechRef.current = true;
            stopRecognitionInstance();
            scheduleRecognitionRestart(280);
            return;
          }
          if (isOnlineRef.current && transientNetworkRetryRef.current < 4) {
            transientNetworkRetryRef.current += 1;
            stopRecognitionInstance();
            scheduleRecognitionRestart(450 * transientNetworkRetryRef.current);
            return;
          }
          failVoiceSession(
            'Speech recognition needs internet',
            'Browser speech-to-text could not reach the speech service. Check your connection or use Text Chat below offline.'
          );
          return;
        }
        if (event.error === 'language-not-supported') {
          if (useLocalOnly && isOnlineRef.current) {
            forceLocalSpeechRef.current = false;
            stopRecognitionInstance();
            scheduleRecognitionRestart(280);
            return;
          }
          failVoiceSession(
            'English speech recognition unavailable',
            'English voice recognition is not available in this browser engine. Please use Text Chat below.'
          );
          return;
        }
        if (event.error === 'no-speech') {
          consecutiveNoSpeechRef.current += 1;
          if (consecutiveNoSpeechRef.current >= 2) {
            setQuietSpeechHint(true);
          }
          return;
        }
        if (event.error === 'aborted') {
          consecutiveRecErrorsRef.current += 1;
          // Auto-recover transient abort cycles gracefully without terminating active multi-turn calls
        }
      };

      recognition.onend = () => {
        clearRecognitionStartTimeout();
        isRecognizingRef.current = false;
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }

        const mgr = getTurnManager();
        if (mgr.getBufferedPreview().length > 0) {
          mgr.scheduleSilenceCommit();
        }

        if (
          isCallActiveRef.current &&
          micOnRef.current &&
          !fatalRecStoppedRef.current &&
          !(strictEchoGuardRef.current && isAiSpeakingRef.current)
        ) {
          if (
            (consecutiveRecErrorsRef.current > 0 || transientNetworkRetryRef.current > 0) &&
            continuityRef.current
          ) {
            const handoff = continuityRef.current.rotateSegment({
              reason: transientNetworkRetryRef.current > 0 ? 'network_drop' : 'asr_error',
              memory: conversationMemoryRef.current,
              messages: messagesRef.current,
            });
            const snap = continuityRef.current.toSnapshot();
            void saveSessionCheckpoint({
              id: snap.conversationId,
              snapshot: snap,
              summary: handoff.summaryData,
              updatedAtMs: Date.now(),
            });
          }
          const restartDelay =
            consecutiveRecErrorsRef.current > 0
              ? Math.min(1800, 320 * Math.pow(2, Math.min(3, consecutiveRecErrorsRef.current - 1)))
              : consecutiveNoSpeechRef.current > 2
              ? 650
              : consecutiveNoSpeechRef.current > 0
              ? 420
              : 240;
          scheduleRecognitionRestart(restartDelay);
        }
      };

      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      isRecognizingRef.current = false;
      clearRecognitionStartTimeout();
      const errName = err instanceof Error ? err.name : '';
      if (
        (errName === 'InvalidStateError' || /already started/i.test(String(err))) &&
        consecutiveRecErrorsRef.current < 8 &&
        isCallActiveRef.current &&
        micOnRef.current
      ) {
        consecutiveRecErrorsRef.current += 1;
        scheduleRecognitionRestart(Math.min(1500, 320 * consecutiveRecErrorsRef.current));
        return;
      }
      failVoiceSession(
        'Could not start speech recognition',
        err instanceof Error
          ? `${err.message} You can retry or continue using Text Chat below.`
          : 'Could not start browser speech recognition. You can retry or continue using Text Chat below.'
      );
    }
  }

  async function refreshPendingSyncBadge() {
    const snap = await getPendingSyncSnapshot();
    setPendingSyncCount(snap.pendingCount);
  }

  async function flushPendingToFirestore(activeUser: User) {
    if (syncMutexRef.current) {
      needsResyncRef.current = true;
      return;
    }
    if (!isOnlineRef.current) return;
    syncMutexRef.current = true;
    needsResyncRef.current = false;
    try {
      const snap = await getPendingSyncSnapshot();
      if (snap.pendingCount === 0) {
        setPendingSyncCount(0);
        return;
      }

      const msgsByConv = new Map<string, typeof snap.messages>();
      for (const msgRec of snap.messages) {
        const list = msgsByConv.get(msgRec.conversationId) || [];
        list.push(msgRec);
        msgsByConv.set(msgRec.conversationId, list);
      }

      const handledConvIds = new Set<string>();
      const syncedMsgIds = new Set<string>();

      // Create brand-new conversations atomically alongside their queued messages
      for (const conv of snap.conversations) {
        if (conv.remoteCreated) {
          createdRemoteConvIdsRef.current.add(conv.id);
        } else if (!createdRemoteConvIdsRef.current.has(conv.id)) {
          const convMsgs = msgsByConv.get(conv.id) || [];
          const batchResult = await syncConversationBatchToFirestore({
            conversationId: conv.id,
            ownerUid: activeUser.uid,
            channel: conv.channel,
            status: conv.status,
            durationSeconds: conv.durationSeconds,
            messageCount: conv.messageCount,
            summary: conv.summary,
            messages: convMsgs.map((m) => m.message),
          });
          createdRemoteConvIdsRef.current.add(conv.id);
          await markConversationRemoteCreated(conv.id);

          if (batchResult.createdAtomically) {
            for (const msgId of batchResult.syncedMessageIds) {
              syncedMsgIds.add(msgId);
              await markMessageSynced(msgId);
            }
            if (batchResult.syncedMessageIds.length === convMsgs.length) {
              await markConversationSynced(conv.id);
              handledConvIds.add(conv.id);
            }
          }
        }
      }

      for (const msgRec of snap.messages) {
        if (syncedMsgIds.has(msgRec.id)) continue;
        if (!createdRemoteConvIdsRef.current.has(msgRec.conversationId)) {
          const alreadyCreated = await isConversationRemoteCreated(msgRec.conversationId);
          if (alreadyCreated) {
            createdRemoteConvIdsRef.current.add(msgRec.conversationId);
          } else {
            await createFirestoreConversation({
              conversationId: msgRec.conversationId,
              ownerUid: activeUser.uid,
              channel: msgRec.message.sourceMode === 'voice' ? 'live_voice' : 'text_chat',
            });
            createdRemoteConvIdsRef.current.add(msgRec.conversationId);
            await markConversationRemoteCreated(msgRec.conversationId);
          }
        }
        await appendFirestoreMessage({
          conversationId: msgRec.conversationId,
          ownerUid: activeUser.uid,
          message: msgRec.message,
          channel: msgRec.message.sourceMode === 'voice' ? 'live_voice' : 'text_chat',
        });
        createdRemoteConvIdsRef.current.add(msgRec.conversationId);
        await markConversationRemoteCreated(msgRec.conversationId);
        await markMessageSynced(msgRec.id);
      }

      for (const conv of snap.conversations) {
        if (handledConvIds.has(conv.id)) continue;
        await updateFirestoreConversation({
          conversationId: conv.id,
          status: conv.status,
          durationSeconds: conv.durationSeconds,
          messageCount: conv.messageCount,
          summary: conv.summary,
          fallbackOwnerUid: activeUser.uid,
          fallbackChannel: conv.channel,
        });
        await markConversationSynced(conv.id);
      }

      retryCountRef.current = 0;
      await refreshPendingSyncBadge();
      setSyncNotice('Offline conversation history synced to Firebase.');
    } catch {
      // Capped exponential backoff so slow/flaky network never loops endlessly or freezes UI
      retryCountRef.current += 1;
      await refreshPendingSyncBadge();
      if (retryCountRef.current <= 4 && isOnlineRef.current) {
        const delay = Math.min(30000, 3000 * Math.pow(2, retryCountRef.current - 1));
        if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          if (userRef.current && isOnlineRef.current) {
            void flushPendingToFirestore(userRef.current);
          }
        }, delay);
      }
    } finally {
      syncMutexRef.current = false;
      if (needsResyncRef.current && userRef.current && isOnlineRef.current) {
        needsResyncRef.current = false;
        void flushPendingToFirestore(userRef.current);
      }
    }
  }

  async function saveMessageLocallyAndSyncInBackground(msg: LiveMessage) {
    if (messagesRef.current.some((existing) => existing.id === msg.id)) {
      return;
    }
    messagesRef.current = [...messagesRef.current, msg];
    setMessages(messagesRef.current);

    if (!conversationIdRef.current) {
      conversationIdRef.current = makeFirestoreId('conv');
    }
    const convId = conversationIdRef.current;
    const now = Date.now();
    const startMs = startedAtMsRef.current || now;
    if (!continuityRef.current || continuityRef.current.getConversationId() !== convId) {
      continuityRef.current = new SessionContinuityManager(convId, startMs);
    }
    continuityRef.current.registerMessageId(msg.id, msg.orderIndex);
    const snap = continuityRef.current.toSnapshot(now);
    const rolling = buildRollingHandoffSummary({
      memory: conversationMemoryRef.current,
      messages: messagesRef.current,
      snapshot: snap,
      nowMs: now,
    });
    const duration = Math.floor((now - startMs) / 1000);

    // 1. Always persist immediately to local IndexedDB queue & session checkpoint (zero UI blocking)
    const activeUser = userRef.current;
    await upsertLocalConversation({
      id: convId,
      ownerUid: activeUser?.uid || 'local_pending',
      channel: msg.sourceMode === 'voice' ? 'live_voice' : 'text_chat',
      status: 'live',
      startedAtMs: startMs,
      durationSeconds: duration,
      messageCount: messagesRef.current.length,
      summary: rolling.summaryData,
      synced: false,
      updatedAtMs: now,
    });
    const inserted = await enqueueLocalMessage({
      id: msg.id,
      conversationId: convId,
      ownerUid: activeUser?.uid || 'local_pending',
      message: msg,
      synced: false,
      createdAtMs: now,
    });
    if (inserted) {
      await saveSessionCheckpoint({
        id: convId,
        snapshot: snap,
        summary: rolling.summaryData,
        updatedAtMs: now,
      });
    }
    await refreshPendingSyncBadge();

    // 2. Sync to Firebase in background only if signed in and online
    if (activeUser && isOnlineRef.current) {
      void flushPendingToFirestore(activeUser);
    }
  }

  function speakAssistantReply(replyEnglish: string, generationToken: number) {
    if (!speakerOnRef.current || !voiceProviderRef.current.isSupported()) {
      return;
    }

    const mgr = getTurnManager();
    const playbackDecision = mgr.requestStartAiPlayback(replyEnglish, generationToken);
    if (!playbackDecision.allowed) {
      // Overlap Case 2: Customer already resumed talking before playback began -> yield floor cleanly
      isAiSpeakingRef.current = false;
      if (isCallActiveRef.current) {
        setLiveState('listening');
        setStatusMessage('Customer speaking — listening...');
      }
      return;
    }

    if (strictEchoGuardRef.current) {
      stopRecognitionInstance();
    }

    isAiSpeakingRef.current = true;
    aiSpeakingUntilMsRef.current = Date.now() + 60000;
    setLiveState('ai_speaking');
    setStatusMessage('Speaking...');

    // Adapt gentle delivery pace purely to user cadence without sacrificing clarity
    const pace = mgr.getSpeakingPace();
    const adaptiveRate =
      pace === 'slow'
        ? Math.max(0.88, Number((speechRateRef.current - 0.04).toFixed(2)))
        : pace === 'fast'
        ? Math.min(1.04, Number((speechRateRef.current + 0.02).toFixed(2)))
        : speechRateRef.current;

    const started = voiceProviderRef.current.speak({
      text: replyEnglish,
      voiceURI: preferredVoiceURIRef.current || null,
      preferLocal: !isOnlineRef.current,
      rate: adaptiveRate,
      pitch: 1.03,
      onStart: () => {
        if (generationToken !== mgr.getActiveGeneration()) {
          voiceProviderRef.current.cancel();
          return;
        }
        isAiSpeakingRef.current = true;
        if (isCallActiveRef.current) {
          setLiveState('ai_speaking');
          setStatusMessage('W LORD AI speaking...');
        }
      },
      onEnd: () => {
        isAiSpeakingRef.current = false;
        aiSpeakingUntilMsRef.current = Date.now() + 240;
        mgr.finishAiPlayback(generationToken);
        continuityRef.current?.markActivity();
        if (isCallActiveRef.current && generationToken === mgr.getActiveGeneration()) {
          setLiveState('listening');
          setStatusMessage(
            micOnRef.current
              ? 'Listening...'
              : 'Microphone muted — Tap Mic ON to resume'
          );
          if (micOnRef.current && strictEchoGuardRef.current) {
            scheduleRecognitionRestart(340);
          }
        }
      },
      onError: () => {
        isAiSpeakingRef.current = false;
        aiSpeakingUntilMsRef.current = Date.now() + 200;
        mgr.finishAiPlayback(generationToken);
        if (isCallActiveRef.current) {
          setLiveState('listening');
          setStatusMessage('Listening...');
          if (micOnRef.current && strictEchoGuardRef.current) {
            scheduleRecognitionRestart(320);
          }
        }
      },
    });

    if (!started) {
      isAiSpeakingRef.current = false;
      aiSpeakingUntilMsRef.current = 0;
      mgr.finishAiPlayback(generationToken);
      if (isCallActiveRef.current) {
        setLiveState('listening');
        setStatusMessage('Listening...');
      }
    }
  }

  async function processCustomerUtterance(
    englishText: string,
    sourceMode: 'voice' | 'text'
  ) {
    const clean = englishText.trim();
    if (!clean) return;

    if (sourceMode === 'voice' && continuityRef.current?.isDuplicateTurnText(clean)) {
      return;
    }
    continuityRef.current?.markActivity();

    const mgr = getTurnManager();
    const generationToken = mgr.issueResponseGeneration();

    if (!startedAtMsRef.current) {
      startedAtMsRef.current = Date.now();
    }

    if (isCallActiveRef.current && !isAiSpeakingRef.current) {
      setLiveState('processing');
      setStatusMessage('Thinking...');
    }

    const composed = composeContextualSalesReply(
      clean,
      conversationMemoryRef.current,
      activeLibraryRef.current
    );
    conversationMemoryRef.current = composed.updatedMemory;

    const customerMsg: LiveMessage = {
      id: makeFirestoreId('msg'),
      orderIndex: orderCounterRef.current++,
      speaker: 'customer',
      englishText: clean,
      urduText: composed.customerUrduTranslation,
      sourceMode,
      timestampIso: new Date().toISOString(),
    };

    const assistantMsg: LiveMessage = {
      id: makeFirestoreId('msg'),
      orderIndex: orderCounterRef.current++,
      speaker: 'assistant',
      englishText: composed.responseEnglish,
      urduText: composed.responseUrdu,
      sourceMode,
      timestampIso: new Date().toISOString(),
    };

    // Speak immediately with full Case-2 overlap guard without waiting for database/network calls
    if (speakerOnRef.current && (sourceMode === 'voice' || isCallActiveRef.current)) {
      speakAssistantReply(composed.responseEnglish, generationToken);
    } else if (isCallActiveRef.current) {
      setLiveState('listening');
      setStatusMessage(
        micOnRef.current ? 'Listening...' : 'Microphone muted — Tap Mic ON or type below'
      );
    }

    await saveMessageLocallyAndSyncInBackground(customerMsg);
    await saveMessageLocallyAndSyncInBackground(assistantMsg);
  }

  async function stopCalibrationMonitorIfActive() {
    if (calibrationCtrlRef.current) {
      await calibrationCtrlRef.current.stop();
      calibrationCtrlRef.current = null;
    }
    setIsCalibratingMic(false);
  }

  async function startLiveConversation() {
    if (
      liveState === 'connecting' ||
      liveState === 'listening' ||
      liveState === 'processing' ||
      liveState === 'ai_speaking'
    ) {
      return;
    }

    await stopCalibrationMonitorIfActive();
    setErrorMsg('');
    setSyncNotice('');
    setQuietSpeechHint(false);
    fatalRecStoppedRef.current = false;
    forceLocalSpeechRef.current = false;
    vadHardwareYieldedRef.current = false;
    consecutiveNoSpeechRef.current = 0;
    consecutiveRecErrorsRef.current = 0;
    startupStallsRef.current = 0;
    transientNetworkRetryRef.current = 0;

    if (isOnlineRef.current) {
      void onRefreshFirestore();
    }

    if (!voiceCaps.speechRecognitionSupported) {
      setLiveState('error');
      setStatusMessage('Voice recognition unsupported in this browser');
      setErrorMsg(
        'Browser speech recognition is not supported here. Open W LORD AI in Android Chrome or desktop Chrome/Edge over HTTPS for live voice, or use Text Chat below right now.'
      );
      return;
    }

    if (!isOnlineRef.current && onDeviceSpeechStatusRef.current !== 'available') {
      setLiveState('error');
      setStatusMessage('Offline — Voice recognition requires internet');
      setErrorMsg(
        'Offline speech-to-text is not available on this device/browser unless an on-device English pack is installed. Text Chat and Test Mode work 100% offline below.'
      );
      return;
    }

    setLiveState('connecting');
    setStatusMessage('Checking microphone & audio constraints...');

    const micDiag = await verifyMicrophoneAccess();
    if (!micDiag.ok) {
      isCallActiveRef.current = false;
      setLiveState('error');
      setStatusMessage(
        micDiag.status === 'denied'
          ? 'Microphone permission denied'
          : micDiag.status === 'muted'
          ? 'Microphone muted'
          : micDiag.status === 'unavailable'
          ? 'No microphone detected'
          : 'Microphone unavailable'
      );
      setErrorMsg(micDiag.message);
      return;
    }

    if (liveState === 'ended' || liveState === 'idle' || liveState === 'error') {
      const freshId = makeFirestoreId('conv');
      const now = Date.now();
      conversationIdRef.current = freshId;
      startedAtMsRef.current = now;
      orderCounterRef.current = 0;
      messagesRef.current = [];
      conversationMemoryRef.current = createInitialConversationMemory();
      continuityRef.current = new SessionContinuityManager(freshId, now);
      setMessages([]);
      setElapsedSeconds(0);
    }

    const mgr = getTurnManager();
    mgr.setConfig({
      strictEchoGuard: strictEchoGuardRef.current,
      sensitivity: micSensitivityRef.current,
      baseSilenceWindowMs: silenceWindowRef.current,
    });
    mgr.startCall();

    setMicOn(true);
    micOnRef.current = true;
    isCallActiveRef.current = true;
    setStatusMessage('Starting voice recognition...');
    startRecognitionSession();
    void ensureLiveVadStarted();
  }

  async function endLiveConversation() {
    isCallActiveRef.current = false;
    isAiSpeakingRef.current = false;
    aiSpeakingUntilMsRef.current = 0;
    fatalRecStoppedRef.current = false;
    turnManagerRef.current?.endCall();
    setQuietSpeechHint(false);
    await stopLiveVadIfActive();
    stopRecognitionInstance();
    voiceProviderRef.current.cancel();
    setInterimCustomer('');
    setLiveState('ended');
    setStatusMessage('Conversation ended & saved');

    const finalMessages = messagesRef.current;
    const activeUser = userRef.current;
    const convId = conversationIdRef.current;
    const duration = startedAtMsRef.current
      ? Math.floor((Date.now() - startedAtMsRef.current) / 1000)
      : elapsedSeconds;

    if (convId && finalMessages.length > 0) {
      const ruleSummary = extractRuleBasedSummary(finalMessages);
      const continuitySummary = continuityRef.current
        ? buildRollingHandoffSummary({
            memory: conversationMemoryRef.current,
            messages: finalMessages,
            snapshot: continuityRef.current.toSnapshot(),
          }).summaryData
        : {};
      const summaryData = {
        ...ruleSummary,
        customerName: continuitySummary.customerName || ruleSummary.customerName,
        customerContact: continuitySummary.customerContact || ruleSummary.customerContact,
        destinationCountry:
          continuitySummary.destinationCountry || ruleSummary.destinationCountry,
        productDiscussed: continuitySummary.productDiscussed || ruleSummary.productDiscussed,
        customerRequirements:
          continuitySummary.customerRequirements || ruleSummary.customerRequirements,
        orderDiscussionSummary:
          continuitySummary.orderDiscussionSummary || ruleSummary.orderDiscussionSummary,
      };
      await upsertLocalConversation({
        id: convId,
        ownerUid: activeUser?.uid || 'local_pending',
        channel: 'live_voice',
        status: 'ended',
        startedAtMs: startedAtMsRef.current || Date.now(),
        durationSeconds: duration,
        messageCount: finalMessages.length,
        summary: summaryData,
        synced: false,
        updatedAtMs: Date.now(),
      });
      if (continuityRef.current) {
        const finalSnap = continuityRef.current.toSnapshot();
        await saveSessionCheckpoint({
          id: convId,
          snapshot: finalSnap,
          summary: summaryData,
          updatedAtMs: Date.now(),
        });
      }
      await refreshPendingSyncBadge();

      if (activeUser && isOnlineRef.current) {
        setSavingSummary(true);
        try {
          await flushPendingToFirestore(activeUser);
          setSyncNotice('Complete English + Urdu conversation saved to Firebase.');
        } finally {
          setSavingSummary(false);
        }
      } else if (!isOnlineRef.current) {
        setSyncNotice('Saved locally offline. It will sync to Firebase automatically once online.');
      }
    }
  }

  function handleInterruptAi(automatic = false) {
    getTurnManager().interruptAi(automatic ? 'case1_barge_in' : 'manual');
  }

  async function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    const clean = textDraft.trim();
    if (!clean || sendingText) return;
    setTextDraft('');
    setErrorMsg('');
    setSendingText(true);
    try {
      await processCustomerUtterance(clean, 'text');
    } finally {
      setSendingText(false);
    }
  }

  function runTestMatch(questionText: string) {
    const clean = questionText.trim();
    if (!clean) return;
    setTestInput(clean);
    const result = matchCustomerInput(clean, activeLibraryRef.current);
    setTestResult(result);
  }

  function handlePlayTestVoice() {
    if (!testResult) return;
    if (isTestingVoice) {
      voiceProviderRef.current.cancel();
      setIsTestingVoice(false);
      return;
    }
    if (!voiceProviderRef.current.isSupported()) {
      setErrorMsg('Browser English Text-to-Speech is unavailable in this browser.');
      return;
    }
    setIsTestingVoice(true);
    voiceProviderRef.current.speak({
      text: testResult.responseEnglish,
      voiceURI: preferredVoiceURIRef.current || null,
      preferLocal: !isOnline,
      rate: speechRate,
      pitch: 1.03,
      onEnd: () => setIsTestingVoice(false),
      onError: () => setIsTestingVoice(false),
    });
  }

  async function handleInstallOfflineVoicePack() {
    setInstallingVoicePack(true);
    try {
      await installOnDeviceEnglishPack();
      const updated = await checkOnDeviceEnglishAvailability();
      onDeviceSpeechStatusRef.current = updated;
      setOnDeviceSpeechStatus(updated);
    } finally {
      setInstallingVoicePack(false);
    }
  }

  async function handleToggleMicCalibration() {
    if (isCalibratingMic) {
      await stopCalibrationMonitorIfActive();
      return;
    }
    if (isCallActiveRef.current) {
      setMicCalibrationError('End the live call first before testing hardware microphone levels.');
      return;
    }
    setMicCalibrationError('');
    setMicReading(null);
    setIsCalibratingMic(true);
    const ctrl = await startMicrophoneCalibrationMonitor({
      onReading: (reading) => setMicReading(reading),
      onError: (msg) => {
        setMicCalibrationError(msg);
        setIsCalibratingMic(false);
      },
    });
    if (ctrl) {
      calibrationCtrlRef.current = ctrl;
    } else {
      setIsCalibratingMic(false);
    }
  }

  function handleTestDrawerVoice() {
    if (isTestingDrawerVoice) {
      voiceProviderRef.current.cancel();
      setIsTestingDrawerVoice(false);
      return;
    }
    if (!voiceProviderRef.current.isSupported()) {
      setErrorMsg('English Text-to-Speech is unavailable in this browser.');
      return;
    }
    setIsTestingDrawerVoice(true);
    voiceProviderRef.current.speak({
      text: 'Hello, welcome to W Lord Market. How can I help with your custom sportswear order today?',
      voiceURI: preferredVoiceURIRef.current || null,
      preferLocal: !isOnline,
      rate: speechRate,
      pitch: 1.03,
      onEnd: () => setIsTestingDrawerVoice(false),
      onError: () => setIsTestingDrawerVoice(false),
    });
  }

  async function handleConnectGoogleSync() {
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  }

  const isLiveActive =
    liveState === 'connecting' ||
    liveState === 'listening' ||
    liveState === 'processing' ||
    liveState === 'ai_speaking';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Page Header, Status Strip & Mode Switcher */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
              W LORD AI — LIVE SALES ASSISTANT
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              W Lord Market · Salman Sports SKT · Arslan Sports · Salman FKT · Sialkot, Pakistan
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setWorkspaceMode('call')}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  workspaceMode === 'call'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Call
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('test')}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  workspaceMode === 'test'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5 text-teal-700" />
                Test Mode
              </button>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {formatDuration(elapsedSeconds)}
            </div>
          </div>
        </div>

        {/* Honest Status Strip (Zero Paid AI API Required + Connection Status) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
            <span className="text-slate-500">Live Voice Status</span>
            <span
              className={`font-semibold ${
                liveState === 'listening' || liveState === 'ai_speaking'
                  ? 'text-emerald-700'
                  : liveState === 'connecting' || liveState === 'processing'
                  ? 'text-amber-700'
                  : liveState === 'error'
                  ? 'text-rose-700'
                  : 'text-slate-700'
              }`}
            >
              {liveState === 'listening'
                ? 'Listening'
                : liveState === 'processing'
                ? 'Processing'
                : liveState === 'ai_speaking'
                ? 'Speaking'
                : liveState === 'connecting'
                ? 'Connecting'
                : liveState === 'ended'
                ? 'Ended'
                : liveState === 'error'
                ? 'Error'
                : 'Standby'}
            </span>
          </div>

          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
            <span className="text-slate-500">Connection</span>
            <span
              className={`font-semibold inline-flex items-center gap-1 ${
                !isOnline
                  ? 'text-amber-700'
                  : isSlowNetwork
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  Offline · Local Active
                </>
              ) : isSlowNetwork ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  Slow · Local Active
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  Online{localLibraryCached ? ' · Cached' : ''}
                </>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
            <span className="text-slate-500">Firebase Storage</span>
            <span
              className={`font-semibold ${
                !isOnline
                  ? 'text-amber-700'
                  : user && firestoreStatus.reachable
                  ? 'text-emerald-700'
                  : firestoreStatus.offline
                  ? 'text-rose-700'
                  : 'text-amber-700'
              }`}
            >
              {!isOnline
                ? `Queued (${pendingSyncCount})`
                : user && firestoreStatus.reachable
                ? pendingSyncCount > 0
                  ? `Syncing (${pendingSyncCount})`
                  : 'Saving Live'
                : firestoreStatus.offline
                ? 'Offline'
                : 'Sign In to Save'}
            </span>
          </div>
        </div>

        {/* Browser Speech Recognition Support Notice if unsupported */}
        {!voiceCaps.speechRecognitionSupported && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
            <span>
              Voice recognition is not supported in this browser. For hands-free English voice
              listening, open in Android Chrome or desktop Chrome/Edge over HTTPS. Text Chat and
              Test Mode work offline and online in every browser.
            </span>
          </div>
        )}

        {/* Firebase Sign-In Prompt if not authenticated yet */}
        {!user && isOnline && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-amber-900">
              Sign in with Google so every customer conversation and its Urdu translation syncs to
              your private Firebase Firestore history{pendingSyncCount > 0 ? ` (${pendingSyncCount} queued locally)` : ''}.
            </p>
            <button
              type="button"
              onClick={() => void handleConnectGoogleSync()}
              className="min-h-[40px] px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-xl whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        )}

        {workspaceMode === 'call' && (
          <>
            {/* Primary Live Call Controls (Mobile Thumb Friendly) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              {!isLiveActive ? (
                <button
                  type="button"
                  onClick={() => void startLiveConversation()}
                  className="col-span-2 min-h-[52px] px-5 py-3 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <PhoneCall className="w-5 h-5" />
                  Start Live Conversation
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void endLiveConversation()}
                  className="col-span-2 min-h-[52px] px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <PhoneOff className="w-5 h-5" />
                  End Conversation
                </button>
              )}

              <button
                type="button"
                onClick={() => setMicOn((v) => !v)}
                className={`min-h-[52px] px-3 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors flex items-center justify-center gap-2 ${
                  micOn
                    ? 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {micOn ? <Mic className="w-4 h-4 text-teal-700" /> : <MicOff className="w-4 h-4" />}
                {micOn ? 'Mic ON' : 'Mic OFF'}
              </button>

              <button
                type="button"
                onClick={() => setSpeakerOn((v) => !v)}
                className={`min-h-[52px] px-3 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors flex items-center justify-center gap-2 ${
                  speakerOn
                    ? 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {speakerOn ? (
                  <Volume2 className="w-4 h-4 text-teal-700" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                {speakerOn ? 'Speaker ON' : 'Speaker OFF'}
              </button>
            </div>

            {/* Conversation Status + Barge-In / Echo Mode + Voice Settings Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <Radio
                  className={`w-4 h-4 ${
                    liveState === 'ai_speaking'
                      ? 'text-teal-700'
                      : liveState === 'listening'
                      ? 'text-emerald-700'
                      : 'text-slate-400'
                  }`}
                />
                <span className="font-medium">{statusMessage}</span>
                {liveMicLevel !== null && micOn && (
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] text-slate-500"
                    title="Live Web Audio microphone input energy"
                  >
                    <span className="w-12 h-1.5 bg-slate-200 rounded-full overflow-hidden inline-block">
                      <span
                        className="block h-full bg-emerald-600 transition-all duration-75"
                        style={{ width: `${liveMicLevel}%` }}
                      />
                    </span>
                  </span>
                )}
                {savingSummary && (
                  <span className="inline-flex items-center gap-1 text-teal-700">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving Urdu summary...
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {liveState === 'ai_speaking' && (
                  <button
                    type="button"
                    onClick={() => handleInterruptAi(false)}
                    className="min-h-[36px] px-3 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 font-medium rounded-lg inline-flex items-center gap-1"
                  >
                    <Hand className="w-3.5 h-3.5" />
                    Stop AI / Let Customer Speak
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStrictEchoGuard((v) => !v)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg border font-medium inline-flex items-center gap-1.5 ${
                    !strictEchoGuard
                      ? 'bg-teal-50 border-teal-200 text-teal-800'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                  title="Auto Barge-In lets the customer interrupt anytime; Strict Echo Guard pauses mic during TTS on loud 2-phone speakerphones."
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {strictEchoGuard ? 'Strict Echo Guard' : 'Auto Barge-In: ON'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoiceSettings((v) => !v)}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Voice &amp; Listening
                </button>
              </div>
            </div>

            {/* Compact Voice, Mic Sensitivity & Calibration Settings Drawer */}
            {showVoiceSettings && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700 block">
                      Female Support Voice
                    </span>
                    <select
                      value={preferredVoiceURI}
                      onChange={(e) => setPreferredVoiceURI(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value="">
                        Auto (Best US Female
                        {voiceAnalysis.recommendedVoice
                          ? `: ${voiceAnalysis.recommendedVoice.name}`
                          : ''}
                        )
                      </option>
                      {voiceAnalysis.englishVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang}){v.localService ? ' · Offline' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700 block">Buyer Accent / ASR</span>
                    <select
                      value={recognitionLang}
                      onChange={(e) => setRecognitionLang(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value="en-US">English (US / Global)</option>
                      <option value="en-GB">English (UK / Britain)</option>
                      <option value="en-CA">English (Canada)</option>
                      <option value="en-AU">English (Australia)</option>
                      <option value="en-IN">English (South Asia)</option>
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700 block">Mic Sensitivity</span>
                    <select
                      value={micSensitivity}
                      onChange={(e) => setMicSensitivity(e.target.value as MicrophoneSensitivityMode)}
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value="quiet">Quiet Speech (Soft voice / Far mic)</option>
                      <option value="normal">Normal (Balanced Default)</option>
                      <option value="noisy">Noisy Room (Suppress ambient spikes)</option>
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700 block">
                      Pause Wait Before Reply
                    </span>
                    <select
                      value={silenceWindowMs}
                      onChange={(e) => setSilenceWindowMs(Number(e.target.value))}
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value={800}>800 ms (Responsive)</option>
                      <option value={1000}>1000 ms (Balanced Default)</option>
                      <option value={1200}>1200 ms (Patient)</option>
                      <option value={1500}>1500 ms (Long Pauses)</option>
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700 block">Speaking Speed</span>
                    <select
                      value={speechRate}
                      onChange={(e) => setSpeechRate(Number(e.target.value))}
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value={0.9}>0.90x (Calm &amp; Clear)</option>
                      <option value={0.97}>0.97x (Natural Conversational)</option>
                      <option value={1.04}>1.04x (Brisk)</option>
                    </select>
                  </label>
                </div>

                {/* Microphone Test & Calibration + Quick Voice Test */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-800">
                        Microphone Test &amp; Calibration
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Checks hardware volume, muted status, and noise floor. (Browser SpeechRecognition manages its own internal gain.)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestDrawerVoice}
                        className="min-h-[34px] px-3 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg inline-flex items-center gap-1.5"
                      >
                        {isTestingDrawerVoice ? (
                          <>
                            <Square className="w-3 h-3 text-rose-600" />
                            Stop Sample
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 text-teal-700" />
                            Test Female Voice
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleMicCalibration()}
                        className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 ${
                          isCalibratingMic
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-teal-700 hover:bg-teal-800 text-white'
                        }`}
                      >
                        <Activity className="w-3.5 h-3.5" />
                        {isCalibratingMic ? 'Stop Mic Test' : 'Test & Calibrate Mic'}
                      </button>
                    </div>
                  </div>

                  {micCalibrationError && (
                    <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      {micCalibrationError}
                    </div>
                  )}

                  {micReading && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-700 truncate">
                          Input: {micReading.deviceLabel}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          Level {micReading.volumePercent}% ({micReading.dbfs} dBFS · Peak{' '}
                          {micReading.peakDbfs} dBFS · Floor {micReading.noiseFloorDbfs} dBFS)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-75 ${
                            micReading.isMuted
                              ? 'bg-rose-500'
                              : micReading.isTooQuiet
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                          }`}
                          style={{ width: `${micReading.volumePercent}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span
                          className={
                            micReading.isMuted || micReading.disconnected
                              ? 'text-rose-700 font-medium'
                              : micReading.isTooQuiet
                              ? 'text-amber-700 font-medium'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {micReading.verdict}
                        </span>
                        {micReading.recommendedMode !== micSensitivity && (
                          <button
                            type="button"
                            onClick={() => setMicSensitivity(micReading.recommendedMode)}
                            className="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-medium rounded-md"
                          >
                            Apply &ldquo;{micReading.recommendedMode}&rdquo; mode
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[10px] text-slate-500">
                        <span>
                          Auto Gain (AGC):{' '}
                          <strong className="text-slate-700">
                            {micReading.appliedSettings.autoGainControl === true
                              ? 'Active'
                              : micReading.supportedConstraints.autoGainControl
                              ? 'Supported'
                              : 'Browser N/A'}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Noise Suppression:{' '}
                          <strong className="text-slate-700">
                            {micReading.appliedSettings.noiseSuppression === true
                              ? 'Active'
                              : micReading.supportedConstraints.noiseSuppression
                              ? 'Supported'
                              : 'Browser N/A'}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Echo Cancellation:{' '}
                          <strong className="text-slate-700">
                            {micReading.appliedSettings.echoCancellation === true
                              ? 'Active'
                              : micReading.supportedConstraints.echoCancellation
                              ? 'Supported'
                              : 'Browser N/A'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-1 border-t border-slate-200/80 text-[11px] text-slate-600">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      Active TTS:{' '}
                      <span className="font-semibold text-slate-800">
                        {voiceAnalysis.recommendedVoice
                          ? `${voiceAnalysis.recommendedVoice.name} (${
                              voiceAnalysis.selectedVoiceIsLocal ? 'Local / Offline' : 'Browser Voice'
                            })`
                          : 'Browser Default English'}
                      </span>
                      {!voiceAnalysis.hasSuitableFemaleVoice && availableVoices.length > 0 && (
                        <span className="text-amber-700 ml-1.5">
                          — No dedicated female voice was reported by this device; using best
                          available English fallback.
                        </span>
                      )}
                      {storageInfoText && (
                        <span className="text-slate-400 ml-1.5">· {storageInfoText}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span>
                        Offline Speech-to-Text:{' '}
                        <strong className="text-slate-800">
                          {onDeviceSpeechStatus === 'available'
                            ? 'On-device English ready'
                            : onDeviceSpeechStatus === 'downloadable'
                            ? 'English pack downloadable'
                            : onDeviceSpeechStatus === 'downloading'
                            ? 'Downloading pack...'
                            : 'Requires internet (Text Chat works offline)'}
                        </strong>
                      </span>
                      {onDeviceSpeechStatus === 'downloadable' && (
                        <button
                          type="button"
                          disabled={installingVoicePack}
                          onClick={() => void handleInstallOfflineVoicePack()}
                          className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white rounded-md inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          {installingVoicePack ? 'Installing...' : 'Install Pack'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    <span className="font-medium text-slate-700">{ownerVoiceSlotProfile.label}:</span>{' '}
                    {ownerVoiceSlotProfile.disclosureText}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            {liveState === 'error' && voiceCaps.speechRecognitionSupported && (
              <button
                type="button"
                onClick={() => void startLiveConversation()}
                className="min-h-[34px] px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Voice Listening
              </button>
            )}
          </div>
        )}

        {quietSpeechHint && isLiveActive && !errorMsg && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              No voice detected yet—speak clearly closer to the mic, switch to Quiet Speech sensitivity, or type in Text Chat below.
            </span>
            {micSensitivity !== 'quiet' && (
              <button
                type="button"
                onClick={() => setMicSensitivity('quiet')}
                className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 font-medium rounded-lg whitespace-nowrap"
              >
                Enable Quiet Speech
              </button>
            )}
          </div>
        )}

        {syncNotice && !errorMsg && (
          <div className="bg-teal-50 border border-teal-200 rounded-xl p-2.5 text-xs text-teal-800">
            {syncNotice}
          </div>
        )}
      </section>

      {workspaceMode === 'test' ? (
        /* Owner Test Mode: Sample Question -> Matched English Answer, Confidence %, and Urdu Translation */
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Test Mode — Rule-Based Matching &amp; Urdu Check
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Active library loaded: {libraryMeta.loadedStarterEntries.toLocaleString()} entries ·{' '}
                {libraryMeta.totalAlternativePhrases.toLocaleString()} phrasings · Target:{' '}
                {libraryMeta.targetCapacity.toLocaleString()} entries
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runTestMatch(testInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              placeholder="Type a sample customer question in English..."
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={!testInput.trim()}
              className="min-h-[44px] px-5 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-sm font-medium rounded-xl whitespace-nowrap shrink-0"
            >
              Test Match
            </button>
          </form>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">Quick sample questions:</div>
            <div className="flex flex-wrap gap-2">
              {QUICK_TEST_QUESTIONS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => runTestMatch(sample)}
                  className="min-h-[36px] px-3 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-left transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {testResult ? (
            <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-slate-50/70">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  {testResult.matchTier === 'reliable' || testResult.matched ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 ${
                        testResult.matchTier === 'clarify' ? 'text-teal-700' : 'text-amber-700'
                      }`}
                    />
                  )}
                  <span
                    className={`font-semibold ${
                      testResult.matchTier === 'reliable' || testResult.matched
                        ? 'text-emerald-800'
                        : testResult.matchTier === 'clarify'
                        ? 'text-teal-800'
                        : 'text-amber-800'
                    }`}
                  >
                    {testResult.matchTier === 'reliable' || testResult.matched
                      ? 'Reliable Library Match (80%+)'
                      : testResult.matchTier === 'clarify'
                      ? 'Clarifying Question (60%–79%)'
                      : 'No Reliable Match — Safe Team Fallback'}
                  </span>
                </div>
                <div className="text-slate-600 font-mono tabular-nums">
                  Confidence: <span className="font-bold text-slate-900">{testResult.confidence}%</span>
                  {testResult.entryId ? ` · ${testResult.entryId} · ${testResult.category}` : ''}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Approved English Response (W LORD AI)
                  </span>
                  <button
                    type="button"
                    onClick={handlePlayTestVoice}
                    className="min-h-[36px] px-3 py-1 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 rounded-lg inline-flex items-center gap-1.5"
                  >
                    {isTestingVoice ? (
                      <>
                        <Square className="w-3.5 h-3.5 text-rose-600" />
                        Stop Voice
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-teal-700" />
                        Hear Female Voice
                      </>
                    )}
                  </button>
                </div>
                <p className="text-sm text-slate-900 bg-white border border-slate-200 rounded-xl p-3 leading-relaxed">
                  {testResult.responseEnglish}
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-500 block">
                  Urdu Translation (اردو ترجمہ)
                </span>
                <p
                  dir="rtl"
                  className="text-sm sm:text-base text-slate-900 bg-white border border-slate-200 rounded-xl p-3 leading-relaxed text-right font-medium"
                >
                  {testResult.responseUrdu}
                </p>
              </div>

              {testResult.matchedPhrase && (
                <div className="text-xs text-slate-500 pt-1 border-t border-slate-200/70">
                  Matched phrasing: &ldquo;{testResult.matchedPhrase}&rdquo;
                  {testResult.matchedKeywords.length > 0
                    ? ` · Keywords: ${testResult.matchedKeywords.join(', ')}`
                    : ''}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
              Enter or tap a sample question above to test matching confidence, English response,
              Urdu translation, and natural female browser speech output. (Test Mode does not write
              to customer history.)
            </div>
          )}
        </section>
      ) : (
        /* Simple Customer Conversation Screen (English Only) */
        <section className="bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[360px] max-h-[58vh]">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold text-slate-800">
              Customer Conversation (English Transcript)
            </span>
            <span>Two-Phone &amp; Hands-Free Listening Ready</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && !interimCustomer ? (
              <div className="py-10 text-center space-y-2 max-w-md mx-auto">
                <p className="text-sm font-medium text-slate-700">
                  Press &ldquo;Start Live Conversation&rdquo; or send a text message below.
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  For SIM calls: put the customer call on speakerphone on Phone 1, keep this page
                  open on Phone 2, and press Start Live. W LORD AI waits patiently until the
                  customer finishes speaking and replies in a natural female voice.
                </p>
              </div>
            ) : (
              <>
                {messages.map((m) => {
                  const isCustomer = m.speaker === 'customer';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                          isCustomer
                            ? 'bg-slate-100 text-slate-900'
                            : 'bg-slate-900 text-white'
                        }`}
                      >
                        {m.englishText}
                      </div>
                      <div className="mt-1 px-1 text-[11px] text-slate-500 flex items-center gap-1.5">
                        <span>{isCustomer ? 'Customer' : 'W LORD AI'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Date(m.timestampIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {interimCustomer && (
                  <div className="flex flex-col items-start">
                    <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm bg-slate-50 border border-dashed border-slate-300 text-slate-600">
                      {interimCustomer}
                    </div>
                    <span className="mt-1 px-1 text-[11px] text-slate-400">
                      Listening (waiting for customer to finish)...
                    </span>
                  </div>
                )}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Text Chat Option (works fully offline too) */}
          <form
            onSubmit={handleSendText}
            className="p-3 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex items-center gap-2"
          >
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Text Chat option: type a customer message in English..."
              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={!textDraft.trim() || sendingText}
              className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-medium rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {sendingText ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
