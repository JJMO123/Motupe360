import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../firebase';
import { APP_VERSION } from './pwaUpdates';

export type AndroidApkConfig = {
  apkUrl: string;
  versionName: string;
  minAndroidSdk: number;
  targetAndroidSdk: number;
  sha256Fingerprint: string;
  notesEs: string;
  notesEn: string;
};

const ENV_APK_URL =
  typeof import.meta !== 'undefined'
    ? String((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_ANDROID_APK_URL || '').trim()
    : '';

export const DEFAULT_ANDROID_APK_CONFIG: AndroidApkConfig = {
  apkUrl: ENV_APK_URL,
  versionName: APP_VERSION,
  minAndroidSdk: 24,
  targetAndroidSdk: 37,
  sha256Fingerprint: '',
  notesEs: 'Compatible con Android 7 hasta Android 17 (API 37) en pantalla completa edge-to-edge.',
  notesEn: 'Supports Android 7 through Android 17 (API 37) with edge-to-edge display.',
};

export function isValidHttpsApkUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function isRunningInsideTWA(): boolean {
  if (typeof document === 'undefined') return false;
  return document.referrer.startsWith('android-app://');
}

export function buildAssetLinksJson(sha256Fingerprint: string): string {
  const cleanFp =
    sha256Fingerprint.trim() ||
    '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';
  return JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'app.vercel.peruen360.twa',
          sha256_cert_fingerprints: [cleanFp],
        },
      },
    ],
    null,
    2
  );
}

let cachedConfig: AndroidApkConfig | null = null;
let inFlightFetch: Promise<AndroidApkConfig> | null = null;

export async function fetchAndroidApkConfig(forceRefresh = false): Promise<AndroidApkConfig> {
  if (cachedConfig && !forceRefresh) return cachedConfig;
  if (inFlightFetch && !forceRefresh) return inFlightFetch;

  inFlightFetch = (async () => {
    try {
      const snap = await getDoc(doc(db, 'app_config', 'android'));
      if (!snap.exists()) {
        cachedConfig = DEFAULT_ANDROID_APK_CONFIG;
        return cachedConfig;
      }
      const data = snap.data() as Record<string, unknown>;
      const remoteUrl = typeof data.apkUrl === 'string' ? data.apkUrl.trim() : '';
      cachedConfig = {
        apkUrl: isValidHttpsApkUrl(remoteUrl) ? remoteUrl : ENV_APK_URL,
        versionName:
          typeof data.versionName === 'string' && data.versionName.trim()
            ? data.versionName.trim().slice(0, 32)
            : DEFAULT_ANDROID_APK_CONFIG.versionName,
        minAndroidSdk:
          typeof data.minAndroidSdk === 'number'
            ? Math.min(37, Math.max(21, Math.round(data.minAndroidSdk)))
            : 24,
        targetAndroidSdk:
          typeof data.targetAndroidSdk === 'number'
            ? Math.min(37, Math.max(33, Math.round(data.targetAndroidSdk)))
            : 37,
        sha256Fingerprint:
          typeof data.sha256Fingerprint === 'string'
            ? data.sha256Fingerprint.trim().slice(0, 120)
            : '',
        notesEs:
          typeof data.notesEs === 'string'
            ? data.notesEs.trim().slice(0, 240)
            : DEFAULT_ANDROID_APK_CONFIG.notesEs,
        notesEn:
          typeof data.notesEn === 'string'
            ? data.notesEn.trim().slice(0, 240)
            : DEFAULT_ANDROID_APK_CONFIG.notesEn,
      };
      return cachedConfig;
    } catch {
      cachedConfig = DEFAULT_ANDROID_APK_CONFIG;
      return cachedConfig;
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

export async function saveAndroidApkConfig(input: AndroidApkConfig): Promise<AndroidApkConfig> {
  const cleanUrl = input.apkUrl.trim().slice(0, 500);
  if (cleanUrl && !isValidHttpsApkUrl(cleanUrl)) {
    throw new Error('La URL del APK debe empezar con https://');
  }
  const normalized: AndroidApkConfig = {
    apkUrl: cleanUrl,
    versionName: input.versionName.trim().slice(0, 32) || APP_VERSION,
    minAndroidSdk: Math.min(37, Math.max(21, Math.round(input.minAndroidSdk || 24))),
    targetAndroidSdk: Math.min(37, Math.max(33, Math.round(input.targetAndroidSdk || 37))),
    sha256Fingerprint: input.sha256Fingerprint.trim().slice(0, 120),
    notesEs: input.notesEs.trim().slice(0, 240),
    notesEn: input.notesEn.trim().slice(0, 240),
  };

  await setDoc(doc(db, 'app_config', 'android'), {
    ...normalized,
    updatedAt: serverTimestamp(),
  });
  cachedConfig = normalized;
  return normalized;
}

export function useAndroidApkConfig() {
  const [config, setConfig] = useState<AndroidApkConfig>(cachedConfig ?? DEFAULT_ANDROID_APK_CONFIG);
  const [loaded, setLoaded] = useState(Boolean(cachedConfig));

  useEffect(() => {
    let active = true;
    void fetchAndroidApkConfig().then((res) => {
      if (active) {
        setConfig(res);
        setLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return { config, loaded };
}
