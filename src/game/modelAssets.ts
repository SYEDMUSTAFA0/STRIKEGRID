import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { skeletonBounds } from './retarget';

const loader = new GLTFLoader();
// The supplied military/vehicle GLBs are EXT_meshopt_compression-encoded;
// without this every skinned GLB load fails at runtime.
loader.setMeshoptDecoder(MeshoptDecoder);
// The carbon-racing-bike GLBs additionally require KHR_texture_basisu
// (KTX2/Basis Universal). The transcoder is served locally from
// public/libs/basis/ (copied from three/examples).
const ktx2Loader = new KTX2Loader();
ktx2Loader.setTranscoderPath('/libs/basis/');
let ktx2Configured = false;

/**
 * Must be called once a WebGLRenderer exists — KTX2Loader.detectSupport()
 * queries the GPU for compressed-format support. Idempotent.
 */
export function configureModelLoader(renderer: THREE.WebGLRenderer): void {
  if (ktx2Configured) return;
  ktx2Configured = true;
  ktx2Loader.detectSupport(renderer);
  loader.setKTX2Loader(ktx2Loader);
}
const templateCache = new Map<string, Promise<THREE.Object3D | null>>();
let loadedModelCount = 0;

/** Number of GLB templates successfully decoded this session (diagnostics). */
export function getLoadedModelCount(): number {
  return loadedModelCount;
}

// Local GLB upgrades ship in public/models/ and are enabled by default.
// Set VITE_EXTERNAL_MODELS=false to force the procedural fallbacks (e.g. for
// builds that must not reference /models/ URLs at all).
const EXTERNAL_MODELS_ENABLED = import.meta.env.VITE_EXTERNAL_MODELS !== 'false';

export function modelPaths(...names: string[]): string[] {
  return EXTERNAL_MODELS_ENABLED ? names.map((n) => `/models/${n}`) : [];
}

function isProbablyGlbResponse(response: Response): boolean {
  if (!response.ok) return false;
  const contentType = response.headers.get('content-type') || '';
  return !contentType.includes('text/html');
}

async function loadTemplate(url: string): Promise<THREE.Object3D | null> {
  try {
    const probe = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (!isProbablyGlbResponse(probe)) return null;
  } catch {
    // Some static hosts reject HEAD; let GLTFLoader attempt the real request.
  }

  try {
    const gltf = await loader.loadAsync(url);
    gltf.scene.userData.animations = gltf.animations;
    loadedModelCount++;
    return gltf.scene;
  } catch (err) {
    console.warn(`[models] failed to load ${url}:`, err);
    return null;
  }
}

/**
 * Loads an optional local GLB/GLTF template. Missing files, HTML fallbacks,
 * parse failures, and CORS/network failures all resolve to null so callers can
 * keep their procedural fallback without surfacing errors.
 */
export function loadOptionalModel(paths: readonly string[]): Promise<THREE.Object3D | null> {
  const key = paths.join('|');
  let cached = templateCache.get(key);
  if (!cached) {
    cached = (async () => {
      for (const path of paths) {
        const model = await loadTemplate(path);
        if (model) return model;
      }
      return null;
    })();
    templateCache.set(key, cached);
  }
  return cached;
}

export function findNamedDescendant(
  root: THREE.Object3D,
  pattern: RegExp,
): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((child) => {
    if (!found && child.name && pattern.test(child.name)) {
      found = child;
    }
  });
  return found;
}

export function normalizeModelHeight(
  source: THREE.Object3D,
  targetHeight: number,
  targetCenterY: number,
): THREE.Group | null {
  const box = new THREE.Box3().setFromObject(source);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y <= 0.0001) return null;

  const wrapper = new THREE.Group();
  wrapper.add(source);
  const scale = targetHeight / size.y;
  wrapper.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const center = scaledBox.getCenter(new THREE.Vector3());
  wrapper.position.set(-center.x, targetCenterY - center.y, -center.z);
  return wrapper;
}

/**
 * Skinned-model variant of normalizeModelHeight. Mesh bounding boxes on
 * SkinnedMesh assets reflect bind-pose geometry, not the skeleton — the
 * supplied military GLBs measure ~4x off that way. Joint world positions are
 * the reliable measure, so scale/center from skeletonBounds() and fall back
 * to the mesh box only when no skeleton exists.
 */
export function normalizeSkinnedModelHeight(
  source: THREE.Object3D,
  targetHeight: number,
  targetCenterY: number,
): THREE.Group | null {
  source.updateMatrixWorld(true);
  const bounds = skeletonBounds(source);
  const box = bounds
    ? new THREE.Box3(bounds.min, bounds.max)
    : new THREE.Box3().setFromObject(source);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.y <= 0.0001) return null;

  const wrapper = new THREE.Group();
  wrapper.add(source);
  wrapper.scale.setScalar(targetHeight / size.y);
  wrapper.updateMatrixWorld(true);

  // Re-measure with skeleton bounds under the scaled wrapper.
  const scaled = skeletonBounds(wrapper) ?? (() => {
    const b = new THREE.Box3().setFromObject(wrapper);
    return { min: b.min, max: b.max };
  })();
  const cx = (scaled.min.x + scaled.max.x) / 2;
  const cy = (scaled.min.y + scaled.max.y) / 2;
  const cz = (scaled.min.z + scaled.max.z) / 2;
  wrapper.position.set(-cx, targetCenterY - cy, -cz);
  return wrapper;
}

export function normalizeVehicleModel(
  source: THREE.Object3D,
  targetLength: number,
): THREE.Group | null {
  const box = new THREE.Box3().setFromObject(source);
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const horizontalLength = Math.max(size.x, size.z);
  if (horizontalLength <= 0.0001) return null;

  const wrapper = new THREE.Group();
  wrapper.add(source);
  const scale = targetLength / horizontalLength;
  wrapper.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const center = scaledBox.getCenter(new THREE.Vector3());
  const min = scaledBox.min;
  wrapper.position.set(-center.x, -min.y, -center.z);
  return wrapper;
}

/**
 * Retargets an AnimationClip onto a different node naming scheme by rewriting
 * each track's node name through `nodeMap`. Used to play clips authored for
 * one rig (e.g. the vinish 17-bone soldier) on another (e.g. 3ds Max Biped
 * "Bip01 ..." joints). Tracks whose node has no mapping are dropped.
 */
export function retargetAnimationClip(
  clip: THREE.AnimationClip,
  nodeMap: Record<string, string>,
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf('.');
    if (dot < 0) continue;
    const node = t.name.slice(0, dot);
    const mapped = nodeMap[node];
    if (!mapped) continue;
    const suffix = t.name.slice(dot);
    const Ctor = t.constructor as new (
      name: string,
      times: ArrayLike<number>,
      values: ArrayLike<number>,
    ) => THREE.KeyframeTrack;
    tracks.push(new Ctor(mapped + suffix, t.times, t.values));
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
