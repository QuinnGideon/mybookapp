import type {
  AppSettings,
  BookItem,
  InfluenceItem,
  MediaType,
  ReadingFormat,
  TasteTrait,
} from '../types';

export interface AiQuotaInfo {
  serverKeyConfigured: boolean;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
}

function sanitizeTraits(raw: unknown, allowedKeys: string[]): TasteTrait[] {
  const validSet = new Set(allowedKeys);
  if (!Array.isArray(raw)) return allowedKeys.slice(0, 2);
  const filtered = raw
    .map((t) => String(t).trim())
    .filter((t) => t.length > 0 && (validSet.size === 0 || validSet.has(t)));
  return filtered.length > 0 ? filtered : allowedKeys.slice(0, 2);
}

async function callGemini(
  prompt: string,
  temperature: number,
  clientApiKey?: string
): Promise<{ data: unknown; quota?: { dailyLimit: number; usedToday: number; remainingToday: number } }> {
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
      if (res.ok && payload?.ok) {
        return {
          data: payload.data,
          quota:
            typeof payload.remainingToday === 'number'
              ? {
                  dailyLimit: payload.dailyLimit ?? 10,
                  usedToday: payload.usedToday ?? 0,
                  remainingToday: payload.remainingToday,
                }
              : undefined,
        };
      }
      if (payload?.error) throw new Error(payload.error);
    }
  } catch (err) {
    if (!clientApiKey?.trim()) {
      throw err instanceof Error ? err : new Error('Could not reach AI service.');
    }
  }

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
  return { data: JSON.parse(text) };
}

export async function getAiQuota(): Promise<AiQuotaInfo> {
  try {
    const res = await fetch('/api/ai', { method: 'GET' });
    if (!res.ok) {
      return { serverKeyConfigured: false, dailyLimit: 10, usedToday: 0, remainingToday: 10 };
    }
    const data = await res.json();
    return {
      serverKeyConfigured: Boolean(data?.serverKeyConfigured),
      dailyLimit: typeof data?.dailyLimit === 'number' ? data.dailyLimit : 10,
      usedToday: typeof data?.usedToday === 'number' ? data.usedToday : 0,
      remainingToday: typeof data?.remainingToday === 'number' ? data.remainingToday : 10,
    };
  } catch {
    return { serverKeyConfigured: false, dailyLimit: 10, usedToday: 0, remainingToday: 10 };
  }
}

export async function checkServerAiConfigured(): Promise<boolean> {
  const q = await getAiQuota();
  return q.serverKeyConfigured;
}

/**
 * Brand-new user 30-second onboarding: turns 3-6 favorite movies/shows/books (+ optional dislikes)
 * into 6-8 custom Taste Themes, structured influences, and 8 starter book/audiobook picks across
 * Safe Bets -> A Little Different -> Surprise Me.
 */
export async function generateStarterProfile(
  apiKey: string,
  readingFormat: ReadingFormat,
  favorites: Array<{ title: string; type: MediaType; note?: string }>,
  dislikes: string[]
): Promise<{
  customTraits: Record<string, string>;
  influences: InfluenceItem[];
  books: BookItem[];
}> {
  const favLines = favorites
    .map((f, i) => `${i + 1}. "${f.title}" (${f.type})${f.note ? ` — ${f.note}` : ''}`)
    .join('\n');
  const dislikeLines = dislikes.length > 0 ? dislikes.join(', ') : 'None specified';

  const formatGuidance =
    readingFormat === 'audiobooks'
      ? 'Prefer standout audiobooks with great narrators and include real narrator names and approximate audio durations (e.g. "11h 15m").'
      : readingFormat === 'books'
        ? 'Recommend great print/Kindle books and include approximate pageCount (e.g. 340).'
        : 'Recommend great books that work well in print/Kindle or audio—include narrator/duration and approximate pageCount.';

  const prompt = `You are a thoughtful book curator building a brand-new personalized Taste Profile from a reader's favorite movies, shows, and books.

READER FORMAT PREFERENCE: ${readingFormat}
${formatGuidance}
STRICT RULE: Never use the word "vibe" anywhere.

THEIR FAVORITES:
${favLines}

NOT FOR THEM:
${dislikeLines}

Return ONLY a JSON object with this exact shape:
{
  "customTraits": [
    { "id": "slug-id", "label": "Short 2-4 word theme name" }
  ],
  "influences": [
    {
      "id": "inf-1",
      "title": "Exact title from THEIR FAVORITES",
      "type": "movie" | "tv" | "anime" | "book" | "audiobook",
      "sentiment": "loved",
      "weight": 92,
      "traits": ["2-3 slug-ids from customTraits"],
      "note": "1 crisp sentence explaining what draws this reader to it."
    }
  ],
  "books": [
    {
      "title": "Real Book Title",
      "author": "Author Name",
      "narrator": "Real Audiobook Narrator or empty string",
      "duration": "e.g. 10h 30m or empty string",
      "pageCount": 320,
      "seriesPosition": "Standalone" | "Book 1" | "Book 1 (Works Standalone)",
      "gear": "high-velocity" | "psychological" | "epic-strategy",
      "smallCast": true | false,
      "exploreIndex": number (include 3 Safe Bets at 12-25, 3 Fresh Angles at 42-58, and 2 Wildcard Surprises at 75-88),
      "traits": ["2-3 slug-ids from customTraits"],
      "pitch": "2 crisp spoiler-free sentences summarizing the premise and why it matches.",
      "influenceLinks": [
        { "influenceId": "exact id from influences above", "reason": "short 5-8 word bridge", "strength": 80-95 }
      ]
    }
  ]
}

Requirements:
- Create 6 to 8 customTraits tailored genuinely to THIS reader's taste (any genre: romance, sci-fi, nonfiction, cozy, thriller, literary, etc.).
- Include all of THEIR FAVORITES in influences (with ids inf-1, inf-2, ...).
- Recommend 8 real, acclaimed books (do not repeat any book already in THEIR FAVORITES).`;

  const { data } = await callGemini(prompt, 0.55, apiKey);
  const parsed = data as {
    customTraits?: Array<{ id?: string; label?: string }>;
    influences?: Array<Record<string, unknown>>;
    books?: Array<Record<string, unknown>>;
  };

  const customTraits: Record<string, string> = {};
  if (Array.isArray(parsed?.customTraits)) {
    for (const t of parsed.customTraits) {
      const id = String(t?.id ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
      const label = String(t?.label ?? '').trim();
      if (id && label) customTraits[id] = label;
    }
  }
  const traitKeys = Object.keys(customTraits);
  if (traitKeys.length === 0) {
    customTraits['compelling-story'] = 'Compelling Storytelling';
    customTraits['rich-characters'] = 'Memorable Characters';
    traitKeys.push('compelling-story', 'rich-characters');
  }

  const influences: InfluenceItem[] = Array.isArray(parsed?.influences)
    ? parsed.influences.map((inf, idx) => ({
        id: String(inf.id || `inf-${idx + 1}`),
        title: String(inf.title ?? favorites[idx]?.title ?? 'Favorite'),
        type:
          inf.type === 'tv' ||
          inf.type === 'movie' ||
          inf.type === 'anime' ||
          inf.type === 'book' ||
          inf.type === 'audiobook'
            ? inf.type
            : favorites[idx]?.type ?? 'movie',
        sentiment: 'loved',
        weight: typeof inf.weight === 'number' ? inf.weight : 92,
        traits: sanitizeTraits(inf.traits, traitKeys),
        note: String(inf.note ?? 'Added during setup.'),
      }))
    : [];

  // Add dislikes as guardrails
  dislikes.forEach((d, idx) => {
    const clean = d.trim();
    if (!clean) return;
    influences.push({
      id: `inf-dislike-${idx + 1}`,
      title: clean,
      type: 'book',
      sentiment: 'disliked',
      weight: 85,
      traits: [],
      note: 'Marked as Not For Me during setup.',
    });
  });

  const validInfIds = new Set(influences.map((i) => i.id));
  const today = new Date().toISOString().slice(0, 10);
  const defaultBookFormat = readingFormat === 'books' ? 'kindle' : 'audiobook';

  const books: BookItem[] = Array.isArray(parsed?.books)
    ? parsed.books.map((item, idx) => ({
        id: `bk-start-${Date.now()}-${idx}`,
        title: String(item.title ?? 'Untitled'),
        author: String(item.author ?? 'Unknown Author'),
        narrator: item.narrator ? String(item.narrator) : undefined,
        duration: item.duration ? String(item.duration) : undefined,
        pageCount: typeof item.pageCount === 'number' ? item.pageCount : undefined,
        format: defaultBookFormat,
        shelf: 'leisure',
        status: 'recommended',
        seriesPosition:
          item.seriesPosition === 'Book 1' ||
          item.seriesPosition === 'Book 1 (Works Standalone)' ||
          item.seriesPosition === 'Standalone'
            ? item.seriesPosition
            : 'Standalone',
        gear:
          item.gear === 'psychological' || item.gear === 'epic-strategy'
            ? item.gear
            : 'high-velocity',
        smallCast: Boolean(item.smallCast),
        exploreIndex:
          typeof item.exploreIndex === 'number'
            ? Math.min(95, Math.max(8, Math.round(item.exploreIndex)))
            : 25,
        traits: sanitizeTraits(item.traits, traitKeys),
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
                strength: typeof l.strength === 'number' ? l.strength : 85,
              }))
          : [],
        source: 'ai-generated',
        addedAt: today,
      }))
    : [];

  return { customTraits, influences, books };
}

export async function discoverNewRecommendations(
  apiKey: string,
  books: BookItem[],
  influences: InfluenceItem[],
  settings: AppSettings,
  customTraits: Record<string, string>
): Promise<{ books: BookItem[]; remainingToday?: number }> {
  const traitKeys = Object.keys(customTraits);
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

  const formatNote =
    settings.readingFormat === 'audiobooks'
      ? 'Focus on great audiobooks with strong narrators (include narrator and duration).'
      : settings.readingFormat === 'books'
        ? 'Focus on great print/Kindle books (include approximate pageCount).'
        : 'Recommend great books (include narrator/duration and approximate pageCount).';

  const prompt = `You are a precision book curator. Recommend 4 NEW books tailored to this reader's exact favorites.

CURRENT TUNING:
- Format: ${settings.readingFormat} (${formatNote})
- Discovery Dial: ${settings.exploreLevel}% (0% = Play It Safe / proven wheelhouse; 100% = Surprise Me / bold genre leaps)
- Style Filter: ${settings.gearFilter}
- Book 1 / Standalone Filter: ${settings.standaloneOrBook1Only ? 'MUST be Standalone or Book 1 only' : 'Any'}
- STRICT COPY RULE: Never use the word "vibe" anywhere.

TOP FAVORITES (use their exact IDs in influenceLinks):
${topLoved}

NOT FOR THEM:
${disliked || 'None'}

RECENT LOVED BOOKS:
${finishedFavs || 'None yet'}

DO NOT RECOMMEND ANY OF THESE ALREADY-TRACKED TITLES:
${existingTitles.join(', ')}

Return ONLY a JSON array of 4 objects matching this exact schema:
[
  {
    "title": "Book Title",
    "author": "Author Name",
    "narrator": "Real Audiobook Narrator Name or empty string",
    "duration": "11h 20m or empty string",
    "durationHours": 11.3,
    "pageCount": 340,
    "seriesPosition": "Standalone" | "Book 1" | "Book 1 (Works Standalone)",
    "seriesName": "Optional Series #1",
    "gear": "high-velocity" | "psychological" | "epic-strategy",
    "smallCast": true | false,
    "exploreIndex": number (0-100, close to ${settings.exploreLevel}),
    "traits": ["subset of: ${traitKeys.join(', ')}"],
    "pitch": "2 crisp sentences explaining the premise and why it matches.",
    "influenceLinks": [
      { "influenceId": "exact id from TOP FAVORITES", "reason": "short 5-8 word bridge", "strength": 75-96 }
    ]
  }
]`;

  const temperature = settings.exploreLevel > 60 ? 0.85 : 0.45;
  const { data: parsed, quota } = await callGemini(prompt, temperature, apiKey);
  if (!Array.isArray(parsed)) throw new Error('Expected JSON array from Gemini.');

  const validInfIds = new Set(influences.map((i) => i.id));
  const today = new Date().toISOString().slice(0, 10);
  const defaultFormat = settings.readingFormat === 'books' ? 'kindle' : 'audiobook';

  const newBooks = parsed.map((item: Record<string, unknown>, idx: number): BookItem => ({
    id: `bk-ai-${Date.now()}-${idx}`,
    title: String(item.title ?? 'Untitled'),
    author: String(item.author ?? 'Unknown Author'),
    narrator: item.narrator ? String(item.narrator) : undefined,
    duration: item.duration ? String(item.duration) : undefined,
    durationHours: typeof item.durationHours === 'number' ? item.durationHours : undefined,
    pageCount: typeof item.pageCount === 'number' ? item.pageCount : undefined,
    format: defaultFormat,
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
    traits: sanitizeTraits(item.traits, traitKeys),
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

  return { books: newBooks, remainingToday: quota?.remainingToday };
}

export async function importFromChatText(
  apiKey: string,
  rawText: string,
  customTraits: Record<string, string>
): Promise<{ books: BookItem[]; influences: InfluenceItem[]; remainingToday?: number }> {
  const traitKeys = Object.keys(customTraits);
  const prompt = `Extract any NEW books/audiobooks and movies/TV shows/anime mentioned in the following pasted chat or notes.
Return ONLY JSON with this exact shape:
{
  "books": [
    {
      "title": "string",
      "author": "string",
      "narrator": "string or empty",
      "duration": "e.g. 11h 00m or empty",
      "pageCount": 320,
      "status": "recommended" | "finished" | "listening" | "queued" | "skipped",
      "seriesPosition": "Standalone" | "Book 1" | "Book 1 (Works Standalone)" | "Sequel",
      "gear": "high-velocity" | "psychological" | "epic-strategy",
      "exploreIndex": 25,
      "traits": ["subset of: ${traitKeys.join(', ')}"],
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
      "traits": ["subset of: ${traitKeys.join(', ')}"],
      "note": "short reason why it matters"
    }
  ]
}

TEXT TO EXTRACT FROM:
${rawText.slice(0, 14000)}`;

  const { data, quota } = await callGemini(prompt, 0.2, apiKey);
  const parsed = data as {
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
        pageCount: typeof b.pageCount === 'number' ? b.pageCount : undefined,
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
        traits: sanitizeTraits(b.traits, traitKeys),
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
        traits: sanitizeTraits(inf.traits, traitKeys),
        note: String(inf.note ?? ''),
      }))
    : [];

  return { books, influences, remainingToday: quota?.remainingToday };
}

export async function generateBookSummaries(
  apiKey: string,
  targetBooks: BookItem[],
  customTraits: Record<string, string>
): Promise<{ patches: Array<{ id: string; patch: Partial<BookItem> }>; remainingToday?: number }> {
  if (targetBooks.length === 0) return { patches: [] };
  const traitKeys = Object.keys(customTraits);
  const batch = targetBooks.slice(0, 20);
  const listText = batch
    .map((b) => `- id: "${b.id}" | title: "${b.title}" | author: "${b.author}"`)
    .join('\n');

  const prompt = `For each book below, write a crisp 2-sentence memory-jogger summary (who the protagonist is, the setting, and the central premise/hook—so a reader who finished it recently immediately remembers which book it is, without ruining the final twist). Also include the real audiobook narrator, approximate duration, and approximate pageCount if known, plus matching taste traits.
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
    "pageCount": 320,
    "traits": ["subset of: ${traitKeys.join(', ')}"]
  }
]`;

  const { data: parsed, quota } = await callGemini(prompt, 0.25, apiKey);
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
    if (!orig?.pageCount && typeof item.pageCount === 'number' && item.pageCount > 0) {
      patch.pageCount = item.pageCount;
    }
    if (Array.isArray(item.traits) && item.traits.length > 0) {
      patch.traits = sanitizeTraits(item.traits, traitKeys);
    }
    results.push({ id, patch });
  }

  return { patches: results, remainingToday: quota?.remainingToday };
}

export async function generateTasteMirror(
  apiKey: string,
  books: BookItem[],
  influences: InfluenceItem[],
  customTraits: Record<string, string>
): Promise<{ summary: string; remainingToday?: number }> {
  const topLoved = influences
    .filter((i) => i.sentiment !== 'disliked')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 14)
    .map((i) => `${i.title} (${i.type}) — ${i.note}`)
    .join('\n');

  const disliked = influences
    .filter((i) => i.sentiment === 'disliked')
    .map((i) => `${i.title} — ${i.note}`)
    .join('\n');

  const finishedFavs = books
    .filter((b) => b.shelf === 'leisure' && b.status === 'finished')
    .sort((a, b) => (b.userRating ?? 0) - (a.userRating ?? 0))
    .slice(0, 12)
    .map(
      (b) =>
        `${b.title} by ${b.author} (${b.userRating ?? 'unrated'}★)${
          b.reactionTags?.length ? ` [${b.reactionTags.join(', ')}]` : ''
        }${b.userReview ? ` — ${b.userReview}` : ''}`
    )
    .join('\n');

  const traitsList = Object.values(customTraits).join(', ');

  const prompt = `You are a sharp, insightful literary critic writing a "Taste Mirror"—a 2-to-3 sentence portrait of the hidden psychological and storytelling through-line connecting this person's favorite movies, shows, and books.

Write directly to them in second person ("You..."). Be specific, perceptive, and grounded in their actual titles—give them an uncanny "wow, this really gets me" insight without sounding cheesy or generic.
STRICT RULE: Never use the word "vibe". Max 55 words total.

TOP FAVORITES:
${topLoved}

NOT FOR THEM:
${disliked || 'None'}

FINISHED BOOKS & REACTIONS:
${finishedFavs || 'None yet'}

TOP THEMES: ${traitsList}

Return ONLY JSON:
{ "summary": "2-3 crisp sentences written to the reader." }`;

  const { data, quota } = await callGemini(prompt, 0.65, apiKey);
  const parsed = data as { summary?: string };
  const summary = String(parsed?.summary ?? '').trim();
  if (!summary) throw new Error('Could not generate your Taste Mirror right now.');
  return { summary, remainingToday: quota?.remainingToday };
}
