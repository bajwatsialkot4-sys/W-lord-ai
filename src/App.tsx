/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { PhoneCall, MessageSquareText, Sparkles } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, testFirestoreConnection } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LiveAssistantPage } from './components/LiveAssistantPage';
import { AdminHistoryPage } from './components/AdminHistoryPage';
import { PersonalAiPage } from './components/PersonalAiPage';
import { PWAInstallButton } from './components/PWAInstallButton';

type MainPage = 'live' | 'personal' | 'admin';

export default function App() {
  const [page, setPage] = useState<MainPage>('live');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState<{
    reachable: boolean;
    offline: boolean;
    message: string;
  }>({
    reachable: false,
    offline: false,
    message: 'Checking Firestore...',
  });

  async function refreshFirestore(): Promise<void> {
    const status = await testFirestoreConnection();
    setFirestoreStatus(status);
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });

    void testFirestoreConnection().then(setFirestoreStatus);

    return () => unsub();
  }, []);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-16 md:pb-0">
        {/* Clean 3-Experience Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setPage('live')}
              className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              W LORD AI
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setPage('live')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                  page === 'live'
                    ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-teal-700'
                    : 'hover:text-slate-900'
                }`}
              >
                Live Customer AI
              </button>
              <button
                type="button"
                onClick={() => setPage('personal')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                  page === 'personal'
                    ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-teal-700'
                    : 'hover:text-slate-900'
                }`}
              >
                My Personal AI
              </button>
              <button
                type="button"
                onClick={() => setPage('admin')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
                  page === 'admin'
                    ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-teal-700'
                    : 'hover:text-slate-900'
                }`}
              >
                Admin Urdu History
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => setPage(page === 'live' ? 'personal' : 'live')}
                className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {page === 'live' ? 'My Personal AI' : 'Customer AI'}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1">
          {page === 'live' ? (
            <LiveAssistantPage
              user={user}
              firestoreStatus={firestoreStatus}
              onRefreshFirestore={refreshFirestore}
            />
          ) : page === 'personal' ? (
            <PersonalAiPage
              user={user}
              authReady={authReady}
              firestoreStatus={firestoreStatus}
            />
          ) : (
            <AdminHistoryPage
              user={user}
              authReady={authReady}
              firestoreStatus={firestoreStatus}
            />
          )}
        </main>

        {/* Android-First 3-Tab Bottom Bar */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-3 h-14 items-center">
            <button
              type="button"
              onClick={() => setPage('live')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                page === 'live' ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <PhoneCall className="w-5 h-5" />
              <span className="text-[11px] whitespace-nowrap">Live AI</span>
            </button>
            <button
              type="button"
              onClick={() => setPage('personal')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                page === 'personal' ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span className="text-[11px] whitespace-nowrap">Personal AI</span>
            </button>
            <button
              type="button"
              onClick={() => setPage('admin')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                page === 'admin' ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <MessageSquareText className="w-5 h-5" />
              <span className="text-[11px] whitespace-nowrap">Admin History</span>
            </button>
          </div>
        </nav>
      </div>
    </ErrorBoundary>
  );
}
