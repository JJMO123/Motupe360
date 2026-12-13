import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { places } from '../src/data/places.js';

const DEFAULT_TITLE = 'Perú en 360° – Descubre el Perú en Recorridos 360°';
const DEFAULT_DESCRIPTION =
  'Explora los lugares turísticos e históricos del Perú con fotografías panorámicas 360°, mapas interactivos y audioguía.';
const DEFAULT_IMAGE_PATH = '/assets/thumbnails/plaza_frontis_iglesia.png';

type ShareEntityType = 'place' | 'community' | 'business';

type FirebaseConfigInfo = {
  projectId: string;
  firestoreDatabaseId: string;
};

let cachedFirebaseInfo: FirebaseConfigInfo | null = null;

function getFirebaseInfo(): FirebaseConfigInfo {
  if (cachedFirebaseInfo) return cachedFirebaseInfo;

  const envProject =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';
  const envDb =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    '';

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(currentDir, '../firebase-applet-config.json'),
    path.resolve(currentDir, '../../firebase-applet-config.json'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as {
          projectId?: string;
          firestoreDatabaseId?: string;
        };
        if (parsed.projectId) {
          cachedFirebaseInfo = {
            projectId: envProject || parsed.projectId,
            firestoreDatabaseId: envDb || parsed.firestoreDatabaseId || '(default)',
          };
          return cachedFirebaseInfo;
        }
      } catch {
        // try next candidate
      }
    }
  }

  cachedFirebaseInfo = {
    projectId: envProject || 'peru-en-360',
    firestoreDatabaseId: envDb || 'ai-studio-motupe360-c3e11964-a35e-40da-8244-78bb79391811',
  };
  return cachedFirebaseInfo;
}

type FirestoreValue = {
  stringValue?: string;
};

type FirestoreDocResponse = {
  fields?: Record<string, FirestoreValue>;
};

function readStringField(
  fields: Record<string, FirestoreValue> | undefined,
  key: string
): string {
  const val = fields?.[key]?.stringValue;
  return typeof val === 'string' ? val.trim() : '';
}

async function fetchPublicFirestoreDoc(
  collectionName: string,
  docId: string
): Promise<Record<string, FirestoreValue> | null> {
  if (!docId || docId.length > 128 || /[/\\?#]/.test(docId)) {
    return null;
  }
  const { projectId, firestoreDatabaseId } = getFirebaseInfo();
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(
    firestoreDatabaseId
  )}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;

  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as FirestoreDocResponse;
    return data.fields ?? null;
  } catch {
    return null;
  }
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveHttpsImageUrl(rawUrl: string | undefined, origin: string): string {
  const candidate = (rawUrl || '').trim();
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  if (candidate.startsWith('/')) {
    return `${origin}${candidate}`;
  }
  return `${origin}${DEFAULT_IMAGE_PATH}`;
}

function loadDefaultHtmlTemplate(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'dist/index.html'),
    path.resolve(currentDir, '../dist/index.html'),
    path.resolve(process.cwd(), 'index.html'),
    path.resolve(currentDir, '../index.html'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${DEFAULT_TITLE}</title>
    <meta name="description" content="${DEFAULT_DESCRIPTION}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://peruen360.vercel.app/" />
    <meta property="og:title" content="${DEFAULT_TITLE}" />
    <meta property="og:description" content="${DEFAULT_DESCRIPTION}" />
    <meta property="og:image" content="https://peruen360.vercel.app${DEFAULT_IMAGE_PATH}" />
    <meta property="og:image:secure_url" content="https://peruen360.vercel.app${DEFAULT_IMAGE_PATH}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${DEFAULT_TITLE}" />
    <meta name="twitter:description" content="${DEFAULT_DESCRIPTION}" />
    <meta name="twitter:image" content="https://peruen360.vercel.app${DEFAULT_IMAGE_PATH}" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;
}

function replaceOrInjectMeta(
  html: string,
  attr: 'name' | 'property',
  key: string,
  value: string
): string {
  const escapedVal = escapeHtml(value);
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tagRegex = new RegExp(
    `<meta\\s+[^>]*${attr}=["']${escapedKey}["'][^>]*>`,
    'i'
  );
  const newTag = `<meta ${attr}="${key}" content="${escapedVal}" />`;
  if (tagRegex.test(html)) {
    return html.replace(tagRegex, newTag);
  }
  return html.replace('</head>', `    ${newTag}\n  </head>`);
}

export async function renderSharePageHtml(params: {
  type: ShareEntityType;
  id: string;
  origin: string;
  baseHtml?: string;
}): Promise<string> {
  const cleanOrigin = params.origin.replace(/\/+$/, '') || 'https://peruen360.vercel.app';
  const safeId = params.id.trim();

  let title = DEFAULT_TITLE;
  let description = DEFAULT_DESCRIPTION;
  let imageUrl = `${cleanOrigin}${DEFAULT_IMAGE_PATH}`;
  const canonicalUrl = `${cleanOrigin}/share/${params.type}/${encodeURIComponent(safeId)}`;

  if (params.type === 'place') {
    const builtin = places.find((p) => p.id === safeId);
    if (builtin) {
      title = `${builtin.name} · Perú en 360°`;
      description = builtin.description || builtin.description_long || DEFAULT_DESCRIPTION;
      imageUrl = resolveHttpsImageUrl(builtin.thumbnail || builtin.panoramaImage, cleanOrigin);
    } else {
      const fields = await fetchPublicFirestoreDoc('custom_places', safeId);
      if (fields) {
        const placeName = readStringField(fields, 'name');
        const placeDesc =
          readStringField(fields, 'description') ||
          readStringField(fields, 'description_long');
        const rawImage =
          readStringField(fields, 'thumbnail') || readStringField(fields, 'panoramaImage');
        if (placeName) {
          title = `${placeName} · Perú en 360°`;
        }
        if (placeDesc) {
          description = placeDesc.slice(0, 220);
        }
        imageUrl = resolveHttpsImageUrl(rawImage, cleanOrigin);
      }
    }
  } else if (params.type === 'community') {
    const fields = await fetchPublicFirestoreDoc('community_photos', safeId);
    const status = fields ? readStringField(fields, 'status') : '';
    if (fields && status !== 'hidden' && status !== 'rejected') {
      const postTitle = readStringField(fields, 'title');
      const locationName = readStringField(fields, 'locationName');
      const authorName = readStringField(fields, 'authorName');
      const postDesc = readStringField(fields, 'description');
      const photoUrl = readStringField(fields, 'imageDataUrl');

      const displayHeading = postTitle || locationName;
      title = displayHeading
        ? `${displayHeading} · Comunidad Perú en 360°`
        : 'Comunidad Viajera · Perú en 360°';
      const locPrefix =
        locationName && locationName !== postTitle ? `${locationName} — ` : '';
      description = postDesc
        ? `${locPrefix}${postDesc.slice(0, 165)}${authorName ? ` (Foto de ${authorName})` : ''}`
        : authorName
          ? `Recuerdo 360° en ${locationName || 'Perú'} compartido por ${authorName}.`
          : DEFAULT_DESCRIPTION;
      imageUrl = resolveHttpsImageUrl(photoUrl, cleanOrigin);
    }
  } else if (params.type === 'business') {
    const fields = await fetchPublicFirestoreDoc('businesses', safeId);
    const status = fields ? readStringField(fields, 'status') : '';
    if (fields && status !== 'paused') {
      const bizName = readStringField(fields, 'name');
      const bizAddress = readStringField(fields, 'address');
      const bizDesc = readStringField(fields, 'description');
      const promoText = readStringField(fields, 'promoText');
      const photoUrl = readStringField(fields, 'imageDataUrl');

      title = bizName
        ? `${bizName} · Negocio 360° · Perú en 360°`
        : 'Negocio Aliado · Perú en 360°';
      const summaryParts = [promoText, bizAddress, bizDesc].filter(Boolean);
      description = summaryParts.length
        ? summaryParts.join(' · ').slice(0, 220)
        : DEFAULT_DESCRIPTION;
      imageUrl = resolveHttpsImageUrl(photoUrl, cleanOrigin);
    }
  } else if (params.type === 'business') {
    const fields = await fetchPublicFirestoreDoc('businesses', safeId);
    const status = fields ? readStringField(fields, 'status') : '';
    if (fields && status !== 'paused') {
      const bizName = readStringField(fields, 'name');
      const bizAddress = readStringField(fields, 'address');
      const bizDesc = readStringField(fields, 'description');
      const promoText = readStringField(fields, 'promoText');
      const photoUrl = readStringField(fields, 'imageDataUrl');

      title = bizName
        ? `${bizName} · Negocio 360° · Perú en 360°`
        : 'Negocio Aliado · Perú en 360°';
      const summaryParts = [promoText, bizAddress, bizDesc].filter(Boolean);
      description = summaryParts.length
        ? summaryParts.join(' · ').slice(0, 220)
        : DEFAULT_DESCRIPTION;
      imageUrl = resolveHttpsImageUrl(photoUrl, cleanOrigin);
    }
  }

  let html = params.baseHtml || loadDefaultHtmlTemplate();

  const escapedTitle = escapeHtml(title);
  if (/<title>[\s\S]*?<\/title>/i.test(html)) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`);
  } else {
    html = html.replace('</head>', `    <title>${escapedTitle}</title>\n  </head>`);
  }

  html = replaceOrInjectMeta(html, 'name', 'description', description);
  html = replaceOrInjectMeta(html, 'property', 'og:type', 'website');
  html = replaceOrInjectMeta(html, 'property', 'og:url', canonicalUrl);
  html = replaceOrInjectMeta(html, 'property', 'og:title', title);
  html = replaceOrInjectMeta(html, 'property', 'og:description', description);
  html = replaceOrInjectMeta(html, 'property', 'og:image', imageUrl);
  html = replaceOrInjectMeta(html, 'property', 'og:image:secure_url', imageUrl);
  html = replaceOrInjectMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = replaceOrInjectMeta(html, 'name', 'twitter:title', title);
  html = replaceOrInjectMeta(html, 'name', 'twitter:description', description);
  html = replaceOrInjectMeta(html, 'name', 'twitter:image', imageUrl);

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`;
  if (/<link\s+[^>]*rel=["']canonical["'][^>]*>/i.test(html)) {
    html = html.replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>/i, canonicalTag);
  } else {
    html = html.replace('</head>', `    ${canonicalTag}\n  </head>`);
  }

  return html;
}
