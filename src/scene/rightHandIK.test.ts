import { describe, expect, it } from 'vitest';
import { stringHeightAt, stringY } from '../music/fretboard';
import { FINGER_REST, type TrackState } from '../music/strumMotion';
import { contactPoint, leanFor, PLUCK_X, solveRightHand, STRUM_X } from './rightHandIK';

describe('pick hand', () => {
  it('the pick tip touches the string it is on', () => {
    for (const s of [1, 3, 6]) {
      const pose = solveRightHand({ style: 'pick', parts: [{ s, lift: 0 }], speed: 0 });
      const tip = pose.pick!.tip;
      expect(tip.x).toBeCloseTo(STRUM_X, 6);
      expect(tip.y).toBeCloseTo(stringY(s, STRUM_X), 6);
      expect(Math.abs(tip.z - stringHeightAt(STRUM_X))).toBeLessThan(0.002);
    }
  });

  it('a lifted pick clears the strings', () => {
    const pose = solveRightHand({ style: 'pick', parts: [{ s: 3, lift: 0.6 }], speed: 0 });
    expect(pose.pick!.tip.z - stringHeightAt(STRUM_X)).toBeGreaterThan(0.008);
  });

  it('the hand sits above the strings, on the low-E side of the pick, and leans with the stroke', () => {
    const still = solveRightHand({ style: 'pick', parts: [{ s: 3, lift: 0 }], speed: 0 });
    expect(still.wrist.z).toBeGreaterThan(0.05);
    expect(still.wrist.y).toBeLessThan(still.pick!.tip.y);
    // A downstroke (towards the high E, +y) leans the hand ahead of the pick.
    const down = solveRightHand({ style: 'pick', parts: [{ s: 3, lift: 0 }], speed: -150 });
    expect(down.knuckleCentre.y).toBeGreaterThan(still.knuckleCentre.y);
    expect(Math.abs(leanFor(-10000))).toBeLessThanOrEqual(0.3);
  });
});

describe('fingerstyle hand', () => {
  const pose = (parts: TrackState[]) => solveRightHand({ style: 'fingers', parts, speed: 0 });

  it('index, middle and ring reach any of the top four strings', () => {
    for (let finger = 1; finger <= 3; finger++) {
      for (const s of [1, 2, 3, 4]) {
        const parts = FINGER_REST.map((r) => ({ ...r }));
        parts[finger] = { s, lift: 0 };
        const tip = pose(parts).fingers[finger - 1][3];
        const target = contactPoint(parts[finger], tip.x, 0.0055);
        expect(tip.distanceTo(target)).toBeLessThan(0.001);
      }
    }
  });

  it('the thumb reaches the bass strings and the G string', () => {
    for (const s of [3, 4, 5, 6]) {
      const parts = FINGER_REST.map((r) => ({ ...r }));
      parts[0] = { s, lift: 0 };
      const tip = pose(parts).thumb[3];
      expect(tip.distanceTo(contactPoint(parts[0], tip.x, 0.0055))).toBeLessThan(0.001);
      expect(tip.x).toBeLessThan(PLUCK_X);
    }
  });

  it('has no pick', () => {
    expect(pose(FINGER_REST).pick).toBeUndefined();
  });
});
