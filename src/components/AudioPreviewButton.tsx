import React, { useEffect, useState } from 'react';
import { Volume2, Pause } from 'lucide-react';

// Shared singleton audio element so only one audiobook preview plays at a time
let sharedAudio: HTMLAudioElement | null = null;
let activePreviewUrl: string | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function stopAudioPreview() {
  if (sharedAudio && !sharedAudio.paused) {
    sharedAudio.pause();
  }
  activePreviewUrl = null;
  notifyListeners();
}

function getAudio(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.addEventListener('ended', () => {
      activePreviewUrl = null;
      notifyListeners();
    });
    sharedAudio.addEventListener('pause', () => notifyListeners());
    sharedAudio.addEventListener('play', () => notifyListeners());
    sharedAudio.addEventListener('timeupdate', () => notifyListeners());
  }
  return sharedAudio;
}

export const AudioPreviewButton: React.FC<{
  previewUrl?: string;
  compact?: boolean;
  dark?: boolean;
}> = ({ previewUrl, compact = false, dark = false }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const cb = () => setTick((t) => t + 1);
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  }, []);

  if (!previewUrl) return null;

  const audio = sharedAudio;
  const isThisPlaying =
    Boolean(audio) && activePreviewUrl === previewUrl && !audio!.paused && !audio!.ended;
  const progress =
    isThisPlaying && audio && audio.duration > 0
      ? Math.min(100, Math.round((audio.currentTime / audio.duration) * 100))
      : 0;

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = getAudio();
    if (activePreviewUrl === previewUrl && !el.paused) {
      el.pause();
      return;
    }
    if (activePreviewUrl !== previewUrl) {
      el.pause();
      el.src = previewUrl;
      activePreviewUrl = previewUrl;
    }
    el.play().catch(() => {
      activePreviewUrl = null;
      notifyListeners();
    });
  };

  return (
    <button
      type="button"
      onClick={togglePlay}
      className={`relative overflow-hidden rounded-lg font-semibold transition cursor-pointer inline-flex items-center gap-1.5 border ${
        compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
      } ${
        isThisPlaying
          ? 'bg-[#C2410C] text-white border-[#C2410C]'
          : dark
            ? 'bg-white/10 hover:bg-white/20 text-[#F5F0E6] border-white/15'
            : 'bg-[#F5F0E6] hover:bg-[#EDE6D8] text-[#1C1814] border-[#D4C9B8]'
      }`}
    >
      {isThisPlaying && (
        <span
          className="absolute inset-y-0 left-0 bg-white/20 pointer-events-none transition-all duration-150"
          style={{ width: `${progress}%` }}
        />
      )}
      <span className="relative flex items-center gap-1.5">
        {isThisPlaying ? (
          <>
            <Pause className="w-3.5 h-3.5 fill-current" />
            Pause Sample
          </>
        ) : (
          <>
            <Volume2 className="w-3.5 h-3.5 text-[#C2410C]" />
            Play Sample
          </>
        )}
      </span>
    </button>
  );
};
