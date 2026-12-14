/**
 * Where things are on a guitar neck, in metres.
 *
 * This is the one place that knows fret spacing and string spacing. The 3D guitar
 * (Phase 2) draws from it and the fretting hand (Phase 3) will aim fingertips with it,
 * so the two always agree. Pure maths, no 3D library.
 *
 * Coordinates (the "neck frame"):
 *   x runs along the strings: 0 at the nut, increasing towards the bridge.
 *   y runs across the strings: string 1 (high E) at positive y, string 6 (low E) at negative y.
 *   z points up out of the fingerboard (the way the guitar's top faces).
 * This is a right-handed guitar: looking at its top with the headstock on the left,
 * the low E is at the bottom. (Getting y the other way round makes a left-handed guitar.)
 */

export interface GuitarDimensions {
  /** Nut-to-saddle string length. 0.648 m (25.5") is a common acoustic/Fender scale. */
  scaleLength: number;
  fretCount: number;
  stringCount: number;
  /** Distance between the outer strings at the nut and at the bridge. */
  stringSpreadAtNut: number;
  stringSpreadAtBridge: number;
  /** Fingerboard width at the nut. Widens towards the body. */
  fingerboardWidthAtNut: number;
  /** Height of the strings above the fingerboard at the nut and at the bridge (the "action"). */
  stringHeightAtNut: number;
  stringHeightAtBridge: number;
  /** Where the fingertip presses, as a fraction of the way from the lower fret to the higher one. */
  pressPoint: number;
}

export const DEFAULT_GUITAR: GuitarDimensions = {
  scaleLength: 0.648,
  fretCount: 20,
  stringCount: 6,
  stringSpreadAtNut: 0.036,
  stringSpreadAtBridge: 0.054,
  fingerboardWidthAtNut: 0.044,
  stringHeightAtNut: 0.0015,
  stringHeightAtBridge: 0.004,
  pressPoint: 0.75,
};

/** Frets on a guitar's top marked with a dot. Double dots at 12 and 24. */
export const INLAY_FRETS = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
export const DOUBLE_INLAY_FRETS = [12, 24];

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Distance from the nut to fret `n`. Each fret shortens the vibrating string by
 * the twelfth root of 2 (one semitone), so the 12th fret is exactly halfway.
 */
export function fretX(n: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  if (n < 0) throw new RangeError(`Fret ${n} does not exist`);
  return dims.scaleLength * (1 - 2 ** (-n / 12));
}

/** How far apart the outer strings are at distance x from the nut (they fan out towards the bridge). */
export function stringSpreadAt(x: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  const t = x / dims.scaleLength;
  return dims.stringSpreadAtNut + (dims.stringSpreadAtBridge - dims.stringSpreadAtNut) * t;
}

/** Fingerboard width at distance x from the nut (it widens at the same rate as the strings spread). */
export function fingerboardWidthAt(x: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  return dims.fingerboardWidthAtNut + (stringSpreadAt(x, dims) - dims.stringSpreadAtNut);
}

/** y position of a string (1 = high E) at distance x from the nut. */
export function stringY(stringNumber: number, x: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  if (stringNumber < 1 || stringNumber > dims.stringCount) {
    throw new RangeError(`String ${stringNumber} does not exist on a ${dims.stringCount}-string guitar`);
  }
  const fraction = dims.stringCount === 1 ? 0.5 : (stringNumber - 1) / (dims.stringCount - 1);
  return stringSpreadAt(x, dims) * (0.5 - fraction);
}

/** Height of the strings above the fingerboard at distance x from the nut. */
export function stringHeightAt(x: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  const t = x / dims.scaleLength;
  return dims.stringHeightAtNut + (dims.stringHeightAtBridge - dims.stringHeightAtNut) * t;
}

/** A point on a string, at distance x from the nut. */
export function pointOnString(stringNumber: number, x: number, dims: GuitarDimensions = DEFAULT_GUITAR): Point3 {
  return { x, y: stringY(stringNumber, x, dims), z: stringHeightAt(x, dims) };
}

/**
 * Where a fingertip presses to play a fret: just behind the fret wire, on the string.
 * Fret 0 (open string) has no fingertip, so this returns the point on the nut.
 */
export function fretPressPoint(stringNumber: number, fret: number, dims: GuitarDimensions = DEFAULT_GUITAR): Point3 {
  if (!Number.isInteger(fret) || fret < 0 || fret > dims.fretCount) {
    throw new RangeError(`Fret ${fret} is not on a ${dims.fretCount}-fret neck`);
  }
  if (fret === 0) return pointOnString(stringNumber, 0, dims);
  const lower = fretX(fret - 1, dims);
  const upper = fretX(fret, dims);
  return pointOnString(stringNumber, lower + (upper - lower) * dims.pressPoint, dims);
}

/**
 * Distance from the nut where a finger presses at a fret that can be in-between (for a hand
 * sliding along the neck). Fret 2.5 is halfway between the press points of frets 2 and 3.
 * Below fret 1 it extends the spacing of fret 1 towards the nut.
 */
export function pressXAtFret(fret: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  const pressX = (n: number) => fretPressPoint(1, n, dims).x;
  const clamped = Math.min(Math.max(fret, 1), dims.fretCount);
  const lower = Math.min(Math.floor(clamped), dims.fretCount - 1);
  const t = clamped - lower;
  return pressX(lower) + (pressX(lower + 1) - pressX(lower)) * t;
}

/** The middle of the space between two frets, along the neck (used for inlay dots). */
export function fretSpaceCentreX(fret: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  return (fretX(fret - 1, dims) + fretX(fret, dims)) / 2;
}
