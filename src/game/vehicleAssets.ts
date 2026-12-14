import * as THREE from 'three';

/**
 * Stage 8.9 — vehicle asset registry.
 *
 * Single source of truth for every vehicle GLB shipped in `public/models/`
 * (all copied verbatim from `vechicle-models/`). Families group the
 * texture-recolor "-custom" exports of the same geometry; `variants` lists
 * every colorway so placement code can pick deterministically.
 *
 * `wheelPattern` / `turretPattern` are RegExp sources matched against node
 * names inside the loaded GLB. Vehicles without reliable node names (the
 * Sketchfab/FBX bike exports) fall back to geometric wheel detection in
 * `attachGlbWheelPivots`.
 */

export type VehicleClass = 'military' | 'civilian' | 'two_wheel';

export interface VehicleFamily {
  /** Registry id (also used as inspect-mode family label). */
  id: string;
  /** Display label. */
  label: string;
  cls: VehicleClass;
  /** Canonical runtime file in public/models/. */
  file: string;
  /** Source filename in vechicle-models/ (for traceability). */
  source: string;
  /** Every colorway file, canonical first. */
  variants: string[];
  /** Real-world target length (m) used when dressing the world. */
  targetLen: number;
  /** Node-name pattern for wheel meshes that should spin. */
  wheelPattern?: string;
  /** Node-name pattern for the yaw turret assembly. */
  turretPattern?: string;
  /** Whether the model is used as a drivable vehicle. */
  drivable: boolean;
}

export const VEHICLE_FAMILIES: VehicleFamily[] = [
  // ---- Military -----------------------------------------------------------
  {
    id: 'tank',
    label: 'Battle Tank',
    cls: 'military',
    file: 'tank.glb',
    source: 'battle-tank.glb',
    variants: ['tank.glb'],
    targetLen: 10.4,
    turretPattern: 'Turret',
    drivable: false,
  },
  {
    id: 'apc',
    label: 'APC 8x8',
    cls: 'military',
    file: 'apc.glb',
    source: 'apc-8x8.glb',
    variants: ['apc.glb'],
    targetLen: 8.0,
    wheelPattern: 'Wheel_[1-4][RL]',
    turretPattern: 'Turret',
    drivable: false,
  },
  {
    id: 'mrap',
    label: 'MRAP 4x4',
    cls: 'military',
    file: 'mrap-4x4.glb',
    source: 'mrap-4x4.glb',
    variants: ['mrap-4x4.glb'],
    targetLen: 7.5,
    wheelPattern: 'Wheel_(FR|FL|MR|ML|BR|BL)',
    turretPattern: 'Turret',
    drivable: false,
  },
  {
    id: 'cargo-truck',
    label: 'Cargo Truck 6x6',
    cls: 'military',
    file: 'cargo-truck-6x6.glb',
    source: 'cargo-truck-6x6.glb',
    variants: ['cargo-truck-6x6.glb'],
    targetLen: 8.7,
    wheelPattern: 'Wheel_(FR|FL|MR|ML|BR|BL)',
    drivable: false,
  },
  // ---- Civilian -----------------------------------------------------------
  {
    id: 'car-suv',
    label: 'Car Kit SUV',
    cls: 'civilian',
    file: 'car-suv.glb',
    source: 'car-kit-suv.glb',
    variants: [
      'car-suv.glb', 'car-kit-suv-custom.glb', 'car-kit-suv-custom-1.glb',
      'car-kit-suv-custom-2.glb', 'car-kit-suv-custom-3.glb', 'car-kit-suv-custom-4.glb',
      'car-kit-suv-custom-5.glb', 'car-kit-suv-custom-6.glb', 'car-kit-suv-custom-7.glb',
    ],
    targetLen: 4.6,
    // Kenney names: wheel-front/back-left/right. The centered 'wheel-back'
    // node is a tailgate spare tyre — it must NOT spin.
    wheelPattern: 'wheel-(front|back)-(left|right)',
    drivable: true,
  },
  {
    id: 'car-police',
    label: 'Car Kit Police',
    cls: 'civilian',
    file: 'car-police.glb',
    source: 'car-kit-police.glb',
    variants: ['car-police.glb'],
    targetLen: 4.6,
    wheelPattern: 'wheel-(front|back)-(left|right)',
    drivable: false,
  },
  {
    id: 'car-sport',
    label: 'Car Kit Sedan Sport',
    cls: 'civilian',
    file: 'car-sport.glb',
    source: 'car-kit-sedan-sports.glb',
    variants: [
      'car-sport.glb', 'car-kit-sedan-sports-custom.glb', 'car-kit-sedan-sports-custom-1.glb',
      'car-kit-sedan-sports-custom-2.glb', 'car-kit-sedan-sports-custom-3.glb',
      'car-kit-sedan-sports-custom-4.glb', 'car-kit-sedan-sports-custom-5.glb',
      'car-kit-sedan-sports-custom-6.glb', 'car-kit-sedan-sports-custom-7.glb',
      'car-kit-sedan-sports-custom-8.glb',
    ],
    targetLen: 4.6,
    wheelPattern: 'wheel-(front|back)-(left|right)',
    drivable: false,
  },
  {
    id: 'car-firetruck',
    label: 'Car Kit Firetruck',
    cls: 'civilian',
    file: 'car-firetruck.glb',
    source: 'car-kit-firetruck.glb',
    variants: ['car-firetruck.glb'],
    targetLen: 4.6,
    wheelPattern: 'wheel-(front|back)-(left|right)',
    drivable: false,
  },
  {
    id: 'car-race',
    label: 'Car Kit Race Future',
    cls: 'civilian',
    file: 'car-race.glb',
    source: 'car-kit-race-future.glb',
    variants: [
      'car-race.glb', 'car-kit-race-future-custom.glb', 'car-kit-race-future-custom-1.glb',
      'car-kit-race-future-custom-2.glb', 'car-kit-race-future-custom-3.glb',
      'car-kit-race-future-custom-4.glb', 'car-kit-race-future-custom-5.glb',
      'car-kit-race-future-custom-6.glb', 'car-kit-race-future-custom-7.glb',
      'car-kit-race-future-custom-8.glb', 'car-kit-race-future-custom-9.glb',
    ],
    targetLen: 4.6,
    wheelPattern: 'wheel-(front|back)-(left|right)',
    drivable: false,
  },
  // ---- Two-wheel ----------------------------------------------------------
  {
    id: 'bike-motor',
    label: 'Cyberpunk Motorbike',
    cls: 'two_wheel',
    file: 'bike-motor.glb',
    source: 'bikes-cyberpunk-motorbike-custom (1).glb',
    variants: [
      'bike-motor.glb', 'bikes-cyberpunk-motorbike-custom.glb',
      'bikes-cyberpunk-motorbike-custom-2.glb', 'bikes-cyberpunk-motorbike-custom-3.glb',
      'bikes-cyberpunk-motorbike-custom-4.glb', 'bikes-cyberpunk-motorbike-custom-5.glb',
      'bikes-cyberpunk-motorbike-custom-6.glb', 'bikes-cyberpunk-motorbike-custom-7.glb',
      'bikes-cyberpunk-motorbike-custom-8.glb', 'bikes-cyberpunk-motorbike-custom-9.glb',
      'bikes-cyberpunk-motorbike-custom-10.glb',
    ],
    targetLen: 2.35,
    drivable: true,
  },
  {
    id: 'bike-city',
    label: 'Urban Bicycle',
    cls: 'two_wheel',
    file: 'bike-city.glb',
    source: 'bikes-urban-bicycle.glb',
    variants: [
      'bike-city.glb', 'bikes-urban-bicycle-custom.glb', 'bikes-urban-bicycle-custom-1.glb',
      'bikes-urban-bicycle-custom-2.glb', 'bikes-urban-bicycle-custom-3.glb',
      'bikes-urban-bicycle-custom-4.glb', 'bikes-urban-bicycle-custom-5.glb',
      'bikes-urban-bicycle-custom-6.glb',
    ],
    targetLen: 2.35,
    drivable: false,
  },
  {
    id: 'bike-carbon',
    label: 'Carbon Racing Bike',
    cls: 'two_wheel',
    file: 'bikes-carbon-racing-bike.glb',
    source: 'bikes-carbon-racing-bike.glb',
    variants: [
      'bikes-carbon-racing-bike.glb', 'bikes-carbon-racing-bike-custom.glb',
      'bikes-carbon-racing-bike-custom-1.glb', 'bikes-carbon-racing-bike-custom-2.glb',
      'bikes-carbon-racing-bike-custom-3.glb', 'bikes-carbon-racing-bike-custom-4.glb',
      'bikes-carbon-racing-bike-custom-5.glb', 'bikes-carbon-racing-bike-custom-6.glb',
      'bikes-carbon-racing-bike-custom-7.glb',
    ],
    targetLen: 2.0,
    // German node names: RadVorn/RadHinten (wheels), Felge (rims), Reifen
    // (tyres), Nabe (hubs). Spinning rim+tyre+nave nodes together is safe.
    wheelPattern: 'Rad(Vorn|Hinten)|Felge|Reifen|Nabe',
    drivable: false,
  },
];

const BY_FILE = new Map(VEHICLE_FAMILIES.map((f) => [f.file, f]));
const BY_ID = new Map(VEHICLE_FAMILIES.map((f) => [f.id, f]));

export function vehicleFamilyForFile(file: string): VehicleFamily | undefined {
  return BY_FILE.get(file);
}

export function vehicleFamilyById(id: string): VehicleFamily | undefined {
  return BY_ID.get(id);
}

/** Resolves a family from any file in its variant pool (canonical or recolor). */
export function vehicleFamilyForAnyFile(file: string): VehicleFamily | undefined {
  return BY_FILE.get(file) ?? VEHICLE_FAMILIES.find((f) => f.variants.includes(file));
}

/**
 * Deterministic recolor pick for a placement slot. Same (file,x,z) always
 * resolves to the same variant; the canonical file is index 0.
 */
export function pickVehicleVariant(file: string, x: number, z: number): string {
  const fam = BY_FILE.get(file) ?? VEHICLE_FAMILIES.find((f) => f.variants.includes(file));
  const pool = fam?.variants ?? [file];
  const seed = Math.abs(Math.round(x * 7 + z * 13)) % pool.length;
  return pool[seed];
}

/** Fallback chain used by the drivable-vehicle GLB upgrade path. */
export const DRIVABLE_MODEL_CHAINS: Record<'suv' | 'pickup' | 'bike', string[]> = {
  suv: ['car-suv.glb', 'car-sport.glb', 'car-race.glb'],
  pickup: ['cargo-truck-6x6.glb', 'car-police.glb', 'car-suv.glb'],
  bike: ['bike-motor.glb', 'bike-city.glb'],
};

/**
 * Ordered lineup for `?vehicles=1` — every family once (canonical file),
 * followed by every recolor variant so all 64 source exports are visible.
 */
export const VEHICLE_INSPECT_LINEUP: Array<{ id: string; name: string; file: string; source: string }> =
  VEHICLE_FAMILIES.flatMap((f) =>
    f.variants.map((file, i) => ({
      id: `${f.id}-${i}`,
      name: `${f.label}${i === 0 ? '' : ` · colorway ${i}`}`,
      file,
      source: i === 0 ? f.source : file,
    })),
  );

// ---------------------------------------------------------------------------
// Runtime part attachment: wheel spin pivots + turret yaw pivots.
// ---------------------------------------------------------------------------

const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _box = new THREE.Box3();
const _X = new THREE.Vector3(1, 0, 0);

function groupSpaceBox(obj: THREE.Object3D, invGroup: THREE.Matrix4, out: THREE.Box3): THREE.Box3 {
  out.setFromObject(obj);
  if (out.isEmpty()) return out;
  const pts: THREE.Vector3[] = [];
  for (const cx of [out.min.x, out.max.x])
    for (const cy of [out.min.y, out.max.y])
      for (const cz of [out.min.z, out.max.z])
        pts.push(new THREE.Vector3(cx, cy, cz));
  out.makeEmpty();
  for (const p of pts) {
    p.applyMatrix4(invGroup);
    out.expandByPoint(p);
  }
  return out;
}

interface WheelCandidate {
  node: THREE.Object3D;
  center: THREE.Vector3;
  size: THREE.Vector3;
  axle: THREE.Vector3;
}

function collectNamedWheels(
  root: THREE.Object3D,
  re: RegExp,
  invGroup: THREE.Matrix4,
  vehBox: THREE.Box3,
  dbg?: Record<string, unknown>,
): WheelCandidate[] {
  const matches: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.name && re.test(o.name)) matches.push(o);
  });
  if (dbg) dbg.nameMatches = matches.length;
  // Drop matches that have a matching ancestor — the outer node already
  // carries the whole assembly.
  const kept = matches.filter(
    (o) => !o.parent || !matches.some((a) => a !== o && o !== a && isAncestor(a, o)),
  );
  if (dbg) dbg.afterAncestor = kept.length;
  const out: WheelCandidate[] = [];
  const vehH = vehBox.getSize(new THREE.Vector3()).y;
  for (const node of kept.slice(0, 12)) {
    const b = groupSpaceBox(node, invGroup, new THREE.Box3());
    if (b.isEmpty()) {
      if (dbg) (dbg.emptyBoxes = (dbg.emptyBoxes as number) ?? 0), (dbg.emptyBoxes as number)++;
      continue;
    }
    const size = b.getSize(new THREE.Vector3());
    if (dbg && !dbg.sampleSize) dbg.sampleSize = `${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)} vehH=${vehH.toFixed(2)}`;
    // Named wheels are trusted by name — only reject empty boxes and
    // vehicle-sized assemblies (the node would be the whole car).
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > vehH * 1.6 || size.y < vehH * 0.04) {
      if (dbg) (dbg.rejectSize = (dbg.rejectSize as number) ?? 0), (dbg.rejectSize as number)++;
      continue;
    }
    const center = b.getCenter(new THREE.Vector3());
    const axle = size.x <= size.z ? _X.clone() : new THREE.Vector3(0, 0, 1);
    out.push({ node, center, size, axle });
  }
  return out;
}

function isAncestor(a: THREE.Object3D, o: THREE.Object3D): boolean {
  for (let p = o.parent; p; p = p.parent) if (p === a) return true;
  return false;
}

/**
 * Geometric wheel detection for GLBs whose node names are unusable
 * (Sketchfab/FBX bike exports). A wheel is a disc-like mesh cluster sitting
 * near the ground at the front or rear extreme of the vehicle.
 */
function collectGeometricWheels(
  root: THREE.Object3D,
  invGroup: THREE.Matrix4,
  vehBox: THREE.Box3,
  dbg?: Record<string, unknown>,
): WheelCandidate[] {
  const vs = vehBox.getSize(new THREE.Vector3());
  const vc = vehBox.getCenter(new THREE.Vector3());
  const candidates: WheelCandidate[] = [];
  let visited = 0;
  root.traverse((o) => {
    if (candidates.length >= 16) return;
    visited++;
    // Skip containers whose subtree is basically the whole vehicle.
    const b = groupSpaceBox(o, invGroup, new THREE.Box3());
    if (b.isEmpty()) return;
    const s = b.getSize(new THREE.Vector3());
    const dims = [s.x, s.y, s.z].sort((a, b2) => a - b2);
    // Disc-like: two large similar dims, one thin dim.
    if (!(dims[0] < 0.45 * dims[2] && dims[1] > 0.55 * dims[2])) return;
    // Real wheel size: at least ~12% of vehicle height, at most ~80%.
    if (s.y < vs.y * 0.12 || s.y > vs.y * 0.85) return;
    const c = b.getCenter(new THREE.Vector3());
    // Touches the ground plane.
    if (b.min.y > vehBox.min.y + vs.y * 0.25) return;
    // Near a fore/aft extreme.
    if (Math.abs(c.z - vc.z) < vs.z * 0.22) return;
    // Not a huge assembly (subtree must be wheel-sized, not half the bike).
    if (s.y > vs.y * 0.85 || Math.max(s.x, s.z) > vs.z * 0.5) return;
    const axle = s.x <= s.z ? _X.clone() : new THREE.Vector3(0, 0, 1);
    candidates.push({ node: o, center: c, size: s, axle });
  });
  if (dbg) {
    dbg.geomVisited = visited;
    dbg.geomRaw = candidates.length;
  }
  // Keep only topmost matches (drop descendants of other candidates).
  const kept = candidates.filter(
    (c) => !candidates.some((a) => a !== c && isAncestor(a.node, c.node)),
  );
  if (dbg) dbg.geomKept = kept.length;
  return kept.slice(0, 8);
}

/**
 * Finds wheel nodes in a placed vehicle GLB and reparents each into a pivot
 * whose local +X is the wheel axle, so `pivot.rotation.x = angle` spins the
 * wheel exactly like the procedural wheel assemblies. Pivots are pushed into
 * `out` (the DrivableVehicle.wheels array — shared by reference, so late
 * async attachment still works).
 */
export function attachGlbWheelPivots(
  group: THREE.Group,
  searchRoot: THREE.Object3D,
  out: THREE.Object3D[],
  wheelPattern?: string,
): void {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  // Measure the GLB subtree only — the hidden procedural body/wheels share
  // the same group and must not be detected as GLB wheels.
  const vehBox = groupSpaceBox(searchRoot, _inv, new THREE.Box3());
  if (vehBox.isEmpty()) return;

  const dbg: Record<string, unknown> = {};
  let candidates: WheelCandidate[] = [];
  if (wheelPattern) {
    candidates = collectNamedWheels(searchRoot, new RegExp(wheelPattern, 'i'), _inv, vehBox, dbg);
  }
  if (candidates.length === 0) {
    candidates = collectGeometricWheels(searchRoot, _inv, vehBox, dbg);
  }
  group.userData.glbWheelDebug = { ...dbg, kept: candidates.length };
  if (candidates.length === 0) return;

  // Reparent every candidate under its own axle-aligned pivot. All matrices
  // are computed in group space up-front so reparent order doesn't matter.
  const jobs = candidates.map((c) => {
    const pivot = new THREE.Group();
    pivot.name = `glbWheelPivot:${c.node.name || 'geom'}`;
    pivot.position.copy(c.center);
    pivot.quaternion.setFromUnitVectors(_X, c.axle);
    // node's transform relative to group:
    _m.copy(c.node.matrixWorld).premultiply(_inv);
    const relPivot = new THREE.Matrix4().compose(c.center, pivot.quaternion, new THREE.Vector3(1, 1, 1));
    const relNode = new THREE.Matrix4().copy(relPivot).invert().multiply(_m);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    relNode.decompose(pos, quat, scl);
    return { node: c.node, pivot, pos, quat, scl };
  });
  for (const j of jobs) {
    j.node.position.copy(j.pos);
    j.node.quaternion.copy(j.quat);
    j.node.scale.copy(j.scl);
    j.pivot.add(j.node);
    group.add(j.pivot);
    out.push(j.pivot);
  }
  group.updateMatrixWorld(true);
}

export interface TurretPivot {
  pivot: THREE.Object3D;
  /** World-space yaw of the turret's forward axis at rest (pivot.rotation.y = 0). */
  restWorldYaw: number;
}

/**
 * Finds the turret assembly node (prefers /turret/i, falls back to
 * gun/barrel/cannon names) and reparents it under a yaw pivot added to the
 * vehicle root group, preserving its rest orientation. Returns null when the
 * model has no turret.
 */
export function attachTurretPivot(group: THREE.Group, turretPattern?: string): TurretPivot | null {
  group.updateMatrixWorld(true);
  const findNode = (re: RegExp): THREE.Object3D | null => {
    let found: THREE.Object3D | null = null;
    group.traverse((o) => {
      if (!found && o.name && re.test(o.name)) found = o;
    });
    return found;
  };
  const node = findNode(turretPattern ? new RegExp(turretPattern, 'i') : /turret/i) ??
    findNode(/gun|barrel|cannon|cupola/i);
  if (!node) return null;

  _inv.copy(group.matrixWorld).invert();
  // Pivot sits at the turret node's origin in group space.
  const nodePosGroup = node.getWorldPosition(new THREE.Vector3()).applyMatrix4(_inv);
  // Rest world yaw of the node's +Z (barrel) direction.
  const dir = node.getWorldDirection(new THREE.Vector3());
  const restWorldYaw = Math.atan2(dir.x, dir.z);

  const pivot = new THREE.Group();
  pivot.name = `glbTurretPivot:${node.name}`;
  pivot.position.copy(nodePosGroup);

  _m.copy(node.matrixWorld).premultiply(_inv);
  const relPivot = new THREE.Matrix4().makeTranslation(nodePosGroup.x, nodePosGroup.y, nodePosGroup.z);
  const relNode = new THREE.Matrix4().copy(relPivot).invert().multiply(_m);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  relNode.decompose(pos, quat, scl);
  node.position.copy(pos);
  node.quaternion.copy(quat);
  node.scale.copy(scl);
  pivot.add(node);
  group.add(pivot);
  group.updateMatrixWorld(true);
  return { pivot, restWorldYaw };
}

/** Shortest-arc yaw delta wrapped to [-PI, PI]. */
export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
