import * as THREE from 'three';
import type { SoldierRifle } from './soldierAnims';

/**
 * Two-hand weapon rig: aim constraint + two-bone IK + recoil + reload path.
 *
 * The rifle stays parented to the Bip01 right-hand bone (primary anchor —
 * the weapon follows the hand). On top of the animation clips:
 *
 *  - aimPivot (inside the hand-space anchor) is rotated each frame so the
 *    rifle's world orientation matches the desired aim/ready direction.
 *    The grip contact point stays planted in the palm.
 *  - The LEFT arm is solved with analytic two-bone IK (upper arm -> forearm,
 *    pole-directed elbow) so the wrist lands on the foregrip. During reload
 *    the IK target follows a scripted mag-well path instead.
 *  - Both hands get a corrective twist so fingers wrap the weapon
 *    (finger-direction alignment, rotation-only, angle-limited).
 *  - Recoil is a decaying procedural kick on the rifle body group.
 *
 * Runs AFTER mixer.update(); callers distance-gate so distant enemies skip it.
 */

export interface WeaponRigBones {
  upperArmR: THREE.Object3D;
  forearmR: THREE.Object3D;
  handR: THREE.Object3D;
  fingerR: THREE.Object3D | null;
  upperArmL: THREE.Object3D;
  forearmL: THREE.Object3D;
  handL: THREE.Object3D;
  fingerL: THREE.Object3D | null;
  spine: THREE.Object3D | null;
}

export interface WeaponRigState {
  rifle: SoldierRifle;
  root: THREE.Object3D;
  bones: WeaponRigBones;
  /** Current smoothed aim-pivot local quaternion. */
  aimQuat: THREE.Quaternion;
  recoil: number;
  ikWeight: number;
  // Scratch (reused — no per-frame allocation).
  s1: THREE.Vector3;
  s2: THREE.Vector3;
  s3: THREE.Vector3;
  s4: THREE.Vector3;
  q1: THREE.Quaternion;
  q2: THREE.Quaternion;
  m1: THREE.Matrix4;
}

/** Per-model grip/aim tuning. All supplied rigs share one skeleton; the
 *  defaults fit every GLB — overrides exist for proportion outliers. */
/** Left-arm IK blend per action/overlay — shared by enemies, MP, inspect. */
export const SOLDIER_IK_WEIGHTS: Record<string, number> = {
  idle: 1,
  walk: 1,
  run: 1,
  sprint: 0.45,
  crouchIdle: 1,
  crouchMove: 1,
  aim: 1,
  shoot: 1,
  reload: 1,
  hit: 0.35,
  jump: 0.4,
  death: 0,
};

export interface GripTuning {
  /** Anchor position in right-hand bone space (grip contact offset). */
  anchorPos: [number, number, number];
  /** Extra world-space pitch on the ready pose (radians). */
  readyPitch: number;
  /** Elbow flare multiplier for the IK pole. */
  poleBias: number;
}

export const DEFAULT_GRIP_TUNING: GripTuning = {
  anchorPos: [0.0, 0.05, 0.02],
  readyPitch: -0.04,
  poleBias: 1.0,
};

const GRIP_TUNING: Record<string, Partial<GripTuning>> = {};

export function getGripTuning(modelId?: string | null): GripTuning {
  const over = modelId ? GRIP_TUNING[modelId] : undefined;
  return over ? { ...DEFAULT_GRIP_TUNING, ...over } : DEFAULT_GRIP_TUNING;
}

function findBone(root: THREE.Object3D, name: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!found && o.name === name) found = o;
  });
  return found;
}

/**
 * Attaches the weapon anchor hierarchy for an already-built rifle and returns
 * the rig state, or null when the skeleton lacks the IK bones.
 * Call once per soldier instance, after attachRifleToSkeleton().
 */
export function createWeaponRig(
  root: THREE.Object3D,
  rifle: SoldierRifle,
  tuning: GripTuning = DEFAULT_GRIP_TUNING,
): WeaponRigState | null {
  const handR = findBone(root, 'Bip01_R_Hand');
  const handL = findBone(root, 'Bip01_L_Hand');
  const upperArmL = findBone(root, 'Bip01_L_UpperArm');
  const forearmL = findBone(root, 'Bip01_L_Forearm');
  if (!handR || !handL || !upperArmL || !forearmL) return null;
  if (!rifle.aimPivot || !rifle.body) return null;

  const bones: WeaponRigBones = {
    upperArmR: findBone(root, 'Bip01_R_UpperArm') ?? handR,
    forearmR: findBone(root, 'Bip01_R_Forearm') ?? handR,
    handR,
    fingerR: findBone(root, 'Bip01_R_Finger2'),
    upperArmL,
    forearmL,
    handL,
    fingerL: findBone(root, 'Bip01_L_Finger2'),
    spine: findBone(root, 'Bip01_Spine2'),
  };

  // Apply per-model grip offset on the anchor (already parented to handR).
  rifle.group.position.fromArray(tuning.anchorPos);

  return {
    rifle,
    root,
    bones,
    aimQuat: new THREE.Quaternion(),
    recoil: 0,
    ikWeight: 0,
    s1: new THREE.Vector3(),
    s2: new THREE.Vector3(),
    s3: new THREE.Vector3(),
    s4: new THREE.Vector3(),
    q1: new THREE.Quaternion(),
    q2: new THREE.Quaternion(),
    m1: new THREE.Matrix4(),
  };
}

export interface WeaponRigUpdateOpts {
  aim: boolean;
  /** World-space aim point (e.g. player chest). Null = level forward. */
  aimTarget?: THREE.Vector3 | null;
  /** IK blend 0..1. */
  ik: number;
  /** Reload path progress 0..1, or <0 when not reloading. */
  reloadT: number;
  dt: number;
}

/** Rifle-space (aimPivot) contact points — must match attachRifleToSkeleton. */
const FOREGRIP_LOCAL = new THREE.Vector3(0, 0.05, 0.39);

/**
 * Reload IK path in rifle space: foregrip -> mag well -> tilt-out -> mag well
 * -> foregrip. Smoothstep-interpolated keys.
 */
const RELOAD_KEYS: Array<[number, THREE.Vector3]> = [
  [0.0, new THREE.Vector3(0.0, 0.05, 0.39)],
  [0.22, new THREE.Vector3(0.0, -0.02, 0.13)],
  [0.4, new THREE.Vector3(0.06, -0.06, 0.16)],
  [0.58, new THREE.Vector3(0.0, -0.02, 0.13)],
  [0.78, new THREE.Vector3(0.0, 0.03, 0.3)],
  [1.0, new THREE.Vector3(0.0, 0.05, 0.39)],
];

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vF = new THREE.Vector3();
const _vG = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qC = new THREE.Quaternion();
const _qD = new THREE.Quaternion(); // scaled delta — must not alias worldDelta
const _mA = new THREE.Matrix4();
const _UP = new THREE.Vector3(0, 1, 0);

function reloadPathPoint(t: number, out: THREE.Vector3): THREE.Vector3 {
  const tt = THREE.MathUtils.clamp(t, 0, 1);
  for (let i = 0; i < RELOAD_KEYS.length - 1; i++) {
    const [t0, p0] = RELOAD_KEYS[i];
    const [t1, p1] = RELOAD_KEYS[i + 1];
    if (tt <= t1 || i === RELOAD_KEYS.length - 2) {
      const f = t1 > t0 ? (tt - t0) / (t1 - t0) : 0;
      const s = f * f * (3 - 2 * f);
      return out.copy(p0).lerp(p1, s);
    }
  }
  return out.copy(RELOAD_KEYS[RELOAD_KEYS.length - 1][1]);
}

/** World-space minimal-arc delta quaternion from dirA to dirB. */
function deltaQuat(dirA: THREE.Vector3, dirB: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const a = _vG.copy(dirA).normalize();
  const b = _vF.copy(dirB).normalize();
  return out.setFromUnitVectors(a, b);
}

/**
 * Applies `weight` fraction of a world-space rotation delta to a bone's local
 * quaternion. World delta Q means: newWorldQuat = Q * oldWorldQuat.
 */
function applyWorldRotation(
  joint: THREE.Object3D,
  worldDelta: THREE.Quaternion,
  weight: number,
): void {
  if (weight <= 0.001) return;
  _qD.identity().slerp(worldDelta, THREE.MathUtils.clamp(weight, 0, 1));
  joint.parent!.getWorldQuaternion(_qA).invert();
  _qB.copy(_qA).multiply(_qD).multiply(_qA.clone().invert());
  joint.quaternion.premultiply(_qB);
}

/** Rotate `joint` so world direction dirFrom aligns toward dirTo (partial). */
function rotateToward(
  joint: THREE.Object3D,
  dirFrom: THREE.Vector3,
  dirTo: THREE.Vector3,
  weight: number,
): void {
  if (dirFrom.lengthSq() < 1e-10 || dirTo.lengthSq() < 1e-10) return;
  deltaQuat(dirFrom, dirTo, _qC);
  applyWorldRotation(joint, _qC, weight);
}

/**
 * Corrective finger wrap: rotates the hand bone so the finger direction
 * points at `targetPoint` (a point on the weapon). Rotation-only,
 * angle-limited so the wrist never flips.
 */
function alignFingers(
  hand: THREE.Object3D,
  finger: THREE.Object3D | null,
  targetPoint: THREE.Vector3,
  weight: number,
): void {
  if (!finger || weight <= 0.01) return;
  hand.getWorldPosition(_vA);
  finger.getWorldPosition(_vB);
  _vC.copy(_vB).sub(_vA);
  if (_vC.lengthSq() < 1e-8) return;
  _vC.normalize();
  _vD.copy(targetPoint).sub(_vA);
  if (_vD.lengthSq() < 1e-8) return;
  _vD.normalize();
  const ang = _vC.angleTo(_vD);
  if (ang < 0.02 || ang > 1.2) return;
  deltaQuat(_vC, _vD, _qC);
  applyWorldRotation(hand, _qC, weight);
}

/**
 * Analytic two-bone IK for the left arm. Solves upperArm->forearm so the
 * wrist reaches `target`; elbow placed along `poleDir` (outward+down).
 */
function solveArmIK(
  state: WeaponRigState,
  target: THREE.Vector3,
  weight: number,
): void {
  const { bones } = state;
  const shoulder = bones.upperArmL.getWorldPosition(new THREE.Vector3());
  const elbowRest = bones.forearmL.getWorldPosition(new THREE.Vector3());
  const wrist = bones.handL.getWorldPosition(new THREE.Vector3());

  const l1 = shoulder.distanceTo(elbowRest);
  const l2 = elbowRest.distanceTo(wrist);
  if (l1 < 1e-4 || l2 < 1e-4) return;

  // Clamp target inside reach.
  const toT = _vE.copy(target).sub(shoulder);
  const dist = Math.min(toT.length(), (l1 + l2) * 0.995);
  if (dist < 1e-4) return;
  const dir = toT.normalize();
  const T = _vA.copy(shoulder).addScaledVector(dir, dist);

  // Pole: sideways away from spine + downward.
  const chest = bones.spine
    ? bones.spine.getWorldPosition(new THREE.Vector3())
    : shoulder.clone().add(_UP.clone().multiplyScalar(0.15));
  const side = _vB.copy(shoulder).sub(chest);
  side.y = 0;
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
  side.normalize();
  const pole = _vC.copy(side).multiplyScalar(0.6).add(_UP.clone().multiplyScalar(-0.45)).normalize();

  // Elbow solution: proj along dir, h perpendicular along pole.
  const proj = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(l1 * l1 - proj * proj, 0));
  const polePerp = _vD.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (polePerp.lengthSq() < 1e-6) polePerp.set(0, -1, 0);
  polePerp.normalize();
  const elbowGoal = _vF.copy(shoulder).addScaledVector(dir, proj).addScaledVector(polePerp, h);

  // Upper arm: shoulder->elbowRest should become shoulder->elbowGoal.
  rotateToward(
    bones.upperArmL,
    elbowRest.clone().sub(shoulder),
    elbowGoal.clone().sub(shoulder),
    weight,
  );
  bones.upperArmL.updateMatrixWorld(true);

  // Forearm: elbow->wrist should become elbow->target.
  const elbowNow = bones.forearmL.getWorldPosition(new THREE.Vector3());
  const wristNow = bones.handL.getWorldPosition(new THREE.Vector3());
  rotateToward(
    bones.forearmL,
    wristNow.clone().sub(elbowNow),
    T.clone().sub(elbowNow),
    weight,
  );
  bones.forearmL.updateMatrixWorld(true);
}

/**
 * Per-frame weapon update. Call AFTER mixer.update(). We refresh the model's
 * world matrices ourselves so callers don't need to.
 */
export function updateWeaponRig(
  state: WeaponRigState,
  opts: WeaponRigUpdateOpts,
): void {
  const { rifle, bones } = state;
  const dt = Math.max(opts.dt, 1e-4);

  state.ikWeight = THREE.MathUtils.damp(state.ikWeight, opts.ik, 8, dt);
  state.recoil *= Math.exp(-7 * dt);
  if (state.recoil < 0.001) state.recoil = 0;

  state.root.updateMatrixWorld(true);
  const ikW = state.ikWeight;
  const pivot = rifle.aimPivot;

  // ---- 1. Right-hand finger wrap (palm on pistol grip) --------------------
  // Target: a point on the receiver just ahead of the grip.
  pivot.updateMatrixWorld(true);
  _vA.set(0, -0.04, 0.12).applyMatrix4(pivot.matrixWorld);
  alignFingers(bones.handR, bones.fingerR, _vA, 0.8 * ikW);

  // ---- 2. Aim / ready orientation ----------------------------------------
  rifle.group.getWorldQuaternion(_qA);

  const desired = state.q1;
  if (opts.aim && opts.aimTarget) {
    pivot.getWorldPosition(_vB);
    _vC.copy(opts.aimTarget).sub(_vB);
    _vC.y *= 0.6;
    if (_vC.lengthSq() < 1e-6) _vC.set(0, 0, 1);
    _vC.normalize();
  } else {
    state.root.getWorldDirection(_vC);
    _vC.y = 0;
    if (_vC.lengthSq() < 1e-6) _vC.set(0, 0, 1);
    _vC.normalize();
    _vC.applyAxisAngle(_UP.clone().cross(_vC).normalize(), 0.04);
  }

  // Basis: +Z = muzzle dir, +Y ~ world up.
  const zAxis = _vD.copy(_vC).normalize();
  const xAxis = _vE.crossVectors(_UP, zAxis);
  if (xAxis.lengthSq() < 1e-6) xAxis.set(1, 0, 0);
  xAxis.normalize();
  const yAxis = _vF.crossVectors(zAxis, xAxis).normalize();
  _mA.makeBasis(xAxis, yAxis, zAxis);
  desired.setFromRotationMatrix(_mA);

  const targetLocal = state.q2.copy(_qA).invert().multiply(desired);
  const k = 1 - Math.exp(-14 * dt);
  pivot.quaternion.slerp(targetLocal, k);

  // Recoil kick (visual only — does not move IK targets).
  const rec = state.recoil;
  rifle.body.position.z = -rec * 0.045;
  rifle.body.rotation.x = -rec * 0.1;
  rifle.body.rotation.z = rec * 0.02 * Math.sin(rec * 40);

  pivot.updateMatrixWorld(true);

  // ---- 3. Left-arm IK -----------------------------------------------------
  if (ikW > 0.02) {
    if (opts.reloadT >= 0) {
      reloadPathPoint(opts.reloadT, _vA);
    } else {
      _vA.copy(FOREGRIP_LOCAL);
    }
    // Rifle-space point -> world.
    _vB.copy(_vA).applyMatrix4(pivot.matrixWorld);
    // Wrist sits a touch behind the contact point along the aim direction.
    state.root.getWorldDirection(_vC).setY(0).normalize();
    _vB.addScaledVector(_vC, -0.05);

    solveArmIK(state, _vB, ikW);

    // Left-hand finger wrap toward the same contact point.
    alignFingers(bones.handL, bones.fingerL, _vB, 0.9 * ikW);
  }
}
