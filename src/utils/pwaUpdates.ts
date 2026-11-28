import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export const APP_VERSION = '1.1.0';

export type UpdateCheckStatus = 'idle' | 'up-to-date' | 'offline' | 'updating';

type UpdateState = {
  needRefresh: boolean;
  dismissed: boolean;
  checking: boolean;
  checkStatus: UpdateCheckStatus;
};

let state: UpdateState = {
  needRefresh: false,
  dismissed: false,
  checking: false,
  checkStatus: 'idle',
};

const listeners = new Set<() => void>();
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

function waitForWaitingWorker(
  reg: ServiceWorkerRegistration,
  timeoutMs = 3500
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

async function runBackgroundUpdateCheck() {
  if (!swRegistration || typeof navigator === 'undefined' || !navigator.onLine) return;
  const now = Date.now();
  if (now - lastAutoCheckAt < 60_000) return;
  lastAutoCheckAt = now;

  try {
    await swRegistration.update();
    if (swRegistration.waiting) {
      setState({ needRefresh: true, dismissed: false });
    }
  } catch {
    // Ignore background update check failures when offline or switching networks
  }
}

export function initPWAUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      setState({
        needRefresh: true,
        dismissed: false,
        checking: false,
        checkStatus: 'idle',
      });
    },
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration;
      if (registration?.waiting) {
        setState({ needRefresh: true, dismissed: false });
      }
    },
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.checkStatus === 'updating') {
        window.location.reload();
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
  }, 20 * 60 * 1000);
}

export async function checkForUpdates(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setState({ checking: false, checkStatus: 'offline' });
    return;
  }

  setState({ checking: true, checkStatus: 'idle' });

  try {
    if (!swRegistration && 'serviceWorker' in navigator) {
      swRegistration = await navigator.serviceWorker.getRegistration();
    }

    if (swRegistration) {
      await swRegistration.update();
      const hasWaiting = await waitForWaitingWorker(swRegistration);
      if (hasWaiting) {
        setState({
          needRefresh: true,
          dismissed: false,
          checking: false,
          checkStatus: 'idle',
        });
        return;
      }
    } else {
      await fetch('/manifest.webmanifest', { cache: 'no-store' }).catch(() => null);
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
    if (updateSWFn) {
      await updateSWFn(true);
      window.setTimeout(() => {
        window.location.reload();
      }, 2500);
      return;
    }
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(() => {
        window.location.reload();
      }, 1500);
      return;
    }
    window.location.reload();
  } catch {
    window.location.reload();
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
