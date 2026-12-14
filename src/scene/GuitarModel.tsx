/**
 * The 3D acoustic guitar, built from simple shapes (Mark's choice: no downloaded model for now).
 *
 * Everything is placed in the "neck frame" from src/music/fretboard.ts, so frets, strings
 * and note markers line up exactly:
 *   x along the strings (0 at the nut), y across them (high E at negative y), z up.
 *   The top of the fingerboard is at z = 0.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import {
  DEFAULT_GUITAR,
  DOUBLE_INLAY_FRETS,
  fingerboardWidthAt,
  fretSpaceCentreX,
  fretX,
  INLAY_FRETS,
  pointOnString,
} from '../music/fretboard';
import { cylinderBetween, STRING_COLORS, STRING_RADII } from './sceneGeometry';

const dims = DEFAULT_GUITAR;
const FINGERBOARD_THICKNESS = 0.008;
const BODY_TOP_Z = -FINGERBOARD_THICKNESS;
const BODY_DEPTH = 0.1;
const NECK_JOIN_X = 0.36;
const FINGERBOARD_END_X = fretX(dims.fretCount, dims) + 0.012;
const SOUNDHOLE_X = 0.488;
const SOUNDHOLE_RADIUS = 0.043;

const WOOD_TOP = '#e3bd82';
const WOOD_SIDES = '#7a4021';
const FINGERBOARD = '#2e1c14';
const NECK = '#8a4b26';
const BONE = '#f1ead8';
const FRET_WIRE = '#c9ccd1';

/** A shape tapering from one width to another along x, centred on y = 0. */
function taperShape(x0: number, x1: number, w0: number, w1: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(x0, -w0 / 2);
  s.lineTo(x1, -w1 / 2);
  s.lineTo(x1, w1 / 2);
  s.lineTo(x0, w0 / 2);
  s.closePath();
  return s;
}

/** Outline of an acoustic body (upper bout, waist, lower bout), from the neck joint to the tail. */
function bodyShape(): THREE.Shape {
  const top: [number, number][] = [
    [0.36, 0.0],
    [0.365, 0.07],
    [0.405, 0.128],
    [0.465, 0.143],
    [0.53, 0.121],
    [0.575, 0.118],
    [0.65, 0.17],
    [0.73, 0.193],
    [0.805, 0.16],
    [0.85, 0.085],
    [0.862, 0.0],
  ];
  const outline = [...top, ...top.slice(1, -1).reverse().map(([x, y]) => [x, -y] as [number, number])];
  const s = new THREE.Shape();
  s.moveTo(outline[0][0], outline[0][1]);
  s.splineThru([...outline.slice(1), outline[0]].map(([x, y]) => new THREE.Vector2(x, y)));
  return s;
}

function Body() {
  const geometry = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(bodyShape(), {
      depth: BODY_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 3,
      curveSegments: 80,
    });
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={geometry} position={[0, 0, BODY_TOP_Z - BODY_DEPTH - 0.004]} castShadow receiveShadow>
        <meshStandardMaterial attach="material-0" color={WOOD_TOP} roughness={0.55} />
        <meshStandardMaterial attach="material-1" color={WOOD_SIDES} roughness={0.5} />
      </mesh>
      {/* Sound hole and rosette */}
      <mesh position={[SOUNDHOLE_X, 0, BODY_TOP_Z + 0.0002]}>
        <circleGeometry args={[SOUNDHOLE_RADIUS, 64]} />
        <meshStandardMaterial color="#120a06" roughness={1} />
      </mesh>
      <mesh position={[SOUNDHOLE_X, 0, BODY_TOP_Z + 0.0003]}>
        <ringGeometry args={[SOUNDHOLE_RADIUS + 0.004, SOUNDHOLE_RADIUS + 0.011, 64]} />
        <meshStandardMaterial color="#5b3a22" roughness={0.6} />
      </mesh>
      {/* Bridge and saddle */}
      <mesh position={[dims.scaleLength + 0.006, 0, BODY_TOP_Z + 0.0045]} castShadow>
        <boxGeometry args={[0.03, 0.155, 0.009]} />
        <meshStandardMaterial color={FINGERBOARD} roughness={0.5} />
      </mesh>
      <mesh position={[dims.scaleLength, 0, (BODY_TOP_Z + 0.009 + dims.stringHeightAtBridge) / 2]}>
        <boxGeometry args={[0.003, 0.075, dims.stringHeightAtBridge - BODY_TOP_Z - 0.009 + 0.002]} />
        <meshStandardMaterial color={BONE} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Neck() {
  const { fingerboard, neck } = useMemo(() => {
    const fingerboard = new THREE.ExtrudeGeometry(
      taperShape(0, FINGERBOARD_END_X, fingerboardWidthAt(0), fingerboardWidthAt(FINGERBOARD_END_X)),
      { depth: FINGERBOARD_THICKNESS, bevelEnabled: false },
    );
    const neck = new THREE.ExtrudeGeometry(
      taperShape(-0.004, NECK_JOIN_X + 0.02, fingerboardWidthAt(0) - 0.001, fingerboardWidthAt(NECK_JOIN_X) - 0.001),
      { depth: 0.02, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 4 },
    );
    return { fingerboard, neck };
  }, []);

  const frets = Array.from({ length: dims.fretCount }, (_, i) => i + 1);
  const inlays = INLAY_FRETS.filter((f) => f <= dims.fretCount);

  return (
    <group>
      <mesh geometry={fingerboard} position={[0, 0, -FINGERBOARD_THICKNESS]} receiveShadow>
        <meshStandardMaterial color={FINGERBOARD} roughness={0.7} />
      </mesh>
      <mesh geometry={neck} position={[0, 0, -FINGERBOARD_THICKNESS - 0.024]} castShadow>
        <meshStandardMaterial color={NECK} roughness={0.5} />
      </mesh>
      {/* Nut */}
      <mesh position={[-0.0025, 0, 0.0005]}>
        <boxGeometry args={[0.005, fingerboardWidthAt(0), 0.005]} />
        <meshStandardMaterial color={BONE} roughness={0.4} />
      </mesh>
      {/* Fret wires */}
      {frets.map((n) => (
        <mesh key={n} position={[fretX(n), 0, 0]} rotation={[0, 0, 0]}>
          <cylinderGeometry args={[0.0009, 0.0009, fingerboardWidthAt(fretX(n)), 8]} />
          <meshStandardMaterial color={FRET_WIRE} metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      {/* Position dots */}
      {inlays.flatMap((n) => {
        const x = fretSpaceCentreX(n);
        const ys = DOUBLE_INLAY_FRETS.includes(n) ? [-0.011, 0.011] : [0];
        return ys.map((y) => (
          <mesh key={`${n}:${y}`} position={[x, y, 0.0002]}>
            <circleGeometry args={[0.0032, 24]} />
            <meshStandardMaterial color="#efe6d2" roughness={0.3} />
          </mesh>
        ));
      })}
    </group>
  );
}

function Headstock() {
  const pegXs = [-0.05, -0.095, -0.14];
  return (
    // Tilted back away from the player, like a real headstock.
    <group rotation={[0, -0.23, 0]}>
      <mesh position={[-0.1, 0, -0.016]} castShadow>
        <boxGeometry args={[0.19, 0.088, 0.016]} />
        <meshStandardMaterial color={NECK} roughness={0.5} />
      </mesh>
      <mesh position={[-0.1, 0, -0.0078]}>
        <boxGeometry args={[0.19, 0.088, 0.0005]} />
        <meshStandardMaterial color="#1f1410" roughness={0.6} />
      </mesh>
      {pegXs.flatMap((x) =>
        [-1, 1].map((side) => (
          <group key={`${x}:${side}`}>
            {/* String post */}
            <mesh position={[x, side * 0.026, -0.002]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.003, 0.003, 0.012, 12]} />
              <meshStandardMaterial color={FRET_WIRE} metalness={0.9} roughness={0.25} />
            </mesh>
            {/* Tuner button */}
            <mesh position={[x, side * 0.062, -0.016]}>
              <cylinderGeometry args={[0.004, 0.004, 0.03, 12]} />
              <meshStandardMaterial color={FRET_WIRE} metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh position={[x, side * 0.079, -0.016]} rotation={[0, 0, Math.PI / 2]}>
              <boxGeometry args={[0.004, 0.016, 0.011]} />
              <meshStandardMaterial color={FRET_WIRE} metalness={0.9} roughness={0.25} />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}

function Strings() {
  const strings = useMemo(
    () =>
      Array.from({ length: dims.stringCount }, (_, i) => {
        const a = pointOnString(i + 1, 0);
        const b = pointOnString(i + 1, dims.scaleLength);
        return cylinderBetween(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z));
      }),
    [],
  );
  return (
    <group>
      {strings.map((s, i) => (
        <mesh key={i} position={s.position} quaternion={s.quaternion}>
          <cylinderGeometry args={[STRING_RADII[i], STRING_RADII[i], s.length, 8]} />
          <meshStandardMaterial color={STRING_COLORS[i]} metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

export function GuitarModel() {
  return (
    <group>
      <Body />
      <Neck />
      <Headstock />
      <Strings />
    </group>
  );
}
