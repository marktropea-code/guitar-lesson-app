/**
 * Inverse kinematics for the fretting hand: given where a fingertip must be, work out
 * where the finger's joints go.
 *
 * Everything is in the neck frame of src/music/fretboard.ts (x from the nut towards the
 * body, y across the strings with the high E positive, z up out of the fingerboard).
 *
 * A right-handed player's left hand: the thumb sits behind the neck, the palm below the
 * high-E edge, and the fingers arch over the fingerboard from the high-E side, landing
 * nearly upright on their tips. Each finger is three bones: proximal (knuckle to middle
 * joint), middle, and distal (to the tip).
 */
import * as THREE from 'three';
import { DEFAULT_GUITAR, pressXAtFret, pointOnString, stringHeightAt, stringY, type GuitarDimensions } from '../music/fretboard';
import type { Barre } from '../music/fingering';
import type { FingerTarget, HandState } from '../music/handMotion';

export interface FingerBones {
  /** Lengths in metres: knuckle→middle joint, middle joint→end joint, end joint→tip. */
  proximal: number;
  middle: number;
  distal: number;
  /** Thickness (radius) at the knuckle. */
  radius: number;
}

/** Slightly larger than a real adult hand, to read well on screen. Index, middle, ring, pinky. */
export const FINGER_BONES: FingerBones[] = [
  { proximal: 0.046, middle: 0.028, distal: 0.022, radius: 0.0082 },
  { proximal: 0.05, middle: 0.031, distal: 0.023, radius: 0.0086 },
  { proximal: 0.048, middle: 0.029, distal: 0.022, radius: 0.0082 },
  { proximal: 0.04, middle: 0.024, distal: 0.02, radius: 0.0072 },
];

export const THUMB_BONES = { metacarpal: 0.042, proximal: 0.032, distal: 0.027, radius: 0.0095 };

/** Knuckles sit just beyond the high-E edge of the neck, a little behind the fingerboard surface. */
const KNUCKLE_Y = 0.05;
const KNUCKLE_Z = -0.004;
const KNUCKLE_SPACING = 0.019;
/** How high a lifted fingertip hovers above the strings. */
export const HOVER_HEIGHT = 0.013;
/** Extra lift in the middle of a move, so fingers travel over the strings rather than through them. */
const MOVE_ARC = 0.012;
/** Fingertips land nearly upright, leaning slightly back towards the palm side (+y). */
const DISTAL_DIRECTION = new THREE.Vector3(0, 0.35, 1).normalize();
/** Middle joints bulge up and outwards. */
const PIP_POLE = new THREE.Vector3(0, 0.45, 1).normalize();

export interface FingerPose {
  /** Knuckle, middle joint, end joint, tip. */
  joints: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
}

export interface HandPose {
  fingers: FingerPose[];
  thumb: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  palmCentre: THREE.Vector3;
  wrist: THREE.Vector3;
  elbowDirection: THREE.Vector3;
}

/**
 * Two-bone IK: joint position for a chain root→joint→end of lengths a and b reaching `target`,
 * bending towards `pole`. If the target is too far, the chain points straight at it.
 */
export function solveTwoBone(root: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): THREE.Vector3 {
  const toTarget = new THREE.Vector3().subVectors(target, root);
  const rawDistance = toTarget.length();
  const u = rawDistance > 1e-9 ? toTarget.clone().divideScalar(rawDistance) : new THREE.Vector3(1, 0, 0);
  const d = Math.min(Math.max(rawDistance, Math.abs(a - b) + 1e-6), a + b - 1e-6);
  const cosAngle = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
  const sinAngle = Math.sqrt(1 - cosAngle * cosAngle);
  const w = pole.clone().addScaledVector(u, -pole.dot(u));
  if (w.lengthSq() < 1e-12) w.set(0, 0, 1).addScaledVector(u, -u.z);
  w.normalize();
  return root.clone().addScaledVector(u, a * cosAngle).addScaledVector(w, a * sinAngle);
}

/** Centre of the hand along the neck for a (possibly in-between) hand position. */
export function handCentreX(handFret: number, dims: GuitarDimensions = DEFAULT_GUITAR): number {
  return (pressXAtFret(handFret, dims) + pressXAtFret(Math.min(handFret + 3, dims.fretCount), dims)) / 2;
}

export function knucklePosition(finger: number, handFret: number, dims: GuitarDimensions = DEFAULT_GUITAR): THREE.Vector3 {
  return new THREE.Vector3(handCentreX(handFret, dims) + (finger - 2.5) * KNUCKLE_SPACING, KNUCKLE_Y, KNUCKLE_Z);
}

/** Where a fingertip's centre goes to press (or hover over) a string at a fret. */
export function fingertipPoint(target: FingerTarget, finger: number, lift: number, dims: GuitarDimensions = DEFAULT_GUITAR): THREE.Vector3 {
  const fret = Math.min(Math.max(target.fret, 1), dims.fretCount);
  const x = pressXAtFret(fret, dims);
  const p = pointOnString(Math.min(Math.max(Math.round(target.string), 1), dims.stringCount), x, dims);
  const radius = FINGER_BONES[finger - 1].radius * 0.85;
  return new THREE.Vector3(p.x, p.y, p.z + radius * 0.75 + lift);
}

/** Joints of a finger reaching `tip` from `knuckle`, landing nearly upright. */
export function solveFinger(knuckle: THREE.Vector3, tip: THREE.Vector3, bones: FingerBones): FingerPose {
  const reach = bones.proximal + bones.middle - 1e-4;
  const towardKnuckle = new THREE.Vector3().subVectors(knuckle, tip).normalize();
  // Keep the last bone upright if possible; tilt it towards the knuckle when the finger can't otherwise reach.
  let dip = tip.clone().addScaledVector(DISTAL_DIRECTION, bones.distal);
  for (let t = 0.1; dip.distanceTo(knuckle) > reach && t <= 1.0001; t += 0.1) {
    const dir = DISTAL_DIRECTION.clone().lerp(towardKnuckle, t).normalize();
    dip = tip.clone().addScaledVector(dir, bones.distal);
  }
  const pip = solveTwoBone(knuckle, dip, bones.proximal, bones.middle, PIP_POLE);
  // If even a straight finger falls short, the tip ends where the chain reaches.
  const actualDip = pip.clone().add(new THREE.Vector3().subVectors(dip, pip).setLength(bones.middle));
  const actualTip = actualDip.clone().add(new THREE.Vector3().subVectors(tip, dip).setLength(bones.distal));
  return { joints: [knuckle.clone(), pip, actualDip, actualTip] };
}

/** The index finger laid flat across the strings for a barre. */
export function solveBarre(knuckle: THREE.Vector3, barre: Barre, lift: number, dims: GuitarDimensions = DEFAULT_GUITAR): FingerPose {
  const bones = FINGER_BONES[0];
  const x = pressXAtFret(barre.fret, dims);
  // The fingertip goes just past the thickest string the barre covers.
  const endY = stringY(barre.toString, x, dims) - 0.008;
  const end = new THREE.Vector3(x, endY, stringHeightAt(x, dims) + bones.radius * 0.7 + lift);
  const pip = solveTwoBone(knuckle, end, bones.proximal, bones.middle + bones.distal, PIP_POLE);
  const flat = new THREE.Vector3().subVectors(end, pip);
  const length = Math.min(flat.length(), bones.middle + bones.distal);
  const dip = pip.clone().addScaledVector(flat.clone().normalize(), length * (bones.middle / (bones.middle + bones.distal)));
  const tip = pip.clone().addScaledVector(flat.normalize(), length);
  return { joints: [knuckle.clone(), pip, dip, tip] };
}

/** The whole hand for a moment of the song. */
export function solveHand(state: HandState, dims: GuitarDimensions = DEFAULT_GUITAR): HandPose {
  const fingers = state.fingers.map((f): FingerPose => {
    const knuckle = knucklePosition(f.finger, state.handFret, dims);
    const lift = (1 - f.pressed) * HOVER_HEIGHT + Math.sin(Math.PI * f.blend) * MOVE_ARC * (f.blend > 0 && f.blend < 1 ? 1 : 0);
    if (f.barre && f.pressed > 0) return solveBarre(knuckle, f.barre, lift, dims);
    const from = fingertipPoint(f.from, f.finger, 0, dims);
    const to = fingertipPoint(f.to, f.finger, 0, dims);
    const tip = from.lerp(to, f.blend);
    tip.z += lift;
    return solveFinger(knuckle, tip, FINGER_BONES[f.finger - 1]);
  });

  const centreX = handCentreX(state.handFret, dims);
  const palmCentre = new THREE.Vector3(centreX, KNUCKLE_Y + 0.034, KNUCKLE_Z - 0.014);
  const wrist = new THREE.Vector3(centreX + 0.012, KNUCKLE_Y + 0.07, KNUCKLE_Z - 0.03);
  // Thumb: from the base of the palm, round behind the neck, resting near the middle of its back.
  const thumbBase = new THREE.Vector3(centreX - 0.028, KNUCKLE_Y + 0.045, KNUCKLE_Z - 0.03);
  const thumbMcp = thumbBase.clone().add(new THREE.Vector3(-0.012, -0.022, -0.033).setLength(THUMB_BONES.metacarpal));
  const thumbTip = new THREE.Vector3(centreX - 0.012, -0.004, -0.043);
  const thumbIp = solveTwoBone(thumbMcp, thumbTip, THUMB_BONES.proximal, THUMB_BONES.distal, new THREE.Vector3(0, 0.2, -1));
  return {
    fingers,
    thumb: [thumbBase, thumbMcp, thumbIp, thumbTip],
    palmCentre,
    wrist,
    elbowDirection: new THREE.Vector3(0.15, 1, -0.55).normalize(),
  };
}
