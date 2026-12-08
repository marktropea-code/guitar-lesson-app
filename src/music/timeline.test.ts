import { describe, expect, it } from 'vitest';
import { buildTimeline, normalizeTempos, notesAtTick, ticksToMs, TICKS_PER_QUARTER as Q } from './timeline';

describe('ticksToMs', () => {
  it('at 120 bpm a quarter note lasts 500 ms', () => {
    const tempos = normalizeTempos([{ tick: 0, bpm: 120 }]);
    expect(ticksToMs(Q, tempos)).toBe(500);
    expect(ticksToMs(4 * Q, tempos)).toBe(2000);
  });
  it('follows a tempo change halfway through', () => {
    const tempos = normalizeTempos([{ tick: 0, bpm: 120 }, { tick: 4 * Q, bpm: 60 }]);
    expect(ticksToMs(4 * Q, tempos)).toBe(2000);
    expect(ticksToMs(5 * Q, tempos)).toBe(3000);
  });
  it('fills in a starting tempo when none is given', () => {
    expect(normalizeTempos([], 90)).toEqual([{ tick: 0, bpm: 90 }]);
    expect(normalizeTempos([{ tick: Q, bpm: 60 }])[0]).toEqual({ tick: 0, bpm: 60 });
  });
});

describe('buildTimeline', () => {
  const timeline = buildTimeline(
    [
      { startTick: Q, durationTicks: Q, string: 2, fret: 1, midi: 60 },
      { startTick: 0, durationTicks: Q, string: 3, fret: 2, midi: 57 },
      { startTick: Q, durationTicks: 2 * Q, string: 5, fret: 3, midi: 48 },
    ],
    [{ tick: 0, bpm: 60 }],
  );

  it('puts notes in playing order with times in ms', () => {
    expect(timeline.notes.map((n) => [n.string, n.fret, n.startMs, n.endMs])).toEqual([
      [3, 2, 0, 1000],
      [2, 1, 1000, 2000],
      [5, 3, 1000, 3000],
    ]);
    expect(timeline.durationMs).toBe(3000);
  });

  it('finds the notes sounding at any moment', () => {
    expect(notesAtTick(timeline, 0).map((n) => n.fret)).toEqual([2]);
    expect(notesAtTick(timeline, Q).map((n) => n.string)).toEqual([2, 5]);
    expect(notesAtTick(timeline, 2 * Q + 10).map((n) => n.string)).toEqual([5]);
    expect(notesAtTick(timeline, 10 * Q)).toEqual([]);
  });
});
