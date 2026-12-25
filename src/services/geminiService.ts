import type { AppSettings, BookItem, InfluenceItem, TasteTrait } from '../types';

const VALID_TRAITS: TasteTrait[] = [
  'strategic-chess',
  'messy-reality',
  'relentless-pace',
  'institutional-rot',
  'unreliable-reality',
  'tragic-utilitarian',
  'sharp-dialogue',
  'historical-depth',
  'small-cast',
  'commanding-narration',
  'competence-craft',
];

function sanitizeTraits(raw: unknown): TasteTrait[] {
  if (!Array.isArray(raw)) return ['strategic-chess', 'messy-reality'];
  const filtered = raw.filter((t): t is TasteTrait => VALID_TRAITS.includes(t as TasteTrait));
  return filtered.length > 0 ? filtered : ['strategic-chess'];
}

async function callGemini(
  prompt: string,
  temperature: number,
  clientApiKey?: string
): Promise<unknown> {
  // Prefer backend /api/ai route (uses Vercel GEMINI_API_KEY automatically on phone & laptop)
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (clientApiKey?.trim()) {
      headers['x-gemini-api-key'] = clientApiKey.trim();
    }
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt, temperature }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = await res.json();
      if (res.ok && payload?.ok) return payload.data;
      // If server explicitly reports missing key and client has no key, throw clear message
      if (payload?.error) throw new Error(payload.error);
    }
  } catch (err) {
    // If clientApiKey is set and /api/ai isn't available (e.g. local Vite dev), fall back to direct call
    if (!clientApiKey?.trim()) {
      throw err instanceof Error ? err : new Error('Could not reach AI service.');
    }
  }

  // Direct fallback for local dev when clientApiKey is provided
  const directRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      clientApiKey!.trim()
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature,
        },
      }),
    }
  );
  if (!directRes.ok) {
    const errText = await directRes.text();
    throw new Error(`Gemini API error (${directRes.status}): ${errText.slice(0, 180)}`);
  }
  const data = await directRes.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned an empty response.');
  return JSON.parse(text);
}

export async function checkServerAiConfigured(): Promise<boolean> {
  try {
    const res = await fetch('/api/ai', { method: 'GET' });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.serverKeyConfigured);
  } catch {
    return false;
  }
}

export async function discoverNewRecommendations(
  apiKey: string,
  books: BookItem[],
  influences: InfluenceItem[],
  settings: AppSettings
): Promise<BookItem[]> {
  const existingTitles = books.map((b) => b.title);
  const topLoved = influences
    .filter((i) => i.sentiment !== 'disliked')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 12)
    .map((i) => `${i.id}: ${i.title} (${i.type}, weight ${i.weight}) — ${i.note}`)
    .join('\n');

  const disliked = influences
    .filter((i) => i.sentiment === 'disliked')
    .map((i) => `${i.title}: ${i.note}`)
    .join('\n');

  const finishedFavs = books
    .filter((b) => b.status === 'finished' && (b.userRating ?? 0) >= 4)
    .map((b) => `${b.title} by ${b.author} (${b.userRating}★) — ${b.userReview ?? ''}`)
    .join('\n');

  const prompt = `You are a precision audiobook curator. Recommend 4 NEW audiobooks tailored to this listener's exact favorites.

CURRENT TUNING:
- Discovery Dial: ${settings.exploreLevel}% (0% = Play It Safe / proven wheelhouse; 100% = Surprise Me / bold genre leaps)
- Style Filter: ${settings.gearFilter}
- Book 1 / Standalone Filter: ${settings.standaloneOrBook1Only ? 'MUST be Standalone or Book 1 only' : 'Any'}
- STRICT COPY RULE: Never use the word "vibe" anywhere.

TOP FAVORITES (use their exact IDs in influenceLinks):
${topLoved}

NOT FOR ME:
${disliked}

RECENT LOVED LISTENS:
${finishedFavs}

DO NOT RECOMMEND ANY OF THESE ALREADY-TRACKED TITLES:
${existingTitles.join(', ')}

Return ONLY a JSON array of 4 objects matching this exact schema:
[
  {
    "title": "Book Title",
    "author": "Author Name",
    "narrator": "Real Audiobook Narrator Name",
    "duration": "11h 20m",
    "durationHours": 11.3,
    "seriesPosition": "Standalone" | "Book 1" | "Book 1 (Works Standalone)",
    "seriesName": "Optional Series #1",
    "gear": "high-velocity" | "psychological" | "epic-strategy",
    "smallCast": true | false,
    "exploreIndex": number (0-100, close to ${settings.exploreLevel}),
    "traits": ["subset of: ${VALID_TRAITS.join(', ')}"],
    "pitch": "2 crisp sentences explaining why this audiobook fits and what makes the narration/pacing stand out.",
    "influenceLinks": [
      { "influenceId": "exact id from TOP FAVORITES", "reason": "short 5-8 word bridge", "strength": 75-96 }
    ]
  }
]`;

  const temperature = settings.exploreLevel > 60 ? 0.85 : 0.45;
  const parsed = await callGemini(prompt, temperature, apiKey);
  if (!Array.isArray(parsed)) throw new Error('Expected JSON array from Gemini.');

  const validInfIds = new Set(influences.map((i) => i.id));
  const today = new Date().toISOString().slice(0, 10);

  return parsed.map((item: Record<string, unknown>, idx: number): BookItem => ({
    id: `bk-ai-${Date.now()}-${idx}`,
    title: String(item.title ?? 'Untitled'),
    author: String(item.author ?? 'Unknown Author'),
    narrator: item.narrator ? String(item.narrator) : 'Unlisted',
    duration: item.duration ? String(item.duration) : '10h 00m',
    durationHours: typeof item.durationHours === 'number' ? item.durationHours : 10,
    format: 'audiobook',
    shelf: 'leisure',
    status: 'recommended',
    seriesPosition:
      item.seriesPosition === 'Book 1' ||
      item.seriesPosition === 'Book 1 (Works Standalone)' ||
      item.seriesPosition === 'Standalone'
        ? item.seriesPosition
        : 'Standalone',
    seriesName: item.seriesName ? String(item.seriesName) : undefined,
    gear:
      item.gear === 'psychological' || item.gear === 'epic-strategy'
        ? item.gear
        : 'high-velocity',
    smallCast: Boolean(item.smallCast),
    exploreIndex:
      typeof item.exploreIndex === 'number'
        ? Math.min(98, Math.max(5, Math.round(item.exploreIndex)))
        : settings.exploreLevel,
    traits: sanitizeTraits(item.traits),
    pitch: String(item.pitch ?? ''),
    influenceLinks: Array.isArray(item.influenceLinks)
      ? item.influenceLinks
          .filter(
            (l: Record<string, unknown>) =>
              typeof l?.influenceId === 'string' && validInfIds.has(l.influenceId)
          )
          .map((l: Record<string, unknown>) => ({
            influenceId: String(l.influenceId),
            reason: String(l.reason ?? 'Shared taste'),
            strength: typeof l.strength === 'number' ? l.strength : 82,
          }))
      : [],
    source: 'ai-generated',
    addedAt: today,
  }));
}

export async function importFromChatText(
  apiKey: string,
  rawText: string
): Promise<{ books: BookItem[]; influences: InfluenceItem[] }> {
  const prompt = `Extract any NEW books/audiobooks and movies/TV shows/anime mentioned in the following pasted chat or notes.
Return ONLY JSON with this exact shape:
{
  "books": [
    {
      "title": "string",
      "author": "string",
      "narrator": "string or empty",
      "duration": "e.g. 11h 00m or empty",
      "status": "recommended" | "finished" | "listening" | "queued" | "skipped",
      "seriesPosition": "Standalone" | "Book 1" | "Book 1 (Works Standalone)" | "Sequel",
      "gear": "high-velocity" | "psychological" | "epic-strategy",
      "exploreIndex": 25,
      "traits": ["subset of: ${VALID_TRAITS.join(', ')}"],
      "pitch": "1-2 concise sentences (never use the word vibe)",
      "userRating": number 1-5 or null,
      "userReview": "string or empty"
    }
  ],
  "influences": [
    {
      "title": "string",
      "type": "movie" | "tv" | "anime",
      "sentiment": "loved" | "liked" | "disliked",
      "weight": 85,
      "traits": ["subset of: ${VALID_TRAITS.join(', ')}"],
      "note": "short reason why it matters"
    }
  ]
}

TEXT TO EXTRACT FROM:
${rawText.slice(0, 14000)}`;

  const parsed = (await callGemini(prompt, 0.2, apiKey)) as {
    books?: Record<string, unknown>[];
    influences?: Record<string, unknown>[];
  };
  const today = new Date().toISOString().slice(0, 10);

  const books: BookItem[] = Array.isArray(parsed?.books)
    ? parsed.books.map((b, i) => ({
        id: `bk-imp-${Date.now()}-${i}`,
        title: String(b.title ?? 'Untitled'),
        author: String(b.author ?? 'Unknown'),
        narrator: b.narrator ? String(b.narrator) : undefined,
        duration: b.duration ? String(b.duration) : undefined,
        format: 'audiobook',
        shelf: 'leisure',
        status:
          b.status === 'finished' ||
          b.status === 'listening' ||
          b.status === 'queued' ||
          b.status === 'skipped'
            ? b.status
            : 'recommended',
        seriesPosition:
          b.seriesPosition === 'Book 1' ||
          b.seriesPosition === 'Book 1 (Works Standalone)' ||
          b.seriesPosition === 'Sequel'
            ? b.seriesPosition
            : 'Standalone',
        gear:
          b.gear === 'psychological' || b.gear === 'epic-strategy'
            ? b.gear
            : 'high-velocity',
        exploreIndex: typeof b.exploreIndex === 'number' ? b.exploreIndex : 30,
        traits: sanitizeTraits(b.traits),
        pitch: String(b.pitch ?? ''),
        influenceLinks: [],
        userRating: typeof b.userRating === 'number' ? b.userRating : undefined,
        userReview: b.userReview ? String(b.userReview) : undefined,
        source: 'llm-chat',
        addedAt: today,
      }))
    : [];

  const influences: InfluenceItem[] = Array.isArray(parsed?.influences)
    ? parsed.influences.map((inf, i) => ({
        id: `inf-imp-${Date.now()}-${i}`,
        title: String(inf.title ?? 'Untitled'),
        type: inf.type === 'tv' || inf.type === 'anime' ? inf.type : 'movie',
        sentiment:
          inf.sentiment === 'disliked' || inf.sentiment === 'liked' ? inf.sentiment : 'loved',
        weight: typeof inf.weight === 'number' ? inf.weight : 85,
        traits: sanitizeTraits(inf.traits),
        note: String(inf.note ?? ''),
      }))
    : [];

  return { books, influences };
}

export async function generateBookSummaries(
  apiKey: string,
  targetBooks: BookItem[]
): Promise<Array<{ id: string; patch: Partial<BookItem> }>> {
  if (targetBooks.length === 0) return [];
  const batch = targetBooks.slice(0, 20);
  const listText = batch
    .map((b) => `- id: "${b.id}" | title: "${b.title}" | author: "${b.author}"`)
    .join('\n');

  const prompt = `For each book below, write a crisp 2-sentence memory-jogger summary (who the protagonist is, the setting, and the central premise/hook—so a reader who finished it recently immediately remembers which book it is, without ruining the final twist). Also include the real audiobook narrator and approximate duration if known, and matching taste traits.
STRICT RULE: Never use the word "vibe".

BOOKS:
${listText}

Return ONLY a JSON array matching this exact schema:
[
  {
    "id": "exact id from input",
    "pitch": "2 crisp sentences summarizing the premise, characters, and central hook.",
    "narrator": "Real audiobook narrator name or empty string",
    "duration": "e.g. 11h 20m or empty string",
    "traits": ["subset of: ${VALID_TRAITS.join(', ')}"]
  }
]`;

  const parsed = await callGemini(prompt, 0.25, apiKey);
  if (!Array.isArray(parsed)) throw new Error('Expected JSON array of summaries.');

  const validIds = new Set(batch.map((b) => b.id));
  const results: Array<{ id: string; patch: Partial<BookItem> }> = [];

  for (const item of parsed as Record<string, unknown>[]) {
    const id = String(item.id ?? '');
    if (!validIds.has(id)) continue;
    const orig = batch.find((b) => b.id === id);
    const pitch = String(item.pitch ?? '').trim();
    if (!pitch) continue;

    const patch: Partial<BookItem> = { pitch };
    if (!orig?.narrator && typeof item.narrator === 'string' && item.narrator.trim()) {
      patch.narrator = item.narrator.trim();
    }
    if (!orig?.duration && typeof item.duration === 'string' && item.duration.trim()) {
      patch.duration = item.duration.trim();
    }
    if (Array.isArray(item.traits) && item.traits.length > 0) {
      patch.traits = sanitizeTraits(item.traits);
    }
    results.push({ id, patch });
  }

  return results;
}
