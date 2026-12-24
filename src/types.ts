export type MediaType = 'audiobook' | 'book' | 'tv' | 'movie' | 'anime';

export type TasteTrait =
  | 'strategic-chess'
  | 'messy-reality'
  | 'relentless-pace'
  | 'institutional-rot'
  | 'unreliable-reality'
  | 'tragic-utilitarian'
  | 'sharp-dialogue'
  | 'historical-depth'
  | 'small-cast'
  | 'commanding-narration'
  | 'competence-craft';

export const TRAIT_LABELS: Record<TasteTrait, string> = {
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

export interface BookItem {
  id: string;
  title: string;
  author: string;
  narrator?: string;
  duration?: string;
  durationHours?: number;
  format: 'audiobook' | 'kindle' | 'print';
  shelf: 'leisure' | 'work';
  status: BookStatus;
  seriesPosition: SeriesPosition;
  seriesName?: string;
  gear: BookGear;
  smallCast?: boolean;
  exploreIndex: number; // 0 = pure exploit, 100 = wildcard explore
  traits: TasteTrait[];
  pitch: string;
  influenceLinks: InfluenceLink[];
  userRating?: number; // 1 - 5
  userReview?: string;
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
  dialFitScore: number; // Combined score tuned to current Exploit/Explore dial
  attributions: ComputedSourceAttribution[];
  isWildcard: boolean;
}

export interface AppSettings {
  exploreLevel: number; // 0 - 100 (default 22 = 78% Exploit / 22% Explore)
  standaloneOrBook1Only: boolean;
  gearFilter: 'all' | 'high-velocity' | 'psychological' | 'small-cast';
  geminiApiKey: string;
}
