import { useEffect, useMemo, useRef, useState } from 'react';
import { Radio, Network, Library, Settings, Plus, HelpCircle, Cloud, Inbox } from 'lucide-react';
import { useTasteStore } from './store/useTasteStore';
import { rankRecommendations } from './engine/tasteEngine';
import { ListeningDeck } from './components/ListeningDeck';
import { TasteGraphView } from './components/TasteGraphView';
import { LibraryView } from './components/LibraryView';
import { OnboardingGuide } from './components/OnboardingGuide';
import { AuthView } from './components/AuthView';
import { NewUserSetup } from './components/NewUserSetup';
import {
  AddBookModal,
  AddInfluenceModal,
  ReviewModal,
  SettingsModal,
} from './components/Modals';
import {
  RecsInboxModal,
  SharedLinkModal,
  ShareRecModal,
  type FriendRec,
} from './components/RecsModals';
import {
  discoverNewRecommendations,
  generateBookSummaries,
  generateStarterProfile,
  generateTasteMirror,
  importFromChatText,
} from './services/geminiService';
import { fetchBookMedia } from './services/mediaService';
import { stopAudioPreview } from './components/AudioPreviewButton';
import { parseLibbyExport } from './utils/libbyCsv';
import { friendlyErrorMessage } from './utils/friendlyErrors';
import type { AuthUser, BookItem, BookStatus, MediaType, ReadingFormat } from './types';

type ActiveTab = 'deck' | 'graph' | 'library';
const ONBOARDED_KEY = 'foliofreq_onboarded_v1';

export default function App() {
  const {
    books,
    influences,
    customTraits,
    tasteMirror,
    settings,
    hasExistingLocalLibrary,
    updateSettings,
    updateBookStatus,
    updateBookReview,
    updateBooksBatch,
    setTasteMirror,
    addBooks,
    addInfluence,
    updateInfluenceWeight,
    removeInfluence,
    replaceAllState,
    exportBackup,
    importBackup,
    resetToSeed,
  } = useTasteStore();

  // Auth & Profile lifecycle
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('deck');
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showAddInfluence, setShowAddInfluence] = useState(false);
  const [showAddBook, setShowAddBook] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRecsInbox, setShowRecsInbox] = useState(false);
  const [reviewingBook, setReviewingBook] = useState<BookItem | null>(null);
  const [sharingBook, setSharingBook] = useState<BookItem | null>(null);

  // Friend recommendations state (Level 1 share links + Level 2 in-app inbox)
  const [receivedRecs, setReceivedRecs] = useState<FriendRec[]>([]);
  const [sentRecs, setSentRecs] = useState<FriendRec[]>([]);
  const [recentFriendEmails, setRecentFriendEmails] = useState<string[]>([]);
  const [incomingSharedRec, setIncomingSharedRec] = useState<FriendRec | null>(null);

  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isFillingSummaries, setIsFillingSummaries] = useState(false);
  const [isGeneratingMirror, setIsGeneratingMirror] = useState(false);
  const [mirrorError, setMirrorError] = useState<string | null>(null);
  const [summaryStatus, setSummaryStatus] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const mediaRequestedIds = useRef<Set<string>>(new Set());

  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const skipNextAutoPush = useRef(true);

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

  const pushStateToCloud = async (overridePayload?: {
    books: BookItem[];
    influences: typeof influences;
    customTraits: Record<string, string>;
    tasteMirror?: typeof tasteMirror;
    settings: typeof settings;
  }) => {
    setSyncState('syncing');
    const bodyData = overridePayload ?? {
      books,
      influences,
      customTraits,
      tasteMirror,
      settings: { ...settings, geminiApiKey: '' },
    };
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...bodyData,
        settings: { ...bodyData.settings, geminiApiKey: '' },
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

  const loadUserCloudProfile = async (): Promise<boolean> => {
    setSyncState('syncing');
    try {
      const res = await fetch('/api/state', { method: 'GET' });
      const data = await res.json();
      if (!res.ok) {
        setSyncState('error');
        return false;
      }
      if (!data.found || !data.payload) {
        setSyncState('idle');
        return false;
      }
      skipNextAutoPush.current = true;
      replaceAllState(data.payload);
      setSyncState('synced');
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
      return true;
    } catch {
      setSyncState('idle');
      return false;
    }
  };

  // Check ?rec=xxxxxxxx share link on launch (works even before signing in!)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('rec')?.trim();
    if (!shareId) return;
    fetch(`/api/recs?shareId=${encodeURIComponent(shareId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rec) setIncomingSharedRec(data.rec as FriendRec);
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const refreshFriendRecs = async () => {
    try {
      const res = await fetch('/api/recs', { method: 'GET' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.received)) setReceivedRecs(data.received);
      if (Array.isArray(data.sent)) setSentRecs(data.sent);
      if (Array.isArray(data.recentEmails)) setRecentFriendEmails(data.recentEmails);
    } catch {
      // ignore offline
    }
  };

  // Load friend inbox whenever signed in
  useEffect(() => {
    if (!user) {
      setReceivedRecs([]);
      setSentRecs([]);
      return;
    }
    refreshFriendRecs();
  }, [user]);

  const clearShareUrlParam = () => {
    setIncomingSharedRec(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('rec')) {
      url.searchParams.delete('rec');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  const addRecBookToShelf = (rec: FriendRec) => {
    const b = rec.book;
    const noteLine = rec.note ? `Recommended by ${rec.senderName}: “${rec.note}”` : `Recommended by ${rec.senderName}.`;
    const newItem: BookItem = {
      id: `bk-friend-${Date.now()}`,
      title: b.title,
      author: b.author || 'Unknown Author',
      narrator: b.narrator,
      duration: b.duration,
      pageCount: b.pageCount,
      format: b.format || (settings.readingFormat === 'books' ? 'kindle' : 'audiobook'),
      shelf: 'leisure',
      status: 'queued',
      seriesPosition: b.seriesPosition || 'Standalone',
      gear: b.gear || 'high-velocity',
      smallCast: b.smallCast,
      exploreIndex: typeof b.exploreIndex === 'number' ? b.exploreIndex : 25,
      traits: Array.isArray(b.traits) ? b.traits : [],
      pitch: b.pitch ? `${b.pitch} (${noteLine})` : noteLine,
      influenceLinks: [],
      source: 'manual',
      addedAt: new Date().toISOString().slice(0, 10),
    };
    addBooks([newItem]);
    showToast(`Saved “${b.title}” from ${rec.senderName} to your books!`);
  };

  const handleAcceptRec = async (rec: FriendRec) => {
    addRecBookToShelf(rec);
    setReceivedRecs((prev) =>
      prev.map((r) => (r.id === rec.id ? { ...r, status: 'accepted' } : r))
    );
    await fetch('/api/recs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rec.id, status: 'accepted' }),
    }).catch(() => {});
  };

  const handleDismissRec = async (rec: FriendRec) => {
    setReceivedRecs((prev) =>
      prev.map((r) => (r.id === rec.id ? { ...r, status: 'dismissed' } : r))
    );
    await fetch('/api/recs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: rec.id, status: 'dismissed' }),
    }).catch(() => {});
  };

  // Check session on launch
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth', { method: 'GET' });
        if (!res.ok) {
          if (active) setAuthLoading(false);
          return;
        }
        const data = (await res.json()) as { user?: AuthUser | null };
        if (active && data?.user) {
          setUser(data.user);
          const hasCloudProfile = await loadUserCloudProfile();
          if (active) {
            setNeedsProfileSetup(!hasCloudProfile);
          }
        }
      } catch {
        // offline or local dev without /api/auth
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-push (debounced 1.2s) whenever library/influences/settings change while signed in & set up
  useEffect(() => {
    if (!user || needsProfileSetup) return;
    if (skipNextAutoPush.current) {
      skipNextAutoPush.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      pushStateToCloud().catch(() => {
        setSyncState('error');
      });
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books, influences, customTraits, tasteMirror, settings, user, needsProfileSetup]);

  const handleAuthenticated = async (authedUser: AuthUser, isNewSignup: boolean) => {
    setUser(authedUser);
    if (isNewSignup) {
      setNeedsProfileSetup(true);
      return;
    }
    const found = await loadUserCloudProfile();
    setNeedsProfileSetup(!found);
  };

  const handleSignOut = async () => {
    stopAudioPreview();
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {
      // ignore
    }
    mediaRequestedIds.current.clear();
    try {
      localStorage.removeItem('foliofreq_state_v2');
      localStorage.removeItem('foliofreq_state_v1');
    } catch {
      // ignore
    }
    replaceAllState({ books: [], influences: [], customTraits: {}, tasteMirror: null });
    setUser(null);
    setNeedsProfileSetup(false);
    setShowSettings(false);
    setSyncState('idle');
    setLastSyncedAt(null);
  };

  const handleKeepLocalLibrary = async (format: ReadingFormat) => {
    const updatedSettings = { ...settings, readingFormat: format };
    updateSettings({ readingFormat: format });
    await pushStateToCloud({
      books,
      influences,
      customTraits,
      settings: updatedSettings,
    });
    setNeedsProfileSetup(false);
    showToast('Your library is now synced to your account!');
  };

  const handleMigrateFromLegacyPhrase = async (phrase: string): Promise<boolean> => {
    const res = await fetch(
      `/api/state?migrateKey=${encodeURIComponent(phrase)}`,
      { method: 'GET' }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not import that sync phrase.');
    if (!data.found || !data.payload) return false;
    skipNextAutoPush.current = true;
    replaceAllState(data.payload);
    await pushStateToCloud(data.payload);
    setNeedsProfileSetup(false);
    showToast('Imported your synced library into your account!');
    return true;
  };

  const handleBuildProfileWithAI = async (
    format: ReadingFormat,
    favorites: Array<{ title: string; type: MediaType; note?: string }>,
    dislikes: string[]
  ) => {
    const starter = await generateStarterProfile(settings.geminiApiKey, format, favorites, dislikes);
    const nextSettings = {
      ...settings,
      readingFormat: format,
      exploreLevel: 22,
      gearFilter: 'all' as const,
      standaloneOrBook1Only: true,
    };
    skipNextAutoPush.current = true;
    replaceAllState({
      books: starter.books,
      influences: starter.influences,
      customTraits: starter.customTraits,
      settings: nextSettings,
    });
    await pushStateToCloud({
      books: starter.books,
      influences: starter.influences,
      customTraits: starter.customTraits,
      settings: nextSettings,
    });
    setNeedsProfileSetup(false);
    if (localStorage.getItem(ONBOARDED_KEY) !== '1') {
      setShowOnboarding(true);
    }
    showToast(`Built your Taste Profile with ${starter.books.length} tailored starter books!`);
  };

  const closeOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleEnsureMedia = (targetBooks: BookItem[]) => {
    const toFetch = targetBooks
      .filter((b) => !b.mediaChecked && !mediaRequestedIds.current.has(b.id))
      .slice(0, 6);
    if (toFetch.length === 0) return;

    toFetch.forEach((b) => mediaRequestedIds.current.add(b.id));

    Promise.all(
      toFetch.map(async (b) => {
        const media = await fetchBookMedia(b.title, b.author);
        return {
          id: b.id,
          patch: {
            mediaChecked: true,
            ...(media.coverUrl ? { coverUrl: media.coverUrl } : {}),
            ...(media.previewUrl ? { previewUrl: media.previewUrl } : {}),
          },
        };
      })
    )
      .then((patches) => {
        updateBooksBatch(patches);
      })
      .catch(() => {
        // ignore silent background enrichment failures
      });
  };

  const handleGenerateMirror = async () => {
    setIsGeneratingMirror(true);
    setMirrorError(null);
    try {
      const res = await generateTasteMirror(
        settings.geminiApiKey,
        books,
        influences,
        customTraits
      );
      const finishedCount = books.filter(
        (b) => b.shelf === 'leisure' && b.status === 'finished'
      ).length;
      setTasteMirror({
        summary: res.summary,
        updatedAt: new Date().toISOString().slice(0, 10),
        finishedCount,
      });
    } catch (err) {
      setMirrorError(friendlyErrorMessage(err));
    } finally {
      setIsGeneratingMirror(false);
    }
  };

  const handleStatusChangeWithToast = (
    id: string,
    nextStatus: BookStatus,
    extra?: { userRating?: number; userReview?: string; reactionTags?: string[] }
  ) => {
    const existing = books.find((b) => b.id === id);
    const prevStatus = existing?.status;
    updateBookStatus(id, nextStatus, extra);
    if (!existing) return;

    if (nextStatus === 'finished' && extra?.userRating) {
      // Compute the live Taste Shift for a rewarding confirmation message
      const updatedBooks = books.map((b) =>
        b.id === id
          ? {
              ...b,
              status: 'finished' as const,
              userRating: extra.userRating,
              userReview: extra.userReview,
              reactionTags: extra.reactionTags,
            }
          : b
      );
      const nextRanked = rankRecommendations(updatedBooks, influences, settings, customTraits);
      const topPick = nextRanked[0];
      const shiftHint = topPick
        ? ` — “${topPick.book.title}” is now your #1 pick (${topPick.matchScore}% match)!`
        : '';
      showToast(
        `Saved ${extra.userRating}★ for “${existing.title}”${shiftHint}`,
        prevStatus && prevStatus !== nextStatus ? () => updateBookStatus(id, prevStatus) : undefined
      );
      return;
    }

    const activeLabel =
      settings.readingFormat === 'books' ? 'Currently Reading' : 'Currently Listening';
    const statusLabel: Record<BookStatus, string> = {
      listening: `Moved “${existing.title}” to ${activeLabel} at the top.`,
      queued: `Saved “${existing.title}” to Listening & Saved.`,
      recommended: `Moved “${existing.title}” back to your recommendations.`,
      finished: `Marked “${existing.title}” as Finished.`,
      skipped: `Passed on “${existing.title}” (moved to My Books → Passed).`,
    };
    showToast(
      statusLabel[nextStatus],
      prevStatus && prevStatus !== nextStatus ? () => updateBookStatus(id, prevStatus) : undefined
    );
  };

  const rankedBooks = useMemo(
    () => rankRecommendations(books, influences, settings, customTraits),
    [books, influences, settings, customTraits]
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
      const res = await discoverNewRecommendations(
        settings.geminiApiKey,
        books,
        influences,
        settings,
        customTraits
      );
      addBooks(res.books);
      showToast(
        `Added ${res.books.length} new tailored book picks!${
          typeof res.remainingToday === 'number' ? ` (${res.remainingToday} AI actions left today)` : ''
        }`
      );
    } catch (err) {
      setAiError(friendlyErrorMessage(err));
    } finally {
      setIsDiscovering(false);
    }
  };

  const handleImportChatWithAI = async (rawText: string) => {
    const res = await importFromChatText(settings.geminiApiKey, rawText, customTraits);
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
      const res = await generateBookSummaries(settings.geminiApiKey, targetBooks, customTraits);
      updateBooksBatch(res.patches);
      if (reviewingBook) {
        const match = res.patches.find((p) => p.id === reviewingBook.id);
        if (match) {
          setReviewingBook((prev) => (prev ? { ...prev, ...match.patch } : null));
        }
      }
      setSummaryStatus(
        res.patches.length > 0
          ? `Added plot summaries for ${res.patches.length} book${res.patches.length === 1 ? '' : 's'}!`
          : 'No summaries were returned—give it another try in a moment.'
      );
      return res.patches.length;
    } catch (err) {
      setSummaryStatus(friendlyErrorMessage(err, 'Could not fetch book summaries right now.'));
      return 0;
    } finally {
      setIsFillingSummaries(false);
    }
  };

  const handleImportLibbyFile = (rawText: string, fileName: string) => {
    const res = parseLibbyExport(rawText, fileName, books);
    if (res.newBooks.length > 0) {
      addBooks(res.newBooks);
      handleFillSummaries(res.newBooks).catch(() => {
        // user can click "Fill Missing Summaries" later
      });
    }
    for (const upd of res.statusUpdates) {
      updateBookStatus(upd.id, upd.status);
    }
    return { newCount: res.newBooks.length, updatedCount: res.statusUpdates.length };
  };

  // Loading session check
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-[#1C1814] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-xl bg-[#1C1814] text-[#F5F0E6] flex items-center justify-center font-editorial font-bold text-xl shadow-[3px_3px_0_#C2410C] animate-pulse">
            T
          </div>
          <div className="font-tech text-xs text-[#665B4F]">Loading your library…</div>
        </div>
      </div>
    );
  }

  // Not signed in -> Auth Screen (shows shared book preview card if opened from ?rec= link)
  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} sharedRec={incomingSharedRec} />;
  }

  // Signed in but brand-new empty cloud profile -> 30-second Taste Setup
  if (needsProfileSetup) {
    return (
      <NewUserSetup
        userName={user.name}
        hasLocalLibrary={hasExistingLocalLibrary && books.length > 0}
        localBookCount={books.length}
        localInfluenceCount={influences.length}
        onKeepLocalLibrary={handleKeepLocalLibrary}
        onMigrateFromLegacyPhrase={handleMigrateFromLegacyPhrase}
        onBuildProfileWithAI={handleBuildProfileWithAI}
        onSignOut={handleSignOut}
      />
    );
  }

  const pendingRecsCount = receivedRecs.filter((r) => r.status === 'pending').length;

  const formatBadge =
    settings.readingFormat === 'audiobooks'
      ? 'AUDIOBOOK PICKS'
      : settings.readingFormat === 'books'
        ? 'BOOK PICKS'
        : 'BOOKS & AUDIO';

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1C1814] pb-24 sm:pb-12">
      {/* Top Editorial + Hardware Masthead */}
      <header className="sticky top-0 z-30 bg-[#F5F0E6]/95 backdrop-blur border-b border-[#D8CEBE]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1C1814] text-[#F5F0E6] flex items-center justify-center font-editorial font-bold text-lg shadow-[2px_2px_0_#C2410C] shrink-0">
              T
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl font-bold tracking-tight leading-none whitespace-nowrap">
                  TasteShelf
                </h1>
                <span className="hidden lg:inline-block whitespace-nowrap font-tech text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#EDE6D8] border border-[#D8CEBE] text-[#665B4F]">
                  {formatBadge}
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
              onClick={() => {
                setShowRecsInbox(true);
                refreshFriendRecs();
              }}
              aria-label="Recommendations from friends"
              title="From Friends"
              className="px-2.5 py-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D8CEBE] text-[#1C1814] transition cursor-pointer relative flex items-center gap-1.5"
            >
              <Inbox className="w-4 h-4" />
              {pendingRecsCount > 0 && (
                <span className="font-tech text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#C2410C] text-white leading-tight">
                  {pendingRecsCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              title={syncState === 'synced' ? 'Auto-synced to your account' : 'Account & Sync'}
              className="hidden sm:flex px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer items-center gap-1.5 bg-[#2F5D50]/10 border-[#2F5D50]/40 text-[#2F5D50]"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {syncState === 'syncing' ? 'Syncing…' : 'Synced'}
              </span>
            </button>
            <button
              onClick={() => setShowOnboarding(true)}
              aria-label="How TasteShelf works"
              title="How it works"
              className="p-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D8CEBE] text-[#1C1814] transition cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Open Account & Settings"
              className="p-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D8CEBE] text-[#1C1814] transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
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
            onOpenShareModal={(book) => setSharingBook(book)}
            onOpenAddInfluence={() => setShowAddInfluence(true)}
            onEnsureMedia={handleEnsureMedia}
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
            customTraits={customTraits}
            tasteMirror={tasteMirror}
            isGeneratingMirror={isGeneratingMirror}
            mirrorError={mirrorError}
            onGenerateMirror={handleGenerateMirror}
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
            onOpenShareModal={(book) => setSharingBook(book)}
            onOpenAddBook={() => setShowAddBook(true)}
            onEnsureMedia={handleEnsureMedia}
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
        <OnboardingGuide onClose={closeOnboarding} onJumpToTab={(tab) => setActiveTab(tab)} />
      )}

      {showAddInfluence && (
        <AddInfluenceModal
          customTraits={customTraits}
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
          onSave={(bookId, rating, review, markFinished, reactionTags) => {
            if (markFinished) {
              handleStatusChangeWithToast(bookId, 'finished', {
                userRating: rating,
                userReview: review,
                reactionTags,
              });
            } else {
              updateBookReview(bookId, rating, review, reactionTags);
            }
          }}
        />
      )}

      {sharingBook && (
        <ShareRecModal
          book={sharingBook}
          recentEmails={recentFriendEmails}
          onSentDirect={(email) => {
            setRecentFriendEmails((prev) => [email, ...prev.filter((e) => e !== email)].slice(0, 6));
            refreshFriendRecs();
          }}
          onClose={() => setSharingBook(null)}
        />
      )}

      {showRecsInbox && (
        <RecsInboxModal
          received={receivedRecs}
          sent={sentRecs}
          onAcceptRec={handleAcceptRec}
          onDismissRec={handleDismissRec}
          onClose={() => setShowRecsInbox(false)}
        />
      )}

      {incomingSharedRec && (
        <SharedLinkModal
          rec={incomingSharedRec}
          onSaveToShelf={() => {
            addRecBookToShelf(incomingSharedRec);
            clearShareUrlParam();
          }}
          onClose={clearShareUrlParam}
        />
      )}

      {showSettings && (
        <SettingsModal
          user={user}
          settings={settings}
          syncState={syncState}
          lastSyncedAt={lastSyncedAt}
          onUpdateSettings={updateSettings}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          onResetToSeed={resetToSeed}
          onImportChatWithAI={handleImportChatWithAI}
          onImportLibbyFile={handleImportLibbyFile}
          onManualSyncNow={() => pushStateToCloud()}
          onSignOut={handleSignOut}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
