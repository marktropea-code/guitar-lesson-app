/** Helpers shared by the right-hand tests: build a song from [beat, beats, string, fret] notes at 60 bpm. */
import { midiNoteFor } from './pitch';
import { buildTimeline, TICKS_PER_QUARTER as Q, type RawNote, type Timeline } from './timeline';

export type NoteSpec = [beat: number, beats: number, string: number, fret: number, extra?: Partial<RawNote>];

/** 60 bpm, so one beat = 1000 ms. */
export function song(notes: NoteSpec[]): Timeline {
  const raw: RawNote[] = notes.map(([beat, beats, string, fret, extra]) => ({
    startTick: Math.round(beat * Q),
    durationTicks: Math.round(beats * Q),
    string,
    fret,
    midi: midiNoteFor(string, fret),
    ...extra,
  }));
  return buildTimeline(raw, [{ tick: 0, bpm: 60 }]);
}

/** A chord at a beat: frets listed high E first, like tab ("x" = not played). */
export function chord(beat: number, beats: number, frets: (number | 'x')[], extra?: Partial<RawNote>): NoteSpec[] {
  const out: NoteSpec[] = [];
  frets.forEach((f, i) => {
    if (f !== 'x') out.push([beat, beats, i + 1, f, extra]);
  });
  return out;
}

export const C_CHORD: (number | 'x')[] = [0, 1, 0, 2, 3, 'x'];
export const E_CHORD: (number | 'x')[] = [0, 0, 1, 2, 2, 0];
