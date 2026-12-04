import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CHARACTERS, getCharacter, spawnCharacterModel, setSelectedCharacterId } from '../game/characters';
import { X, ChevronLeft, ChevronRight, Check } from 'lucide-react';

interface CharacterSelectProps {
  open: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

/**
 * Military character selection screen.
 * Renders the actual GLB in a small dedicated WebGL canvas (turntable +
 * drag rotate). The renderer is created on open and disposed on close, so
 * preview mixers/renderers never run while the selector is hidden.
 */
export function CharacterSelect({ open, selectedId, onSelect, onClose }: CharacterSelectProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    turntable: THREE.Group;
    model: THREE.Object3D | null;
    raf: number;
    dragYaw: number;
    autoSpin: number;
    spinning: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [index, setIndex] = useState(() => Math.max(0, CHARACTERS.findIndex((c) => c.id === selectedId)));

  const selected = CHARACTERS[index];

  // Keep carousel position in sync with the persisted selection.
  useEffect(() => {
    const i = CHARACTERS.findIndex((c) => c.id === selectedId);
    if (i >= 0) setIndex(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Build / tear down the preview renderer.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 1.35, 3.4);
    camera.lookAt(0, 0.95, 0);
    const key = new THREE.DirectionalLight(0xfff2dd, 2.4);
    key.position.set(2.5, 4, 3);
    const rim = new THREE.DirectionalLight(0x88aaff, 1.1);
    rim.position.set(-3, 2.5, -2.5);
    scene.add(key, rim, new THREE.HemisphereLight(0xbdd0e8, 0x2a2620, 0.9));
    const turntable = new THREE.Group();
    scene.add(turntable);
    const state = {
      renderer,
      scene,
      camera,
      turntable,
      model: null as THREE.Object3D | null,
      raf: 0,
      dragYaw: 0,
      autoSpin: 0,
      spinning: true,
    };
    previewRef.current = state;

    const resize = () => {
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 380;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const loop = () => {
      state.raf = requestAnimationFrame(loop);
      if (state.spinning) state.autoSpin += 0.006;
      turntable.rotation.y = state.dragYaw + state.autoSpin;
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(state.raf);
      ro.disconnect();
      if (state.model) {
        state.model.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.geometry?.dispose?.();
        });
        turntable.remove(state.model);
      }
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      previewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Load the selected character into the preview.
  useEffect(() => {
    const pv = previewRef.current;
    if (!open || !pv) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    const def = getCharacter(selected.id);
    if (pv.model) {
      pv.turntable.remove(pv.model);
      pv.model = null;
    }
    if (!def.file) {
      setLoading(false);
      return;
    }
    void spawnCharacterModel(def, 1.8).then((obj) => {
      if (cancelled) return;
      setLoading(false);
      if (!obj) {
        setLoadError(true);
        return;
      }
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
      pv.turntable.add(obj);
      pv.model = obj;
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selected.id]);

  if (!open) return null;

  const pick = (i: number) => {
    const n = (i + CHARACTERS.length) % CHARACTERS.length;
    setIndex(n);
    onSelect(CHARACTERS[n].id);
    setSelectedCharacterId(CHARACTERS[n].id);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const pv = previewRef.current;
    if (!pv) return;
    pv.spinning = false;
    const startX = e.clientX;
    const startYaw = pv.dragYaw;
    const move = (ev: PointerEvent) => {
      pv.dragYaw = startYaw + (ev.clientX - startX) * 0.012;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      pv.spinning = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm font-mono"
      onClick={onClose}
    >
      <div
        className="relative w-[min(92vw,860px)] max-h-[88vh] overflow-hidden rounded-lg border border-stone-700/70 bg-[#0d1117]/95 shadow-[0_24px_70px_rgba(0,0,0,0.7)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-stone-800">
          <div>
            <div className="text-[13px] font-bold tracking-[0.22em] uppercase text-stone-100">
              Character Selection
            </div>
            <div className="text-[9px] tracking-[0.2em] uppercase text-stone-500 mt-0.5">
              {CHARACTERS.length} operators · drag to rotate
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-md border border-stone-700 text-stone-400 hover:text-stone-100 hover:border-amber-500/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row">
          {/* 3D preview */}
          <div className="relative w-full sm:w-[46%] h-[300px] sm:h-[460px] bg-[radial-gradient(ellipse_at_50%_80%,rgba(245,158,11,0.07),transparent_65%)]">
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
              onPointerDown={onPointerDown}
            />
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.3em] uppercase text-stone-400">
                Loading model…
              </div>
            )}
            {loadError && !loading && (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] tracking-[0.2em] uppercase text-amber-400 px-6 text-center">
                Model failed to load — procedural fallback will be used
              </div>
            )}
            <div className="absolute bottom-3 left-0 right-0 text-center text-[9px] tracking-[0.24em] uppercase text-stone-500">
              {selected.name} · {selected.id.toUpperCase()}
            </div>
          </div>

          {/* Roster */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar border-t sm:border-t-0 sm:border-l border-stone-800 p-4">
            <div className="grid grid-cols-2 gap-1.5 mb-4">
              {CHARACTERS.map((c, i) => {
                const active = c.id === selected.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pick(i)}
                    className={`relative text-left rounded-md border px-2.5 py-2 transition-all cursor-pointer ${
                      active
                        ? 'border-amber-500/80 bg-[#1e2839] text-stone-100'
                        : 'border-stone-800 bg-[#11161f]/70 text-stone-400 hover:border-stone-600 hover:text-stone-200'
                    }`}
                  >
                    {active && (
                      <Check className="absolute top-1.5 right-1.5 w-3 h-3 text-amber-400" />
                    )}
                    <div className="text-[10.5px] font-bold tracking-wide uppercase truncate">
                      {c.name}
                    </div>
                    <div className="text-[8.5px] tracking-[0.14em] uppercase text-stone-500 truncate">
                      {c.file ?? 'procedural'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-md border border-stone-800 bg-[#11161f]/70 p-3 mb-4">
              <div className="text-[11px] font-bold tracking-[0.18em] uppercase text-stone-200">
                {selected.name}
              </div>
              <div className="text-[10px] text-stone-400 mt-1 leading-relaxed">{selected.desc}</div>
              <div className="mt-2 text-[9px] tracking-[0.16em] uppercase text-stone-500">
                Animations: shared tactical set (idle / move / combat)
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => pick(index - 1)}
                className="flex-1 py-2 rounded-md border border-stone-700 text-stone-300 text-[10px] tracking-[0.2em] uppercase hover:border-amber-500/60 hover:text-amber-300 cursor-pointer flex items-center justify-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCharacterId(selected.id);
                  onSelect(selected.id);
                  onClose();
                }}
                className="flex-[2] py-2 rounded-md bg-gradient-to-b from-amber-500 to-amber-700 text-stone-950 text-[11px] font-bold tracking-[0.22em] uppercase hover:from-amber-400 hover:to-amber-600 cursor-pointer"
              >
                Confirm Operator
              </button>
              <button
                type="button"
                onClick={() => pick(index + 1)}
                className="flex-1 py-2 rounded-md border border-stone-700 text-stone-300 text-[10px] tracking-[0.2em] uppercase hover:border-amber-500/60 hover:text-amber-300 cursor-pointer flex items-center justify-center gap-1"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
