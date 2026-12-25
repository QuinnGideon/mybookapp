import { useEffect, useMemo, useRef, useState } from 'react';
import { Radio, Network, Library, Settings, Plus, HelpCircle, Cloud } from 'lucide-react';
import { useTasteStore } from './store/useTasteStore';
import { rankRecommendations } from './engine/tasteEngine';
import { ListeningDeck } from './components/ListeningDeck';
import { TasteGraphView } from './components/TasteGraphView';
import { LibraryView } from './components/LibraryView';
import { OnboardingGuide } from './components/OnboardingGuide';
import {
  AddBookModal,
  AddInfluenceModal,
  ReviewModal,
  SettingsModal,
} from './components/Modals';
import { discoverNewRecommendations, generateBookSummaries, importFromChatText } from './services/geminiService';
import { parseLibbyExport } from './utils/libbyCsv';
import type { BookItem, BookStatus } from './types';

type ActiveTab = 'deck' | 'graph' | 'library';
const ONBOARDED_KEY = 'foliofreq_onboarded_v1';
const SYNC_KEY_STORAGE = 'foliofreq_sync_key';

export default function App() {
  const {
    books,
    influences,
    settings,
    updateSettings,
    updateBookStatus,
    updateBookReview,
    updateBooksBatch,
    addBooks,
    addInfluence,
    updateInfluenceWeight,
    removeInfluence,
    exportBackup,
    importBackup,
    resetToSeed,
  } = useTasteStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('deck');
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDED_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [showAddInfluence, setShowAddInfluence] = useState(false);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [reviewingBook, setReviewingBook] = useState<BookItem | null>(null);

  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isFillingSummaries, setIsFillingSummaries] = useState(false);
  const [summaryStatus, setSummaryStatus] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    undo?: () => void;
  } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = (message: string, undo?: () => void) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  };

  const handleStatusChangeWithToast = (
    id: string,
    nextStatus: BookStatus,
    extra?: { userRating?: number; userReview?: string }
  ) => {
    const existing = books.find((b) => b.id === id);
    const prevStatus = existing?.status;
    updateBookStatus(id, nextStatus, extra);
    if (!existing) return;

    const statusLabel: Record<BookStatus, string> = {
      listening: `Moved “${existing.title}” to Currently Listening at the top.`,
      queued: `Saved “${existing.title}” to Listening & Saved.`,
      recommended: `Moved “${existing.title}” back to your recommendations.`,
      finished: `Marked “${existing.title}” as Finished.`,
      skipped: `Passed on “${existing.title}” (moved to My Books → Passed).`,
    };
    showToast(
      statusLabel[nextStatus],
      prevStatus && prevStatus !== nextStatus
        ? () => updateBookStatus(id, prevStatus)
        : undefined
    );
  };

  // Automatic Cross-Device Cloud Sync state
  const [syncKey, setSyncKey] = useState<string>(() => {
    try {
      return localStorage.getItem(SYNC_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  });
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const skipNextAutoPush = useRef(true);

  const closeOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const pushStateToCloud = async (key: string) => {
    setSyncState('syncing');
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-foliofreq-sync-key': key,
      },
      body: JSON.stringify({
        books,
        influences,
        settings: { ...settings, geminiApiKey: '' },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSyncState('error');
      throw new Error(data.error || `Sync failed (${res.status})`);
    }
    setSyncState('synced');
    setLastSyncedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  };

  const pullStateFromCloud = async (key: string): Promise<boolean> => {
    setSyncState('syncing');
    const res = await fetch('/api/state', {
      method: 'GET',
      headers: { 'x-foliofreq-sync-key': key },
    });
    const data = await res.json();
    if (!res.ok) {
      setSyncState('error');
      throw new Error(data.error || `Pull failed (${res.status})`);
    }
    if (!data.found || !data.payload) {
      setSyncState('idle');
      return false;
    }
    skipNextAutoPush.current = true;
    const imported = importBackup(JSON.stringify(data.payload));
    if (!imported.ok) {
      setSyncState('error');
      throw new Error(imported.error || 'Failed to apply cloud data');
    }
    setSyncState('synced');
    setLastSyncedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    return true;
  };

  // Auto-pull once on app launch if sync is already connected
  useEffect(() => {
    if (!syncKey) return;
    pullStateFromCloud(syncKey).catch(() => {
      // Stay usable offline even if network is unavailable
      setSyncState('idle');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-push (debounced 1.5s) whenever library/influences/settings change while connected
  useEffect(() => {
    if (!syncKey) return;
    if (skipNextAutoPush.current) {
      skipNextAutoPush.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      pushStateToCloud(syncKey).catch(() => {
        setSyncState('error');
      });
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books, influences, settings, syncKey]);

  const handleConnectSync = async (newKey: string): Promise<'pulled' | 'pushed'> => {
    const found = await pullStateFromCloud(newKey);
    localStorage.setItem(SYNC_KEY_STORAGE, newKey);
    setSyncKey(newKey);
    if (found) return 'pulled';
    await pushStateToCloud(newKey);
    return 'pushed';
  };

  const handleDisconnectSync = () => {
    localStorage.removeItem(SYNC_KEY_STORAGE);
    setSyncKey('');
    setSyncState('idle');
    setLastSyncedAt(null);
  };

  const rankedBooks = useMemo(
    () => rankRecommendations(books, influences, settings),
    [books, influences, settings]
  );

  const stats = useMemo(() => {
    const leisure = books.filter((b) => b.shelf === 'leisure');
    return {
      finished: leisure.filter((b) => b.status === 'finished').length,
      unread: leisure.filter((b) => b.status === 'recommended' || b.status === 'queued').length,
    };
  }, [books]);

  const handleDiscoverAI = async () => {
    setIsDiscovering(true);
    setAiError(null);
    try {
      const fresh = await discoverNewRecommendations(
        settings.geminiApiKey,
        books,
        influences,
        settings
      );
      addBooks(fresh);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not fetch new picks.';
      setAiError(msg);
      if (msg.toLowerCase().includes('api key')) {
        setShowSettings(true);
      }
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleImportChatWithAI = async (rawText: string) => {
    const res = await importFromChatText(settings.geminiApiKey, rawText);
    if (res.books.length > 0) addBooks(res.books);
    for (const inf of res.influences) {
      addInfluence(inf);
    }
    return { booksAdded: res.books.length, influencesAdded: res.influences.length };
  };

  const handleFillSummaries = async (targetBooks: BookItem[]): Promise<number> => {
    if (targetBooks.length === 0) return 0;
    setIsFillingSummaries(true);
    setSummaryStatus(null);
    try {
      const patches = await generateBookSummaries(settings.geminiApiKey, targetBooks);
      updateBooksBatch(patches);
      if (reviewingBook) {
        const match = patches.find((p) => p.id === reviewingBook.id);
        if (match) {
          setReviewingBook((prev) => (prev ? { ...prev, ...match.patch } : null));
        }
      }
      setSummaryStatus(
        patches.length > 0
          ? `Added plot summaries for ${patches.length} book${patches.length === 1 ? '' : 's'}!`
          : 'No summaries were returned—try again in a moment.'
      );
      return patches.length;
    } catch (err) {
      setSummaryStatus(err instanceof Error ? err.message : 'Could not fetch book summaries.');
      return 0;
    } finally {
      setIsFillingSummaries(false);
    }
  };

  const handleImportLibbyFile = (rawText: string, fileName: string) => {
    const res = parseLibbyExport(rawText, fileName, books);
    if (res.newBooks.length > 0) {
      addBooks(res.newBooks);
      // Automatically fetch memory-jogger summaries in the background for newly imported Libby books
      handleFillSummaries(res.newBooks).catch(() => {
        // user can always click "Fill Missing Summaries" later if offline
      });
    }
    for (const upd of res.statusUpdates) {
      updateBookStatus(upd.id, upd.status);
    }
    return { newCount: res.newBooks.length, updatedCount: res.statusUpdates.length };
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1C1814] pb-24 sm:pb-12">
      {/* Top Editorial + Hardware Masthead */}
      <header className="sticky top-0 z-30 bg-[#F5F0E6]/95 backdrop-blur border-b border-[#D8CEBE]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1C1814] text-[#F5F0E6] flex items-center justify-center font-editorial font-bold text-lg shadow-[2px_2px_0_#C2410C] shrink-0">
              F
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl font-bold tracking-tight leading-none whitespace-nowrap">
                  FolioFreq
                </h1>
                <span className="hidden lg:inline-block whitespace-nowrap font-tech text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#EDE6D8] border border-[#D8CEBE] text-[#665B4F]">
                  AUDIOBOOK PICKS
                </span>
              </div>
              <div className="font-tech text-[10px] text-[#665B4F] mt-1 whitespace-nowrap truncate">
                {stats.finished} FINISHED · {stats.unread} UNREAD · {influences.length} FAVORITES
              </div>
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden sm:flex items-center gap-1 bg-[#EDE6D8] p-1 rounded-xl border border-[#D8CEBE]">
            {(
              [
                ['deck', 'For You', Radio],
                ['graph', 'My Taste', Network],
                ['library', 'My Books', Library],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === key
                    ? 'bg-[#1C1814] text-[#F5F0E6] shadow-xs'
                    : 'text-[#4E453C] hover:text-[#1C1814]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAddInfluence(true)}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Favorite
            </button>
            <button
              onClick={() => setShowSettings(true)}
              title={syncKey ? 'Cloud auto-sync is active' : 'Set up phone & laptop sync'}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                syncKey
                  ? 'bg-[#2F5D50]/10 border-[#2F5D50]/40 text-[#2F5D50]'
                  : 'bg-[#EDE6D8] hover:bg-[#E2D8C5] border-[#D8CEBE] text-[#4E453C]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {syncKey ? (syncState === 'syncing' ? 'Syncing…' : 'Synced') : 'Sync'}
              </span>
            </button>
            <button
              onClick={() => setShowOnboarding(true)}
              aria-label="How FolioFreq works"
              title="How it works"
              className="p-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D8CEBE] text-[#1C1814] transition cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Open Settings"
              className="p-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D8CEBE] text-[#1C1814] transition cursor-pointer relative"
            >
              <Settings className="w-4 h-4" />
              {settings.geminiApiKey && (
                <span className="w-2 h-2 rounded-full bg-[#2F5D50] absolute top-1 right-1" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        {activeTab === 'deck' && (
          <ListeningDeck
            rankedBooks={rankedBooks}
            books={books}
            influences={influences}
            settings={settings}
            onUpdateSettings={updateSettings}
            onUpdateBookStatus={handleStatusChangeWithToast}
            onOpenReviewModal={(book) => setReviewingBook(book)}
            onOpenAddInfluence={() => setShowAddInfluence(true)}
            onDiscoverAI={handleDiscoverAI}
            isDiscovering={isDiscovering}
            aiError={aiError}
          />
        )}

        {activeTab === 'graph' && (
          <TasteGraphView
            influences={influences}
            books={books}
            rankedBooks={rankedBooks}
            onUpdateWeight={updateInfluenceWeight}
            onRemoveInfluence={removeInfluence}
            onOpenAddInfluence={() => setShowAddInfluence(true)}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            books={books}
            onUpdateBookStatus={handleStatusChangeWithToast}
            onOpenReviewModal={(book) => setReviewingBook(book)}
            onOpenAddBook={() => setShowAddBook(true)}
            onFillSummaries={handleFillSummaries}
            isFillingSummaries={isFillingSummaries}
            summaryStatus={summaryStatus}
          />
        )}
      </main>

      {/* Toast feedback banner with Undo */}
      {toast && (
        <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] bg-[#1C1814] text-[#F5F0E6] border border-[#C2410C] rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <span className="text-xs leading-snug">{toast.message}</span>
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="px-2.5 py-1 rounded-md bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {/* Mobile Bottom PWA Navigation Bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FBF8F1]/95 backdrop-blur border-t border-[#D8CEBE] px-2 py-2 flex items-center justify-around">
        {(
          [
            ['deck', 'For You', Radio],
            ['graph', 'My Taste', Network],
            ['library', 'My Books', Library],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex flex-col items-center gap-0.5 px-4 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
              activeTab === key ? 'text-[#C2410C]' : 'text-[#665B4F]'
            }`}
          >
            <Icon className="w-5 h-5" />
            {label}
          </button>
        ))}
        <button
          onClick={() => setShowAddInfluence(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-semibold text-[#2F5D50] cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          Add
        </button>
      </nav>

      {/* Modals */}
      {showOnboarding && (
        <OnboardingGuide
          onClose={closeOnboarding}
          onJumpToTab={(tab) => setActiveTab(tab)}
        />
      )}

      {showAddInfluence && (
        <AddInfluenceModal
          onClose={() => setShowAddInfluence(false)}
          onSave={(inf) => addInfluence(inf)}
        />
      )}

      {showAddBook && (
        <AddBookModal
          onClose={() => setShowAddBook(false)}
          onSave={(book) => addBooks([book])}
        />
      )}

      {reviewingBook && (
        <ReviewModal
          book={reviewingBook}
          onClose={() => setReviewingBook(null)}
          onGetSummary={async (book) => {
            await handleFillSummaries([book]);
          }}
          onSave={(bookId, rating, review, markFinished) => {
            if (markFinished) {
              handleStatusChangeWithToast(bookId, 'finished', { userRating: rating, userReview: review });
            } else {
              updateBookReview(bookId, rating, review);
            }
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          syncKey={syncKey}
          syncState={syncState}
          lastSyncedAt={lastSyncedAt}
          onUpdateSettings={updateSettings}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          onResetToSeed={resetToSeed}
          onImportChatWithAI={handleImportChatWithAI}
          onImportLibbyFile={handleImportLibbyFile}
          onConnectSync={handleConnectSync}
          onDisconnectSync={handleDisconnectSync}
          onManualSyncNow={() => pushStateToCloud(syncKey)}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
