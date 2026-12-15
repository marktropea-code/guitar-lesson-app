/**
 * Right-hand motion over time: turns strokes (picking.ts) into where the pick, or each
 * fingerstyle finger, is at any moment. Pure logic, no 3D.
 *
 * Positions are given across the strings in "string units": 1 is the high E, 6 the low E,
 * in-between values are between strings and values past 1 or 6 are beyond the outer strings.
 * `lift` is how far above the strings: 0 touching them, 1 well clear.
 */
import { assignStrokes, type Stroke } from './picking';
import type { RightHandStyle } from './rightHandStyle';
import type { Timeline } from './timeline';

export interface Keyframe {
  t: number;
  /** Across the strings, in string units. */
  s: number;
  lift: number;
  /** Move to this keyframe at a steady speed (sweeping across strings) instead of easing. */
  linear?: boolean;
}

/** One moving part: the pick, or one fingerstyle finger. */
export type Track = Keyframe[];

export interface RightHandMotion {
  style: RightHandStyle;
  strokes: Stroke[];
  /** Pick style: one track for the pick. Fingerstyle: tracks for p, i, m, a (0–3). */
  tracks: Track[];
}

export interface TrackState {
  s: number;
  lift: number;
}

export interface RightHandState {
  style: RightHandStyle;
  /** Pick style: [pick]. Fingerstyle: [p, i, m, a]. */
  parts: TrackState[];
  /** How fast the pick (or index, for fingerstyle) is moving across the strings, string units per second. */
  speed: number;
}

/** Timing in ms. */
export const STRUM_MS_PER_STRING = 7;
export const PICK_SWEEP_MS = 24;
const APPROACH_MS = 35;
const FOLLOW_MS = 55;
const PREPARE_MS = 80;
const PLUCK_RELEASE_MS = 30;
const RETURN_AFTER_MS = 260;
/** How far past the outer strings a stroke starts and ends. */
const EDGE = 0.45;

/** Where each fingerstyle finger waits: thumb over the A string, index G, middle B, ring high E. */
export const FINGER_REST: TrackState[] = [
  { s: 5, lift: 0.45 },
  { s: 3, lift: 0.45 },
  { s: 2, lift: 0.45 },
  { s: 1, lift: 0.45 },
];
export const PICK_REST: TrackState = { s: 3.5, lift: 0.7 };

/** Add a keyframe, dropping any earlier ones it would overtake (fast passages). */
function push(track: Track, k: Keyframe) {
  while (track.length > 0 && track[track.length - 1].t >= k.t - 1) track.pop();
  track.push(k);
}

/** A sweep across strings: the hand meets each string in turn, centred on the note's time. */
function addSweep(track: Track, stroke: Stroke, lift: number) {
  const down = stroke.direction === 'down';
  const sign = down ? -1 : 1; // down travels towards string 1
  const first = stroke.strings[0];
  const last = stroke.strings[stroke.strings.length - 1];
  const from = first - sign * EDGE;
  const to = last + sign * EDGE;
  const span = Math.abs(to - from);
  const duration = stroke.kind === 'pick' && stroke.strings.length === 1 ? PICK_SWEEP_MS : span * STRUM_MS_PER_STRING;
  const t0 = stroke.startMs - duration / 2;
  const t1 = stroke.startMs + duration / 2;
  push(track, { t: t0 - APPROACH_MS, s: from, lift: Math.max(lift, 0.3) });
  push(track, { t: t0, s: from, lift });
  push(track, { t: t1, s: to, lift, linear: true });
  push(track, { t: t1 + FOLLOW_MS, s: to + sign * (stroke.kind === 'pick' ? 0.15 : 0.5), lift: Math.max(lift, stroke.kind === 'pick' ? 0.25 : 0.6) });
}

/** A fingerstyle pluck: the finger settles on the string, then pulls through it. */
function addPluck(track: Track, stroke: Stroke) {
  const s = stroke.strings[0];
  const pull = stroke.finger === 0 ? -1 : 1; // thumb pushes towards the high E, fingers pull towards the bass
  const last = track[track.length - 1];
  const settleAt = Math.max(stroke.startMs - PREPARE_MS, last ? last.t + 10 : -Infinity);
  if (settleAt < stroke.startMs - 12) push(track, { t: settleAt, s, lift: 0.15 });
  push(track, { t: stroke.startMs - 6, s, lift: 0 });
  push(track, { t: stroke.startMs + PLUCK_RELEASE_MS, s: s + 0.45 * pull, lift: 0.5 });
}

/** Build the right hand's motion for a whole song. */
export function prepareRightHand(timeline: Timeline, style: RightHandStyle): RightHandMotion {
  const strokes = assignStrokes(timeline, style);
  if (style === 'pick') {
    const pick: Track = [];
    for (const stroke of strokes) addSweep(pick, stroke, stroke.ghost ? 0.55 : 0);
    return { style, strokes, tracks: [pick] };
  }
  const tracks: Track[] = [[], [], [], []];
  // When each finger plays next, so idle fingers can drift back to rest.
  const nextOfSameFinger: (Stroke | undefined)[] = [];
  const upcoming: (Stroke | undefined)[] = [undefined, undefined, undefined, undefined];
  for (let i = strokes.length - 1; i >= 0; i--) {
    const finger = strokes[i].finger ?? 1;
    nextOfSameFinger[i] = upcoming[finger];
    upcoming[finger] = strokes[i];
  }
  strokes.forEach((stroke, i) => {
    const finger = stroke.finger ?? 1;
    const track = tracks[finger];
    if (stroke.kind === 'strum') addSweep(track, stroke, 0);
    else addPluck(track, stroke);
    const next = nextOfSameFinger[i];
    const end = track[track.length - 1].t;
    if (!next || next.startMs - PREPARE_MS > end + RETURN_AFTER_MS) {
      push(track, { t: end + RETURN_AFTER_MS, ...FINGER_REST[finger] });
    }
  });
  return { style, strokes, tracks };
}

const smoothstep = (u: number) => u * u * (3 - 2 * u);

/** Where a track is at time t. */
export function sampleTrack(track: Track, t: number, rest: TrackState): TrackState {
  if (track.length === 0) return { ...rest };
  if (t <= track[0].t) {
    // Before the first move: wait at rest, then glide to the first keyframe.
    const u = Math.min(1, Math.max(0, 1 - (track[0].t - t) / 300));
    const e = smoothstep(u);
    return { s: rest.s + (track[0].s - rest.s) * e, lift: rest.lift + (track[0].lift - rest.lift) * e };
  }
  const lastK = track[track.length - 1];
  if (t >= lastK.t) return { s: lastK.s, lift: lastK.lift };
  let lo = 0;
  let hi = track.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = track[lo];
  const b = track[hi];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const e = b.linear ? u : smoothstep(u);
  return { s: a.s + (b.s - a.s) * e, lift: a.lift + (b.lift - a.lift) * e };
}

/** The right hand at song time t (ms). */
export function rightHandAt(motion: RightHandMotion, t: number): RightHandState {
  const rests = motion.style === 'pick' ? [PICK_REST] : FINGER_REST;
  const parts = motion.tracks.map((track, i) => sampleTrack(track, t, rests[i]));
  const lead = motion.style === 'pick' ? 0 : 1;
  const before = sampleTrack(motion.tracks[lead], t - 8, rests[lead]);
  const after = sampleTrack(motion.tracks[lead], t + 8, rests[lead]);
  return { style: motion.style, parts, speed: (after.s - before.s) / 0.016 };
}

/** When the moving part crosses string `s` during a sweep, by searching the track (for tests). */
export function crossingTime(track: Track, s: number, from: number, to: number): number | undefined {
  let prev = sampleTrack(track, from, PICK_REST).s - s;
  for (let t = from + 0.5; t <= to; t += 0.5) {
    const now = sampleTrack(track, t, PICK_REST).s - s;
    if (prev === 0 || Math.sign(now) !== Math.sign(prev)) return t;
    prev = now;
  }
  return undefined;
}
