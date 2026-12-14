/**
 * Where the fretting hand's fingers are at any moment, from the fingering (fingering.ts).
 *
 * Timing around each hand event (a chord or note):
 *
 *   moveStart ── fingers lift and travel, hand slides ── moveEnd ── fingers press down ── note starts ── held ── note ends ── release
 *
 * - Fingers arrive a moment before the note so they're down when it sounds.
 * - The move gets shorter when notes come quickly, so fast runs stay in time.
 * - A finger that plays the same string and fret in the next event just stays down.
 * - In a slide, the finger stays pressed and slides along the string to the next fret.
 * - Fingers with nothing to play hover over "their" fret (hand position + finger − 1).
 *
 * Pure logic; the 3D hand turns these states into joint positions.
 */
import type { Barre, Finger, HandEvent, Placement } from './fingering';

/** Longest time the hand takes to move to a new shape (ms). */
export const MAX_LEAD_MS = 170;
/** Longest time between a finger landing and the note sounding (ms). */
export const MAX_PRESS_MS = 45;
/** How long a finger takes to lift after its note ends (ms). */
export const RELEASE_MS = 70;
/** Highest fret a hovering finger will sit over. */
const TOP_FRET = 20;
/** The string a finger hovers over when it hasn't played anything yet (the G string). */
const DEFAULT_HOVER_STRING = 3;

export interface FingerTarget {
  string: number;
  fret: number;
}

export interface FingerState {
  finger: Finger;
  /** Where the finger is coming from and going to; `blend` runs from 0 (at `from`) to 1 (at `to`). */
  from: FingerTarget;
  to: FingerTarget;
  blend: number;
  /** 0 = hovering above the strings, 1 = pressing the string. */
  pressed: number;
  /** For the index finger when it lays flat across several strings. */
  barre: Barre | null;
}

export interface HandState {
  /** Hand position along the neck in frets (can be between frets while sliding). */
  handFret: number;
  fingers: FingerState[];
}

const FINGERS: Finger[] = [1, 2, 3, 4];

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Time the hand takes to get into event k: shorter when notes come quickly. */
function leadMs(events: readonly HandEvent[], k: number): number {
  if (k === 0) return MAX_LEAD_MS;
  const gap = events[k].startMs - events[k - 1].startMs;
  return Math.max(10, Math.min(MAX_LEAD_MS, gap * 0.6));
}

function pressMs(lead: number): number {
  return Math.min(MAX_PRESS_MS, lead * 0.3);
}

/** The placement for a finger in an event. A barre finger is placed on the thickest string it covers. */
function placementFor(event: HandEvent, finger: Finger): Placement | null {
  const mine = event.placements.filter((p) => p.finger === finger);
  if (mine.length === 0) return null;
  return mine.reduce((a, b) => (b.string > a.string ? b : a));
}

/** For each event, the string each finger last played (so hovering fingers stay near where they were). */
function hoverStrings(events: readonly HandEvent[]): number[][] {
  const current = [DEFAULT_HOVER_STRING, DEFAULT_HOVER_STRING, DEFAULT_HOVER_STRING, DEFAULT_HOVER_STRING];
  return events.map((e) => {
    for (const p of e.placements) current[p.finger - 1] = p.string;
    return [...current];
  });
}

/**
 * For each event, notes from earlier events that are still ringing and whose finger isn't
 * needed elsewhere (a held bass note under a melody): those fingers stay down.
 */
function heldPlacements(events: readonly HandEvent[]): (Placement | null)[][] {
  const last: (Placement | null)[] = [null, null, null, null];
  return events.map((event) => {
    const held = FINGERS.map((finger): Placement | null => {
      if (placementFor(event, finger)) return null;
      const p = last[finger - 1];
      if (!p || p.endMs <= event.startMs) return null;
      if (event.placements.some((q) => q.string === p.string)) return null; // a new note on that string stops it
      if (Math.abs(p.fret - event.handFret - (finger - 1)) > 2) return null; // out of reach of the new hand position
      return p;
    });
    for (const p of event.placements) last[p.finger - 1] = p;
    held.forEach((p, i) => {
      if (p) last[i] = p;
    });
    return held;
  });
}

/** Pre-computed lookups for fast per-frame queries. Build once per song. */
export interface HandMotion {
  events: readonly HandEvent[];
  hover: number[][];
  held: (Placement | null)[][];
}

export function prepareHandMotion(events: readonly HandEvent[]): HandMotion {
  return { events, hover: hoverStrings(events), held: heldPlacements(events) };
}

function targetFor(motion: HandMotion, k: number, finger: Finger): { target: FingerTarget; placement: Placement | null } {
  const event = motion.events[k];
  const placement = placementFor(event, finger) ?? motion.held[k][finger - 1];
  if (placement) return { target: { string: placement.string, fret: placement.fret }, placement };
  const fret = Math.min(TOP_FRET, Math.max(1, Math.round(event.handFret) + finger - 1));
  return { target: { string: motion.hover[k][finger - 1], fret }, placement: null };
}

/** Index of the event the hand is heading for or holding at `nowMs` (binary search), or -1 before the first. */
function targetEventIndex(motion: HandMotion, nowMs: number): number {
  const { events } = motion;
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid].startMs - leadMs(events, mid) <= nowMs) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** The hand at a moment in the song (song time in ms at normal speed). Null if nothing is fretted in the song. */
export function handStateAt(motion: HandMotion, nowMs: number): HandState | null {
  const { events } = motion;
  if (events.length === 0) return null;
  const k = targetEventIndex(motion, nowMs);

  // Before the hand starts moving for the first note: wait over the first position, fingers up.
  if (k < 0) {
    return {
      handFret: events[0].handFret,
      fingers: FINGERS.map((finger) => {
        const { target } = targetFor(motion, 0, finger);
        return { finger, from: target, to: target, blend: 1, pressed: 0, barre: null };
      }),
    };
  }

  const event = events[k];
  const prevIndex = Math.max(0, k - 1);
  const prev = events[prevIndex];
  const lead = leadMs(events, k);
  const press = pressMs(lead);
  const moveStart = event.startMs - lead;
  const moveEnd = event.startMs - press;
  const handBlend = k === 0 ? 1 : smoothstep((nowMs - moveStart) / Math.max(1, moveEnd - moveStart));

  const fingers = FINGERS.map((finger): FingerState => {
    const to = targetFor(motion, k, finger);
    const from = k === 0 ? to : targetFor(motion, prevIndex, finger);
    const barre = finger === 1 && to.placement && event.barre ? event.barre : null;

    // Same string and fret as before, and the old note is still held when the move starts: stay down.
    const staysDown =
      k > 0 &&
      to.placement !== null &&
      from.placement !== null &&
      from.target.string === to.target.string &&
      from.target.fret === to.target.fret &&
      from.placement.endMs >= moveStart;

    if (!to.placement) {
      // Nothing to play: drift to the hover spot; the previous note lifts as it ends.
      const prevPressed = from.placement ? releaseAmount(from.placement.endMs, nowMs) : 0;
      return { finger, from: from.target, to: to.target, blend: handBlend, pressed: handBlend < 1 ? prevPressed * (1 - handBlend) : 0, barre: null };
    }

    const slides =
      k > 0 &&
      from.placement !== null &&
      !!from.placement.slideOut &&
      from.target.string === to.target.string &&
      from.target.fret !== to.target.fret;

    const blend = staysDown ? 1 : handBlend;
    let pressed: number;
    if (staysDown) pressed = releaseAmount(to.placement.endMs, nowMs);
    else if (slides) pressed = blend < 1 ? 1 : releaseAmount(to.placement.endMs, nowMs);
    else if (blend < 1) pressed = 0;
    else pressed = clamp01((nowMs - moveEnd) / Math.max(1, press)) * releaseAmount(to.placement.endMs, nowMs);
    return { finger, from: from.target, to: to.target, blend, pressed, barre };
  });

  const handFret = prev.handFret + (event.handFret - prev.handFret) * handBlend;
  return { handFret, fingers };
}

/** 1 while a note is held, easing to 0 over RELEASE_MS after it ends. */
function releaseAmount(endMs: number, nowMs: number): number {
  if (nowMs <= endMs) return 1;
  return clamp01(1 - (nowMs - endMs) / RELEASE_MS);
}
