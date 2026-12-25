import { useMemo, useState } from 'react';
import { Radio, Network, Library, Settings, Plus, HelpCircle } from 'lucide-react';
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
import { discoverNewRecommendations, importFromChatText } from './services/geminiService';
import type { BookItem } from './types';

type ActiveTab = 'deck' | 'graph' | 'library';
const ONBOARDED_KEY = 'foliofreq_onboarded_v1';

export default function App() {
  const {
    books,
    influences,
    settings,
    updateSettings,
    updateBookStatus,
    updateBookReview,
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
  const [aiError, setAiError] = useState<string | null>(null);

  const closeOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleCloudPush = async (syncKey: string) => {
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-foliofreq-sync-key': syncKey,
      },
      body: JSON.stringify({
        books,
        influences,
        settings: { ...settings, geminiApiKey: '' },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Sync failed (${res.status})`);
  };

  const handleCloudPull = async (syncKey: string) => {
    const res = await fetch('/api/state', {
      method: 'GET',
      headers: { 'x-foliofreq-sync-key': syncKey },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Pull failed (${res.status})`);
    if (!data.found || !data.payload) return false;
    const imported = importBackup(JSON.stringify(data.payload));
    if (!imported.ok) throw new Error(imported.error || 'Failed to apply cloud data');
    return true;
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
    if (!settings.geminiApiKey.trim()) {
      setAiError('Add your optional Gemini API key in Settings to generate fresh AI recommendations.');
      setShowSettings(true);
      return;
    }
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
      setAiError(err instanceof Error ? err.message : 'Could not fetch new picks.');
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
                  AUDIO TASTE GRAPH
                </span>
              </div>
              <div className="font-tech text-[10px] text-[#665B4F] mt-1 whitespace-nowrap truncate">
                {stats.finished} FINISHED · {stats.unread} UNREAD · {influences.length} SIGNALS
              </div>
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden sm:flex items-center gap-1 bg-[#EDE6D8] p-1 rounded-xl border border-[#D8CEBE]">
            {(
              [
                ['deck', 'Listening Deck', Radio],
                ['graph', 'Taste Graph', Network],
                ['library', 'Library & Reviews', Library],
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
              <Plus className="w-3.5 h-3.5" /> Add Influence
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
            onUpdateBookStatus={updateBookStatus}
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
            onUpdateBookStatus={updateBookStatus}
            onOpenReviewModal={(book) => setReviewingBook(book)}
            onOpenAddBook={() => setShowAddBook(true)}
          />
        )}
      </main>

      {/* Mobile Bottom PWA Navigation Bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FBF8F1]/95 backdrop-blur border-t border-[#D8CEBE] px-2 py-2 flex items-center justify-around">
        {(
          [
            ['deck', 'Deck', Radio],
            ['graph', 'Graph', Network],
            ['library', 'Library', Library],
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
          onSave={(bookId, rating, review, markFinished) => {
            if (markFinished) {
              updateBookStatus(bookId, 'finished', { userRating: rating, userReview: review });
            } else {
              updateBookReview(bookId, rating, review);
            }
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={updateSettings}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          onResetToSeed={resetToSeed}
          onImportChatWithAI={handleImportChatWithAI}
          onCloudPush={handleCloudPush}
          onCloudPull={handleCloudPull}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
