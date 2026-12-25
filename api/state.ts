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

function getSyncKey(req: VercelRequest): string | null {
  const headerVal = req.headers['x-foliofreq-sync-key'];
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (!raw || raw.trim().length < 6) return null;
  return raw.trim().slice(0, 128);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return res.status(503).json({
      error: 'Cloud sync is not configured yet. Connect Neon Postgres (DATABASE_URL) in Vercel to enable sync.',
      configured: false,
    });
  }

  const syncKey = getSyncKey(req);
  if (!syncKey) {
    return res.status(400).json({ error: 'Missing or too-short sync passphrase (min 6 characters).' });
  }

  try {
    const sql = neon(databaseUrl);

    // Ensure table exists on first call (idempotent, fast)
    await sql`
      CREATE TABLE IF NOT EXISTS foliofreq_profiles (
        sync_id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT payload, updated_at FROM foliofreq_profiles WHERE sync_id = ${syncKey} LIMIT 1
      `;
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
      const rows = await sql`
        INSERT INTO foliofreq_profiles (sync_id, payload, updated_at)
        VALUES (${syncKey}, ${JSON.stringify(payload)}::jsonb, NOW())
        ON CONFLICT (sync_id)
        DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()
        RETURNING updated_at
      `;
      return res.status(200).json({ ok: true, updatedAt: rows[0]?.updated_at });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database sync error';
    return res.status(500).json({ error: message });
  }
}
