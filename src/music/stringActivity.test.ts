import { describe, expect, it } from 'vitest';
import { songTimeAt } from './playbackClock';
import { FADE_OUT_MS, glowAt, notesByString, stringStatesAt } from './stringActivity';
import { buildTimeline, TICKS_PER_QUARTER as Q } from './timeline';

// At 60 bpm a quarter note is 1000 ms, which keeps the numbers easy.
const timeline = buildTimeline(
  [
    { startTick: 0, durationTicks: Q, string: 3, fret: 2, midi: 57 },
    { startTick: Q, durationTicks: Q, string: 3, fret: 4, midi: 59 },
    { startTick: Q, durationTicks: 2 * Q, string: 6, fret: 0, midi: 40 },
    { startTick: 3 * Q, durationTicks: Q, string: 1, fret: 0, midi: 64, dead: true },
  ],
  [{ tick: 0, bpm: 60 }],
);
const byString = notesByString(timeline);

describe('glowAt', () => {
  const note = timeline.notes[0];
  it('is off before the note, full when struck, and dims through the note', () => {
    expect(glowAt(note, -1)).toBe(0);
    expect(glowAt(note, 0)).toBe(1);
    expect(glowAt(note, 500)).toBeCloseTo(0.8);
  });
  it('fades out shortly after the note ends', () => {
    expect(glowAt(note, 1000)).toBeCloseTo(0.6);
    expect(glowAt(note, 1000 + FADE_OUT_MS / 2)).toBeCloseTo(0.3);
    expect(glowAt(note, 1000 + FADE_OUT_MS)).toBe(0);
  });
});

describe('stringStatesAt', () => {
  it('groups notes by string', () => {
    expect(byString.map((l) => l.length)).toEqual([1, 0, 2, 0, 0, 1]);
  });

  it('shows the note each string is playing', () => {
    const states = stringStatesAt(byString, 200);
    expect(states[2].note?.fret).toBe(2);
    expect(states.filter((s) => s.note).map((s) => s.string)).toEqual([3]);
  });

  it('a new note on the same string replaces the old one', () => {
    const states = stringStatesAt(byString, 1050);
    expect(states[2].note?.fret).toBe(4);
    expect(states[5].note?.fret).toBe(0);
  });

  it('strings go quiet once their note has faded', () => {
    const states = stringStatesAt(byString, 2500);
    expect(states[2].note).toBeNull();
    expect(states[2].glow).toBe(0);
    expect(states[5].note).not.toBeNull();
  });

  it('passes muted notes through so they can be drawn as an X', () => {
    expect(stringStatesAt(byString, 3100)[0].note?.dead).toBe(true);
  });
});

describe('songTimeAt', () => {
  const anchor = { songMs: 1000, wallMs: 5000, playing: true, speed: 1 };
  it('moves forward with the wall clock while playing', () => {
    expect(songTimeAt(anchor, 5100)).toBe(1100);
  });
  it('moves at half rate at half speed', () => {
    expect(songTimeAt({ ...anchor, speed: 0.5 }, 5100)).toBe(1050);
  });
  it('stands still when paused', () => {
    expect(songTimeAt({ ...anchor, playing: false }, 9000)).toBe(1000);
  });
  it('does not run far ahead if position reports stop', () => {
    expect(songTimeAt(anchor, 60000)).toBe(1300);
  });
});
