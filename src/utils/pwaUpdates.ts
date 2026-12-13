import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '1.3.0';

const NOTIFIED_VERSION_STORAGE_KEY = 'peru360_notified_update_version';

export type UpdateCheckStatus = 'idle' | 'up-to-date' | 'offline' | 'updating';

export type RemoteVersionInfo = {
  version: string;
  notesEs?: string;
  notesEn?: string;
};

type UpdateState = {
  needRefresh: boolean;
  dismissed: boolean;
  checking: boolean;
  checkStatus: UpdateCheckStatus;
  remoteVersion: string | null;
  releaseNotes: { es?: string; en?: string } | null;
};

let state: UpdateState = {
  needRefresh: false,
  dismissed: false,
  checking: false,
  checkStatus: 'idle',
  remoteVersion: null,
  releaseNotes: null,
};

const listeners = new Set<() => void>();
const observedRegistrations = new WeakSet<ServiceWorkerRegistration>();
let initialized = false;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | undefined;
let lastAutoCheckAt = 0;

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  notify();
}

function parseSemverParts(version: string): number[] {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0] || '0';
  return cleaned.split('.').map((part) => {
    const parsed = Number.parseInt(part.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  });
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  const maxLen = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < maxLen; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function isVersionNewer(remoteVersion: string, localVersion: string): boolean {
  if (!remoteVersion.trim()) return false;
  return compareSemver(remoteVersion, localVersion) > 0;
}

function notifySystemUpdateIfAllowed(version: string, notes?: string): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;

  try {
    const alreadyNotified = window.localStorage.getItem(NOTIFIED_VERSION_STORAGE_KEY);
    if (alreadyNotified === version) return;
    window.localStorage.setItem(NOTIFIED_VERSION_STORAGE_KEY, version);
  } catch {
    // Ignore localStorage quota/private mode errors
  }

  const title = `Perú en 360° v${version} disponible`;
  const body = notes?.trim() || 'Toca para actualizar a la nueva versión de la app.';
  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'peru360-app-update',
  };

  if (swRegistration && typeof swRegistration.showNotification === 'function') {
    void swRegistration.showNotification(title, options).catch(() => {
      try {
        new Notification(title, options);
      } catch {
        // Ignore blocked browser notification
      }
    });
    return;
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignore blocked browser notification
  }
}

function markUpdateAvailable(remote?: RemoteVersionInfo | null, forceResetDismissed = false) {
  const nextVersion = remote?.version || state.remoteVersion;
  const nextNotes = remote ? { es: remote.notesEs, en: remote.notesEn } : state.releaseNotes;
  const isNewerDetectedVersion = Boolean(nextVersion && nextVersion !== state.remoteVersion);
  const shouldShowBanner =
    forceResetDismissed || !state.needRefresh || isNewerDetectedVersion;

  setState({
    needRefresh: true,
    dismissed: shouldShowBanner ? false : state.dismissed,
    checking: false,
    checkStatus: 'idle',
    remoteVersion: nextVersion,
    releaseNotes: nextNotes,
  });

  if (nextVersion) {
    notifySystemUpdateIfAllowed(nextVersion, nextNotes?.es || nextNotes?.en);
  }
}

function attachUpdateFoundListener(reg?: ServiceWorkerRegistration) {
  if (!reg || observedRegistrations.has(reg)) return;
  observedRegistrations.add(reg);

  reg.addEventListener('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;

    installing.addEventListener('statechange', () => {
      if (
        installing.state === 'installed' &&
        typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        navigator.serviceWorker.controller
      ) {
        void fetchRemoteVersion().then((remote) => {
          markUpdateAvailable(remote, true);
        });
      }
    });
  });
}

function waitForWaitingWorker(
  reg: ServiceWorkerRegistration,
  timeoutMs = 4500
): Promise<boolean> {
  if (reg.waiting) return Promise.resolve(true);

  const installing = reg.installing;
  if (!installing) return Promise.resolve(false);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (found: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      installing.removeEventListener('statechange', onStateChange);
      resolve(found);
    };
    const onStateChange = () => {
      if (installing.state === 'installed' && reg.waiting) {
        finish(true);
      } else if (installing.state === 'redundant') {
        finish(false);
      }
    };
    const timer = window.setTimeout(() => {
      finish(Boolean(reg.waiting));
    }, timeoutMs);

    installing.addEventListener('statechange', onStateChange);
  });
}

async function fetchRemoteVersion(): Promise<RemoteVersionInfo | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<RemoteVersionInfo>;
    const version = typeof data.version === 'string' ? data.version.trim() : '';
    if (!version) return null;
    return {
      version,
      notesEs: typeof data.notesEs === 'string' ? data.notesEs.trim() : undefined,
      notesEn: typeof data.notesEn === 'string' ? data.notesEn.trim() : undefined,
    };
  } catch {
    return null;
  }
}

async function runBackgroundUpdateCheck() {
  if (typeof navigator === 'undefined' || !navigator.onLine) return;
  const now = Date.now();
  if (now - lastAutoCheckAt < 30_000) return;
  lastAutoCheckAt = now;

  try {
    if (!swRegistration && 'serviceWorker' in navigator) {
      swRegistration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    }
    attachUpdateFoundListener(swRegistration);

    const remote = await fetchRemoteVersion();
    if (remote && isVersionNewer(remote.version, APP_VERSION)) {
      markUpdateAvailable(remote, false);
    }

    if (swRegistration) {
      await swRegistration.update();
      const hasWaiting = await waitForWaitingWorker(swRegistration, 4500);
      if (hasWaiting || swRegistration.waiting) {
        markUpdateAvailable(remote, false);
      }
    }
  } catch {
    // Ignore background update check failures when offline or switching networks
  }
}

function reloadFresh() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_upd', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

export function initPWAUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      void fetchRemoteVersion().then((remote) => {
        markUpdateAvailable(remote, true);
      });
    },
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration;
      attachUpdateFoundListener(registration);
      if (registration?.waiting) {
        void fetchRemoteVersion().then((remote) => {
          markUpdateAvailable(remote, true);
        });
      }
      window.setTimeout(() => {
        void runBackgroundUpdateCheck();
      }, 2000);
    },
  });

  if ('serviceWorker' in navigator) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.checkStatus === 'updating' && !refreshing) {
        refreshing = true;
        reloadFresh();
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void runBackgroundUpdateCheck();
    }
  });

  window.addEventListener('online', () => {
    void runBackgroundUpdateCheck();
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void runBackgroundUpdateCheck();
    }
  }, 10 * 60 * 1000);
}

export async function checkForUpdates(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setState({ checking: false, checkStatus: 'offline' });
    return;
  }

  setState({ checking: true, checkStatus: 'idle' });

  try {
    const remote = await fetchRemoteVersion();
    const versionChanged = Boolean(remote && isVersionNewer(remote.version, APP_VERSION));

    if (!swRegistration && 'serviceWorker' in navigator) {
      swRegistration = await navigator.serviceWorker.getRegistration();
    }

    if (swRegistration) {
      attachUpdateFoundListener(swRegistration);
      await swRegistration.update();
      const hasWaiting = await waitForWaitingWorker(swRegistration, 4500);
      if (hasWaiting || swRegistration.waiting || versionChanged) {
        markUpdateAvailable(remote, true);
        return;
      }
    } else {
      await fetch('/manifest.webmanifest', { cache: 'no-store' }).catch(() => null);
      if (versionChanged && remote) {
        markUpdateAvailable(remote, true);
        return;
      }
    }

    setState({
      checking: false,
      checkStatus: state.needRefresh ? 'idle' : 'up-to-date',
    });
  } catch {
    setState({ checking: false, checkStatus: 'up-to-date' });
  }
}

export async function applyUpdate(): Promise<void> {
  setState({ checkStatus: 'updating' });
  try {
    if (!swRegistration && 'serviceWorker' in navigator) {
      swRegistration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    }

    if (swRegistration) {
      await swRegistration.update().catch(() => null);
    }

    const hasWaiting = swRegistration
      ? await waitForWaitingWorker(swRegistration, 4500)
      : false;

    if (swRegistration?.waiting || hasWaiting) {
      if (updateSWFn) {
        await updateSWFn(true);
      } else if (swRegistration?.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      window.setTimeout(() => {
        reloadFresh();
      }, 2000);
      return;
    }

    // Fallback when version.json is ahead of sw.js or precache is holding an older shell
    if ('caches' in window) {
      const cacheKeys = await caches.keys().catch(() => [] as string[]);
      await Promise.all(
        cacheKeys
          .filter((key) => key.includes('workbox-precache') || key.includes('html'))
          .map((key) => caches.delete(key).catch(() => false))
      );
    }

    const confirmedNewer = Boolean(
      state.remoteVersion && isVersionNewer(state.remoteVersion, APP_VERSION)
    );
    if (confirmedNewer && swRegistration) {
      await swRegistration.unregister().catch(() => false);
    }

    await fetch('/', { cache: 'reload' }).catch(() => null);
    reloadFresh();
  } catch {
    reloadFresh();
  }
}

export function dismissUpdatePrompt(): void {
  setState({ dismissed: true });
}

export function usePWAUpdate() {
  const [snapshot, setSnapshot] = useState<UpdateState>(state);

  useEffect(() => {
    const onChange = () => setSnapshot(state);
    listeners.add(onChange);
    setSnapshot(state);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return {
    ...snapshot,
    appVersion: APP_VERSION,
    checkForUpdates,
    applyUpdate,
    dismissUpdatePrompt,
  };
}
