import { describe, expect, it } from 'vitest';
import { assignStrokes, gridDirection, strumGrid } from './picking';
import { chord, C_CHORD, E_CHORD, song } from './rightHandTestHelpers';

const played = (strokes: ReturnType<typeof assignStrokes>) => strokes.filter((s) => !s.ghost);

describe('strums', () => {
  it('a C chord strum starts on the A string, not the low E', () => {
    const [s] = assignStrokes(song(chord(0, 1, C_CHORD)), 'pick');
    expect(s.kind).toBe('strum');
    expect(s.direction).toBe('down');
    expect(s.strings).toEqual([5, 4, 3, 2, 1]);
  });

  it('an E chord crosses all six strings', () => {
    const [s] = assignStrokes(song(chord(0, 1, E_CHORD)), 'pick');
    expect(s.strings).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it('straight eighth strums go down-up-down-up', () => {
    const notes = [0, 0.5, 1, 1.5, 2, 2.5].flatMap((b) => chord(b, 0.5, E_CHORD));
    const dirs = played(assignStrokes(song(notes), 'pick')).map((s) => s.direction);
    expect(dirs).toEqual(['down', 'up', 'down', 'up', 'down', 'up']);
  });

  it('an up strum goes from the high E towards the bass', () => {
    const strokes = assignStrokes(song([...chord(0, 0.5, C_CHORD), ...chord(0.5, 0.5, C_CHORD)]), 'pick');
    expect(strokes[1].direction).toBe('up');
    expect(strokes[1].strings).toEqual([1, 2, 3, 4, 5]);
  });

  it('a missed upstroke keeps the next downstroke on the beat, with a silent swing in between', () => {
    // Down on 1, (miss the "and"), down on 2, up on the "and" of 2.
    const notes = [0, 1, 1.5].flatMap((b) => chord(b, 0.5, E_CHORD));
    const strokes = assignStrokes(song(notes), 'pick');
    expect(played(strokes).map((s) => s.direction)).toEqual(['down', 'down', 'up']);
    const ghost = strokes.filter((s) => s.ghost);
    expect(ghost).toHaveLength(1);
    expect(ghost[0].direction).toBe('up');
    expect(ghost[0].startMs).toBeCloseTo(500);
  });

  it('switches to a sixteenth grid when strums land on sixteenths', () => {
    expect(strumGrid([0, 240, 480])).toBe(240);
    expect(strumGrid([0, 480, 960])).toBe(480);
    expect(gridDirection(240, 240)).toBe('up');
    expect(gridDirection(480, 240)).toBe('down');
    expect(gridDirection(320, 480)).toBeUndefined();
  });

  it('directions written in the Guitar Pro file win', () => {
    const [s] = assignStrokes(song(chord(0, 1, E_CHORD, { stroke: 'up' })), 'pick');
    expect(s.direction).toBe('up');
    expect(s.strings[0]).toBe(1);
  });
});

describe('picked notes', () => {
  it('alternate down and up, and restart on a down after a rest', () => {
    const t = song([
      [0, 0.25, 3, 5],
      [0.25, 0.25, 3, 7],
      [0.5, 0.25, 2, 5],
      [0.75, 0.25, 2, 6],
      // a rest, then a new phrase on the "and"
      [2.5, 0.5, 1, 5],
      [3, 0.5, 1, 7],
    ]);
    const strokes = assignStrokes(t, 'pick');
    expect(strokes.every((s) => s.kind === 'pick')).toBe(true);
    expect(strokes.map((s) => s.direction)).toEqual(['down', 'up', 'down', 'up', 'down', 'up']);
  });

  it('written pick directions win over alternate picking', () => {
    const t = song([
      [0, 0.5, 3, 5, { stroke: 'down' }],
      [0.5, 0.5, 3, 7, { stroke: 'down' }],
    ]);
    expect(assignStrokes(t, 'pick').map((s) => s.direction)).toEqual(['down', 'down']);
  });
});

describe('fingerstyle strokes', () => {
  it('a pinch is two plucks: thumb on the bass, a finger on the treble', () => {
    const strokes = assignStrokes(song([[0, 1, 6, 3], [0, 1, 1, 3]]), 'fingers');
    expect(strokes.map((s) => [s.kind, s.strings[0], s.finger])).toEqual([
      ['pluck', 6, 0],
      ['pluck', 1, 3],
    ]);
  });

  it('a full chord is brushed with the index finger', () => {
    const [s] = assignStrokes(song(chord(0, 1, E_CHORD)), 'fingers');
    expect(s.kind).toBe('strum');
    expect(s.finger).toBe(1);
  });
});
