export interface BookMediaInfo {
  coverUrl: string | null;
  previewUrl: string | null;
}

const inFlight = new Map<string, Promise<BookMediaInfo>>();
const memCache = new Map<string, BookMediaInfo>();

/**
 * Fetches real book cover art & 30-90s audiobook narrator preview URL from /api/media
 * (backed by Apple iTunes Search API + Open Library fallback, cached at Vercel Edge).
 */
export async function fetchBookMedia(title: string, author?: string): Promise<BookMediaInfo> {
  const key = `${title.toLowerCase().trim()}::${(author ?? '').toLowerCase().trim()}`;
  const cached = memCache.get(key);
  if (cached) return cached;

  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const params = new URLSearchParams({ title });
      if (author) params.set('author', author);
      const res = await fetch(`/api/media?${params.toString()}`);
      if (!res.ok) return { coverUrl: null, previewUrl: null };
      const data = (await res.json()) as Partial<BookMediaInfo>;
      const result: BookMediaInfo = {
        coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : null,
        previewUrl: typeof data.previewUrl === 'string' ? data.previewUrl : null,
      };
      memCache.set(key, result);
      return result;
    } catch {
      return { coverUrl: null, previewUrl: null };
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}
