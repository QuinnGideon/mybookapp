import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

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

const SESSION_COOKIE = 'ff_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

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

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function makeCookieHeader(token: string, maxAgeSeconds: number, isHttps: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

async function ensureAuthTables(sql: ReturnType<typeof neon>) {
  await sql`
    CREATE TABLE IF NOT EXISTS foliofreq_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS foliofreq_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES foliofreq_users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    return res.status(503).json({ error: 'Database is not configured.' });
  }

  const sql = neon(databaseUrl);
  const protoHeader = req.headers['x-forwarded-proto'];
  const isHttps = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader) === 'https';

  try {
    await ensureAuthTables(sql);

    if (req.method === 'GET') {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE];
      if (!token) return res.status(200).json({ user: null });

      const rows = (await sql`
        SELECT u.id, u.email, u.name
        FROM foliofreq_sessions s
        JOIN foliofreq_users u ON u.id = s.user_id
        WHERE s.token = ${token} AND s.expires_at > NOW()
        LIMIT 1
      `) as Array<{ id: string; email: string; name: string }>;

      if (rows.length === 0) {
        return res.status(200).json({ user: null });
      }
      return res.status(200).json({ user: rows[0] });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
      action?: 'signup' | 'login' | 'logout';
      email?: string;
      password?: string;
      name?: string;
    };

    if (body?.action === 'logout') {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE];
      if (token) {
        await sql`DELETE FROM foliofreq_sessions WHERE token = ${token}`;
      }
      res.setHeader('Set-Cookie', makeCookieHeader('', 0, isHttps));
      return res.status(200).json({ ok: true });
    }

    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const name = String(body?.name ?? '').trim().slice(0, 60);

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    if (body?.action === 'signup') {
      const existing = (await sql`
        SELECT id FROM foliofreq_users WHERE email = ${email} LIMIT 1
      `) as Array<{ id: string }>;
      if (existing.length > 0) {
        return res.status(409).json({
          error: 'An account with that email already exists. Try signing in instead.',
        });
      }

      const userId = `usr_${crypto.randomBytes(12).toString('hex')}`;
      const passwordHash = hashPassword(password);
      const displayName = name || email.split('@')[0];

      await sql`
        INSERT INTO foliofreq_users (id, email, name, password_hash)
        VALUES (${userId}, ${email}, ${displayName}, ${passwordHash})
      `;

      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
      await sql`
        INSERT INTO foliofreq_sessions (token, user_id, expires_at)
        VALUES (${token}, ${userId}, ${expiresAt}::timestamptz)
      `;

      res.setHeader('Set-Cookie', makeCookieHeader(token, SESSION_TTL_SECONDS, isHttps));
      return res.status(201).json({
        user: { id: userId, email, name: displayName },
      });
    }

    if (body?.action === 'login') {
      const rows = (await sql`
        SELECT id, email, name, password_hash FROM foliofreq_users WHERE email = ${email} LIMIT 1
      `) as Array<{ id: string; email: string; name: string; password_hash: string }>;

      if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
        return res.status(401).json({ error: 'Incorrect email or password.' });
      }

      const user = rows[0];
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
      await sql`
        INSERT INTO foliofreq_sessions (token, user_id, expires_at)
        VALUES (${token}, ${user.id}, ${expiresAt}::timestamptz)
      `;

      res.setHeader('Set-Cookie', makeCookieHeader(token, SESSION_TTL_SECONDS, isHttps));
      return res.status(200).json({
        user: { id: user.id, email: user.email, name: user.name },
      });
    }

    return res.status(400).json({ error: 'Unknown auth action.' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Authentication error';
    return res.status(500).json({ error: message });
  }
}
