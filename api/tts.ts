import type { IncomingMessage, ServerResponse } from 'node:http';
import { ApiRequestError } from './_analyzePlaceService.js';
import { synthesizeTourAudio } from './_ttsService.js';

type VercelRequest = IncomingMessage & {
  method?: string;
  body?: unknown;
};

type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
};

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      throw new ApiRequestError(400, 'El cuerpo JSON no es válido.');
    }
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 64 * 1024) {
      throw new ApiRequestError(413, 'El texto de narración supera el límite permitido.');
    }
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new ApiRequestError(400, 'El cuerpo JSON no es válido.');
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const result = await synthesizeTourAudio({
      text: typeof body.text === 'string' ? body.text : '',
      lang: typeof body.lang === 'string' ? body.lang : 'es',
      placeId: typeof body.placeId === 'string' ? body.placeId : undefined,
    });
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof ApiRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Vercel /api/tts error:', error);
    res.status(500).json({
      error: 'No se pudo sintetizar la audioguía en este momento.',
    });
  }
}
