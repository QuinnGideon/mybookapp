import type { BookItem, BookStatus } from '../types';

/**
 * Parses RFC-4180 CSV text (handles quoted fields containing commas & escaped quotes).
 */
function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function normalizeTitle(t: string): string {
  return t
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface LibbyImportResult {
  newBooks: BookItem[];
  statusUpdates: Array<{ id: string; status: BookStatus }>;
  totalRowsProcessed: number;
}

/**
 * Parses a Libby Timeline CSV export (Shelf -> Timeline -> Actions -> Export Timeline -> Spreadsheet)
 * and merges borrowed, returned, and held titles into FolioFreq without duplicates.
 */
export function parseLibbyTimelineCsv(
  csvText: string,
  existingBooks: BookItem[]
): LibbyImportResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('This CSV looks empty. Export your Timeline from Libby as a Spreadsheet (CSV).');
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const titleIdx = headers.findIndex((h) => h === 'title' || h.includes('title'));
  const authorIdx = headers.findIndex((h) => h === 'author' || h.includes('author'));
  const activityIdx = headers.findIndex((h) => h === 'activity' || h.includes('action') || h.includes('status'));
  const detailsIdx = headers.findIndex((h) => h === 'details' || h.includes('note'));
  const timestampIdx = headers.findIndex((h) => h === 'timestamp' || h.includes('date'));
  const formatIdx = headers.findIndex((h) => h.includes('format') || h.includes('media'));

  if (titleIdx === -1) {
    throw new Error('Could not find a "title" column. Make sure you exported a Libby Timeline CSV.');
  }

  // Group events by normalized title (Libby exports newest-first usually, so track best status)
  const grouped = new Map<
    string,
    {
      title: string;
      author: string;
      hasReturned: boolean;
      hasBorrowed: boolean;
      hasHold: boolean;
      isEbook: boolean;
      latestDate: string;
      details: string;
    }
  >();

  let totalRowsProcessed = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = (r[titleIdx] ?? '').trim();
    if (!title) continue;
    totalRowsProcessed++;

    const norm = normalizeTitle(title);
    const author = (authorIdx >= 0 ? r[authorIdx] : '')?.trim() || 'Unknown Author';
    const activity = (activityIdx >= 0 ? r[activityIdx] : '').toLowerCase();
    const details = (detailsIdx >= 0 ? r[detailsIdx] : '')?.trim() || '';
    const formatRaw = (formatIdx >= 0 ? r[formatIdx] : '').toLowerCase();
    const timestamp = (timestampIdx >= 0 ? r[timestampIdx] : '')?.trim() || '';

    const entry = grouped.get(norm) ?? {
      title,
      author,
      hasReturned: false,
      hasBorrowed: false,
      hasHold: false,
      isEbook: false,
      latestDate: timestamp,
      details,
    };

    if (activity.includes('return')) entry.hasReturned = true;
    if (activity.includes('borrow') || activity.includes('renew')) entry.hasBorrowed = true;
    if (activity.includes('hold') && !activity.includes('cancel')) entry.hasHold = true;
    if (formatRaw.includes('ebook') || formatRaw.includes('kindle') || details.toLowerCase().includes('ebook')) {
      entry.isEbook = true;
    }
    if (!entry.details && details) entry.details = details;
    if (!entry.latestDate && timestamp) entry.latestDate = timestamp;

    grouped.set(norm, entry);
  }

  const existingByNorm = new Map(existingBooks.map((b) => [normalizeTitle(b.title), b]));
  const newBooks: BookItem[] = [];
  const statusUpdates: Array<{ id: string; status: BookStatus }> = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const [norm, entry] of grouped.entries()) {
    // Decide inferred status from Libby activity
    let inferredStatus: BookStatus = 'recommended';
    if (entry.hasReturned) inferredStatus = 'finished';
    else if (entry.hasBorrowed) inferredStatus = 'listening';
    else if (entry.hasHold) inferredStatus = 'queued';

    const existing = existingByNorm.get(norm);
    if (existing) {
      // Only upgrade status if existing is still unread/recommended or queued -> listening/finished
      if (
        (existing.status === 'recommended' && inferredStatus !== 'recommended') ||
        (existing.status === 'queued' && (inferredStatus === 'listening' || inferredStatus === 'finished'))
      ) {
        statusUpdates.push({ id: existing.id, status: inferredStatus });
      }
      continue;
    }

    newBooks.push({
      id: `bk-libby-${Date.now()}-${newBooks.length}`,
      title: entry.title,
      author: entry.author,
      format: entry.isEbook ? 'kindle' : 'audiobook',
      shelf: 'leisure',
      status: inferredStatus,
      seriesPosition: 'Standalone',
      gear: 'high-velocity',
      exploreIndex: 30,
      traits: ['relentless-pace', 'strategic-chess'],
      pitch: entry.details
        ? `Imported from Libby (${entry.details}).`
        : 'Imported from your Libby Timeline.',
      influenceLinks: [],
      source: 'manual',
      addedAt: entry.latestDate ? entry.latestDate.slice(0, 10) : today,
    });
  }

  return { newBooks, statusUpdates, totalRowsProcessed };
}

/**
 * Returns a Libby search URL for a given book title and author.
 */
export function getLibbySearchUrl(title: string, author?: string): string {
  const cleanTitle = title.replace(/\([^)]*\)/g, '').trim();
  const query = author ? `${cleanTitle} ${author}` : cleanTitle;
  return `https://libbyapp.com/search/libby/search/query-${encodeURIComponent(query)}/page-1`;
}
