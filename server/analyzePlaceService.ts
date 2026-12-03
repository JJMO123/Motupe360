import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

const ADMIN_EMAIL = 'jjunior.mattos23@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const ALLOWED_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'maps.google.com',
  'www.google.com',
  'google.com',
  'www.google.com.pe',
  'google.com.pe',
]);

const VALID_CITY_IDS = [
  'motupe',
  'tucume',
  'lambayeque',
  'ferrenafe',
  'chiclayo',
  'trujillo',
  'cusco',
] as const;

type ValidCityId = (typeof VALID_CITY_IDS)[number];

export type AnalyzedPlacePayload = {
  cityId: ValidCityId;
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
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  if (!parsed.projectId) {
    throw new ApiRequestError(500, 'Configuración de proyecto Firebase incompleta.');
  }
  cachedProjectId = parsed.projectId;
  return cachedProjectId;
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
  let parsed: URL;
  try {
    parsed = new URL(rawCandidate);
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
      'Solo se aceptan enlaces oficiales de Google Maps (maps.app.goo.gl, goo.gl o google.com/maps).'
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

function extractUrlFromUserInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  const iframeMatch = trimmed.match(/src=["']([^"']+)["']/i);
  if (iframeMatch?.[1]) return iframeMatch[1].trim();
  const urlMatch = trimmed.match(/https:\/\/[^\s"'<>]+/i);
  return urlMatch ? urlMatch[0].trim() : trimmed;
}

async function expandGoogleMapsLink(rawInput: string): Promise<string> {
  const candidate = extractUrlFromUserInput(rawInput);
  let currentUrl = await assertSafeGoogleMapsUrl(candidate);

  const shouldExpand =
    currentUrl.hostname === 'maps.app.goo.gl' ||
    currentUrl.hostname === 'goo.gl' ||
    currentUrl.pathname.startsWith('/maps/app');

  if (!shouldExpand) {
    return currentUrl.href;
  }

  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(currentUrl.href, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Peru360Bot/1.0)',
      },
    });
    // Consume/cancel body immediately so sockets do not leak
    await res.body?.cancel().catch(() => undefined);

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) break;
      const nextRaw = new URL(location, currentUrl.href).href;
      currentUrl = await assertSafeGoogleMapsUrl(nextRaw);
      continue;
    }
    break;
  }

  return currentUrl.href;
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
    /[?&](?:q|ll|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/,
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
        Math.abs(lng) <= 180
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
        }>;
      };
    }>;
  };
  const chunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const links: GroundingLink[] = [];
  for (const chunk of chunks) {
    const uri = chunk.maps?.uri?.trim();
    const title = chunk.maps?.title?.trim() || 'Google Maps';
    if (uri && /^https:\/\//i.test(uri) && !seen.has(uri)) {
      seen.add(uri);
      links.push({ title, uri });
    }
  }
  return links;
}

export async function analyzeGoogleMapsPlace(params: {
  mapsUrl: string;
  imageDataUrl?: string;
}): Promise<AnalyzePlaceResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ApiRequestError(
      500,
      'Falta configurar GEMINI_API_KEY en el servidor para analizar enlaces con IA.'
    );
  }

  const rawMapsUrl = typeof params.mapsUrl === 'string' ? params.mapsUrl.trim() : '';
  if (!rawMapsUrl) {
    throw new ApiRequestError(400, 'Pega un enlace de Google Maps para analizarlo.');
  }

  const expandedUrl = await expandGoogleMapsLink(rawMapsUrl);
  const { coords, placeHint } = extractCoordsAndHint(expandedUrl);
  const inlineImage = parseOptionalPreviewImage(params.imageDataUrl);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  // Step 1: Identify exact place using Google Maps Grounding (never combine tools with responseSchema)
  const groundingPromptParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: [
        'Eres un experto guía turístico e historiador del Perú.',
        'Analiza este lugar proveniente de Google Maps y recopila información real, precisa y verificable:',
        `- Enlace original: ${rawMapsUrl}`,
        `- Enlace expandido: ${expandedUrl}`,
        placeHint ? `- Nombre o referencia en la URL: ${placeHint}` : '',
        coords
          ? `- Coordenadas exactas extraídas: latitud ${coords.latitude}, longitud ${coords.longitude}`
          : '- Coordenadas no incluidas explícitamente en el enlace; dedúcelas con Google Maps.',
        inlineImage
          ? '- Se adjunta una vista previa de la foto 360° subida por el usuario para reforzar el contexto visual.'
          : '',
        '',
        'Indica claramente:',
        '1. Nombre oficial del atractivo o lugar en español e inglés.',
        '2. Ciudad y departamento del Perú donde se encuentra.',
        '3. Categoría más adecuada (nature = naturaleza/mirador/bosque/playa, culture = museo/ruinas/plaza/monumento/historia, religious = iglesia/capilla/santuario).',
        '4. Descripción corta atractiva (1 oración) y descripción detallada histórica/cultural (2 párrafos ideales para audioguía turística).',
        '5. Datos prácticos reales: mejor horario, duración recomendada de visita, cómo llegar / acceso y distancia aproximada desde la Plaza de Armas de la ciudad.',
        '6. Coordenadas exactas (latitud y longitud).',
        '7. Si en el enlace aparece explícitamente el nombre del autor/fotógrafo, indícalo; si no aparece, indica que no figura.',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];

  if (inlineImage) {
    groundingPromptParts.push({ inlineData: inlineImage });
  }

  const groundedResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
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

  const groundedText = groundedResponse.text?.trim() || '';
  const groundingLinks = extractGroundingLinks(groundedResponse);

  // Step 2: Convert grounded place knowledge into strict JSON matching Perú en 360° fields
  const structurePromptParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: [
        'Convierte la siguiente ficha turística verificada de Google Maps en JSON estructurado para la app Perú en 360°.',
        'Reglas:',
        `- cityId DEBE ser uno de: ${VALID_CITY_IDS.join(', ')}. Elige la ciudad correspondiente (o la más cercana si pertenece al entorno regional; para Lima u otras regiones usa la ciudad más afín si no está en la lista).`,
        '- category DEBE ser exactamente: "nature", "culture" o "religious".',
        '- description: máximo 200 caracteres, atractiva en español.',
        '- descriptionEn: traducción natural al inglés (máximo 200 caracteres).',
        '- descriptionLong: relato histórico, cultural y descriptivo de 350 a 900 caracteres en español, listo para audioguía.',
        '- descriptionLongEn: traducción fiel al inglés de descriptionLong.',
        '- bestTime, duration, access, distance: frases breves y útiles en español (máximo 90 caracteres cada una).',
        '- author: nombre del fotógrafo/creador SOLO si aparece explícitamente; de lo contrario cadena vacía "".',
        coords
          ? `- Usa preferentemente las coordenadas exactas del pin: latitude=${coords.latitude}, longitude=${coords.longitude}.`
          : '- Incluye latitude y longitude decimales exactos en Perú.',
        '',
        'Información recopilada:',
        groundedText || `Enlace: ${expandedUrl}${placeHint ? ` | Referencia: ${placeHint}` : ''}`,
      ].join('\n'),
    },
  ];

  if (inlineImage) {
    structurePromptParts.push({ inlineData: inlineImage });
  }

  const jsonResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: structurePromptParts,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          cityId: {
            type: Type.STRING,
            enum: [...VALID_CITY_IDS],
          },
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

  const rawJson = jsonResponse.text?.trim();
  if (!rawJson) {
    throw new ApiRequestError(502, 'La IA no devolvió datos válidos para este enlace.');
  }

  let parsed: Partial<AnalyzedPlacePayload>;
  try {
    parsed = JSON.parse(rawJson) as Partial<AnalyzedPlacePayload>;
  } catch {
    throw new ApiRequestError(502, 'La respuesta de la IA tuvo un formato inesperado.');
  }

  const cityId: ValidCityId = VALID_CITY_IDS.includes(parsed.cityId as ValidCityId)
    ? (parsed.cityId as ValidCityId)
    : 'motupe';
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
  const cleanDesc = String(parsed.description || '').trim().slice(0, 250);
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
    expandedUrl,
    groundingLinks,
  };
}
