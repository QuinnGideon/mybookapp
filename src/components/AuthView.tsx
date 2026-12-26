import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, BookOpen, Headphones, Film } from 'lucide-react';
import type { AuthUser } from '../types';
import type { FriendRec } from './RecsModals';
import { AudioPreviewButton } from './AudioPreviewButton';
import { friendlyErrorMessage } from '../utils/friendlyErrors';

interface AuthViewProps {
  onAuthenticated: (user: AuthUser, isNewSignup: boolean) => void;
  sharedRec?: FriendRec | null;
}

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated, sharedRec }) => {
  const [mode, setMode] = useState<'login' | 'signup'>(sharedRec ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If a friend arrives via a share link, default to Create Account
  useEffect(() => {
    if (sharedRec) setMode('signup');
  }, [sharedRec]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password should be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          email: email.trim(),
          password,
          name: name.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not sign in.');
      }
      if (data?.user) {
        onAuthenticated(data.user as AuthUser, mode === 'signup');
      }
    } catch (err) {
      setError(friendlyErrorMessage(err, 'Could not connect right now. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#1C1814] flex items-center justify-center p-4 sm:p-6 subtle-dot-grid">
      <div className="w-full max-w-md space-y-5 py-4">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#1C1814] text-[#F5F0E6] flex items-center justify-center font-editorial font-bold text-2xl shadow-[3px_3px_0_#C2410C]">
            T
          </div>
          <h1 className="font-editorial text-3xl font-bold tracking-tight">TasteShelf</h1>
          <p className="text-sm text-[#4E453C] max-w-sm mx-auto leading-relaxed">
            Smart book recommendations powered by your favorite <strong>movies, TV shows, and books</strong>—whether you read <strong>print, e-books, or audiobooks</strong>.
          </p>
        </div>

        {/* Shared Book Card (immediate value BEFORE signing up!) */}
        {sharedRec && (
          <div className="bg-[#1C1814] text-[#F5F0E6] rounded-2xl p-5 border border-[#1C1814] space-y-3 shadow-[4px_4px_0_#C2410C]">
            <div className="font-tech text-[10px] uppercase tracking-widest text-[#FDE68A] font-bold">
              {sharedRec.senderName} Sent You a Book Recommendation
            </div>

            <div className="flex items-start gap-3.5">
              {sharedRec.book.coverUrl && (
                <img
                  src={sharedRec.book.coverUrl}
                  alt={`${sharedRec.book.title} cover`}
                  className="w-16 h-24 object-cover rounded-lg border border-white/15 shrink-0 bg-white/10"
                />
              )}
              <div className="min-w-0 space-y-1">
                <div className="font-editorial text-xl font-bold leading-snug">
                  {sharedRec.book.title}
                </div>
                <div className="text-xs text-[#C9BEB0]">
                  By {sharedRec.book.author}
                  {sharedRec.book.narrator ? ` · 🎧 ${sharedRec.book.narrator}` : ''}
                  {sharedRec.book.duration ? ` · ${sharedRec.book.duration}` : ''}
                </div>
                {sharedRec.book.previewUrl && (
                  <div className="pt-1">
                    <AudioPreviewButton previewUrl={sharedRec.book.previewUrl} compact dark />
                  </div>
                )}
              </div>
            </div>

            {sharedRec.note && (
              <p className="font-editorial italic text-xs text-[#F5F0E6] bg-white/10 rounded-xl p-3 border-l-2 border-[#C2410C]">
                “{sharedRec.note}” — {sharedRec.senderName}
              </p>
            )}

            {sharedRec.book.pitch && (
              <p className="text-xs text-[#D8CEBE] leading-relaxed">{sharedRec.book.pitch}</p>
            )}
          </div>
        )}

        {/* Clear "What Is This & What Do I Do?" Box */}
        <div className="bg-[#EDE6D8] border border-[#D8CEBE] rounded-2xl p-4 space-y-2.5 text-xs text-[#3A3128]">
          <div className="font-tech text-[10px] uppercase tracking-wider font-bold text-[#9A3412]">
            {sharedRec ? 'What happens next (takes 30 seconds)' : 'How TasteShelf works'}
          </div>
          <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              <strong>Create a free account</strong> below
              {sharedRec ? ` to save “${sharedRec.book.title}” to your list.` : '.'}
            </li>
            <li>
              <strong>Pick your format</strong> (print books, Kindle/e-books, audiobooks, or all of them) and add <strong>2–3 movies, shows, or books</strong> you love.
            </li>
            <li>
              <strong>Get tailored picks</strong> you can dial from <em>Safe Bets</em> to <em>Surprise Me</em>, track what you’ve read, and swap recs with friends.
            </li>
          </ol>
        </div>

        {/* Auth Card */}
        <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl p-6 shadow-[5px_5px_0_#1C1814] space-y-5">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 bg-[#EDE6D8] p-1 rounded-xl border border-[#D8CEBE]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#1C1814] text-[#F5F0E6]'
                  : 'text-[#4E453C] hover:text-[#1C1814]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === 'signup'
                  ? 'bg-[#1C1814] text-[#F5F0E6]'
                  : 'text-[#4E453C] hover:text-[#1C1814]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FEF2F2] border border-[#C2410C]/40 text-xs text-[#9A3412] leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C2410C]" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
                  First Name (Optional)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Quinn"
                  autoComplete="given-name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
                />
              </div>
            )}

            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
              />
            </div>

            <div>
              <label className="block font-tech text-[11px] uppercase text-[#665B4F] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F0E6] border border-[#D4C9B8] text-sm focus:outline-none focus:border-[#1C1814]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-2 mt-1"
            >
              {submitting
                ? mode === 'signup'
                  ? 'Creating Your Account…'
                  : 'Signing In…'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Sign In'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Subtle feature strip */}
          <div className="pt-3 border-t border-[#E6DEC8] flex items-center justify-around text-[11px] text-[#665B4F]">
            <span className="flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-[#2F5D50]" /> Print &amp; E-Books
            </span>
            <span className="flex items-center gap-1">
              <Headphones className="w-3.5 h-3.5 text-[#C2410C]" /> Audiobooks
            </span>
            <span className="flex items-center gap-1">
              <Film className="w-3.5 h-3.5 text-[#B4833E]" /> Movie/TV Taste
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
