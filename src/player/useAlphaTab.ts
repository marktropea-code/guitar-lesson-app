/**
 * React hook that owns the alphaTab player: it draws the tab, plays it, and
 * reports what's happening so the rest of the app can show it.
 */
import * as alphaTab from '@coderline/alphatab';
import { useCallback, useEffect, useRef, useState } from 'react';
import { songTimeAt, type ClockAnchor } from '../music/playbackClock';
import { ticksToMs, type Timeline } from '../music/timeline';
import { extractTimeline } from './extractTimeline';

export interface SongInfo {
  title: string;
  artist: string;
  tempo: number;
  tracks: { index: number; name: string; isGuitar: boolean }[];
}

export interface PlayerStatus {
  soundLoadedPercent: number;
  ready: boolean;
  playing: boolean;
  currentMs: number;
  endMs: number;
  currentTick: number;
  error: string | null;
}

const INITIAL_STATUS: PlayerStatus = {
  soundLoadedPercent: 0,
  ready: false,
  playing: false,
  currentMs: 0,
  endMs: 0,
  currentTick: 0,
  error: null,
};

function isGuitarLike(track: alphaTab.model.Track): boolean {
  const staff = track.staves[0];
  return !!staff && !staff.isPercussion && staff.tuning.length >= 6;
}

export function useAlphaTab() {
  const renderRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const trackIndexRef = useRef(0);
  const [status, setStatus] = useState<PlayerStatus>(INITIAL_STATUS);
  const [song, setSong] = useState<SongInfo | null>(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const timelineRef = useRef<Timeline | null>(null);
  /** Last known song position, for smooth animation between alphaTab's position reports. */
  const clockRef = useRef<ClockAnchor>({ songMs: 0, wallMs: 0, playing: false, speed: 1 });

  useEffect(() => {
    if (!renderRef.current || !scrollRef.current) return;
    const api = new alphaTab.AlphaTabApi(renderRef.current, {
      core: { logLevel: alphaTab.LogLevel.Warning },
      display: { layoutMode: alphaTab.LayoutMode.Page, staveProfile: alphaTab.StaveProfile.Default },
      player: {
        playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
        soundFont: '/soundfont/sonivox.sf2',
        scrollElement: scrollRef.current,
        scrollMode: alphaTab.ScrollMode.Continuous,
        scrollOffsetY: -40,
        enableCursor: true,
        enableAnimatedBeatCursor: true,
        enableUserInteraction: true,
      },
    });
    apiRef.current = api;
    // Troubleshooting in the browser console while developing: window.__alphaTab
    if (import.meta.env.DEV) (window as unknown as { __alphaTab?: alphaTab.AlphaTabApi }).__alphaTab = api;
    const update = (patch: Partial<PlayerStatus>) => setStatus((s) => ({ ...s, ...patch }));

    api.soundFontLoad.on((e) => update({ soundLoadedPercent: Math.round((e.loaded / Math.max(1, e.total)) * 100) }));
    api.playerReady.on(() => update({ ready: true, soundLoadedPercent: 100 }));
    api.playerStateChanged.on((e) => {
      const playing = e.state === alphaTab.synth.PlayerState.Playing;
      const now = performance.now();
      const songMs = e.stopped ? 0 : songTimeAt(clockRef.current, now);
      clockRef.current = { songMs, wallMs: now, playing, speed: api.playbackSpeed };
      update({ playing });
    });
    api.playerPositionChanged.on((e) => {
      // Our timeline measures time from ticks at normal speed, so convert the tick the same way.
      const songMs = timelineRef.current ? ticksToMs(e.currentTick, timelineRef.current.tempos) : e.currentTime;
      clockRef.current = { ...clockRef.current, songMs, wallMs: performance.now(), speed: api.playbackSpeed };
      update({ currentMs: e.currentTime, endMs: e.endTime, currentTick: e.currentTick });
    });
    api.error.on((e) => update({ error: e.message }));
    api.scoreLoaded.on((score) => {
      const tracks = score.tracks.map((t) => ({ index: t.index, name: t.name || `Track ${t.index + 1}`, isGuitar: isGuitarLike(t) }));
      const first = tracks.find((t) => t.isGuitar)?.index ?? 0;
      setSong({ title: score.title, artist: score.artist, tempo: score.tempo, tracks });
      trackIndexRef.current = first;
      setTrackIndex(first);
      update({ error: null, currentMs: 0, currentTick: 0 });
      if (first !== 0) api.renderTracks([score.tracks[first]]);
    });
    // The note timeline needs alphaTab's playback order, which exists once the song is prepared for playing.
    api.midiLoaded.on(() => {
      if (api.tickCache && api.score) {
        setTimeline(extractTimeline(api.tickCache, trackIndexRef.current, api.score.tempo));
      }
    });

    return () => {
      api.destroy();
      apiRef.current = null;
    };
  }, []);

  const loadFile = useCallback(async (file: File) => {
    const api = apiRef.current;
    if (!api) return;
    setStatus((s) => ({ ...s, error: null }));
    const data = new Uint8Array(await file.arrayBuffer());
    try {
      if (!api.load(data)) setStatus((s) => ({ ...s, error: `Couldn't open ${file.name}. Is it a Guitar Pro or MusicXML file?` }));
    } catch (err) {
      setStatus((s) => ({ ...s, error: `Couldn't open ${file.name}: ${(err as Error).message}` }));
    }
  }, []);

  const loadTex = useCallback((tex: string) => {
    apiRef.current?.tex(tex);
  }, []);

  const chooseTrack = useCallback((index: number) => {
    const api = apiRef.current;
    const track = api?.score?.tracks[index];
    if (!api || !track) return;
    trackIndexRef.current = index;
    setTrackIndex(index);
    api.renderTracks([track]);
    if (api.tickCache && api.score) setTimeline(extractTimeline(api.tickCache, index, api.score.tempo));
  }, []);

  const setSolo = useCallback((solo: boolean) => {
    const api = apiRef.current;
    if (!api?.score) return;
    api.changeTrackSolo(api.score.tracks, false);
    if (solo) api.changeTrackSolo([api.score.tracks[trackIndexRef.current]], true);
  }, []);

  const setStaveProfile = useCallback((tabOnly: boolean) => {
    const api = apiRef.current;
    if (!api) return;
    api.settings.display.staveProfile = tabOnly ? alphaTab.StaveProfile.Tab : alphaTab.StaveProfile.Default;
    api.updateSettings();
    api.render();
  }, []);

  const playPause = useCallback(() => apiRef.current?.playPause(), []);
  const stop = useCallback(() => apiRef.current?.stop(), []);

  useEffect(() => {
    timelineRef.current = timeline;
  }, [timeline]);

  // Handy for troubleshooting in the browser console while developing: window.__timeline
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __timeline?: Timeline | null }).__timeline = timeline;
  }, [timeline]);

  return {
    renderRef,
    scrollRef,
    status,
    song,
    trackIndex,
    timeline,
    clockRef,
    loadFile,
    loadTex,
    chooseTrack,
    setSolo,
    setStaveProfile,
    playPause,
    stop,
  };
}
