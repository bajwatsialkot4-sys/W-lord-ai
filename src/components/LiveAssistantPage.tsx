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
import { buildCustomerUrduTranslation, extractRuleBasedSummary } from '../utils/urduAndSummary';
import {
  detectBrowserVoiceCapabilities,
  speakNaturalEnglish,
  stopBrowserSpeech,
  type BrowserSpeechRecognition,
} from '../utils/browserSpeech';
import type { LiveConnectionState, LiveMessage, MatchResult } from '../types';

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

export function LiveAssistantPage({
  user,
  firestoreStatus,
  onRefreshFirestore,
}: LiveAssistantPageProps) {
  const [workspaceMode, setWorkspaceMode] = useState<'call' | 'test'>('call');
  const [liveState, setLiveState] = useState<LiveConnectionState>('idle');
  const [micOn, setMicOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [echoGuardOn, setEchoGuardOn] = useState(true);
  const [statusMessage, setStatusMessage] = useState('Ready to start a live customer call');
  const [errorMsg, setErrorMsg] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [interimCustomer, setInterimCustomer] = useState('');
  const [textDraft, setTextDraft] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [savingSummary, setSavingSummary] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  // Test Mode state
  const [testInput, setTestInput] = useState('');
  const [testResult, setTestResult] = useState<MatchResult | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);

  const voiceCaps = useMemo(() => detectBrowserVoiceCapabilities(), []);
  const libraryMeta = useMemo(() => getLibraryArchitectureMeta(), []);

  // Mutable refs for real-time speech recognition & TTS callbacks
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const isCallActiveRef = useRef(false);
  const isAiSpeakingRef = useRef(false);
  const aiSpeakingUntilMsRef = useRef(0);

  const micOnRef = useRef(micOn);
  const speakerOnRef = useRef(speakerOn);
  const echoGuardRef = useRef(echoGuardOn);
  const userRef = useRef(user);

  const conversationIdRef = useRef<string | null>(null);
  const firestoreCreatedRef = useRef(false);
  const startedAtMsRef = useRef<number | null>(null);
  const messagesRef = useRef<LiveMessage[]>([]);
  const orderCounterRef = useRef(0);
  const unsavedQueueRef = useRef<LiveMessage[]>([]);

  useEffect(() => {
    // Warm up speech synthesis voices list on Android/Chrome
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      const handleVoicesChanged = () => {
        window.speechSynthesis.getVoices();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesChanged);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoicesChanged);
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    micOnRef.current = micOn;
    if (!isCallActiveRef.current) return;
    if (!micOn) {
      stopRecognitionInstance();
      setInterimCustomer('');
      if (!isAiSpeakingRef.current) {
        setStatusMessage('Microphone muted — Tap Mic ON or type below');
      }
    } else if (!isAiSpeakingRef.current) {
      startRecognitionSession();
    }
  }, [micOn]);

  useEffect(() => {
    speakerOnRef.current = speakerOn;
    if (!speakerOn) {
      stopBrowserSpeech();
      isAiSpeakingRef.current = false;
      aiSpeakingUntilMsRef.current = 0;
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
    echoGuardRef.current = echoGuardOn;
  }, [echoGuardOn]);

  useEffect(() => {
    userRef.current = user;
    if (user && unsavedQueueRef.current.length > 0) {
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
      stopRecognitionInstance();
      stopBrowserSpeech();
    };
  }, []);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, interimCustomer]);

  function stopRecognitionInstance() {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already stopped recognition
      }
    }
  }

  function scheduleRecognitionRestart(delayMs = 280) {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
    }
    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null;
      if (!isCallActiveRef.current || !micOnRef.current) return;
      if (echoGuardRef.current && isAiSpeakingRef.current) return;
      startRecognitionSession();
    }, delayMs);
  }

  function startRecognitionSession() {
    if (!voiceCaps.recognitionConstructor) return;
    if (!isCallActiveRef.current || !micOnRef.current) return;
    if (recognitionRef.current) return;

    try {
      const recognition = new voiceCaps.recognitionConstructor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        if (isCallActiveRef.current && !isAiSpeakingRef.current) {
          setLiveState('listening');
          setStatusMessage('Connected · Listening for customer voice');
        }
      };

      recognition.onresult = (event) => {
        if (!isCallActiveRef.current || !micOnRef.current) return;

        // Speakerphone Echo Guard: ignore any microphone pickup during AI TTS playback + tail
        if (
          echoGuardRef.current &&
          (isAiSpeakingRef.current || Date.now() < aiSpeakingUntilMsRef.current)
        ) {
          return;
        }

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

        setInterimCustomer(interimChunk);

        if (finalChunks.length > 0) {
          const fullUtterance = finalChunks.join(' ').trim();
          setInterimCustomer('');
          void processCustomerUtterance(fullUtterance, 'voice');
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          isCallActiveRef.current = false;
          stopRecognitionInstance();
          setLiveState('error');
          setStatusMessage('Microphone permission denied');
          setErrorMsg(
            'Microphone access was blocked. Allow microphone permission in your browser settings, or use Text Chat below.'
          );
          return;
        }
        if (event.error === 'audio-capture') {
          setErrorMsg('No working microphone was detected. Check your device mic or use Text Chat.');
          return;
        }
        // 'no-speech' and 'network' recover cleanly on end
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (
          isCallActiveRef.current &&
          micOnRef.current &&
          !(echoGuardRef.current && isAiSpeakingRef.current)
        ) {
          scheduleRecognitionRestart(300);
        }
      };

      recognition.start();
    } catch {
      recognitionRef.current = null;
      setErrorMsg(
        'Could not start browser speech recognition. You can continue using Text Chat below.'
      );
    }
  }

  async function ensureConversationDoc(
    activeUser: User,
    channel: 'live_voice' | 'text_chat'
  ): Promise<string> {
    if (!conversationIdRef.current) {
      conversationIdRef.current = makeFirestoreId('conv');
    }
    if (!firestoreCreatedRef.current) {
      await createFirestoreConversation({
        conversationId: conversationIdRef.current,
        ownerUid: activeUser.uid,
        channel,
      });
      firestoreCreatedRef.current = true;
    }
    return conversationIdRef.current;
  }

  async function flushPendingToFirestore(activeUser: User) {
    if (unsavedQueueRef.current.length === 0) return;
    try {
      const convId = await ensureConversationDoc(activeUser, 'live_voice');
      const items = [...unsavedQueueRef.current];
      unsavedQueueRef.current = [];
      for (const msg of items) {
        await appendFirestoreMessage({
          conversationId: convId,
          ownerUid: activeUser.uid,
          message: msg,
        });
      }
      await updateFirestoreConversation({
        conversationId: convId,
        messageCount: messagesRef.current.length,
        durationSeconds: startedAtMsRef.current
          ? Math.floor((Date.now() - startedAtMsRef.current) / 1000)
          : elapsedSeconds,
      });
      setSyncNotice('Queued messages synced to Firebase.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to sync queued messages to Firebase.'
      );
    }
  }

  async function saveMessageToStateAndFirestore(msg: LiveMessage) {
    messagesRef.current = [...messagesRef.current, msg];
    setMessages(messagesRef.current);

    const activeUser = userRef.current;
    if (!activeUser) {
      unsavedQueueRef.current.push(msg);
      return;
    }

    try {
      const convId = await ensureConversationDoc(
        activeUser,
        msg.sourceMode === 'voice' ? 'live_voice' : 'text_chat'
      );
      await appendFirestoreMessage({
        conversationId: convId,
        ownerUid: activeUser.uid,
        message: msg,
      });
      await updateFirestoreConversation({
        conversationId: convId,
        messageCount: messagesRef.current.length,
        durationSeconds: startedAtMsRef.current
          ? Math.floor((Date.now() - startedAtMsRef.current) / 1000)
          : 0,
      });
    } catch (err) {
      unsavedQueueRef.current.push(msg);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not save message to Firebase. Check connection.'
      );
    }
  }

  function speakAssistantReply(replyEnglish: string) {
    if (!speakerOnRef.current || !voiceCaps.speechSynthesisSupported) {
      return;
    }

    // Pause SpeechRecognition during TTS playback when Speakerphone Echo Guard is ON
    if (echoGuardRef.current) {
      stopRecognitionInstance();
    }

    isAiSpeakingRef.current = true;
    aiSpeakingUntilMsRef.current = Date.now() + 60000;
    setLiveState('ai_speaking');
    setStatusMessage('Speaking natural English response...');

    const started = speakNaturalEnglish(replyEnglish, {
      onStart: () => {
        isAiSpeakingRef.current = true;
        if (isCallActiveRef.current) {
          setLiveState('ai_speaking');
          setStatusMessage('W LORD AI speaking in English...');
        }
      },
      onEnd: () => {
        isAiSpeakingRef.current = false;
        aiSpeakingUntilMsRef.current = Date.now() + 500;
        if (isCallActiveRef.current) {
          setLiveState('listening');
          setStatusMessage(
            micOnRef.current
              ? 'Connected · Listening for customer voice'
              : 'Microphone muted — Tap Mic ON to resume'
          );
          if (micOnRef.current && echoGuardRef.current) {
            scheduleRecognitionRestart(450);
          }
        }
      },
      onError: () => {
        isAiSpeakingRef.current = false;
        aiSpeakingUntilMsRef.current = Date.now() + 300;
        if (isCallActiveRef.current) {
          setLiveState('listening');
          setStatusMessage('Connected · Listening for customer voice');
          if (micOnRef.current && echoGuardRef.current) {
            scheduleRecognitionRestart(350);
          }
        }
      },
    });

    if (!started) {
      isAiSpeakingRef.current = false;
      aiSpeakingUntilMsRef.current = 0;
      if (isCallActiveRef.current) {
        setLiveState('listening');
        setStatusMessage('Connected · Listening for customer voice');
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

    const match = matchCustomerInput(clean, STARTER_SALES_LIBRARY);
    const customerUrdu = buildCustomerUrduTranslation(clean, match);

    const customerMsg: LiveMessage = {
      id: makeFirestoreId('msg'),
      orderIndex: orderCounterRef.current++,
      speaker: 'customer',
      englishText: clean,
      urduText: customerUrdu,
      sourceMode,
      timestampIso: new Date().toISOString(),
    };

    await saveMessageToStateAndFirestore(customerMsg);

    const assistantMsg: LiveMessage = {
      id: makeFirestoreId('msg'),
      orderIndex: orderCounterRef.current++,
      speaker: 'assistant',
      englishText: match.responseEnglish,
      urduText: match.responseUrdu,
      sourceMode,
      timestampIso: new Date().toISOString(),
    };

    await saveMessageToStateAndFirestore(assistantMsg);

    if (speakerOnRef.current && (sourceMode === 'voice' || isCallActiveRef.current)) {
      speakAssistantReply(match.responseEnglish);
    }
  }

  async function startLiveConversation() {
    if (liveState === 'connecting' || liveState === 'listening' || liveState === 'ai_speaking') {
      return;
    }

    setErrorMsg('');
    setSyncNotice('');
    void onRefreshFirestore();

    if (liveState === 'ended' || liveState === 'idle' || liveState === 'error') {
      conversationIdRef.current = makeFirestoreId('conv');
      firestoreCreatedRef.current = false;
      startedAtMsRef.current = Date.now();
      orderCounterRef.current = 0;
      messagesRef.current = [];
      setMessages([]);
      setElapsedSeconds(0);
    }

    if (userRef.current) {
      try {
        await ensureConversationDoc(userRef.current, 'live_voice');
      } catch (fsErr) {
        setSyncNotice(
          fsErr instanceof Error
            ? `Conversation running; Firebase sync queued (${fsErr.message}).`
            : 'Conversation running; Firebase sync queued.'
        );
      }
    }

    isCallActiveRef.current = true;

    if (!voiceCaps.speechRecognitionSupported) {
      setLiveState('listening');
      setStatusMessage('Text Chat Ready (Browser Voice Recognition Unsupported)');
      setErrorMsg(
        'Browser speech recognition is not supported in this browser. Live voice listening requires Chrome, Edge, or Android Chrome over HTTPS—you can use Text Chat below right now.'
      );
      return;
    }

    setLiveState('connecting');
    setStatusMessage('Starting browser microphone & speech recognition...');
    startRecognitionSession();
  }

  async function endLiveConversation() {
    isCallActiveRef.current = false;
    isAiSpeakingRef.current = false;
    aiSpeakingUntilMsRef.current = 0;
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

    if (activeUser && convId) {
      setSavingSummary(true);
      try {
        await ensureConversationDoc(activeUser, 'live_voice');
        if (unsavedQueueRef.current.length > 0) {
          await flushPendingToFirestore(activeUser);
        }
        const summaryData =
          finalMessages.length > 0 ? extractRuleBasedSummary(finalMessages) : undefined;
        await updateFirestoreConversation({
          conversationId: convId,
          status: 'ended',
          durationSeconds: duration,
          messageCount: finalMessages.length,
          summary: summaryData,
        });
        setSyncNotice('Complete English + Urdu conversation saved to Firebase.');
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Conversation ended, but final summary failed to save.'
        );
      } finally {
        setSavingSummary(false);
      }
    }
  }

  function handleInterruptAi() {
    stopBrowserSpeech();
    isAiSpeakingRef.current = false;
    aiSpeakingUntilMsRef.current = Date.now() + 200;
    setLiveState('listening');
    setStatusMessage('AI voice stopped — Listening for customer');
    if (isCallActiveRef.current && micOnRef.current) {
      scheduleRecognitionRestart(250);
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
    const result = matchCustomerInput(clean, STARTER_SALES_LIBRARY);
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
      onEnd: () => setIsTestingVoice(false),
      onError: () => setIsTestingVoice(false),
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

        {/* Honest Status Strip (Zero Paid AI API Required) */}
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
                ? 'Connected · Listening'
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
            <span className="text-slate-500">Rule Engine &amp; Voice</span>
            <span
              className={`font-semibold ${
                voiceCaps.speechRecognitionSupported ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {voiceCaps.speechRecognitionSupported
                ? 'Ready (Free Browser Voice)'
                : 'Text Ready (Mic Unsupported)'}
            </span>
          </div>

          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
            <span className="text-slate-500">Firebase Storage</span>
            <span
              className={`font-semibold ${
                user && firestoreStatus.reachable
                  ? 'text-emerald-700'
                  : firestoreStatus.offline
                  ? 'text-rose-700'
                  : 'text-amber-700'
              }`}
            >
              {user && firestoreStatus.reachable
                ? 'Saving Live'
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
              Test Mode work in every browser.
            </span>
          </div>
        )}

        {/* Firebase Sign-In Prompt if not authenticated yet */}
        {!user && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-amber-900">
              Sign in with Google so every customer conversation and its Urdu translation is saved
              permanently to your private Firebase Firestore history.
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

            {/* Conversation Status + Two-Phone Speakerphone Echo Guard */}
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

              <div className="flex items-center gap-2">
                {liveState === 'ai_speaking' && (
                  <button
                    type="button"
                    onClick={handleInterruptAi}
                    className="min-h-[36px] px-3 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 font-medium rounded-lg inline-flex items-center gap-1"
                  >
                    <Hand className="w-3.5 h-3.5" />
                    Stop AI / Let Customer Speak
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEchoGuardOn((v) => !v)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg border font-medium inline-flex items-center gap-1.5 ${
                    echoGuardOn
                      ? 'bg-teal-50 border-teal-200 text-teal-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                  title="Prevents Phone 2 speaker audio from echoing back into Phone 2 microphone during 2-phone speakerphone calls"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Speakerphone Echo Guard: {echoGuardOn ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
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
                        Hear Voice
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
              Urdu translation, and natural browser speech output. (Test Mode does not write to
              customer history.)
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
            <span>Two-Phone Speakerphone Workflow Ready</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && !interimCustomer ? (
              <div className="py-10 text-center space-y-2 max-w-md mx-auto">
                <p className="text-sm font-medium text-slate-700">
                  Press &ldquo;Start Live Conversation&rdquo; or send a text message below.
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  For SIM calls: put the customer call on speakerphone on Phone 1, keep this page
                  open on Phone 2, and press Start Live. W LORD AI will listen using browser speech
                  recognition and respond in calm, natural business English.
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
                      Customer speaking...
                    </span>
                  </div>
                )}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Text Chat Option */}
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
