import { describe, expect, it } from 'vitest';
import { assignFingering, matchLibraryChord } from './fingering';
import { midiNoteFor } from './pitch';
import { buildTimeline, TICKS_PER_QUARTER as Q, type RawNote } from './timeline';

/**
 * Build a song from chord-chart style shapes: "x32010" means low E not played, A string 3rd fret,
 * D 2nd, G open, B 1st, high E open. Each shape lasts one quarter note.
 */
function song(...shapes: string[]) {
  const raw: RawNote[] = [];
  shapes.forEach((shape, beat) => {
    for (let i = 0; i < 6; i++) {
      const ch = shape[i];
      if (ch === 'x' || ch === '-') continue;
      const string = 6 - i;
      // Two-digit frets are written in brackets: "x(10)(12)..." is awkward, so use letters a=10, b=11, c=12…
      const fret = /[a-z]/.test(ch) ? ch.charCodeAt(0) - 87 : Number(ch);
      raw.push({ startTick: beat * Q, durationTicks: Q, string, fret, midi: midiNoteFor(string, fret) });
    }
  });
  const timeline = buildTimeline(raw, [{ tick: 0, bpm: 60 }]);
  return { timeline, ...assignFingering(timeline) };
}

/** Run of single notes: [string, fret] pairs, each an eighth note. */
function run(...notes: [number, number][]) {
  const raw: RawNote[] = notes.map(([string, fret], i) => ({
    startTick: (i * Q) / 2,
    durationTicks: Q / 2,
    string,
    fret,
    midi: midiNoteFor(string, fret),
  }));
  const timeline = buildTimeline(raw, [{ tick: 0, bpm: 60 }]);
  return { timeline, ...assignFingering(timeline) };
}

/** Fingers of the first event as "string:finger" from the thickest string, for readable expectations. */
function fingersOf(result: ReturnType<typeof song>, eventIndex = 0): string {
  return [...result.events[eventIndex].placements]
    .sort((a, b) => b.string - a.string)
    .map((p) => `${p.string}:${p.finger}`)
    .join(' ');
}

describe('chord library', () => {
  it('recognises common chords', () => {
    expect(matchLibraryChord([{ string: 5, fret: 3 }, { string: 4, fret: 2 }, { string: 2, fret: 1 }])?.name).toBe('C');
    expect(matchLibraryChord([{ string: 5, fret: 3 }])).toBeNull();
  });

  it('C uses ring, middle, index', () => {
    const r = song('x32010');
    expect(fingersOf(r)).toBe('5:3 4:2 2:1');
    expect(r.events[0].source).toBe('library');
    expect(r.events[0].chordName).toBe('C');
  });

  it('G uses middle on low E, index on A, ring on high E', () => {
    expect(fingersOf(song('320003'))).toBe('6:2 5:1 1:3');
  });

  it('D, Am and E use the standard shapes', () => {
    expect(fingersOf(song('xx0232'))).toBe('3:1 2:3 1:2');
    expect(fingersOf(song('x02210'))).toBe('4:2 3:3 2:1');
    expect(fingersOf(song('022100'))).toBe('5:2 4:3 3:1');
  });
});

describe('barre chords', () => {
  it('F (E shape, 1st fret) barres with the index finger', () => {
    const r = song('133211');
    expect(r.events[0].barre).toEqual({ fret: 1, fromString: 1, toString: 6 });
    expect(fingersOf(r)).toBe('6:1 5:3 4:4 3:2 2:1 1:1');
  });

  it('A-shape barre at the 5th fret (D major)', () => {
    const r = song('x57775');
    expect(r.events[0].barre).toEqual({ fret: 5, fromString: 1, toString: 5 });
    expect(r.events[0].handFret).toBe(5);
  });

  it('never barres over an open string', () => {
    // Two notes on the 2nd fret with an open G string between them: no barre possible.
    const r = song('x0222x'.replace('222', '202'));
    expect(r.events[0].barre).toBeNull();
  });
});

describe('single notes', () => {
  it('a chromatic run stays in one position, one finger per fret', () => {
    const r = run([3, 5], [3, 6], [3, 7], [3, 8]);
    expect(r.events.map((e) => e.placements[0].finger)).toEqual([1, 2, 3, 4]);
    expect(new Set(r.events.map((e) => e.handFret))).toEqual(new Set([5]));
  });

  it('the A minor pentatonic box at the 5th fret is played without moving the hand', () => {
    const r = run([6, 5], [6, 8], [5, 5], [5, 7], [4, 5], [4, 7], [3, 5], [3, 7], [2, 5], [2, 8], [1, 5], [1, 8]);
    expect(r.events.map((e) => e.placements[0].finger)).toEqual([1, 4, 1, 3, 1, 3, 1, 3, 1, 4, 1, 4]);
    expect(new Set(r.events.map((e) => e.handFret))).toEqual(new Set([5]));
  });

  it('shifts position when a run goes beyond the hand', () => {
    const r = run([1, 5], [1, 7], [1, 9], [1, 12], [1, 14]);
    const positions = r.events.map((e) => e.handFret);
    expect(new Set(positions).size).toBeGreaterThan(1);
    // The finger always lands on its fret: fret = position + finger - 1 (give or take a stretch).
    r.events.forEach((e) => {
      const p = e.placements[0];
      expect(Math.abs(p.fret - (e.handFret + p.finger - 1))).toBeLessThanOrEqual(1);
    });
  });
});

describe('slides', () => {
  it('a slide is played with one finger moving along the string', () => {
    const raw: RawNote[] = [
      { startTick: 0, durationTicks: Q, string: 4, fret: 2, midi: 52, slideOut: true },
      { startTick: Q, durationTicks: Q, string: 4, fret: 4, midi: 54 },
    ];
    const r = assignFingering(buildTimeline(raw, [{ tick: 0, bpm: 60 }]));
    const [a, b] = r.events.map((e) => e.placements[0].finger);
    expect(a).toBe(b);
  });
});

describe('low frets', () => {
  it('never puts the pinky on the 1st or 2nd fret', () => {
    for (const fret of [1, 2]) {
      const r = run([4, fret]);
      expect(r.events[0].placements[0].finger).toBeLessThan(4);
    }
  });
});

describe('general rules', () => {
  it('open strings and muted notes need no finger', () => {
    const r = song('x32010');
    const openOrMuted = r.timeline.notes.map((n, i) => (n.fret === 0 ? r.fingerOf[i] : -1)).filter((f) => f !== -1);
    expect(openOrMuted.every((f) => f === 0)).toBe(true);
  });

  it('no finger is used twice in a chord unless it is a barre', () => {
    for (const shape of ['x32010', '320003', 'x24432', '3x0003', 'x35553', '557655', 'x0244x']) {
      const r = song(shape);
      for (const e of r.events) {
        const fingers = e.placements.map((p) => p.finger);
        const repeated = fingers.filter((f, i) => fingers.indexOf(f) !== i);
        if (e.barre) expect(repeated.every((f) => f === 1)).toBe(true);
        else expect(repeated).toEqual([]);
      }
    }
  });

  it('lower frets never get higher fingers than higher frets', () => {
    for (const shape of ['x32010', '320003', 'x24432', '133211', 'x57775', '022100']) {
      const r = song(shape);
      for (const e of r.events) {
        for (const a of e.placements) {
          for (const b of e.placements) {
            if (a.fret < b.fret) expect(a.finger).toBeLessThan(b.finger);
          }
        }
      }
    }
  });

  it('uses the fingering written in a Guitar Pro file', () => {
    const raw: RawNote[] = [
      { startTick: 0, durationTicks: Q, string: 3, fret: 5, midi: 60, finger: 3 },
      { startTick: Q, durationTicks: Q, string: 3, fret: 7, midi: 62, finger: 4 },
    ];
    const r = assignFingering(buildTimeline(raw, [{ tick: 0, bpm: 60 }]));
    expect(r.events.map((e) => e.placements[0].finger)).toEqual([3, 4]);
    expect(r.events[0].source).toBe('file');
  });

  it('still returns something for an impossible stretch', () => {
    const r = song('1xxxx9'.replace('9', '9'));
    expect(r.events).toHaveLength(1);
    expect(r.events[0].placements).toHaveLength(2);
  });

  it('chord changes: C to G to Am to F keep their usual shapes', () => {
    const r = song('x32010', '320003', 'x02210', '133211');
    expect(r.events.map((e) => e.chordName ?? (e.barre ? 'barre' : '?'))).toEqual(['C', 'G', 'Am', 'barre']);
  });
});
