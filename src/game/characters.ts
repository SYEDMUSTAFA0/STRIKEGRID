import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loadOptionalModel, modelPaths } from './modelAssets';
import { skeletonBounds } from './retarget';
import { cgSetItem } from './crazygames';

/**
 * Military character registry.
 *
 * Sources: human-models/ folder (3ds Max Biped rigs, "Bip01 ..." joints,
 * skinned, no embedded clips). License UNVERIFIED — confirm provenance
 * before commercial publish.
 *
 * All variants share the same skeleton naming, so clips retargeted for one
 * work for all. 'procedural' keeps the hand-sculpted fallback soldier.
 */
export interface CharacterDef {
  id: string;
  name: string;
  /** GLB filename under /models/, or null for the procedural soldier. */
  file: string | null;
  desc: string;
  /**
   * Face/head family (Stage 8.5 verification): only 4 distinct head meshes +
   * face textures exist across all 15 source files. Variants in the same
   * family have byte-identical geometry AND textures — they are duplicate
   * exports differing only in internal metadata, NOT recolors.
   */
  faceGroup?: 'A' | 'B' | 'C' | 'D';
  /** Canonical id this file duplicates visually, if any. */
  dupOf?: string;
}

/**
 * Maps vinish 17-bone clip node names onto 3ds Max Biped joint names.
 * Shared by Enemies (runtime) and ModelInspect (preview animation).
 */
export const BIP01_NODE_MAP: Record<string, string> = {
  Hips: 'Bip01_Pelvis',
  Spine: 'Bip01_Spine',
  Chest: 'Bip01_Spine2',
  Neck: 'Bip01_Neck',
  Head: 'Bip01_Head',
  UpperArm_L: 'Bip01_L_UpperArm',
  LowerArm_L: 'Bip01_L_Forearm',
  Hand_L: 'Bip01_L_Hand',
  UpperArm_R: 'Bip01_R_UpperArm',
  LowerArm_R: 'Bip01_R_Forearm',
  Hand_R: 'Bip01_R_Hand',
  UpperLeg_L: 'Bip01_L_Thigh',
  LowerLeg_L: 'Bip01_L_Calf',
  Foot_L: 'Bip01_L_Foot',
  UpperLeg_R: 'Bip01_R_Thigh',
  LowerLeg_R: 'Bip01_R_Calf',
  Foot_R: 'Bip01_R_Foot',
};

/**
 * Honest family grouping (verified by vertex/primitive counts):
 *  - M01 family: 5 prims — unique geometry (body only)
 *  - M02 family: 2 prims — ONE geometry, 7 texture/camo variants
 *  - M03 family: 5 prims — ONE geometry, 6 texture/camo variants
 *  - M04:        4 prims — unique geometry (body only)
 * Total: 4 unique body designs across 14 texture files.
 */
export const CHARACTERS: CharacterDef[] = [
  { id: 'proc', name: 'Vanguard (Procedural)', file: null, desc: 'Hand-sculpted tactical soldier — always works offline.' },
  { id: 'm01', name: 'M01 · Standard', file: 'soldier_body.glb', desc: 'Face group A — unique head + textures', faceGroup: 'A' },
  { id: 'm02', name: 'M02 · Standard', file: 'soldier_m02.glb', desc: 'Face group B — unique head + textures', faceGroup: 'B' },
  { id: 'm03', name: 'M03 · Standard', file: 'soldier_m03.glb', desc: 'Face group C — unique head + textures', faceGroup: 'C' },
  { id: 'm04', name: 'M04 · Spec Ops', file: 'soldier_m04.glb', desc: 'Face group D — unique head + textures', faceGroup: 'D' },
  { id: 'm05', name: 'M02 · Export 2', file: 'soldier_m05.glb', desc: 'Identical export of M02 — same mesh, textures and face', faceGroup: 'B', dupOf: 'm02' },
  { id: 'm06', name: 'M03 · Export 2', file: 'soldier_m06.glb', desc: 'Identical export of M03 — same mesh, textures and face', faceGroup: 'C', dupOf: 'm03' },
  { id: 'm08', name: 'M02 · Export 3', file: 'soldier_m08.glb', desc: 'Identical export of M02 — same mesh, textures and face', faceGroup: 'B', dupOf: 'm02' },
  { id: 'm09', name: 'M02 · Export 4', file: 'soldier_m09.glb', desc: 'Identical export of M02 — same mesh, textures and face', faceGroup: 'B', dupOf: 'm02' },
  { id: 'm10', name: 'M02 · Export 5', file: 'soldier_m10.glb', desc: 'Identical export of M02 — same mesh, textures and face', faceGroup: 'B', dupOf: 'm02' },
  { id: 'm11', name: 'M02 · Export 6', file: 'soldier_m11.glb', desc: 'Identical export of M02 — same mesh, textures and face', faceGroup: 'B', dupOf: 'm02' },
  { id: 'm12', name: 'M02 · Export 7', file: 'soldier_m12.glb', desc: 'Identical export of M02 — same mesh, textures and face', faceGroup: 'B', dupOf: 'm02' },
  { id: 'm15', name: 'M03 · Export 3', file: 'soldier_m15.glb', desc: 'Identical export of M03 — same mesh, textures and face', faceGroup: 'C', dupOf: 'm03' },
  { id: 'm16', name: 'M03 · Export 4', file: 'soldier_m16.glb', desc: 'Identical export of M03 — same mesh, textures and face', faceGroup: 'C', dupOf: 'm03' },
  { id: 'm17', name: 'M03 · Export 5', file: 'soldier_m17.glb', desc: 'Identical export of M03 — same mesh, textures and face', faceGroup: 'C', dupOf: 'm03' },
];

export function getCharacter(id: string | null | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

const STORAGE_KEY = 'sg_character';

export function getSelectedCharacterId(): string {
  try {
    // localStorage is the synchronous source of truth; cgSetItem mirrors it
    // to CrazyGames saves asynchronously on write.
    const v = localStorage.getItem(STORAGE_KEY);
    return getCharacter(v).id;
  } catch {
    return 'proc';
  }
}

export function setSelectedCharacterId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
    cgSetItem(STORAGE_KEY, id);
  } catch {
    // storage unavailable — selection just won't persist
  }
}

const templateCache = new Map<string, Promise<THREE.Object3D | null>>();

/** Loads (once) and caches a character GLB template for cloning. */
export function loadCharacterTemplate(def: CharacterDef): Promise<THREE.Object3D | null> {
  if (!def.file) return Promise.resolve(null);
  let p = templateCache.get(def.file);
  if (!p) {
    p = loadOptionalModel(modelPaths(def.file));
    templateCache.set(def.file, p);
  }
  return p;
}

/**
 * Clones a character template with a correct independent skeleton.
 * Returns null for the procedural character or on load failure.
 */
export async function spawnCharacterModel(
  def: CharacterDef,
  targetHeight = 1.8,
): Promise<THREE.Object3D | null> {
  const tpl = await loadCharacterTemplate(def);
  if (!tpl) return null;
  const clone = skeletonClone(tpl);
  clone.updateMatrixWorld(true);
  // Skinned GLBs: mesh bounding boxes don't match the skeleton — measure
  // joint spread so the soldier lands at a true 1.8 m.
  const bounds = skeletonBounds(clone);
  const box = bounds
    ? new THREE.Box3(bounds.min, bounds.max)
    : new THREE.Box3().setFromObject(clone);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y <= 0.0001) return null;
  const g = new THREE.Group();
  clone.scale.setScalar(targetHeight / size.y);
  clone.updateMatrixWorld(true);
  const scaled = skeletonBounds(clone) ?? (() => {
    const b = new THREE.Box3().setFromObject(clone);
    return { min: b.min, max: b.max };
  })();
  clone.position.set(
    -(scaled.min.x + scaled.max.x) / 2,
    -scaled.min.y,
    -(scaled.min.z + scaled.max.z) / 2,
  );
  g.add(clone);
  return g;
}
