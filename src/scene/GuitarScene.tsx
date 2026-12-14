/**
 * The 3D view: lights, camera and the guitar with its glowing notes.
 * Drag to turn the guitar, scroll (or pinch) to zoom, right-drag to move it.
 * "Reset view" puts the camera back to the player's-eye view.
 */
import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { ClockAnchor } from '../music/playbackClock';
import type { Timeline } from '../music/timeline';

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;
import { FretboardNotes } from './FretboardNotes';
import { GuitarModel } from './GuitarModel';

/** The part of the guitar the starting view should frame: headstock to sound hole, in metres. */
const VIEW_CENTRE = new THREE.Vector3(0.29, 0.0, 0);
const VIEW_WIDTH = 0.98;
const VIEW_HEIGHT = 0.2;
/** Looking down at the neck from slightly in front, like glancing at your own fretboard. */
const VIEW_DIRECTION = new THREE.Vector3(0, -0.5, 1).normalize();

/** Places the camera so the whole neck fits the window, whatever its shape. */
function CameraRig({ controlsRef, resetCount }: { controlsRef: RefObject<OrbitControlsImpl | null>; resetCount: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const aspect = width / Math.max(1, height);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const distance = Math.max(VIEW_WIDTH / 2 / Math.tan(hHalf), VIEW_HEIGHT / 2 / Math.tan(vHalf));
    camera.position.copy(VIEW_CENTRE).addScaledVector(VIEW_DIRECTION, distance);
    camera.up.set(0, 1, 0);
    camera.lookAt(VIEW_CENTRE);
    camera.updateProjectionMatrix();
    const controls = controlsRef.current;
    if (controls) {
      controls.target.copy(VIEW_CENTRE);
      controls.update();
    }
  }, [camera, width, height, controlsRef, resetCount]);

  return null;
}

interface Props {
  timeline: Timeline | null;
  clockRef: RefObject<ClockAnchor>;
  resetCount: number;
}

export function GuitarScene({ timeline, clockRef, resetCount }: Props) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const notGuitar = timeline !== null && timeline.stringCount !== 6;
  return (
    <div className="guitar-scene">
      <Canvas camera={{ fov: 30, near: 0.01, far: 20 }} dpr={[1, 2]} shadows={{ type: THREE.PCFShadowMap }}>
        <color attach="background" args={['#1b1d22']} />
        <hemisphereLight args={['#ffffff', '#3a3330', 0.9]} />
        <directionalLight position={[0.3, -0.6, 1.2]} intensity={1.6} castShadow />
        <directionalLight position={[-0.6, 0.8, 0.6]} intensity={0.5} />
        <GuitarModel />
        <FretboardNotes timeline={timeline} clockRef={clockRef} />
        <OrbitControls ref={controlsRef} makeDefault enableDamping minDistance={0.15} maxDistance={3} />
        <CameraRig controlsRef={controlsRef} resetCount={resetCount} />
      </Canvas>
      {notGuitar && <p className="scene-note">The 3D guitar shows 6-string guitar tracks. Pick a guitar track to see the notes.</p>}
    </div>
  );
}
