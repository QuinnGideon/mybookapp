import React, { useState } from 'react';
import {
  X,
  Send,
  Share2,
  Copy,
  Check,
  Headphones,
  BookOpen,
  BookmarkPlus,
  XCircle,
  AlertCircle,
  Inbox,
} from 'lucide-react';
import type { BookItem } from '../types';
import { friendlyErrorMessage } from '../utils/friendlyErrors';

export interface SharedBookPayload {
  title: string;
  author: string;
  narrator?: string;
  duration?: string;
  pageCount?: number;
  coverUrl?: string;
  previewUrl?: string;
  format?: 'audiobook' | 'kindle' | 'print';
  seriesPosition?: BookItem['seriesPosition'];
  gear?: BookItem['gear'];
  smallCast?: boolean;
  exploreIndex?: number;
  traits?: string[];
  pitch?: string;
}

export interface FriendRec {
  id: string;
  senderName: string;
  senderEmail?: string;
  recipientEmail?: string;
  book: SharedBookPayload;
  note: string;
  status?: 'pending' | 'accepted' | 'dismissed';
  createdAt: string;
}

/* ============================================================================
   1. SHARE / RECOMMEND A BOOK MODAL (In-App + Text/RCS/Link)
   ============================================================================ */
export const ShareRecModal: React.FC<{
  book: BookItem;
  recentEmails: string[];
  onSentDirect: (recipientEmail: string) => void;
  onClose: () => void;
}> = ({ book, recentEmails, onSentDirect, onClose }) => {
  const [note, setNote] = useState(
    book.userReview ? book.userReview.slice(0, 220) : ''
  );
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingDirect, setSendingDirect] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const handleSendToFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = recipientEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFeedback({ text: 'Please enter a valid email address for your friend.', isError: true });
      return;
    }
    setSendingDirect(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/recs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'direct',
          recipientEmail: cleanEmail,
          note: note.trim(),
          book,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not send recommendation.');
      onSentDirect(cleanEmail);
      setRecipientEmail('');
      setFeedback({
        text: `Sent to ${cleanEmail}! It’ll show up right in their TasteShelf inbox (even if they sign up later).`,
      });
    } catch (err) {
      setFeedback({ text: friendlyErrorMessage(err), isError: true });
    } finally {
      setSendingDirect(false);
    }
  };

  const handleShareViaTextOrLink = async () => {
    setCreatingLink(true);
    setFeedback(null);
    try {
      let url = shareUrl;
      if (!url) {
        const res = await fetch('/api/recs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'link',
            note: note.trim(),
            book,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Could not create share link.');
        url = `${window.location.origin}/s/${data.id}`;
        setShareUrl(url);
      }

      const lines = [
        `📚 ${book.title} by ${book.author}${book.narrator ? ` (🎧 ${book.narrator})` : ''}`,
      ];
      if (note.trim()) {
        lines.push(`“${note.trim()}”`);
      }
      lines.push('', `Open on TasteShelf: ${url}`);
      const fullShareMessage = lines.join('\n');

      // Pass combined text (without separate `url`) so Android Messages (RCS) doesn't strip the message text
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${book.title} — TasteShelf Rec`,
            text: fullShareMessage,
          });
          setFeedback({ text: 'Shared!' });
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') return;
        }
      }

      // Desktop / fallback: copy formatted message + link to clipboard
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullShareMessage);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
        setFeedback({ text: 'Recommendation & link copied! Paste it into any text, RCS, or chat.' });
      }
    } catch (err) {
      setFeedback({ text: friendlyErrorMessage(err), isError: true });
    } finally {
      setCreatingLink(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-[6px_6px_0_#1C1814]">
        <div className="flex items-start justify-between border-b border-[#D8CEBE] pb-3">
          <div>
            <div className="font-tech text-[10px] uppercase tracking-wider text-[#C2410C] font-bold">
              Recommend This Book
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

        {feedback && (
          <div
            className={`text-xs px-3 py-2.5 rounded-xl flex items-start gap-2 border ${
              feedback.isError
                ? 'bg-[#FEF2F2] border-[#C2410C]/40 text-[#9A3412]'
                : 'bg-[#EDE6D8] border-[#2F5D50] text-[#1C1814]'
            }`}
          >
            {feedback.isError && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C2410C]" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Optional Personal Note */}
        <div className="space-y-1.5">
          <label className="block font-tech text-[11px] uppercase text-[#665B4F]">
            Add a quick note (Optional)
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setShareUrl(null); // regenerate link if note changes
            }}
            placeholder="e.g. Stick with it past chapter 2—the narrator is unreal!"
            className="w-full px-3 py-2 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
          />
        </div>

        {/* Option A: Send directly to a friend's TasteShelf Inbox */}
        <form
          onSubmit={handleSendToFriend}
          className="space-y-2.5 bg-[#F5F0E6] border border-[#D8CEBE] rounded-xl p-3.5"
        >
          <div className="font-tech text-[11px] uppercase font-bold text-[#1C1814]">
            Send to a Friend’s TasteShelf
          </div>
          <div className="flex gap-2">
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="friend@example.com"
              className="flex-1 px-3 py-2 rounded-lg bg-[#FBF8F1] border border-[#D4C9B8] text-xs focus:outline-none focus:border-[#1C1814]"
            />
            <button
              type="submit"
              disabled={sendingDirect || !recipientEmail.trim()}
              className="px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingDirect ? 'Sending…' : 'Send'}
            </button>
          </div>

          {recentEmails.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-[#8C7B6B]">Recent:</span>
              {recentEmails.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setRecipientEmail(em)}
                  className="px-2 py-0.5 rounded-full bg-[#FBF8F1] hover:bg-[#EDE6D8] border border-[#D4C9B8] text-[11px] text-[#3A3128] cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Option B: Share via Text / RCS / iMessage / Link */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={creatingLink}
            onClick={handleShareViaTextOrLink}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1C1814] hover:bg-[#322B24] disabled:opacity-50 text-[#F5F0E6] text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
          >
            {copied ? <Check className="w-4 h-4 text-[#F59E0B]" /> : <Share2 className="w-4 h-4 text-[#F59E0B]" />}
            {creatingLink
              ? 'Creating Share Link…'
              : copied
                ? 'Link Copied!'
                : 'Share via Text, RCS, or Link'}
          </button>

          {shareUrl && (
            <div className="flex items-center gap-2 bg-[#F5F0E6] border border-[#D8CEBE] rounded-lg px-2.5 py-1.5">
              <span className="font-tech text-[11px] text-[#4E453C] truncate flex-1">{shareUrl}</span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(shareUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="text-xs font-semibold text-[#C2410C] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. RECS FROM FRIENDS INBOX MODAL (Received & Sent)
   ============================================================================ */
export const RecsInboxModal: React.FC<{
  received: FriendRec[];
  sent: FriendRec[];
  onAcceptRec: (rec: FriendRec) => Promise<void>;
  onDismissRec: (rec: FriendRec) => Promise<void>;
  onClose: () => void;
}> = ({ received, sent, onAcceptRec, onDismissRec, onClose }) => {
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingCount = received.filter((r) => r.status === 'pending').length;

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-xl max-h-[88vh] flex flex-col shadow-[6px_6px_0_#1C1814]">
        <div className="flex items-center justify-between border-b border-[#D8CEBE] p-5 pb-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <Inbox className="w-5 h-5 text-[#C2410C]" />
            <h3 className="font-editorial text-xl font-bold">From Friends</h3>
          </div>
          <button onClick={onClose} className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 bg-[#EDE6D8] p-1 rounded-xl border border-[#D8CEBE]">
            <button
              onClick={() => setTab('received')}
              className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === 'received' ? 'bg-[#1C1814] text-[#F5F0E6]' : 'text-[#4E453C]'
              }`}
            >
              Received {pendingCount > 0 ? `(${pendingCount} new)` : `(${received.length})`}
            </button>
            <button
              onClick={() => setTab('sent')}
              className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === 'sent' ? 'bg-[#1C1814] text-[#F5F0E6]' : 'text-[#4E453C]'
              }`}
            >
              Sent ({sent.length})
            </button>
          </div>
        </div>

        {/* List */}
        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {tab === 'received' && received.length === 0 && (
            <div className="text-center py-8 space-y-2">
              <div className="font-editorial text-base font-bold text-[#1C1814]">
                No recommendations from friends yet
              </div>
              <p className="text-xs text-[#665B4F] max-w-sm mx-auto leading-relaxed">
                When a friend sends you a book on TasteShelf—or texts you a TasteShelf link—it’ll appear right here.
              </p>
            </div>
          )}

          {tab === 'received' &&
            received.map((rec) => {
              const isPending = rec.status === 'pending';
              return (
                <div
                  key={rec.id}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    isPending
                      ? 'bg-[#F5F0E6] border-[#C2410C]/60'
                      : 'bg-[#FBF8F1] border-[#D8CEBE] opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-tech text-[10px] uppercase tracking-wider text-[#C2410C] font-bold">
                        Recommended by {rec.senderName}
                      </div>
                      <h4 className="font-editorial text-lg font-bold text-[#1C1814] mt-0.5">
                        {rec.book.title}
                      </h4>
                      <div className="text-xs text-[#665B4F] flex flex-wrap items-center gap-x-2">
                        <span>{rec.book.author}</span>
                        {rec.book.narrator && (
                          <span className="inline-flex items-center gap-1">
                            <Headphones className="w-3 h-3 text-[#C2410C]" />
                            {rec.book.narrator}
                          </span>
                        )}
                        {rec.book.duration && <span>· {rec.book.duration}</span>}
                        {rec.book.pageCount && (
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="w-3 h-3 text-[#2F5D50]" />
                            {rec.book.pageCount} pages
                          </span>
                        )}
                      </div>
                    </div>
                    {!isPending && (
                      <span className="font-tech text-[10px] uppercase px-2 py-0.5 rounded bg-[#EDE6D8] text-[#4E453C] shrink-0">
                        {rec.status === 'accepted' ? 'SAVED' : 'PASSED'}
                      </span>
                    )}
                  </div>

                  {rec.note && (
                    <p className="font-editorial italic text-xs text-[#2F2821] bg-[#FBF8F1] rounded-lg p-2.5 border-l-2 border-[#C2410C]">
                      “{rec.note}”
                    </p>
                  )}

                  {rec.book.pitch && (
                    <p className="text-xs text-[#4E453C] leading-relaxed">{rec.book.pitch}</p>
                  )}

                  {isPending && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        disabled={busyId === rec.id}
                        onClick={async () => {
                          setBusyId(rec.id);
                          try {
                            await onAcceptRec(rec);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#2F5D50] hover:bg-[#23473D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        Save to My Books
                      </button>
                      <button
                        disabled={busyId === rec.id}
                        onClick={async () => {
                          setBusyId(rec.id);
                          try {
                            await onDismissRec(rec);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-2 rounded-lg hover:bg-[#EDE6D8] text-[#665B4F] text-xs font-medium cursor-pointer flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Pass
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

          {tab === 'sent' && sent.length === 0 && (
            <div className="text-center py-8 space-y-2">
              <div className="font-editorial text-base font-bold text-[#1C1814]">
                You haven’t sent any recommendations yet
              </div>
              <p className="text-xs text-[#665B4F] max-w-sm mx-auto leading-relaxed">
                Tap <strong>Recommend</strong> on any book in your library or picks to send it to a friend.
              </p>
            </div>
          )}

          {tab === 'sent' &&
            sent.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-[#D8CEBE] bg-[#F5F0E6] p-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-editorial text-sm font-bold text-[#1C1814]">
                    {rec.book.title}{' '}
                    <span className="font-normal text-xs text-[#665B4F]">by {rec.book.author}</span>
                  </div>
                  <div className="text-xs text-[#665B4F]">To: {rec.recipientEmail}</div>
                  {rec.note && (
                    <div className="text-xs italic text-[#3A3128]">“{rec.note}”</div>
                  )}
                </div>
                <span
                  className={`font-tech text-[10px] uppercase px-2 py-0.5 rounded shrink-0 ${
                    rec.status === 'accepted'
                      ? 'bg-[#2F5D50] text-white'
                      : rec.status === 'dismissed'
                        ? 'bg-[#EDE6D8] text-[#665B4F]'
                        : 'bg-[#C2410C]/15 text-[#9A3412]'
                  }`}
                >
                  {rec.status === 'accepted'
                    ? 'Saved by friend'
                    : rec.status === 'dismissed'
                      ? 'Passed'
                      : 'Waiting'}
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   3. SHARED LINK MODAL (When a signed-in user opens ?rec=xxxxxxxx)
   ============================================================================ */
export const SharedLinkModal: React.FC<{
  rec: FriendRec;
  onSaveToShelf: () => void;
  onClose: () => void;
}> = ({ rec, onSaveToShelf, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-md p-5 space-y-4 shadow-[6px_6px_0_#1C1814]">
        <div className="flex items-start justify-between border-b border-[#D8CEBE] pb-3">
          <div>
            <div className="font-tech text-[10px] uppercase tracking-wider text-[#C2410C] font-bold">
              {rec.senderName} Recommended This Book
            </div>
            <h3 className="font-editorial text-2xl font-bold mt-0.5">{rec.book.title}</h3>
            <div className="text-xs text-[#665B4F] mt-0.5">
              By {rec.book.author}
              {rec.book.narrator ? ` · 🎧 ${rec.book.narrator}` : ''}
              {rec.book.duration ? ` · ${rec.book.duration}` : ''}
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {rec.note && (
          <p className="font-editorial italic text-sm text-[#2F2821] bg-[#F5F0E6] rounded-xl p-3 border-l-2 border-[#C2410C]">
            “{rec.note}”
          </p>
        )}

        {rec.book.pitch && (
          <p className="text-xs text-[#4E453C] leading-relaxed">{rec.book.pitch}</p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D8CEBE]">
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-[#665B4F] hover:bg-[#EDE6D8] cursor-pointer"
          >
            Not Now
          </button>
          <button
            onClick={onSaveToShelf}
            className="px-4 py-2 rounded-lg bg-[#2F5D50] hover:bg-[#23473D] text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
          >
            <BookmarkPlus className="w-4 h-4" />
            Save to My Books
          </button>
        </div>
      </div>
    </div>
  );
};
