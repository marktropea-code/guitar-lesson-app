/**
 * Choosing which left-hand finger plays each note.
 *
 * Fingers: 1 index, 2 middle, 3 ring, 4 pinky. Open strings and muted notes need no finger.
 *
 * How it works:
 *  1. Notes that start together are one "event" (a chord, or a single note).
 *  2. For each event we list the ways it could be fingered:
 *     - the fingering written in the Guitar Pro file, if every note has one;
 *     - a standard fingering from the chord library, if the shape is a common chord;
 *     - every assignment that follows how hands work: fingers go up the neck in order
 *       (a lower fret never gets a higher finger than a higher fret), notes on the same
 *       fret take fingers in order from the thicker string, and the index finger can
 *       lay flat as a barre across several strings at the lowest fret.
 *  3. Each option has a cost (stretches, squashing fingers together, using the pinky).
 *     Moving the hand along the neck between events costs too. We pick the cheapest
 *     path through the whole song at once (dynamic programming), so the choice for each
 *     note "looks ahead": the hand stays put through a run when it can.
 *
 * Pure logic, no 3D. The hand animation (handMotion.ts) and the 3D hand read the result.
 */
import type { NoteEvent, Timeline } from './timeline';

export type Finger = 1 | 2 | 3 | 4;

export interface Placement {
  finger: Finger;
  string: number;
  fret: number;
  /** Index of the note in timeline.notes. */
  noteIndex: number;
  startMs: number;
  endMs: number;
  /** The note slides into the next note on its string, so the finger stays down and slides. */
  slideOut?: boolean;
}

export interface Barre {
  fret: number;
  /** The thinnest string the barre covers (smallest number). */
  fromString: number;
  /** The thickest string the barre covers (largest number). */
  toString: number;
}

/** One moment where the left hand frets something: a chord or a single note. */
export interface HandEvent {
  startMs: number;
  /** When the last note of the event stops. */
  endMs: number;
  /** Hand position: the fret the index finger sits at (1 = first position). */
  handFret: number;
  placements: Placement[];
  barre: Barre | null;
  /** Where the fingering came from, for troubleshooting. */
  source: 'file' | 'library' | 'computed';
  chordName?: string;
}

export interface FingeringResult {
  events: HandEvent[];
  /** Finger for each note in timeline.notes: 1–4, or 0 for open strings and muted notes. */
  fingerOf: number[];
}

// ---------------------------------------------------------------------------
// Chord library: standard open-position fingerings a teacher would use.
// Written from the low E string to the high E, like chord charts: "x" = not played.

interface LibraryChord {
  name: string;
  frets: string;
  fingers: string;
}

export const CHORD_LIBRARY: LibraryChord[] = [
  { name: 'C', frets: 'x32010', fingers: 'x32x1x' },
  { name: 'C7', frets: 'x32310', fingers: 'x3241x' },
  { name: 'A', frets: 'x02220', fingers: 'xx123x' },
  { name: 'A7', frets: 'x02020', fingers: 'xx2x3x' },
  { name: 'Am', frets: 'x02210', fingers: 'xx231x' },
  { name: 'Am7', frets: 'x02010', fingers: 'xx2x1x' },
  { name: 'G', frets: '320003', fingers: '21xxx3' },
  { name: 'G7', frets: '320001', fingers: '32xxx1' },
  { name: 'E', frets: '022100', fingers: 'x231xx' },
  { name: 'E7', frets: '020100', fingers: 'x2x1xx' },
  { name: 'Em', frets: '022000', fingers: 'x23xxx' },
  { name: 'Em7', frets: '022030', fingers: 'x12x3x' },
  { name: 'D', frets: 'xx0232', fingers: 'xxx132' },
  { name: 'D7', frets: 'xx0212', fingers: 'xxx213' },
  { name: 'Dm', frets: 'xx0231', fingers: 'xxx231' },
  { name: 'B7', frets: 'x21202', fingers: 'x213x4' },
];

interface FrettedNote {
  string: number;
  fret: number;
  noteIndex: number;
  /** Finger written in the file, if any. */
  fileFinger?: number;
  slideOut?: boolean;
}

/** "string:fret" keys of a chord's fretted notes, for matching. String numbers count from the high E. */
function libraryFrettedNotes(chord: LibraryChord): { string: number; fret: number; finger: Finger }[] {
  const result: { string: number; fret: number; finger: Finger }[] = [];
  for (let i = 0; i < 6; i++) {
    const fret = chord.frets[i];
    const finger = chord.fingers[i];
    if (fret === 'x' || fret === '0') continue;
    result.push({ string: 6 - i, fret: Number(fret), finger: Number(finger) as Finger });
  }
  return result;
}

/** Library fingering for this exact set of fretted notes, or null. */
export function matchLibraryChord(notes: { string: number; fret: number }[]): { name: string; fingers: Map<number, Finger> } | null {
  const key = (s: number, f: number) => `${s}:${f}`;
  const wanted = new Set(notes.map((n) => key(n.string, n.fret)));
  for (const chord of CHORD_LIBRARY) {
    const lib = libraryFrettedNotes(chord);
    if (lib.length !== wanted.size || !lib.every((n) => wanted.has(key(n.string, n.fret)))) continue;
    return { name: chord.name, fingers: new Map(lib.map((n) => [n.string, n.finger])) };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Options for one event

interface Option {
  fingers: Finger[]; // aligned with the event's fretted notes
  barre: Barre | null;
  handFret: number;
  cost: number;
  source: HandEvent['source'];
  chordName?: string;
}

/** Costs, tuned by hand. Bigger = less likely. */
const COST = {
  stretchPerFret: 1.6, // fingers spread wider than one per fret
  squeezePerFret: 0.35, // several fingers on fewer frets (normal in chords, mildly penalised)
  pinky: 0.25,
  barre: 0.6,
  libraryBonus: -4,
  moveOneFret: 0.8, // the hand rocks one fret easily
  moveBase: 1.5, // a real shift of hand position
  movePerFret: 0.6,
  slideFingerChange: 5, // a slide is played by one finger moving along the string
};

/**
 * Hand position implied by a fingering: where the index finger sits.
 * If the index finger plays, that's its fret; otherwise work it out from the other fingers.
 */
function handFretFor(notes: FrettedNote[], fingers: Finger[]): number {
  const index = fingers.indexOf(1);
  if (index >= 0) return notes[index].fret;
  let min = Infinity;
  notes.forEach((n, i) => {
    min = Math.min(min, n.fret - (fingers[i] - 1));
  });
  return Math.max(1, min);
}

/** Cost of how a fingering spreads the fingers, or Infinity if a hand can't do it. */
function shapeCost(notes: FrettedNote[], fingers: Finger[]): number {
  let cost = 0;
  const byFinger = new Map<number, number[]>();
  notes.forEach((n, i) => {
    const list = byFinger.get(fingers[i]) ?? [];
    list.push(n.fret);
    byFinger.set(fingers[i], list);
  });
  const used = [...byFinger.keys()].sort((a, b) => a - b);
  for (const f of used) if (new Set(byFinger.get(f)).size > 1) return Infinity; // one finger, two frets
  // A finger can't play below where it naturally sits: the pinky can't reach fret 1 or 2 with the index
  // finger in front of the nut. (Squeezing one fret, like the ring finger on fret 2, is fine.)
  for (const f of used) if (byFinger.get(f)![0] - (f - 1) < 0) return Infinity;
  for (let i = 0; i + 1 < used.length; i++) {
    const fa = used[i];
    const fb = used[i + 1];
    const fretA = byFinger.get(fa)![0];
    const fretB = byFinger.get(fb)![0];
    const fretGap = fretB - fretA;
    const fingerGap = fb - fa;
    if (fretGap < 0) return Infinity;
    if (fretGap > fingerGap) cost += (fretGap - fingerGap) * COST.stretchPerFret;
    else if (fretGap < fingerGap) cost += (fingerGap - fretGap) * COST.squeezePerFret;
  }
  // Total span a hand can cover: about 4 frets low on the neck, 5 higher up where frets are closer.
  const frets = notes.map((n) => n.fret);
  const span = Math.max(...frets) - Math.min(...frets);
  if (span > (Math.min(...frets) >= 7 ? 5 : 4)) return Infinity;
  if (used.includes(4)) cost += COST.pinky;
  return cost;
}

/** A barre with the index finger at `fret` over these notes, if one makes sense. */
function barreFor(notes: FrettedNote[], allNotes: NoteEvent[], fret: number): Barre | null {
  const onFret = notes.filter((n) => n.fret === fret);
  if (onFret.length < 2) return null;
  const fromString = Math.min(...onFret.map((n) => n.string));
  const toString = Math.max(...onFret.map((n) => n.string));
  // Every string the finger lies across must be fretted at the barre fret or higher (no open strings under it).
  for (const n of allNotes) {
    if (n.string > fromString && n.string < toString && !n.dead && n.fret < fret) return null;
  }
  return { fret, fromString, toString };
}

/** All the sensible ways to finger one event. `notes` are its fretted notes in the order the options' fingers refer to. */
export function fingeringOptions(eventNotes: NoteEvent[], indexes: number[]): { notes: FrettedNote[]; options: Option[] } {
  const fretted: FrettedNote[] = [];
  eventNotes.forEach((n, i) => {
    if (n.dead || n.fret === 0) return;
    fretted.push({ string: n.string, fret: n.fret, noteIndex: indexes[i], fileFinger: n.finger, slideOut: n.slideOut });
  });
  if (fretted.length === 0) return { notes: [], options: [] };
  // Order: lower frets first; on the same fret, thicker strings first.
  fretted.sort((a, b) => a.fret - b.fret || b.string - a.string);
  const minFret = fretted[0].fret;

  // 1. Fingering written in the file
  if (fretted.every((n) => n.fileFinger !== undefined && n.fileFinger >= 1 && n.fileFinger <= 4)) {
    const fingers = fretted.map((n) => n.fileFinger as Finger);
    const barreNotes = fretted.filter((_, i) => fingers[i] === 1);
    const barre = barreNotes.length > 1 ? barreFor(barreNotes, eventNotes, barreNotes[0].fret) : null;
    return { notes: fretted, options: [{ fingers, barre, handFret: handFretFor(fretted, fingers), cost: 0, source: 'file' }] };
  }

  const options: Option[] = [];

  // 2. Chord library
  const lib = matchLibraryChord(fretted);
  if (lib) {
    const fingers = fretted.map((n) => lib.fingers.get(n.string)!);
    options.push({
      fingers,
      barre: null,
      handFret: handFretFor(fretted, fingers),
      cost: shapeCost(fretted, fingers) + COST.libraryBonus,
      source: 'library',
      chordName: lib.name,
    });
  }

  // 3. Every assignment that follows the ordering rules, with or without an index-finger barre.
  const barre = barreFor(fretted, eventNotes, minFret);
  for (const useBarre of barre ? [false, true] : [false]) {
    const chosen: Finger[] = [];
    const walk = (i: number) => {
      if (i === fretted.length) {
        const fingers = [...chosen];
        const cost = shapeCost(fretted, fingers);
        if (cost < Infinity) {
          options.push({
            fingers,
            barre: useBarre ? barre : null,
            handFret: handFretFor(fretted, fingers),
            cost: cost + (useBarre ? COST.barre : 0),
            source: 'computed',
          });
        }
        return;
      }
      const note = fretted[i];
      const prev = i > 0 ? chosen[i - 1] : 0;
      const inBarre = useBarre && note.fret === minFret;
      for (let f = 1; f <= 4; f++) {
        if (inBarre && f !== 1) continue;
        if (useBarre && !inBarre && f === 1) continue; // index finger is busy with the barre
        // Fingers increase along the ordered notes; only a barre may repeat a finger.
        if (f < prev) continue;
        if (f === prev && !(inBarre && f === 1)) continue;
        chosen.push(f as Finger);
        walk(i + 1);
        chosen.pop();
      }
    };
    walk(0);
  }

  // A shape no hand could make (more than 4 fingers needed, huge stretch): fall back to one finger per fret
  // from the lowest fret so the song still plays, marked as expensive.
  if (options.length === 0) {
    const fingers = fretted.map((n) => Math.min(4, Math.max(1, n.fret - minFret + 1)) as Finger);
    options.push({ fingers, barre: null, handFret: minFret, cost: 20, source: 'computed' });
  }
  return { notes: fretted, options };
}

/** Extra cost when a slide's two notes are given different fingers. */
function slideCost(prevNotes: FrettedNote[], prevFingers: Finger[], notes: FrettedNote[], fingers: Finger[]): number {
  let cost = 0;
  prevNotes.forEach((p, i) => {
    if (!p.slideOut) return;
    const j = notes.findIndex((n) => n.string === p.string);
    if (j >= 0 && fingers[j] !== prevFingers[i]) cost += COST.slideFingerChange;
  });
  return cost;
}

function moveCost(fromFret: number, toFret: number): number {
  if (fromFret === toFret) return 0;
  if (Math.abs(toFret - fromFret) === 1) return COST.moveOneFret;
  return COST.moveBase + Math.abs(toFret - fromFret) * COST.movePerFret;
}

/** Choose fingers for every note in the song. */
export function assignFingering(timeline: Timeline): FingeringResult {
  const notes = timeline.notes;
  const fingerOf = new Array<number>(notes.length).fill(0);

  // Group notes that start together.
  const groups: { indexes: number[] }[] = [];
  notes.forEach((n, i) => {
    const last = groups[groups.length - 1];
    if (last && notes[last.indexes[0]].startTick === n.startTick) last.indexes.push(i);
    else groups.push({ indexes: [i] });
  });

  const steps = groups
    .map((g) => ({ indexes: g.indexes, ...fingeringOptions(g.indexes.map((i) => notes[i]), g.indexes) }))
    .filter((s) => s.options.length > 0);
  if (steps.length === 0) return { events: [], fingerOf };

  // Dynamic programming: best total cost ending in each option of each step.
  const best: number[][] = [];
  const back: number[][] = [];
  steps.forEach((step, si) => {
    best.push([]);
    back.push([]);
    step.options.forEach((opt, oi) => {
      if (si === 0) {
        best[si][oi] = opt.cost;
        back[si][oi] = -1;
        return;
      }
      let bestCost = Infinity;
      let bestPrev = 0;
      steps[si - 1].options.forEach((prevOpt, pi) => {
        const c =
          best[si - 1][pi] +
          moveCost(prevOpt.handFret, opt.handFret) +
          slideCost(steps[si - 1].notes, prevOpt.fingers, step.notes, opt.fingers);
        if (c < bestCost) {
          bestCost = c;
          bestPrev = pi;
        }
      });
      best[si][oi] = bestCost + opt.cost;
      back[si][oi] = bestPrev;
    });
  });

  // Walk back from the cheapest ending.
  const last = steps.length - 1;
  let oi = best[last].indexOf(Math.min(...best[last]));
  const chosen: number[] = new Array(steps.length);
  for (let si = last; si >= 0; si--) {
    chosen[si] = oi;
    oi = back[si][oi];
  }

  const events: HandEvent[] = steps.map((step, si) => {
    const opt = step.options[chosen[si]];
    const placements: Placement[] = step.notes.map((n, i) => {
      const note = notes[n.noteIndex];
      fingerOf[n.noteIndex] = opt.fingers[i];
      return {
        finger: opt.fingers[i],
        string: n.string,
        fret: n.fret,
        noteIndex: n.noteIndex,
        startMs: note.startMs,
        endMs: note.endMs,
        slideOut: n.slideOut,
      };
    });
    const groupNotes = step.indexes.map((i) => notes[i]);
    return {
      startMs: groupNotes[0].startMs,
      endMs: Math.max(...placements.map((p) => p.endMs)),
      handFret: opt.handFret,
      placements,
      barre: opt.barre,
      source: opt.source,
      chordName: opt.chordName,
    };
  });
  return { events, fingerOf };
}
