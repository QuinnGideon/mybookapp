export type MediaType = 'audiobook' | 'book' | 'tv' | 'movie' | 'anime';

export type TasteTrait = string;

export type ReadingFormat = 'audiobooks' | 'books' | 'both';

export const TRAIT_LABELS: Record<string, string> = {
  'strategic-chess': '4D Chess & Strategy',
  'messy-reality': 'Consequence & Messy Reality',
  'relentless-pace': 'Relentless Pace',
  'institutional-rot': 'Systemic & Institutional Rot',
  'unreliable-reality': 'Unreliable Reality',
  'tragic-utilitarian': 'Ruthless Conviction',
  'sharp-dialogue': 'Razor Dialogue',
  'historical-depth': 'Real History & Social Edge',
  'small-cast': 'Intimate / Small Cast',
  'commanding-narration': 'Commanding Narration',
  'competence-craft': 'Competence & Tradecraft',
};

export function getTraitLabel(trait: string, customTraits?: Record<string, string>): string {
  if (customTraits && customTraits[trait]) return customTraits[trait];
  if (TRAIT_LABELS[trait]) return TRAIT_LABELS[trait];
  return trait
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface InfluenceItem {
  id: string;
  title: string;
  type: MediaType;
  sentiment: 'loved' | 'liked' | 'disliked';
  weight: number; // 0 - 100
  traits: TasteTrait[];
  note: string;
}

export type BookStatus = 'listening' | 'queued' | 'recommended' | 'finished' | 'skipped';
export type BookGear = 'high-velocity' | 'psychological' | 'epic-strategy' | 'practical';
export type SeriesPosition =
  | 'Standalone'
  | 'Book 1'
  | 'Book 1 (Works Standalone)'
  | 'Sequel'
  | 'Mid-Series';

export interface InfluenceLink {
  influenceId: string;
  reason: string;
  strength: number; // 1 - 100 base link strength
}

export interface TasteMirror {
  summary: string;
  updatedAt: string;
  finishedCount: number;
}

export interface BookItem {
  id: string;
  title: string;
  author: string;
  narrator?: string;
  duration?: string;
  durationHours?: number;
  pageCount?: number;
  coverUrl?: string;
  previewUrl?: string;
  mediaChecked?: boolean;
  format: 'audiobook' | 'kindle' | 'print';
  shelf: 'leisure' | 'work';
  status: BookStatus;
  seriesPosition: SeriesPosition;
  seriesName?: string;
  gear: BookGear;
  smallCast?: boolean;
  exploreIndex: number; // 0 = pure safe bet, 100 = wildcard surprise
  traits: TasteTrait[];
  pitch: string;
  influenceLinks: InfluenceLink[];
  userRating?: number; // 1 - 5
  userReview?: string;
  reactionTags?: string[];
  source: 'gemini-chat' | 'llm-chat' | 'manual' | 'ai-generated';
  addedAt: string;
}

export interface ComputedSourceAttribution {
  id: string;
  title: string;
  type: MediaType;
  pct: number;
  reason: string;
  isBookAnchor?: boolean;
}

export interface RankedBook {
  book: BookItem;
  matchScore: number; // 0 - 99
  dialFitScore: number;
  attributions: ComputedSourceAttribution[];
  isWildcard: boolean;
}

export interface AppSettings {
  exploreLevel: number; // 0 - 100 (default 22 = 78% familiar / 22% fresh)
  standaloneOrBook1Only: boolean;
  gearFilter: 'all' | 'high-velocity' | 'psychological' | 'small-cast';
  readingFormat: ReadingFormat;
  geminiApiKey: string;
}
