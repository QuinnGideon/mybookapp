import { neon } from '@neondatabase/serverless';

declare const process: { env: Record<string, string | undefined> };

interface VercelRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const DAILY_AI_LIMIT = 10;

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash',
  'gemini-2.5-flash-lite',
];

function parseCookies(cookieHeader?: string | string[]): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader ?? '';
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getApiKey(req: VercelRequest): string | null {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey) return envKey;
  const headerVal = req.headers['x-gemini-api-key'];
  const headerKey = (Array.isArray(headerVal) ? headerVal[0] : headerVal)?.trim();
  return headerKey || null;
}

function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

async function getSessionUserId(
  sql: ReturnType<typeof neon>,
  req: VercelRequest
): Promise<string | null> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.ff_session;
  if (!token) return null;
  try {
    const rows = (await sql`
      SELECT user_id FROM foliofreq_sessions WHERE token = ${token} AND expires_at > NOW() LIMIT 1
    `) as Array<{ user_id: string }>;
    return rows[0]?.user_id ?? null;
  } catch {
    return null;
  }
}

async function getUsageCount(sql: ReturnType<typeof neon>, userId: string): Promise<number> {
  await sql`
    CREATE TABLE IF NOT EXISTS foliofreq_ai_usage (
      user_id TEXT NOT NULL,
      usage_date TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, usage_date)
    )
  `;
  const today = getTodayUtc();
  const rows = (await sql`
    SELECT count FROM foliofreq_ai_usage WHERE user_id = ${userId} AND usage_date = ${today} LIMIT 1
  `) as Array<{ count: number }>;
  return rows[0]?.count ?? 0;
}

async function incrementUsage(sql: ReturnType<typeof neon>, userId: string): Promise<number> {
  const today = getTodayUtc();
  const rows = (await sql`
    INSERT INTO foliofreq_ai_usage (user_id, usage_date, count)
    VALUES (${userId}, ${today}, 1)
    ON CONFLICT (user_id, usage_date)
    DO UPDATE SET count = foliofreq_ai_usage.count + 1
    RETURNING count
  `) as Array<{ count: number }>;
  return rows[0]?.count ?? 1;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  const databaseUrl = process.env.DATABASE_URL;
  const sql = databaseUrl ? neon(databaseUrl) : null;

  if (req.method === 'GET') {
    let usedToday = 0;
    if (sql) {
      const userId = await getSessionUserId(sql, req);
      if (userId) {
        usedToday = await getUsageCount(sql, userId);
      }
    }
    return res.status(200).json({
      serverKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: MODEL_CANDIDATES[0],
      dailyLimit: DAILY_AI_LIMIT,
      usedToday,
      remainingToday: Math.max(0, DAILY_AI_LIMIT - usedToday),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = getApiKey(req);
  if (!apiKey) {
    return res.status(400).json({
      error: 'No Gemini API key configured yet.',
      needsKey: true,
    });
  }

  // Enforce 10 AI actions/day per signed-in user when using server key
  const usingServerKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  let rateLimitKey: string | null = null;

  if (usingServerKey && sql) {
    const userId = await getSessionUserId(sql, req);
    if (!userId) {
      return res.status(401).json({
        error: 'Please sign in to use AI recommendations and summaries.',
      });
    }
    rateLimitKey = userId;
    const used = await getUsageCount(sql, rateLimitKey);
    if (used >= DAILY_AI_LIMIT) {
      return res.status(429).json({
        error: `You've used all ${DAILY_AI_LIMIT} AI actions for today. Your quota resets tomorrow!`,
        dailyLimit: DAILY_AI_LIMIT,
        usedToday: used,
        remainingToday: 0,
      });
    }
  }

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
      prompt?: string;
      temperature?: number;
    };

    if (!body?.prompt || typeof body.prompt !== 'string') {
      return res.status(400).json({ error: 'Missing prompt payload.' });
    }

    let lastStatus = 500;
    let lastError = 'Gemini request failed.';

    for (const model of MODEL_CANDIDATES) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: body.prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: typeof body.temperature === 'number' ? body.temperature : 0.5,
            },
          }),
        }
      );

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) {
          return res.status(502).json({ error: 'Gemini returned an empty response.' });
        }
        const parsed = JSON.parse(text);

        let usedToday = 0;
        if (rateLimitKey && sql) {
          usedToday = await incrementUsage(sql, rateLimitKey);
        }

        return res.status(200).json({
          ok: true,
          model,
          data: parsed,
          dailyLimit: DAILY_AI_LIMIT,
          usedToday,
          remainingToday: Math.max(0, DAILY_AI_LIMIT - usedToday),
        });
      }

      lastStatus = response.status;
      lastError = await response.text();
      if (response.status !== 404) break;
    }

    return res.status(lastStatus).json({
      error: `Gemini API error (${lastStatus}): ${lastError.slice(0, 220)}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI request failed';
    return res.status(500).json({ error: message });
  }
}
