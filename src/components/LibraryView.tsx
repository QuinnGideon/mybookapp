import React, { useMemo, useState } from 'react';
import {
  Headphones,
  BookOpen,
  Star,
  Plus,
  Search,
  Edit3,
  Briefcase,
  ExternalLink,
  Sparkles,
  Share2,
} from 'lucide-react';
import type { BookItem, BookStatus } from '../types';
import { getLibbySearchUrl } from '../utils/libbyCsv';
import { AudioPreviewButton } from './AudioPreviewButton';

export function needsSummary(book: BookItem): boolean {
  const p = (book.pitch ?? '').trim().toLowerCase();
  return (
    !p ||
    p.startsWith('imported from') ||
    p.startsWith('added manually') ||
    p.length < 35
  );
}

interface LibraryViewProps {
  books: BookItem[];
  onUpdateBookStatus: (id: string, status: BookStatus) => void;
  onOpenReviewModal: (book: BookItem) => void;
  onOpenShareModal: (book: BookItem) => void;
  onOpenAddBook: () => void;
  onEnsureMedia: (targetBooks: BookItem[]) => void;
  onFillSummaries: (targetBooks: BookItem[]) => Promise<number>;
  isFillingSummaries: boolean;
  summaryStatus: string | null;
}

type LibraryTab = 'finished' | 'unread' | 'active' | 'skipped' | 'work';

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  onUpdateBookStatus,
  onOpenReviewModal,
  onOpenShareModal,
  onOpenAddBook,
  onEnsureMedia,
  onFillSummaries,
  isFillingSummaries,
  summaryStatus,
}) => {
  const [tab, setTab] = useState<LibraryTab>('finished');
  const [query, setQuery] = useState('');
  const [loadingBookId, setLoadingBookId] = useState<string | null>(null);

  const booksMissingSummaries = useMemo(
    () => books.filter((b) => needsSummary(b)),
    [books]
  );

  const counts = useMemo(() => {
    const leisure = books.filter((b) => b.shelf === 'leisure');
    return {
      finished: leisure.filter((b) => b.status === 'finished').length,
      unread: leisure.filter((b) => b.status === 'recommended').length,
      active: leisure.filter((b) => b.status === 'listening' || b.status === 'queued').length,
      skipped: leisure.filter((b) => b.status === 'skipped').length,
      work: books.filter((b) => b.shelf === 'work').length,
    };
  }, [books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books
      .filter((b) => {
        if (tab === 'work') return b.shelf === 'work';
        if (b.shelf !== 'leisure') return false;
        if (tab === 'finished') return b.status === 'finished';
        if (tab === 'unread') return b.status === 'recommended';
        if (tab === 'active') return b.status === 'listening' || b.status === 'queued';
        if (tab === 'skipped') return b.status === 'skipped';
        return true;
      })
      .filter((b) => {
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          (b.narrator?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0));
  }, [books, tab, query]);

  // Quietly fetch covers/audio previews for the top visible books in the active Library tab
  React.useEffect(() => {
    const missing = filtered
      .slice(0, 6)
      .filter((b) => !b.mediaChecked && (!b.coverUrl || !b.previewUrl));
    if (missing.length > 0) {
      onEnsureMedia(missing);
    }
  }, [tab, filtered.length]);

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['finished', `Finished (${counts.finished})`],
              ['active', `Listening & Saved (${counts.active})`],
              ['unread', `Recommended (${counts.unread})`],
              ['skipped', `Passed (${counts.skipped})`],
              ['work', `Work & Nonfiction (${counts.work})`],
            ] as [LibraryTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer border flex items-center gap-1.5 ${
                tab === key
                  ? 'bg-[#1C1814] text-[#F5F0E6] border-[#1C1814]'
                  : 'bg-[#FBF8F1] text-[#4E453C] border-[#D8CEBE] hover:border-[#1C1814]'
              }`}
            >
              {key === 'work' && <Briefcase className="w-3 h-3" />}
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {booksMissingSummaries.length > 0 && (
            <button
              onClick={() => onFillSummaries(booksMissingSummaries)}
              disabled={isFillingSummaries}
              className="px-3 py-2 rounded-lg bg-[#1C1814] hover:bg-[#322B24] disabled:opacity-60 text-[#F5F0E6] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
              {isFillingSummaries
                ? 'Adding Summaries…'
                : `Fill ${booksMissingSummaries.length} Missing ${
                    booksMissingSummaries.length === 1 ? 'Summary' : 'Summaries'
                  }`}
            </button>
          )}
          <button
            onClick={onOpenAddBook}
            className="px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Add Book
          </button>
        </div>
      </div>

      {/* Summary status / error banner */}
      {summaryStatus && (
        <div className="text-xs bg-[#EDE6D8] border border-[#C2410C]/40 text-[#1C1814] px-3.5 py-2.5 rounded-xl">
          {summaryStatus}
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#8C7B6B] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by title, author, or narrator..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FBF8F1] border border-[#D8CEBE] text-sm text-[#1C1814] placeholder:text-[#8C7B6B] focus:outline-none focus:border-[#1C1814]"
        />
      </div>

      {/* Books Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filtered.map((book) => (
          <div
            key={book.id}
            className="bg-[#FBF8F1] border border-[#D8CEBE] rounded-xl p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-3 min-w-0">
                  {book.coverUrl && (
                    <img
                      src={book.coverUrl}
                      alt={`${book.title} cover`}
                      className="w-11 h-16 object-cover rounded-md border border-[#D8CEBE] shrink-0 bg-[#EDE6D8]"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="font-tech text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#EDE6D8] text-[#4E453C] inline-flex items-center gap-1">
                        {book.format === 'audiobook' ? (
                          <Headphones className="w-2.5 h-2.5 text-[#C2410C]" />
                        ) : (
                          <BookOpen className="w-2.5 h-2.5 text-[#2F5D50]" />
                        )}
                        {book.format}
                      </span>
                      <span className="font-tech text-[10px] px-1.5 py-0.5 rounded bg-[#F5F0E6] border border-[#D8CEBE] text-[#665B4F]">
                        {book.seriesPosition}
                      </span>
                      {book.duration && (
                        <span className="font-tech text-[10px] text-[#8C7B6B]">{book.duration}</span>
                      )}
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-[#1C1814] leading-snug">
                      {book.title}
                    </h3>
                    <div className="text-xs text-[#665B4F]">
                      {book.author}
                      {book.narrator ? ` · Read by ${book.narrator}` : ''}
                    </div>
                  </div>
                </div>

                {book.userRating ? (
                  <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EDE6D8] font-tech text-xs font-bold text-[#C2410C] shrink-0">
                    <Star className="w-3.5 h-3.5 fill-[#C2410C] text-[#C2410C]" />
                    {book.userRating}
                  </div>
                ) : null}
              </div>

              {/* Always show plot summary so you immediately remember which book this is */}
              {needsSummary(book) ? (
                <div className="flex items-center justify-between gap-2 bg-[#F5F0E6] border border-dashed border-[#D4C9B8] rounded-lg px-3 py-2">
                  <span className="text-xs text-[#8C7B6B] italic">No plot summary yet</span>
                  <button
                    onClick={async () => {
                      setLoadingBookId(book.id);
                      try {
                        await onFillSummaries([book]);
                      } finally {
                        setLoadingBookId(null);
                      }
                    }}
                    disabled={loadingBookId === book.id || isFillingSummaries}
                    className="text-xs font-semibold text-[#C2410C] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    {loadingBookId === book.id ? 'Loading…' : 'Get Summary'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#4E453C] leading-relaxed">{book.pitch}</p>
              )}

              {book.reactionTags && book.reactionTags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {book.reactionTags.map((tag) => (
                    <span
                      key={tag}
                      className="font-tech text-[10px] px-2 py-0.5 rounded-full bg-[#EDE6D8] text-[#3A3128]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {book.userReview && (
                <p className="font-editorial text-xs italic text-[#2F2821] bg-[#F5F0E6] rounded-lg p-2.5 border-l-2 border-[#2F5D50]">
                  “{book.userReview}”
                </p>
              )}

              {book.previewUrl && book.status !== 'finished' && (
                <div>
                  <AudioPreviewButton previewUrl={book.previewUrl} compact />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E6DEC8]">
              <select
                value={book.status}
                onChange={(e) => onUpdateBookStatus(book.id, e.target.value as BookStatus)}
                aria-label={`Status for ${book.title}`}
                className="font-tech text-[11px] bg-[#F5F0E6] border border-[#D4C9B8] rounded-md px-2 py-1 text-[#1C1814] cursor-pointer"
              >
                <option value="listening">Listening</option>
                <option value="queued">Queued / On Deck</option>
                <option value="recommended">Unread Rec</option>
                <option value="finished">Finished</option>
                <option value="skipped">Passed / Skipped</option>
              </select>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => onOpenShareModal(book)}
                  className="text-xs font-medium text-[#4E453C] hover:text-[#1C1814] flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3 h-3" />
                  Share
                </button>
                {book.status !== 'finished' && (
                  <a
                    href={getLibbySearchUrl(book.title, book.author)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-[#2F5D50] hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Libby
                  </a>
                )}
                <button
                  onClick={() => onOpenReviewModal(book)}
                  className="text-xs font-semibold text-[#C2410C] hover:text-[#9A3412] flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {book.userReview ? 'Edit Review' : 'Rate & Review'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="bg-[#FBF8F1] border border-[#D8CEBE] rounded-xl p-8 text-center text-xs text-[#665B4F]">
          No books in this view match your search.
        </div>
      )}
    </div>
  );
};
