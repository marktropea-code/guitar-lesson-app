import { describe, expect, it } from 'vitest';
import { crossingTime, FINGER_REST, PICK_REST, prepareRightHand, rightHandAt, sampleTrack } from './strumMotion';
import { chord, C_CHORD, E_CHORD, song } from './rightHandTestHelpers';

describe('pick motion', () => {
  it('the pick passes each string of a strum close to the moment the chord sounds', () => {
    const motion = prepareRightHand(song(chord(1, 1, C_CHORD)), 'pick');
    const pick = motion.tracks[0];
    for (const s of [5, 4, 3, 2, 1]) {
      const t = crossingTime(pick, s, 900, 1100);
      expect(t).toBeDefined();
      expect(Math.abs(t! - 1000)).toBeLessThanOrEqual(25);
    }
  });

  it('a down strum crosses the strings in order from the bass, touching them', () => {
    const motion = prepareRightHand(song(chord(1, 1, E_CHORD)), 'pick');
    const pick = motion.tracks[0];
    const times = [6, 5, 4, 3, 2, 1].map((s) => crossingTime(pick, s, 900, 1100)!);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(sampleTrack(pick, 1000, PICK_REST).lift).toBe(0);
  });

  it('a picked note is struck exactly on time', () => {
    const motion = prepareRightHand(song([[1, 1, 3, 5]]), 'pick');
    expect(sampleTrack(motion.tracks[0], 1000, PICK_REST).s).toBeCloseTo(3, 5);
  });

  it('silent swings between strums stay clear of the strings', () => {
    const motion = prepareRightHand(song([0, 1].flatMap((b) => chord(b, 0.5, E_CHORD))), 'pick');
    expect(sampleTrack(motion.tracks[0], 500, PICK_REST).lift).toBeGreaterThan(0.4);
  });

  it('waits at rest before the song starts', () => {
    const motion = prepareRightHand(song(chord(2, 1, E_CHORD)), 'pick');
    expect(rightHandAt(motion, -5000).parts[0]).toEqual(PICK_REST);
  });

  it('keeps up with fast sixteenth strums', () => {
    const beats = Array.from({ length: 8 }, (_, i) => i * 0.25);
    const motion = prepareRightHand(song(beats.flatMap((b) => chord(b, 0.25, E_CHORD))), 'pick');
    const times = motion.tracks[0].map((k) => k.t);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    for (const b of beats.slice(1)) {
      expect(crossingTime(motion.tracks[0], 3.5, b * 1000 - 40, b * 1000 + 40)).toBeDefined();
    }
  });
});

describe('fingerstyle motion', () => {
  const motion = prepareRightHand(song([[1, 1, 5, 3], [1, 1, 2, 1], [2, 1, 3, 0]]), 'fingers');

  it('each finger is on its string, touching, just before its note', () => {
    const at = rightHandAt(motion, 994);
    expect(at.parts[0]).toEqual({ s: 5, lift: 0 }); // thumb on the A string
    expect(at.parts[2]).toEqual({ s: 2, lift: 0 }); // middle on the B string
  });

  it('then pulls through: thumb towards the high E, fingers towards the bass', () => {
    const at = rightHandAt(motion, 1030);
    expect(at.parts[0].s).toBeLessThan(5);
    expect(at.parts[2].s).toBeGreaterThan(2);
  });

  it('fingers not playing wait at their usual strings', () => {
    expect(rightHandAt(motion, 994).parts[3]).toEqual(FINGER_REST[3]);
    expect(rightHandAt(motion, 1994).parts[1]).toEqual({ s: 3, lift: 0 });
  });
});
