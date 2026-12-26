import { useEffect, useState, useCallback } from 'react';
import { SEED_BOOKS, SEED_INFLUENCES } from '../data/seedData';
import {
  TRAIT_LABELS,
  type AppSettings,
  type BookItem,
  type BookStatus,
  type InfluenceItem,
  type TasteMirror,
} from '../types';

const STORAGE_KEY = 'foliofreq_state_v2';
const LEGACY_KEY = 'foliofreq_state_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  exploreLevel: 22,
  standaloneOrBook1Only: true,
  gearFilter: 'all',
  readingFormat: 'audiobooks',
  geminiApiKey: '',
};

export interface PersistedState {
  books: BookItem[];
  influences: InfluenceItem[];
  customTraits: Record<string, string>;
  tasteMirror?: TasteMirror | null;
  settings: AppSettings;
}

export function detectExistingLocalLibrary(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY));
  } catch {
    return false;
  }
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      let legacyApiKey = '';
      try {
        const legacy = localStorage.getItem(LEGACY_KEY);
        if (legacy) {
          const parsedLegacy = JSON.parse(legacy) as Partial<PersistedState>;
          legacyApiKey = parsedLegacy.settings?.geminiApiKey ?? '';
        }
      } catch {
        // ignore
      }
      // Fresh browsers start blank; existing devices keep their local library
      return {
        books: [],
        influences: [],
        customTraits: {},
        settings: { ...DEFAULT_SETTINGS, geminiApiKey: legacyApiKey },
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      books: Array.isArray(parsed.books) ? parsed.books : [],
      influences: Array.isArray(parsed.influences) ? parsed.influences : [],
      customTraits:
        parsed.customTraits && Object.keys(parsed.customTraits).length > 0
          ? parsed.customTraits
          : { ...TRAIT_LABELS },
      tasteMirror: parsed.tasteMirror ?? null,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return {
      books: [],
      influences: [],
      customTraits: {},
      settings: DEFAULT_SETTINGS,
    };
  }
}

export function useTasteStore() {
  const [hasExistingLocalLibrary] = useState<boolean>(detectExistingLocalLibrary);
  const [state, setState] = useState<PersistedState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const updateBookStatus = useCallback(
    (
      id: string,
      status: BookStatus,
      extra?: { userRating?: number; userReview?: string; reactionTags?: string[] }
    ) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) =>
          b.id === id
            ? {
                ...b,
                status,
                ...(extra?.userRating !== undefined ? { userRating: extra.userRating } : {}),
                ...(extra?.userReview !== undefined ? { userReview: extra.userReview } : {}),
                ...(extra?.reactionTags !== undefined ? { reactionTags: extra.reactionTags } : {}),
              }
            : b
        ),
      }));
    },
    []
  );

  const updateBookReview = useCallback(
    (id: string, userRating: number, userReview: string, reactionTags?: string[]) => {
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) =>
          b.id === id
            ? {
                ...b,
                userRating,
                userReview,
                ...(reactionTags !== undefined ? { reactionTags } : {}),
              }
            : b
        ),
      }));
    },
    []
  );

  const setTasteMirror = useCallback((mirror: TasteMirror | null) => {
    setState((prev) => ({
      ...prev,
      tasteMirror: mirror,
    }));
  }, []);

  const updateBooksBatch = useCallback(
    (patches: Array<{ id: string; patch: Partial<BookItem> }>) => {
      if (patches.length === 0) return;
      const patchMap = new Map(patches.map((p) => [p.id, p.patch]));
      setState((prev) => ({
        ...prev,
        books: prev.books.map((b) => {
          const p = patchMap.get(b.id);
          return p ? { ...b, ...p } : b;
        }),
      }));
    },
    []
  );

  const addBooks = useCallback((newBooks: BookItem[]) => {
    setState((prev) => {
      const existingTitles = new Set(prev.books.map((b) => b.title.toLowerCase().trim()));
      const deduped = newBooks.filter((b) => !existingTitles.has(b.title.toLowerCase().trim()));
      return {
        ...prev,
        books: [...deduped, ...prev.books],
      };
    });
  }, []);

  const addInfluence = useCallback((inf: InfluenceItem) => {
    setState((prev) => ({
      ...prev,
      influences: [inf, ...prev.influences],
    }));
  }, []);

  const updateInfluenceWeight = useCallback((id: string, weight: number) => {
    setState((prev) => ({
      ...prev,
      influences: prev.influences.map((i) => (i.id === id ? { ...i, weight } : i)),
    }));
  }, []);

  const removeInfluence = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      influences: prev.influences.filter((i) => i.id !== id),
    }));
  }, []);

  const replaceAllState = useCallback((next: Partial<PersistedState>) => {
    setState((prev) => ({
      books: Array.isArray(next.books) ? next.books : prev.books,
      influences: Array.isArray(next.influences) ? next.influences : prev.influences,
      customTraits:
        next.customTraits && Object.keys(next.customTraits).length > 0
          ? next.customTraits
          : prev.customTraits,
      tasteMirror: next.tasteMirror !== undefined ? next.tasteMirror : prev.tasteMirror,
      settings: {
        ...DEFAULT_SETTINGS,
        ...prev.settings,
        ...(next.settings ?? {}),
        geminiApiKey: prev.settings.geminiApiKey,
      },
    }));
  }, []);

  const exportBackup = useCallback(() => {
    const safeExport = {
      ...state,
      settings: { ...state.settings, geminiApiKey: '' },
    };
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tasteshelf-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [state]);

  const importBackup = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<PersistedState>;
      if (!Array.isArray(parsed.books) || !Array.isArray(parsed.influences)) {
        return { ok: false, error: 'Backup JSON must include books and influences arrays.' };
      }
      setState((prev) => ({
        books: parsed.books!,
        influences: parsed.influences!,
        customTraits:
          parsed.customTraits && Object.keys(parsed.customTraits).length > 0
            ? parsed.customTraits
            : prev.customTraits,
        settings: {
          ...DEFAULT_SETTINGS,
          ...prev.settings,
          ...(parsed.settings ?? {}),
          geminiApiKey: prev.settings.geminiApiKey,
        },
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid JSON file.' };
    }
  }, []);

  const resetToSeed = useCallback(() => {
    setState((prev) => ({
      books: SEED_BOOKS,
      influences: SEED_INFLUENCES,
      customTraits: { ...TRAIT_LABELS },
      settings: { ...DEFAULT_SETTINGS, geminiApiKey: prev.settings.geminiApiKey },
    }));
  }, []);

  return {
    books: state.books,
    influences: state.influences,
    customTraits: state.customTraits,
    tasteMirror: state.tasteMirror ?? null,
    settings: state.settings,
    hasExistingLocalLibrary,
    updateSettings,
    updateBookStatus,
    updateBookReview,
    updateBooksBatch,
    setTasteMirror,
    addBooks,
    addInfluence,
    updateInfluenceWeight,
    removeInfluence,
    replaceAllState,
    exportBackup,
    importBackup,
    resetToSeed,
  };
}
