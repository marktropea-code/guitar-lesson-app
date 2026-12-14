import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GUITAR,
  pressXAtFret,
  fingerboardWidthAt,
  fretPressPoint,
  fretSpaceCentreX,
  fretX,
  stringHeightAt,
  stringSpreadAt,
  stringY,
} from './fretboard';

const scale = DEFAULT_GUITAR.scaleLength;

describe('fret positions', () => {
  it('the nut is at 0 and the 12th fret is exactly halfway along the string', () => {
    expect(fretX(0)).toBe(0);
    expect(fretX(12)).toBeCloseTo(scale / 2, 10);
  });

  it('the 24th fret is three quarters of the way', () => {
    expect(fretX(24)).toBeCloseTo((scale * 3) / 4, 10);
  });

  it('matches a real 25.5" guitar: 1st fret about 36.4 mm from the nut', () => {
    expect(fretX(1) * 1000).toBeCloseTo(36.37, 1);
  });

  it('frets get closer together going up the neck', () => {
    const gaps = Array.from({ length: 19 }, (_, i) => fretX(i + 1) - fretX(i));
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1]);
  });

  it('rejects frets that do not exist', () => {
    expect(() => fretX(-1)).toThrow();
    expect(() => fretPressPoint(1, 21)).toThrow();
    expect(() => fretPressPoint(1, 1.5)).toThrow();
  });
});

describe('string positions', () => {
  it('high E is on the positive-y side and low E on the negative side (a right-handed guitar)', () => {
    expect(stringY(1, 0)).toBeCloseTo(DEFAULT_GUITAR.stringSpreadAtNut / 2, 10);
    expect(stringY(6, 0)).toBeCloseTo(-DEFAULT_GUITAR.stringSpreadAtNut / 2, 10);
    expect(stringY(1, 0.2) + stringY(6, 0.2)).toBeCloseTo(0, 10);
  });

  it('strings are evenly spaced and in order', () => {
    const ys = [1, 2, 3, 4, 5, 6].map((s) => stringY(s, 0.1));
    const gaps = ys.slice(1).map((y, i) => y - ys[i]);
    for (const g of gaps) expect(g).toBeCloseTo(gaps[0], 10);
    expect(gaps[0]).toBeLessThan(0);
  });

  it('strings fan out towards the bridge, and the fingerboard widens with them', () => {
    expect(stringSpreadAt(scale)).toBeCloseTo(DEFAULT_GUITAR.stringSpreadAtBridge, 10);
    expect(stringSpreadAt(0.3)).toBeGreaterThan(stringSpreadAt(0.1));
    expect(fingerboardWidthAt(0.3) - stringSpreadAt(0.3)).toBeCloseTo(fingerboardWidthAt(0) - stringSpreadAt(0), 10);
  });

  it('strings rise slightly towards the bridge', () => {
    expect(stringHeightAt(scale)).toBeGreaterThan(stringHeightAt(0));
  });

  it('rejects strings that do not exist', () => {
    expect(() => stringY(0, 0)).toThrow();
    expect(() => stringY(7, 0)).toThrow();
  });
});

describe('pressXAtFret', () => {
  it('matches the press point on whole frets and goes smoothly in between', () => {
    expect(pressXAtFret(5)).toBeCloseTo(fretPressPoint(1, 5).x, 10);
    const mid = pressXAtFret(5.5);
    expect(mid).toBeGreaterThan(fretPressPoint(1, 5).x);
    expect(mid).toBeLessThan(fretPressPoint(1, 6).x);
    expect(pressXAtFret(20)).toBeCloseTo(fretPressPoint(1, 20).x, 10);
  });
});

describe('handedness', () => {
  it('looking at the top with the headstock on the left, the low E is at the bottom', () => {
    // x points from the nut towards the body (to the right), z out of the top towards the viewer,
    // so y points up the screen. The low E must have the lower y.
    expect(stringY(6, 0.2)).toBeLessThan(stringY(1, 0.2));
  });
});

describe('where a finger presses', () => {
  it('is just behind the fret wire, between the two frets', () => {
    const p = fretPressPoint(3, 5);
    expect(p.x).toBeGreaterThan(fretX(4));
    expect(p.x).toBeLessThan(fretX(5));
    expect(p.x).toBeGreaterThan(fretSpaceCentreX(5));
  });

  it('is on the right string', () => {
    const p = fretPressPoint(2, 3);
    expect(p.y).toBeCloseTo(stringY(2, p.x), 10);
  });

  it('an open string is at the nut', () => {
    expect(fretPressPoint(6, 0).x).toBe(0);
  });
});
