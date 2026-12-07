import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Globe,
  History,
  Lock,
  LogOut,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeftClose,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import {
  appendPersonalFirestoreMessage,
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  createPersonalFirestoreConversation,
  db,
  deletePersonalFirestoreConversation,
  googleProvider,
  makeFirestoreId,
  syncPersonalConversationBatchToFirestore,
  updatePersonalFirestoreConversation,
} from '../firebase';
import { STARTER_SALES_LIBRARY } from '../data/salesLibrary';
import { loadFullKnowledgeBaseInBackground } from '../utils/knowledgeLoader';
import {
  composePersonalLocalReply,
  createInitialPersonalMemory,
  type PersonalMemory,
} from '../brain/personalBrain';
import {
  deletePersonalConversationLocal,
  enqueuePersonalMessageLocal,
  getPendingPersonalSyncSnapshot,
  isPersonalConversationRemoteCreated,
  listPersonalConversationsLocal,
  listPersonalMessagesLocal,
  markPersonalConversationRemoteCreated,
  markPersonalConversationSynced,
  markPersonalMessageSynced,
  upsertPersonalConversationLocal,
} from '../utils/offlineStorage';
import {
  detectBrowserVoiceCapabilities,
  isIOSDevice,
  pickBestSpeechAlternative,
  stopBrowserSpeech,
  type BrowserSpeechRecognition,
} from '../utils/browserSpeech';
import {
  startLiveVadMonitor,
  verifyMicrophoneAccess,
  type LiveVadController,
} from '../audio/voiceAudioController';
import { VoiceTurnManager, type TurnPhase } from '../voice/turnManager';
import { BrowserFemaleVoiceProvider } from '../voice/voiceIdentity';
import type {
  PersonalEngineMode,
  PersonalLanguageMode,
  PersonalMessage,
  SalesLibraryEntry,
  StoredPersonalConversation,
} from '../types';

interface PersonalAiPageProps {
  user: User | null;
  authReady: boolean;
  firestoreStatus: { reachable: boolean; offline: boolean; message: string };
}

const PERSONAL_REC_LANG_KEY = 'wlord_personal_rec_lang';
const PERSONAL_LANG_PREF_KEY = 'wlord_personal_lang_mode';

const STARTER_PROMPTS = [
  {
    label: 'Translate Urdu to English',
    prompt:
      'English mein translate karo: Hum Payoneer accept karte hain aur 50 hoodies ke liye apna logo file aur destination country bhej dein.',
  },
  {
    label: 'Draft Customer Reply',
    prompt: 'Customer ko 50 custom hoodies ke order aur mockup ke liye polite English reply likh dein',
  },
  {
    label: 'Product Description',
    prompt: 'Write a clean website product description for custom football jerseys',
  },
  {
    label: 'AI Studio & App Guide',
    prompt: 'Mujhe simple Urdu/Roman Urdu mein samjhao ke W LORD AI aur Netlify kaise kaam karte hain',
  },
];

function isArabicUrdu(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function deriveChatTitle(firstPrompt: string): string {
  const clean = firstPrompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Personal Chat';
  return clean.length > 48 ? `${clean.slice(0, 48).trim()}...` : clean;
}

export function PersonalAiPage({ user, authReady, firestoreStatus }: PersonalAiPageProps) {
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authError, setAuthError] = useState('');

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [languageMode, setLanguageMode] = useState<PersonalLanguageMode>(() => {
    try {
      const saved = window.localStorage.getItem(PERSONAL_LANG_PREF_KEY);
      if (saved === 'auto' || saved === 'ur' || saved === 'en' || saved === 'bilingual') {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return 'auto';
  });
  const [recLang, setRecLang] = useState<'en-US' | 'ur-PK'>(() => {
    try {
      const saved = window.localStorage.getItem(PERSONAL_REC_LANG_KEY);
      return saved === 'ur-PK' ? 'ur-PK' : 'en-US';
    } catch {
      return 'en-US';
    }
  });
  const [speakerOn, setSpeakerOn] = useState(true);
  const [activeEngineMode, setActiveEngineMode] = useState<PersonalEngineMode>('local_bilingual');

  const [conversations, setConversations] = useState<StoredPersonalConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<PersonalMessage[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [engineNotice, setEngineNotice] = useState('');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Voice conversation state
  const [voiceActive, setVoiceActive] = useState(false);
  const [turnPhase, setTurnPhase] = useState<TurnPhase>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');

  const voiceCaps = useMemo(() => detectBrowserVoiceCapabilities(), []);

  // Mutable refs for live voice & multi-turn continuity
  const activeConvIdRef = useRef<string | null>(null);
  const messagesRef = useRef<PersonalMessage[]>([]);
  const personalMemoryRef = useRef<PersonalMemory>(createInitialPersonalMemory());
  const libraryRef = useRef<SalesLibraryEntry[]>(STARTER_SALES_LIBRARY);
  const turnManagerRef = useRef<VoiceTurnManager | null>(null);
  const voiceProviderRef = useRef(new BrowserFemaleVoiceProvider());
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const vadControllerRef = useRef<LiveVadController | null>(null);
  const voiceActiveRef = useRef(false);
  const isRecognizingRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const speakerOnRef = useRef(speakerOn);
  const isOnlineRef = useRef(isOnline);
  const languageModeRef = useRef(languageMode);
  const recLangRef = useRef(recLang);
  const userRef = useRef(user);
  const isAdminVerifiedRef = useRef(isAdminVerified);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  speakerOnRef.current = speakerOn;
  isOnlineRef.current = isOnline;
  languageModeRef.current = languageMode;
  recLangRef.current = recLang;
  userRef.current = user;
  isAdminVerifiedRef.current = isAdminVerified;
  activeConvIdRef.current = activeConvId;
  messagesRef.current = messages;

  useEffect(() => {
    let active = true;
    void loadFullKnowledgeBaseInBackground().then((res) => {
      if (active && res.entries.length > STARTER_SALES_LIBRARY.length) {
        libraryRef.current = res.entries;
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PERSONAL_LANG_PREF_KEY, languageMode);
    } catch {
      // Ignore storage error
    }
  }, [languageMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PERSONAL_REC_LANG_KEY, recLang);
    } catch {
      // Ignore storage error
    }
  }, [recLang]);

  // Verify admin privilege when Firebase Auth user changes
  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      if (!user) {
        setIsAdminVerified(false);
        return;
      }
      if (
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
        user.emailVerified
      ) {
        if (active) setIsAdminVerified(true);
        return;
      }
      setCheckingAdmin(true);
      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (active) setIsAdminVerified(snap.exists() && Boolean(user.emailVerified));
      } catch {
        if (active) setIsAdminVerified(false);
      } finally {
        if (active) setCheckingAdmin(false);
      }
    }
    void verifyAdmin();
    return () => {
      active = false;
    };
  }, [user]);

  // Helper to merge local & remote conversation headers cleanly
  async function refreshLocalConversationsList(remoteDocs?: StoredPersonalConversation[]) {
    const localList = await listPersonalConversationsLocal();
    const map = new Map<string, StoredPersonalConversation>();
    for (const c of localList) map.set(c.id, c);
    if (remoteDocs) {
      for (const r of remoteDocs) {
        const existing = map.get(r.id);
        if (!existing || r.updatedAtMs >= existing.updatedAtMs) {
          map.set(r.id, r);
        }
      }
    }
    const merged = Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    setConversations(merged);
  }

  async function refreshPendingCount() {
    const snap = await getPendingPersonalSyncSnapshot();
    setPendingSyncCount(snap.pendingCount);
  }

  // Flush queued personal conversations & messages to private Firestore collection when online + admin
  async function flushPersonalOfflineQueue(): Promise<void> {
    if (!isOnlineRef.current || !userRef.current || !isAdminVerifiedRef.current) {
      await refreshPendingCount();
      return;
    }
    const snap = await getPendingPersonalSyncSnapshot();
    const uid = userRef.current.uid;
    const groupedMsgs = new Map<string, typeof snap.messages>();
    for (const m of snap.messages) {
      const list = groupedMsgs.get(m.conversationId) || [];
      list.push(m);
      groupedMsgs.set(m.conversationId, list);
    }

    for (const conv of snap.conversations) {
      const convMsgs = groupedMsgs.get(conv.id) || [];
      try {
        if (!conv.remoteCreated) {
          const res = await syncPersonalConversationBatchToFirestore({
            conversationId: conv.id,
            ownerUid: uid,
            title: conv.title,
            languageMode: conv.languageMode,
            lastEngineUsed: conv.lastEngineUsed,
            messageCount: conv.messageCount,
            messages: convMsgs.map((item) => item.message),
          });
          if (res.createdAtomically) {
            await markPersonalConversationSynced(conv.id);
            for (const mid of res.syncedMessageIds) await markPersonalMessageSynced(mid);
            groupedMsgs.delete(conv.id);
            continue;
          }
          await markPersonalConversationRemoteCreated(conv.id);
        }

        for (const msgRec of convMsgs) {
          await appendPersonalFirestoreMessage({
            conversationId: conv.id,
            ownerUid: uid,
            message: msgRec.message,
            title: conv.title,
          });
          await markPersonalMessageSynced(msgRec.id);
        }
        await updatePersonalFirestoreConversation({
          conversationId: conv.id,
          title: conv.title,
          languageMode: conv.languageMode,
          lastEngineUsed: conv.lastEngineUsed,
          messageCount: conv.messageCount,
          fallbackOwnerUid: uid,
        });
        await markPersonalConversationSynced(conv.id);
        groupedMsgs.delete(conv.id);
      } catch {
        // Leave pending in IndexedDB for next sync pass
      }
    }

    for (const [convId, leftoverMsgs] of groupedMsgs.entries()) {
      for (const msgRec of leftoverMsgs) {
        try {
          await appendPersonalFirestoreMessage({
            conversationId: convId,
            ownerUid: uid,
            message: msgRec.message,
          });
          await markPersonalMessageSynced(msgRec.id);
        } catch {
          // Retry on next sync pass
        }
      }
    }

    await refreshPendingCount();
  }

  // Load Personal Conversations ONLY when admin verified; keep zero personal data in state otherwise
  useEffect(() => {
    if (!authReady || !user || !isAdminVerified) {
      setConversations([]);
      setMessages([]);
      setActiveConvId(null);
      return;
    }

    void refreshLocalConversationsList();
    void flushPersonalOfflineQueue();

    const q = query(
      collection(db, 'personalConversations'),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const remoteList: StoredPersonalConversation[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdTs = data.createdAt as Timestamp | undefined;
          const updatedTs = data.updatedAt as Timestamp | undefined;
          return {
            id: d.id,
            ownerUid: String(data.ownerUid || user.uid),
            title: String(data.title || 'Personal Chat'),
            languageMode:
              data.languageMode === 'ur' ||
              data.languageMode === 'en' ||
              data.languageMode === 'bilingual'
                ? data.languageMode
                : 'auto',
            lastEngineUsed:
              data.lastEngineUsed === 'gemini_server' ? 'gemini_server' : 'local_bilingual',
            messageCount: Number(data.messageCount || 0),
            createdAtMs: createdTs ? createdTs.toMillis() : Date.now(),
            updatedAtMs: updatedTs ? updatedTs.toMillis() : Date.now(),
          };
        });
        void refreshLocalConversationsList(remoteList);
      },
      () => {
        // Offline or unreachable -> local IndexedDB list remains visible
      }
    );

    return () => unsub();
  }, [authReady, user, isAdminVerified]);

  // Retry offline sync when internet returns
  useEffect(() => {
    if (isOnline && authReady && user && isAdminVerified) {
      void flushPersonalOfflineQueue();
    }
  }, [isOnline, authReady, user, isAdminVerified]);

  // Load messages for selected personal conversation (IndexedDB + Firestore live sync)
  useEffect(() => {
    if (!authReady || !user || !isAdminVerified || !activeConvId) {
      if (!activeConvId) setMessages([]);
      return;
    }

    let cancelled = false;
    void listPersonalMessagesLocal(activeConvId).then((localMsgs) => {
      if (!cancelled && localMsgs.length > 0) {
        setMessages(localMsgs);
      }
    });

    const msgQuery = query(
      collection(db, 'personalConversations', activeConvId, 'messages'),
      orderBy('orderIndex', 'asc')
    );
    const unsub = onSnapshot(
      msgQuery,
      (snapshot) => {
        if (cancelled) return;
        const remoteMsgs: PersonalMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.timestamp as Timestamp | undefined;
          return {
            id: d.id,
            conversationId: activeConvId,
            orderIndex: Number(data.orderIndex || 0),
            role: data.role === 'assistant' ? 'assistant' : 'owner',
            text: String(data.text || ''),
            sourceMode: data.sourceMode === 'voice' ? 'voice' : 'text',
            engineMode: data.engineMode === 'gemini_server' ? 'gemini_server' : 'local_bilingual',
            timestampIso: ts ? ts.toDate().toISOString() : new Date().toISOString(),
          };
        });
        void listPersonalMessagesLocal(activeConvId).then((localMsgs) => {
          if (cancelled) return;
          const byId = new Map<string, PersonalMessage>();
          for (const m of localMsgs) byId.set(m.id, m);
          for (const m of remoteMsgs) byId.set(m.id, m);
          const merged = Array.from(byId.values()).sort(
            (a, b) => a.orderIndex - b.orderIndex || a.timestampIso.localeCompare(b.timestampIso)
          );
          if (merged.length > 0) setMessages(merged);
        });
      },
      () => {
        // Offline -> local IndexedDB messages remain visible
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, user, isAdminVerified, activeConvId]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, interimTranscript]);

  // Cleanup voice mode on unmount
  useEffect(() => {
    return () => {
      stopVoiceConversation();
    };
  }, []);

  async function requestServerGeminiIfConfigured(
    ownerText: string,
    historyMsgs: PersonalMessage[]
  ): Promise<{ replyText: string; available: boolean; reason?: string }> {
    if (!isOnlineRef.current || !userRef.current) {
      return { replyText: '', available: false, reason: 'offline' };
    }
    try {
      const idToken = await userRef.current.getIdToken();
      const resp = await fetch('/api/personal-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: ownerText,
          languageMode: languageModeRef.current,
          history: historyMsgs.slice(-10).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return { replyText: '', available: false, reason: 'static_host' };
      }
      const data = (await resp.json()) as {
        available?: boolean;
        replyText?: string;
        reason?: string;
      };
      if (resp.ok && data.available && typeof data.replyText === 'string' && data.replyText.trim()) {
        return { replyText: data.replyText.trim(), available: true };
      }
      return { replyText: '', available: false, reason: data.reason || 'unavailable' };
    } catch {
      return { replyText: '', available: false, reason: 'network_error' };
    }
  }

  function speakAssistantReply(text: string, generationToken?: number, msgId?: string) {
    const mgr = turnManagerRef.current;
    if (voiceActiveRef.current && mgr && typeof generationToken === 'number') {
      const gate = mgr.requestStartAiPlayback(text, generationToken);
      if (!gate.allowed) return;
    }

    if (msgId) setSpeakingMessageId(msgId);
    voiceProviderRef.current.speak({
      text,
      preferLocal: !isOnlineRef.current,
      rate: 0.98,
      pitch: 1.02,
      onEnd: () => {
        setSpeakingMessageId((prev) => (prev === msgId ? null : prev));
        if (mgr && typeof generationToken === 'number') {
          mgr.finishAiPlayback(generationToken);
        }
      },
      onError: () => {
        setSpeakingMessageId((prev) => (prev === msgId ? null : prev));
        if (mgr && typeof generationToken === 'number') {
          mgr.finishAiPlayback(generationToken);
        }
      },
    });
  }

  async function handleSendTurn(rawText: string, sourceMode: 'voice' | 'text') {
    const clean = rawText.trim();
    if (!clean || !userRef.current || !isAdminVerifiedRef.current) return;

    const uid = userRef.current.uid;
    const turnMgr = turnManagerRef.current;
    const genToken = turnMgr ? turnMgr.issueResponseGeneration() : undefined;

    setIsSending(true);
    try {
      let convId = activeConvIdRef.current;
      const isNewConv = !convId;
      if (!convId) {
        convId = makeFirestoreId('pconv');
        activeConvIdRef.current = convId;
        setActiveConvId(convId);
      }

      const nowMs = Date.now();
      const baseIndex = messagesRef.current.length;
      const existingConv = conversations.find((c) => c.id === convId);
      const convTitle = existingConv?.title || deriveChatTitle(clean);
      const createdAtMs = existingConv?.createdAtMs || nowMs;

      const ownerMsg: PersonalMessage = {
        id: makeFirestoreId('pmsg'),
        conversationId: convId,
        orderIndex: baseIndex,
        role: 'owner',
        text: clean,
        sourceMode,
        engineMode: activeEngineMode,
        timestampIso: new Date(nowMs).toISOString(),
      };

      const nextHistory = [...messagesRef.current, ownerMsg];
      messagesRef.current = nextHistory;
      setMessages(nextHistory);

      await upsertPersonalConversationLocal({
        id: convId,
        ownerUid: uid,
        title: convTitle,
        languageMode: languageModeRef.current,
        lastEngineUsed: activeEngineMode,
        messageCount: nextHistory.length,
        createdAtMs,
        updatedAtMs: nowMs,
        synced: false,
      });
      await enqueuePersonalMessageLocal({
        id: ownerMsg.id,
        conversationId: convId,
        ownerUid: uid,
        message: ownerMsg,
        synced: false,
        createdAtMs: nowMs,
      });

      // Compute reply: always compute instant local update for memory/slots, and upgrade to server Gemini if available & online
      const localRes = composePersonalLocalReply(clean, personalMemoryRef.current, {
        languageMode: languageModeRef.current,
        library: libraryRef.current,
      });
      personalMemoryRef.current = localRes.updatedMemory;

      let finalReplyText = localRes.replyText;
      let engineUsed: PersonalEngineMode = 'local_bilingual';

      const geminiRes = await requestServerGeminiIfConfigured(clean, nextHistory);
      if (geminiRes.available && geminiRes.replyText) {
        finalReplyText = geminiRes.replyText;
        engineUsed = 'gemini_server';
        setEngineNotice('');
        personalMemoryRef.current = {
          ...personalMemoryRef.current,
          lastResponseText: finalReplyText,
        };
      } else if (geminiRes.reason === 'gemini_request_failed') {
        setEngineNotice('Server Gemini temporarily unavailable — answered with Local Bilingual Engine.');
      } else {
        setEngineNotice('');
      }
      setActiveEngineMode(engineUsed);

      const replyMs = Date.now();
      const assistantMsg: PersonalMessage = {
        id: makeFirestoreId('pmsg'),
        conversationId: convId,
        orderIndex: baseIndex + 1,
        role: 'assistant',
        text: finalReplyText,
        sourceMode,
        engineMode: engineUsed,
        timestampIso: new Date(replyMs).toISOString(),
      };

      const withReply = [...nextHistory, assistantMsg];
      messagesRef.current = withReply;
      setMessages(withReply);

      await upsertPersonalConversationLocal({
        id: convId,
        ownerUid: uid,
        title: convTitle,
        languageMode: languageModeRef.current,
        lastEngineUsed: engineUsed,
        messageCount: withReply.length,
        createdAtMs,
        updatedAtMs: replyMs,
        synced: false,
      });
      await enqueuePersonalMessageLocal({
        id: assistantMsg.id,
        conversationId: convId,
        ownerUid: uid,
        message: assistantMsg,
        synced: false,
        createdAtMs: replyMs,
      });

      await refreshLocalConversationsList();

      if (speakerOnRef.current && (sourceMode === 'voice' || voiceActiveRef.current)) {
        speakAssistantReply(finalReplyText, genToken, assistantMsg.id);
      }

      if (isOnlineRef.current) {
        try {
          if (isNewConv || !(await isPersonalConversationRemoteCreated(convId))) {
            await createPersonalFirestoreConversation({
              conversationId: convId,
              ownerUid: uid,
              title: convTitle,
              languageMode: languageModeRef.current,
              lastEngineUsed: engineUsed,
            });
            await markPersonalConversationRemoteCreated(convId);
          }
          await appendPersonalFirestoreMessage({
            conversationId: convId,
            ownerUid: uid,
            message: ownerMsg,
            title: convTitle,
          });
          await markPersonalMessageSynced(ownerMsg.id);
          await appendPersonalFirestoreMessage({
            conversationId: convId,
            ownerUid: uid,
            message: assistantMsg,
            title: convTitle,
          });
          await markPersonalMessageSynced(assistantMsg.id);
          await updatePersonalFirestoreConversation({
            conversationId: convId,
            title: convTitle,
            languageMode: languageModeRef.current,
            lastEngineUsed: engineUsed,
            messageCount: withReply.length,
            fallbackOwnerUid: uid,
          });
          await markPersonalConversationSynced(convId);
        } catch {
          // Offline / timeout -> stays queued safely in IndexedDB
        }
      }
      await refreshPendingCount();
    } finally {
      setIsSending(false);
    }
  }

  function startSpeechRecognitionLoop() {
    if (!voiceActiveRef.current || isRecognizingRef.current) return;
    if (!voiceCaps.recognitionConstructor) {
      setVoiceError('Live voice recognition is unavailable in this browser. Please type below.');
      return;
    }

    try {
      const rec = new voiceCaps.recognitionConstructor();
      recognitionRef.current = rec;
      rec.continuous = !isIOSDevice();
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = recLangRef.current;

      rec.onstart = () => {
        isRecognizingRef.current = true;
        setVoiceError('');
      };

      rec.onresult = (event) => {
        const finals: string[] = [];
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          const picked = pickBestSpeechAlternative(item);
          if (!picked.transcript) continue;
          if (item.isFinal) {
            finals.push(picked.transcript);
          } else {
            interim += (interim ? ' ' : '') + picked.transcript;
          }
        }
        turnManagerRef.current?.handleRecognitionTranscript({
          finalChunks: finals,
          interimChunk: interim,
        });
      };

      rec.onerror = (ev) => {
        const code = ev?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceError('Microphone permission blocked. Allow mic access or type below.');
          stopVoiceConversation();
        }
      };

      rec.onend = () => {
        isRecognizingRef.current = false;
        recognitionRef.current = null;
        if (voiceActiveRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            startSpeechRecognitionLoop();
          }, 180);
        }
      };

      rec.start();
    } catch {
      isRecognizingRef.current = false;
    }
  }

  async function startVoiceConversation() {
    setVoiceError('');
    if (!voiceCaps.speechRecognitionSupported) {
      setVoiceError('Browser SpeechRecognition is not supported here. Use text chat below.');
      return;
    }

    const micDiag = await verifyMicrophoneAccess();
    if (!micDiag.ok) {
      setVoiceError(micDiag.message);
      return;
    }

    const mgr = new VoiceTurnManager({
      onPhaseChange: (phase) => setTurnPhase(phase),
      onInterimChange: (preview) => setInterimTranscript(preview),
      onCancelAiPlayback: () => {
        stopBrowserSpeech();
      },
      onCommitUserTurn: (committedText) => {
        setInterimTranscript('');
        void handleSendTurn(committedText, 'voice');
      },
    });
    mgr.setConfig({
      strictEchoGuard: false,
      sensitivity: 'normal',
      baseSilenceWindowMs: 950,
    });
    mgr.startCall();
    turnManagerRef.current = mgr;

    voiceActiveRef.current = true;
    setVoiceActive(true);
    setTurnPhase('listening');

    vadControllerRef.current = await startLiveVadMonitor({
      getSensitivity: () => 'normal',
      onSpeechStart: () => {
        turnManagerRef.current?.handleVadSpeechStart();
      },
      onSpeechEnd: () => {
        turnManagerRef.current?.handleVadSpeechEnd();
      },
    });

    startSpeechRecognitionLoop();
  }

  function stopVoiceConversation() {
    voiceActiveRef.current = false;
    setVoiceActive(false);
    setTurnPhase('idle');
    setInterimTranscript('');
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore abort error
      }
      recognitionRef.current = null;
    }
    isRecognizingRef.current = false;
    if (vadControllerRef.current) {
      void vadControllerRef.current.stop();
      vadControllerRef.current = null;
    }
    turnManagerRef.current?.endCall();
    turnManagerRef.current = null;
    stopBrowserSpeech();
  }

  function handleStopAiSpeakingNow() {
    setSpeakingMessageId(null);
    turnManagerRef.current?.interruptAi('manual');
    stopBrowserSpeech();
  }

  function handleNewConversation() {
    stopVoiceConversation();
    activeConvIdRef.current = null;
    messagesRef.current = [];
    personalMemoryRef.current = createInitialPersonalMemory();
    setActiveConvId(null);
    setMessages([]);
    setInterimTranscript('');
    setConfirmDeleteId(null);
    setShowMobileHistory(false);
  }

  async function handleSelectConversation(convId: string) {
    stopVoiceConversation();
    setActiveConvId(convId);
    activeConvIdRef.current = convId;
    personalMemoryRef.current = createInitialPersonalMemory();
    setConfirmDeleteId(null);
    setShowMobileHistory(false);
    const localMsgs = await listPersonalMessagesLocal(convId);
    setMessages(localMsgs);
  }

  async function handleConfirmDeleteConversation(convId: string) {
    setDeletingId(convId);
    try {
      await deletePersonalConversationLocal(convId);
      if (isOnlineRef.current) {
        try {
          await deletePersonalFirestoreConversation(convId);
        } catch {
          // Ignore remote missing doc
        }
      }
      if (activeConvIdRef.current === convId) {
        handleNewConversation();
      }
      await refreshLocalConversationsList();
      await refreshPendingCount();
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  }

  async function handleCopyText(msgId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msgId ? null : prev));
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleGoogleLogin() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  }

  const filteredConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, historySearch]);

  // --- STRICT OWNER-ONLY ACCESS GATE ---
  if (!authReady || checkingAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 text-center text-sm text-slate-500">
        Verifying private owner session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-10 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                W LORD — MY PERSONAL AI (OWNER ONLY)
              </h1>
              <p className="text-xs text-slate-500">
                Private bilingual Urdu &amp; English assistant for business owner tasks, drafts, and
                translations.
              </p>
            </div>
          </div>

          {authError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            className="w-full min-h-[48px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl transition-colors"
          >
            Sign in with Google as Owner
          </button>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Strictly private to the authorized owner ({BOOTSTRAPPED_ADMIN_EMAIL}). Public
            customers cannot view My Personal AI or its saved conversation history.
          </p>
        </div>
      </div>
    );
  }

  if (!isAdminVerified) {
    return (
      <div className="max-w-md mx-auto px-4 py-10 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-rose-700 font-semibold text-sm">
            <AlertCircle className="w-5 h-5" />
            <span>Owner Access Required</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Signed in as <span className="font-mono font-medium">{user.email}</span>. My Personal
            AI is private to <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span> and
            hidden from public accounts.
          </p>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="w-full min-h-[44px] px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-xl"
          >
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleNewConversation}
          className="flex-1 min-h-[40px] px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
        >
          <MessageSquarePlus className="w-4 h-4" />
          New Personal Chat
        </button>
        <button
          type="button"
          onClick={() => setShowMobileHistory(false)}
          className="lg:hidden p-2 text-slate-500 hover:text-slate-800 rounded-lg"
          aria-label="Close history"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 border-b border-slate-100">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search personal chats..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {filteredConversations.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8 px-3">
            No saved personal conversations yet. Start chatting below!
          </p>
        ) : (
          filteredConversations.map((conv) => {
            const selected = conv.id === activeConvId;
            const confirmingDelete = confirmDeleteId === conv.id;
            return (
              <div
                key={conv.id}
                className={`rounded-xl border p-2.5 transition-colors ${
                  selected
                    ? 'bg-teal-50/70 border-teal-300'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleSelectConversation(conv.id)}
                  className="w-full text-left"
                >
                  <div
                    dir={isArabicUrdu(conv.title) ? 'rtl' : 'ltr'}
                    className="text-xs font-semibold text-slate-900 line-clamp-2"
                  >
                    {conv.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                    <span>{conv.messageCount} msgs</span>
                    <span>
                      {conv.lastEngineUsed === 'gemini_server' ? 'Gemini' : 'Local'}
                    </span>
                  </div>
                </button>

                <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">
                    {new Date(conv.updatedAtMs).toLocaleDateString()}
                  </span>
                  {confirmingDelete ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={deletingId === conv.id}
                        onClick={() => void handleConfirmDeleteConversation(conv.id)}
                        className="px-2 py-0.5 text-[10px] font-medium bg-rose-600 text-white rounded-md hover:bg-rose-700"
                      >
                        {deletingId === conv.id ? 'Deleting...' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 text-[10px] text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(conv.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      title="Delete conversation"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-5">
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex min-h-[76vh] max-h-[84vh] relative">
        {/* Desktop History Sidebar */}
        <aside className="hidden lg:flex lg:w-72 shrink-0 border-r border-slate-200 bg-slate-50/40 flex-col">
          {sidebarContent}
        </aside>

        {/* Mobile History Drawer Overlay */}
        {showMobileHistory && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 shadow-xl">
              {sidebarContent}
            </div>
            <button
              type="button"
              aria-label="Close history backdrop"
              className="flex-1 bg-slate-900/35"
              onClick={() => setShowMobileHistory(false)}
            />
          </div>
        )}

        {/* Main Workspace */}
        <section className="flex-1 flex flex-col min-w-0">
          {/* Header Bar */}
          <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowMobileHistory(true)}
                className="lg:hidden min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 flex items-center gap-1.5"
              >
                <History className="w-4 h-4" />
                <span>History ({conversations.length})</span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    W LORD — MY PERSONAL AI
                  </h1>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  Private Owner Workspace · {user.email}
                  {!firestoreStatus.reachable && isOnline ? ' · Local Cache Ready' : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Online / Offline Badge */}
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isOnline ? 'Online' : 'Offline Local'}
              </span>

              {/* Active Engine Badge */}
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                <Sparkles className="w-3 h-3 text-teal-700" />
                {activeEngineMode === 'gemini_server'
                  ? 'Gemini Server'
                  : 'Local Bilingual ($0)'}
              </span>

              {pendingSyncCount > 0 && (
                <span className="px-2 py-1 rounded-lg text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                  {pendingSyncCount} pending sync
                </span>
              )}

              <button
                type="button"
                onClick={handleNewConversation}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                New Chat
              </button>

              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-600 hover:bg-slate-50"
                title="Sign out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Compact Voice & Language Controls Bar */}
          <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  voiceActive ? stopVoiceConversation() : void startVoiceConversation()
                }
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  voiceActive
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-teal-700 hover:bg-teal-800 text-white'
                }`}
              >
                {voiceActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {voiceActive ? 'End Voice' : 'Start Voice Chat'}
              </button>

              {voiceActive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white border border-slate-200 text-slate-700">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      turnPhase === 'ai_speaking'
                        ? 'bg-teal-600 animate-pulse'
                        : turnPhase === 'user_speaking'
                        ? 'bg-emerald-600 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  {turnPhase === 'ai_speaking'
                    ? 'Speaking (talk anytime to interrupt)'
                    : turnPhase === 'user_speaking'
                    ? 'Listening to you...'
                    : turnPhase === 'thinking'
                    ? 'Thinking...'
                    : 'Listening'}
                </span>
              )}

              {turnPhase === 'ai_speaking' && (
                <button
                  type="button"
                  onClick={handleStopAiSpeakingNow}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-100 text-amber-900 hover:bg-amber-200 inline-flex items-center gap-1"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop Speaking
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Language preference */}
              <div className="inline-flex items-center gap-1 text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-1">
                <Globe className="w-3 h-3 text-slate-500" />
                <select
                  aria-label="Reply language preference"
                  value={languageMode}
                  onChange={(e) => setLanguageMode(e.target.value as PersonalLanguageMode)}
                  className="bg-transparent text-[11px] font-medium text-slate-800 focus:outline-none"
                >
                  <option value="auto">Auto (Urdu / English)</option>
                  <option value="ur">Urdu Priority</option>
                  <option value="en">English Priority</option>
                </select>
              </div>

              {/* Voice Recognition Language */}
              <button
                type="button"
                onClick={() => {
                  const next = recLang === 'en-US' ? 'ur-PK' : 'en-US';
                  setRecLang(next);
                  recLangRef.current = next;
                  if (voiceActive && recognitionRef.current) {
                    try {
                      recognitionRef.current.abort();
                    } catch {
                      // onend loop restarts automatically with updated recLangRef
                    }
                  }
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                title="Switch speech recognition microphone language"
              >
                Mic: {recLang === 'ur-PK' ? 'Urdu (ur-PK)' : 'English (en-US)'}
              </button>

              {/* Speaker Toggle */}
              <button
                type="button"
                onClick={() => {
                  const next = !speakerOn;
                  setSpeakerOn(next);
                  if (!next) {
                    setSpeakingMessageId(null);
                    stopBrowserSpeech();
                  }
                }}
                className={`p-1.5 rounded-lg border text-xs ${
                  speakerOn
                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    : 'bg-slate-200 border-slate-300 text-slate-500'
                }`}
                title={speakerOn ? 'Voice replies ON' : 'Voice replies Muted'}
                aria-label={speakerOn ? 'Mute voice replies' : 'Enable voice replies'}
              >
                {speakerOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {engineNotice && (
            <div className="mx-4 mt-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-center justify-between gap-2">
              <span>{engineNotice}</span>
              <button
                type="button"
                onClick={() => setEngineNotice('')}
                className="text-amber-600 hover:text-amber-900"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {voiceError && (
            <div className="mx-4 mt-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2">
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError('')}
                className="text-rose-500 hover:text-rose-800"
                aria-label="Dismiss voice warning"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Chat Thread */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/30">
            {messages.length === 0 ? (
              <div className="max-w-xl mx-auto py-8 sm:py-12 text-center space-y-5">
                <div className="space-y-1.5">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    Assalam o Alaikum! Ask or speak naturally in Urdu or English
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    Draft buyer replies, translate Urdu into natural business English, generate
                    W LORD MARKET product descriptions, or ask technical questions about AI Studio
                    and Netlify—online or offline.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void handleSendTurn(item.prompt, 'text')}
                      className="p-3 rounded-xl bg-white border border-slate-200 hover:border-teal-400 hover:bg-teal-50/30 transition-colors text-left"
                    >
                      <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                        {item.prompt}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwner = msg.role === 'owner';
                const rtl = isArabicUrdu(msg.text);
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isOwner ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm space-y-1.5 shadow-xs ${
                        isOwner
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-900'
                      }`}
                    >
                      <div
                        dir={rtl ? 'rtl' : 'ltr'}
                        className="whitespace-pre-wrap leading-relaxed break-words"
                      >
                        {msg.text}
                      </div>

                      <div
                        className={`flex items-center justify-between gap-3 pt-1 text-[10px] ${
                          isOwner ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        <span>
                          {isOwner ? 'You' : msg.engineMode === 'gemini_server' ? 'Gemini AI' : 'Personal AI'} ·{' '}
                          {msg.sourceMode === 'voice' ? 'Voice' : 'Text'}
                        </span>

                        {!isOwner && (
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                if (speakingMessageId === msg.id) {
                                  handleStopAiSpeakingNow();
                                } else {
                                  speakAssistantReply(msg.text, undefined, msg.id);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-700 font-medium"
                            >
                              {speakingMessageId === msg.id ? (
                                <>
                                  <Square className="w-3 h-3 fill-current text-rose-600" />
                                  <span className="text-rose-600">Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-700 font-medium"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span className="text-emerald-600">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {interimTranscript && (
              <div className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl px-4 py-2.5 text-xs bg-slate-200/75 text-slate-700 italic">
                  {interimTranscript}...
                </div>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim() || isSending) return;
              const toSend = draft;
              setDraft('');
              void handleSendTurn(toSend, 'text');
            }}
            className="p-3 sm:p-4 border-t border-slate-200 bg-white"
          >
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (draft.trim() && !isSending) {
                      const toSend = draft;
                      setDraft('');
                      void handleSendTurn(toSend, 'text');
                    }
                  }
                }}
                dir={isArabicUrdu(draft) ? 'rtl' : 'ltr'}
                placeholder="Type in Urdu, Roman Urdu, or English... (Enter to send)"
                className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
              />
              <button
                type="submit"
                disabled={isSending || !draft.trim()}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{isSending ? 'Sending...' : 'Send'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
