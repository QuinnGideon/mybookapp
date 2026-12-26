import React, { useState } from 'react';
import {
  Headphones,
  BookOpen,
  Layers,
  Plus,
  X,
  Sparkles,
  AlertCircle,
  ArrowRight,
  CloudDownload,
} from 'lucide-react';
import type { MediaType, ReadingFormat } from '../types';
import { friendlyErrorMessage } from '../utils/friendlyErrors';

interface NewUserSetupProps {
  userName: string;
  hasLocalLibrary: boolean;
  localBookCount: number;
  localInfluenceCount: number;
  onKeepLocalLibrary: (format: ReadingFormat) => Promise<void>;
  onMigrateFromLegacyPhrase: (phrase: string) => Promise<boolean>;
  onBuildProfileWithAI: (
    format: ReadingFormat,
    favorites: Array<{ title: string; type: MediaType; note?: string }>,
    dislikes: string[]
  ) => Promise<void>;
  onSignOut: () => void;
}

const INSPIRATION_CHIPS: Array<{ title: string; type: MediaType }> = [
  { title: 'Succession', type: 'tv' },
  { title: 'Severance', type: 'tv' },
  { title: 'The Bear', type: 'tv' },
  { title: 'Ted Lasso', type: 'tv' },
  { title: 'Parasite', type: 'movie' },
  { title: 'Arrival', type: 'movie' },
  { title: 'Knives Out', type: 'movie' },
  { title: 'Project Hail Mary', type: 'book' },
  { title: 'Atomic Habits', type: 'book' },
  { title: 'Gone Girl', type: 'book' },
];

export const NewUserSetup: React.FC<NewUserSetupProps> = ({
  userName,
  hasLocalLibrary,
  localBookCount,
  localInfluenceCount,
  onKeepLocalLibrary,
  onMigrateFromLegacyPhrase,
  onBuildProfileWithAI,
  onSignOut,
}) => {
  const [format, setFormat] = useState<ReadingFormat>('both');
  const [favorites, setFavorites] = useState<Array<{ title: string; type: MediaType }>>([]);
  const [favTitle, setFavTitle] = useState('');
  const [favType, setFavType] = useState<MediaType>('tv');
  const [dislikeInput, setDislikeInput] = useState('');
  const [legacyPhrase, setLegacyPhrase] = useState('');
  const [showPhraseBox, setShowPhraseBox] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFavorite = (title: string, type: MediaType) => {
    const clean = title.trim();
    if (!clean) return;
    if (favorites.some((f) => f.title.toLowerCase() === clean.toLowerCase())) return;
    setFavorites((prev) => [...prev, { title: clean, type }]);
    setFavTitle('');
    setError(null);
  };

  const handleBuild = async () => {
    // Auto-include any title still typed in the input box so users never get stuck forgetting "+ Add"
    const effectiveFavorites = [...favorites];
    const pendingTitle = favTitle.trim();
    if (
      pendingTitle &&
      !effectiveFavorites.some((f) => f.title.toLowerCase() === pendingTitle.toLowerCase())
    ) {
      effectiveFavorites.push({ title: pendingTitle, type: favType });
      setFavorites(effectiveFavorites);
      setFavTitle('');
    }

    if (effectiveFavorites.length < 2) {
      setError('Add at least 2 movies, shows, or books you enjoyed so we can tailor your picks.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const dislikes = dislikeInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onBuildProfileWithAI(format, effectiveFavorites, dislikes);
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = favTitle.trim() ? 1 : 0;
  const totalCount = favorites.length + pendingCount;

  const handleMigratePhrase = async () => {
    if (legacyPhrase.trim().length < 6) {
      setError('Enter your previous sync phrase (at least 6 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const found = await onMigrateFromLegacyPhrase(legacyPhrase.trim());
      if (!found) {
        setError('We didn’t find a saved library for that sync phrase. Double-check the spelling.');
      }
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1C1814] py-8 px-4 sm:px-6 subtle-dot-grid">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1C1814] text-[#F5F0E6] flex items-center justify-center font-editorial font-bold text-lg shadow-[2px_2px_0_#C2410C]">
              T
            </div>
            <div>
              <div className="font-tech text-[10px] uppercase tracking-widest text-[#C2410C] font-bold">
                Welcome, {userName || 'Reader'}
              </div>
              <h1 className="font-editorial text-2xl font-bold leading-tight">
                Let’s build your taste profile
              </h1>
            </div>
          </div>
          <button
            onClick={onSignOut}
            className="text-xs font-semibold text-[#665B4F] hover:text-[#1C1814] cursor-pointer"
          >
            Sign Out
          </button>
        </div>

        {/* One-tap migration banner if this device already has a library */}
        {hasLocalLibrary && (
          <div className="bg-[#1C1814] text-[#F5F0E6] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#1C1814]">
            <div className="space-y-1">
              <div className="font-tech text-[10px] uppercase tracking-widest text-[#FDE68A]">
                Existing Library Found on This Device
              </div>
              <p className="text-xs text-[#D8CEBE] leading-relaxed">
                Want to keep your <strong>{localBookCount} books</strong> and{' '}
                <strong>{localInfluenceCount} favorites</strong> and sync them to this account?
              </p>
            </div>
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onKeepLocalLibrary('audiobooks');
                } catch (err) {
                  setError(friendlyErrorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {busy ? 'Migrating…' : 'Keep My Library'}
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#C2410C]/40 text-xs text-[#9A3412] leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C2410C]" />
            <span>{error}</span>
          </div>
        )}

        {/* Main Setup Card */}
        <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl p-5 sm:p-6 shadow-[5px_5px_0_#1C1814] space-y-6">
          {/* Clear 3-step roadmap */}
          <div className="bg-[#EDE6D8] border border-[#D8CEBE] rounded-xl px-3.5 py-2.5 text-xs text-[#3A3128] leading-relaxed">
            <strong>How it works:</strong> Pick your format, drop in at least <strong>2 movies, shows, or books</strong> you loved, and we’ll instantly map your taste and pick <strong>8 starter books</strong>—from safe bets to wildcards.
          </div>

          {/* Step 1: Reading Format */}
          <section className="space-y-2.5">
            <div className="font-tech text-[11px] uppercase tracking-wider font-bold text-[#665B4F]">
              1 · How do you usually read?
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['audiobooks', 'Audiobooks', 'Narrators & listening length', Headphones],
                  ['books', 'Books', 'Print & Kindle page counts', BookOpen],
                  ['both', 'Both', 'Best of audio & print', Layers],
                ] as const
              ).map(([val, label, desc, Icon]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFormat(val)}
                  className={`p-3.5 rounded-xl border-2 text-left transition cursor-pointer space-y-1 ${
                    format === val
                      ? 'bg-[#1C1814] text-[#F5F0E6] border-[#1C1814]'
                      : 'bg-[#F5F0E6] text-[#1C1814] border-[#D8CEBE] hover:border-[#1C1814]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Icon className={`w-4 h-4 ${format === val ? 'text-[#F59E0B]' : 'text-[#C2410C]'}`} />
                    {label}
                  </div>
                  <div className={`text-[11px] ${format === val ? 'text-[#C9BEB0]' : 'text-[#665B4F]'}`}>
                    {desc}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Step 2: Seed Favorites */}
          <section className="space-y-3 pt-4 border-t border-[#E6DEC8]">
            <div>
              <div className="font-tech text-[11px] uppercase tracking-wider font-bold text-[#665B4F]">
                2 · Add 3–6 movies, shows, or books you loved
              </div>
              <p className="text-xs text-[#665B4F] mt-0.5">
                Any genre works—thrillers, rom-coms, nonfiction, fantasy, sci-fi, or biographies.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={favType}
                onChange={(e) => setFavType(e.target.value as MediaType)}
                className="px-3 py-2.5 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-xs font-medium"
              >
                <option value="tv">TV Show</option>
                <option value="movie">Movie</option>
                <option value="book">Book</option>
                <option value="audiobook">Audiobook</option>
                <option value="anime">Anime</option>
              </select>
              <input
                type="text"
                value={favTitle}
                onChange={(e) => setFavTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addFavorite(favTitle, favType);
                  }
                }}
                placeholder="Type a title (e.g. Severance, Knives Out, Atomic Habits)..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
              />
              <button
                type="button"
                onClick={() => addFavorite(favTitle, favType)}
                className="px-4 py-2.5 rounded-xl bg-[#1C1814] hover:bg-[#322B24] text-[#F5F0E6] text-xs font-semibold cursor-pointer flex items-center justify-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            <div className="text-[11px] text-[#665B4F]">
              Type a title and press <strong>Enter</strong> (or tap <strong>+ Add</strong>), or tap any idea below.
            </div>

            {/* Selected Favorites */}
            {favorites.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {favorites.map((f) => (
                  <span
                    key={f.title}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1C1814] text-[#F5F0E6] text-xs font-medium"
                  >
                    <span className="font-tech text-[9px] uppercase text-[#F59E0B]">{f.type}</span>
                    {f.title}
                    <button
                      type="button"
                      onClick={() =>
                        setFavorites((prev) => prev.filter((x) => x.title !== f.title))
                      }
                      className="text-[#C9BEB0] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Quick Tap Inspiration Chips */}
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] text-[#8C7B6B]">Quick-tap ideas:</div>
              <div className="flex flex-wrap gap-1.5">
                {INSPIRATION_CHIPS.filter(
                  (c) => !favorites.some((f) => f.title.toLowerCase() === c.title.toLowerCase())
                ).map((chip) => (
                  <button
                    key={chip.title}
                    type="button"
                    onClick={() => addFavorite(chip.title, chip.type)}
                    className="px-2.5 py-1 rounded-full bg-[#F5F0E6] hover:bg-[#EDE6D8] border border-[#D8CEBE] text-xs text-[#3A3128] cursor-pointer"
                  >
                    + {chip.title}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Step 3: Optional Dislikes */}
          <section className="space-y-2 pt-4 border-t border-[#E6DEC8]">
            <label className="block font-tech text-[11px] uppercase tracking-wider font-bold text-[#665B4F]">
              3 · Anything NOT for you? (Optional)
            </label>
            <input
              type="text"
              value={dislikeInput}
              onChange={(e) => setDislikeInput(e.target.value)}
              placeholder="e.g. Slow openings, horror, space opera (separate with commas)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
            />
          </section>

          {/* Submit */}
          <div className="pt-2 space-y-3">
            <button
              type="button"
              disabled={busy || totalCount < 2}
              onClick={handleBuild}
              className="w-full py-3.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {busy
                ? 'Mapping Your Taste & Picking 8 Starter Books…'
                : totalCount === 0
                  ? 'Add at least 2 favorites above to continue'
                  : totalCount === 1
                    ? 'Add 1 more favorite to continue'
                    : `Build My Book List (${totalCount} favorites)`}
              {!busy && totalCount >= 2 && <ArrowRight className="w-4 h-4" />}
            </button>
            <p className="text-[11px] text-center text-[#665B4F]">
              Takes ~5 seconds. You can always add more movies, shows, or books later.
            </p>

            {/* Optional legacy phrase import link */}
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowPhraseBox((v) => !v)}
                className="text-xs text-[#665B4F] hover:text-[#1C1814] underline cursor-pointer inline-flex items-center gap-1"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                Already synced with an earlier passphrase? Import it here
              </button>
            </div>

            {showPhraseBox && (
              <div className="flex gap-2 pt-1">
                <input
                  type="password"
                  value={legacyPhrase}
                  onChange={(e) => setLegacyPhrase(e.target.value)}
                  placeholder="Enter your old sync phrase"
                  className="flex-1 px-3 py-2 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-xs"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleMigratePhrase}
                  className="px-4 py-2 rounded-xl bg-[#2F5D50] text-white text-xs font-semibold cursor-pointer"
                >
                  Import
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
