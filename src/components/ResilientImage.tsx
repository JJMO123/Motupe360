import { RefreshCw, WifiOff } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

type ResilientImageProps = {
  src: string;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  loading?: 'lazy' | 'eager';
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  retryLabel?: string;
  errorLabel?: string;
  timeoutMs?: number;
  insideInteractive?: boolean;
  compact?: boolean;
};

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  wrapperClassName = 'relative h-full w-full overflow-hidden',
  loading = 'lazy',
  referrerPolicy,
  retryLabel = 'Reintentar',
  errorLabel = 'No se pudo cargar la imagen',
  timeoutMs = 12000,
  insideInteractive = false,
  compact = false,
}) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!src) {
      setStatus('error');
      return;
    }

    setStatus('loading');

    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setStatus('loaded');
      return;
    }

    // Timeout only applies to remote/local HTTP assets that stall on slow networks
    if (src.startsWith('data:')) {
      return;
    }

    const timer = window.setTimeout(() => {
      setStatus((curr) => (curr === 'loading' ? 'error' : curr));
    }, timeoutMs);

    return () => window.clearTimeout(timer);
  }, [src, retryCount, timeoutMs]);

  const effectiveSrc = (() => {
    if (!src || retryCount === 0 || src.startsWith('data:') || src.startsWith('blob:')) {
      return src;
    }
    const separator = src.includes('?') ? '&' : '?';
    return `${src}${separator}_r=${retryCount}`;
  })();

  const handleRetry = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setStatus('loading');
    setRetryCount((prev) => prev + 1);
  };

  return (
    <div className={wrapperClassName}>
      {status !== 'error' && effectiveSrc ? (
        <img
          key={`${src}-${retryCount}`}
          ref={imgRef}
          src={effectiveSrc}
          alt={alt}
          loading={loading}
          referrerPolicy={referrerPolicy}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={className}
        />
      ) : null}

      {status === 'loading' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-pulse bg-[#EFECE6]/45 dark:bg-[#28262C]/55"
        />
      )}

      {status === 'error' && (
        <div
          className={`absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#EFECE6] text-center text-[#4A4752] dark:bg-[#28262C] dark:text-[#C6C2CE] ${
            compact ? 'gap-1 p-1' : 'gap-2 px-3 py-3'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {compact ? (
            insideInteractive ? (
              <span
                role="button"
                tabIndex={0}
                title={`${errorLabel} · ${retryLabel}`}
                aria-label={retryLabel}
                onClick={handleRetry}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleRetry(e);
                  }
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2DFE7] bg-white text-[#FF5412] shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#f3cf1f] cursor-pointer"
              >
                <RefreshCw size={13} />
              </span>
            ) : (
              <button
                type="button"
                title={`${errorLabel} · ${retryLabel}`}
                aria-label={retryLabel}
                onClick={handleRetry}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2DFE7] bg-white text-[#FF5412] shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#f3cf1f] cursor-pointer"
              >
                <RefreshCw size={13} />
              </button>
            )
          ) : (
            <>
              <WifiOff size={20} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
              <span className="line-clamp-2 text-[11px] font-semibold leading-snug text-[#161517] dark:text-[#F7F6F2]">
                {errorLabel}
              </span>
              {insideInteractive ? (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={handleRetry}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      handleRetry(e);
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-white px-3 py-1.5 text-[11px] font-bold text-[#161517] shadow-xs transition-colors hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f] cursor-pointer"
                >
                  <RefreshCw size={12} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  <span>{retryLabel}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-white px-3 py-1.5 text-[11px] font-bold text-[#161517] shadow-xs transition-colors hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f] cursor-pointer"
                >
                  <RefreshCw size={12} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  <span>{retryLabel}</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
