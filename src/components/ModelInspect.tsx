import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHARACTERS } from '../game/characters';
import { configureModelLoader, loadOptionalModel, modelPaths } from '../game/modelAssets';
import {
  attachRifleToSkeleton,
  buildSoldierActions,
  getSoldierAnimationClips,
  type SoldierActionKey,
  type SoldierRifle,
} from '../game/soldierAnims';
import {
  createWeaponRig,
  getGripTuning,
  updateWeaponRig,
  SOLDIER_IK_WEIGHTS,
  type WeaponRigState,
} from '../game/weaponRig';
import { skeletonBounds } from '../game/retarget';
import { VEHICLE_INSPECT_LINEUP } from '../game/vehicleAssets';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

interface ModelStats {
  status: 'loading' | 'ok' | 'error' | 'procedural';
  meshes: number;
  skinned: number;
  bones: number;
  textures: number;
  /** Bounding-box dimensions in model units, "LxWxH". */
  dims?: string;
}

interface InspectEntry {
  id: string;
  name: string;
  file: string;
  /** Original source filename (vechicle-models/) shown for vehicles. */
  src?: string;
  faceGroup?: 'A' | 'B' | 'C' | 'D';
  dupOf?: string;
}

const CHAR_MODELS: InspectEntry[] = CHARACTERS.filter((c) => c.file).map((c) => ({
  id: c.id,
  name: c.name,
  file: c.file!,
  faceGroup: c.faceGroup,
  dupOf: c.dupOf,
}));

/** Vehicle lineup for ?inspect=1&kind=vehicles / ?vehicles=1 — every GLB
 *  in public/models, generated from the stage-8.9 asset registry. */
const VEHICLE_MODELS: InspectEntry[] = VEHICLE_INSPECT_LINEUP.map((v) => ({
  id: v.id,
  name: v.name,
  file: v.file,
  src: v.source,
}));

function collectStats(root: THREE.Object3D): Omit<ModelStats, 'status'> {
  let meshes = 0;
  let skinned = 0;
  let bones = 0;
  const tex = new Set<THREE.Texture>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      meshes++;
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) {
        skinned++;
        bones += sm.skeleton?.bones.length ?? 0;
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        for (const v of Object.values(mat)) {
          if (v && (v as THREE.Texture).isTexture) tex.add(v as THREE.Texture);
        }
      }
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const dims = box.isEmpty()
    ? undefined
    : `${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)}`;
  return { meshes, skinned, bones, textures: tex.size, dims };
}

/**
 * Dev-only inspection mode (?inspect=1).
 * Renders every character GLB from public/models/ in a labeled lineup with
 * orbit controls, per-model load stats, and console proof lines.
 */
export function ModelInspect() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isVehicles =
    typeof window !== 'undefined' &&
    (() => {
      const q = new URLSearchParams(window.location.search);
      return q.get('kind') === 'vehicles' || q.has('vehicles');
    })();
  const MODELS = isVehicles ? VEHICLE_MODELS : CHAR_MODELS;
  const SPACING = isVehicles ? 4.6 : 2.6;
  const [stats, setStats] = useState<Record<string, ModelStats>>({});
  const [focus, setFocus] = useState(0);
  const [view, setView] = useState<'overview' | 'front' | 'side' | 'rear' | 'top' | 'face'>('overview');
  const [anim, setAnim] = useState<SoldierActionKey | 'none'>('idle');
  const [paused, setPaused] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [showMarkers, setShowMarkers] = useState(false);
  const animRef = useRef(anim);
  animRef.current = anim;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const mixersRef = useRef<
    {
      mixer: THREE.AnimationMixer;
      actions: Map<SoldierActionKey, THREE.AnimationAction>;
      apply: () => void;
      overlayKey: SoldierActionKey | null;
      overlayTimer: number;
      weapon: WeaponRigState | null;
      markers: THREE.Group | null;
    }[]
  >([]);
  const skelHelpersRef = useRef<THREE.SkeletonHelper[]>([]);
  const apiRef = useRef<{
    positions: THREE.Vector3[];
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
  } | null>(null);

  // Build scene + load all models once.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    configureModelLoader(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0e13);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;

    scene.add(new THREE.HemisphereLight(0xbdd0e8, 0x2a2620, 0.8));
    const key = new THREE.DirectionalLight(0xfff2dd, 2.2);
    key.position.set(6, 10, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const cam = key.shadow.camera;
    cam.left = -30; cam.right = 30; cam.top = 15; cam.bottom = -15;
    scene.add(key);

    const grid = new THREE.GridHelper(MODELS.length * SPACING + 8, 40, 0x334155, 0x1e293b);
    scene.add(grid);

    const lineup = new THREE.Group();
    scene.add(lineup);
    const positions: THREE.Vector3[] = [];
    const wrapById = new Map<string, THREE.Object3D>();

    // Shared Bip01 clip set (Quaternius UAL retarget + vinish donor).
    // Vehicles have no skeleton — skip the donor entirely for that lineup.
    const donorReady = isVehicles ? Promise.resolve<THREE.AnimationClip[]>([]) : getSoldierAnimationClips();

    MODELS.forEach((def, i) => {
      const x = (i - (MODELS.length - 1) / 2) * SPACING;
      positions.push(new THREE.Vector3(x, 0, 0));
      // Label sprite
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 96;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = 'rgba(10,14,20,0.85)';
      ctx.fillRect(0, 0, 512, 96);
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 508, 92);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 34px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(def.name.toUpperCase(), 256, 42);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '22px monospace';
      ctx.fillText(def.src ?? def.file!, 256, 76);
      const tex = new THREE.CanvasTexture(cv);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      spr.scale.set(2.4, 0.45, 1);
      spr.position.set(x, 2.15, 0);
      lineup.add(spr);

      const wrap = new THREE.Group();
      wrap.position.set(x, 0, 0);
      lineup.add(wrap);
      wrapById.set(def.id, wrap);
      void loadOptionalModel(modelPaths(def.file)).then((tpl) => {
        if (!tpl) {
          setStats((s) => ({ ...s, [def.id]: { status: 'error', meshes: 0, skinned: 0, bones: 0, textures: 0 } }));
          console.warn(`[inspect] ${modelPaths(def.file!)[0] ?? def.file} -> FAILED`);
          return;
        }
        const st = collectStats(tpl);
        console.log(
          `[inspect] ${modelPaths(def.file!)[0] ?? def.file} -> OK ` +
            `meshes=${st.meshes} skinned=${st.skinned} bones=${st.bones} textures=${st.textures}`,
        );
        setStats((s) => ({ ...s, [def.id]: { status: 'ok', ...st } }));
        const clone = skeletonClone(tpl);
        const box = new THREE.Box3().setFromObject(clone);
        const size = box.getSize(new THREE.Vector3());
        if (isVehicles) {
          // Uniform footprint: longest horizontal edge -> ~3.4 m, grounded.
          const footprint = Math.max(size.x, size.z);
          if (footprint > 0.001) {
            clone.scale.setScalar(3.4 / footprint);
            const b2 = new THREE.Box3().setFromObject(clone);
            clone.position.set(
              -(b2.min.x + b2.max.x) / 2,
              -b2.min.y,
              -(b2.min.z + b2.max.z) / 2,
            );
          }
        } else {
          // Skinned soldiers: joint spread is the true height (mesh bbox lies).
          clone.updateMatrixWorld(true);
          const bounds = skeletonBounds(clone);
          const b0 = bounds
            ? new THREE.Box3(bounds.min, bounds.max)
            : new THREE.Box3().setFromObject(clone);
          const size0 = b0.getSize(new THREE.Vector3());
          if (size0.y > 0.001) {
            clone.scale.setScalar(1.8 / size0.y);
            clone.updateMatrixWorld(true);
            const b2 = skeletonBounds(clone) ?? (() => {
              const b = new THREE.Box3().setFromObject(clone);
              return { min: b.min, max: b.max };
            })();
            clone.position.set(
              -(b2.min.x + b2.max.x) / 2,
              -b2.min.y,
              -(b2.min.z + b2.max.z) / 2,
            );
          }
        }
        clone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.castShadow = true;
        });
        wrap.add(clone);
        let rifle: SoldierRifle | null = null;
        if (!isVehicles) {
          rifle = attachRifleToSkeleton(clone, getGripTuning(def.id).anchorPos);
          const skel = new THREE.SkeletonHelper(clone);
          skel.visible = false;
          wrap.add(skel);
          skelHelpersRef.current.push(skel);
        }
        void donorReady.then((clips) => {
          if (!clips.length) return;
          const built = buildSoldierActions(clone, clips);
          if (!built) return;
          const { mixer, actions } = built;
          const weapon = rifle ? createWeaponRig(clone, rifle, getGripTuning(def.id)) : null;
          // IK/weapon markers riding the rifle: foregrip (green), mag well
          // (orange), muzzle (blue). Toggled by the markers debug option.
          let markers: THREE.Group | null = null;
          if (rifle) {
            markers = new THREE.Group();
            markers.name = 'ik_markers';
            markers.visible = false;
            const mk = (x: number, y: number, z: number, c: number) => {
              const s = new THREE.Mesh(
                new THREE.SphereGeometry(0.018, 8, 8),
                new THREE.MeshBasicMaterial({ color: c, depthTest: false }),
              );
              s.position.set(x, y, z);
              markers!.add(s);
            };
            mk(0, 0.05, 0.39, 0x22ff88); // foregrip (left-hand IK target)
            mk(0, -0.02, 0.11, 0xff8833); // mag well (reload path)
            mk(0, 0.032, 0.75, 0x4488ff); // muzzle
            rifle.aimPivot.add(markers);
          }
          const rec = {
            mixer,
            actions,
            weapon,
            markers,
            overlayKey: null as SoldierActionKey | null,
            overlayTimer: 0,
            apply: () => {
              const want = animRef.current;
              if (want === 'none') {
                for (const [, a] of actions) a.fadeOut(0.25);
                return;
              }
              const ONE_SHOT = new Set<SoldierActionKey>(['shoot', 'reload', 'hit', 'jump']);
              if (ONE_SHOT.has(want)) {
                // Play the one-shot, then settle back to idle.
                const shot = actions.get(want);
                const base = actions.get('idle') ?? actions.values().next().value;
                if (shot && shot !== base) {
                  for (const [, a] of actions) {
                    if (a !== shot) a.fadeOut(0.12);
                  }
                  shot.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.08).play();
                  rec.overlayKey = want;
                  rec.overlayTimer = shot.getClip().duration;
                  if (want === 'shoot' && rec.weapon) rec.weapon.recoil = 1;
                }
                return;
              }
              for (const [k, a] of actions) {
                if (k === want) a.reset().fadeIn(0.25).play();
                else a.fadeOut(0.25);
              }
            },
          };
          mixersRef.current.push(rec);
          rec.apply();
        });
      });
    });

    apiRef.current = { positions, camera, controls };
    // Debug/testing hook: lets automated checks inspect live mixers/bones.
    (window as unknown as { __sgInspect?: unknown }).__sgInspect = {
      mixers: mixersRef.current,
      wraps: wrapById,
      animRef,
    };
    const resize = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const clock = new THREE.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = clock.getDelta();
      if (!pausedRef.current) {
        for (const r of mixersRef.current) {
          r.mixer.update(dt);
          if (r.overlayTimer > 0) {
            r.overlayTimer -= dt;
            if (r.overlayTimer <= 0) {
              const ov = r.overlayKey ? r.actions.get(r.overlayKey) : null;
              if (ov) ov.fadeOut(0.15);
              r.overlayKey = null;
              const base = r.actions.get('idle') ?? r.actions.values().next().value;
              if (base) base.reset().fadeIn(0.18).play();
            }
          }
          // Weapon constraint: same pipeline as gameplay (IK + aim + recoil).
          if (r.weapon) {
            const ONE_SHOT = new Set<SoldierActionKey>(['shoot', 'reload', 'hit', 'jump']);
            const want = animRef.current;
            const overlayActive = r.overlayKey !== null && r.overlayTimer > 0;
            const baseKey =
              want === 'none' ? 'idle'
              : ONE_SHOT.has(want as SoldierActionKey) && !overlayActive ? 'idle'
              : (want as SoldierActionKey);
            const activeKey = overlayActive ? r.overlayKey! : baseKey;
            const reloadClip = r.actions.get('reload')?.getClip();
            const reloadT =
              r.overlayKey === 'reload' && reloadClip && reloadClip.duration > 0
                ? 1 - r.overlayTimer / reloadClip.duration
                : -1;
            updateWeaponRig(r.weapon, {
              aim: baseKey === 'aim' || activeKey === 'aim',
              aimTarget: null,
              ik: SOLDIER_IK_WEIGHTS[activeKey] ?? 1,
              reloadT,
              dt,
            });
          }
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry?.dispose?.();
        const s = o as THREE.Sprite;
        if (s.isSprite) {
          s.material.map?.dispose();
          s.material.dispose();
        }
      });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      mixersRef.current = [];
      apiRef.current = null;
    };
  }, []);

  // Re-apply animation selection whenever it changes.
  useEffect(() => {
    for (const r of mixersRef.current) r.apply();
  }, [anim]);

  // Debug toggles: skeleton helpers + weapon/IK markers.
  useEffect(() => {
    for (const h of skelHelpersRef.current) h.visible = showSkeleton;
    for (const r of mixersRef.current) if (r.markers) r.markers.visible = showMarkers;
  }, [showSkeleton, showMarkers, stats]);

  // Camera presets.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const p = api.positions[focus] ?? new THREE.Vector3();
    const dir =
      view === 'front' ? new THREE.Vector3(0, 0.4, 1) :
      view === 'side' ? new THREE.Vector3(1, 0.4, 0) :
      view === 'rear' ? new THREE.Vector3(0, 0.4, -1) :
      view === 'top' ? new THREE.Vector3(0.001, 1, 0.001) :
      new THREE.Vector3(0.4, 0.45, 1);
    if (view === 'overview') {
      api.camera.position.set(0, MODELS.length * 0.55, MODELS.length * SPACING * 0.62);
      api.controls.target.set(0, 0.9, 0);
    } else if (view === 'top') {
      api.camera.position.set(p.x, 4.2, p.z + 0.01);
      api.controls.target.copy(p).setY(0.4);
    } else if (view === 'face') {
      // Close-up on the head (~1.55 m up a 1.8 m model).
      api.camera.position.set(p.x + 0.15, 1.62, p.z + 0.85);
      api.controls.target.set(p.x, 1.52, p.z);
    } else {
      api.camera.position.copy(p).addScaledVector(dir.normalize(), 3.4);
      api.camera.position.y = 1.5;
      api.controls.target.copy(p).setY(0.95);
    }
    api.controls.update();
  }, [focus, view]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0b0e13] font-mono text-stone-200 flex">
      <canvas ref={canvasRef} className="flex-1 h-full" />
      <div className="w-[300px] shrink-0 border-l border-stone-800 bg-[#0d1117] overflow-y-auto p-3">
        <div className="text-[12px] font-bold tracking-[0.22em] uppercase text-amber-400 mb-1">
          Model Inspection
        </div>
        <div className="text-[9px] tracking-[0.16em] uppercase text-stone-500 mb-1">
          {isVehicles ? '?vehicles=1' : '?inspect=1'} · {MODELS.length} GLBs · drag to orbit
        </div>
        <div className="text-[9px] tracking-[0.1em] text-stone-500 mb-3 leading-relaxed">
          {isVehicles
            ? 'Downloaded vehicle GLBs with embedded textures — verify colors, wheels and proportions.'
            : <>Verified: only <span className="text-amber-400">4 distinct faces</span> exist in
            the source files (groups A–D). Export variants share identical mesh + textures.</>}
        </div>
        <div className="flex gap-1 mb-1.5">
          {(isVehicles
            ? ['overview', 'front', 'side', 'rear', 'top']
            : ['overview', 'front', 'side', 'rear', 'face']
          ).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v as typeof view)}
              className={`flex-1 py-1.5 rounded border text-[9px] tracking-[0.18em] uppercase cursor-pointer ${
                view === v
                  ? 'border-amber-500/80 bg-[#1e2839] text-amber-300'
                  : 'border-stone-800 text-stone-400 hover:border-stone-600'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
        {!isVehicles && (
        <div className="flex flex-wrap gap-1 mb-1.5">
          {(
            [
              'idle', 'walk', 'run', 'sprint', 'aim', 'crouchIdle', 'crouchMove',
              'shoot', 'reload', 'hit', 'death', 'jump', 'none',
            ] as const
          ).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAnim(a)}
              className={`flex-1 py-1.5 rounded border text-[9px] tracking-[0.18em] uppercase cursor-pointer ${
                anim === a
                  ? 'border-sky-500/80 bg-[#16202e] text-sky-300'
                  : 'border-stone-800 text-stone-400 hover:border-stone-600'
              }`}
            >
              {a === 'none' ? 't-pose' : a}
            </button>
          ))}
        </div>
        )}
        {!isVehicles && (
          <div className="flex flex-wrap gap-1 mb-3">
            {(
              [
                ['pause', paused, setPaused],
                ['skeleton', showSkeleton, setShowSkeleton],
                ['ik markers', showMarkers, setShowMarkers],
              ] as const
            ).map(([label, on, set]) => (
              <button
                key={label}
                type="button"
                onClick={() => set(!on)}
                className={`flex-1 py-1.5 rounded border text-[9px] tracking-[0.18em] uppercase cursor-pointer ${
                  on
                    ? 'border-emerald-500/80 bg-[#14251c] text-emerald-300'
                    : 'border-stone-800 text-stone-400 hover:border-stone-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="space-y-1.5">
          {MODELS.map((def, i) => {
            const st = stats[def.id];
            return (
              <button
                key={def.id}
                type="button"
                onClick={() => { setFocus(i); setView('front'); }}
                className={`w-full text-left rounded-md border px-2.5 py-2 transition-colors cursor-pointer ${
                  i === focus
                    ? 'border-amber-500/70 bg-[#1e2839]'
                    : 'border-stone-800 bg-[#11161f]/70 hover:border-stone-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold tracking-wide uppercase text-stone-100">
                    {def.name}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {def.faceGroup && (
                      <span className="text-[8px] tracking-widest text-sky-400">
                        face {def.faceGroup}
                      </span>
                    )}
                    {def.dupOf && <span className="text-[8px] tracking-widest text-stone-600">dup</span>}
                    <span className={`text-[9px] tracking-widest uppercase ${
                      st?.status === 'ok' ? 'text-emerald-400' : st?.status === 'error' ? 'text-red-400' : 'text-stone-500'
                    }`}>
                      {st?.status ?? 'loading'}
                    </span>
                  </span>
                </div>
                <div className="text-[8.5px] tracking-[0.12em] uppercase text-stone-500 truncate">
                  {isVehicles ? `${def.src ?? def.file} → ${def.file}` : def.file}
                </div>
                {st?.status === 'ok' && (
                  <div className="text-[8.5px] tracking-[0.1em] text-stone-400 mt-0.5 tabular-nums">
                    meshes {st.meshes} · mats/tex {st.textures}
                    {st.dims ? ` · ${st.dims}` : ''}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
