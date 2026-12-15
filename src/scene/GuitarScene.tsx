/**
 * The 3D view: lights, camera and the guitar with its glowing notes.
 * Drag to turn the guitar, scroll (or pinch) to zoom, right-drag to move it.
 * "Reset view" puts the camera back to the player's-eye view.
 */
import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ComponentRef, type RefObject } from 'react';
import * as THREE from 'three';
import { assignFingering } from '../music/fingering';
import { prepareHandMotion } from '../music/handMotion';
import type { RightHandStyle } from '../music/rightHandStyle';
import { prepareRightHand } from '../music/strumMotion';
import type { ClockAnchor } from '../music/playbackClock';
import type { Timeline } from '../music/timeline';

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;
import { FrettingHand } from './FrettingHand';
import { FretboardNotes } from './FretboardNotes';
import { GuitarModel } from './GuitarModel';
import { RightHand } from './RightHand';
import { viewCentre, VIEWS, type ViewName } from './views';

/** How much of the guitar the starting view should fit, in metres: headstock to sound hole. */
const VIEW_WIDTH = 0.98;
const VIEW_HEIGHT = 0.2;

/** Places the camera so the whole neck fits the window, whatever its shape. */
function CameraRig({
  controlsRef,
  resetCount,
  view,
}: {
  controlsRef: RefObject<OrbitControlsImpl | null>;
  resetCount: number;
  view: ViewName;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const aspect = width / Math.max(1, height);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const distance = Math.max(VIEW_WIDTH / 2 / Math.tan(hHalf), VIEW_HEIGHT / 2 / Math.tan(vHalf));
    const centre = viewCentre(view);
    camera.position.copy(centre).addScaledVector(VIEWS[view].cameraDirection, distance);
    camera.up.set(0, 1, 0);
    camera.lookAt(centre);
    camera.updateProjectionMatrix();
    const controls = controlsRef.current;
    if (controls) {
      controls.target.copy(centre);
      controls.update();
    }
  }, [camera, width, height, controlsRef, resetCount, view]);

  return null;
}

interface Props {
  timeline: Timeline | null;
  clockRef: RefObject<ClockAnchor>;
  resetCount: number;
  view: ViewName;
  showHand: boolean;
  /** Pick or fingerstyle for the strumming hand, or null to hide it. */
  rightHandStyle: RightHandStyle | null;
}

export function GuitarScene({ timeline, clockRef, resetCount, view, showHand, rightHandStyle }: Props) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const notGuitar = timeline !== null && timeline.stringCount !== 6;
  // Choose fingers once per song (or track), then the hand and the dots both use it.
  const fingering = useMemo(() => (timeline && !notGuitar ? assignFingering(timeline) : null), [timeline, notGuitar]);
  const motion = useMemo(() => (fingering ? prepareHandMotion(fingering.events) : null), [fingering]);
  const rightMotion = useMemo(
    () => (timeline && !notGuitar && rightHandStyle ? prepareRightHand(timeline, rightHandStyle) : null),
    [timeline, notGuitar, rightHandStyle],
  );
  useEffect(() => {
    if (import.meta.env.DEV) {
      const w = window as unknown as { __fingering?: unknown; __strokes?: unknown };
      w.__fingering = fingering;
      w.__strokes = rightMotion?.strokes;
    }
  }, [fingering, rightMotion]);
  return (
    <div className="guitar-scene">
      <Canvas camera={{ fov: 30, near: 0.01, far: 20 }} dpr={[1, 2]} shadows={{ type: THREE.PCFShadowMap }}>
        <color attach="background" args={['#1b1d22']} />
        <hemisphereLight args={['#ffffff', '#3a3330', 0.9]} />
        <directionalLight position={[0.3, -0.6, 1.2]} intensity={1.6} castShadow />
        <directionalLight position={[-0.6, 0.8, 0.6]} intensity={0.5} />
        <group rotation={VIEWS[view].guitarRotation}>
          <GuitarModel />
          <FretboardNotes timeline={timeline} clockRef={clockRef} fingerOf={fingering?.fingerOf ?? null} />
          {showHand && <FrettingHand motion={motion} clockRef={clockRef} />}
          {rightMotion && <RightHand motion={rightMotion} clockRef={clockRef} />}
        </group>
        <OrbitControls ref={controlsRef} makeDefault enableDamping minDistance={0.15} maxDistance={3} />
        <CameraRig controlsRef={controlsRef} resetCount={resetCount} view={view} />
      </Canvas>
      {notGuitar && <p className="scene-note">The 3D guitar shows 6-string guitar tracks. Pick a guitar track to see the notes.</p>}
    </div>
  );
}
