import * as THREE from 'three';

/**
 * World-space skeleton retargeter.
 *
 * The naive approach (renaming track node names) only works when both rigs
 * share identical bind-pose bone orientations. The supplied military GLBs use
 * a 3ds Max Biped rig ("Bip01 ..." joints) while the animation donors use
 * different conventions (vinish 17-bone names / Quaternius UAL names), so this
 * module bakes clips properly:
 *
 *   1. Both skeletons are captured in their bind pose (world position +
 *      quaternion per joint).
 *   2. For every output frame the source skeleton is evaluated top-down,
 *      producing animated world rotations.
 *   3. Each mapped target bone receives the same *world-space* rotation delta
 *      relative to its own bind pose:
 *          R_dst_anim = (R_src_anim * R_src_bind^-1) * R_dst_bind
 *   4. The result is converted back into the target's local space through its
 *      (possibly animated) parent chain, so the baked clip is a plain set of
 *      local quaternion tracks that any AnimationMixer can play.
 *
 * Pelvis translation (crouch / death root motion) is transferred as a
 * height-scaled world-space offset. All other bones keep their bind local
 * positions — their world motion follows from the rotated parents.
 */

export interface RetargetBonePair {
  /** Node name in the animation donor skeleton. */
  src: string;
  /** Node name in the target (Bip01) skeleton. */
  dst: string;
  /** Transfer animated world translation (pelvis only). */
  drivePosition?: boolean;
}

interface BindXf {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
}

interface SrcNode {
  object: THREE.Object3D;
  parent: THREE.Object3D | null;
  depth: number;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  restScale: THREE.Vector3;
  bindWorld: BindXf;
  quatInterp: THREE.Interpolant | null;
  posInterp: THREE.Interpolant | null;
  /** Reused per-frame animated world matrix. */
  world: THREE.Matrix4;
}

interface DstNode {
  object: THREE.Object3D;
  parent: THREE.Object3D | null;
  depth: number;
  pairIndex: number; // -1 when unmapped
  restLocal: THREE.Matrix4;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  restScale: THREE.Vector3;
  bindWorld: BindXf;
  /** Reused per-frame animated world matrix + derived world rotation/pos. */
  world: THREE.Matrix4;
  rtWorldQ: THREE.Quaternion;
  rtWorldP: THREE.Vector3;
  hasRtWorld: boolean;
}

export interface RetargetContext {
  pairs: RetargetBonePair[];
  srcByName: Map<string, SrcNode>;
  dstByName: Map<string, DstNode>;
  srcNodeByObj: Map<THREE.Object3D, SrcNode>;
  dstNodeByObj: Map<THREE.Object3D, DstNode>;
  srcOrder: SrcNode[];
  dstOrder: DstNode[];
  /** world-space translation scale src->dst (model height ratio). */
  posRatio: number;
}

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _worldScale = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _localQ = new THREE.Quaternion();
const _localP = new THREE.Vector3();
const _desiredWorldP = new THREE.Vector3();
const _invParent = new THREE.Matrix4();
const _v4 = new THREE.Vector4();
const _IDENT = new THREE.Matrix4();

function bindWorldOf(root: THREE.Object3D): Map<THREE.Object3D, BindXf> {
  root.updateMatrixWorld(true);
  const map = new Map<THREE.Object3D, BindXf>();
  root.traverse((o) => {
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    o.matrixWorld.decompose(pos, quat, scale);
    map.set(o, { pos, quat, scale });
  });
  return map;
}

function modelHeight(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  // Skinned meshes: geometry bounding boxes don't reflect the skeleton, so
  // measure joint spread instead (bind pose == node rest pose).
  const skel = skeletonBounds(root);
  if (skel) return Math.max(skel.max.y - skel.min.y, 0.001);
  const box = new THREE.Box3().setFromObject(root);
  return box.isEmpty() ? 1 : Math.max(box.max.y - box.min.y, 0.001);
}

/** World-space bounds of all skeleton joints under `root` (null if none). */
export function skeletonBounds(
  root: THREE.Object3D,
): { min: THREE.Vector3; max: THREE.Vector3 } | null {
  root.updateMatrixWorld(true);
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  let found = false;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (!sm.isSkinnedMesh || !sm.skeleton) return;
    for (const b of sm.skeleton.bones) {
      b.getWorldPosition(v);
      min.min(v);
      max.max(v);
      found = true;
    }
  });
  return found ? { min, max } : null;
}

/**
 * Prepares a retarget context. `srcRoot` is the loaded donor scene (skeleton +
 * bind pose), `dstRoot` is the target character template at bind pose.
 * Call once per donor/target pair, then reuse for every clip.
 */
export function createRetargetContext(
  srcRoot: THREE.Object3D,
  dstRoot: THREE.Object3D,
  pairs: RetargetBonePair[],
): RetargetContext {
  const srcBind = bindWorldOf(srcRoot);
  const dstBind = bindWorldOf(dstRoot);
  const posRatio = modelHeight(dstRoot) / modelHeight(srcRoot);

  const parentOf = (root: THREE.Object3D) => {
    const parent = new Map<THREE.Object3D, THREE.Object3D | null>();
    const depth = new Map<THREE.Object3D, number>();
    root.traverse((o) => {
      parent.set(o, o.parent);
      depth.set(o, o.parent ? (depth.get(o.parent) ?? 0) + 1 : 0);
    });
    return { parent, depth };
  };
  const srcInfo = parentOf(srcRoot);
  const dstInfo = parentOf(dstRoot);

  const srcObjects = new Map<string, THREE.Object3D>();
  srcRoot.traverse((o) => {
    if (o.name && !srcObjects.has(o.name)) srcObjects.set(o.name, o);
  });
  const dstAll: THREE.Object3D[] = [];
  dstRoot.traverse((o) => {
    dstAll.push(o);
  });

  // Src nodes that must be evaluated: every mapped bone plus all ancestors
  // (so animated world transforms propagate correctly down the chain).
  const neededSrc = new Set<THREE.Object3D>();
  for (const pair of pairs) {
    let cur = srcObjects.get(pair.src) ?? null;
    while (cur && !neededSrc.has(cur)) {
      neededSrc.add(cur);
      cur = srcInfo.parent.get(cur) ?? null;
    }
  }

  const srcByName = new Map<string, SrcNode>();
  const srcNodeByObj = new Map<THREE.Object3D, SrcNode>();
  const srcOrder: SrcNode[] = [];
  for (const obj of neededSrc) {
    const bind = srcBind.get(obj);
    if (!bind) continue;
    const node: SrcNode = {
      object: obj,
      parent: srcInfo.parent.get(obj) ?? null,
      depth: srcInfo.depth.get(obj) ?? 0,
      restPos: obj.position.clone(),
      restQuat: obj.quaternion.clone(),
      restScale: obj.scale.clone(),
      bindWorld: bind,
      quatInterp: null,
      posInterp: null,
      world: new THREE.Matrix4(),
    };
    srcByName.set(obj.name, node);
    srcNodeByObj.set(obj, node);
    srcOrder.push(node);
  }
  srcOrder.sort((a, b) => a.depth - b.depth);

  const dstByName = new Map<string, DstNode>();
  const dstNodeByObj = new Map<THREE.Object3D, DstNode>();
  const dstOrder: DstNode[] = [];
  for (const obj of dstAll) {
    const name = obj.name;
    const bind = dstBind.get(obj);
    if (!bind) continue;
    let pairIndex = -1;
    for (let i = 0; i < pairs.length; i++) {
      if (pairs[i].dst === name) {
        pairIndex = i;
        break;
      }
    }
    const node: DstNode = {
      object: obj,
      parent: dstInfo.parent.get(obj) ?? null,
      depth: dstInfo.depth.get(obj) ?? 0,
      pairIndex,
      restLocal: new THREE.Matrix4().compose(obj.position, obj.quaternion, obj.scale),
      restPos: obj.position.clone(),
      restQuat: obj.quaternion.clone(),
      restScale: obj.scale.clone(),
      bindWorld: bind,
      world: new THREE.Matrix4(),
      rtWorldQ: new THREE.Quaternion(),
      rtWorldP: new THREE.Vector3(),
      hasRtWorld: false,
    };
    if (name) dstByName.set(name, node);
    dstNodeByObj.set(obj, node);
    dstOrder.push(node);
  }
  dstOrder.sort((a, b) => a.depth - b.depth);

  return {
    pairs,
    srcByName,
    dstByName,
    srcNodeByObj,
    dstNodeByObj,
    srcOrder,
    dstOrder,
    posRatio,
  };
}

/**
 * Bakes one AnimationClip from the donor skeleton onto the target skeleton.
 * Output track names use the target node names ("Bip01 Pelvis.quaternion").
 */
export function retargetClip(ctx: RetargetContext, clip: THREE.AnimationClip): THREE.AnimationClip {
  for (const node of ctx.srcOrder) {
    node.quatInterp = null;
    node.posInterp = null;
  }
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.');
    if (dot < 0) continue;
    const nodeName = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    const node = ctx.srcByName.get(nodeName);
    if (!node) continue;
    const interp = (track as unknown as { createInterpolant(): THREE.Interpolant })
      .createInterpolant();
    if (prop === 'quaternion') node.quatInterp = interp;
    else if (prop === 'position') node.posInterp = interp;
  }

  // Resample to a uniform 30 fps grid — bounded size, smooth playback.
  const FPS = 30;
  const duration = Math.max(clip.duration, 1 / FPS);
  const frameCount = Math.max(2, Math.round(duration * FPS) + 1);
  const times = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) times[i] = Math.min(duration, i / FPS);

  const mappedDst: DstNode[] = [];
  const outQuat = new Map<string, Float32Array>();
  const outPos = new Map<string, Float32Array>();
  for (const node of ctx.dstOrder) {
    if (node.pairIndex >= 0) {
      mappedDst.push(node);
      outQuat.set(node.object.name, new Float32Array(frameCount * 4));
      if (ctx.pairs[node.pairIndex].drivePosition) {
        outPos.set(node.object.name, new Float32Array(frameCount * 3));
      }
    }
  }

  const localM = new THREE.Matrix4();
  const animPos = new THREE.Vector3();
  const animQuat = new THREE.Quaternion();
  const animScale = new THREE.Vector3();
  const deltaQ = new THREE.Quaternion();
  const prevQ = new Map<string, THREE.Quaternion>();

  for (let f = 0; f < frameCount; f++) {
    const t = times[f];

    // --- Source skeleton: animated world matrices, parents first ---
    for (const node of ctx.srcOrder) {
      if (node.quatInterp) {
        const r = node.quatInterp.evaluate(t) as unknown as ArrayLike<number>;
        animQuat.set(r[0], r[1], r[2], r[3]);
      } else {
        animQuat.copy(node.restQuat);
      }
      if (node.posInterp) {
        const r = node.posInterp.evaluate(t) as unknown as ArrayLike<number>;
        animPos.set(r[0], r[1], r[2]);
      } else {
        animPos.copy(node.restPos);
      }
      animScale.copy(node.restScale);
      localM.compose(animPos, animQuat, animScale);
      const pw = node.parent ? ctx.srcNodeByObj.get(node.parent)?.world : null;
      // neededSrc contains every ancestor of a mapped bone, so a needed
      // node's parent is either needed or outside the donor scene (identity).
      if (pw) _m2.multiplyMatrices(pw, localM);
      else _m2.copy(localM);
      node.world.copy(_m2);
    }

    // --- Per mapped pair: world-space rotation delta + pelvis offset ---
    for (const node of mappedDst) {
      const pair = ctx.pairs[node.pairIndex];
      const srcNode = ctx.srcByName.get(pair.src);
      if (!srcNode) continue;
      srcNode.world.decompose(_v, _worldQuat, _worldScale);
      _deltaQ.copy(_worldQuat).multiply(_q.copy(srcNode.bindWorld.quat).invert());
      node.rtWorldQ.copy(_deltaQ).multiply(node.bindWorld.quat);
      node.hasRtWorld = true;
      if (pair.drivePosition) {
        _desiredWorldP.set(
          node.bindWorld.pos.x + (_v.x - srcNode.bindWorld.pos.x) * ctx.posRatio,
          node.bindWorld.pos.y + (_v.y - srcNode.bindWorld.pos.y) * ctx.posRatio,
          node.bindWorld.pos.z + (_v.z - srcNode.bindWorld.pos.z) * ctx.posRatio,
        );
        node.rtWorldP.copy(_desiredWorldP);
      }
    }

    // --- Target skeleton: derive locals top-down ---
    for (const node of ctx.dstOrder) {
      const pw = node.parent ? ctx.dstNodeByObj.get(node.parent)?.world : null;
      const parentWorld = pw ?? _IDENT;
      parentWorld.decompose(_worldPos, _worldQuat, _worldScale);

      let localPos = node.restPos;
      let localQuat = node.restQuat;

      if (node.pairIndex >= 0 && node.hasRtWorld) {
        _localQ.copy(_worldQuat).invert().multiply(node.rtWorldQ);
        localQuat = _localQ;
        if (ctx.pairs[node.pairIndex].drivePosition) {
          _invParent.copy(parentWorld).invert();
          _v4.set(node.rtWorldP.x, node.rtWorldP.y, node.rtWorldP.z, 1).applyMatrix4(_invParent);
          _localP.set(_v4.x, _v4.y, _v4.z);
          localPos = _localP;
        }
      }

      localM.compose(localPos, localQuat, node.restScale);
      if (pw) _m2.multiplyMatrices(pw, localM);
      else _m2.copy(localM);
      node.world.copy(_m2);

      if (node.pairIndex >= 0) {
        const name = node.object.name;
        const arr = outQuat.get(name)!;
        const prev = prevQ.get(name);
        const dot = prev ? prev.dot(localQuat) : 1;
        const sign = dot < 0 ? -1 : 1;
        arr[f * 4] = localQuat.x * sign;
        arr[f * 4 + 1] = localQuat.y * sign;
        arr[f * 4 + 2] = localQuat.z * sign;
        arr[f * 4 + 3] = localQuat.w * sign;
        prevQ.set(
          name,
          new THREE.Quaternion(
            localQuat.x * sign,
            localQuat.y * sign,
            localQuat.z * sign,
            localQuat.w * sign,
          ),
        );
        const parr = outPos.get(name);
        if (parr) {
          parr[f * 3] = localPos.x;
          parr[f * 3 + 1] = localPos.y;
          parr[f * 3 + 2] = localPos.z;
        }
      }
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];
  for (const [name, values] of outQuat) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values));
  }
  for (const [name, values] of outPos) {
    tracks.push(new THREE.VectorKeyframeTrack(`${name}.position`, times, values));
  }
  return new THREE.AnimationClip(clip.name, duration, tracks);
}
