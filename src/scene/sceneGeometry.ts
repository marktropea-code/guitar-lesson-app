/** Shared sizes and helpers for the 3D scene. */
import * as THREE from 'three';

/** String thickness (radius, metres): real gauges .012–.053", drawn 1.6× thicker so they read on screen. */
export const STRING_RADII = [0.012, 0.016, 0.024, 0.032, 0.042, 0.053].map((inches) => (inches * 0.0254 * 1.6) / 2);
/** Plain steel for the top two strings, bronze-wound for the rest (like an acoustic set). */
export const STRING_COLORS = ['#d9dde3', '#d9dde3', '#c8a36a', '#c8a36a', '#c8a36a', '#c8a36a'];

/** A cylinder stretched between two points (used for strings). */
export function cylinderBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
): { position: THREE.Vector3; quaternion: THREE.Quaternion; length: number } {
  const direction = new THREE.Vector3().subVectors(b, a);
  const length = direction.length();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return { position: new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), quaternion, length };
}


/** Finger colours, by finger number: 1 index blue, 2 middle green, 3 ring orange, 4 pinky purple. */
export const FINGER_COLORS: Record<number, string> = {
  1: '#3b82f6',
  2: '#22c55e',
  3: '#f97316',
  4: '#a855f7',
};
export const SKIN_COLOR = '#e3b08a';
/** Open strings glow white so they don't look like a finger colour. */
export const OPEN_STRING_COLOR = '#e8f4ff';

/**
 * Right-hand fingerstyle colours: thumb (p) red, then index (i), middle (m) and ring (a) in the
 * same colours as the left hand's index, middle and ring.
 */
export const RIGHT_FINGER_COLORS = ['#ef4444', FINGER_COLORS[1], FINGER_COLORS[2], FINGER_COLORS[3]];
/** A bright pick, easy to follow. */
export const PICK_COLOR = '#facc15';
