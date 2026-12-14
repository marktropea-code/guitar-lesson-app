import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Finger } from '../music/fingering';
import { fretPressPoint } from '../music/fretboard';
import type { HandState } from '../music/handMotion';
import { FINGER_BONES, fingertipPoint, knucklePosition, sameFretShifts, solveFinger, solveHand, solveTwoBone } from './handIK';

describe('solveTwoBone', () => {
  it('keeps both bone lengths and reaches a reachable target', () => {
    const root = new THREE.Vector3(0, 0, 0);
    const target = new THREE.Vector3(0.05, 0, 0);
    const joint = solveTwoBone(root, target, 0.04, 0.03, new THREE.Vector3(0, 0, 1));
    expect(joint.distanceTo(root)).toBeCloseTo(0.04, 6);
    expect(joint.distanceTo(target)).toBeCloseTo(0.03, 6);
    expect(joint.z).toBeGreaterThan(0); // bends towards the pole
  });
});

/** A hand state with the given fingers pressing. */
function stateWith(handFret: number, presses: { finger: Finger; string: number; fret: number }[]): HandState {
  return {
    handFret,
    fingers: ([1, 2, 3, 4] as Finger[]).map((finger) => {
      const p = presses.find((q) => q.finger === finger);
      const target = p ? { string: p.string, fret: p.fret } : { string: 3, fret: handFret + finger - 1 };
      return { finger, from: target, to: target, blend: 1, pressed: p ? 1 : 0, barre: null };
    }),
  };
}

describe('fingertips reach the frets', () => {
  for (const handFret of [1, 5, 12]) {
    for (const finger of [1, 2, 3, 4] as Finger[]) {
      const strings = finger === 4 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6];
      for (const string of strings) {
        const fret = handFret + finger - 1;
        it(`finger ${finger}, string ${string}, fret ${fret}`, () => {
          const pose = solveHand(stateWith(handFret, [{ finger, string, fret }]));
          const tip = pose.fingers[finger - 1].joints[3];
          const wanted = fingertipPoint({ string, fret }, finger, 0);
          expect(tip.distanceTo(wanted)).toBeLessThan(0.001);
          // And it's right over the spot from fretboard.ts.
          const press = fretPressPoint(string, fret);
          expect(Math.abs(tip.x - press.x)).toBeLessThan(0.001);
          expect(Math.abs(tip.y - press.y)).toBeLessThan(0.001);
        });
      }
    }
  }
});

describe('hand shape', () => {
  it('bones keep their lengths', () => {
    const knuckle = knucklePosition(2, 3);
    const pose = solveFinger(knuckle, fingertipPoint({ string: 5, fret: 4 }, 2, 0), FINGER_BONES[1]);
    const [k, pip, dip, tip] = pose.joints;
    expect(k.distanceTo(pip)).toBeCloseTo(FINGER_BONES[1].proximal, 6);
    expect(pip.distanceTo(dip)).toBeCloseTo(FINGER_BONES[1].middle, 6);
    expect(dip.distanceTo(tip)).toBeCloseTo(FINGER_BONES[1].distal, 6);
  });

  it('knuckles run from the index (towards the headstock) to the pinky', () => {
    const xs = [1, 2, 3, 4].map((f) => knucklePosition(f, 5).x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  it('fingers come over the high-E edge and arch above the strings', () => {
    const pose = solveHand(stateWith(3, [{ finger: 2, string: 4, fret: 4 }]));
    const [k, pip] = pose.fingers[1].joints;
    expect(k.y).toBeGreaterThan(0.03); // knuckle beyond the high E side
    expect(pip.z).toBeGreaterThan(0.01); // middle joint arched up
  });

  it('the thumb is behind the neck', () => {
    const pose = solveHand(stateWith(5, []));
    expect(pose.thumb[3].z).toBeLessThan(-0.03);
  });

  it('a lifted finger hovers above the strings', () => {
    const pose = solveHand(stateWith(5, []));
    expect(pose.fingers[0].joints[3].z).toBeGreaterThan(0.01);
  });
});

describe('F barre (Mark\'s feedback: the ring finger hid the pinky)', () => {
  const state: HandState = {
    handFret: 1,
    fingers: [
      { finger: 1, from: { string: 6, fret: 1 }, to: { string: 6, fret: 1 }, blend: 1, pressed: 1, barre: { fret: 1, fromString: 1, toString: 6 } },
      { finger: 2, from: { string: 3, fret: 2 }, to: { string: 3, fret: 2 }, blend: 1, pressed: 1, barre: null },
      { finger: 3, from: { string: 5, fret: 3 }, to: { string: 5, fret: 3 }, blend: 1, pressed: 1, barre: null },
      { finger: 4, from: { string: 4, fret: 3 }, to: { string: 4, fret: 3 }, blend: 1, pressed: 1, barre: null },
    ],
  };
  const pose = solveHand(state);

  it('the ring finger reaching the A string is fairly straight, not high-arched', () => {
    expect(pose.fingers[2].joints[1].z).toBeLessThan(0.032);
  });

  it('ring and pinky on the same fret sit side by side', () => {
    const ringTip = pose.fingers[2].joints[3];
    const pinkyTip = pose.fingers[3].joints[3];
    expect(pinkyTip.x - ringTip.x).toBeGreaterThan(0.008);
  });

  it('both still press behind the 3rd fret wire', () => {
    const shifts = sameFretShifts(state);
    expect(shifts[2]).toBeLessThan(0);
    expect(shifts[3]).toBeGreaterThan(0);
    for (const f of [3, 4]) {
      const tip = pose.fingers[f - 1].joints[3];
      expect(tip.x).toBeGreaterThan(fretPressPoint(1, 2).x);
      expect(tip.x).toBeLessThan(fretPressPoint(1, 3).x + 0.006);
    }
  });
});
