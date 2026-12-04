import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, type GenerateContentParameters } from '@google/genai';

const ADMIN_EMAIL = 'jjunior.mattos23@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-2.5-flash';

const ALLOWED_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'share.google',
  'maps.google.com',
  'maps.google.com.pe',
  'www.google.com',
  'google.com',
  'www.google.com.pe',
  'google.com.pe',
  'consent.google.com',
  'consent.google.com.pe',
]);

const BUILTIN_CITIES: Array<{ id: string; name: string; department: string }> = [
  { id: 'motupe', name: 'Motupe', department: 'Lambayeque' },
  { id: 'tucume', name: 'Túcume', department: 'Lambayeque' },
  { id: 'lambayeque', name: 'Lambayeque', department: 'Lambayeque' },
  { id: 'ferrenafe', name: 'Ferreñafe', department: 'Lambayeque' },
  { id: 'chiclayo', name: 'Chiclayo', department: 'Lambayeque' },
  { id: 'trujillo', name: 'Trujillo', department: 'La Libertad' },
  { id: 'cusco', name: 'Cusco', department: 'Cusco' },
];

export type AnalyzedPlacePayload = {
  cityId: string;
  name: string;
  nameEn: string;
  category: 'nature' | 'culture' | 'religious';
  description: string;
  descriptionEn: string;
  descriptionLong: string;
  descriptionLongEn: string;
  bestTime: string;
  duration: string;
  access: string;
  distance: string;
  latitude: number;
  longitude: number;
  author: string;
};

export type GroundingLink = {
  title: string;
  uri: string;
};

export type AnalyzePlaceResult = {
  place: AnalyzedPlacePayload;
  expandedUrl: string;
  groundingLinks: GroundingLink[];
};

export class ApiRequestError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) {
    cachedProjectId = envProjectId;
    return cachedProjectId;
  }

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(currentDir, '../firebase-applet-config.json'),
    path.resolve(currentDir, '../../firebase-applet-config.json'),
  ];
  for (const configPath of candidates) {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: string };
      if (parsed.projectId) {
        cachedProjectId = parsed.projectId;
        return cachedProjectId;
      }
    }
  }
  throw new ApiRequestError(500, 'Configuración de proyecto Firebase incompleta.');
}

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAtMs) {
    return cachedCerts.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new ApiRequestError(503, 'No se pudieron verificar las llaves de autenticación.');
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = {
    certs,
    expiresAtMs: Date.now() + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64');
}

export async function verifyAdminBearerToken(authHeader: string | undefined): Promise<void> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiRequestError(401, 'Debes iniciar sesión como administrador.');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new ApiRequestError(401, 'Token de sesión inválido.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
  } catch {
    throw new ApiRequestError(401, 'Token de sesión malformado.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new ApiRequestError(401, 'Algoritmo de token no soportado.');
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    throw new ApiRequestError(401, 'La sesión de administrador expiró o no es válida.');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new ApiRequestError(401, 'Certificado de firma de sesión no encontrado.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, decodeBase64Url(signatureB64));
  if (!signatureValid) {
    throw new ApiRequestError(401, 'Firma de sesión inválida.');
  }

  if (
    !payload.email_verified ||
    String(payload.email || '').toLowerCase() !== ADMIN_EMAIL
  ) {
    throw new ApiRequestError(403, 'Solo el administrador puede usar el análisis con IA.');
  }
}

function isPrivateOrDisallowedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const octets = ip.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n))) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const norm = ip.toLowerCase();
    if (norm === '::' || norm === '::1') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true;
    if (norm.startsWith('fe80:')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrDisallowedIp(norm.slice('::ffff:'.length));
    }
    return false;
  }
  return true;
}

async function assertSafeGoogleMapsUrl(rawCandidate: string): Promise<URL> {
  let normalized = rawCandidate.trim();
  if (/^http:\/\//i.test(normalized)) {
    normalized = `https://${normalized.slice('http://'.length)}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new ApiRequestError(400, 'El enlace de Google Maps no tiene un formato válido.');
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    throw new ApiRequestError(400, 'Usa un enlace oficial https:// de Google Maps.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_MAPS_HOSTS.has(host)) {
    throw new ApiRequestError(
      400,
      'Solo se aceptan enlaces oficiales de Google Maps (maps.app.goo.gl, goo.gl, share.google o google.com/maps).'
    );
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length || records.some((r) => isPrivateOrDisallowedIp(r.address))) {
      throw new ApiRequestError(400, 'Destino de red no permitido para el enlace.');
    }
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    throw new ApiRequestError(400, 'No se pudo resolver el dominio de Google Maps.');
  }

  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/\\u0026|\\x26|&amp;/gi, '&')
    .replace(/\\u003d|\\x3d/gi, '=')
    .replace(/\\u002f|\\x2f/gi, '/')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function cleanMapsUrlForPrompt(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    // Strip volatile Google Maps share tokens that rotate on every copy
    for (const key of [
      'g_ep',
      'entry',
      'entry_point',
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'skid',
      'lucs',
      'coh',
      'g_st',
      'ictx',
    ]) {
      parsed.searchParams.delete(key);
    }
    return parsed.href;
  } catch {
    return urlStr;
  }
}

function isGenericGoogleMapsTitle(rawTitle: string): boolean {
  const norm = rawTitle.trim().toLowerCase();
  return (
    !norm ||
    norm === 'google maps' ||
    norm === 'maps' ||
    norm === 'google' ||
    norm.includes('before you continue') ||
    norm.includes('antes de ir a google') ||
    norm.includes('sign in') ||
    norm.includes('iniciar sesión')
  );
}

function parseMetaTagsFromHtml(html: string): {
  title: string;
  description: string;
  targetUrl: string | null;
  coords: { latitude: number; longitude: number } | null;
} {
  const readMeta = (attr: string, key: string): string => {
    const p1 = new RegExp(
      `<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["']`,
      'i'
    );
    const p2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["']`,
      'i'
    );
    const raw = html.match(p1)?.[1] || html.match(p2)?.[1] || '';
    return decodeHtmlEntities(raw);
  };

  let title =
    readMeta('property', 'og:title') ||
    readMeta('itemprop', 'name') ||
    readMeta('name', 'twitter:title');
  if (isGenericGoogleMapsTitle(title)) {
    const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
    const cleanedTitleTag = decodeHtmlEntities(titleTagMatch)
      .replace(/\s*[-·|]\s*Google Maps\s*$/i, '')
      .trim();
    if (!isGenericGoogleMapsTitle(cleanedTitleTag)) {
      title = cleanedTitleTag;
    } else {
      title = '';
    }
  } else {
    title = title.replace(/\s*[-·|]\s*Google Maps\s*$/i, '').trim();
  }

  let description =
    readMeta('property', 'og:description') ||
    readMeta('itemprop', 'description') ||
    readMeta('name', 'description') ||
    readMeta('name', 'twitter:description');
  if (/find local businesses,\s*view maps|busca negocios locales/i.test(description)) {
    description = '';
  }

  let targetUrl: string | null = null;
  const metaRefreshMatch = html.match(
    /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"'\s>]+)/i
  )?.[1];
  const canonicalMatch = html.match(
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i
  )?.[1];
  const ogUrl = readMeta('property', 'og:url');
  const fallbackIntentMatch = html.match(/browser_fallback_url=([^;&"'\s]+)/i)?.[1];

  const candidates: string[] = [];
  if (metaRefreshMatch) candidates.push(decodeHtmlEntities(metaRefreshMatch));
  if (fallbackIntentMatch) {
    try {
      candidates.push(decodeURIComponent(fallbackIntentMatch));
    } catch {
      candidates.push(decodeHtmlEntities(fallbackIntentMatch));
    }
  }
  if (ogUrl) candidates.push(ogUrl);
  if (canonicalMatch) candidates.push(decodeHtmlEntities(canonicalMatch));

  const embeddedMapsRegex =
    /https:\/\/(?:www\.|maps\.)?google\.com(?:\.pe)?\/maps(?:\/(?:place|@|contrib|search|dir)|\?[^\s"'<>\\]+)/gi;
  for (const m of html.matchAll(embeddedMapsRegex)) {
    candidates.push(decodeHtmlEntities(m[0]));
  }

  for (const cand of candidates) {
    if (
      cand &&
      !cand.endsWith('/maps') &&
      !cand.endsWith('/maps/') &&
      !/\/maps\/about/i.test(cand)
    ) {
      targetUrl = cand;
      break;
    }
  }

  let coords: { latitude: number; longitude: number } | null = null;
  const htmlCoordPatterns = [
    /[?&]center=(-?\d+(?:\.\d+)?)(?:%2C|,)(-?\d+(?:\.\d+)?)/i,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/,
  ];
  for (const regex of htmlCoordPatterns) {
    const match = html.match(regex);
    if (match?.[1] && match?.[2]) {
      const lat = parseFloat(match[1]);
      const lng = parseFloat(match[2]);
      if (
        !Number.isNaN(lat) &&
        !Number.isNaN(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        coords = { latitude: lat, longitude: lng };
        break;
      }
    }
  }

  return { title, description, targetUrl, coords };
}

type ExpandedMapsResult = {
  expandedUrl: string;
  htmlTitle: string;
  htmlDescription: string;
  coordsFromHtml: { latitude: number; longitude: number } | null;
};

async function readBoundedText(res: Response, maxBytes = 262_144): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function extractUrlFromUserInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  const iframeMatch = trimmed.match(/src=["'](https?:\/\/[^"']+)["']/i);
  if (iframeMatch?.[1]) {
    return decodeHtmlEntities(iframeMatch[1]);
  }
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>\\]+/i);
  if (urlMatch?.[0]) {
    return decodeHtmlEntities(urlMatch[0]).replace(/[),.;]+$/, '');
  }
  return trimmed;
}

function extractCoordsAndHint(urlStr: string): {
  coords: { latitude: number; longitude: number } | null;
  placeHint: string;
} {
  let coords: { latitude: number; longitude: number } | null = null;

  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|destination|center|query)=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i,
  ];

  for (const regex of patterns) {
    const match = urlStr.match(regex);
    if (match?.[1] && match?.[2]) {
      const lat = parseFloat(match[1]);
      const lng = parseFloat(match[2]);
      if (
        !Number.isNaN(lat) &&
        !Number.isNaN(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        coords = { latitude: lat, longitude: lng };
        break;
      }
    }
  }

  let placeHint = '';
  const placePathMatch = urlStr.match(/\/maps\/place\/([^/@?]+)/i);
  if (placePathMatch?.[1]) {
    try {
      placeHint = decodeURIComponent(placePathMatch[1]).replace(/\+/g, ' ').trim();
    } catch {
      placeHint = placePathMatch[1].replace(/\+/g, ' ').trim();
    }
  } else {
    try {
      const parsed = new URL(urlStr);
      const q = parsed.searchParams.get('q') || parsed.searchParams.get('query');
      if (q && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(q)) {
        placeHint = q.trim();
      }
    } catch {
      // ignore URL parse error
    }
  }

  return { coords, placeHint };
}

async function expandGoogleMapsLink(rawInput: string): Promise<ExpandedMapsResult> {
  const candidate = extractUrlFromUserInput(rawInput);
  let currentUrl = await assertSafeGoogleMapsUrl(candidate);
  let htmlTitle = '';
  let htmlDescription = '';
  let coordsFromHtml: { latitude: number; longitude: number } | null = null;

  const isShortOrConsentHost = (urlObj: URL) =>
    urlObj.hostname === 'maps.app.goo.gl' ||
    urlObj.hostname === 'goo.gl' ||
    urlObj.hostname === 'share.google' ||
    urlObj.hostname.startsWith('consent.google.') ||
    urlObj.pathname.startsWith('/maps/app');

  const initialHasCoords = extractCoordsAndHint(currentUrl.href);
  const shouldFetchMeta = isShortOrConsentHost(currentUrl) || !initialHasCoords.placeHint;

  if (!shouldFetchMeta) {
    return {
      expandedUrl: cleanMapsUrlForPrompt(currentUrl.href),
      htmlTitle,
      htmlDescription,
      coordsFromHtml,
    };
  }

  for (let hop = 0; hop < 6; hop++) {
    // Unwrap consent.google.com?continue=... immediately when available
    if (currentUrl.hostname.startsWith('consent.google.')) {
      const continueParam = currentUrl.searchParams.get('continue');
      if (continueParam) {
        currentUrl = await assertSafeGoogleMapsUrl(continueParam);
        continue;
      }
    }

    let res: Response;
    try {
      res = await fetch(currentUrl.href, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(5500),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'es-PE,es;q=0.9,en;q=0.8',
        },
      });
    } catch {
      break;
    }

    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => undefined);
      const location = res.headers.get('location');
      if (!location) break;
      try {
        const nextRaw = new URL(location, currentUrl.href).href;
        currentUrl = await assertSafeGoogleMapsUrl(nextRaw);
        continue;
      } catch {
        break;
      }
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      const html = await readBoundedText(res);
      const meta = parseMetaTagsFromHtml(html);
      if (meta.title && !htmlTitle) htmlTitle = meta.title;
      if (meta.description && !htmlDescription) htmlDescription = meta.description;
      if (meta.coords && !coordsFromHtml) coordsFromHtml = meta.coords;

      if (meta.targetUrl && meta.targetUrl !== currentUrl.href) {
        try {
          currentUrl = await assertSafeGoogleMapsUrl(meta.targetUrl);
          if (isShortOrConsentHost(currentUrl)) {
            continue;
          }
        } catch {
          // Keep current state cleanly
        }
      }
    } else {
      await res.body?.cancel().catch(() => undefined);
    }
    break;
  }

  return {
    expandedUrl: cleanMapsUrlForPrompt(currentUrl.href),
    htmlTitle,
    htmlDescription,
    coordsFromHtml,
  };
}

function parseOptionalPreviewImage(
  imageDataUrl: unknown
): { mimeType: string; data: string } | null {
  if (typeof imageDataUrl !== 'string' || !imageDataUrl) return null;
  const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  if (match[2].length > 1_200_000) return null;
  return {
    mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
    data: match[2],
  };
}

function extractGroundingLinks(response: unknown): GroundingLink[] {
  const resp = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          maps?: { uri?: string; title?: string };
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const links: GroundingLink[] = [];
  for (const chunk of chunks) {
    const uri = (chunk.maps?.uri || chunk.web?.uri)?.trim();
    const title = (chunk.maps?.title || chunk.web?.title)?.trim() || 'Google Maps';
    if (uri && /^https:\/\//i.test(uri) && !seen.has(uri)) {
      seen.add(uri);
      links.push({ title, uri });
    }
  }
  return links;
}

function classifyGeminiError(error: unknown): ApiRequestError | null {
  if (error instanceof ApiRequestError) return error;
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const lower = msg.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return new ApiRequestError(
      403,
      'La llave GEMINI_API_KEY configurada no es válida o no tiene permisos activos en Google AI.'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new ApiRequestError(
      429,
      'Se alcanzó temporalmente el límite de consultas de la API de Gemini. Intenta en unos segundos.'
    );
  }
  return null;
}

function isModelOrToolUnsupportedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('not_found') ||
    lower.includes('is not found') ||
    lower.includes('not supported') ||
    lower.includes('unsupported') ||
    lower.includes('unknown model') ||
    lower.includes('404') ||
    lower.includes('invalid_argument')
  );
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  request: Omit<GenerateContentParameters, 'model'>
) {
  try {
    return await ai.models.generateContent({
      model: PRIMARY_GEMINI_MODEL,
      ...request,
    });
  } catch (err) {
    const fatal = classifyGeminiError(err);
    if (fatal) throw fatal;
    if (!isModelOrToolUnsupportedError(err)) {
      throw err;
    }
    return await ai.models.generateContent({
      model: FALLBACK_GEMINI_MODEL,
      ...request,
    });
  }
}

export async function analyzeGoogleMapsPlace(params: {
  mapsUrl: string;
  imageDataUrl?: string;
  availableCities?: Array<{ id: string; name: string; department: string }>;
}): Promise<AnalyzePlaceResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ApiRequestError(
      500,
      'Falta configurar GEMINI_API_KEY en el servidor para analizar enlaces con IA.'
    );
  }

  const cityMap = new Map<string, { id: string; name: string; department: string }>();
  for (const c of BUILTIN_CITIES) {
    cityMap.set(c.id, c);
  }
  if (Array.isArray(params.availableCities)) {
    for (const c of params.availableCities) {
      if (
        c &&
        typeof c.id === 'string' &&
        /^[a-z0-9_-]{2,40}$/.test(c.id.trim()) &&
        typeof c.name === 'string'
      ) {
        const cleanId = c.id.trim();
        cityMap.set(cleanId, {
          id: cleanId,
          name: c.name.trim().slice(0, 60),
          department: String(c.department || 'Perú').trim().slice(0, 60),
        });
      }
    }
  }
  const mergedCities = Array.from(cityMap.values());

  const rawMapsUrl = typeof params.mapsUrl === 'string' ? params.mapsUrl.trim() : '';
  const inlineImage = parseOptionalPreviewImage(params.imageDataUrl);

  if (!rawMapsUrl && !inlineImage) {
    throw new ApiRequestError(
      400,
      'Pega un enlace de Google Maps o sube la foto 360° primero para que la IA la analice.'
    );
  }

  let expandedUrl = '';
  let htmlTitle = '';
  let htmlDescription = '';
  let coords: { latitude: number; longitude: number } | null = null;
  let placeHint = '';

  if (rawMapsUrl) {
    const expanded = await expandGoogleMapsLink(rawMapsUrl);
    expandedUrl = expanded.expandedUrl;
    htmlTitle = expanded.htmlTitle;
    htmlDescription = expanded.htmlDescription;
    const extracted = extractCoordsAndHint(expandedUrl);
    coords = extracted.coords ?? expanded.coordsFromHtml;
    placeHint = extracted.placeHint || htmlTitle;
  }

  const ai = new GoogleGenAI({ apiKey });

  const groundingContextLines = [
    'Eres un experto guía turístico e historiador del Perú.',
    rawMapsUrl
      ? 'Analiza este lugar proveniente de Google Maps (incluso si es una foto 360° compartida con enlace corto temporal) y recopila información real, precisa y verificable:'
      : 'Analiza la fotografía panorámica adjunta de un atractivo turístico en el Perú y genera su ficha informativa real:',
    expandedUrl ? `- Enlace limpio de Google Maps: ${expandedUrl}` : '',
    placeHint ? `- Nombre o título detectado: ${placeHint}` : '',
    htmlDescription ? `- Descripción detectada en el enlace: ${htmlDescription}` : '',
    coords
      ? `- Coordenadas exactas extraídas: latitud ${coords.latitude}, longitud ${coords.longitude}`
      : '- Coordenadas no incluidas explícitamente; dedúcelas si es un lugar conocido del Perú.',
    inlineImage
      ? '- Se adjunta una vista previa de la foto 360° subida por el usuario para identificar con precisión el lugar y su contexto visual.'
      : '',
    '',
    'Indica claramente:',
    '1. Nombre oficial del atractivo o lugar en español e inglés.',
    '2. Ciudad y departamento del Perú donde se encuentra.',
    '3. Categoría más adecuada (nature = naturaleza/mirador/bosque/playa, culture = museo/ruinas/plaza/monumento/historia, religious = iglesia/capilla/santuario).',
    '4. Descripción corta atractiva (1 oración) y descripción detallada histórica/cultural (2 párrafos ideales para audioguía turística).',
    '5. Datos prácticos reales: mejor horario, duración recomendada de visita, cómo llegar / acceso y distancia aproximada desde la Plaza de Armas de la ciudad.',
    '6. Coordenadas exactas (latitud y longitud).',
    '7. Si en el enlace o metadatos aparece explícitamente el nombre del autor/fotógrafo, indícalo; si no aparece, indica que no figura.',
  ]
    .filter(Boolean)
    .join('\n');

  const groundingPromptParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: groundingContextLines }];
  if (inlineImage) {
    groundingPromptParts.push({ inlineData: inlineImage });
  }

  let groundedText = '';
  let groundingLinks: GroundingLink[] = [];

  // Tier 1: Google Maps Grounding (only when a Maps link was supplied)
  if (rawMapsUrl) {
    try {
      const mapsResponse = await generateWithModelFallback(ai, {
        contents: groundingPromptParts,
        config: {
          tools: [{ googleMaps: {} }],
          ...(coords
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: {
                      latitude: coords.latitude,
                      longitude: coords.longitude,
                    },
                  },
                },
              }
            : {}),
        },
      });
      groundedText = mapsResponse.text?.trim() || '';
      groundingLinks = extractGroundingLinks(mapsResponse);
    } catch (err) {
      const fatal = classifyGeminiError(err);
      if (fatal) throw fatal;
      console.warn('Tier 1 googleMaps grounding fallback triggered:', err);
    }
  }

  // Tier 2: Google Search Grounding fallback when Maps tool fails or returns empty text
  if (!groundedText && (placeHint || coords || htmlDescription || expandedUrl)) {
    try {
      const searchHint = [
        placeHint,
        htmlDescription,
        coords ? `${coords.latitude},${coords.longitude}` : '',
        'Perú turismo',
      ]
        .filter(Boolean)
        .join(' · ');

      const searchQueryParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [
        {
          text: [groundingContextLines, '', `Búsqueda recomendada: ${searchHint}`].join('\n'),
        },
      ];
      if (inlineImage) {
        searchQueryParts.push({ inlineData: inlineImage });
      }
      const searchResponse = await generateWithModelFallback(ai, {
        contents: searchQueryParts,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      groundedText = searchResponse.text?.trim() || '';
      if (groundingLinks.length === 0) {
        groundingLinks = extractGroundingLinks(searchResponse);
      }
    } catch (err) {
      const fatal = classifyGeminiError(err);
      if (fatal) throw fatal;
      console.warn('Tier 2 googleSearch grounding fallback triggered:', err);
    }
  }

  // Tier 2b: URL Context fallback when neither Maps nor Search returned text
  if (!groundedText && expandedUrl) {
    try {
      const urlResponse = await generateWithModelFallback(ai, {
        contents: [
          {
            text: `${groundingContextLines}\n\nAnaliza directamente el contenido de este enlace: ${expandedUrl}`,
          },
        ],
        config: {
          tools: [{ urlContext: {} }],
        },
      });
      groundedText = urlResponse.text?.trim() || '';
      if (groundingLinks.length === 0) {
        groundingLinks = extractGroundingLinks(urlResponse);
      }
    } catch (err) {
      const fatal = classifyGeminiError(err);
      if (fatal) throw fatal;
      console.warn('Tier 2b urlContext fallback triggered:', err);
    }
  }

  // Tier 3 / Step 2: Convert grounded knowledge + metadata + visual preview into strict JSON
  const fallbackInfoBlock = [
    expandedUrl ? `Enlace: ${expandedUrl}` : 'Análisis desde fotografía 360° subida por el creador',
    placeHint ? `Título detectado: ${placeHint}` : '',
    htmlDescription ? `Descripción detectada: ${htmlDescription}` : '',
    coords ? `Coordenadas GPS: ${coords.latitude}, ${coords.longitude}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const structurePromptParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: [
        'Convierte la siguiente ficha turística del Perú en JSON estructurado para la app Perú en 360°.',
        'Reglas:',
        `- cityId DEBE ser uno de los slugs válidos disponibles: ${mergedCities.map((c) => `${c.id} (${c.name}, ${c.department})`).join(', ')}. Elige la ciudad correspondiente o la más cercana en el Perú si corresponde a otra zona.`,
        '- category DEBE ser exactamente: "nature", "culture" o "religious".',
        '- description: máximo 200 caracteres, atractiva en español.',
        '- descriptionEn: traducción natural al inglés (máximo 200 caracteres).',
        '- descriptionLong: relato histórico, cultural y descriptivo de 350 a 900 caracteres en español, listo para audioguía.',
        '- descriptionLongEn: traducción fiel al inglés de descriptionLong.',
        '- bestTime, duration, access, distance: frases breves y útiles en español (máximo 90 caracteres cada una).',
        '- author: nombre del fotógrafo/creador SOLO si aparece explícitamente; de lo contrario cadena vacía "".',
        coords
          ? `- Usa preferentemente las coordenadas exactas detectadas: latitude=${coords.latitude}, longitude=${coords.longitude}.`
          : '- Incluye latitude y longitude decimales exactos dentro del Perú.',
        '',
        'Información recopilada:',
        groundedText || fallbackInfoBlock,
      ].join('\n'),
    },
  ];

  if (inlineImage) {
    structurePromptParts.push({ inlineData: inlineImage });
  }

  let jsonResponse;
  try {
    jsonResponse = await generateWithModelFallback(ai, {
      contents: structurePromptParts,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            cityId: { type: Type.STRING },
            name: { type: Type.STRING },
            nameEn: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: ['nature', 'culture', 'religious'],
            },
            description: { type: Type.STRING },
            descriptionEn: { type: Type.STRING },
            descriptionLong: { type: Type.STRING },
            descriptionLongEn: { type: Type.STRING },
            bestTime: { type: Type.STRING },
            duration: { type: Type.STRING },
            access: { type: Type.STRING },
            distance: { type: Type.STRING },
            latitude: { type: Type.NUMBER },
            longitude: { type: Type.NUMBER },
            author: { type: Type.STRING },
          },
          required: [
            'cityId',
            'name',
            'nameEn',
            'category',
            'description',
            'descriptionEn',
            'descriptionLong',
            'descriptionLongEn',
            'bestTime',
            'duration',
            'access',
            'distance',
            'latitude',
            'longitude',
            'author',
          ],
        },
      },
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    if (classified) throw classified;
    console.error('Tier 3 JSON structuring failed:', err);
    throw new ApiRequestError(
      502,
      'La IA no pudo interpretar este enlace ni la imagen en este momento. Intenta pegando el link largo desde Google Maps o sube la foto 360° primero.'
    );
  }

  const rawJson = jsonResponse.text?.trim();
  if (!rawJson) {
    throw new ApiRequestError(
      502,
      'La IA no devolvió datos válidos. Sube la foto 360° o pega un enlace directo de Google Maps.'
    );
  }

  let parsed: Partial<AnalyzedPlacePayload>;
  try {
    parsed = JSON.parse(rawJson) as Partial<AnalyzedPlacePayload>;
  } catch {
    throw new ApiRequestError(502, 'La respuesta de la IA tuvo un formato inesperado.');
  }

  const rawCityId = typeof parsed.cityId === 'string' ? parsed.cityId.trim().toLowerCase() : '';
  const cityId = cityMap.has(rawCityId) ? rawCityId : 'motupe';
  const category: AnalyzedPlacePayload['category'] =
    parsed.category === 'culture' || parsed.category === 'religious'
      ? parsed.category
      : 'nature';

  const finalLat =
    coords?.latitude ??
    (typeof parsed.latitude === 'number' && Math.abs(parsed.latitude) <= 90
      ? parsed.latitude
      : -6.1546);
  const finalLng =
    coords?.longitude ??
    (typeof parsed.longitude === 'number' && Math.abs(parsed.longitude) <= 180
      ? parsed.longitude
      : -79.7169);

  const cleanName = String(parsed.name || placeHint || 'Lugar turístico 360°').trim().slice(0, 100);
  const cleanDesc = String(parsed.description || htmlDescription || '').trim().slice(0, 250);
  const cleanDescLong = String(parsed.descriptionLong || cleanDesc).trim().slice(0, 1500);

  return {
    place: {
      cityId,
      name: cleanName,
      nameEn: String(parsed.nameEn || cleanName).trim().slice(0, 100),
      category,
      description: cleanDesc,
      descriptionEn: String(parsed.descriptionEn || cleanDesc).trim().slice(0, 250),
      descriptionLong: cleanDescLong,
      descriptionLongEn: String(parsed.descriptionLongEn || cleanDescLong).trim().slice(0, 1500),
      bestTime: String(parsed.bestTime || 'Mañanas y atardeceres').trim().slice(0, 100),
      duration: String(parsed.duration || '30–45 min').trim().slice(0, 80),
      access: String(parsed.access || 'Acceso libre').trim().slice(0, 120),
      distance: String(parsed.distance || 'Cerca del centro').trim().slice(0, 100),
      latitude: Number(finalLat.toFixed(6)),
      longitude: Number(finalLng.toFixed(6)),
      author: String(parsed.author || '').trim().slice(0, 100),
    },
    expandedUrl: expandedUrl || rawMapsUrl,
    groundingLinks,
  };
}
