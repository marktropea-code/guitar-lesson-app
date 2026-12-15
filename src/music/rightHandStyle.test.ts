import { describe, expect, it } from 'vitest';
import { detectRightHandStyle, pluckFingers } from './rightHandStyle';
import { chord, C_CHORD, E_CHORD, song, type NoteSpec } from './rightHandTestHelpers';

/** A Travis-style bar on a C chord: alternating bass (A, D, low E, D) with melody notes on top. */
function travisBar(bar: number): NoteSpec[] {
  const b = bar * 4;
  return [
    [b, 1, 5, 3],
    [b, 0.5, 2, 1], // pinch
    [b + 1, 1, 4, 2],
    [b + 1.5, 0.5, 3, 0],
    [b + 2, 1, 6, 3],
    [b + 2, 0.5, 1, 0], // pinch
    [b + 3, 1, 4, 2],
    [b + 3.5, 0.5, 2, 1],
  ];
}

describe('detectRightHandStyle', () => {
  it('a Travis-style pattern is fingerstyle', () => {
    expect(detectRightHandStyle(song([0, 1, 2, 3].flatMap(travisBar)))).toBe('fingers');
  });

  it('the same pattern pasted as text (no ringing notes) is still fingerstyle', () => {
    const pasted = [0, 1].flatMap(travisBar).map(([b, , s, f], _i, all) => {
      const nextStart = all.find((n) => n[0] > b)?.[0] ?? b + 0.5;
      return [b, nextStart - b, s, f] as NoteSpec;
    });
    expect(detectRightHandStyle(song(pasted))).toBe('fingers');
  });

  it('a strummed chord song uses a pick', () => {
    const notes = [0, 0.5, 1, 1.5, 2, 3].flatMap((b) => chord(b, 0.5, b < 2 ? C_CHORD : E_CHORD));
    expect(detectRightHandStyle(song(notes))).toBe('pick');
  });

  it('a single-note riff uses a pick', () => {
    const notes: NoteSpec[] = [0, 0.5, 1, 1.5, 2, 2.5].map((b, i) => [b, 0.5, 6 - (i % 3), 3 + (i % 2) * 2]);
    expect(detectRightHandStyle(song(notes))).toBe('pick');
  });

  it('p, i, m, a written in the file mean fingerstyle', () => {
    const notes = chord(0, 1, E_CHORD).map(([b, d, s, f]) => [b, d, s, f, { rightFinger: 1 }] as NoteSpec);
    expect(detectRightHandStyle(song(notes))).toBe('fingers');
  });
});

describe('pluckFingers', () => {
  it('thumb on the bass, then index, middle, ring on G, B, high E', () => {
    expect(pluckFingers([6, 3, 2, 1])).toEqual([0, 1, 2, 3]);
    expect(pluckFingers([5, 2])).toEqual([0, 2]);
    expect(pluckFingers([4, 3])).toEqual([0, 1]);
  });

  it('treble notes keep their usual fingers', () => {
    expect(pluckFingers([2, 1])).toEqual([2, 3]);
    expect(pluckFingers([3])).toEqual([1]);
    expect(pluckFingers([1])).toEqual([3]);
  });

  it('a lone bass note takes the thumb', () => {
    expect(pluckFingers([5])).toEqual([0]);
  });

  it('three treble notes use i, m, a even off their usual strings', () => {
    expect(pluckFingers([4, 3, 2], [1, undefined, undefined])).toEqual([1, 2, 3]);
  });

  it('fingers written in the file are kept', () => {
    expect(pluckFingers([6, 1], [0, 1])).toEqual([0, 1]);
    expect(pluckFingers([3, 2], [2, 3])).toEqual([2, 3]);
  });
});
