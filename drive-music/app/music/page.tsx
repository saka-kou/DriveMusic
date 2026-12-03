"use client";

import { useEffect, useRef, useState } from "react";

import type { FormEvent } from "react";
import Link from "next/link";
import { usePlayback } from "@/app/components/PlaybackProvider";
import styles from "./music.module.css";


type Track = {
  id: string;
  name: string;
  artists: { name: string }[];
  album: { name: string; images: { url: string }[] };
};


type SpotifyUser = { display_name?: string | null };

const mockTracks = [
  { name: "ハチミツ", artist: "aiko" },
  { name: "勿忘", artist: "Awesome City Club" },
  { name: "夏の恋人", artist: "SHISHAMO" },
  { name: "片思い", artist: "miwa" },
  { name: "夏の恋人", artist: "SHISHAMO" },
  { name: "君がくれた夏", artist: "レオ" },
];

type TrackSearchResponse = {
  results?: Array<{ tracks?: { items?: Track[] } }>;
};

function mockTrack(entry: (typeof mockTracks)[number], index: number): Track {
  return {
    id: `mock-${index}-${entry.name}`,
    name: entry.name,
    artists: [{ name: entry.artist }],
    album: { name: "", images: [] },
  };
}

export default function MusicPage() {
  const {
    playlist,
    addTrack,
    removeTrack,
    isFavorite,
    toggleFavorite,
    playTrack: requestPlayTrack,
    playback,
    controls,
    isLoggedIn,
  } = usePlayback();
  const [userName, setUserName] = useState("");
  const [query, setQuery] = useState("");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [presetTracks, setPresetTracks] = useState<Track[]>(() => mockTracks.map(mockTrack));
  const [searchStarted, setSearchStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [swipedTrackId, setSwipedTrackId] = useState<string | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/spotify/me", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as SpotifyUser;
      })
      .then((user) => {
        if (!active) return;
        if (user) setUserName(user.display_name || "Spotifyユーザー");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("drive-music-swipe-tutorial-seen")) setShowTutorial(true);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/spotify/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ queries: mockTracks.map(({ name, artist }) => `${name} ${artist}`) }),
      cache: "no-store",
    })
      .then(async (response) => {
        const data = (await response.json()) as TrackSearchResponse;
        if (!response.ok || !data.results) return;
        const matchedTracks = mockTracks.map((entry, index) => {
          const items = data.results?.[index]?.tracks?.items ?? [];
          const normalizedName = entry.name.toLocaleLowerCase();
          const normalizedArtist = entry.artist.toLocaleLowerCase();
          return items.find((track) =>
            track.name.toLocaleLowerCase() === normalizedName &&
            track.artists.some((artist) => artist.name.toLocaleLowerCase() === normalizedArtist) &&
            Boolean(track.album.images[0]?.url),
          ) ?? items.find((track) => Boolean(track.album.images[0]?.url)) ?? mockTrack(entry, index);
        });
        if (active) setPresetTracks(matchedTracks);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function searchMusic(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!query.trim()) {
      setSearchStarted(true);
      setTracks([]);
      setError("曲名またはアーティスト名を入力してください。");
      return;
    }

    setSearchStarted(true);
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/spotify/search?q=${encodeURIComponent(query.trim())}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "検索に失敗しました。");
      setTracks(data.tracks?.items ?? []);
    } catch (cause) {
      setTracks([]);
      setError(cause instanceof Error ? cause.message : "検索に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  function playSelectedTrack(track: Track) {
    if (!isLoggedIn) {
      window.location.assign(`/auth/login?returnTo=${encodeURIComponent("/music")}`);
      return;
    }
    requestPlayTrack(track);
    setNotice(`${track.name} を再生します。`);
  }

  async function playMockTrack(name: string, artist: string) {
    if (!isLoggedIn) {
      window.location.assign(`/auth/login?returnTo=${encodeURIComponent("/music")}`);
      return;
    }
    try {
      const response = await fetch(
        `/api/spotify/search?q=${encodeURIComponent(`${name} ${artist}`)}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      const match: Track | undefined = (data.tracks?.items ?? []).find(
        (track: Track) => track.name === name && track.artists.some((item) => item.name === artist),
      ) ?? data.tracks?.items?.[0];
      if (!response.ok || !match) throw new Error("再生できる曲が見つかりませんでした。");
      playSelectedTrack(match);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "曲を再生できませんでした。");
    }
  }

  function addToPlaylist(track: Track) {
    if (playlist.some((item) => item.id === track.id)) return;
    addTrack(track);
    setNotice(`「${track.name}」をこの画面のプレイリストに追加しました。`);
  }

  function dismissTutorial() {
    localStorage.setItem("drive-music-swipe-tutorial-seen", "1");
    setShowTutorial(false);
  }

  function finishSwipe(trackId: string, endX: number) {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null) return;
    const delta = endX - startX;
    if (delta < -35) setSwipedTrackId(trackId);
    if (delta > 35) setSwipedTrackId(null);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/home" className={styles.back} aria-label="ホームに戻る">
          <span className={styles.backIcon} aria-hidden="true">‹</span>
        </Link>
        <h1>PLAYLIST</h1>
        <span className={styles.headerSpacer} />
      </header>

      <section className={styles.carStereo} aria-label="車載プレイヤー">
        <span className={`${styles.sideMirror} ${styles.leftMirror}`} aria-hidden="true" />
        <span className={`${styles.sideMirror} ${styles.rightMirror}`} aria-hidden="true" />
        <div className={styles.radioDisplay}>
          <img
            className={styles.radioCover}
            src={playback.currentTrack?.album.images[0]?.url ?? "/figma/decor/home-superstar-cover.png"}
            alt={playback.currentTrack ? `${playback.currentTrack.name}のジャケット` : ""}
          />
          <div className={styles.radioTrack}>
            <strong>{playback.currentTrack?.name ?? "再生中の曲"}</strong>
            <small>{playback.currentTrack?.artists.map((artist) => artist.name).join(", ") ?? "曲を選ぶと表示されます"}</small>
            <input
              className={styles.radioSeek}
              type="range"
              min={0}
              max={playback.duration || 1}
              value={Math.min(playback.position, playback.duration || 1)}
              onChange={(event) => void controls?.seekTo(Number(event.target.value))}
              disabled={!playback.duration}
              aria-label="再生位置"
            />
          </div>
        </div>
        <div className={styles.radioSpeakers} aria-hidden="true"><i /><span /><i /></div>
        <div className={styles.radioDeck} aria-hidden="true"><span /><span /></div>
      </section>

      {showTutorial && (
        <aside className={styles.tutorial} role="status">
          <span>スライドでいいねと消去が表示されるよ！</span>
          <button type="button" onClick={dismissTutorial} aria-label="チュートリアルを閉じる">×</button>
        </aside>
      )}

      <form className={styles.searchForm} onSubmit={searchMusic}>
        <label className={styles.searchBox}>
          <span aria-hidden="true">♫</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setSearchStarted(true)}
            placeholder="曲名またはアーティストを検索してください"
            aria-label="曲名またはアーティストを検索してください"
          />
        </label>
        <button className={styles.searchButton} type="submit" disabled={loading}>
          {loading ? "検索中" : "検索"}
        </button>
      </form>

      <section className={styles.results} aria-label="検索結果">
        {error && <p className={styles.message} role="alert">{error}</p>}
        {searchStarted && !loading && !error && tracks.length === 0 && (
          <p className={styles.message}>検索結果がここに表示されます。</p>
        )}
        {tracks.map((track, index) => {
          const added = playlist.some((item) => item.id === track.id);
          return (
            <div className={styles.resultRow} key={track.id}>
              <button
                className={styles.trackButton}
                type="button"
                onClick={() => playSelectedTrack(track)}
                aria-label={`${track.name} / ${track.artists.map((artist) => artist.name).join(", ")} を再生`}
              >
                <span className={styles.trackNumber}>{index + 1}</span>
                {track.album.images[0]?.url ? (
                  <img className={styles.cover} src={track.album.images[0].url} alt="" />
                ) : (
                  <span className={styles.coverPlaceholder} aria-hidden="true">♫</span>
                )}
                <span className={styles.trackInfo}>
                  <strong>{track.name}</strong>
                  <small>{track.artists.map((artist) => artist.name).join(", ")}</small>
                </span>
              </button>
              <button
                className={styles.heartButton}
                type="button"
                disabled
                aria-label="お気に入り（表示のみ）"
                title="お気に入り（表示のみ）"
              >♥</button>
              <button
                className={`${styles.addButton} ${added ? styles.added : ""}`}
                type="button"
                onClick={() => addToPlaylist(track)}
                disabled={added}
                aria-label={added ? "プレイリストに追加済み" : "プレイリストに追加"}
              ><span className={styles.addIcon} aria-hidden="true">{added ? "✓" : "+"}</span></button>
            </div>
          );
        })}
      </section>

      <section className={styles.playlist} aria-label="画面内プレイリスト">
        <div className={styles.playlistHeading}>
          <h2>PLAYLIST</h2>
          <span>next</span>
        </div>
        {playlist.length > 0 && (
          <div className={styles.playlistAdded}>
            {playlist.map((track, index) => (
              <div className={styles.swipeRow} key={track.id} onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => finishSwipe(track.id, event.changedTouches[0]?.clientX ?? 0)}>
                {swipedTrackId === track.id && (
                  <div className={styles.swipeActions}>
                    <button type="button" className={isFavorite(track.id) ? styles.favoriteActive : ""} onClick={() => toggleFavorite(track.id)} aria-label={isFavorite(track.id) ? "お気に入りを解除" : "お気に入りに追加"}>♥</button>
                    <button type="button" onClick={() => { removeTrack(track.id); setSwipedTrackId(null); }} aria-label="プレイリストから削除">×</button>
                  </div>
                )}
                <button type="button" className={`${styles.playlistRow} ${swipedTrackId === track.id ? styles.rowSwiped : ""} ${playback.currentTrack?.id === track.id && playback.isPlaying ? styles.rowPlaying : ""}`} onClick={() => playSelectedTrack(track)}>
                  <span className={styles.trackNumber}>{index + 1}</span>
                  {track.album.images[0]?.url ? <img className={styles.cover} src={track.album.images[0].url} alt="" /> : <span className={styles.coverPlaceholder}>♫</span>}
                  <span className={styles.trackInfo}><strong>{track.name}</strong><small>{track.artists.map((artist) => artist.name).join(", ")}</small></span>
                </button>
              </div>
            ))}
          </div>
        )}
        {presetTracks.map((track, index) => (
          <button
            type="button"
            className={styles.mockRow}
            key={`${track.id}-${index}`}
            onClick={() => track.id.startsWith("mock-")
              ? void playMockTrack(track.name, track.artists[0]?.name ?? "")
              : playSelectedTrack(track)}
            aria-label={`${track.name} / ${track.artists.map((artist) => artist.name).join(", ")} を再生`}
          >
            <span className={styles.trackNumber}>{index + 2}</span>
            {track.album.images[0]?.url
              ? <img className={styles.cover} src={track.album.images[0].url} alt={`${track.album.name}のジャケット`} />
              : <span className={styles.mockCover} aria-hidden="true">♫</span>}
            <span className={styles.trackInfo}>
              <strong>{track.name}</strong>
              <small>{track.artists.map((artist) => artist.name).join(", ")}</small>
            </span>
          </button>
        ))}
      </section>

      {isLoggedIn === false && (
        <div className={styles.loginNote}>
          <span>再生にはSpotifyへのログインが必要です。</span>
          <a href={`/auth/login?returnTo=${encodeURIComponent("/music")}`}>ログイン</a>
        </div>
      )}

      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {userName && <span className={styles.playerUser}>{userName} · Spotify</span>}

      <nav className={styles.musicNav} aria-label="メインメニュー">
        <Link href="/home" aria-label="ホーム"><span>⌂</span><small>ホーム</small></Link>
        <Link href="/music" aria-current="page" aria-label="音楽"><span>♫</span><small>音楽</small></Link>
        <Link href="/game" aria-label="あそぶ"><span>▣</span><small>あそぶ</small></Link>
        <Link href="/profile" aria-label="プロフィール"><span>◎</span><small>プロフィール</small></Link>
      </nav>
    </main>
  );
}
