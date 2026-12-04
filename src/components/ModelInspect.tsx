import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHARACTERS, BIP01_NODE_MAP } from '../game/characters';
import { loadOptionalModel, modelPaths, retargetAnimationClip } from '../game/modelAssets';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

interface ModelStats {
  status: 'loading' | 'ok' | 'error' | 'procedural';
  meshes: number;
  skinned: number;
  bones: number;
  textures: number;
}

interface InspectEntry {
  id: string;
  name: string;
  file: string;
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

/** Vehicle lineup for ?inspect=1&kind=vehicles — every GLB in public/models. */
const vehFam = (id: string, label: string, files: string[]): InspectEntry[] =>
  files.map((file, i) => ({
    id: `${id}-${i}`,
    name: `${label}${i === 0 ? '' : ` · ${i}`}`,
    file,
  }));

const VEHICLE_MODELS: InspectEntry[] = [
  ...vehFam('tank', 'Battle Tank', ['tank.glb']),
  ...vehFam('apc', 'APC 8x8', ['apc.glb']),
  ...vehFam('mrap', 'MRAP 4x4', ['mrap-4x4.glb']),
  ...vehFam('cargo', 'Cargo Truck 6x6', ['cargo-truck-6x6.glb']),
  ...vehFam('car-suv', 'Car Kit SUV', [
    'car-suv.glb', 'car-kit-suv-custom.glb', 'car-kit-suv-custom-1.glb',
    'car-kit-suv-custom-2.glb', 'car-kit-suv-custom-3.glb', 'car-kit-suv-custom-4.glb',
    'car-kit-suv-custom-5.glb', 'car-kit-suv-custom-6.glb', 'car-kit-suv-custom-7.glb',
  ]),
  ...vehFam('car-police', 'Car Kit Police', ['car-police.glb']),
  ...vehFam('car-sport', 'Car Kit Sedan Sport', [
    'car-sport.glb', 'car-kit-sedan-sports-custom.glb', 'car-kit-sedan-sports-custom-1.glb',
    'car-kit-sedan-sports-custom-2.glb', 'car-kit-sedan-sports-custom-3.glb',
    'car-kit-sedan-sports-custom-4.glb', 'car-kit-sedan-sports-custom-6.glb',
    'car-kit-sedan-sports-custom-7.glb', 'car-kit-sedan-sports-custom-8.glb',
  ]),
  ...vehFam('car-firetruck', 'Car Kit Firetruck', ['car-firetruck.glb']),
  ...vehFam('car-race', 'Car Kit Race Future', [
    'car-race.glb', 'car-kit-race-future-custom.glb', 'car-kit-race-future-custom-1.glb',
    'car-kit-race-future-custom-2.glb', 'car-kit-race-future-custom-3.glb',
    'car-kit-race-future-custom-4.glb', 'car-kit-race-future-custom-5.glb',
    'car-kit-race-future-custom-6.glb', 'car-kit-race-future-custom-7.glb',
    'car-kit-race-future-custom-8.glb', 'car-kit-race-future-custom-9.glb',
  ]),
  ...vehFam('bike-carbon', 'Carbon Racing Bike', [
    'bikes-carbon-racing-bike.glb', 'bikes-carbon-racing-bike-custom.glb',
    'bikes-carbon-racing-bike-custom-1.glb', 'bikes-carbon-racing-bike-custom-2.glb',
    'bikes-carbon-racing-bike-custom-3.glb', 'bikes-carbon-racing-bike-custom-4.glb',
    'bikes-carbon-racing-bike-custom-5.glb', 'bikes-carbon-racing-bike-custom-6.glb',
    'bikes-carbon-racing-bike-custom-7.glb',
  ]),
  ...vehFam('bike-motor', 'Cyberpunk Motorbike', [
    'bike-motor.glb', 'bikes-cyberpunk-motorbike-custom.glb', 'bikes-cyberpunk-motorbike-custom-2.glb',
    'bikes-cyberpunk-motorbike-custom-3.glb', 'bikes-cyberpunk-motorbike-custom-4.glb',
    'bikes-cyberpunk-motorbike-custom-5.glb', 'bikes-cyberpunk-motorbike-custom-6.glb',
    'bikes-cyberpunk-motorbike-custom-7.glb', 'bikes-cyberpunk-motorbike-custom-8.glb',
    'bikes-cyberpunk-motorbike-custom-9.glb', 'bikes-cyberpunk-motorbike-custom-10.glb',
  ]),
  ...vehFam('bike-city', 'Urban Bicycle', [
    'bike-city.glb', 'bikes-urban-bicycle-custom.glb', 'bikes-urban-bicycle-custom-1.glb',
    'bikes-urban-bicycle-custom-2.glb', 'bikes-urban-bicycle-custom-3.glb',
    'bikes-urban-bicycle-custom-4.glb', 'bikes-urban-bicycle-custom-5.glb',
    'bikes-urban-bicycle-custom-6.glb',
  ]),
];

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
  return { meshes, skinned, bones, textures: tex.size };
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
    new URLSearchParams(window.location.search).get('kind') === 'vehicles';
  const MODELS = isVehicles ? VEHICLE_MODELS : CHAR_MODELS;
  const SPACING = isVehicles ? 4.6 : 2.6;
  const [stats, setStats] = useState<Record<string, ModelStats>>({});
  const [focus, setFocus] = useState(0);
  const [view, setView] = useState<'overview' | 'front' | 'side' | 'rear' | 'face'>('overview');
  const [anim, setAnim] = useState<'idle' | 'walk' | 'run' | 'none'>('idle');
  const animRef = useRef(anim);
  animRef.current = anim;
  const mixersRef = useRef<
    { mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; apply: () => void }[]
  >([]);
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

    // Retargeted donor clips (vinish 17-bone -> Bip01) shared by all models.
    // Vehicles have no skeleton — skip the donor entirely for that lineup.
    const donorReady = isVehicles
      ? Promise.resolve<THREE.AnimationClip[]>([])
      : loadOptionalModel(modelPaths('soldier_anims.glb')).then((m) => {
          const clips = (m?.userData.animations as THREE.AnimationClip[] | undefined) ?? [];
          const retargeted = clips.map((c) => retargetAnimationClip(c, BIP01_NODE_MAP));
          console.log(
            `[inspect] donor clips: ${
              retargeted.map((c) => `${c.name}(${c.tracks.length}t)`).join(', ') || 'NONE'
            }`,
          );
          return retargeted;
        });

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
      ctx.fillText(def.file!, 256, 76);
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
        } else if (size.y > 0.001) {
          clone.scale.setScalar(1.8 / size.y);
          const b2 = new THREE.Box3().setFromObject(clone);
          clone.position.set(
            -(b2.min.x + b2.max.x) / 2,
            -b2.min.y,
            -(b2.min.z + b2.max.z) / 2,
          );
        }
        clone.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.castShadow = true;
        });
        wrap.add(clone);
        void donorReady.then((clips) => {
          if (!clips.length) return;
          const mixer = new THREE.AnimationMixer(clone);
          const actions = new Map<string, THREE.AnimationAction>();
          const wanted: Array<[string, RegExp]> = [
            ['idle', /idle/i],
            ['walk', /walk/i],
            ['run', /run|sprint/i],
          ];
          for (const c of clips) {
            for (const [k, re] of wanted) {
              if (!actions.has(k) && re.test(c.name)) actions.set(k, mixer.clipAction(c));
            }
          }
          if (!actions.size) return;
          const rec = {
            mixer,
            actions,
            apply: () => {
              const want = animRef.current;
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
      for (const r of mixersRef.current) r.mixer.update(dt);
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

  // Camera presets.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const p = api.positions[focus] ?? new THREE.Vector3();
    const dir =
      view === 'front' ? new THREE.Vector3(0, 0.4, 1) :
      view === 'side' ? new THREE.Vector3(1, 0.4, 0) :
      view === 'rear' ? new THREE.Vector3(0, 0.4, -1) :
      new THREE.Vector3(0.4, 0.45, 1);
    if (view === 'overview') {
      api.camera.position.set(0, MODELS.length * 0.55, MODELS.length * SPACING * 0.62);
      api.controls.target.set(0, 0.9, 0);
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
          ?inspect=1{isVehicles ? '&kind=vehicles' : ''} · {MODELS.length} GLBs · drag to orbit
        </div>
        <div className="text-[9px] tracking-[0.1em] text-stone-500 mb-3 leading-relaxed">
          {isVehicles
            ? 'Downloaded vehicle GLBs with embedded textures — verify colors, wheels and proportions.'
            : <>Verified: only <span className="text-amber-400">4 distinct faces</span> exist in
            the source files (groups A–D). Export variants share identical mesh + textures.</>}
        </div>
        <div className="flex gap-1 mb-1.5">
          {(['overview', 'front', 'side', 'rear', 'face'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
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
        <div className="flex gap-1 mb-3">
          {(['idle', 'walk', 'run', 'none'] as const).map((a) => (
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
                  {def.file}
                </div>
                {st?.status === 'ok' && (
                  <div className="text-[8.5px] tracking-[0.1em] text-stone-400 mt-0.5 tabular-nums">
                    meshes {st.meshes} · skinned {st.skinned} · bones {st.bones} · tex {st.textures}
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
