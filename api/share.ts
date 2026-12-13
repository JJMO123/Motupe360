import type { IncomingMessage, ServerResponse } from 'node:http';
import { renderSharePageHtml } from './_shareService.js';

type VercelRequest = IncomingMessage & {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
};

type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  send?: (body: string) => void;
};

function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const val = headers[name];
  if (Array.isArray(val)) return val[0] || '';
  return val || '';
}

function getQueryParam(
  req: VercelRequest,
  key: string
): string {
  const direct = req.query?.[key];
  if (typeof direct === 'string') return direct;
  if (Array.isArray(direct) && direct[0]) return direct[0];
  try {
    const parsed = new URL(req.url || '/', 'https://peruen360.vercel.app');
    return parsed.searchParams.get(key) || '';
  } catch {
    return '';
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.end('Method not allowed');
    return;
  }

  const rawType = getQueryParam(req, 'type');
  const shareType =
    rawType === 'community' ? 'community' : rawType === 'business' ? 'business' : 'place';
  const rawId = getQueryParam(req, 'id');

  const protoHeader = getHeaderValue(req.headers, 'x-forwarded-proto');
  const proto = protoHeader === 'http' ? 'http' : 'https';
  const host =
    getHeaderValue(req.headers, 'x-forwarded-host') ||
    getHeaderValue(req.headers, 'host') ||
    'peruen360.vercel.app';
  const safeHost = host.replace(/[^a-zA-Z0-9.:-]/g, '') || 'peruen360.vercel.app';
  const origin = `${proto}://${safeHost}`;

  const html = await renderSharePageHtml({
    type: shareType,
    id: rawId,
    origin,
  });

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  if (typeof res.send === 'function') {
    res.send(html);
  } else {
    res.end(html);
  }
}
