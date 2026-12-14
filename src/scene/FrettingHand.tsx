/**
 * The 3D fretting hand. Each frame: song time → hand state (src/music/handMotion.ts) →
 * joint positions (handIK.ts) → move the shapes. Fingers are coloured by finger number.
 */
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { handStateAt, type HandMotion } from '../music/handMotion';
import { songTimeAt, type ClockAnchor } from '../music/playbackClock';
import { FINGER_BONES, solveHand, THUMB_BONES } from './handIK';
import { cylinderBetween, FINGER_COLORS, SKIN_COLOR } from './sceneGeometry';

interface Props {
  motion: HandMotion | null;
  clockRef: RefObject<ClockAnchor>;
}

/** Thickness along a finger: knuckle, middle joint, end joint, tip. */
const TAPER = [1, 0.93, 0.86, 0.8];

interface Chain {
  joints: (THREE.Mesh | null)[];
  bones: (THREE.Mesh | null)[];
}

const newChain = (): Chain => ({ joints: [null, null, null, null], bones: [null, null, null] });
const FINGER_INDEXES = [0, 1, 2, 3];
const JOINT_INDEXES = [0, 1, 2, 3];
const BONE_INDEXES = [0, 1, 2];
const xAxis = new THREE.Vector3(1, 0, 0);

function placeChain(chain: Chain, joints: THREE.Vector3[]) {
  chain.joints.forEach((mesh, i) => mesh?.position.copy(joints[i]));
  chain.bones.forEach((mesh, i) => {
    if (!mesh) return;
    const { position, quaternion, length } = cylinderBetween(joints[i], joints[i + 1]);
    mesh.position.copy(position);
    mesh.quaternion.copy(quaternion);
    mesh.scale.set(1, Math.max(length, 1e-4), 1);
  });
}

export function FrettingHand({ motion, clockRef }: Props) {
  const group = useRef<THREE.Group>(null);
  // Holders for the meshes of each finger and the thumb, filled in by ref callbacks.
  const [chains] = useState(() => ({ fingers: FINGER_INDEXES.map(newChain), thumb: newChain() }));
  const palm = useRef<THREE.Mesh>(null);
  const forearm = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const anchor = clockRef.current;
    const state = motion && anchor ? handStateAt(motion, songTimeAt(anchor, performance.now())) : null;
    if (!group.current) return;
    group.current.visible = state !== null;
    if (!state) return;
    const pose = solveHand(state);

    pose.fingers.forEach((f, i) => placeChain(chains.fingers[i], f.joints));
    placeChain(chains.thumb, pose.thumb);

    // Palm: a rounded slab from the knuckle line down to the wrist.
    const knuckleCentre = pose.fingers
      .reduce((sum, f) => sum.add(f.joints[0]), new THREE.Vector3())
      .divideScalar(pose.fingers.length);
    const down = new THREE.Vector3().subVectors(pose.wrist, knuckleCentre);
    const palmLength = down.length() + 0.012;
    down.addScaledVector(xAxis, -down.dot(xAxis)).normalize();
    const normal = new THREE.Vector3().crossVectors(xAxis, down);
    if (palm.current) {
      palm.current.position.copy(knuckleCentre).lerp(pose.wrist, 0.5);
      palm.current.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, down, normal));
      palm.current.scale.set(1, palmLength / 0.08, 1);
    }
    if (forearm.current) {
      const elbow = pose.wrist.clone().addScaledVector(pose.elbowDirection, 0.24);
      const { position, quaternion, length } = cylinderBetween(pose.wrist, elbow);
      forearm.current.position.copy(position);
      forearm.current.quaternion.copy(quaternion);
      forearm.current.scale.set(1, length, 1);
    }
  });

  // Meshes register themselves into the chains through ref callbacks (which run after render).
  const chainMeshes = (chain: Chain, color: string, radius: number) => (
    <>
      {JOINT_INDEXES.map((j) => (
        <mesh key={`j${j}`} ref={(el) => { chain.joints[j] = el; }} castShadow>
          <sphereGeometry args={[radius * TAPER[j], 20, 14]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
      ))}
      {BONE_INDEXES.map((b) => (
        <mesh key={`b${b}`} ref={(el) => { chain.bones[b] = el; }} castShadow>
          <cylinderGeometry args={[radius * TAPER[b + 1], radius * TAPER[b], 1, 16]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
      ))}
    </>
  );

  return (
    <group ref={group} visible={false}>
      {FINGER_INDEXES.map((i) => (
        <group key={i}>{chainMeshes(chains.fingers[i], FINGER_COLORS[i + 1], FINGER_BONES[i].radius)}</group>
      ))}
      <group>{chainMeshes(chains.thumb, SKIN_COLOR, THUMB_BONES.radius)}</group>
      <RoundedBox ref={palm} args={[0.084, 0.08, 0.026]} radius={0.011} smoothness={4} castShadow>
        <meshStandardMaterial color={SKIN_COLOR} roughness={0.6} />
      </RoundedBox>
      <mesh ref={forearm} castShadow>
        <cylinderGeometry args={[0.025, 0.03, 1, 20]} />
        <meshStandardMaterial color={SKIN_COLOR} roughness={0.6} />
      </mesh>
    </group>
  );
}
