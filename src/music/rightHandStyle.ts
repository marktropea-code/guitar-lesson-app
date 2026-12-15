/**
 * Does the right hand use a pick or play fingerstyle? (Mark's choice, 2026-12-15: decide per song,
 * with a manual override in the app.) And for fingerstyle, which finger plucks each note.
 *
 * Right-hand fingers use the classical names: p thumb (0), i index (1), m middle (2), a ring (3).
 * Pure logic, no 3D.
 */
import type { Timeline } from './timeline';

export type RightHandStyle = 'pick' | 'fingers';

export const RIGHT_FINGER_NAMES = ['p', 'i', 'm', 'a'] as const;

/** Notes that start together (a chord, a pinch, or a single note). */
export interface NoteGroup {
  startTick: number;
  startMs: number;
  /** Latest end of the group's notes. */
  endTick: number;
  /** Indexes into timeline.notes. */
  noteIndexes: number[];
  /** Strings that sound, highest string number (lowest pitch) first. */
  strings: number[];
}

/** Group the timeline's notes by start time. */
export function groupByStart(timeline: Timeline): NoteGroup[] {
  const groups: NoteGroup[] = [];
  timeline.notes.forEach((note, index) => {
    const last = groups[groups.length - 1];
    if (last && last.startTick === note.startTick) {
      last.noteIndexes.push(index);
      last.endTick = Math.max(last.endTick, note.endTick);
    } else {
      groups.push({ startTick: note.startTick, startMs: note.startMs, endTick: note.endTick, noteIndexes: [index], strings: [] });
    }
  });
  for (const g of groups) {
    g.strings = [...new Set(g.noteIndexes.map((i) => timeline.notes[i].string))].sort((a, b) => b - a);
  }
  return groups;
}

/** Bass strings (played by the thumb in fingerstyle): low E, A and D. */
export const isBassString = (s: number) => s >= 4;

/** A full strum: four or more strings, with no more than one string skipped between them. */
export function looksStrummed(strings: readonly number[]): boolean {
  if (strings.length < 4) return false;
  for (let i = 1; i < strings.length; i++) if (strings[i - 1] - strings[i] > 2) return false;
  return true;
}

/**
 * Guess pick or fingerstyle for a track.
 * - Right-hand fingers written in the file mean fingerstyle.
 * - Fingerstyle clues: a bass note struck together with treble notes with strings skipped
 *   between them (a "pinch"), bass notes that keep ringing while treble notes are picked over them,
 *   and single notes jumping between bass and treble strings (the thumb and fingers taking turns,
 *   as in Travis picking). Pasted text tab can't show ringing notes, so the jumps matter there.
 * - Pick clues: full strums.
 */
export function detectRightHandStyle(timeline: Timeline): RightHandStyle {
  if (timeline.notes.some((n) => n.rightFinger !== undefined)) return 'fingers';
  const groups = groupByStart(timeline);
  if (groups.length === 0) return 'pick';
  let strums = 0;
  let fingerClues = 0;
  groups.forEach((g, gi) => {
    if (looksStrummed(g.strings)) {
      strums++;
      return;
    }
    const bass = g.strings.filter(isBassString);
    const treble = g.strings.filter((s) => !isBassString(s));
    if (bass.length > 0 && treble.length > 0 && bass[bass.length - 1] - treble[0] >= 2) fingerClues++;
    const next = groups[gi + 1];
    // A bass note still ringing while the next group plays only treble notes.
    if (bass.length > 0 && next && next.startTick < g.endTick && next.strings.every((s) => !isBassString(s))) {
      fingerClues += 0.5;
    }
    // Thumb and fingers taking turns: a jump of two or more strings between bass and treble.
    if (next && g.strings.length <= 2 && next.strings.length === 1) {
      const from = g.strings[g.strings.length - 1];
      const to = next.strings[0];
      if (Math.abs(from - to) >= 2 && isBassString(from) !== isBassString(to)) fingerClues += 0.25;
    }
  });
  return fingerClues > strums && fingerClues >= 0.15 * groups.length ? 'fingers' : 'pick';
}

/** Which finger usually takes each treble string: G index, B middle, high E ring. */
const PREFERRED: Record<number, number> = { 4: 1, 3: 1, 2: 2, 1: 3 };

/**
 * Fingerstyle fingers for notes struck together. `strings` must be lowest pitch first
 * (highest string number first); `written` holds fingers from the file (or undefined).
 * The thumb takes the lowest bass note; index, middle and ring take the rest in order, each
 * on its usual string where it can.
 */
export function pluckFingers(strings: readonly number[], written: readonly (number | undefined)[] = []): number[] {
  const result: number[] = strings.map((_, i) => written[i] ?? -1);
  const used = new Set(result.filter((f) => f >= 0));
  let start = 0;
  if (result[0] === -1 && isBassString(strings[0]) && !used.has(0)) {
    result[0] = 0;
    used.add(0);
    start = 1;
  }
  const open = [];
  for (let i = start; i < strings.length; i++) if (result[i] === -1) open.push(i);
  let previous = 0;
  open.forEach((noteIndex, k) => {
    const left = open.length - 1 - k;
    let finger = Math.min(Math.max(PREFERRED[strings[noteIndex]] ?? 1, previous + 1), 3 - left);
    while (used.has(finger) && finger < 3) finger++;
    if (finger < 1) finger = 1;
    result[noteIndex] = finger;
    used.add(finger);
    previous = finger;
  });
  return result;
}
