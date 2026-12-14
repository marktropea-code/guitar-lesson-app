/**
 * Lights up the notes being played. Each frame it asks src/music/stringActivity which
 * note every string is sounding and moves that string's marker there:
 *   - a fretted note: a glowing dot where the fingertip presses, and the vibrating part
 *     of the string (from that fret to the bridge) glows and shimmers;
 *   - an open string: the whole string glows white, with a dot on the headstock side of the nut;
 *   - fretted dots and strings take the colour of the finger playing them (sceneGeometry.ts);
 *   - a muted note: a grey X.
 * Nothing re-renders in React while playing; meshes are updated directly for smoothness.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { DEFAULT_GUITAR, fretPressPoint, fretX, pointOnString } from '../music/fretboard';
import { songTimeAt, type ClockAnchor } from '../music/playbackClock';
import { notesByString, stringStatesAt } from '../music/stringActivity';
import type { Timeline } from '../music/timeline';
import { cylinderBetween, FINGER_COLORS, OPEN_STRING_COLOR, STRING_RADII } from './sceneGeometry';

const FRETTED_COLOR = new THREE.Color('#ffb020');
const OPEN_COLOR = new THREE.Color(OPEN_STRING_COLOR);
const FINGER_THREE_COLORS: Record<number, THREE.Color> = Object.fromEntries(
  Object.entries(FINGER_COLORS).map(([finger, hex]) => [finger, new THREE.Color(hex)]),
);
const MUTED_COLOR = new THREE.Color('#9ca3af');
const dims = DEFAULT_GUITAR;
const MARKER_RADIUS = 0.0048;
/** Where open-string dots sit: past the nut, towards the tuning pegs (Mark's request, 2026-12-14). */
const OPEN_MARKER_X = -0.011;
/** How far the glowing string shimmers, in metres. Small, just enough to see. */
const SHIMMER_AMPLITUDE = 0.0005;

interface Props {
  timeline: Timeline | null;
  clockRef: RefObject<ClockAnchor>;
  /** Finger for each timeline note (from fingering.ts), to colour dots by finger. */
  fingerOf: number[] | null;
}

interface StringMeshes {
  marker: THREE.Mesh | null;
  halo: THREE.Mesh | null;
  muted: THREE.Group | null;
  glowString: THREE.Mesh | null;
}

const STRING_INDEXES = Array.from({ length: dims.stringCount }, (_, i) => i);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

export function FretboardNotes({ timeline, clockRef, fingerOf }: Props) {
  const byString = useMemo(() => (timeline && timeline.stringCount === dims.stringCount ? notesByString(timeline) : null), [timeline]);
  const noteIndex = useMemo(() => new Map(timeline?.notes.map((n, i) => [n, i]) ?? []), [timeline]);
  const meshes = useRef<StringMeshes[]>(Array.from({ length: dims.stringCount }, () => ({ marker: null, halo: null, muted: null, glowString: null })));

  useFrame(({ clock }) => {
    const anchor = clockRef.current;
    const states = byString && anchor ? stringStatesAt(byString, songTimeAt(anchor, performance.now())) : null;
    const t = clock.elapsedTime;

    meshes.current.forEach((m, i) => {
      const stringNumber = i + 1;
      const state = states?.[i];
      const note = state?.note ?? null;
      const glow = state?.glow ?? 0;
      const visible = !!note && glow > 0;
      const isMuted = visible && !!note?.dead;
      const isOpen = visible && !isMuted && note?.fret === 0;
      const fretted = visible && !isMuted && !isOpen;
      const onNeck = note ? note.fret <= dims.fretCount : false;

      // Marker dot and soft halo around it
      if (m.marker && m.halo) {
        const showDot = (fretted || isOpen) && onNeck;
        m.marker.visible = showDot;
        m.halo.visible = showDot;
        if (showDot && note) {
          // Open strings are marked just past the nut, on the headstock side, so they never look like a 1st-fret note.
          const p = isOpen ? pointOnString(stringNumber, OPEN_MARKER_X) : fretPressPoint(stringNumber, note.fret);
          m.marker.position.set(p.x, p.y, p.z + MARKER_RADIUS * 0.6);
          m.halo.position.copy(m.marker.position);
          const finger = fingerOf?.[noteIndex.get(note) ?? -1] ?? 0;
          const color = isOpen ? OPEN_COLOR : (FINGER_THREE_COLORS[finger] ?? FRETTED_COLOR);
          const markerMat = m.marker.material as THREE.MeshStandardMaterial;
          markerMat.color.copy(color);
          markerMat.emissive.copy(color);
          markerMat.emissiveIntensity = 0.6 + glow * 1.4;
          m.marker.scale.setScalar(0.75 + 0.35 * glow);
          const haloMat = m.halo.material as THREE.MeshBasicMaterial;
          haloMat.color.copy(color);
          haloMat.opacity = 0.35 * glow;
          m.halo.scale.setScalar(1.4 + glow);
        }
      }

      // Muted X
      if (m.muted) {
        m.muted.visible = isMuted;
        if (isMuted && note) {
          const p = note.fret > 0 && onNeck ? fretPressPoint(stringNumber, note.fret) : pointOnString(stringNumber, fretX(2) - 0.01);
          m.muted.position.set(p.x, p.y, p.z + 0.003);
          m.muted.scale.setScalar(0.7 + 0.3 * glow);
        }
      }

      // The vibrating part of the string glows and shimmers
      if (m.glowString) {
        const showString = (fretted && onNeck) || isOpen;
        m.glowString.visible = showString;
        if (showString && note) {
          const startX = isOpen ? 0 : fretPressPoint(stringNumber, note.fret).x;
          const a = pointOnString(stringNumber, startX);
          const b = pointOnString(stringNumber, dims.scaleLength);
          const shimmer = Math.sin(t * 2 * Math.PI * 24 + i) * SHIMMER_AMPLITUDE * glow;
          tmpA.set(a.x, a.y, a.z + shimmer);
          tmpB.set(b.x, b.y, b.z + shimmer);
          const { position, quaternion, length } = cylinderBetween(tmpA, tmpB);
          m.glowString.position.copy(position);
          m.glowString.quaternion.copy(quaternion);
          m.glowString.scale.set(1, length, 1);
          const mat = m.glowString.material as THREE.MeshBasicMaterial;
          const finger = fingerOf?.[noteIndex.get(note) ?? -1] ?? 0;
          mat.color.copy(isOpen ? OPEN_COLOR : (FINGER_THREE_COLORS[finger] ?? FRETTED_COLOR));
          mat.opacity = 0.25 + 0.6 * glow;
        }
      }
    });
  });

  return (
    <group>
      {STRING_INDEXES.map((i) => (
        <group key={i}>
          <mesh ref={(el) => { meshes.current[i].marker = el; }} visible={false}>
            <sphereGeometry args={[MARKER_RADIUS, 24, 16]} />
            <meshStandardMaterial roughness={0.3} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => { meshes.current[i].halo = el; }} visible={false}>
            <sphereGeometry args={[MARKER_RADIUS, 24, 16]} />
            <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
          </mesh>
          <group ref={(el) => { meshes.current[i].muted = el; }} visible={false}>
            {[Math.PI / 4, -Math.PI / 4].map((angle) => (
              <mesh key={angle} rotation={[0, 0, angle]}>
                <boxGeometry args={[0.011, 0.0018, 0.0012]} />
                <meshBasicMaterial color={MUTED_COLOR} />
              </mesh>
            ))}
          </group>
          {/* A unit-length cylinder, stretched to the vibrating length each frame */}
          <mesh ref={(el) => { meshes.current[i].glowString = el; }} visible={false}>
            <cylinderGeometry args={[STRING_RADII[i] * 1.8, STRING_RADII[i] * 1.8, 1, 8]} />
            <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
