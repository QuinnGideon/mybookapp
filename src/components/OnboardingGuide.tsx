import React, { useState } from 'react';
import { Radio, Network, Star, X, ArrowRight, Check } from 'lucide-react';

interface OnboardingGuideProps {
  onClose: () => void;
  onJumpToTab?: (tab: 'deck' | 'graph' | 'library') => void;
}

const STEPS = [
  {
    badge: 'STEP 1 OF 3',
    title: 'Pick your next listen in seconds',
    icon: Radio,
    summary:
      'Your recommendations start with Safe Bets—books that closely match what you already love. Slide toward Surprise Me anytime you want something unexpected.',
    bullets: [
      'Tap any book in your list to see why it’s a match, who narrates it, and how long it is.',
      'Filter by Fast-Paced, Twisty & Social, or Small Cast to fit what you’re in the mood for.',
      'Keep “Book 1 & Standalones Only” on so you never accidentally pick up Book 3 of a series.',
    ],
    tab: 'deck' as const,
  },
  {
    badge: 'STEP 2 OF 3',
    title: 'Your movies & shows power your picks',
    icon: Network,
    summary:
      'We loaded the 42 movies, TV shows, and books from your chats. Whenever you tap a recommendation, you’ll see the exact favorites behind it.',
    bullets: [
      'Open My Taste to see how your favorites connect to your top book picks.',
      'Slide any movie or show up or down to give it more—or less—say in your list.',
      'Tap + Add Favorite whenever you finish a great show, movie, or want to mark something “Not for me.”',
    ],
    tab: 'graph' as const,
  },
  {
    badge: 'STEP 3 OF 3',
    title: 'Rate what you finish. Sync anywhere.',
    icon: Star,
    summary:
      'Every time you finish and rate a book, your recommendations get sharper—boosting similar stories and narrators you enjoyed.',
    bullets: [
      'Use My Books to track what you’re listening to, what’s finished, and your separate Work & Nonfiction shelf.',
      'Tap Sync in the top bar and pick one secret phrase to keep your phone and laptop synced automatically.',
      'Tap “Find 4 New Books” anytime to discover fresh audiobooks tailored to your taste, or import your Libby history in Settings.',
    ],
    tab: 'library' as const,
  },
];

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({ onClose, onJumpToTab }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1814]/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-[6px_6px_0_#1C1814] space-y-5">
        {/* Top Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#C2410C] text-white flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <div className="font-tech text-[10px] uppercase tracking-widest text-[#C2410C] font-bold">
                {step.badge}
              </div>
              <h2 className="font-editorial text-xl font-bold text-[#1C1814] leading-tight">
                {step.title}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close guide"
            className="p-1 text-[#665B4F] hover:text-[#1C1814] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3">
          <p className="text-sm text-[#2F2821] leading-relaxed">{step.summary}</p>
          <ul className="space-y-2.5 bg-[#F5F0E6] border border-[#D8CEBE] rounded-xl p-3.5">
            {step.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2.5 text-xs text-[#3A3128] leading-relaxed">
                <span className="font-tech text-[10px] font-bold text-[#C2410C] mt-0.5 shrink-0">
                  {i + 1}.
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Progress Dots & Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-[#D8CEBE]">
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIdx ? 'w-6 bg-[#C2410C]' : 'w-2 bg-[#D4C9B8]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                onClick={() => setStepIdx((s) => s - 1)}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-[#665B4F] hover:bg-[#EDE6D8] cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              onClick={() => {
                if (isLast) {
                  onJumpToTab?.('deck');
                  onClose();
                } else {
                  const next = stepIdx + 1;
                  setStepIdx(next);
                  onJumpToTab?.(STEPS[next].tab);
                }
              }}
              className="px-4 py-2 rounded-lg bg-[#1C1814] hover:bg-[#322B24] text-[#F5F0E6] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Got It
                </>
              ) : (
                <>
                  Next <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
