import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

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

interface SessionUser {
  id: string;
  email: string;
  name: string;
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

async function getSessionUser(
  sql: ReturnType<typeof neon>,
  req: VercelRequest
): Promise<SessionUser | null> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.ff_session;
  if (!token) return null;
  try {
    const rows = (await sql`
      SELECT u.id, u.email, u.name
      FROM foliofreq_sessions s
      JOIN foliofreq_users u ON u.id = s.user_id
      WHERE s.token = ${token} AND s.expires_at > NOW()
      LIMIT 1
    `) as SessionUser[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function ensureRecsTable(sql: ReturnType<typeof neon>) {
  await sql`
    CREATE TABLE IF NOT EXISTS tasteshelf_recs (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES foliofreq_users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      book_payload JSONB NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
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

  try {
    await ensureRecsTable(sql);

    // 1. Public short share-link lookup (?shareId=xxxxxxxx) — never exposes sender email
    const shareParam = req.query.shareId;
    const shareId = (Array.isArray(shareParam) ? shareParam[0] : shareParam)?.trim();
    if (req.method === 'GET' && shareId) {
      const rows = (await sql`
        SELECT id, sender_name, book_payload, note, created_at
        FROM tasteshelf_recs
        WHERE id = ${shareId}
        LIMIT 1
      `) as Array<{
        id: string;
        sender_name: string;
        book_payload: unknown;
        note: string;
        created_at: string;
      }>;
      if (rows.length === 0) {
        return res.status(404).json({ error: 'We couldn’t find that shared book link.' });
      }
      const r = rows[0];
      return res.status(200).json({
        rec: {
          id: r.id,
          senderName: r.sender_name,
          book: r.book_payload,
          note: r.note,
          createdAt: r.created_at,
        },
      });
    }

    // All other operations require a signed-in user
    const user = await getSessionUser(sql, req);
    if (!user) {
      return res.status(401).json({ error: 'Please sign in to send or view recommendations.' });
    }

    // 2. GET /api/recs -> fetch Received + Sent inbox + recent friend emails
    if (req.method === 'GET') {
      const receivedRows = (await sql`
        SELECT id, sender_name, sender_email, recipient_email, book_payload, note, status, created_at
        FROM tasteshelf_recs
        WHERE recipient_email = ${user.email.toLowerCase()}
        ORDER BY created_at DESC
        LIMIT 50
      `) as Array<{
        id: string;
        sender_name: string;
        sender_email: string;
        recipient_email: string;
        book_payload: unknown;
        note: string;
        status: string;
        created_at: string;
      }>;

      const sentRows = (await sql`
        SELECT id, sender_name, sender_email, recipient_email, book_payload, note, status, created_at
        FROM tasteshelf_recs
        WHERE sender_id = ${user.id} AND recipient_email <> '__link__'
        ORDER BY created_at DESC
        LIMIT 50
      `) as Array<{
        id: string;
        sender_name: string;
        sender_email: string;
        recipient_email: string;
        book_payload: unknown;
        note: string;
        status: string;
        created_at: string;
      }>;

      const recentEmails = Array.from(
        new Set(sentRows.map((r) => r.recipient_email).filter((e) => e && e !== '__link__'))
      ).slice(0, 6);

      return res.status(200).json({
        received: receivedRows.map((r) => ({
          id: r.id,
          senderName: r.sender_name,
          senderEmail: r.sender_email,
          recipientEmail: r.recipient_email,
          book: r.book_payload,
          note: r.note,
          status: r.status,
          createdAt: r.created_at,
        })),
        sent: sentRows.map((r) => ({
          id: r.id,
          senderName: r.sender_name,
          senderEmail: r.sender_email,
          recipientEmail: r.recipient_email,
          book: r.book_payload,
          note: r.note,
          status: r.status,
          createdAt: r.created_at,
        })),
        recentEmails,
      });
    }

    // 3. POST /api/recs -> create either a direct friend rec (mode: 'direct') or short share link (mode: 'link')
    if (req.method === 'POST') {
      const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
        mode?: 'direct' | 'link';
        recipientEmail?: string;
        note?: string;
        book?: Record<string, unknown>;
      };

      if (!body?.book || !body.book.title) {
        return res.status(400).json({ error: 'Missing book details to share.' });
      }

      const mode = body.mode === 'link' ? 'link' : 'direct';
      let recipientEmail = '__link__';

      if (mode === 'direct') {
        const cleanEmail = String(body.recipientEmail ?? '').trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@')) {
          return res.status(400).json({ error: 'Please enter a valid email address for your friend.' });
        }
        if (cleanEmail === user.email.toLowerCase()) {
          return res.status(400).json({ error: 'That’s your own email! Enter a friend’s email instead.' });
        }
        recipientEmail = cleanEmail;
      }

      const note = String(body.note ?? '').trim().slice(0, 300);
      const id = crypto.randomBytes(5).toString('hex'); // crisp 10-char URL-safe share ID

      // Keep book payload clean and self-contained (strip personal userReview/userRating)
      const cleanBook = {
        title: String(body.book.title ?? ''),
        author: String(body.book.author ?? 'Unknown Author'),
        narrator: body.book.narrator ? String(body.book.narrator) : undefined,
        duration: body.book.duration ? String(body.book.duration) : undefined,
        pageCount: typeof body.book.pageCount === 'number' ? body.book.pageCount : undefined,
        coverUrl: body.book.coverUrl ? String(body.book.coverUrl) : undefined,
        previewUrl: body.book.previewUrl ? String(body.book.previewUrl) : undefined,
        format: body.book.format || 'audiobook',
        seriesPosition: body.book.seriesPosition || 'Standalone',
        gear: body.book.gear || 'high-velocity',
        smallCast: Boolean(body.book.smallCast),
        exploreIndex: typeof body.book.exploreIndex === 'number' ? body.book.exploreIndex : 30,
        traits: Array.isArray(body.book.traits) ? body.book.traits : [],
        pitch: String(body.book.pitch ?? ''),
      };

      await sql`
        INSERT INTO tasteshelf_recs (id, sender_id, sender_name, sender_email, recipient_email, book_payload, note, status)
        VALUES (${id}, ${user.id}, ${user.name || user.email.split('@')[0]}, ${user.email.toLowerCase()}, ${recipientEmail}, ${JSON.stringify(cleanBook)}::jsonb, ${note}, 'pending')
      `;

      return res.status(201).json({
        ok: true,
        id,
        mode,
        recipientEmail: mode === 'direct' ? recipientEmail : undefined,
      });
    }

    // 4. PATCH /api/recs -> recipient marks a rec 'accepted' or 'dismissed'
    if (req.method === 'PATCH') {
      const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
        id?: string;
        status?: 'accepted' | 'dismissed';
      };
      if (!body?.id || (body.status !== 'accepted' && body.status !== 'dismissed')) {
        return res.status(400).json({ error: 'Invalid recommendation update.' });
      }
      await sql`
        UPDATE tasteshelf_recs
        SET status = ${body.status}
        WHERE id = ${body.id} AND recipient_email = ${user.email.toLowerCase()}
      `;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not process recommendation.';
    return res.status(500).json({ error: message });
  }
}
