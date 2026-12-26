import { neon } from '@neondatabase/serverless';

declare const process: { env: Record<string, string | undefined> };

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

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

function getHeaderKey(req: VercelRequest): string | null {
  const headerVal = req.headers['x-foliofreq-sync-key'];
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (!raw || raw.trim().length < 6) return null;
  return raw.trim().slice(0, 128);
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return res.status(503).json({
      error: 'Cloud sync is not configured yet.',
      configured: false,
    });
  }

  try {
    const sql = neon(databaseUrl);

    await sql`
      CREATE TABLE IF NOT EXISTS foliofreq_profiles (
        sync_id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    // Prefer authenticated session user; fall back to legacy passphrase header if provided
    const userId = await getSessionUserId(sql, req);
    const legacyKey = getHeaderKey(req);

    // Allow authenticated user to pull a legacy passphrase profile for one-time migration
    const migrateParam = req.query.migrateKey;
    const migrateKey = Array.isArray(migrateParam) ? migrateParam[0] : migrateParam;

    if (req.method === 'GET' && userId && migrateKey && migrateKey.trim().length >= 6) {
      const rows = (await sql`
        SELECT payload, updated_at FROM foliofreq_profiles WHERE sync_id = ${migrateKey.trim()} LIMIT 1
      `) as Array<{ payload: unknown; updated_at: string }>;
      if (rows.length === 0) {
        return res.status(200).json({ found: false, payload: null });
      }
      return res.status(200).json({
        found: true,
        payload: rows[0].payload,
        updatedAt: rows[0].updated_at,
      });
    }

    const syncId = userId ? `user:${userId}` : legacyKey;
    if (!syncId) {
      return res.status(401).json({ error: 'Please sign in to sync your library.' });
    }

    if (req.method === 'GET') {
      const rows = (await sql`
        SELECT payload, updated_at FROM foliofreq_profiles WHERE sync_id = ${syncId} LIMIT 1
      `) as Array<{ payload: unknown; updated_at: string }>;
      if (rows.length === 0) {
        return res.status(200).json({ found: false, payload: null });
      }
      return res.status(200).json({
        found: true,
        payload: rows[0].payload,
        updatedAt: rows[0].updated_at,
      });
    }

    if (req.method === 'PUT') {
      const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!payload || !Array.isArray(payload.books) || !Array.isArray(payload.influences)) {
        return res.status(400).json({ error: 'Invalid state payload.' });
      }
      const rows = (await sql`
        INSERT INTO foliofreq_profiles (sync_id, payload, updated_at)
        VALUES (${syncId}, ${JSON.stringify(payload)}::jsonb, NOW())
        ON CONFLICT (sync_id)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
        RETURNING updated_at
      `) as Array<{ updated_at: string }>;
      return res.status(200).json({ ok: true, updatedAt: rows[0]?.updated_at });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database sync error';
    return res.status(500).json({ error: message });
  }
}
