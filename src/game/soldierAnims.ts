import * as THREE from 'three';
import { loadOptionalModel, modelPaths, retargetAnimationClip } from './modelAssets';
import { BIP01_NODE_MAP } from './characters';
import { createRetargetContext, retargetClip, type RetargetBonePair } from './retarget';

/**
 * Soldier animation library.
 *
 * Two clip donors feed every Bip01-rigged military GLB:
 *
 *  - soldier_anims_ual.glb — Quaternius "Universal Animation Library"
 *    (Standard), CC0 1.0. 43 clips on the UAL humanoid rig. Retargeted onto
 *    Bip01 with the world-space retargeter in retarget.ts (bind poses differ,
 *    so plain track renaming would produce twisted limbs).
 *  - soldier_anims.glb — legacy vinish 17-bone donor (Idle/Walk/Run), kept as
 *    a fallback via the simple name-map retarget.
 *
 * Clips are baked once per session and shared by every soldier instance;
 * AnimationMixer/AnimationAction instances stay per-actor.
 */

/** UAL (Quaternius) node name -> Bip01 joint name. */
export const UAL_BONE_PAIRS: RetargetBonePair[] = [
  { src: 'pelvis', dst: 'Bip01_Pelvis', drivePosition: true },
  { src: 'spine_01', dst: 'Bip01_Spine' },
  { src: 'spine_02', dst: 'Bip01_Spine1' },
  { src: 'spine_03', dst: 'Bip01_Spine2' },
  { src: 'neck_01', dst: 'Bip01_Neck' },
  { src: 'Head', dst: 'Bip01_Head' },
  { src: 'clavicle_l', dst: 'Bip01_L_Clavicle' },
  { src: 'upperarm_l', dst: 'Bip01_L_UpperArm' },
  { src: 'lowerarm_l', dst: 'Bip01_L_Forearm' },
  { src: 'hand_l', dst: 'Bip01_L_Hand' },
  { src: 'clavicle_r', dst: 'Bip01_R_Clavicle' },
  { src: 'upperarm_r', dst: 'Bip01_R_UpperArm' },
  { src: 'lowerarm_r', dst: 'Bip01_R_Forearm' },
  { src: 'hand_r', dst: 'Bip01_R_Hand' },
  { src: 'thigh_l', dst: 'Bip01_L_Thigh' },
  { src: 'calf_l', dst: 'Bip01_L_Calf' },
  { src: 'foot_l', dst: 'Bip01_L_Foot' },
  { src: 'ball_l', dst: 'Bip01_L_Toe0' },
  { src: 'thigh_r', dst: 'Bip01_R_Thigh' },
  { src: 'calf_r', dst: 'Bip01_R_Calf' },
  { src: 'foot_r', dst: 'Bip01_R_Foot' },
  { src: 'ball_r', dst: 'Bip01_R_Toe0' },
  // Finger chains -> Biped fingers (0=thumb, 1=index, 2=middle, 3=ring, 4=pinky)
  { src: 'thumb_01_l', dst: 'Bip01_L_Finger0' },
  { src: 'thumb_02_l', dst: 'Bip01_L_Finger01' },
  { src: 'thumb_03_l', dst: 'Bip01_L_Finger02' },
  { src: 'index_01_l', dst: 'Bip01_L_Finger1' },
  { src: 'index_02_l', dst: 'Bip01_L_Finger11' },
  { src: 'index_03_l', dst: 'Bip01_L_Finger12' },
  { src: 'middle_01_l', dst: 'Bip01_L_Finger2' },
  { src: 'middle_02_l', dst: 'Bip01_L_Finger21' },
  { src: 'middle_03_l', dst: 'Bip01_L_Finger22' },
  { src: 'ring_01_l', dst: 'Bip01_L_Finger3' },
  { src: 'ring_02_l', dst: 'Bip01_L_Finger31' },
  { src: 'ring_03_l', dst: 'Bip01_L_Finger32' },
  { src: 'pinky_01_l', dst: 'Bip01_L_Finger4' },
  { src: 'pinky_02_l', dst: 'Bip01_L_Finger41' },
  { src: 'pinky_03_l', dst: 'Bip01_L_Finger42' },
  { src: 'thumb_01_r', dst: 'Bip01_R_Finger0' },
  { src: 'thumb_02_r', dst: 'Bip01_R_Finger01' },
  { src: 'thumb_03_r', dst: 'Bip01_R_Finger02' },
  { src: 'index_01_r', dst: 'Bip01_R_Finger1' },
  { src: 'index_02_r', dst: 'Bip01_R_Finger11' },
  { src: 'index_03_r', dst: 'Bip01_R_Finger12' },
  { src: 'middle_01_r', dst: 'Bip01_R_Finger2' },
  { src: 'middle_02_r', dst: 'Bip01_R_Finger21' },
  { src: 'middle_03_r', dst: 'Bip01_R_Finger22' },
  { src: 'ring_01_r', dst: 'Bip01_R_Finger3' },
  { src: 'ring_02_r', dst: 'Bip01_R_Finger31' },
  { src: 'ring_03_r', dst: 'Bip01_R_Finger32' },
  { src: 'pinky_01_r', dst: 'Bip01_R_Finger4' },
  { src: 'pinky_02_r', dst: 'Bip01_R_Finger41' },
  { src: 'pinky_03_r', dst: 'Bip01_R_Finger42' },
];

/** UAL clip names worth baking (the rest of the 43-clip set is unused). */
const UAL_CLIP_WHITELIST = new Set([
  'Idle_Loop',
  'Walk_Loop',
  'Jog_Fwd_Loop',
  'Sprint_Loop',
  'Crouch_Idle_Loop',
  'Crouch_Fwd_Loop',
  'Pistol_Idle_Loop',
  'Pistol_Aim_Neutral',
  'Pistol_Aim_Down',
  'Pistol_Aim_Up',
  'Pistol_Shoot',
  'Pistol_Reload',
  'Hit_Chest',
  'Hit_Head',
  'Death01',
  'Jump_Start',
  'Jump_Loop',
  'Jump_Land',
]);

let clipPromise: Promise<THREE.AnimationClip[]> | null = null;

/**
 * Loads both donors and returns every Bip01-targeted clip, cached for the
 * session. Returns [] when neither donor is available.
 */
export function getSoldierAnimationClips(): Promise<THREE.AnimationClip[]> {
  if (!clipPromise) clipPromise = buildSoldierClips();
  return clipPromise;
}

async function buildSoldierClips(): Promise<THREE.AnimationClip[]> {
  const clips: THREE.AnimationClip[] = [];

  // Canonical Bip01 bind reference — all character GLBs share the same rig.
  const [ual, ref, vin] = await Promise.all([
    loadOptionalModel(modelPaths('soldier_anims_ual.glb')),
    loadOptionalModel(modelPaths('soldier_body.glb')),
    loadOptionalModel(modelPaths('soldier_anims.glb')),
  ]);

  if (ual && ref) {
    const srcClips =
      (ual.userData.animations as THREE.AnimationClip[] | undefined) ?? [];
    try {
      const ctx = createRetargetContext(ual, ref, UAL_BONE_PAIRS);
      for (const clip of srcClips) {
        if (!UAL_CLIP_WHITELIST.has(clip.name)) continue;
        clips.push(retargetClip(ctx, clip));
      }
      console.log(
        `[anims] UAL retarget baked ${clips.length} clips -> Bip01 ` +
          `(${srcClips.length} source clips, posRatio=${ctx.posRatio.toFixed(3)})`,
      );
    } catch (err) {
      console.warn('[anims] UAL retarget failed:', err);
    }
  } else {
    console.warn('[anims] UAL donor or Bip01 reference missing — skipping');
  }

  // Legacy vinish donor (proven Idle/Walk/Run) as extra coverage.
  if (vin) {
    const vinClips =
      (vin.userData.animations as THREE.AnimationClip[] | undefined) ?? [];
    for (const c of vinClips) clips.push(retargetAnimationClip(c, BIP01_NODE_MAP));
  }

  return clips;
}

/** Canonical action keys shared by enemies, remote avatars and inspect mode. */
export type SoldierActionKey =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'crouchIdle'
  | 'crouchMove'
  | 'aim'
  | 'shoot'
  | 'reload'
  | 'hit'
  | 'death'
  | 'jump';

/** Ordered candidate clip names per action (first match wins). */
const ACTION_CANDIDATES: Array<[SoldierActionKey, string[]]> = [
  ['idle', ['Idle_Loop', 'Idle']],
  ['walk', ['Walk_Loop', 'Walk']],
  ['run', ['Jog_Fwd_Loop', 'Run']],
  ['sprint', ['Sprint_Loop']],
  ['crouchIdle', ['Crouch_Idle_Loop']],
  ['crouchMove', ['Crouch_Fwd_Loop']],
  ['aim', ['Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Pistol_Aim_Down', 'Pistol_Aim_Up']],
  ['shoot', ['Pistol_Shoot']],
  ['reload', ['Pistol_Reload']],
  ['hit', ['Hit_Chest', 'Hit_Head', 'Hit']],
  ['death', ['Death01', 'death_a', 'death_b', 'die']],
  ['jump', ['Jump_Loop', 'Jump']],
];

const ONE_SHOT_KEYS = new Set<SoldierActionKey>(['shoot', 'reload', 'hit', 'jump']);

/**
 * Builds an AnimationMixer + action map on `root` from the shared Bip01 clip
 * set. One-shot actions (shoot/reload/hit/jump) are configured LoopOnce;
 * 'death' clamps on its last frame.
 */
export function buildSoldierActions(
  root: THREE.Object3D,
  clips: THREE.AnimationClip[],
): { mixer: THREE.AnimationMixer; actions: Map<SoldierActionKey, THREE.AnimationAction> } | null {
  if (clips.length === 0) return null;
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<SoldierActionKey, THREE.AnimationAction>();
  const byName = new Map(clips.map((c) => [c.name, c]));
  for (const [key, candidates] of ACTION_CANDIDATES) {
    for (const name of candidates) {
      const clip = byName.get(name);
      if (clip) {
        const action = mixer.clipAction(clip);
        if (ONE_SHOT_KEYS.has(key) || key === 'death') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        }
        actions.set(key, action);
        break;
      }
    }
  }
  return actions.size > 0 ? { mixer, actions } : null;
}

// ---------------------------------------------------------------------------
// Weapon attachment
// ---------------------------------------------------------------------------

export interface SoldierRifle {
  /** Outermost node, parented to the Bip01_R_Hand bone (grip anchor). */
  group: THREE.Group;
  /** World-space muzzle tip used for tracers/impacts (recoils with body). */
  muzzle: THREE.Object3D;
  /** Rotation-only pivot inside the anchor — weaponRig drives its quaternion. */
  aimPivot: THREE.Group;
  /** Mesh container inside aimPivot; origin = pistol-grip contact point. */
  body: THREE.Group;
  /** Left-hand IK target on the handguard (aimPivot space). */
  foregrip: THREE.Object3D;
  /** Magazine well reference for the reload IK path (aimPivot space). */
  magWell: THREE.Object3D;
}

let rifleGeos: {
  body: THREE.BoxGeometry;
  barrel: THREE.CylinderGeometry;
  mag: THREE.BoxGeometry;
  stock: THREE.BoxGeometry;
  sight: THREE.BoxGeometry;
  grip: THREE.BoxGeometry;
  fore: THREE.BoxGeometry;
} | null = null;
let rifleMats: {
  body: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
} | null = null;

function getRifleAssets() {
  if (!rifleGeos) {
    rifleGeos = {
      body: new THREE.BoxGeometry(0.055, 0.09, 0.62),
      barrel: new THREE.CylinderGeometry(0.013, 0.013, 0.34, 8),
      mag: new THREE.BoxGeometry(0.045, 0.16, 0.09),
      stock: new THREE.BoxGeometry(0.05, 0.11, 0.2),
      sight: new THREE.BoxGeometry(0.02, 0.05, 0.02),
      grip: new THREE.BoxGeometry(0.04, 0.1, 0.05),
      fore: new THREE.BoxGeometry(0.05, 0.07, 0.16),
    };
    rifleGeos.barrel.rotateX(Math.PI / 2);
    rifleMats = {
      body: new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.45, metalness: 0.75 }),
      accent: new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.7, metalness: 0.4 }),
    };
  }
  return { geos: rifleGeos, mats: rifleMats! };
}

/**
 * Attaches a rifle to the "Bip01_R_Hand" bone of a soldier model clone.
 *
 * Hierarchy:  hand bone -> anchor (grip contact in palm space)
 *             -> aimPivot (world-orientation constraint target)
 *             -> body (recoil offset) -> meshes, origin = grip contact
 *
 * Weapon local frame: +Z = muzzle direction, +Y = up, origin = the point
 * where the right hand wraps the pistol grip. weaponRig.ts aligns aimPivot
 * to the aim/ready direction and IK-solves the left hand onto `foregrip`.
 * Returns null when the rig has no Bip01 hand bone.
 */
export function attachRifleToSkeleton(
  root: THREE.Object3D,
  anchorPos: [number, number, number] = [0, 0.05, 0.02],
): SoldierRifle | null {
  let hand: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!hand && o.name === 'Bip01_R_Hand') hand = o;
  });
  const bone = hand as THREE.Object3D | null;
  if (!bone) return null;

  const { geos, mats } = getRifleAssets();

  const anchor = new THREE.Group();
  anchor.name = 'weapon_anchor';
  anchor.position.fromArray(anchorPos);

  const aimPivot = new THREE.Group();
  aimPivot.name = 'rifle_aim_pivot';
  anchor.add(aimPivot);

  // Body origin sits at the pistol-grip contact. Meshes keep their authored
  // offsets; body.position shifts the grip contact to the pivot origin.
  // Grip contact (pistol grip mesh center) ~= (0,-0.08,-0.03) in mesh space.
  const body = new THREE.Group();
  body.name = 'rifle_body';
  body.position.set(0, 0.08, 0.03);
  aimPivot.add(body);

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    body.add(m);
    return m;
  };

  add(geos.body, mats.body, 0, 0.03, 0.13);
  add(geos.barrel, mats.accent, 0, 0.032, 0.55);
  add(geos.mag, mats.accent, 0, -0.1, 0.11);
  add(geos.stock, mats.accent, 0, 0.005, -0.25);
  add(geos.sight, mats.body, 0, 0.1, 0.21);
  add(geos.grip, mats.accent, 0, -0.09, -0.02);
  add(geos.fore, mats.accent, 0, 0.022, 0.39);

  // Muzzle rides on `body` so recoil moves it with the barrel.
  const muzzle = new THREE.Object3D();
  muzzle.name = 'rifle_muzzle';
  muzzle.position.set(0, 0.032, 0.75);
  body.add(muzzle);

  // IK anchors live on aimPivot so recoil does not move the targets.
  // aimPivot-space coords = mesh-space coords - gripContact(0,-0.08,-0.03):
  //   foregrip under handguard: mesh (0,-0.01,0.36) -> pivot (0,0.07,0.39)
  const foregrip = new THREE.Object3D();
  foregrip.name = 'rifle_foregrip';
  foregrip.position.set(0, 0.05, 0.39);
  aimPivot.add(foregrip);

  const magWell = new THREE.Object3D();
  magWell.name = 'rifle_magwell';
  magWell.position.set(0, -0.02, 0.11);
  aimPivot.add(magWell);

  anchor.userData.isWeapon = true;
  bone.add(anchor);
  return { group: anchor, muzzle, aimPivot, body, foregrip, magWell };
}

export function disposeRifleAssets(): void {
  if (!rifleGeos) return;
  Object.values(rifleGeos).forEach((g) => g.dispose());
  Object.values(rifleMats!).forEach((m) => m.dispose());
  rifleGeos = null;
  rifleMats = null;
}
