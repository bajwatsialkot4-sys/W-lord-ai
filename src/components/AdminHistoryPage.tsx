import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  Lock,
  LogOut,
  Clock,
  Calendar,
  User as UserIcon,
  Phone,
  Package,
  ArrowLeft,
  Languages,
  AlertCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  deleteFirestoreConversation,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type { LiveMessage, StoredConversation } from '../types';

interface AdminHistoryPageProps {
  user: User | null;
  authReady: boolean;
  firestoreStatus: { reachable: boolean; offline: boolean; message: string };
}

export function AdminHistoryPage({
  user,
  authReady,
  firestoreStatus,
}: AdminHistoryPageProps) {
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authError, setAuthError] = useState('');

  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllEnglish, setShowAllEnglish] = useState(true);
  const [revealedEnglishIds, setRevealedEnglishIds] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'thread'>('list');

  // Verify admin privilege when Firebase Auth user changes
  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      if (!user) {
        setIsAdminVerified(false);
        return;
      }
      if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && user.emailVerified) {
        if (active) setIsAdminVerified(true);
        return;
      }
      setCheckingAdmin(true);
      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (active) {
          setIsAdminVerified(snap.exists() && Boolean(user.emailVerified));
        }
      } catch {
        if (active) setIsAdminVerified(false);
      } finally {
        if (active) setCheckingAdmin(false);
      }
    }
    void checkAdmin();
    return () => {
      active = false;
    };
  }, [user]);

  // Listen to conversations collection only when authenticated admin
  useEffect(() => {
    if (!authReady || !user || !isAdminVerified) {
      setConversations([]);
      return;
    }
    const q = query(collection(db, 'conversations'), orderBy('startedAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: StoredConversation[] = snapshot.docs.map((d) => {
          const data = d.data();
          const startedTs = data.startedAt as Timestamp | undefined;
          const endedTs = data.endedAt as Timestamp | undefined;
          return {
            id: d.id,
            ownerUid: String(data.ownerUid || ''),
            status: data.status === 'ended' ? 'ended' : 'live',
            channel: data.channel || 'live_voice',
            startedAtMs: startedTs ? startedTs.toMillis() : Date.now(),
            endedAtMs: endedTs ? endedTs.toMillis() : null,
            durationSeconds: Number(data.durationSeconds || 0),
            customerName: String(data.customerName || ''),
            customerContact: String(data.customerContact || ''),
            destinationCountry: String(data.destinationCountry || ''),
            productDiscussed: String(data.productDiscussed || ''),
            customerRequirements: String(data.customerRequirements || ''),
            orderDiscussionSummary: String(data.orderDiscussionSummary || ''),
            messageCount: Number(data.messageCount || 0),
          };
        });
        setConversations(list);
        setSelectedConvId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'conversations');
      }
    );
    return () => unsub();
  }, [authReady, user, isAdminVerified]);

  // Listen to selected conversation messages in chronological order
  useEffect(() => {
    if (!authReady || !user || !isAdminVerified || !selectedConvId) {
      setMessages([]);
      return;
    }
    const path = `conversations/${selectedConvId}/messages`;
    const q = query(collection(db, 'conversations', selectedConvId, 'messages'), orderBy('orderIndex', 'asc'));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const msgs: LiveMessage[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.timestamp as Timestamp | undefined;
          return {
            id: d.id,
            orderIndex: Number(data.orderIndex || 0),
            speaker: data.speaker === 'assistant' ? 'assistant' : 'customer',
            englishText: String(data.englishText || ''),
            urduText: String(data.urduText || ''),
            sourceMode: data.sourceMode === 'text' ? 'text' : 'voice',
            timestampIso: ts ? ts.toDate().toISOString() : new Date().toISOString(),
          };
        });
        setMessages(msgs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [authReady, user, isAdminVerified, selectedConvId]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        c.customerContact.toLowerCase().includes(q) ||
        c.destinationCountry.toLowerCase().includes(q) ||
        c.productDiscussed.toLowerCase().includes(q) ||
        c.customerRequirements.toLowerCase().includes(q) ||
        c.orderDiscussionSummary.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  const selectedConv =
    conversations.find((c) => c.id === selectedConvId) ?? null;

  async function handleGoogleLogin() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  }

  async function handleDeleteConversation(convId: string) {
    if (!window.confirm('Delete this saved conversation and all its messages permanently?')) {
      return;
    }
    setDeletingId(convId);
    try {
      await deleteFirestoreConversation(convId);
      if (selectedConvId === convId) {
        setSelectedConvId(null);
        setMobileView('list');
      }
    } finally {
      setDeletingId(null);
    }
  }

  // Auth Loading / Gate
  if (!authReady || checkingAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 text-center text-sm text-slate-500">
        Verifying Firebase administrator session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-10 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                W LORD AI — ADMIN CONVERSATION HISTORY
              </h1>
              <p className="text-xs text-slate-500">
                Sign in with your authorized Google account to read customer conversations in Urdu.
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
            Sign in with Google
          </button>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Protected by Firebase Authentication and Firestore security rules. Only authorized
            administrators ({BOOTSTRAPPED_ADMIN_EMAIL}) can view or delete conversation records.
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
            <span>Administrator Access Required</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Signed in as <span className="font-mono font-medium">{user.email}</span>, which is not
            in the authorized administrator list. Sign in with{' '}
            <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span> to access Admin
            Conversation History.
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

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
      {/* Top Admin Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight">
            W LORD AI — ADMIN CONVERSATION HISTORY
          </h1>
          <p className="text-xs text-slate-500">
            {user.email} · Firestore: {firestoreStatus.reachable ? 'Connected' : firestoreStatus.message} ·{' '}
            <span className="tabular-nums">{conversations.length}</span> saved conversations
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAllEnglish((v) => !v)}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl inline-flex items-center gap-1.5"
          >
            <Languages className="w-4 h-4 text-teal-700" />
            {showAllEnglish ? 'Hide English Text' : 'Show English Text'}
          </button>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* WhatsApp-Style Split Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[70vh]">
        {/* Left Sidebar: Saved Conversations List */}
        <aside
          className={`lg:col-span-4 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden ${
            mobileView === 'thread' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-slate-200">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, product, country..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {conversations.length === 0
                  ? 'No saved conversations yet. Start a live call or text chat on the Live Assistant page to record your first customer inquiry.'
                  : 'No conversations match your search.'}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const active = conv.id === selectedConvId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      setMobileView('thread');
                    }}
                    className={`w-full text-left p-4 transition-colors space-y-1.5 ${
                      active ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {conv.customerName || 'Customer Inquiry'}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {new Date(conv.startedAtMs).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {conv.productDiscussed || 'Product not specified yet'}
                      {conv.destinationCountry ? ` · ${conv.destinationCountry}` : ''}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="tabular-nums">
                        {new Date(conv.startedAtMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {formatDuration(conv.durationSeconds)}
                      </span>
                      <span className="tabular-nums">{conv.messageCount} msgs</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: WhatsApp-Style Chronological Urdu Conversation */}
        <section
          className={`lg:col-span-8 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden ${
            mobileView === 'list' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {!selectedConv ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center text-sm text-slate-500">
              Select a conversation to read the Urdu translation and order summary.
            </div>
          ) : (
            <>
              {/* Conversation Details Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMobileView('list')}
                      className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-700"
                      aria-label="Back to conversations list"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {selectedConv.customerName || 'International Customer'}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-0.5">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5" />
                          Started:{' '}
                          {new Date(selectedConv.startedAtMs).toLocaleString([], {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          Ended:{' '}
                          {selectedConv.endedAtMs
                            ? new Date(selectedConv.endedAtMs).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : selectedConv.status === 'live'
                            ? 'Live Now'
                            : 'Active / Not ended'}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDuration(selectedConv.durationSeconds)}
                        </span>
                        <span className="font-medium text-teal-700">
                          {selectedConv.status === 'live' ? 'Live Now' : 'Completed'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDeleteConversation(selectedConv.id)}
                    disabled={deletingId === selectedConv.id}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-xl inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    {deletingId === selectedConv.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>

                {/* Extracted Customer & Order Discussion Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-slate-200/70">
                  <div className="flex items-start gap-1.5">
                    <UserIcon className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-400">Customer &amp; Country</div>
                      <div className="font-medium text-slate-800">
                        {[selectedConv.customerName, selectedConv.destinationCountry]
                          .filter(Boolean)
                          .join(' · ') || 'Not provided'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-400">Contact</div>
                      <div className="font-medium text-slate-800">
                        {selectedConv.customerContact || 'Not provided'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <Package className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-slate-400">Product Discussed</div>
                      <div className="font-medium text-slate-800">
                        {selectedConv.productDiscussed || 'General inquiry'}
                      </div>
                    </div>
                  </div>
                </div>

                {(selectedConv.customerRequirements || selectedConv.orderDiscussionSummary) && (
                  <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                    {selectedConv.customerRequirements && (
                      <p className="text-slate-700">
                        <span className="font-semibold text-slate-900">Requirements: </span>
                        {selectedConv.customerRequirements}
                      </p>
                    )}
                    {selectedConv.orderDiscussionSummary && (
                      <p className="text-slate-700">
                        <span className="font-semibold text-slate-900">Order Summary: </span>
                        {selectedConv.orderDiscussionSummary}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Chronological WhatsApp-Style Chat Thread (Urdu Prominent) */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-100/60">
                {messages.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    Waiting for messages in this conversation...
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isCustomer = msg.speaker === 'customer';
                    const showEnglish = showAllEnglish || Boolean(revealedEnglishIds[msg.id]);

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[90%] sm:max-w-[78%] rounded-2xl p-3.5 sm:p-4 space-y-2 border ${
                            isCustomer
                              ? 'bg-white border-slate-200 text-slate-900'
                              : 'bg-teal-900 border-teal-900 text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 text-[11px] opacity-80">
                            <span className="font-semibold">
                              {isCustomer ? 'Customer' : 'W LORD AI'}
                            </span>
                            <span className="tabular-nums">
                              {new Date(msg.timestampIso).toLocaleString([], {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </span>
                          </div>

                          {/* Prominent Urdu Translation */}
                          <p
                            dir="rtl"
                            className="text-sm sm:text-base leading-relaxed font-medium text-right"
                          >
                            {msg.urduText || 'اردو ترجمہ دستیاب نہیں — نیچے اصل انگریزی متن دیکھیں'}
                          </p>

                          {/* Original English Transcript */}
                          {showEnglish ? (
                            <div
                              className={`pt-2 border-t text-xs leading-relaxed ${
                                isCustomer
                                  ? 'border-slate-100 text-slate-600'
                                  : 'border-teal-800 text-teal-100'
                              }`}
                            >
                              <span className="font-semibold">English: </span>
                              {msg.englishText}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedEnglishIds((prev) => ({ ...prev, [msg.id]: true }))
                              }
                              className={`text-[11px] underline ${
                                isCustomer ? 'text-teal-700' : 'text-teal-200'
                              }`}
                            >
                              View Original English
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Honest Future Channel Status Note */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>
          Future Channel Readiness: WhatsApp Business API (Not Connected) · Facebook Messenger (Not
          Connected) · SIM Phone Calls use Two-Phone Speakerphone Workflow.
        </span>
      </div>
    </div>
  );
}

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
