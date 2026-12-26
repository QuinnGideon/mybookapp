interface VercelRequest {
  query: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface ItunesResult {
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Cache at Vercel Edge CDN for 7 days so repeated lookups are instant and free
  res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=86400');

  const titleParam = req.query.title;
  const authorParam = req.query.author;
  const title = (Array.isArray(titleParam) ? titleParam[0] : titleParam)?.trim() ?? '';
  const author = (Array.isArray(authorParam) ? authorParam[0] : authorParam)?.trim() ?? '';

  if (!title) {
    return res.status(400).json({ error: 'Missing title' });
  }

  const cleanTitle = title.replace(/\([^)]*\)/g, '').trim();
  const query = author ? `${cleanTitle} ${author}` : cleanTitle;
  const normTitle = normalize(cleanTitle);

  let coverUrl: string | null = null;
  let previewUrl: string | null = null;

  // 1. Try Apple iTunes Search API (audiobooks -> crisp 600x600 cover + free M4A narrator preview!)
  try {
    const itunesRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=audiobook&limit=5`
    );
    if (itunesRes.ok) {
      const data = (await itunesRes.json()) as { results?: ItunesResult[] };
      const results = Array.isArray(data.results) ? data.results : [];

      // Prefer best title match with a previewUrl
      const scored = results
        .map((r) => {
          const rTitle = normalize(r.collectionName ?? '');
          let score = 0;
          if (rTitle === normTitle) score += 100;
          else if (rTitle.includes(normTitle) || normTitle.includes(rTitle)) score += 60;
          if (r.previewUrl) score += 25;
          if (r.artworkUrl100) score += 10;
          return { r, score };
        })
        .sort((a, b) => b.score - a.score);

      const best = scored[0]?.r;
      if (best && scored[0].score >= 30) {
        if (best.artworkUrl100) {
          coverUrl = best.artworkUrl100.replace('100x100bb', '600x600bb').replace('100x100', '600x600');
        }
        if (best.previewUrl) {
          previewUrl = best.previewUrl;
        }
      }
    }
  } catch {
    // fall through to Open Library cover lookup
  }

  // 2. Fallback to Open Library for print-only books missing a cover
  if (!coverUrl) {
    try {
      const olRes = await fetch(
        `https://openlibrary.org/search.json?title=${encodeURIComponent(cleanTitle)}${
          author ? `&author=${encodeURIComponent(author)}` : ''
        }&limit=3&fields=cover_i,title`
      );
      if (olRes.ok) {
        const olData = (await olRes.json()) as { docs?: Array<{ cover_i?: number }> };
        const coverId = olData.docs?.find((d) => typeof d.cover_i === 'number')?.cover_i;
        if (coverId) {
          coverUrl = `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`;
        }
      }
    } catch {
      // ignore
    }
  }

  return res.status(200).json({ coverUrl, previewUrl });
}
