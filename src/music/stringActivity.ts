/**
 * What each string is doing at a given moment: which fret it's playing and how
 * brightly to show it. A string can only sound one note at a time, so each string
 * shows the most recent note played on it.
 *
 * Pure logic, used by the 3D fretboard (Phase 2) and later the hands.
 */
import type { NoteEvent, Timeline } from './timeline';

/** How long a note takes to fade out after it ends, in milliseconds. */
export const FADE_OUT_MS = 180;

/**
 * Brightness of a note at a moment, from 0 (off) to 1 (just played).
 * Full brightness when struck, easing to 60% by the end of the note (like a string dying
 * away), then a quick fade to nothing.
 */
export function glowAt(note: NoteEvent, nowMs: number, fadeMs = FADE_OUT_MS): number {
  if (nowMs < note.startMs) return 0;
  const length = Math.max(1, note.endMs - note.startMs);
  if (nowMs < note.endMs) return 1 - 0.4 * ((nowMs - note.startMs) / length);
  const afterEnd = nowMs - note.endMs;
  if (afterEnd >= fadeMs) return 0;
  return 0.6 * (1 - afterEnd / fadeMs);
}

/** The timeline's notes split up by string, each list in playing order. Index 0 = string 1. */
export function notesByString(timeline: Timeline): NoteEvent[][] {
  const byString: NoteEvent[][] = Array.from({ length: timeline.stringCount }, () => []);
  for (const note of timeline.notes) byString[note.string - 1]?.push(note);
  for (const list of byString) list.sort((a, b) => a.startMs - b.startMs);
  return byString;
}

export interface StringState {
  /** 1 = highest string. */
  string: number;
  /** The note showing on this string, or null if the string is quiet. */
  note: NoteEvent | null;
  /** 0 to 1. */
  glow: number;
}

/** Index of the last note that has started by `nowMs` (binary search), or -1. */
function lastStartedIndex(notes: readonly NoteEvent[], nowMs: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].startMs <= nowMs) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** Each string's state at a moment in the song (song time in ms, at normal speed). */
export function stringStatesAt(byString: readonly NoteEvent[][], nowMs: number): StringState[] {
  return byString.map((notes, i) => {
    const index = lastStartedIndex(notes, nowMs);
    const note = index >= 0 ? notes[index] : null;
    const glow = note ? glowAt(note, nowMs) : 0;
    return { string: i + 1, note: glow > 0 ? note : null, glow };
  });
}
