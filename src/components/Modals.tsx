import React, { useEffect, useState } from 'react';
import { X, Star, Sparkles, Download, Upload, RotateCcw, KeyRound, Smartphone, Cloud, CheckCircle2, BookMarked, LogOut, User, AlertCircle } from 'lucide-react';
import { getAiQuota, type AiQuotaInfo } from '../services/geminiService';
import { friendlyErrorMessage } from '../utils/friendlyErrors';
import {
  getTraitLabel,
  type AppSettings,
  type AuthUser,
  type BookGear,
  type BookItem,
  type BookStatus,
  type InfluenceItem,
  type MediaType,
  type ReadingFormat,
  type SeriesPosition,
  type TasteTrait,
} from '../types';

/* ============================================================================
   1. ADD INFLUENCE MODAL (Movie, TV, Anime, Book)
   ============================================================================ */
export const AddInfluenceModal: React.FC<{
  customTraits: Record<string, string>;
  onClose: () => void;
  onSave: (inf: InfluenceItem) => void;
}> = ({ customTraits, onClose, onSave }) => {
  const traitKeys = Object.keys(customTraits);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<MediaType>('tv');
  const [sentiment, setSentiment] = useState<'loved' | 'liked' | 'disliked'>('loved');
  const [weight, setWeight] = useState(90);
  const [traits, setTraits] = useState<TasteTrait[]>(traitKeys.slice(0, 2));
  const [note, setNote] = useState('');

  const toggleTrait = (t: TasteTrait) => {
    setTraits((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: `inf-${Date.now()}`,
      title: title.trim(),
      type,
      sentiment,
      weight,
      traits: sentiment === 'disliked' ? [] : traits,
      note: note.trim() || 'Added to taste graph.',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-[6px_6px_0_#1C1814]"
      >
        <div className="flex items-center justify-between border-b border-[#D8CEBE] pb-3">
          <h3 className="font-editorial text-xl font-bold">Add a Movie, Show, or Book</h3>
          <button type="button" onClick={onClose} className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
              Title (Movie, Show, Anime, or Book)
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Severance, Dune, Mindhunter..."
              className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
                Medium
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as MediaType)}
                className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
              >
                <option value="tv">TV Show</option>
                <option value="movie">Movie</option>
                <option value="anime">Anime</option>
                <option value="audiobook">Audiobook</option>
                <option value="book">Book</option>
              </select>
            </div>
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
                Signal
              </label>
              <select
                value={sentiment}
                onChange={(e) => setSentiment(e.target.value as 'loved' | 'liked' | 'disliked')}
                className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
              >
                <option value="loved">Loved (Strong Pull)</option>
                <option value="liked">Liked (Moderate)</option>
                <option value="disliked">Disliked (Guardrail)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between font-tech text-[11px] uppercase text-[#665B4F] mb-1">
              <span>Signal Weight</span>
              <span className="text-[#C2410C] font-bold">{weight}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              value={weight}
              onChange={(e) => setWeight(Number(e.target.value))}
              className="w-full accent-[#C2410C]"
            />
          </div>

          {sentiment !== 'disliked' && (
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1.5">
                What Hooked You? (Select traits)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {traitKeys.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTrait(t)}
                    className={`px-2 py-1 rounded-md text-xs border transition cursor-pointer ${
                      traits.includes(t)
                        ? 'bg-[#1C1814] text-[#F5F0E6] border-[#1C1814]'
                        : 'bg-[#F5F0E6] text-[#4E453C] border-[#D4C9B8]'
                    }`}
                  >
                    {getTraitLabel(t, customTraits)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
              Why It Matters to Your Taste
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Loved the ruthless chess match and zero filler..."
              className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#D8CEBE]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-[#665B4F] hover:bg-[#EDE6D8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#C2410C] hover:bg-[#9A3412] text-white cursor-pointer"
          >
            Add to Taste Graph
          </button>
        </div>
      </form>
    </div>
  );
};

/* ============================================================================
   2. ADD BOOK MODAL
   ============================================================================ */
export const AddBookModal: React.FC<{
  onClose: () => void;
  onSave: (book: BookItem) => void;
}> = ({ onClose, onSave }) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [narrator, setNarrator] = useState('');
  const [duration, setDuration] = useState('');
  const [format, setFormat] = useState<'audiobook' | 'kindle' | 'print'>('audiobook');
  const [shelf, setShelf] = useState<'leisure' | 'work'>('leisure');
  const [status, setStatus] = useState<BookStatus>('recommended');
  const [seriesPosition, setSeriesPosition] = useState<SeriesPosition>('Standalone');
  const [gear, setGear] = useState<BookGear>('high-velocity');
  const [pitch, setPitch] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: `bk-man-${Date.now()}`,
      title: title.trim(),
      author: author.trim() || 'Unknown Author',
      narrator: narrator.trim() || undefined,
      duration: duration.trim() || undefined,
      format,
      shelf,
      status,
      seriesPosition,
      gear,
      exploreIndex: 30,
      traits: gear === 'psychological' ? ['unreliable-reality', 'small-cast'] : ['relentless-pace', 'strategic-chess'],
      pitch: pitch.trim() || 'Added manually to library.',
      influenceLinks: [],
      source: 'manual',
      addedAt: new Date().toISOString().slice(0, 10),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-[6px_6px_0_#1C1814]"
      >
        <div className="flex items-center justify-between border-b border-[#D8CEBE] pb-3">
          <h3 className="font-editorial text-xl font-bold">Add Book / Audiobook</h3>
          <button type="button" onClick={onClose} className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Book title"
                className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
              />
            </div>
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Author</label>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name"
                className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Narrator (Audio)</label>
              <input
                value={narrator}
                onChange={(e) => setNarrator(e.target.value)}
                placeholder="e.g. Adam Lazarre-White"
                className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
              />
            </div>
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Duration</label>
              <input
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 11h 15m"
                className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'audiobook' | 'kindle' | 'print')}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
              >
                <option value="audiobook">Audiobook</option>
                <option value="kindle">Kindle</option>
                <option value="print">Print</option>
              </select>
            </div>
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Shelf</label>
              <select
                value={shelf}
                onChange={(e) => setShelf(e.target.value as 'leisure' | 'work')}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
              >
                <option value="leisure">Leisure</option>
                <option value="work">Work / Practical</option>
              </select>
            </div>
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BookStatus)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
              >
                <option value="recommended">Unread Rec</option>
                <option value="queued">Queued</option>
                <option value="listening">Listening</option>
                <option value="finished">Finished</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Series Position</label>
              <select
                value={seriesPosition}
                onChange={(e) => setSeriesPosition(e.target.value as SeriesPosition)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
              >
                <option value="Standalone">Standalone</option>
                <option value="Book 1">Book 1</option>
                <option value="Book 1 (Works Standalone)">Book 1 (Works Standalone)</option>
                <option value="Sequel">Sequel</option>
              </select>
            </div>
            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Listening Gear</label>
              <select
                value={gear}
                onChange={(e) => setGear(e.target.value as BookGear)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
              >
                <option value="high-velocity">Relentless Pace</option>
                <option value="psychological">Psychological / Social</option>
                <option value="epic-strategy">Epic Strategy</option>
                <option value="practical">Practical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">Notes / Why It’s On Your Radar</label>
            <textarea
              rows={2}
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              placeholder="Quick note on premise, pacing, or narrator..."
              className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#D8CEBE]">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-semibold text-[#665B4F] cursor-pointer">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#C2410C] text-white cursor-pointer">
            Save Book
          </button>
        </div>
      </form>
    </div>
  );
};

/* ============================================================================
   3. FINISH & REVIEW MODAL
   ============================================================================ */
const REACTION_CHIPS = [
  'Couldn’t stop',
  'Incredible narrator',
  'Smart twists',
  'Great pacing',
  'Stuck with me',
  'Slow start',
  'Too many characters',
  'Predictable',
  'Not my narrator',
];

export const ReviewModal: React.FC<{
  book: BookItem;
  onClose: () => void;
  onSave: (
    bookId: string,
    rating: number,
    review: string,
    markFinished: boolean,
    reactionTags: string[]
  ) => void;
  onGetSummary?: (book: BookItem) => Promise<void>;
}> = ({ book, onClose, onSave, onGetSummary }) => {
  const [rating, setRating] = useState<number>(book.userRating ?? 4.5);
  const [review, setReview] = useState<string>(book.userReview ?? '');
  const [reactionTags, setReactionTags] = useState<string[]>(book.reactionTags ?? []);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const toggleChip = (chip: string) => {
    setReactionTags((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  const isPlaceholder =
    !book.pitch ||
    book.pitch.toLowerCase().startsWith('imported from') ||
    book.pitch.toLowerCase().startsWith('added manually') ||
    book.pitch.length < 35;

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-[6px_6px_0_#1C1814]">
        <div className="flex items-start justify-between border-b border-[#D8CEBE] pb-3">
          <div>
            <div className="font-tech text-[10px] uppercase tracking-wider text-[#C2410C] font-bold">
              Rate &amp; Review
            </div>
            <h3 className="font-editorial text-xl font-bold mt-0.5">{book.title}</h3>
            <div className="text-xs text-[#665B4F]">
              {book.author}
              {book.narrator ? ` · 🎧 ${book.narrator}` : ''}
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Memory-jogger plot summary right inside Rate & Review */}
        <div className="bg-[#F5F0E6] border border-[#D8CEBE] rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-tech text-[10px] uppercase tracking-wider font-bold text-[#665B4F]">
              Quick Refresher
            </span>
            {onGetSummary && (
              <button
                type="button"
                disabled={loadingSummary}
                onClick={async () => {
                  setLoadingSummary(true);
                  try {
                    await onGetSummary(book);
                  } finally {
                    setLoadingSummary(false);
                  }
                }}
                className="text-[11px] font-semibold text-[#C2410C] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                {loadingSummary ? 'Loading…' : isPlaceholder ? 'Generate Summary' : 'Refresh'}
              </button>
            )}
          </div>
          <p className="text-xs text-[#3A3128] leading-relaxed">
            {isPlaceholder
              ? 'Tap “Generate Summary” for a quick 2-sentence reminder of what this book was about.'
              : book.pitch}
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex justify-between font-tech text-[11px] uppercase text-[#665B4F] mb-1.5">
              <span>Rating (4–5★ boosts similar recs)</span>
              <span className="font-bold text-[#C2410C]">{rating} / 5</span>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 3.5, 4, 4.5, 5].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRating(val)}
                  className={`flex-1 py-1.5 rounded-lg font-tech text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-0.5 ${
                    rating === val
                      ? 'bg-[#C2410C] text-white border-[#C2410C]'
                      : 'bg-[#F5F0E6] text-[#1C1814] border-[#D4C9B8]'
                  }`}
                >
                  <Star className="w-3 h-3 fill-current" />
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1.5">
              Quick Reactions (1-Tap · Shapes Your Picks)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REACTION_CHIPS.map((chip) => {
                const active = reactionTags.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleChip(chip)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-[#1C1814] text-[#F5F0E6] border-[#1C1814]'
                        : 'bg-[#F5F0E6] text-[#4E453C] border-[#D4C9B8] hover:border-[#1C1814]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
              Your Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder="Anything you want to remember about this book..."
              className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#D8CEBE]">
          <button onClick={onClose} className="px-3.5 py-2 rounded-lg text-xs font-semibold text-[#665B4F] cursor-pointer">
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(book.id, rating, review, true, reactionTags);
              onClose();
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2F5D50] hover:bg-[#23473D] text-white cursor-pointer"
          >
            Save &amp; Mark Finished
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   4. SETTINGS, GEMINI AI KEY, CHAT IMPORT & BACKUP MODAL
   ============================================================================ */
export const SettingsModal: React.FC<{
  user: AuthUser | null;
  settings: AppSettings;
  syncState: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => { ok: boolean; error?: string };
  onResetToSeed: () => void;
  onImportChatWithAI: (rawText: string) => Promise<{ booksAdded: number; influencesAdded: number }>;
  onImportLibbyFile: (rawText: string, fileName: string) => { newCount: number; updatedCount: number };
  onManualSyncNow: () => Promise<void>;
  onSignOut: () => void;
  onClose: () => void;
}> = ({
  user,
  settings,
  syncState,
  lastSyncedAt,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetToSeed,
  onImportChatWithAI,
  onImportLibbyFile,
  onManualSyncNow,
  onSignOut,
  onClose,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState(settings.geminiApiKey);
  const [quota, setQuota] = useState<AiQuotaInfo>({
    serverKeyConfigured: true,
    dailyLimit: 10,
    usedToday: 0,
    remainingToday: 10,
  });
  const [syncing, setSyncing] = useState(false);
  const [chatPaste, setChatPaste] = useState('');
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    getAiQuota().then(setQuota);
  }, []);

  const handleSaveKey = () => {
    onUpdateSettings({ geminiApiKey: apiKeyInput.trim() });
    setStatusMsg({ text: 'Gemini API key saved locally in your browser.' });
  };

  const handleChatImport = async () => {
    if (!chatPaste.trim()) return;
    setImporting(true);
    setStatusMsg(null);
    try {
      const res = await onImportChatWithAI(chatPaste);
      setStatusMsg({
        text: `Imported ${res.booksAdded} new book(s) and ${res.influencesAdded} new favorite(s)!`,
      });
      setChatPaste('');
      getAiQuota().then(setQuota);
    } catch (err) {
      setStatusMsg({ text: friendlyErrorMessage(err), isError: true });
    } finally {
      setImporting(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportBackup(String(reader.result ?? ''));
      setStatusMsg(
        result.ok
          ? { text: 'Backup restored successfully!' }
          : { text: result.error ?? 'Could not read that backup file.', isError: true }
      );
    };
    reader.readAsText(file);
  };

  const handleLibbyFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = onImportLibbyFile(String(reader.result ?? ''), file.name);
        setStatusMsg({
          text: `Libby import complete: added ${res.newCount} new book(s) and updated ${res.updatedCount} existing book(s).`,
        });
      } catch (err) {
        setStatusMsg({ text: friendlyErrorMessage(err, 'Could not read that Libby file.'), isError: true });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-5 shadow-[6px_6px_0_#1C1814]">
        <div className="flex items-center justify-between border-b border-[#D8CEBE] pb-3">
          <h3 className="font-editorial text-xl font-bold">Account &amp; Settings</h3>
          <button onClick={onClose} className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMsg && (
          <div
            className={`text-xs px-3.5 py-2.5 rounded-xl flex items-start gap-2 border ${
              statusMsg.isError
                ? 'bg-[#FEF2F2] border-[#C2410C]/40 text-[#9A3412]'
                : 'bg-[#EDE6D8] border-[#2F5D50] text-[#1C1814]'
            }`}
          >
            {statusMsg.isError && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C2410C]" />}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Signed-in Account + Auto-Sync */}
        {user && (
          <section className="space-y-3 bg-[#F5F0E6] border border-[#D8CEBE] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#1C1814] text-[#F5F0E6] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#1C1814] truncate">{user.name}</div>
                  <div className="text-xs text-[#665B4F] truncate">{user.email}</div>
                </div>
              </div>
              <button
                onClick={onSignOut}
                className="px-3 py-1.5 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D4C9B8] text-xs font-semibold text-[#1C1814] cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DFD5C5] text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#2F5D50] font-semibold">
                <Cloud className="w-3.5 h-3.5" />
                {syncState === 'syncing'
                  ? 'Syncing across devices…'
                  : lastSyncedAt
                    ? `Auto-synced at ${lastSyncedAt}`
                    : 'Auto-sync active on phone & laptop'}
              </span>
              <button
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true);
                  try {
                    await onManualSyncNow();
                    setStatusMsg({ text: 'Synced with cloud just now.' });
                  } catch (e) {
                    setStatusMsg({ text: friendlyErrorMessage(e), isError: true });
                  } finally {
                    setSyncing(false);
                  }
                }}
                className="font-semibold text-[#2F5D50] hover:underline cursor-pointer disabled:opacity-50"
              >
                Sync Now
              </button>
            </div>

            {/* Daily AI Quota */}
            <div className="flex items-center justify-between text-[11px] text-[#665B4F] bg-[#FBF8F1] border border-[#E6DEC8] rounded-lg px-3 py-2">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#C2410C]" />
                Daily AI Actions (Discover, Summaries, Import)
              </span>
              <span className="font-tech font-bold text-[#1C1814]">
                {quota.remainingToday} / {quota.dailyLimit} left today
              </span>
            </div>
          </section>
        )}

        {/* Reading Preference: Audiobooks / Books / Both */}
        <section className="space-y-2">
          <div className="font-tech text-xs font-bold uppercase text-[#1C1814]">
            Reading Preference
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['audiobooks', 'Audiobooks'],
                ['books', 'Books'],
                ['both', 'Both'],
              ] as [ReadingFormat, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onUpdateSettings({ readingFormat: val })}
                className={`py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  settings.readingFormat === val
                    ? 'bg-[#1C1814] text-[#F5F0E6] border-[#1C1814]'
                    : 'bg-[#F5F0E6] text-[#3A3128] border-[#D4C9B8] hover:border-[#1C1814]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Import from Libby */}
        <section className="space-y-2.5 pt-3 border-t border-[#E6DEC8]">
          <div className="flex items-center gap-2 font-tech text-xs font-bold uppercase text-[#1C1814]">
            <BookMarked className="w-4 h-4 text-[#C2410C]" />
            Import from Libby (CSV or JSON)
          </div>
          <p className="text-xs text-[#665B4F] leading-relaxed">
            In Libby: export any <strong>Tag</strong> (e.g. <em>Borrowed</em> or <em>Books to read</em>) or your <strong>Timeline</strong> as <strong>JSON</strong> or <strong>Spreadsheet (CSV)</strong>, then upload it here—duplicates are skipped automatically.
          </p>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Choose Libby File (CSV / JSON)
            <input type="file" accept=".csv,.json,text/csv,application/json" onChange={handleLibbyFile} className="hidden" />
          </label>
        </section>

        {/* Paste Chat to Import */}
        <section className="space-y-2 pt-3 border-t border-[#E6DEC8]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-tech text-xs font-bold uppercase text-[#1C1814]">
              <Sparkles className="w-4 h-4 text-[#C2410C]" />
              Paste Chat or Book List to Import
            </div>
            {quota.serverKeyConfigured && (
              <span className="inline-flex items-center gap-1 font-tech text-[10px] px-2 py-0.5 rounded-full bg-[#2F5D50]/15 text-[#2F5D50] font-semibold">
                <CheckCircle2 className="w-3 h-3" /> AI READY
              </span>
            )}
          </div>
          <textarea
            rows={3}
            value={chatPaste}
            onChange={(e) => setChatPaste(e.target.value)}
            placeholder="Paste a Gemini/Claude conversation or list of movies & books you loved..."
            className="w-full px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
          />
          <button
            onClick={handleChatImport}
            disabled={importing || !chatPaste.trim()}
            className="px-3.5 py-2 rounded-lg bg-[#1C1814] hover:bg-[#322B24] disabled:opacity-50 text-[#F5F0E6] text-xs font-semibold cursor-pointer"
          >
            {importing ? 'Extracting Titles…' : 'Extract & Add to Library'}
          </button>
        </section>

        {!quota.serverKeyConfigured && (
          <section className="space-y-2 pt-3 border-t border-[#E6DEC8]">
            <div className="flex items-center gap-2 font-tech text-xs font-bold uppercase text-[#1C1814]">
              <KeyRound className="w-4 h-4 text-[#C2410C]" />
              Optional Gemini API Key (Local Fallback)
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="flex-1 px-3 py-2 rounded-lg bg-[#F5F0E6] border border-[#D4C9B8] font-tech text-xs"
              />
              <button
                onClick={handleSaveKey}
                className="px-3.5 py-2 rounded-lg bg-[#1C1814] text-[#F5F0E6] text-xs font-semibold cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </section>
        )}

        {/* Backup & Transfer */}
        <section className="space-y-2.5 pt-3 border-t border-[#E6DEC8]">
          <div className="font-tech text-xs font-bold uppercase text-[#1C1814]">
            Local Backup
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={onExportBackup}
              className="px-3 py-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D4C9B8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <label className="px-3 py-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] border border-[#D4C9B8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Import JSON
              <input type="file" accept="application/json" onChange={handleFileImport} className="hidden" />
            </label>
            <button
              onClick={() => {
                onResetToSeed();
                setStatusMsg({ text: 'Reset library.' });
              }}
              className="px-3 py-2 rounded-lg text-[#9A3412] hover:bg-[#EDE6D8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer ml-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </section>

        {/* PWA Phone Tip */}
        <section className="p-3 rounded-xl bg-[#EDE6D8] border border-[#D8CEBE] flex items-start gap-2.5 text-xs text-[#4E453C]">
          <Smartphone className="w-4 h-4 text-[#2F5D50] shrink-0 mt-0.5" />
          <div>
            <strong>Install on your phone:</strong> Open TasteShelf in Safari (iOS) → tap{' '}
            <em>Share → Add to Home Screen</em>, or in Chrome (Android) → <em>Install App</em>.
          </div>
        </section>
      </div>
    </div>
  );
};
