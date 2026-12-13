import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  isFirestoreAudioUrl,
  MusicTrackRecord,
  resolveMusicTrackPlayableUrl,
  subscribeActiveMusicTracks,
} from '../utils/musicTracks';

export type MusicLoopMode = 'all' | 'one';

type MusicContextValue = {
  tracks: MusicTrackRecord[];
  currentTrack: MusicTrackRecord | null;
  currentIndex: number;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  audioError: string | null;
  currentTime: number;
  duration: number;
  loopMode: MusicLoopMode;
  isExpanded: boolean;
  suppressFloatingUi: boolean;
  setIsExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  setSuppressFloatingUi: (hidden: boolean) => void;
  setSpeechDucking: (active: boolean) => void;
  setVideoSoundActive: (active: boolean) => void;
  togglePlay: () => void;
  playTrack: (trackId: string) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  toggleLoopMode: () => void;
};

const MusicContext = createContext<MusicContextValue | null>(null);

export const MusicProvider: React.FC<{
  activeCityId: string;
  children: React.ReactNode;
}> = ({ activeCityId, children }) => {
  const [rawTracks, setRawTracks] = useState<MusicTrackRecord[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loopMode, setLoopMode] = useState<MusicLoopMode>('all');
  const [isExpanded, setIsExpanded] = useState(false);
  const [suppressFloatingUi, setSuppressFloatingUi] = useState(false);
  const [speechDucked, setSpeechDucked] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const loadedTrackKeyRef = useRef<string | null>(null);
  const wantPlayRef = useRef(false);
  const loopModeRef = useRef<MusicLoopMode>(loopMode);
  loopModeRef.current = loopMode;

  useEffect(() => {
    const unsub = subscribeActiveMusicTracks((list) => {
      setRawTracks(list);
    });
    return () => unsub();
  }, []);

  // Prioritize active city tracks first (falling back smoothly to all Peru tracks)
  const tracks = useMemo(() => {
    const cityMatches: MusicTrackRecord[] = [];
    const generalMatches: MusicTrackRecord[] = [];
    const otherMatches: MusicTrackRecord[] = [];
    for (const track of rawTracks) {
      if (track.cityId === activeCityId) {
        cityMatches.push(track);
      } else if (track.cityId === 'all') {
        generalMatches.push(track);
      } else {
        otherMatches.push(track);
      }
    }
    return [...cityMatches, ...generalMatches, ...otherMatches];
  }, [rawTracks, activeCityId]);

  useEffect(() => {
    if (tracks.length === 0) {
      setCurrentTrackId(null);
      setIsPlaying(false);
      wantPlayRef.current = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      return;
    }
    setCurrentTrackId((prev) => {
      if (prev && tracks.some((t) => t.id === prev)) return prev;
      return tracks[0].id;
    });
  }, [tracks]);

  const currentIndex = useMemo(() => {
    if (!currentTrackId || tracks.length === 0) return -1;
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    return idx >= 0 ? idx : 0;
  }, [tracks, currentTrackId]);

  const currentTrack = useMemo(
    () => (currentIndex >= 0 ? tracks[currentIndex] ?? null : null),
    [tracks, currentIndex]
  );

  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;

  const nextTrack = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) return;
    const idx = currentIndexRef.current;
    const nextIdx = idx >= 0 ? (idx + 1) % list.length : 0;
    setAudioError(null);
    setCurrentTime(0);
    wantPlayRef.current = true;
    setCurrentTrackId(list[nextIdx].id);
  }, []);

  const prevTrack = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const idx = currentIndexRef.current;
    const prevIdx = idx >= 0 ? (idx - 1 + list.length) % list.length : 0;
    setAudioError(null);
    setCurrentTime(0);
    wantPlayRef.current = true;
    setCurrentTrackId(list[prevIdx].id);
  }, []);

  const playTrack = useCallback((trackId: string) => {
    if (!tracksRef.current.some((t) => t.id === trackId)) return;
    setAudioError(null);
    if (audioRef.current && currentTrackId === trackId) {
      if (audioRef.current.paused) {
        wantPlayRef.current = true;
        void audioRef.current.play().catch(() => {
          setIsPlaying(false);
        });
      }
      return;
    }
    setCurrentTime(0);
    wantPlayRef.current = true;
    setCurrentTrackId(trackId);
  }, [currentTrackId]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    setAudioError(null);
    if (audio.paused) {
      wantPlayRef.current = true;
      setIsLoadingAudio(true);
      void audio.play().catch(() => {
        wantPlayRef.current = false;
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setAudioError('Toca de nuevo para iniciar audio');
      });
    } else {
      wantPlayRef.current = false;
      audio.pause();
    }
  }, [currentTrack]);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const target = Math.max(0, Math.min(seconds, audio.duration || duration || 0));
    audio.currentTime = target;
    setCurrentTime(target);
  }, [duration]);

  const toggleLoopMode = useCallback(() => {
    setLoopMode((prev) => (prev === 'all' ? 'one' : 'all'));
  }, []);

  const setSpeechDucking = useCallback((active: boolean) => {
    setSpeechDucked(active);
  }, []);

  const setVideoSoundActive = useCallback((active: boolean) => {
    if (active && audioRef.current && !audioRef.current.paused) {
      wantPlayRef.current = false;
      audioRef.current.pause();
    }
  }, []);

  // Initialize persistent HTMLAudioElement once
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.crossOrigin = 'anonymous';
    audio.volume = 0.8;
    audioRef.current = audio;

    const onPlay = () => {
      setIsPlaying(true);
      setIsLoadingAudio(false);
      setAudioError(null);
    };
    const onPause = () => {
      setIsPlaying(false);
      setIsLoadingAudio(false);
    };
    const onWaiting = () => {
      setIsLoadingAudio(true);
    };
    const onCanPlay = () => {
      setIsLoadingAudio(false);
    };
    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsLoadingAudio(false);
    };
    const onError = () => {
      // Retry once without crossOrigin for external hosts lacking CORS headers
      if (audio.crossOrigin) {
        audio.crossOrigin = null;
        if (audio.src) {
          audio.load();
          if (wantPlayRef.current) {
            void audio.play().catch(() => {
              setIsLoadingAudio(false);
              setIsPlaying(false);
              setAudioError('error');
            });
          }
          return;
        }
      }
      wantPlayRef.current = false;
      setIsLoadingAudio(false);
      setIsPlaying(false);
      setAudioError('error');
    };
    const onEnded = () => {
      if (loopModeRef.current === 'one') {
        audio.currentTime = 0;
        setCurrentTime(0);
        void audio.play().catch(() => {
          setIsPlaying(false);
        });
        return;
      }
      const list = tracksRef.current;
      if (list.length <= 1) {
        audio.currentTime = 0;
        setCurrentTime(0);
        void audio.play().catch(() => {
          setIsPlaying(false);
        });
        return;
      }
      const idx = currentIndexRef.current;
      const nextIdx = idx >= 0 ? (idx + 1) % list.length : 0;
      wantPlayRef.current = true;
      setCurrentTime(0);
      setCurrentTrackId(list[nextIdx].id);
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      loadedTrackKeyRef.current = null;
      audioRef.current = null;
    };
  }, []);

  // Load new track URL whenever currentTrack changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack?.audioUrl) {
      loadedTrackKeyRef.current = null;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      return;
    }

    const trackKey = `${currentTrack.id}::${currentTrack.audioUrl}`;
    if (loadedTrackKeyRef.current === trackKey) return;
    loadedTrackKeyRef.current = trackKey;

    let cancelled = false;
    setAudioError(null);
    setCurrentTime(0);
    setDuration(currentTrack.durationSec || 0);

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    void (async () => {
      try {
        if (isFirestoreAudioUrl(currentTrack.audioUrl)) {
          setIsLoadingAudio(true);
        }
        const resolved = await resolveMusicTrackPlayableUrl(currentTrack.audioUrl);
        if (cancelled) {
          if (resolved.isObjectUrl) {
            URL.revokeObjectURL(resolved.src);
          }
          return;
        }
        if (resolved.isObjectUrl) {
          objectUrlRef.current = resolved.src;
        }
        audio.crossOrigin = null;
        audio.src = resolved.src;
        audio.load();

        if (wantPlayRef.current) {
          setIsLoadingAudio(true);
          await audio.play().catch(() => {
            wantPlayRef.current = false;
            setIsLoadingAudio(false);
            setIsPlaying(false);
          });
        } else {
          setIsLoadingAudio(false);
        }
      } catch {
        if (!cancelled) {
          wantPlayRef.current = false;
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setAudioError('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.audioUrl, currentTrack?.durationSec]);

  // Smooth volume ducking during spoken 360° audioguide narration
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = speechDucked ? 0.14 : 0.8;
  }, [speechDucked]);

  // MediaSession lock screen & Android 17 notification controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) {
      return;
    }
    try {
      const artworkSrc =
        currentTrack.coverUrl && /^https?:\/\//i.test(currentTrack.coverUrl)
          ? currentTrack.coverUrl
          : `${window.location.origin}/pwa-512x512.png`;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: 'Perú en 360°',
        artwork: [{ src: artworkSrc, sizes: '512x512', type: 'image/png' }],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        if (audioRef.current?.paused) togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (audioRef.current && !audioRef.current.paused) togglePlay();
      });
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seekTo(details.seekTime);
        }
      });
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [currentTrack, isPlaying, nextTrack, prevTrack, seekTo, togglePlay]);

  const value = useMemo<MusicContextValue>(
    () => ({
      tracks,
      currentTrack,
      currentIndex,
      isPlaying,
      isLoadingAudio,
      audioError,
      currentTime,
      duration,
      loopMode,
      isExpanded,
      suppressFloatingUi,
      setIsExpanded,
      setSuppressFloatingUi,
      setSpeechDucking,
      setVideoSoundActive,
      togglePlay,
      playTrack,
      nextTrack,
      prevTrack,
      seekTo,
      toggleLoopMode,
    }),
    [
      tracks,
      currentTrack,
      currentIndex,
      isPlaying,
      isLoadingAudio,
      audioError,
      currentTime,
      duration,
      loopMode,
      isExpanded,
      suppressFloatingUi,
      setSpeechDucking,
      setVideoSoundActive,
      togglePlay,
      playTrack,
      nextTrack,
      prevTrack,
      seekTo,
      toggleLoopMode,
    ]
  );

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) {
    throw new Error('useMusic must be used inside MusicProvider');
  }
  return ctx;
}
