import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Ban, Sparkles, RefreshCw } from 'lucide-react';
import {
  getTraitLabel,
  type BookItem,
  type InfluenceItem,
  type RankedBook,
  type TasteMirror,
  type TasteTrait,
} from '../types';
import { computeTraitProfile } from '../engine/tasteEngine';

interface TasteGraphViewProps {
  influences: InfluenceItem[];
  books: BookItem[];
  rankedBooks: RankedBook[];
  customTraits: Record<string, string>;
  tasteMirror: TasteMirror | null;
  isGeneratingMirror: boolean;
  mirrorError: string | null;
  onGenerateMirror: () => Promise<void>;
  onUpdateWeight: (id: string, weight: number) => void;
  onRemoveInfluence: (id: string) => void;
  onOpenAddInfluence: () => void;
}

const TYPE_COLORS: Record<string, string> = {
  tv: '#2F5D50',
  movie: '#C2410C',
  anime: '#B4833E',
  audiobook: '#1C1814',
  book: '#665B4F',
};

export const TasteGraphView: React.FC<TasteGraphViewProps> = ({
  influences,
  books,
  rankedBooks,
  customTraits,
  tasteMirror,
  isGeneratingMirror,
  mirrorError,
  onGenerateMirror,
  onUpdateWeight,
  onRemoveInfluence,
  onOpenAddInfluence,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const currentFinishedCount = books.filter(
    (b) => b.shelf === 'leisure' && b.status === 'finished'
  ).length;
  const mirrorStale =
    tasteMirror && currentFinishedCount - tasteMirror.finishedCount >= 2;

  const traitProfile = useMemo(
    () => computeTraitProfile(influences, books, customTraits),
    [influences, books, customTraits]
  );

  const sortedTraits = useMemo(() => {
    return (Object.entries(traitProfile) as [TasteTrait, number][]).sort((a, b) => b[1] - a[1]);
  }, [traitProfile]);

  // Visual graph nodes: Top 6 loved favorites on left -> Currently Listening + top unread picks on right
  const graphData = useMemo(() => {
    const left = influences
      .filter((i) => i.sentiment !== 'disliked')
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6);

    const listeningBooks = books
      .filter((b) => b.shelf === 'leisure' && b.status === 'listening')
      .map((book) => ({
        book,
        matchScore: 95,
        isListening: true,
      }));

    const topRecs = rankedBooks
      .filter((r) => !listeningBooks.some((l) => l.book.id === r.book.id))
      .slice(0, Math.max(2, 6 - listeningBooks.length))
      .map((r) => ({
        book: r.book,
        matchScore: r.matchScore,
        isListening: false,
      }));

    const right = [...listeningBooks, ...topRecs].slice(0, 6);
    return { left, right };
  }, [influences, books, rankedBooks]);

  // Plain-English explanation for whichever node is tapped
  const selectedExplanation = useMemo(() => {
    if (!selectedNodeId) return null;

    const selectedInf = graphData.left.find((i) => i.id === selectedNodeId);
    if (selectedInf) {
      const connections = graphData.right
        .map((r) => {
          const direct = r.book.influenceLinks.find((l) => l.influenceId === selectedInf.id);
          const shared = r.book.traits.filter((t) => selectedInf.traits.includes(t));
          if (!direct && shared.length < 2) return null;
          return {
            title: r.book.title,
            tag: r.isListening ? 'LISTENING' : `${r.matchScore}% MATCH`,
            reason: direct
              ? direct.reason
              : `Shares ${shared.map((t) => getTraitLabel(t, customTraits)).join(' + ')}`,
            isDirect: Boolean(direct),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      return {
        heading: selectedInf.title,
        subheading: `${selectedInf.type.toUpperCase()} · Weight ${selectedInf.weight}% — ${selectedInf.note}`,
        connections,
      };
    }

    const selectedBookEntry = graphData.right.find((r) => r.book.id === selectedNodeId);
    if (selectedBookEntry) {
      const b = selectedBookEntry.book;
      const connections = graphData.left
        .map((inf) => {
          const direct = b.influenceLinks.find((l) => l.influenceId === inf.id);
          const shared = b.traits.filter((t) => inf.traits.includes(t));
          if (!direct && shared.length < 2) return null;
          return {
            title: inf.title,
            tag: inf.type.toUpperCase(),
            reason: direct
              ? direct.reason
              : `Shares ${shared.map((t) => getTraitLabel(t, customTraits)).join(' + ')}`,
            isDirect: Boolean(direct),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      return {
        heading: b.title,
        subheading: `${selectedBookEntry.isListening ? 'Currently Listening · ' : ''}${b.author}${
          b.narrator ? ` · Read by ${b.narrator}` : ''
        }`,
        connections,
      };
    }

    return null;
  }, [selectedNodeId, graphData]);

  const lovedInfluences = influences.filter((i) => i.sentiment !== 'disliked');
  const dislikedInfluences = influences.filter((i) => i.sentiment === 'disliked');

  return (
    <div className="space-y-6">
      {/* Your Taste in Plain English (Taste Mirror Card) */}
      <section className="bg-[#1C1814] text-[#F5F0E6] rounded-2xl p-5 sm:p-6 border border-[#1C1814] shadow-[4px_4px_0_#C2410C] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#F59E0B]" />
            <span className="font-tech text-[11px] uppercase tracking-widest text-[#FDE68A] font-bold">
              Your Taste in Plain English
            </span>
          </div>
          <button
            onClick={onGenerateMirror}
            disabled={isGeneratingMirror}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-50 text-[#F5F0E6] text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingMirror ? 'animate-spin' : ''}`} />
            {isGeneratingMirror
              ? 'Reading Your Taste…'
              : tasteMirror
                ? mirrorStale
                  ? 'Refresh (New Books Rated)'
                  : 'Refresh Mirror'
                : 'Read My Taste'}
          </button>
        </div>

        {tasteMirror ? (
          <p className="font-editorial text-base sm:text-lg text-[#FBF8F1] leading-relaxed italic">
            “{tasteMirror.summary}”
          </p>
        ) : (
          <p className="text-sm text-[#D8CEBE] leading-relaxed">
            Tap <strong>Read My Taste</strong> for a sharp 2-sentence portrait of the hidden thread connecting your favorite movies, shows, and books.
          </p>
        )}

        {mirrorError && (
          <div className="text-xs text-[#FDE68A] bg-white/10 rounded-lg px-3 py-2">
            {mirrorError}
          </div>
        )}
      </section>

      {/* Interactive Cross-Media Signal Map */}
      <section className="bg-[#FBF8F1] border border-[#1C1814]/80 rounded-xl p-4 sm:p-5 shadow-[3px_3px_0_#D8CEBE] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#1C1814]">
              How Your Taste Connects
            </h2>
            <p className="text-xs text-[#665B4F]">
              Tap any movie, show, or recommended audiobook to see what connects them.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-tech text-[11px]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2F5D50]" /> TV
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C2410C]" /> MOVIE
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B4833E]" /> ANIME
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1C1814]" /> AUDIOBOOK
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#D8CEBE] bg-[#F5F0E6] subtle-dot-grid overflow-x-auto">
          <svg
            viewBox={`0 0 720 ${Math.max(310, 56 + graphData.right.length * 48)}`}
            className="w-full min-w-[600px] h-auto block"
          >
            {/* Column Headers */}
            <text x="125" y="24" textAnchor="middle" fill="#665B4F" fontSize="11" fontFamily="ui-monospace, monospace" fontWeight="700">
              YOUR FAVORITES
            </text>
            <text x="585" y="24" textAnchor="middle" fill="#665B4F" fontSize="11" fontFamily="ui-monospace, monospace" fontWeight="700">
              LISTENING &amp; TOP PICKS
            </text>

            {/* Edges */}
            {graphData.right.map((r, rIdx) => {
              const rx = 470;
              const ry = 54 + rIdx * 48;
              return graphData.left.map((inf, lIdx) => {
                const lx = 240;
                const ly = 52 + lIdx * 46;
                const directLink = r.book.influenceLinks.find((l) => l.influenceId === inf.id);
                const sharedTraits = r.book.traits.filter((t) => inf.traits.includes(t)).length;
                if (!directLink && sharedTraits < 2) return null;

                const isHighlighted =
                  !selectedNodeId ||
                  selectedNodeId === inf.id ||
                  selectedNodeId === r.book.id;

                return (
                  <path
                    key={`${inf.id}-${r.book.id}`}
                    d={`M ${lx} ${ly} C ${lx + 90} ${ly}, ${rx - 90} ${ry}, ${rx} ${ry}`}
                    fill="none"
                    stroke={directLink ? TYPE_COLORS[inf.type] : '#A89E90'}
                    strokeWidth={directLink ? (isHighlighted ? 2.4 : 1) : 1}
                    strokeOpacity={isHighlighted ? (directLink ? 0.85 : 0.45) : 0.12}
                    strokeDasharray={directLink ? undefined : '4 4'}
                  />
                );
              });
            })}

            {/* Left Nodes (Favorites) */}
            {graphData.left.map((inf, idx) => {
              const y = 52 + idx * 46;
              const isSelected = selectedNodeId === inf.id;
              const color = TYPE_COLORS[inf.type] ?? '#1C1814';
              return (
                <g
                  key={inf.id}
                  onClick={() => setSelectedNodeId(isSelected ? null : inf.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x="16"
                    y={y - 16}
                    width="224"
                    height="32"
                    rx="8"
                    fill={isSelected ? '#1C1814' : '#FBF8F1'}
                    stroke={isSelected ? '#1C1814' : color}
                    strokeWidth={isSelected ? 2 : 1.4}
                  />
                  <circle cx="32" cy={y} r="4.5" fill={color} />
                  <text
                    x="45"
                    y={y + 4}
                    fill={isSelected ? '#F5F0E6' : '#1C1814'}
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {inf.title.length > 23 ? inf.title.slice(0, 22) + '…' : inf.title}
                  </text>
                  <text
                    x="228"
                    y={y + 4}
                    textAnchor="end"
                    fill={isSelected ? '#F59E0B' : '#665B4F'}
                    fontSize="10"
                    fontFamily="ui-monospace, monospace"
                  >
                    {inf.weight}
                  </text>
                </g>
              );
            })}

            {/* Right Nodes (Currently Listening + Top Ranked Audiobooks) */}
            {graphData.right.map((r, idx) => {
              const y = 54 + idx * 48;
              const isSelected = selectedNodeId === r.book.id;
              const fill = isSelected
                ? '#C2410C'
                : r.isListening
                  ? '#1C1814'
                  : '#FBF8F1';
              const stroke = r.isListening && !isSelected ? '#C2410C' : '#1C1814';
              return (
                <g
                  key={r.book.id}
                  onClick={() => setSelectedNodeId(isSelected ? null : r.book.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x="470"
                    y={y - 18}
                    width="234"
                    height="36"
                    rx="8"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected || r.isListening ? 2 : 1.2}
                  />
                  <text
                    x="484"
                    y={y - 2}
                    fill={isSelected || r.isListening ? '#FFFFFF' : '#1C1814'}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="Georgia, serif"
                  >
                    {r.book.title.length > 21 ? r.book.title.slice(0, 20) + '…' : r.book.title}
                  </text>
                  <text
                    x="484"
                    y={y + 12}
                    fill={isSelected || r.isListening ? '#FDE68A' : '#665B4F'}
                    fontSize="10"
                    fontFamily="ui-monospace, monospace"
                  >
                    {r.isListening
                      ? '● LISTENING NOW'
                      : `${r.book.narrator ? r.book.narrator.slice(0, 18) : r.book.author} · ${r.matchScore}%`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Plain-English Legend + Tap-to-Decipher Breakdown */}
        {selectedExplanation ? (
          <div className="rounded-xl bg-[#F5F0E6] border border-[#C2410C]/50 p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-editorial text-sm font-bold text-[#1C1814]">
                  {selectedExplanation.heading}
                </div>
                <div className="text-xs text-[#665B4F]">{selectedExplanation.subheading}</div>
              </div>
              <button
                onClick={() => setSelectedNodeId(null)}
                className="font-tech text-[10px] uppercase text-[#C2410C] hover:underline cursor-pointer shrink-0"
              >
                Clear
              </button>
            </div>
            {selectedExplanation.connections.length > 0 ? (
              <div className="space-y-1.5 pt-1.5 border-t border-[#D8CEBE]">
                {selectedExplanation.connections.map((c) => (
                  <div key={c.title} className="flex items-start gap-2 text-xs">
                    <span
                      className={`font-tech text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                        c.isDirect
                          ? 'bg-[#C2410C] text-white'
                          : 'bg-[#EDE6D8] text-[#4E453C] border border-[#D4C9B8]'
                      }`}
                    >
                      {c.isDirect ? 'DIRECT' : 'TRAITS'}
                    </span>
                    <div className="text-[#2F2821]">
                      <strong>{c.title}</strong>{' '}
                      <span className="text-[#665B4F]">({c.tag}) — {c.reason}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#665B4F] italic pt-1">
                No direct lines to the top 6 items shown above—try tapping another book or adjusting weights below.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#665B4F] px-1">
            <span>
              <strong>Solid line</strong> = direct match · <strong>Dashed line</strong> = shared themes (2+)
            </span>
            <span className="font-semibold text-[#C2410C]">
              Tap any box above to see why they connect
            </span>
          </div>
        )}
      </section>

      {/* Two-Column: Trait DNA Bars + Influence Weight Mixer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Trait DNA Bars */}
        <section className="lg:col-span-5 bg-[#FBF8F1] border border-[#D8CEBE] rounded-xl p-5 space-y-3.5">
          <div>
            <h3 className="font-editorial text-lg font-bold text-[#1C1814]">What You Gravitate Toward</h3>
            <p className="text-xs text-[#665B4F]">
              Automatically built from your favorite movies, shows, and 4–5★ books.
            </p>
          </div>

          <div className="space-y-2.5">
            {sortedTraits.map(([trait, val]) => (
              <div key={trait} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#1C1814]">{getTraitLabel(trait, customTraits)}</span>
                  <span className="font-tech text-[#665B4F]">{val}</span>
                </div>
                <div className="h-2 rounded-full bg-[#EDE6D8] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${val}%`,
                      backgroundColor: val >= 75 ? '#C2410C' : val >= 50 ? '#2F5D50' : '#B4833E',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Influence Weight Mixer */}
        <section className="lg:col-span-7 bg-[#FBF8F1] border border-[#D8CEBE] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-lg font-bold text-[#1C1814]">
                Your Movies, Shows &amp; Favorites ({influences.length})
              </h3>
              <p className="text-xs text-[#665B4F]">
                Slide any favorite up or down to give it more—or less—say in your recommendations.
              </p>
            </div>
            <button
              onClick={onOpenAddInfluence}
              className="px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add Favorite
            </button>
          </div>

          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {lovedInfluences.map((inf) => (
              <div
                key={inf.id}
                className="p-3 rounded-lg bg-[#F5F0E6] border border-[#DFD5C5] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="font-tech text-[10px] px-1.5 py-0.5 rounded text-white uppercase shrink-0"
                      style={{ backgroundColor: TYPE_COLORS[inf.type] ?? '#1C1814' }}
                    >
                      {inf.type}
                    </span>
                    <span className="font-semibold text-sm text-[#1C1814] truncate">
                      {inf.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-tech text-xs font-bold text-[#C2410C] w-8 text-right">
                      {inf.weight}%
                    </span>
                    <button
                      onClick={() => onRemoveInfluence(inf.id)}
                      aria-label={`Remove ${inf.title}`}
                      className="text-[#8C7B6B] hover:text-[#9A3412] cursor-pointer p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={inf.weight}
                  onChange={(e) => onUpdateWeight(inf.id, Number(e.target.value))}
                  className="w-full accent-[#C2410C]"
                />
                <p className="text-xs text-[#665B4F]">{inf.note}</p>
              </div>
            ))}

            {dislikedInfluences.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="font-tech text-[11px] uppercase tracking-wider text-[#9A3412] font-bold flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5" /> Not For Me
                </div>
                {dislikedInfluences.map((inf) => (
                  <div
                    key={inf.id}
                    className="p-3 rounded-lg bg-[#EDE6D8]/70 border border-[#C2410C]/30 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#1C1814]">{inf.title}</div>
                      <div className="text-xs text-[#665B4F] mt-0.5">{inf.note}</div>
                    </div>
                    <button
                      onClick={() => onRemoveInfluence(inf.id)}
                      className="text-[#8C7B6B] hover:text-[#9A3412] cursor-pointer p-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
