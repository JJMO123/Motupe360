import {
  ChevronDown,
  ChevronUp,
  Disc3,
  FileText,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { TabKey } from './BottomTabBar';
import { useMusic } from '../context/MusicContext';
import { getCityById, useAllCities } from '../data/cities';
import { uiText } from '../i18n/translations';
import type { Language } from '../types/app';
import { formatDurationLabel } from '../utils/musicTracks';

type MiniMusicPlayerProps = {
  lang: Language;
  screen: 'welcome' | 'tabs' | 'photo360';
  activeTab?: TabKey;
  modalOpen?: boolean;
};

export const MiniMusicPlayer: React.FC<MiniMusicPlayerProps> = ({
  lang,
  screen,
  activeTab,
  modalOpen = false,
}) => {
  const {
    tracks,
    currentTrack,
    isPlaying,
    isLoadingAudio,
    audioError,
    currentTime,
    duration,
    loopMode,
    isExpanded,
    suppressFloatingUi,
    setIsExpanded,
    togglePlay,
    playTrack,
    nextTrack,
    prevTrack,
    seekTo,
    toggleLoopMode,
  } = useMusic();

  const allCities = useAllCities();
  const [showLyrics, setShowLyrics] = useState(false);
  const t = uiText[lang];

  const cityNameById = useMemo(() => {
    const map = new Map<string, string>();
    map.set('all', lang === 'en' ? 'All Peru' : 'Todo el Perú');
    for (const c of allCities) {
      map.set(c.id, c.shortName);
    }
    return map;
  }, [allCities, lang]);

  if (tracks.length === 0 || !currentTrack || suppressFloatingUi || modalOpen) {
    return null;
  }

  const effectiveDuration = duration > 0 ? duration : currentTrack.durationSec || 0;
  const cityLabel =
    cityNameById.get(currentTrack.cityId) ?? getCityById(currentTrack.cityId).shortName;

  const isMapTab = screen === 'tabs' && activeTab === 'map';
  const collapsedPosClass = isMapTab
    ? 'top-[calc(64px+env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))]'
    : screen === 'tabs'
      ? 'bottom-[calc(76px+env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] sm:right-5'
      : screen === 'welcome'
        ? 'bottom-[max(4.75rem,calc(4.25rem+env(safe-area-inset-bottom)))] right-[max(1rem,env(safe-area-inset-right))] sm:right-6'
        : 'bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))]';

  const expandedPosClass =
    screen === 'tabs'
      ? 'bottom-[calc(76px+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-5 sm:w-[368px]'
      : 'bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-5 sm:w-[368px]';

  if (!isExpanded) {
    return (
      <div
        className={`fixed z-40 flex max-w-[260px] items-center gap-1 rounded-full border border-[#E2DFE7] bg-white/95 p-1 pr-2 shadow-[0_10px_28px_rgba(22,21,23,0.16)] backdrop-blur-md transition-transform duration-150 dark:border-[#34313A] dark:bg-[#1F1E22]/95 dark:shadow-[0_12px_32px_rgba(0,0,0,0.55)] ${collapsedPosClass}`}
      >
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? t.musicPauseBtn : t.musicPlayBtn}
          title={isPlaying ? t.musicPauseBtn : t.musicPlayBtn}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-sm transition-transform active:scale-95 cursor-pointer"
        >
          {isLoadingAudio ? (
            <Loader2 size={18} className="animate-spin" />
          ) : isPlaying ? (
            <Pause size={18} fill="currentColor" />
          ) : (
            <Play size={18} fill="currentColor" className="translate-x-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          aria-label={t.musicExpandAria}
          title={t.musicExpandAria}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-full pl-1 pr-1.5 text-left transition-colors hover:bg-[#EFECE6]/70 dark:hover:bg-[#28262C]/80 cursor-pointer"
        >
          {currentTrack.coverUrl ? (
            <img
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              referrerPolicy="no-referrer"
              className={`h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#E2DFE7] dark:ring-[#34313A] ${
                isPlaying ? 'animate-[spin_8s_linear_infinite]' : ''
              }`}
            />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFECE6] text-[#FF5412] dark:bg-[#28262C] dark:text-[#f3cf1f]">
              <Disc3
                size={16}
                className={isPlaying ? 'animate-[spin_6s_linear_infinite]' : ''}
              />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold leading-tight text-[#161517] dark:text-[#F7F6F2]">
              {currentTrack.title}
            </p>
            <p className="truncate text-[10px] font-medium leading-tight text-[#6F6A7A] dark:text-[#948F9E]">
              {cityLabel} · {isPlaying ? formatDurationLabel(currentTime) : t.musicPlayerSubtitle}
            </p>
          </div>

          <ChevronUp size={16} className="shrink-0 text-[#4A4752] dark:text-[#C6C2CE]" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={t.musicPlayerTitle}
      className={`fixed z-40 rounded-2xl border border-[#E2DFE7] bg-white/98 p-4 text-[#161517] shadow-[0_18px_48px_rgba(22,21,23,0.22)] backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/98 dark:text-[#F7F6F2] dark:shadow-[0_18px_48px_rgba(0,0,0,0.65)] ${expandedPosClass}`}
    >
      {/* Top Track Info Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {currentTrack.coverUrl ? (
            <img
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              referrerPolicy="no-referrer"
              className="h-12 w-12 shrink-0 rounded-xl border border-[#E2DFE7] object-cover dark:border-[#34313A]"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5412] via-[#F42B6E] to-[#f3cf1f] text-white shadow-sm">
              <Music2 size={22} />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h3 className="font-display truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
              {currentTrack.title}
            </h3>
            <p className="mt-0.5 truncate text-xs text-[#4A4752] dark:text-[#C6C2CE]">
              {currentTrack.artist} · {cityLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(false)}
          aria-label={t.musicCollapseAria}
          title={t.musicCollapseAria}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] text-[#4A4752] transition-colors hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2] cursor-pointer"
        >
          <ChevronDown size={18} />
        </button>
      </div>

      {/* Scrubbing Timeline */}
      <div className="mt-3">
        <input
          type="range"
          min={0}
          max={effectiveDuration > 0 ? effectiveDuration : 1}
          step={1}
          value={Math.min(currentTime, effectiveDuration > 0 ? effectiveDuration : 1)}
          onChange={(e) => seekTo(Number(e.target.value))}
          aria-label={currentTrack.title}
          className="h-2 w-full accent-[#FF5412] dark:accent-[#f3cf1f] cursor-pointer"
        />
        <div className="mt-1 flex items-center justify-between text-[11px] font-semibold tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
          <span>{formatDurationLabel(currentTime)}</span>
          <span>{formatDurationLabel(effectiveDuration)}</span>
        </div>
      </div>

      {audioError && (
        <p className="mt-2 rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-[11px] font-medium text-red-700 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-300">
          {t.musicTrackError}
        </p>
      )}

      {/* Main Transport Controls (>= 44px touch targets) */}
      <div className="mt-2 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={toggleLoopMode}
          aria-label={loopMode === 'one' ? t.musicLoopOne : t.musicLoopAll}
          title={loopMode === 'one' ? t.musicLoopOne : t.musicLoopAll}
          className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
            loopMode === 'one'
              ? 'border-[#E5BD0F] bg-[#FFF7DF] text-[#9E7B00] dark:border-[#f3cf1f]/60 dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]'
              : 'border-transparent text-[#6F6A7A] hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2]'
          }`}
        >
          {loopMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevTrack}
            aria-label={t.musicPrevBtn}
            title={t.musicPrevBtn}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] text-[#161517] transition-colors hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
          >
            <SkipBack size={18} />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? t.musicPauseBtn : t.musicPlayBtn}
            title={isPlaying ? t.musicPauseBtn : t.musicPlayBtn}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-[0_8px_20px_rgba(244,43,110,0.35)] transition-transform active:scale-95 cursor-pointer"
          >
            {isLoadingAudio ? (
              <Loader2 size={20} className="animate-spin" />
            ) : isPlaying ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" className="translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            aria-label={t.musicNextBtn}
            title={t.musicNextBtn}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] text-[#161517] transition-colors hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
          >
            <SkipForward size={18} />
          </button>
        </div>

        {currentTrack.lyrics ? (
          <button
            type="button"
            onClick={() => setShowLyrics((prev) => !prev)}
            aria-pressed={showLyrics}
            aria-label={showLyrics ? t.musicHideLyricsBtn : t.musicLyricsBtn}
            title={showLyrics ? t.musicHideLyricsBtn : t.musicLyricsBtn}
            className={`flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-colors cursor-pointer ${
              showLyrics
                ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                : 'border-[#E2DFE7] bg-[#F7F6F2] text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60'
            }`}
          >
            <FileText size={15} />
            <span className="hidden xs:inline">{t.musicLyricsBtn}</span>
          </button>
        ) : (
          <div className="h-11 w-11 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Optional Lyrics Drawer */}
      {showLyrics && currentTrack.lyrics && (
        <div className="mt-3 max-h-32 overflow-y-auto rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3 text-xs leading-relaxed whitespace-pre-line text-[#4A4752] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#C6C2CE]">
          {currentTrack.lyrics}
        </div>
      )}

      {/* Playlist Queue */}
      <div className="mt-3 border-t border-[#ECE8F0] pt-2.5 dark:border-[#2A2830]">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[#6F6A7A] dark:text-[#948F9E]">
          <span className="flex items-center gap-1.5">
            <ListMusic size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
            <span>{t.musicPlaylistTitle}</span>
          </span>
          <span className="tabular-nums">{tracks.length}</span>
        </div>

        <div className="max-h-40 divide-y divide-[#ECE8F0] overflow-y-auto pr-0.5 dark:divide-[#2A2830]">
          {tracks.map((track, idx) => {
            const isCurrent = track.id === currentTrack.id;
            const trackCity = cityNameById.get(track.cityId) ?? getCityById(track.cityId).shortName;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => playTrack(track.id)}
                className={`flex min-h-[46px] w-full items-center justify-between gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#FFF5F2] dark:bg-[#2A2426]'
                    : 'hover:bg-[#F7F6F2] dark:hover:bg-[#28262C]'
                }`}
              >
                <span
                  className={`w-5 shrink-0 text-center text-[11px] font-bold tabular-nums ${
                    isCurrent
                      ? 'text-[#D92D4C] dark:text-[#f3cf1f]'
                      : 'text-[#6F6A7A] dark:text-[#948F9E]'
                  }`}
                >
                  {isCurrent && isPlaying ? '▶' : idx + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-xs font-bold ${
                      isCurrent
                        ? 'text-[#D92D4C] dark:text-[#f3cf1f]'
                        : 'text-[#161517] dark:text-[#F7F6F2]'
                    }`}
                  >
                    {track.title}
                  </p>
                  <p className="truncate text-[10px] text-[#6F6A7A] dark:text-[#948F9E]">
                    {track.artist} · {trackCity}
                  </p>
                </div>

                {track.durationSec > 0 && (
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                    {formatDurationLabel(track.durationSec)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
