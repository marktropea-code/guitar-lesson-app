/**
 * Where the parts of the right hand go, from the right-hand state (src/music/strumMotion.ts).
 *
 * Neck frame, as in src/music/fretboard.ts: x from the nut towards the bridge, y across the
 * strings (high E positive), z up out of the guitar's top.
 *
 * A right-handed player's strumming hand: the forearm rests on the upper edge of the lower
 * bout (the low-E side), the hand hangs over the strings with the fingers pointing towards
 * the high E (the floor, for the player), and the thumb is on the neck side.
 * - Pick style: the pick is held between the thumb pad and the side of the curled index
 *   finger, tip down into the strings, over the sound hole. The whole hand moves with the pick
 *   and leans as it swings, the pick trailing slightly.
 * - Fingerstyle: the hand floats between the sound hole and the bridge; the thumb reaches the
 *   bass strings from the neck side, and index, middle and ring reach down to their strings.
 */
import * as THREE from 'three';
import { DEFAULT_GUITAR, stringHeightAt, stringSpreadAt } from '../music/fretboard';
import type { RightHandState, TrackState } from '../music/strumMotion';
import { solveTwoBone } from './handIK';

const dims = DEFAULT_GUITAR;

/** Where the pick strums (over the sound hole) and where the fingers pluck (nearer the bridge). */
export const STRUM_X = 0.5;
export const PLUCK_X = 0.54;
/** How high a fully lifted pick or fingertip is above the strings. */
export const LIFT_HEIGHT = 0.018;
/** The pick tip dips this far below the strings' centre so it catches them. */
const PICK_DEPTH = 0.0015;
/** A fingertip's pad rests this far above the string's centre (fingertip radius). */
const PAD = 0.0055;
/** Where the forearm rests: past the bridge, on the low-E edge of the body, towards the player's elbow. */
export const ELBOW = new THREE.Vector3(0.8, -0.29, 0.05);

/** y of a position across the strings in string units (1 = high E, 6 = low E; in-between allowed). */
export function stringUnitY(s: number, x: number): number {
  return stringSpreadAt(x, dims) * (0.5 - (s - 1) / (dims.stringCount - 1));
}

/** Point for a pick tip or fingertip at a track state. */
export function contactPoint(state: TrackState, x: number, surfaceOffset: number): THREE.Vector3 {
  return new THREE.Vector3(x, stringUnitY(state.s, x), stringHeightAt(x, dims) + surfaceOffset + state.lift * LIFT_HEIGHT);
}

export type Chain = [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

export interface RightHandPose {
  /** Index, middle, ring, pinky: knuckle, middle joint, end joint, tip. */
  fingers: Chain[];
  thumb: Chain;
  knuckleCentre: THREE.Vector3;
  wrist: THREE.Vector3;
  elbow: THREE.Vector3;
  /** Thumb-side direction of the knuckle line. */
  knuckleAxis: THREE.Vector3;
  pick?: { tip: THREE.Vector3; quaternion: THREE.Quaternion };
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The pick-holding hand, relative to the pick tip, before it leans. */
const PICK_HAND = {
  fingers: [
    [v(0.03, -0.03, 0.065), v(0.034, 0.008, 0.056), v(0.022, 0.017, 0.034), v(0.008, 0.005, 0.024)],
    [v(0.049, -0.028, 0.066), v(0.054, 0.012, 0.058), v(0.051, 0.025, 0.036), v(0.045, 0.013, 0.024)],
    [v(0.066, -0.03, 0.064), v(0.07, 0.006, 0.055), v(0.067, 0.017, 0.035), v(0.061, 0.005, 0.026)],
    [v(0.081, -0.035, 0.06), v(0.085, -0.008, 0.051), v(0.082, 0.003, 0.036), v(0.077, -0.007, 0.028)],
  ] as Chain[],
  thumb: [v(0.012, -0.085, 0.072), v(-0.007, -0.052, 0.058), v(-0.015, -0.022, 0.041), v(-0.008, -0.003, 0.026)] as Chain,
  wrist: v(0.05, -0.118, 0.08),
};

/** The pick: tip at the origin pointing down into the strings, face angled to the strings. */
export const PICK_SIZE = { length: 0.027, width: 0.028 };
const PICK_FACE_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 1.0));

/** How far the hand leans per unit of speed across the strings (radians per string/second), and the most it leans. */
const LEAN_PER_SPEED = 0.0016;
const MAX_LEAN = 0.3;

export function leanFor(speed: number): number {
  return THREE.MathUtils.clamp(speed * LEAN_PER_SPEED, -MAX_LEAN, MAX_LEAN);
}

function solvePickHand(pick: TrackState, lean: number): RightHandPose {
  const tip = contactPoint(pick, STRUM_X, -PICK_DEPTH);
  // Lean about the string direction (x), pivoting on the pick tip: the hand leads, the pick trails.
  const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lean);
  const place = (p: THREE.Vector3) => p.clone().applyQuaternion(rot).add(tip);
  const fingers = PICK_HAND.fingers.map((chain) => chain.map(place) as Chain);
  const knuckleCentre = fingers.reduce((sum, f) => sum.add(f[0]), new THREE.Vector3()).divideScalar(4);
  return {
    fingers,
    thumb: PICK_HAND.thumb.map(place) as Chain,
    knuckleCentre,
    wrist: place(PICK_HAND.wrist),
    elbow: ELBOW.clone(),
    knuckleAxis: new THREE.Vector3(-1, 0, 0).applyQuaternion(rot),
    pick: { tip, quaternion: rot.clone().multiply(PICK_FACE_TURN) },
  };
}

/** Fingerstyle hand: knuckles relative to the hand's home point over the strings. */
const FINGER_KNUCKLES = [v(0.0, -0.036, 0.06), v(0.018, -0.033, 0.062), v(0.035, -0.029, 0.06), v(0.05, -0.026, 0.055)];
const THUMB_BASE = v(-0.006, -0.085, 0.07);
const FINGER_WRIST = v(0.035, -0.118, 0.085);
/** Bone lengths: knuckle → middle joint, middle joint → tip (middle and end bones together). */
export const PLUCK_FINGER_BONES = [
  [0.046, 0.05],
  [0.05, 0.053],
  [0.048, 0.05],
];
export const PLUCK_THUMB_BONES = [0.056, 0.05];
/** The thumb plays a little further towards the neck than the fingers. */
const THUMB_X_OFFSET = -0.03;
/** Middle joints bulge up and forwards, so the fingers hook over the strings; the thumb's bulges towards the neck. */
const FINGER_POLE = v(0, 0.5, 1).normalize();
const THUMB_POLE = v(-1, -0.2, 0.6).normalize();
/** The hand's home point: over the D–G strings at the plucking spot. */
const HOME_STRING = 3.5;

/** Bend a two-bone chain into four joints (the end joint sits a little off the straight middle-to-tip line). */
function fourJoints(root: THREE.Vector3, mid: THREE.Vector3, tip: THREE.Vector3, pole: THREE.Vector3): Chain {
  const end = mid.clone().lerp(tip, 0.55).addScaledVector(pole, 0.004);
  return [root, mid, end, tip];
}

function solveFingerHand(parts: TrackState[]): RightHandPose {
  const home = v(PLUCK_X, stringUnitY(HOME_STRING, PLUCK_X), 0);
  const fingers: Chain[] = FINGER_KNUCKLES.map((k, i) => {
    const knuckle = home.clone().add(k);
    if (i === 3) {
      // The little finger isn't used: it curls loosely under the ring finger.
      return [knuckle, knuckle.clone().add(v(0.004, 0.024, -0.01)), knuckle.clone().add(v(0.002, 0.034, -0.026)), knuckle.clone().add(v(-0.002, 0.026, -0.036))];
    }
    const state = parts[i + 1];
    const target = contactPoint(state, knuckle.x, PAD);
    const [a, b] = PLUCK_FINGER_BONES[i];
    return fourJoints(knuckle, solveTwoBone(knuckle, target, a, b, FINGER_POLE), target, FINGER_POLE);
  });
  const thumbBase = home.clone().add(THUMB_BASE);
  const thumbTip = contactPoint(parts[0], PLUCK_X + THUMB_X_OFFSET, PAD);
  const [ta, tb] = PLUCK_THUMB_BONES;
  const thumb = fourJoints(thumbBase, solveTwoBone(thumbBase, thumbTip, ta, tb, THUMB_POLE), thumbTip, THUMB_POLE);
  const knuckleCentre = fingers.reduce((sum, f) => sum.add(f[0]), new THREE.Vector3()).divideScalar(4);
  return {
    fingers,
    thumb,
    knuckleCentre,
    wrist: home.clone().add(FINGER_WRIST),
    elbow: ELBOW.clone(),
    knuckleAxis: v(-1, 0, 0),
  };
}

/** Joint positions for the right hand. `lean` is the (smoothed) lean from leanFor. */
export function solveRightHand(state: RightHandState, lean = leanFor(state.speed)): RightHandPose {
  return state.style === 'pick' ? solvePickHand(state.parts[0], lean) : solveFingerHand(state.parts);
}
