import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initPWAUpdater } from './utils/pwaUpdates';
import './index.css';

function verifyStylesheetAndRecover(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const cleanRecoveryParam = () => {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('_r')) {
        url.searchParams.delete('_r');
        changed = true;
      }
      if (url.searchParams.has('_upd')) {
        url.searchParams.delete('_upd');
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', url.toString());
      }
    } catch {
      // Ignore history API issues
    }
  };

  const checkCss = () => {
    try {
      const loaded = window
        .getComputedStyle(document.documentElement)
        .getPropertyValue('--app-css-loaded')
        .trim();

      if (loaded === '1') {
        try {
          sessionStorage.removeItem('peruen360_css_recover');
        } catch {
          // Ignore storage issues
        }
        cleanRecoveryParam();
        return;
      }

      let alreadyAttempted = false;
      try {
        alreadyAttempted = sessionStorage.getItem('peruen360_css_recover') === '1';
      } catch {
        alreadyAttempted = true;
      }
      if (alreadyAttempted || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return;
      }

      try {
        sessionStorage.setItem('peruen360_css_recover', '1');
      } catch {
        // Ignore storage issues
      }

      void (async () => {
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(
              keys
                .filter((k) => k.includes('workbox-precache') || k.includes('html'))
                .map((k) => caches.delete(k))
            );
          }
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
          }
        } catch {
          // Ignore cache cleanup errors
        } finally {
          const url = new URL(window.location.href);
          url.searchParams.set('_r', String(Date.now()));
          window.location.replace(url.toString());
        }
      })();
    } catch {
      // Ignore unexpected DOM errors
    }
  };

  if (document.readyState === 'complete') {
    window.setTimeout(checkCss, 250);
  } else {
    window.addEventListener('load', () => window.setTimeout(checkCss, 250), { once: true });
  }
}

initPWAUpdater();
verifyStylesheetAndRecover();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
