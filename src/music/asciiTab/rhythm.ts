/**
 * Guessing rhythm from spacing.
 *
 * Text tab doesn't say how long notes are, but people usually space it so that
 * notes further apart last longer. We find the "normal" gap between notes (the
 * shortest gap that comes up often), call that the shortest note, and give
 * wider gaps proportionally longer notes, rounded to ordinary note lengths.
 */
import type { TabBlock } from './parse';

/** Note lengths we round to, in quarter notes (1 = quarter, 0.5 = eighth, 1.5 = dotted quarter…). */
export const ALLOWED_LENGTHS = [0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;

export type ShortestNote = 8 | 16;

/**
 * Find the normal gap: the smallest gap that makes up at least a fifth of all gaps
 * (and comes up at least twice, when there are enough notes to tell).
 * A one-off narrower gap becomes a shorter note rather than redefining "normal".
 */
export function estimateUnitGap(gaps: readonly number[]): number {
  const positive = gaps.filter((g) => g > 0);
  if (positive.length === 0) return 2;
  const counts = new Map<number, number>();
  for (const g of positive) counts.set(g, (counts.get(g) ?? 0) + 1);
  const threshold = positive.length >= 4 ? Math.max(2, positive.length * 0.2) : 1;
  const sorted = [...counts.keys()].sort((a, b) => a - b);
  for (const g of sorted) {
    if ((counts.get(g) ?? 0) >= threshold) return g;
  }
  return sorted[0];
}

/** Round a length (in quarter notes) to the nearest ordinary note length. */
export function snapLength(quarters: number): number {
  let best: number = ALLOWED_LENGTHS[0];
  for (const len of ALLOWED_LENGTHS) {
    // Compare on a log scale so 3 vs 4 is judged like 0.75 vs 1.
    if (Math.abs(Math.log(quarters / len)) < Math.abs(Math.log(quarters / best))) best = len;
  }
  return best;
}

/** The gaps between neighbouring notes inside each bar, across the whole tab. */
export function collectGaps(blocks: readonly TabBlock[]): number[] {
  const gaps: number[] = [];
  for (const block of blocks) {
    for (const seg of block.segments) {
      for (let i = 0; i + 1 < seg.events.length; i++) {
        gaps.push(seg.events[i + 1].column - seg.events[i].column);
      }
    }
  }
  return gaps;
}

/**
 * People often space tab unevenly by a character (a two-digit fret, a typo).
 * When the normal gap is 3 or more characters, a gap one character off a whole number
 * of normal gaps is treated as that whole number.
 */
export function forgiveSloppySpacing(gap: number, unitGap: number): number {
  if (unitGap < 3) return gap;
  const nearest = Math.max(1, Math.round(gap / unitGap)) * unitGap;
  return Math.abs(gap - nearest) <= 1 ? nearest : gap;
}

export interface TimedItem {
  /** Index into the segment's events, or -1 for a rest. */
  eventIndex: number;
  /** Length in quarter notes. */
  length: number;
}

/**
 * Give each note in a segment a length.
 * @param unitGap the normal gap in characters
 * @param shortestNote whether the normal gap is an eighth (8) or sixteenth (16) note
 */
export function timeSegment(
  columns: readonly number[],
  segStart: number,
  segEnd: number,
  unitGap: number,
  shortestNote: ShortestNote,
): TimedItem[] {
  const unitLength = shortestNote === 16 ? 0.25 : 0.5;
  const items: TimedItem[] = [];
  // Tab writers usually leave a dash or two after each bar line. That padding belongs to the last
  // note of the bar, so the bar is measured "round the corner": the last note lasts until the bar
  // line plus the padding at the start. Many writers pad both ends of a bar, which makes the last
  // gap look a little too long, so for the last note we round down unless it's clearly longer.
  // A gap at the start clearly wider than normal padding is a rest.
  const leading = columns[0] - segStart;
  const leadingIsRest = leading >= unitGap * 2;
  if (leadingIsRest) {
    items.push({ eventIndex: -1, length: snapLength((leading / unitGap) * unitLength) });
  }
  for (let i = 0; i < columns.length; i++) {
    const isLast = i + 1 === columns.length;
    const next = isLast ? segEnd + (leadingIsRest ? 0 : leading) : columns[i + 1];
    const rawGap = Math.max(1, next - columns[i]);
    const ratio = isLast
      ? Math.max(1, Math.floor(rawGap / unitGap + 0.25))
      : forgiveSloppySpacing(rawGap, unitGap) / unitGap;
    items.push({ eventIndex: i, length: snapLength(Math.min(4, ratio * unitLength)) });
  }
  return items;
}

/** Time signature that fits a bar of the given length, e.g. 4 quarters → 4/4, 3.5 quarters → 7/8. */
export function timeSignatureFor(quarters: number): [number, number] {
  const sixteenths = Math.round(quarters * 4);
  if (sixteenths % 4 === 0) return [sixteenths / 4, 4];
  if (sixteenths % 2 === 0) return [sixteenths / 2, 8];
  return [sixteenths, 16];
}

/**
 * Split a long run of notes (tab without bar lines) into bars of about 4/4.
 * Returns the index where each bar starts.
 */
export function splitIntoBars(lengths: readonly number[], barLength = 4): number[] {
  const starts = [0];
  let total = 0;
  lengths.forEach((len, i) => {
    if (total >= barLength - 1e-9) {
      starts.push(i);
      total = 0;
    }
    total += len;
  });
  return starts;
}
