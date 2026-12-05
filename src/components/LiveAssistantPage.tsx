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
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { signInWithPopup } from 'firebase/auth';
import {
  appendFirestoreMessage,
  createFirestoreConversation,
  googleProvider,
  makeFirestoreId,
  updateFirestoreConversation,
  auth,
} from '../firebase';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from '../data/salesLibrary';
import { matchCustomerInput } from '../utils/matchingEngine';
import {
  composeContextualSalesReply,
  createInitialConversationMemory,
  type ConversationMemory,
} from '../utils/conversationEngine';
import { extractRuleBasedSummary } from '../utils/urduAndSummary';
import {
  analyzeAvailableVoices,
  checkAndRequestMicrophone,
  checkOnDeviceEnglishAvailability,
  detectBrowserVoiceCapabilities,
  installOnDeviceEnglishPack,
  isLikelyAiEchoTranscript,
  speakNaturalEnglish,
  stopBrowserSpeech,
  type BrowserSpeechRecognition,
  type OnDeviceSpeechAvailability,
} from '../utils/browserSpeech';
import {
  cacheSalesLibraryOffline,
  enqueueLocalMessage,
  getPendingSyncSnapshot,
  isConversationRemoteCreated,
  loadCachedSalesLibraryOffline,
  markConversationRemoteCreated,
  markConversationSynced,
  markMessageSynced,
  upsertLocalConversation,
} from '../utils/offlineStorage';
import type { LiveConnectionState, LiveMessage, MatchResult, SalesLibraryEntry } from '../types';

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
    readStoredNumber(SILENCE_PREF_KEY, 900)
  );
  const [speechRate, setSpeechRate] = useState<number>(() => readStoredNumber(RATE_PREF_KEY, 0.97));
  const [onDeviceSpeechStatus, setOnDeviceSpeechStatus] =
    useState<OnDeviceSpeechAvailability>('unsupported');
  const [installingVoicePack, setInstallingVoicePack] = useState(false);

  // Offline / Slow Network & Sync Queue State
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSlowNetwork, setIsSlowNetwork] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [localLibraryCached, setLocalLibraryCached] = useState(false);

  // Test Mode state
  const [testInput, setTestInput] = useState('');
  const [testResult, setTestResult] = useState<MatchResult | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);

  const voiceCaps = useMemo(() => detectBrowserVoiceCapabilities(), []);
  const libraryMeta = useMemo(() => getLibraryArchitectureMeta(), []);

  const voiceAnalysis = useMemo(
    () =>
      analyzeAvailableVoices(availableVoices, {
        preferredVoiceURI: preferredVoiceURI || null,
        preferLocal: !isOnline,
      }),
    [availableVoices, preferredVoiceURI, isOnline]
  );

  // Mutable refs for real-time audio state machine, utterance buffering & sync
  const activeLibraryRef = useRef<SalesLibraryEntry[]>(STARTER_SALES_LIBRARY);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const recognitionStartTimeoutRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const isCallActiveRef = useRef(false);
  const isAiSpeakingRef = useRef(false);
  const aiSpeakingUntilMsRef = useRef(0);
  const currentAiUtteranceRef = useRef('');
  const consecutiveNoSpeechRef = useRef(0);
  const consecutiveRecErrorsRef = useRef(0);
  const fatalRecStoppedRef = useRef(false);
  const forceLocalSpeechRef = useRef(false);

  // Utterance accumulator so short pauses within a sentence never trigger premature replies
  const pendingFinalPartsRef = useRef<string[]>([]);
  const lastInterimTextRef = useRef('');
  const lastVoiceEnergyMsRef = useRef(0);

  // Conversation Memory for multi-turn context without repeated greetings/questions
  const conversationMemoryRef = useRef<ConversationMemory>(createInitialConversationMemory());

  const micOnRef = useRef(micOn);
  const speakerOnRef = useRef(speakerOn);
  const strictEchoGuardRef = useRef(strictEchoGuard);
  const silenceWindowRef = useRef(silenceWindowMs);
  const preferredVoiceURIRef = useRef(preferredVoiceURI);
  const speechRateRef = useRef(speechRate);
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

  // Warm up in-memory index + cache library in IndexedDB on mount
  useEffect(() => {
    void (async () => {
      const stats = await cacheSalesLibraryOffline(STARTER_SALES_LIBRARY);
      const cached = await loadCachedSalesLibraryOffline();
      if (cached && cached.length >= STARTER_SALES_LIBRARY.length) {
        activeLibraryRef.current = cached;
      }
      matchCustomerInput('', activeLibraryRef.current);
      setLocalLibraryCached(stats.cached);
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

  useEffect(() => {
    micOnRef.current = micOn;
    if (!isCallActiveRef.current) return;
    if (!micOn) {
      clearSilenceTimer();
      stopRecognitionInstance();
      setInterimCustomer('');
      if (!isAiSpeakingRef.current) {
        setStatusMessage('Microphone muted — Tap Mic ON or type below');
      }
    } else if (!isAiSpeakingRef.current || !strictEchoGuardRef.current) {
      fatalRecStoppedRef.current = false;
      consecutiveRecErrorsRef.current = 0;
      startRecognitionSession();
    }
  }, [micOn]);

  useEffect(() => {
    speakerOnRef.current = speakerOn;
    if (!speakerOn) {
      stopBrowserSpeech();
      isAiSpeakingRef.current = false;
      aiSpeakingUntilMsRef.current = 0;
      currentAiUtteranceRef.current = '';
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
  }, [strictEchoGuard]);

  useEffect(() => {
    silenceWindowRef.current = silenceWindowMs;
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
    userRef.current = user;
    if (user && isOnlineRef.current) {
      void flushPendingToFirestore(user);
    }
  }, [user]);

  useEffect(() => {
    let timer: number | undefined;
    if (liveState === 'listening' || liveState === 'ai_speaking') {
      timer = window.setInterval(() => {
        if (startedAtMsRef.current) {
          setElapsedSeconds(Math.floor((Date.now() - startedAtMsRef.current) / 1000));
        }
      }, 1000);
    }
    return () => {
      if (timer) window.clearInterval(timer);
    };
  }, [liveState]);

  useEffect(() => {
    return () => {
      isCallActiveRef.current = false;
      clearSilenceTimer();
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      stopRecognitionInstance();
      stopBrowserSpeech();
    };
  }, []);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, interimCustomer]);

  function clearSilenceTimer() {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }

  function clearRecognitionStartTimeout() {
    if (recognitionStartTimeoutRef.current !== null) {
      window.clearTimeout(recognitionStartTimeoutRef.current);
      recognitionStartTimeoutRef.current = null;
    }
  }

  function flushBufferedCustomerUtterance() {
    clearSilenceTimer();
    const combined = [...pendingFinalPartsRef.current, lastInterimTextRef.current]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    pendingFinalPartsRef.current = [];
    lastInterimTextRef.current = '';
    setInterimCustomer('');

    if (combined.length > 0) {
      void processCustomerUtterance(combined, 'voice');
    }
  }

  function scheduleSilenceCommit() {
    clearSilenceTimer();
    const waitMs = Math.max(700, Math.min(1800, silenceWindowRef.current));
    silenceTimerRef.current = window.setTimeout(() => {
      silenceTimerRef.current = null;
      const now = Date.now();
      const recentSpeech = now - lastVoiceEnergyMsRef.current < 320;
      const hasAnyText =
        pendingFinalPartsRef.current.length > 0 || lastInterimTextRef.current.trim().length > 0;
      if (!hasAnyText) return;

      if (recentSpeech) {
        scheduleSilenceCommit();
        return;
      }

      flushBufferedCustomerUtterance();
    }, waitMs);
  }

  function stopRecognitionInstance() {
    clearRecognitionStartTimeout();
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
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

  function scheduleRecognitionRestart(delayMs = 350) {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
    }
    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null;
      if (!isCallActiveRef.current || !micOnRef.current || fatalRecStoppedRef.current) return;
      if (strictEchoGuardRef.current && isAiSpeakingRef.current) return;
      startRecognitionSession();
    }, delayMs);
  }

  function failVoiceSession(statusText: string, detailMessage: string) {
    fatalRecStoppedRef.current = true;
    isCallActiveRef.current = false;
    clearSilenceTimer();
    stopRecognitionInstance();
    setInterimCustomer('');
    setLiveState('error');
    setStatusMessage(statusText);
    setErrorMsg(detailMessage);
  }

  function startRecognitionSession() {
    if (!voiceCaps.recognitionConstructor) return;
    if (!isCallActiveRef.current || !micOnRef.current || fatalRecStoppedRef.current) return;
    if (recognitionRef.current) return;

    try {
      const recognition = new voiceCaps.recognitionConstructor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;

      const useLocalOnly =
        forceLocalSpeechRef.current ||
        (!isOnlineRef.current && onDeviceSpeechStatusRef.current === 'available');
      if (useLocalOnly) {
        recognition.processLocally = true;
      }

      recognitionRef.current = recognition;

      clearRecognitionStartTimeout();
      recognitionStartTimeoutRef.current = window.setTimeout(() => {
        recognitionStartTimeoutRef.current = null;
        if (recognitionRef.current === recognition && isCallActiveRef.current) {
          // Prevent stuck 'connecting' state if browser silently dropped start()
          stopRecognitionInstance();
          if (consecutiveRecErrorsRef.current < 2) {
            consecutiveRecErrorsRef.current += 1;
            scheduleRecognitionRestart(300);
          } else {
            failVoiceSession(
              'Speech recognition did not start',
              'Browser speech recognition did not respond. Please verify microphone permission or use Text Chat below.'
            );
          }
        }
      }, 5000);

      recognition.onstart = () => {
        clearRecognitionStartTimeout();
        consecutiveRecErrorsRef.current = 0;
        if (isCallActiveRef.current && !isAiSpeakingRef.current) {
          setLiveState('listening');
          setStatusMessage(
            useLocalOnly
              ? 'Listening offline (on-device English)...'
              : 'Listening patiently...'
          );
        }
      };

      recognition.onspeechstart = () => {
        // Customer began or resumed speaking: cancel any pending end-of-turn timer immediately
        lastVoiceEnergyMsRef.current = Date.now();
        clearSilenceTimer();
      };

      recognition.onspeechend = () => {
        if (pendingFinalPartsRef.current.length > 0 || lastInterimTextRef.current.trim()) {
          scheduleSilenceCommit();
        }
      };

      recognition.onresult = (event) => {
        if (!isCallActiveRef.current || !micOnRef.current) return;
        consecutiveRecErrorsRef.current = 0;

        let interimChunk = '';
        const finalChunks: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript?.trim() || '';
          if (!text) continue;
          if (result.isFinal) {
            finalChunks.push(text);
          } else {
            interimChunk += (interimChunk ? ' ' : '') + text;
          }
        }

        const combinedThisEvent = [...finalChunks, interimChunk].filter(Boolean).join(' ').trim();
        if (!combinedThisEvent) return;

        // While AI is speaking:
        // - In Strict Echo Guard mode, ignore speakerphone pickup until TTS finishes + brief tail
        // - In Smart Barge-In mode, filter obvious self-echo and immediately interrupt on real customer speech
        if (isAiSpeakingRef.current || Date.now() < aiSpeakingUntilMsRef.current) {
          if (strictEchoGuardRef.current) {
            return;
          }
          if (isLikelyAiEchoTranscript(combinedThisEvent, currentAiUtteranceRef.current)) {
            return;
          }
          if (combinedThisEvent.length >= 2) {
            handleInterruptAi(true);
          } else {
            return;
          }
        }

        consecutiveNoSpeechRef.current = 0;
        lastVoiceEnergyMsRef.current = Date.now();

        if (finalChunks.length > 0) {
          for (const chunk of finalChunks) {
            const last = pendingFinalPartsRef.current[pendingFinalPartsRef.current.length - 1];
            // Prevent duplicate cumulative chunks emitted by some Android Chrome builds
            if (last !== chunk && !(last && chunk.startsWith(last) && chunk.length > last.length)) {
              pendingFinalPartsRef.current.push(chunk);
            } else if (last && chunk.startsWith(last) && chunk.length > last.length) {
              pendingFinalPartsRef.current[pendingFinalPartsRef.current.length - 1] = chunk;
            }
          }
        }
        lastInterimTextRef.current = interimChunk;

        const livePreview = [...pendingFinalPartsRef.current, interimChunk]
          .filter(Boolean)
          .join(' ')
          .trim();
        setInterimCustomer(livePreview);

        // Wait for natural silence window so short pauses never cut off the customer
        scheduleSilenceCommit();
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
            scheduleRecognitionRestart(250);
            return;
          }
          failVoiceSession(
            'Speech recognition needs internet',
            'Browser speech-to-text requires an internet connection on this device unless an on-device English pack is installed. You can continue using Text Chat below offline.'
          );
          return;
        }
        if (event.error === 'language-not-supported') {
          if (useLocalOnly && isOnlineRef.current) {
            forceLocalSpeechRef.current = false;
            stopRecognitionInstance();
            scheduleRecognitionRestart(250);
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
          return;
        }
        if (event.error === 'aborted') {
          consecutiveRecErrorsRef.current += 1;
          if (consecutiveRecErrorsRef.current >= 6) {
            failVoiceSession(
              'Voice recognition stopped',
              'Voice recognition was interrupted repeatedly by the browser. Tap Start Live Conversation to retry, or use Text Chat below.'
            );
          }
        }
      };

      recognition.onend = () => {
        clearRecognitionStartTimeout();
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }

        // If browser ended recognition while buffered text exists, ensure silence timer flushes it cleanly
        if (
          (pendingFinalPartsRef.current.length > 0 || lastInterimTextRef.current.trim()) &&
          silenceTimerRef.current === null
        ) {
          scheduleSilenceCommit();
        }

        if (
          isCallActiveRef.current &&
          micOnRef.current &&
          !fatalRecStoppedRef.current &&
          !(strictEchoGuardRef.current && isAiSpeakingRef.current)
        ) {
          if (consecutiveNoSpeechRef.current >= 12) {
            failVoiceSession(
              'Listening paused (no audio detected)',
              'No speech was detected after several cycles. Tap Start Live Conversation when ready, or use Text Chat below.'
            );
            return;
          }
          const restartDelay =
            consecutiveNoSpeechRef.current > 2 ? 1200 : consecutiveNoSpeechRef.current > 0 ? 750 : 350;
          scheduleRecognitionRestart(restartDelay);
        }
      };

      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      clearRecognitionStartTimeout();
      failVoiceSession(
        'Could not start speech recognition',
        err instanceof Error
          ? `${err.message} You can continue using Text Chat below.`
          : 'Could not start browser speech recognition. You can continue using Text Chat below.'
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

      for (const conv of snap.conversations) {
        if (conv.remoteCreated) {
          createdRemoteConvIdsRef.current.add(conv.id);
        } else if (!createdRemoteConvIdsRef.current.has(conv.id)) {
          await createFirestoreConversation({
            conversationId: conv.id,
            ownerUid: activeUser.uid,
            channel: conv.channel,
          });
          createdRemoteConvIdsRef.current.add(conv.id);
          await markConversationRemoteCreated(conv.id);
        }
      }

      for (const msgRec of snap.messages) {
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
        });
        await markMessageSynced(msgRec.id);
      }

      for (const conv of snap.conversations) {
        await updateFirestoreConversation({
          conversationId: conv.id,
          status: conv.status,
          durationSeconds: conv.durationSeconds,
          messageCount: conv.messageCount,
          summary: conv.summary,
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
    messagesRef.current = [...messagesRef.current, msg];
    setMessages(messagesRef.current);

    if (!conversationIdRef.current) {
      conversationIdRef.current = makeFirestoreId('conv');
    }
    const convId = conversationIdRef.current;
    const duration = startedAtMsRef.current
      ? Math.floor((Date.now() - startedAtMsRef.current) / 1000)
      : 0;

    // 1. Always persist immediately to local IndexedDB queue (zero UI blocking)
    const activeUser = userRef.current;
    await upsertLocalConversation({
      id: convId,
      ownerUid: activeUser?.uid || 'local_pending',
      channel: msg.sourceMode === 'voice' ? 'live_voice' : 'text_chat',
      status: 'live',
      startedAtMs: startedAtMsRef.current || Date.now(),
      durationSeconds: duration,
      messageCount: messagesRef.current.length,
      synced: false,
      updatedAtMs: Date.now(),
    });
    await enqueueLocalMessage({
      id: msg.id,
      conversationId: convId,
      ownerUid: activeUser?.uid || 'local_pending',
      message: msg,
      synced: false,
      createdAtMs: Date.now(),
    });
    await refreshPendingSyncBadge();

    // 2. Sync to Firebase in background only if signed in and online
    if (activeUser && isOnlineRef.current) {
      void flushPendingToFirestore(activeUser);
    }
  }

  function speakAssistantReply(replyEnglish: string) {
    if (!speakerOnRef.current || !voiceCaps.speechSynthesisSupported) {
      return;
    }

    if (strictEchoGuardRef.current) {
      stopRecognitionInstance();
    }

    isAiSpeakingRef.current = true;
    aiSpeakingUntilMsRef.current = Date.now() + 60000;
    currentAiUtteranceRef.current = replyEnglish;
    setLiveState('ai_speaking');
    setStatusMessage('Speaking...');

    const started = speakNaturalEnglish(replyEnglish, {
      voiceURI: preferredVoiceURIRef.current || null,
      preferLocal: !isOnlineRef.current,
      rate: speechRateRef.current,
      pitch: 1.03,
      onStart: () => {
        isAiSpeakingRef.current = true;
        if (isCallActiveRef.current) {
          setLiveState('ai_speaking');
          setStatusMessage('W LORD AI speaking...');
        }
      },
      onEnd: () => {
        isAiSpeakingRef.current = false;
        aiSpeakingUntilMsRef.current = Date.now() + 260;
        currentAiUtteranceRef.current = '';
        if (isCallActiveRef.current) {
          setLiveState('listening');
          setStatusMessage(
            micOnRef.current
              ? 'Listening patiently...'
              : 'Microphone muted — Tap Mic ON to resume'
          );
          if (micOnRef.current && strictEchoGuardRef.current) {
            scheduleRecognitionRestart(380);
          }
        }
      },
      onError: () => {
        isAiSpeakingRef.current = false;
        aiSpeakingUntilMsRef.current = Date.now() + 200;
        currentAiUtteranceRef.current = '';
        if (isCallActiveRef.current) {
          setLiveState('listening');
          setStatusMessage('Listening patiently...');
          if (micOnRef.current && strictEchoGuardRef.current) {
            scheduleRecognitionRestart(350);
          }
        }
      },
    });

    if (!started) {
      isAiSpeakingRef.current = false;
      aiSpeakingUntilMsRef.current = 0;
      currentAiUtteranceRef.current = '';
      if (isCallActiveRef.current) {
        setLiveState('listening');
        setStatusMessage('Listening patiently...');
      }
    }
  }

  async function processCustomerUtterance(
    englishText: string,
    sourceMode: 'voice' | 'text'
  ) {
    const clean = englishText.trim();
    if (!clean) return;

    if (!startedAtMsRef.current) {
      startedAtMsRef.current = Date.now();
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

    // Speak immediately without waiting for any database/network calls!
    if (speakerOnRef.current && (sourceMode === 'voice' || isCallActiveRef.current)) {
      speakAssistantReply(composed.responseEnglish);
    }

    await saveMessageLocallyAndSyncInBackground(customerMsg);
    await saveMessageLocallyAndSyncInBackground(assistantMsg);
  }

  async function startLiveConversation() {
    if (liveState === 'connecting' || liveState === 'listening' || liveState === 'ai_speaking') {
      return;
    }

    setErrorMsg('');
    setSyncNotice('');
    fatalRecStoppedRef.current = false;
    forceLocalSpeechRef.current = false;
    consecutiveNoSpeechRef.current = 0;
    consecutiveRecErrorsRef.current = 0;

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
    setStatusMessage('Checking microphone access...');

    const micDiag = await checkAndRequestMicrophone();
    if (!micDiag.ok) {
      isCallActiveRef.current = false;
      setLiveState('error');
      setStatusMessage(
        micDiag.status === 'denied'
          ? 'Microphone permission denied'
          : micDiag.status === 'unavailable'
          ? 'No microphone detected'
          : 'Microphone unavailable'
      );
      setErrorMsg(micDiag.message);
      return;
    }

    if (liveState === 'ended' || liveState === 'idle' || liveState === 'error') {
      conversationIdRef.current = makeFirestoreId('conv');
      startedAtMsRef.current = Date.now();
      orderCounterRef.current = 0;
      messagesRef.current = [];
      pendingFinalPartsRef.current = [];
      lastInterimTextRef.current = '';
      conversationMemoryRef.current = createInitialConversationMemory();
      setMessages([]);
      setElapsedSeconds(0);
    }

    setMicOn(true);
    micOnRef.current = true;
    isCallActiveRef.current = true;
    setStatusMessage('Starting voice recognition...');
    startRecognitionSession();
  }

  async function endLiveConversation() {
    isCallActiveRef.current = false;
    isAiSpeakingRef.current = false;
    aiSpeakingUntilMsRef.current = 0;
    currentAiUtteranceRef.current = '';
    fatalRecStoppedRef.current = false;
    clearSilenceTimer();
    pendingFinalPartsRef.current = [];
    lastInterimTextRef.current = '';
    stopRecognitionInstance();
    stopBrowserSpeech();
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
      const summaryData = extractRuleBasedSummary(finalMessages);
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
    stopBrowserSpeech();
    isAiSpeakingRef.current = false;
    aiSpeakingUntilMsRef.current = 0;
    currentAiUtteranceRef.current = '';
    if (isCallActiveRef.current) {
      setLiveState('listening');
      setStatusMessage(
        automatic ? 'Customer speaking — listening...' : 'AI voice stopped — Listening for customer'
      );
      if (micOnRef.current && !recognitionRef.current && !fatalRecStoppedRef.current) {
        scheduleRecognitionRestart(150);
      }
    }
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
      stopBrowserSpeech();
      setIsTestingVoice(false);
      return;
    }
    if (!voiceCaps.speechSynthesisSupported) {
      setErrorMsg('Browser English Text-to-Speech is unavailable in this browser.');
      return;
    }
    setIsTestingVoice(true);
    speakNaturalEnglish(testResult.responseEnglish, {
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

  async function handleConnectGoogleSync() {
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  }

  const isLiveActive =
    liveState === 'connecting' || liveState === 'listening' || liveState === 'ai_speaking';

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
                  : liveState === 'connecting'
                  ? 'text-amber-700'
                  : liveState === 'error'
                  ? 'text-rose-700'
                  : 'text-slate-700'
              }`}
            >
              {liveState === 'listening'
                ? 'Listening'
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
              <div className="flex items-center gap-2 text-slate-700">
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

            {/* Compact Voice & Smart Listening Settings Drawer */}
            {showVoiceSettings && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    <span className="font-medium text-slate-700 block">
                      Pause Wait Before Reply
                    </span>
                    <select
                      value={silenceWindowMs}
                      onChange={(e) => setSilenceWindowMs(Number(e.target.value))}
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                    >
                      <option value={800}>800 ms (Responsive)</option>
                      <option value={900}>900 ms (Balanced Default)</option>
                      <option value={1100}>1100 ms (Patient)</option>
                      <option value={1400}>1400 ms (Long Pauses)</option>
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

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-[11px] text-slate-600">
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
              </div>
            )}
          </>
        )}

        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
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
