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

const VALID_TRAITS = [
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

function getApiKey(req: VercelRequest): string | null {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey) return envKey;
  const headerVal = req.headers['x-gemini-api-key'];
  const headerKey = (Array.isArray(headerVal) ? headerVal[0] : headerVal)?.trim();
  return headerKey || null;
}

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash',
  'gemini-2.5-flash-lite',
];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    return res.status(200).json({
      serverKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: MODEL_CANDIDATES[0],
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = getApiKey(req);
  if (!apiKey) {
    return res.status(400).json({
      error: 'No Gemini API key configured yet. Add GEMINI_API_KEY in Vercel or enter one in Settings.',
      needsKey: true,
    });
  }

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
      action?: 'discover' | 'import';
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
        return res.status(200).json({ ok: true, model, data: parsed, validTraits: VALID_TRAITS });
      }

      lastStatus = response.status;
      lastError = await response.text();
      // Only try next candidate on 404 (model unavailable/deprecated)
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
