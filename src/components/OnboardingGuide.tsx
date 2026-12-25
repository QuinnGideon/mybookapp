import React, { useState } from 'react';
import { Radio, Network, Star, X, ArrowRight, Check } from 'lucide-react';

interface OnboardingGuideProps {
  onClose: () => void;
  onJumpToTab?: (tab: 'deck' | 'graph' | 'library') => void;
}

const STEPS = [
  {
    badge: 'STEP 01 / 03 · LISTENING DECK',
    title: 'Dial In Exploit vs. Explore',
    icon: Radio,
    summary:
      'Your Listening Deck starts at 78% Exploit (safe, high-confidence picks matched to your proven favorites). Slide right toward Explore whenever you want a wildcard or genre leap.',
    bullets: [
      'Tap any audiobook in the Tuned Queue to inspect its Editorial Dossier and Liner-Notes DNA strip.',
      'Use Gear filters (Relentless Pace, Psychological / Social, Small Cast) to match your mood.',
      'Keep Standalone / Book 1 Only toggled on so you never accidentally grab Book 3 at the library.',
    ],
    tab: 'deck' as const,
  },
  {
    badge: 'STEP 02 / 03 · TASTE GRAPH',
    title: 'See & Tune What Pulls Your Queue',
    icon: Network,
    summary:
      'All 42 movies, TV shows, anime, and guardrails from your chats are already loaded as live signals—and they visibly light up when they pull a recommendation in.',
    bullets: [
      'Open Taste Graph to view your cross-media signal map and live Taste DNA bars.',
      'Drag any movie or show’s slider in the Signal Mixer to increase or reduce its pull.',
      'Hit + Add Influence anytime you finish a great show or movie (or want to add a dislike guardrail).',
    ],
    tab: 'graph' as const,
  },
  {
    badge: 'STEP 03 / 03 · LIBRARY, REVIEWS & AI',
    title: 'Rate Listens to Evolve Your Graph',
    icon: Star,
    summary:
      'Finishing and rating a book (4–5★) automatically boosts its traits and narrator in your Taste Graph—making every future pick sharper.',
    bullets: [
      'Use Library & Reviews to track Listening, Queued, Unread Recs, Finished, and your separate Work / Kindle shelf.',
      'Optional: drop a Gemini API key into Settings (gear icon) to unlock Discover 4 New Picks and Paste-to-Import for future chats.',
      'To sync between your phone & laptop: tap the Cloud Sync button in the top bar, pick one secret phrase, and enter that same phrase on your other device—everything auto-syncs from there.',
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
          <ul className="space-y-2 bg-[#F5F0E6] border border-[#D8CEBE] rounded-xl p-3.5">
            {step.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-[#3A3128] leading-relaxed">
                <span className="font-tech text-[10px] font-bold text-[#C2410C] mt-0.5 shrink-0">
                  0{i + 1}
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
                  <Check className="w-3.5 h-3.5" /> Start Exploring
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
