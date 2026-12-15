/**
 * The 3D strumming hand. Each frame: song time → right-hand state (src/music/strumMotion.ts)
 * → joint positions (rightHandIK.ts) → move the shapes.
 * Pick style: skin-coloured hand holding a yellow pick. Fingerstyle: the thumb and the
 * playing fingers are coloured (p red, i blue, m green, a orange).
 */
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { songTimeAt, type ClockAnchor } from '../music/playbackClock';
import { rightHandAt, type RightHandMotion } from '../music/strumMotion';
import { leanFor, PICK_SIZE, solveRightHand } from './rightHandIK';
import { cylinderBetween, PICK_COLOR, RIGHT_FINGER_COLORS, SKIN_COLOR } from './sceneGeometry';

interface Props {
  motion: RightHandMotion | null;
  clockRef: RefObject<ClockAnchor>;
}

const TAPER = [1, 0.93, 0.86, 0.8];
/** Finger thickness: index, middle, ring, pinky; and the thumb. */
const FINGER_RADII = [0.0082, 0.0086, 0.0082, 0.0072];
const THUMB_RADIUS = 0.0095;

interface ChainMeshes {
  joints: (THREE.Mesh | null)[];
  bones: (THREE.Mesh | null)[];
}
const newChain = (): ChainMeshes => ({ joints: [null, null, null, null], bones: [null, null, null] });

function placeChain(chain: ChainMeshes, joints: THREE.Vector3[]) {
  chain.joints.forEach((mesh, i) => mesh?.position.copy(joints[i]));
  chain.bones.forEach((mesh, i) => {
    if (!mesh) return;
    const { position, quaternion, length } = cylinderBetween(joints[i], joints[i + 1]);
    mesh.position.copy(position);
    mesh.quaternion.copy(quaternion);
    mesh.scale.set(1, Math.max(length, 1e-4), 1);
  });
}

/** A pick: rounded triangle, tip at the origin pointing down (-z), flat face across x. */
function pickGeometry(): THREE.BufferGeometry {
  const { length: L, width: W } = PICK_SIZE;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(-W * 0.32, L * 0.35, -W / 2, L * 0.82);
  shape.quadraticCurveTo(0, L * 1.12, W / 2, L * 0.82);
  shape.quadraticCurveTo(W * 0.32, L * 0.35, 0, 0);
  const depth = 0.0016;
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  g.translate(-depth / 2, 0, 0);
  return g;
}

export function RightHand({ motion, clockRef }: Props) {
  const group = useRef<THREE.Group>(null);
  const [chains] = useState(() => ({ fingers: [0, 1, 2, 3].map(newChain), thumb: newChain() }));
  const palm = useRef<THREE.Mesh>(null);
  const forearm = useRef<THREE.Mesh>(null);
  const pick = useRef<THREE.Mesh>(null);
  const lean = useRef(0);
  const pickGeo = useMemo(() => pickGeometry(), []);
  const style = motion?.style ?? 'pick';

  useFrame(() => {
    const anchor = clockRef.current;
    const state = motion && anchor ? rightHandAt(motion, songTimeAt(anchor, performance.now())) : null;
    if (!group.current) return;
    group.current.visible = state !== null;
    if (!state) return;
    // Smooth the lean so the hand rocks rather than snaps.
    lean.current += (leanFor(state.speed) - lean.current) * 0.35;
    const pose = solveRightHand(state, lean.current);

    pose.fingers.forEach((f, i) => placeChain(chains.fingers[i], f));
    placeChain(chains.thumb, pose.thumb);

    if (palm.current) {
      const along = new THREE.Vector3().subVectors(pose.knuckleCentre, pose.wrist);
      const length = along.length() + 0.014;
      along.normalize();
      const across = pose.knuckleAxis.clone().addScaledVector(along, -pose.knuckleAxis.dot(along)).normalize();
      const normal = new THREE.Vector3().crossVectors(across, along);
      palm.current.position.copy(pose.knuckleCentre).lerp(pose.wrist, 0.5);
      palm.current.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, along, normal));
      palm.current.scale.set(1, length / 0.08, 1);
    }
    if (forearm.current) {
      const { position, quaternion, length } = cylinderBetween(pose.wrist, pose.elbow);
      forearm.current.position.copy(position);
      forearm.current.quaternion.copy(quaternion);
      forearm.current.scale.set(1, length, 1);
    }
    if (pick.current) {
      pick.current.visible = !!pose.pick;
      if (pose.pick) {
        pick.current.position.copy(pose.pick.tip);
        pick.current.quaternion.copy(pose.pick.quaternion);
      }
    }
  });

  const chainMeshes = (chain: ChainMeshes, color: string, radius: number) => (
    <>
      {[0, 1, 2, 3].map((j) => (
        <mesh key={`j${j}`} ref={(el) => { chain.joints[j] = el; }} castShadow>
          <sphereGeometry args={[radius * TAPER[j], 20, 14]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
      ))}
      {[0, 1, 2].map((b) => (
        <mesh key={`b${b}`} ref={(el) => { chain.bones[b] = el; }} castShadow>
          <cylinderGeometry args={[radius * TAPER[b + 1], radius * TAPER[b], 1, 16]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
      ))}
    </>
  );

  // Fingerstyle colours the thumb and the three playing fingers; with a pick the hand is plain skin.
  const fingerColor = (i: number) => (style === 'fingers' && i < 3 ? RIGHT_FINGER_COLORS[i + 1] : SKIN_COLOR);
  const thumbColor = style === 'fingers' ? RIGHT_FINGER_COLORS[0] : SKIN_COLOR;

  return (
    <group ref={group} visible={false}>
      {[0, 1, 2, 3].map((i) => (
        <group key={`${style}${i}`}>{chainMeshes(chains.fingers[i], fingerColor(i), FINGER_RADII[i])}</group>
      ))}
      <group key={`${style}t`}>{chainMeshes(chains.thumb, thumbColor, THUMB_RADIUS)}</group>
      <RoundedBox ref={palm} args={[0.08, 0.08, 0.028]} radius={0.012} smoothness={4} castShadow>
        <meshStandardMaterial color={SKIN_COLOR} roughness={0.6} />
      </RoundedBox>
      <mesh ref={forearm} castShadow>
        <cylinderGeometry args={[0.024, 0.03, 1, 20]} />
        <meshStandardMaterial color={SKIN_COLOR} roughness={0.6} />
      </mesh>
      <mesh ref={pick} geometry={pickGeo} castShadow>
        <meshStandardMaterial color={PICK_COLOR} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
