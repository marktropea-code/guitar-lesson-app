/**
 * Camera views of the guitar. Both show a right-handed player's guitar.
 *
 * Rather than swinging the camera around, each view turns the guitar and keeps the
 * camera in front of it (at +z, looking back at the guitar, "up" = +y). That keeps the
 * drag-to-turn controls behaving the same way in every view.
 */
import * as THREE from 'three';

export type ViewName = 'pov' | 'audience';

export interface ViewPreset {
  label: string;
  /** How to turn the guitar's neck frame (see src/music/fretboard.ts) for this view. */
  guitarRotation: [number, number, number];
  /** Which way the camera sits from the point it looks at. */
  cameraDirection: THREE.Vector3;
}

export const VIEWS: Record<ViewName, ViewPreset> = {
  // Looking down at your own guitar: headstock on the left, low E nearest you at the bottom,
  // the top of the guitar tilted towards you about 40°.
  pov: {
    label: "Player's eyes (POV)",
    guitarRotation: [-0.87, 0, 0],
    cameraDirection: new THREE.Vector3(0, 0, 1),
  },
  // Facing a right-handed player, like a video lesson: headstock on your right, low E at the top.
  audience: {
    label: 'Facing a player',
    guitarRotation: [0, 0, Math.PI],
    cameraDirection: new THREE.Vector3(0, 0.2, 1).normalize(),
  },
};

/** The part of the neck the camera centres on, in the neck frame: between the nut and the sound hole. */
export const NECK_VIEW_CENTRE = new THREE.Vector3(0.29, 0, 0);

/** Where the neck centre ends up after the guitar is turned for a view. */
export function viewCentre(view: ViewName): THREE.Vector3 {
  return NECK_VIEW_CENTRE.clone().applyEuler(new THREE.Euler(...VIEWS[view].guitarRotation));
}
