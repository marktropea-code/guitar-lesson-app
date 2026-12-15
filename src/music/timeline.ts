/**
 * The note timeline: every note the song plays, in playback order, with its time.
 * Later phases (3D fretboard, hands) read from this. Pure logic, no alphaTab or React.
 */

/** alphaTab measures time in "ticks": 960 per quarter note. */
export const TICKS_PER_QUARTER = 960;

/** A note as read from the song, timed in ticks. String 1 = highest string. */
export interface RawNote {
  startTick: number;
  durationTicks: number;
  string: number;
  fret: number;
  midi: number;
  /** A muted "x" note. */
  dead?: boolean;
  /** Left-hand finger written in the file (1 index … 4 pinky), if any. */
  finger?: number;
  /** This note slides into the next note on its string (so the same finger keeps playing). */
  slideOut?: boolean;
  /** Pick direction written in the file (a pickstroke or brush arrow), if any. Down = from the low E towards the high E. */
  stroke?: 'down' | 'up';
  /** Right-hand finger written in the file, if any: 0 thumb (p), 1 index (i), 2 middle (m), 3 ring (a). */
  rightFinger?: number;
}

export interface TempoChange {
  tick: number;
  bpm: number;
}

/** A note on the timeline, timed in both ticks and milliseconds (at normal speed). */
export interface NoteEvent extends RawNote {
  endTick: number;
  startMs: number;
  endMs: number;
}

export interface Timeline {
  notes: NoteEvent[];
  tempos: TempoChange[];
  durationMs: number;
  /** How many strings the instrument has (6 for guitar, 4 for bass…). */
  stringCount: number;
}

/** Sort tempo changes, drop duplicates, and make sure there's a tempo from tick 0. */
export function normalizeTempos(tempos: readonly TempoChange[], fallbackBpm = 120): TempoChange[] {
  const sorted = [...tempos].filter((t) => t.bpm > 0).sort((a, b) => a.tick - b.tick);
  const result: TempoChange[] = [];
  for (const t of sorted) {
    const last = result[result.length - 1];
    if (last && last.tick === t.tick) last.bpm = t.bpm;
    else if (!last || last.bpm !== t.bpm) result.push({ ...t });
  }
  if (result.length === 0 || result[0].tick > 0) {
    result.unshift({ tick: 0, bpm: result[0]?.bpm ?? fallbackBpm });
  }
  return result;
}

/** Convert a tick position to milliseconds, following tempo changes. `tempos` must be normalized. */
export function ticksToMs(tick: number, tempos: readonly TempoChange[]): number {
  let ms = 0;
  for (let i = 0; i < tempos.length; i++) {
    const segmentStart = tempos[i].tick;
    if (tick <= segmentStart) break;
    const segmentEnd = i + 1 < tempos.length ? Math.min(tick, tempos[i + 1].tick) : tick;
    ms += ((segmentEnd - segmentStart) / TICKS_PER_QUARTER) * (60000 / tempos[i].bpm);
  }
  return ms;
}

export function buildTimeline(
  rawNotes: readonly RawNote[],
  tempoChanges: readonly TempoChange[],
  fallbackBpm = 120,
  stringCount = 6,
): Timeline {
  const tempos = normalizeTempos(tempoChanges, fallbackBpm);
  const notes: NoteEvent[] = rawNotes.map((n) => {
    const endTick = n.startTick + n.durationTicks;
    return { ...n, endTick, startMs: ticksToMs(n.startTick, tempos), endMs: ticksToMs(endTick, tempos) };
  });
  notes.sort((a, b) => a.startTick - b.startTick || a.string - b.string);
  const durationMs = notes.reduce((max, n) => Math.max(max, n.endMs), 0);
  return { notes, tempos, durationMs, stringCount };
}

/** Index of the first note starting after `tick` (binary search). */
function firstStartingAfter(notes: readonly NoteEvent[], tick: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].startTick <= tick) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Notes sounding at a tick, highest string first. */
export function notesAtTick(timeline: Timeline, tick: number): NoteEvent[] {
  const end = firstStartingAfter(timeline.notes, tick);
  // Look back far enough to catch long notes; whole notes in slow songs are the longest we expect.
  const result: NoteEvent[] = [];
  for (let i = end - 1; i >= 0; i--) {
    const n = timeline.notes[i];
    if (n.endTick > tick) result.push(n);
    if (tick - n.startTick > TICKS_PER_QUARTER * 16) break;
  }
  return result.sort((a, b) => a.string - b.string);
}
