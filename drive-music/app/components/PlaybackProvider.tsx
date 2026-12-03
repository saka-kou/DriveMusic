"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import { usePathname } from "next/navigation";
import SpotifyPlayer, {
  type PlaybackControls,
  type PlaybackSnapshot,
  type Track,
} from "./SpotifyPlayer";
import styles from "./playback.module.css";

const PLAYLIST_STORAGE_KEY = "drive-music-playlist";
const FAVORITES_STORAGE_KEY = "drive-music-favorites";

type PlaybackContextValue = {
  playlist: Track[];
  setPlaylist: Dispatch<SetStateAction<Track[]>>;
  addTrack: (track: Track) => void;
  removeTrack: (id: string) => void;
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string) => void;
  playTrack: (track: Track) => void;
  playback: PlaybackSnapshot;
  controls: PlaybackControls | null;
  isLoggedIn: boolean | null;
};

const emptyPlayback: PlaybackSnapshot = {
  currentTrack: null,
  isPlaying: false,
  position: 0,
  duration: 0,
  isReady: false,
};

const PlaybackContext = createContext<PlaybackContextValue | null>(null);

export function usePlayback() {
  const context = useContext(PlaybackContext);
  if (!context) throw new Error("usePlayback must be used within PlaybackProvider");
  return context;
}

function PersistentPlayer() {
  const pathname = usePathname();
  const { playlist, request, isLoggedIn, setPlayback, setControls } = usePlaybackInternal();

  if (!isLoggedIn) return null;

  return (
    <div className={pathname === "/music" ? styles.visiblePlayer : styles.hiddenPlayer}>
      <SpotifyPlayer
        tracks={playlist}
        autoPlayTrack={request}
        onPlaybackChange={setPlayback}
        onControlsChange={setControls}
      />
    </div>
  );
}

type InternalPlaybackContextValue = PlaybackContextValue & {
  request: Track | null;
  setPlayback: (playback: PlaybackSnapshot) => void;
  setControls: (controls: PlaybackControls) => void;
};

const InternalPlaybackContext = createContext<InternalPlaybackContextValue | null>(null);

function usePlaybackInternal() {
  const context = useContext(InternalPlaybackContext);
  if (!context) throw new Error("PlaybackProvider is missing");
  return context;
}

export default function PlaybackProvider({ children }: { children: ReactNode }) {
  const [playlist, setPlaylist] = useState<Track[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [loaded, setLoaded] = useState(false);
  const [request, setRequest] = useState<Track | null>(null);
  const [playback, setPlayback] = useState(emptyPlayback);
  const [controls, setControls] = useState<PlaybackControls | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const storedPlaylist = localStorage.getItem(PLAYLIST_STORAGE_KEY);
      const parsedPlaylist: unknown = storedPlaylist ? JSON.parse(storedPlaylist) : [];
      if (Array.isArray(parsedPlaylist)) setPlaylist(parsedPlaylist as Track[]);

      const storedFavorites = localStorage.getItem(FAVORITES_STORAGE_KEY);
      const parsedFavorites: unknown = storedFavorites ? JSON.parse(storedFavorites) : [];
      if (Array.isArray(parsedFavorites)) setFavorites(new Set(parsedFavorites.filter((id): id is string => typeof id === "string")));
    } catch {
      localStorage.removeItem(PLAYLIST_STORAGE_KEY);
      localStorage.removeItem(FAVORITES_STORAGE_KEY);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(PLAYLIST_STORAGE_KEY, JSON.stringify(playlist));
  }, [loaded, playlist]);

  useEffect(() => {
    if (loaded) localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
  }, [favorites, loaded]);

  useEffect(() => {
    let active = true;
    fetch("/api/spotify/me", { cache: "no-store" })
      .then((response) => {
        if (active) setIsLoggedIn(response.ok);
      })
      .catch(() => {
        if (active) setIsLoggedIn(false);
      });
    return () => { active = false; };
  }, []);

  const addTrack = useCallback((track: Track) => {
    setPlaylist((current) => current.some((item) => item.id === track.id) ? current : [...current, track]);
  }, []);
  const removeTrack = useCallback((id: string) => {
    setPlaylist((current) => current.filter((track) => track.id !== id));
  }, []);
  const isFavorite = useCallback((id: string) => favorites.has(id), [favorites]);
  const toggleFavorite = useCallback((id: string) => {
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const playTrack = useCallback((track: Track) => setRequest({ ...track }), []);

  const publicValue = useMemo<PlaybackContextValue>(() => ({
    playlist,
    setPlaylist,
    addTrack,
    removeTrack,
    isFavorite,
    toggleFavorite,
    playTrack,
    playback,
    controls,
    isLoggedIn,
  }), [addTrack, controls, isFavorite, isLoggedIn, playTrack, playback, playlist, removeTrack, setPlaylist, toggleFavorite]);
  const internalValue = useMemo<InternalPlaybackContextValue>(() => ({
    ...publicValue,
    request,
    setPlayback,
    setControls,
  }), [publicValue, request]);

  return (
    <InternalPlaybackContext.Provider value={internalValue}>
      <PlaybackContext.Provider value={publicValue}>
        {children}
      </PlaybackContext.Provider>
      <PersistentPlayer />
    </InternalPlaybackContext.Provider>
  );
}
