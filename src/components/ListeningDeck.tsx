import React, { useMemo, useState } from 'react';
import {
  Headphones,
  Sparkles,
  ShieldCheck,
  Play,
  CheckCircle2,
  Bookmark,
  XCircle,
  Plus,
  SlidersHorizontal,
  Radio,
  ExternalLink,
  Undo2,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Share2,
} from 'lucide-react';
import type { AppSettings, BookItem, BookStatus, InfluenceItem, RankedBook } from '../types';
import { getDialModeLabel } from '../engine/tasteEngine';
import { getLibbySearchUrl } from '../utils/libbyCsv';
import { AudioPreviewButton } from './AudioPreviewButton';

interface ListeningDeckProps {
  rankedBooks: RankedBook[];
  books: BookItem[];
  influences: InfluenceItem[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateBookStatus: (id: string, status: BookStatus) => void;
  onOpenReviewModal: (book: BookItem) => void;
  onOpenShareModal: (book: BookItem) => void;
  onOpenAddInfluence: () => void;
  onEnsureMedia: (targetBooks: BookItem[]) => void;
  onDiscoverAI: () => Promise<void>;
  isDiscovering: boolean;
  aiError: string | null;
}

const DNA_COLORS = ['#C2410C', '#2F5D50', '#B4833E'];

export const ListeningDeck: React.FC<ListeningDeckProps> = ({
  rankedBooks,
  books,
  influences,
  settings,
  onUpdateSettings,
  onUpdateBookStatus,
  onOpenReviewModal,
  onOpenShareModal,
  onOpenAddInfluence,
  onEnsureMedia,
  onDiscoverAI,
  isDiscovering,
  aiError,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedListeningId, setExpandedListeningId] = useState<string | null>(null);

  const influenceTitleMap = useMemo(
    () => new Map(influences.map((i) => [i.id, i])),
    [influences]
  );

  const activeRanked = useMemo(() => {
    if (rankedBooks.length === 0) return null;
    if (selectedId) {
      const found = rankedBooks.find((r) => r.book.id === selectedId);
      if (found) return found;
    }
    return rankedBooks[0];
  }, [rankedBooks, selectedId]);

  const currentlyListening = useMemo(
    () => books.filter((b) => b.shelf === 'leisure' && b.status === 'listening'),
    [books]
  );

  // Quietly fetch cover art & 30s audio sample for the featured book + top 5 queue + active listens
  React.useEffect(() => {
    const batch: BookItem[] = [];
    if (activeRanked?.book) batch.push(activeRanked.book);
    for (const item of currentlyListening) batch.push(item);
    for (const r of rankedBooks.slice(0, 5)) batch.push(r.book);
    const missing = batch.filter((b) => !b.mediaChecked && (!b.coverUrl || !b.previewUrl));
    if (missing.length > 0) {
      onEnsureMedia(missing);
    }
  }, [activeRanked?.book.id, currentlyListening.length, rankedBooks.length]);

  const dialMode = getDialModeLabel(settings.exploreLevel);

  // Build left-panel taste inputs: highlight ones linked to activeRanked, plus top loved influences
  const displayedInputs = useMemo(() => {
    const activeIds = new Set(activeRanked?.attributions.map((a) => a.id) ?? []);
    const lovedInfluences = influences
      .filter((i) => i.sentiment !== 'disliked')
      .sort((a, b) => {
        const aActive = activeIds.has(a.id) ? 1 : 0;
        const bActive = activeIds.has(b.id) ? 1 : 0;
        if (aActive !== bActive) return bActive - aActive;
        return b.weight - a.weight;
      })
      .slice(0, 7);

    // Also include any finished book attribution if present on activeRanked
    const bookAttr = activeRanked?.attributions.find((a) => a.isBookAnchor);
    return { lovedInfluences, bookAttr, activeIds };
  }, [influences, activeRanked]);

  const isBooksOnly = settings.readingFormat === 'books';
  const activeHeading =
    settings.readingFormat === 'audiobooks'
      ? 'Currently Listening'
      : settings.readingFormat === 'books'
        ? 'Currently Reading'
        : 'Currently Reading & Listening';
  const startLabel = isBooksOnly ? 'Start Reading' : 'Start Listening';

  return (
    <div className="space-y-5">
      {/* Currently Listening / Reading Strip — shows ALL active items */}
      {currentlyListening.length > 0 && (
        <div className="bg-[#1C1814] text-[#F5F0E6] rounded-xl px-4 py-3 border border-[#1C1814] space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#C2410C] animate-pulse shrink-0" />
            <span className="font-tech text-[11px] uppercase tracking-widest text-[#C9BEB0]">
              {activeHeading} ({currentlyListening.length})
            </span>
          </div>
          <div className="divide-y divide-white/10">
            {currentlyListening.map((item) => {
              const isExpanded = expandedListeningId === item.id;
              return (
                <div key={item.id} className="py-2 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedListeningId(isExpanded ? null : item.id)
                      }
                      className="flex items-center gap-2 min-w-0 text-left group cursor-pointer flex-1"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[#C2410C] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#A89E90] group-hover:text-white shrink-0 transition" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate group-hover:text-[#FDE68A] transition">
                          <span className="font-editorial">{item.title}</span>
                          <span className="text-[#A89E90] font-normal">
                            {' '}
                            · {item.author}
                            {item.duration ? ` · ${item.duration}` : ''}
                          </span>
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => onUpdateBookStatus(item.id, 'recommended')}
                        title="Move back to recommendations"
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#D8CEBE] text-xs font-medium transition cursor-pointer flex items-center gap-1"
                      >
                        <Undo2 className="w-3 h-3" />
                        Put Back
                      </button>
                      <button
                        onClick={() => onOpenReviewModal(item)}
                        className="px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Finish &amp; Rate
                      </button>
                    </div>
                  </div>

                  {/* Expanded Book Details */}
                  {isExpanded && (
                    <div className="ml-6 rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-[#D8CEBE]">
                        <span className="font-tech text-[10px] uppercase px-2 py-0.5 rounded bg-white/10 text-[#F5F0E6]">
                          {item.seriesPosition}
                        </span>
                        {item.narrator && (
                          <span className="inline-flex items-center gap-1 text-[#F5F0E6] font-medium">
                            <Headphones className="w-3.5 h-3.5 text-[#C2410C]" />
                            {item.narrator}
                          </span>
                        )}
                        {item.duration && (
                          <span className="font-tech text-[11px] text-[#A89E90]">
                            {item.duration}
                          </span>
                        )}
                        <div className="ml-auto flex flex-wrap items-center gap-3">
                          {item.previewUrl && !isBooksOnly && (
                            <AudioPreviewButton previewUrl={item.previewUrl} compact dark />
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenShareModal(item)}
                            className="inline-flex items-center gap-1 text-[#F5F0E6] hover:text-[#FDE68A] font-semibold cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" />
                            Recommend
                          </button>
                          <a
                            href={getLibbySearchUrl(item.title, item.author)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#FDE68A] hover:underline font-semibold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open in Libby
                          </a>
                        </div>
                      </div>

                      {item.pitch && (
                        <p className="font-editorial italic text-[13px] text-[#F5F0E6]/90 leading-relaxed border-l-2 border-[#C2410C] pl-3">
                          “{item.pitch}”
                        </p>
                      )}

                      {item.influenceLinks.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-white/10">
                          <div className="font-tech text-[10px] uppercase tracking-wider text-[#A89E90]">
                            Matched Because You Loved
                          </div>
                          <div className="space-y-1">
                            {item.influenceLinks.map((link) => {
                              const inf = influenceTitleMap.get(link.influenceId);
                              if (!inf) return null;
                              return (
                                <div
                                  key={link.influenceId}
                                  className="flex items-center gap-1.5 text-[11px] text-[#D8CEBE]"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#C2410C] shrink-0" />
                                  <strong className="text-[#F5F0E6]">{inf.title}</strong>
                                  <span className="text-[#A89E90]">— {link.reason}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tactile Folio + Frequency Tuner Bar */}
      <section className="bg-[#EDE6D8] border border-[#1C1814]/85 rounded-xl p-4 sm:p-5 shadow-[3px_3px_0_#1C1814] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Slider */}
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#C2410C]" />
                <span className="font-tech text-xs font-bold uppercase tracking-wider text-[#1C1814]">
                  Discovery Dial · {dialMode.title}
                </span>
              </div>
              <span className="font-editorial italic text-xs text-[#665B4F]">
                {100 - settings.exploreLevel}% familiar · {settings.exploreLevel}% fresh
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              value={settings.exploreLevel}
              onChange={(e) => {
                onUpdateSettings({ exploreLevel: Number(e.target.value) });
                setSelectedId(null);
              }}
              aria-label="Play It Safe versus Surprise Me dial"
              className="ff-slider w-full"
            />
            <div className="flex items-center justify-between gap-4 text-[11px] font-tech text-[#665B4F]">
              <span className="shrink-0">PLAY IT SAFE</span>
              <span className="hidden lg:inline text-[#4E453C] text-center truncate">{dialMode.subtitle}</span>
              <span className="shrink-0">SURPRISE ME</span>
            </div>
          </div>

          {/* Discover AI Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onDiscoverAI}
              disabled={isDiscovering}
              className="w-full sm:w-auto px-3.5 py-2.5 rounded-lg bg-[#1C1814] hover:bg-[#322B24] disabled:opacity-60 text-[#F5F0E6] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2 border border-[#1C1814]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
              {isDiscovering ? 'Finding New Books…' : 'Find 4 New Books'}
            </button>
          </div>
        </div>

        {aiError && (
          <div className="text-xs bg-[#FBF8F1] border border-[#C2410C]/40 text-[#9A3412] px-3 py-2 rounded-lg">
            {aiError}
          </div>
        )}

        {/* Style Filters & Series Guardrail Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#D8CEBE]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-tech text-[11px] uppercase text-[#665B4F] mr-1 flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" /> Style:
            </span>
            {(
              [
                ['all', 'All Styles'],
                ['high-velocity', 'Fast-Paced'],
                ['psychological', 'Twisty & Social'],
                ['small-cast', 'Small Cast'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => {
                  onUpdateSettings({ gearFilter: val });
                  setSelectedId(null);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer border ${
                  settings.gearFilter === val
                    ? 'bg-[#1C1814] text-[#F5F0E6] border-[#1C1814]'
                    : 'bg-[#FBF8F1] text-[#3A3128] border-[#D4C9B8] hover:border-[#1C1814]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              onUpdateSettings({ standaloneOrBook1Only: !settings.standaloneOrBook1Only });
              setSelectedId(null);
            }}
            className={`px-2.5 py-1 rounded-md font-tech text-[11px] font-semibold transition cursor-pointer flex items-center gap-1.5 border ${
              settings.standaloneOrBook1Only
                ? 'bg-[#2F5D50] text-[#FBF8F1] border-[#2F5D50]'
                : 'bg-[#FBF8F1] text-[#665B4F] border-[#D4C9B8]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {settings.standaloneOrBook1Only ? 'BOOK 1 & STANDALONES ONLY' : 'INCLUDE SEQUELS'}
          </button>
        </div>
      </section>

      {/* Main Two-Column Signal Chain + Book Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: What's Shaping Your Picks */}
        <aside className="lg:col-span-4 space-y-3 order-2 lg:order-1">
          <div className="flex items-center justify-between">
            <h2 className="font-tech text-xs font-bold uppercase tracking-wider text-[#665B4F]">
              What’s Shaping This Pick
            </h2>
            <button
              onClick={onOpenAddInfluence}
              className="text-xs font-semibold text-[#C2410C] hover:text-[#9A3412] flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Favorite
            </button>
          </div>

          <div className="space-y-2">
            {/* Highlighted finished book anchor if active */}
            {displayedInputs.bookAttr && (
              <div className="p-3 rounded-xl bg-[#FBF8F1] border-2 border-[#2F5D50] shadow-[2px_2px_0_#2F5D50] transition">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#2F5D50] shrink-0" />
                    <span className="font-editorial font-bold text-sm truncate">
                      {displayedInputs.bookAttr.title}
                    </span>
                  </div>
                  <span className="font-tech text-[10px] px-1.5 py-0.5 rounded bg-[#2F5D50] text-white uppercase shrink-0">
                    5★ LISTEN
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between font-tech text-[11px] text-[#2F5D50]">
                  <span className="truncate pr-2">{displayedInputs.bookAttr.reason}</span>
                  <span className="font-bold shrink-0">+{displayedInputs.bookAttr.pct}%</span>
                </div>
              </div>
            )}

            {displayedInputs.lovedInfluences.map((inf) => {
              const attr = activeRanked?.attributions.find((a) => a.id === inf.id);
              const isLinked = Boolean(attr);
              return (
                <div
                  key={inf.id}
                  className={`p-3 rounded-xl border transition ${
                    isLinked
                      ? 'bg-[#FBF8F1] border-[#C2410C] shadow-[2px_2px_0_#C2410C]'
                      : 'bg-[#F5F0E6]/80 border-[#D8CEBE] opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isLinked ? 'bg-[#C2410C]' : 'bg-[#A89E90]'
                        }`}
                      />
                      <span className="font-semibold text-xs text-[#1C1814] truncate">
                        {inf.title}
                      </span>
                    </div>
                    <span className="font-tech text-[10px] px-1.5 py-0.5 rounded bg-[#1C1814] text-[#F5F0E6] uppercase shrink-0">
                      {inf.type}
                    </span>
                  </div>
                  {isLinked && attr ? (
                    <div className="mt-1.5 flex items-center justify-between font-tech text-[11px] text-[#C2410C]">
                      <span className="truncate pr-2">{attr.reason}</span>
                      <span className="font-bold shrink-0">+{attr.pct}%</span>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#665B4F] line-clamp-1">{inf.note}</p>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* RIGHT: Featured Editorial Dossier + Tuned Queue */}
        <div className="lg:col-span-8 space-y-4 order-1 lg:order-2">
          {activeRanked ? (
            <article className="bg-[#FBF8F1] border border-[#1C1814]/80 rounded-xl p-5 sm:p-6 shadow-[3px_3px_0_#D8CEBE] space-y-4">
              {/* Top Telemetry + Real Book Cover */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {activeRanked.book.coverUrl && (
                    <img
                      src={activeRanked.book.coverUrl}
                      alt={`${activeRanked.book.title} cover`}
                      className="w-16 h-24 sm:w-20 sm:h-28 object-cover rounded-lg border border-[#D8CEBE] shadow-sm shrink-0 bg-[#EDE6D8]"
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-tech text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#EDE6D8] text-[#9A3412] border border-[#D8CEBE]">
                      {activeRanked.book.status === 'queued'
                        ? 'SAVED NEXT'
                        : activeRanked.isWildcard
                          ? 'WILDCARD PICK'
                          : 'TOP PICK'}
                    </span>
                    <span className="font-tech text-[11px] px-2 py-0.5 rounded bg-[#1C1814] text-[#F5F0E6]">
                      {activeRanked.book.seriesPosition}
                    </span>
                    {activeRanked.book.duration && !isBooksOnly && (
                      <span className="font-tech text-[11px] text-[#665B4F]">
                        {activeRanked.book.duration}
                      </span>
                    )}
                    {activeRanked.book.pageCount && (
                      <span className="font-tech text-[11px] text-[#665B4F]">
                        {activeRanked.book.pageCount} pages
                      </span>
                    )}
                  </div>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1C1814] leading-tight pt-1">
                    {activeRanked.book.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#665B4F]">
                    <span>
                      By <strong className="text-[#1C1814]">{activeRanked.book.author}</strong>
                    </span>
                    {activeRanked.book.narrator && !isBooksOnly && (
                      <span className="inline-flex items-center gap-1 text-[#1C1814] font-medium">
                        <Headphones className="w-3.5 h-3.5 text-[#C2410C]" />
                        {activeRanked.book.narrator}
                      </span>
                    )}
                    {isBooksOnly && activeRanked.book.pageCount && (
                      <span className="inline-flex items-center gap-1 text-[#1C1814] font-medium">
                        <BookOpen className="w-3.5 h-3.5 text-[#2F5D50]" />
                        {activeRanked.book.pageCount} pages
                      </span>
                    )}
                  </div>
                </div>
                </div>

                <div className="text-right shrink-0 bg-[#EDE6D8] border border-[#D8CEBE] rounded-lg px-3 py-2">
                  <div className="font-editorial text-2xl font-bold text-[#C2410C] leading-none">
                    {activeRanked.matchScore}%
                  </div>
                  <div className="font-tech text-[10px] uppercase tracking-wider text-[#665B4F] mt-1">
                    Match
                  </div>
                </div>
              </div>

              {/* Editorial Pitch */}
              <p className="font-editorial text-[15px] text-[#2F2821] leading-relaxed italic border-l-2 border-[#C2410C] pl-3.5">
                “{activeRanked.book.pitch}”
              </p>

              {/* Liner Notes DNA Strip */}
              {activeRanked.attributions.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-[#E6DEC8]">
                  <div className="flex items-center justify-between">
                    <span className="font-tech text-[11px] uppercase tracking-wider font-bold text-[#665B4F]">
                      Matched Because You Loved
                    </span>
                    <span className="font-tech text-[11px] text-[#665B4F]">
                      {activeRanked.book.exploreIndex <= 30
                        ? 'Safe Bet'
                        : activeRanked.book.exploreIndex <= 60
                          ? 'Fresh Angle'
                          : 'Wildcard Leap'}
                    </span>
                  </div>
                  <div className="flex h-2.5 rounded-full overflow-hidden bg-[#E6DEC8]">
                    {activeRanked.attributions.map((attr, idx) => (
                      <div
                        key={attr.id}
                        style={{
                          width: `${attr.pct}%`,
                          backgroundColor: DNA_COLORS[idx % DNA_COLORS.length],
                        }}
                      />
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {activeRanked.attributions.map((attr, idx) => (
                      <div key={attr.id} className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: DNA_COLORS[idx % DNA_COLORS.length] }}
                          />
                          <span className="font-semibold text-[#1C1814] shrink-0">
                            {attr.title}
                          </span>
                          <span className="font-tech text-[10px] uppercase text-[#8C7B6B] shrink-0">
                            ({attr.type})
                          </span>
                          <span className="text-[#665B4F] truncate">— {attr.reason}</span>
                        </div>
                        <span className="font-tech font-bold text-[#1C1814] shrink-0">
                          {attr.pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6DEC8]">
                <button
                  onClick={() => onUpdateBookStatus(activeRanked.book.id, 'listening')}
                  className="px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {startLabel}
                </button>
                {activeRanked.book.previewUrl && !isBooksOnly && (
                  <AudioPreviewButton previewUrl={activeRanked.book.previewUrl} />
                )}
                <button
                  onClick={() => onOpenReviewModal(activeRanked.book)}
                  className="px-3 py-2 rounded-lg bg-[#2F5D50] hover:bg-[#23473D] text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Already Read / Rate
                </button>
                {activeRanked.book.status !== 'queued' && (
                  <button
                    onClick={() => onUpdateBookStatus(activeRanked.book.id, 'queued')}
                    className="px-3 py-2 rounded-lg bg-[#EDE6D8] hover:bg-[#E2D8C5] text-[#1C1814] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 border border-[#D4C9B8]"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    Save Next
                  </button>
                )}
                <a
                  href={getLibbySearchUrl(activeRanked.book.title, activeRanked.book.author)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg bg-[#F5F0E6] hover:bg-[#EDE6D8] text-[#1C1814] text-xs font-semibold transition flex items-center gap-1.5 border border-[#D4C9B8]"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#C2410C]" />
                  Find in Libby
                </a>
                <button
                  onClick={() => onOpenShareModal(activeRanked.book)}
                  className="px-3 py-2 rounded-lg bg-[#F5F0E6] hover:bg-[#EDE6D8] text-[#1C1814] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 border border-[#D4C9B8]"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#2F5D50]" />
                  Recommend
                </button>
                <button
                  onClick={() => {
                    onUpdateBookStatus(activeRanked.book.id, 'skipped');
                    setSelectedId(null);
                  }}
                  className="px-3 py-2 rounded-lg bg-transparent hover:bg-[#EDE6D8] text-[#665B4F] text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ml-auto"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Pass
                </button>
              </div>
            </article>
          ) : (
            <div className="bg-[#FBF8F1] border border-[#D8CEBE] rounded-xl p-8 text-center space-y-2">
              <div className="font-editorial text-lg font-bold">No titles match these filters</div>
              <p className="text-xs text-[#665B4F]">
                Try switching Gear back to All Gears or adjusting the Series Guardrail.
              </p>
            </div>
          )}

          {/* Up Next List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-tech text-xs font-bold uppercase tracking-wider text-[#665B4F]">
                Up Next for You ({rankedBooks.length} Unread)
              </h2>
              <span className="font-tech text-[11px] text-[#665B4F]">
                Tap any book to see why it fits
              </span>
            </div>

            <div className="bg-[#FBF8F1] border border-[#D8CEBE] rounded-xl divide-y divide-[#E6DEC8] overflow-hidden">
              {rankedBooks.slice(0, 14).map((item, idx) => {
                const isSelected = activeRanked?.book.id === item.book.id;
                return (
                  <button
                    key={item.book.id}
                    onClick={() => setSelectedId(item.book.id)}
                    className={`w-full text-left px-4 py-3 transition cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected ? 'bg-[#EDE6D8]' : 'hover:bg-[#F5F0E6]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-tech text-xs px-1.5 py-0.5 rounded shrink-0 ${
                          isSelected
                            ? 'bg-[#C2410C] text-white font-bold'
                            : 'bg-[#EDE6D8] text-[#665B4F]'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-editorial text-sm font-bold truncate ${
                              isSelected ? 'text-[#9A3412]' : 'text-[#1C1814]'
                            }`}
                          >
                            {item.book.title}
                          </span>
                          <span className="font-tech text-[10px] px-1.5 py-0.5 rounded bg-[#F5F0E6] border border-[#D8CEBE] text-[#665B4F]">
                            {item.book.seriesPosition === 'Book 1 (Works Standalone)'
                              ? 'Book 1 · Standalone'
                              : item.book.seriesPosition}
                          </span>
                          {item.isWildcard && (
                            <span className="font-tech text-[10px] px-1.5 py-0.5 rounded bg-[#2F5D50]/15 text-[#2F5D50] font-semibold">
                              WILDCARD
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#665B4F] truncate mt-0.5">
                          {item.book.author}
                          {item.book.narrator ? ` · 🎧 ${item.book.narrator}` : ''}
                          {item.book.duration ? ` · ${item.book.duration}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-tech text-sm font-bold text-[#1C1814]">
                        {item.matchScore}%
                      </div>
                      <div className="font-tech text-[10px] text-[#8C7B6B]">
                        {item.book.exploreIndex <= 30
                          ? 'SAFE BET'
                          : item.book.exploreIndex <= 60
                            ? 'FRESH'
                            : 'WILDCARD'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
