import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type PWAInstallSnapshot = {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
};

let snapshot: PWAInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
};

let storeInitialized = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function initPWAInstallStore() {
  if (storeInitialized || typeof window === 'undefined') return;
  storeInitialized = true;

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const userAgent = window.navigator.userAgent.toLowerCase();
  const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);

  snapshot = {
    ...snapshot,
    isInstalled: isStandalone,
    isIOS: isIOSDevice,
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    snapshot = {
      ...snapshot,
      deferredPrompt: e as BeforeInstallPromptEvent,
    };
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    snapshot = {
      ...snapshot,
      isInstalled: true,
      deferredPrompt: null,
    };
    notifyListeners();
  });
}

export function usePWAInstall() {
  initPWAInstallStore();
  const [state, setState] = useState<PWAInstallSnapshot>(snapshot);

  useEffect(() => {
    const onUpdate = () => setState(snapshot);
    listeners.add(onUpdate);
    setState(snapshot);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const install = async () => {
    if (!snapshot.deferredPrompt) return false;
    await snapshot.deferredPrompt.prompt();
    const { outcome } = await snapshot.deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      snapshot = {
        ...snapshot,
        isInstalled: true,
        deferredPrompt: null,
      };
      notifyListeners();
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!state.deferredPrompt,
    isInstalled: state.isInstalled,
    isIOS: state.isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
