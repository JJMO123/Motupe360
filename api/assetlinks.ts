import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type VercelRequest = IncomingMessage & {
  method?: string;
};

type VercelResponse = ServerResponse & {
  status?: (code: number) => VercelResponse;
  send?: (body: string) => void;
};

const ZERO_FINGERPRINT =
  '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';
const SHA256_REGEX = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/;
const PACKAGE_NAME = 'app.vercel.peruen360.twa';

function readFirebaseInfo(): { projectId: string; firestoreDatabaseId: string } {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(currentDir, '../firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as {
          projectId?: string;
          firestoreDatabaseId?: string;
        };
        if (parsed.projectId) {
          return {
            projectId: parsed.projectId,
            firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
          };
        }
      } catch {
        // try next
      }
    }
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID?.trim() || 'peru-en-360',
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID?.trim() ||
      'ai-studio-motupe360-c3e11964-a35e-40da-8244-78bb79391811',
  };
}

function readStaticAssetLinksFingerprints(): string[] {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(process.cwd(), 'public/.well-known/assetlinks.json'),
    path.resolve(process.cwd(), 'dist/.well-known/assetlinks.json'),
    path.resolve(currentDir, '../public/.well-known/assetlinks.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Array<{
          target?: { sha256_cert_fingerprints?: string[] };
        }>;
        const list = parsed?.[0]?.target?.sha256_cert_fingerprints ?? [];
        const valid = list.filter((fp) => SHA256_REGEX.test(fp) && fp !== ZERO_FINGERPRINT);
        if (valid.length > 0) return valid;
      } catch {
        // ignore parse failure
      }
    }
  }
  return [];
}

export async function buildDynamicAssetLinksJson(): Promise<string> {
  const fingerprints = new Set<string>(readStaticAssetLinksFingerprints());

  try {
    const { projectId, firestoreDatabaseId } = readFirebaseInfo();
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/app_config/android`;
    const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const json = (await res.json()) as {
        fields?: { sha256Fingerprint?: { stringValue?: string } };
      };
      const rawFp = json.fields?.sha256Fingerprint?.stringValue?.trim() || '';
      const normalized = rawFp.toUpperCase();
      if (SHA256_REGEX.test(normalized) && normalized !== ZERO_FINGERPRINT) {
        fingerprints.add(normalized);
      }
    }
  } catch {
    // fall back to static file
  }

  const finalList =
    fingerprints.size > 0 ? Array.from(fingerprints) : [ZERO_FINGERPRINT];

  return JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: PACKAGE_NAME,
          sha256_cert_fingerprints: finalList,
        },
      },
    ],
    null,
    2
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.end('Method not allowed');
    return;
  }

  const body = await buildDynamicAssetLinksJson();
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
  if (typeof res.send === 'function') {
    res.send(body);
  } else {
    res.end(body);
  }
}
