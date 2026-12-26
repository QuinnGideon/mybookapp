import { neon } from '@neondatabase/serverless';

declare const process: { env: Record<string, string | undefined> };

interface VercelRequest {
  query: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => void;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const idParam = req.query.id;
  const id = (Array.isArray(idParam) ? idParam[0] : idParam)?.trim() ?? '';

  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'mybookapp-kappa.vercel.app';
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const origin = `https://${host}`;
  const targetUrl = id ? `${origin}/?rec=${encodeURIComponent(id)}` : origin;

  let ogTitle = 'TasteShelf — Book Recommendation';
  let ogDesc = 'Open this book recommendation on TasteShelf and save it to your shelf.';

  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl && id) {
    try {
      const sql = neon(databaseUrl);
      const rows = (await sql`
        SELECT sender_name, book_payload, note
        FROM tasteshelf_recs
        WHERE id = ${id}
        LIMIT 1
      `) as Array<{
        sender_name: string;
        book_payload: {
          title?: string;
          author?: string;
          narrator?: string;
          duration?: string;
          pageCount?: number;
          pitch?: string;
        };
        note: string;
      }>;

      if (rows.length > 0) {
        const rec = rows[0];
        const title = rec.book_payload?.title || 'a book';
        const author = rec.book_payload?.author ? ` by ${rec.book_payload.author}` : '';
        ogTitle = `${rec.sender_name} recommended “${title}”${author}`;

        const metaParts: string[] = [];
        if (rec.note) metaParts.push(`“${rec.note}”`);
        else if (rec.book_payload?.pitch) metaParts.push(rec.book_payload.pitch);
        if (rec.book_payload?.narrator) metaParts.push(`Read by ${rec.book_payload.narrator}`);
        if (rec.book_payload?.duration) metaParts.push(rec.book_payload.duration);
        else if (rec.book_payload?.pageCount) metaParts.push(`${rec.book_payload.pageCount} pages`);

        ogDesc = metaParts.join(' · ') || ogDesc;
      }
    } catch {
      // fall back to generic OG metadata
    }
  }

  const imageUrl = `${origin}/og-card.png`;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(ogTitle)} — TasteShelf</title>
  <meta name="description" content="${escapeHtml(ogDesc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="TasteShelf" />
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(ogDesc)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${escapeHtml(`${origin}/s/${id}`)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(ogDesc)}" />
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
  <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}" />
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</head>
<body style="background:#F5F0E6;color:#1C1814;font-family:Georgia,serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
  <div>
    <h1 style="font-size:22px;margin:0 0 8px;">${escapeHtml(ogTitle)}</h1>
    <p style="font-family:sans-serif;font-size:14px;color:#665B4F;max-width:440px;margin:0 auto 16px;">${escapeHtml(ogDesc)}</p>
    <a href="${escapeHtml(targetUrl)}" style="display:inline-block;background:#C2410C;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-family:sans-serif;font-size:13px;font-weight:600;">Open in TasteShelf</a>
  </div>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(html);
}
