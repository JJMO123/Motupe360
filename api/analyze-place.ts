import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  analyzeGoogleMapsPlace,
  ApiRequestError,
  verifyAdminBearerToken,
} from './_analyzePlaceService.js';

type VercelRequest = IncomingMessage & {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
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
      throw new ApiRequestError(400, 'El cuerpo de la solicitud JSON no es válido.');
    }
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 2 * 1024 * 1024) {
      throw new ApiRequestError(413, 'El archivo enviado supera el límite permitido.');
    }
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new ApiRequestError(400, 'El cuerpo de la solicitud JSON no es válido.');
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawAuth = req.headers.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    await verifyAdminBearerToken(authHeader);

    const body = await readJsonBody(req);
    const result = await analyzeGoogleMapsPlace({
      mapsUrl: typeof body.mapsUrl === 'string' ? body.mapsUrl : '',
      imageDataUrl: typeof body.imageDataUrl === 'string' ? body.imageDataUrl : undefined,
      availableCities: Array.isArray(body.availableCities)
        ? (body.availableCities as Array<{ id: string; name: string; department: string }>)
        : undefined,
    });
    res.status(200).json(result);
  } catch (error) {
    if (error instanceof ApiRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Vercel /api/analyze-place error:', error);
    res.status(500).json({
      error: 'No se pudo analizar el enlace de Google Maps con la IA en este momento.',
    });
  }
}
