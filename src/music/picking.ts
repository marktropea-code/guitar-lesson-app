/**
 * How each note is struck by the right hand: strum or single pick, down or up, and (for
 * fingerstyle) which finger plucks it. Pure logic, no 3D.
 *
 * Directions: "down" travels from the low E towards the high E (string 6 → 1), "up" the other way.
 *
 * Rules, in order:
 * 1. Pick directions written in the Guitar Pro file (pickstroke or brush arrows) win.
 * 2. Strums follow a steady down-up motion in time: on the beat = down, between beats = up
 *    (in eighths; if strums land on sixteenths, each eighth splits into down-up instead).
 * 3. Single notes alternate down, up, down, up, starting again on a down after a rest.
 */
import { groupByStart, looksStrummed, pluckFingers, type NoteGroup, type RightHandStyle } from './rightHandStyle';
import { TICKS_PER_QUARTER, type Timeline } from './timeline';

export type StrokeDirection = 'down' | 'up';

export interface Stroke {
  startTick: number;
  startMs: number;
  /** strum: across several strings; pick: one or two strings with the pick; pluck: one fingerstyle note. */
  kind: 'strum' | 'pick' | 'pluck';
  direction: StrokeDirection;
  /** Strings struck, in the order the hand meets them. */
  strings: number[];
  noteIndexes: number[];
  /** Fingerstyle finger (0 p, 1 i, 2 m, 3 a); strums with fingers use the index. */
  finger?: number;
  /** Not played: the hand swings past the strings to keep time between strums. */
  ghost?: boolean;
}

const EIGHTH = TICKS_PER_QUARTER / 2;
const SIXTEENTH = TICKS_PER_QUARTER / 4;

/** Strum grid: eighths, unless some strum lands on an off-beat sixteenth. */
export function strumGrid(strumTicks: readonly number[]): number {
  return strumTicks.some((t) => t % EIGHTH === SIXTEENTH) ? SIXTEENTH : EIGHTH;
}

/** Direction on the grid, or undefined if the tick isn't on it (a triplet, say). */
export function gridDirection(tick: number, unit: number): StrokeDirection | undefined {
  if (tick % unit !== 0) return undefined;
  return (tick / unit) % 2 === 0 ? 'down' : 'up';
}

const opposite = (d: StrokeDirection): StrokeDirection => (d === 'down' ? 'up' : 'down');

/** Strings in the order a stroke meets them. */
export function travelOrder(strings: readonly number[], direction: StrokeDirection): number[] {
  return [...strings].sort((a, b) => (direction === 'down' ? b - a : a - b));
}

function writtenStroke(timeline: Timeline, g: NoteGroup): StrokeDirection | undefined {
  for (const i of g.noteIndexes) if (timeline.notes[i].stroke) return timeline.notes[i].stroke;
  return undefined;
}

/** How long between two strums the hand keeps swinging in time (two beats). */
const MAX_GHOST_GAP = 2 * TICKS_PER_QUARTER;

/** Work out every stroke of the song for the given right-hand style. */
export function assignStrokes(timeline: Timeline, style: RightHandStyle): Stroke[] {
  const groups = groupByStart(timeline);
  const isStrum = (g: NoteGroup) => (style === 'pick' ? g.strings.length >= 3 : looksStrummed(g.strings));
  const unit = strumGrid(groups.filter(isStrum).map((g) => g.startTick));
  const strokes: Stroke[] = [];
  let previous: StrokeDirection | undefined;
  let previousEnd = -Infinity;

  for (const g of groups) {
    const written = writtenStroke(timeline, g);
    const afterRest = g.startTick > previousEnd;
    if (isStrum(g)) {
      const direction = written ?? gridDirection(g.startTick, unit) ?? (previous ? opposite(previous) : 'down');
      strokes.push({
        startTick: g.startTick,
        startMs: g.startMs,
        kind: 'strum',
        direction,
        strings: travelOrder(g.strings, direction),
        noteIndexes: g.noteIndexes,
        finger: style === 'fingers' ? 1 : undefined,
      });
      previous = direction;
    } else if (style === 'pick') {
      const direction = written ?? (afterRest || !previous ? 'down' : opposite(previous));
      strokes.push({
        startTick: g.startTick,
        startMs: g.startMs,
        kind: 'pick',
        direction,
        strings: travelOrder(g.strings, direction),
        noteIndexes: g.noteIndexes,
      });
      previous = direction;
    } else {
      // Fingerstyle: one pluck per note, all at once.
      const byString = g.strings.map((s) => g.noteIndexes.find((i) => timeline.notes[i].string === s)!);
      const fingers = pluckFingers(
        g.strings,
        byString.map((i) => timeline.notes[i].rightFinger),
      );
      g.strings.forEach((s, k) => {
        strokes.push({
          startTick: g.startTick,
          startMs: g.startMs,
          kind: 'pluck',
          // The thumb pushes towards the high E; the fingers pull up towards the bass side.
          direction: fingers[k] === 0 ? 'down' : 'up',
          strings: [s],
          noteIndexes: [byString[k]],
          finger: fingers[k],
        });
      });
      previous = undefined;
    }
    previousEnd = Math.max(previousEnd, g.endTick);
  }
  return style === 'pick' ? withGhostSwings(strokes, unit) : strokes;
}

/**
 * Between two nearby strums, add the swings where nothing is played, so the hand keeps
 * its down-up motion in time (like a teacher's hand that never stops).
 */
function withGhostSwings(strokes: Stroke[], unit: number): Stroke[] {
  const result: Stroke[] = [];
  strokes.forEach((a, i) => {
    result.push(a);
    const b = strokes[i + 1];
    if (!b || a.kind !== 'strum' || b.kind !== 'strum' || b.startTick - a.startTick > MAX_GHOST_GAP) return;
    if (a.startTick % unit !== 0) return;
    const msPerTick = (b.startMs - a.startMs) / Math.max(1, b.startTick - a.startTick);
    let expected = opposite(a.direction);
    for (let tick = a.startTick + unit; tick < b.startTick; tick += unit) {
      const direction = gridDirection(tick, unit) ?? expected;
      result.push({
        startTick: tick,
        startMs: a.startMs + (tick - a.startTick) * msPerTick,
        kind: 'strum',
        direction,
        strings: travelOrder(a.strings, direction),
        noteIndexes: [],
        ghost: true,
      });
      expected = opposite(direction);
    }
  });
  return result;
}
