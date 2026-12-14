import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  ENEMY_SPECS,
  MAP_LIGHTING_PROFILES,
  MAP_SPECS,
  MAX_LEVEL,
  WAVES_PER_LEVEL,
  computeDirectionalDamageAngle,
  computeExplosionSplashDamage,
  getLevelConfig,
  getMissionThreatWave,
  getRadiationIntensityAt,
  getSurfaceFloorHeight,
  getZoneAt,
} from './rules';
import { SoundEngine } from './Audio';
import { World } from './World';
import type { DrivableVehicle, FragDetonationEvent, PropDamageOutcome } from './World';
import { Player } from './Player';
import { Weapons } from './Weapons';
import { Enemies } from './Enemies';
import { VehicleController } from './Vehicle';
import { RemoteOperators, StrikeChannel } from './multiplayer';
import { MissionDirector, getMission, getMissionRetryCheckpoint, recordMissionResult, tryMissionSpawn } from './mission';
import { configureModelLoader, getLoadedModelCount } from './modelAssets';
import { getSelectedCharacterId } from './characters';
import type { MpEvent, MpPeerInfo, MpPose } from './multiplayer';
import type {
  GamePhase,
  GameSettings,
  HudRadarBlip,
  HudObjectiveBlip,
  HudSnapshot,
  KillFeedEntry,
  MapId,
  MultiplayerPeer,
  ScoreEntry,
  WeaponId,
} from './types';

const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.22 },
    uGrain: { value: 0.012 },
    uCA: { value: 0.0006 },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.06 },
    uTint: { value: new THREE.Vector3(1.03, 1.0, 0.97) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uCA;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uTint;
    varying vec2 vUv;

    void main() {
      vec2 c = vUv - 0.5;
      float d2 = dot(c, c);

      // Radial chromatic aberration, stronger at frame edges.
      float ca = uCA * d2 * 4.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + c * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - c * ca).b;

      // Saturation + contrast grade.
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      col *= uTint;

      // Cinematic vignette.
      float vig = smoothstep(0.85, 0.28, d2 * 2.4);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Animated film grain (subtle, time-varying).
      float g = fract(sin(dot(vUv * vec2(1731.7, 991.3) + uTime * 61.7,
        vec2(12.9898, 78.233))) * 43758.5453);
      col += (g - 0.5) * uGrain * (0.6 + 0.4 * sin(uTime * 13.7));

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class Engine {
  public readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private environmentTexture: THREE.Texture | null = null;

  private readonly sound: SoundEngine;
  private readonly world: World;
  /** Public so virtual (touch) controls can inject input on mobile devices. */
  public readonly player: Player;
  private readonly weapons: Weapons;
  private readonly enemies: Enemies;

  private phase: GamePhase = 'title';
  private settings: GameSettings;
  private wave = 1;
  private waveInLevel = 1;
  private vehicle: VehicleController | null = null;
  private nearVehicle: DrivableVehicle | null = null;
  private radiationIntensity = 0;
  private radiationDps = 0;
  private radiationLabel = '';
  private geigerTimer = 0;
  private radiationPulseTimer = 0;
  private mpChannel: StrikeChannel | null = null;
  private remoteOps: RemoteOperators | null = null;
  private mpPoseTimer = 0;
  private mpScoreTimer = 0;
  private mpEventTimer = 0;
  private mpLastShotEventAt = 0;
  private mpPeers: MpPeerInfo[] = [];
  private mpUnsubs: Array<() => void> = [];
  private mpScores = new Map<string, { kills: number; deaths: number }>();
  private mpDeaths = 0;
  private mpDownNotified = new Set<string>();
  private readonly botPhase = new Map<string, number>();
  private waveClearDelay = 0;
  private waveBannerTimer = 0;
  private waveClearBannerTimer = 0;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private killFeed: KillFeedEntry[] = [];
  private nextKillId = 1;

  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private hitmarkerTimer = 0;
  private hitmarkerCrit = false;
  private hitmarkerKill = false;
  private damageFlash = 0;
  private heartbeatTimer = 0;
  private damageIndicators: Array<{ id: number; angleRad: number; life: number }> = [];
  private nextDamageId = 1;
  private readonly _playerFwdXZ = { x: 0, z: -1 };
  private defeatBeatTimer = 0;
  private isDefeatPending = false;
  /** Operation Blackout campaign director (null in wave-ops mode). */
  private mission: MissionDirector | null = null;
  private missionResult: { name: string; stars: number; timeSec: number; accuracy: number } | null = null;
  private missionCheckpoint = 0;
  private missionCheckpointId: string | null = null;
  private lastMissionIndex = 0;
  private missionSpawnRetryAt = 0;
  private missionInteractionAvailable = false;
  private pendingMissionDeaths: Array<{ id: string; group: string }> = [];

  private missionCanInteractNow(): boolean {
    return Boolean(this.mission?.currentObjective?.kind === 'interact' && this.mission.isEncounterReady && this.enemies.getAliveCount() === 0);
  }

  private frameId = 0;
  private isDisposed = false;
  private frameCallbackPending = false;
  private frameCallbackCount = 0;
  private rafCallbackCount = 0;
  private scheduleOverlapCount = 0;
  private lastFrameTimestamp = 0;
  private lastFrameRawDelta = 0;
  private lastFrameUsedDelta = 0;
  private averageFrameTimeMs = 0;
  private lastEngineUpdateTimestamp = 0;
  private lastEngineUpdateDelta = 0;
  private playingStateUpdateCount = 0;
  private enemyUpdateCount = 0;
  private lastUpdateCpuMs = 0;
  private lastRendererCpuMs = 0;
  private lastPostProcessCpuMs = 0;
  private composerPassCpuMs: Record<string, number> = {};
  private lastRuntimeError: string | null = null;
  private readonly loopErrorListener = (event: ErrorEvent): void => {
    this.lastRuntimeError = `${event.message} (${event.filename}:${event.lineno}:${event.colno})`;
  };
  private readonly loopRejectionListener = (event: PromiseRejectionEvent): void => {
    this.lastRuntimeError = `Unhandled rejection: ${String(event.reason)}`;
  };
  private loopDiagnosticsReader: (() => Record<string, unknown>) | null = null;
  private lastTimestamp = 0;
  private perfFps = 0;
  private perfFpsMin = 0;
  private lastPerfUi = -1;
  private perfOverlay: HTMLDivElement | null = null;
  private perfEnabled = false;
  private perfMeshCount = 0;
  private perfShadowCount = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private basePixelRatio = 1;
  private dynScale = 1;
  private perfAccum = 0;
  private perfFrames = 0;
  private titleTourAngle: number;
  private previewWeapon: WeaponId = 'rifle';
  private resizeObserver: ResizeObserver;
  private wasHidden = false;

  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;

  constructor(
    private readonly container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.settings = { ...initialSettings };
    this.titleTourAngle = MAP_LIGHTING_PROFILES[this.settings.mapId].tourStartAngle;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    configureModelLoader(this.renderer);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = MAP_LIGHTING_PROFILES[this.settings.mapId].exposure;
    this.basePixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, width / height, 0.05, 280);
    this.scene.add(this.camera);
    this.environmentTexture = this.createEnvironmentTexture();
    this.scene.environment = this.environmentTexture;

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const profile = MAP_LIGHTING_PROFILES[this.settings.mapId];
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        profile.bloomStrength,
        profile.bloomRadius,
        profile.bloomThreshold,
      );
      this.bloomPass.enabled = this.settings.quality !== 'medium';
      this.composer.addPass(this.bloomPass);
      // Cinematic grade (vignette / grain / CA / color) then output encode.
      this.gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
      this.composer.addPass(this.gradePass);
      this.composer.addPass(new OutputPass());
      this.instrumentComposerPasses();
    }

    this.sound = new SoundEngine();
    this.sound.setMuted(this.settings.muted);

    this.world = new World(this.scene, this.renderer, this.isSoftwareGl, this.settings.mapId);
    this.applyMapLightingProfile(this.settings.mapId);
    this.world.setShadowQuality(this.settings.quality);
    this.world.setShellBounceHandler(() => this.sound.playShellClink());
    this.world.setGrenadeSoundHandlers(
      () => this.sound.playGrenadeBounce(),
      (urgent) => this.sound.playGrenadeBeep(urgent),
    );
    this.world.setMissionTargetDestroyedHandler((id) => {
      if (this.mission?.recordKill('depot', id)) this.emitHudSnapshot();
    });
    document.body.dataset.map = this.settings.mapId;

    // Diagnostics hook (F3 perf overlay reads the same counters): lets QA
    // scripts and the debug console sample renderer.info / scene census.
    (window as unknown as { __sgEngine?: Engine }).__sgEngine = this;
    if (import.meta.env.DEV) {
      this.loopDiagnosticsReader = () => ({
        frameCallbackCount: this.frameCallbackCount,
        rafCallbackCount: this.rafCallbackCount,
        scheduler: 'requestAnimationFrame',
        softwareGl: this.isSoftwareGl,
        webglRenderer: (() => {
          const gl = this.renderer.getContext();
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        })(),
        lastFrameTimestamp: this.lastFrameTimestamp,
        lastFrameRawDelta: this.lastFrameRawDelta,
        lastFrameUsedDelta: this.lastFrameUsedDelta,
        averageFps: this.averageFrameTimeMs > 0 ? 1000 / this.averageFrameTimeMs : 0,
        averageFrameTimeMs: this.averageFrameTimeMs,
        lastEngineUpdateTimestamp: this.lastEngineUpdateTimestamp,
        lastEngineUpdateDelta: this.lastEngineUpdateDelta,
        playingStateUpdateCount: this.playingStateUpdateCount,
        enemyUpdateCount: this.enemyUpdateCount,
        enemyLosRaycasts: this.enemies.getLosRaycastCount(),
        enemyShotRaycasts: this.enemies.getShotRaycastCount(),
        weaponRaycasts: this.weapons.getRaycastQueryCount(),
        animationMixerUpdates: this.enemies.getMixerUpdateCount(),
        lastUpdateCpuMs: this.lastUpdateCpuMs,
        lastRendererCpuMs: this.lastRendererCpuMs,
        lastPostProcessCpuMs: this.lastPostProcessCpuMs,
        canvasPixels: `${this.renderer.domElement.width}x${this.renderer.domElement.height}`,
        devicePixelRatio: window.devicePixelRatio,
        renderPixelRatio: this.renderer.getPixelRatio(),
        gameState: this.phase,
        missionElapsedTime: this.mission?.hud().timeSec ?? 0,
        pageVisibility: document.visibilityState,
        pointerLock: document.pointerLockElement === this.renderer.domElement,
        pauseState: this.phase === 'paused',
        activeAnimationLoops: this.frameCallbackPending ? 1 : 0,
        renderCalls: this.renderer.info.render.calls,
        renderTriangles: this.renderer.info.render.triangles,
        scheduleOverlapCount: this.scheduleOverlapCount,
        lastRuntimeError: this.lastRuntimeError,
      });
      (window as unknown as { __sgLoopDiagnostics?: () => Record<string, unknown> }).__sgLoopDiagnostics = this.loopDiagnosticsReader;
      window.addEventListener('error', this.loopErrorListener);
      window.addEventListener('unhandledrejection', this.loopRejectionListener);
    }

    this.player = new Player(this.camera, this.renderer.domElement, this.sound, () => {
      if (this.phase === 'playing') {
        this.pauseGame();
      }
    });
    this.player.sensitivity = this.settings.sensitivity;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.weapons = new Weapons(
      this.camera,
      this.world,
      this.sound,
      maxAniso,
      this.settings.weaponSkin,
    );
    this.enemies = new Enemies(
      this.scene,
      this.world,
      this.sound,
      maxAniso,
      this.settings.weaponSkin,
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.enterTitleMode();

    // Dev-only inspection hook for automated/runtime verification.
    if (import.meta.env.DEV) {
      (window as unknown as { __sgGame?: unknown }).__sgGame = {
        enemies: () => this.enemies.getDebugActors(),
        mixerCount: () => this.enemies.getExtMixerCount(),
        phase: () => this.phase,
        player: () => this.player,
        vehicles: () =>
          this.world.drivableVehicles.map((v) => ({
            id: v.id,
            kind: v.kind,
            label: v.label,
            wheels: v.wheels.length,
            glbWheels: v.wheels.filter((w) => w.name.startsWith('glbWheelPivot')).length,
            hasGlb: !!v.group.getObjectByName('optionalVehicleModel'),
            error: v.group.userData.vehicleModelError ?? null,
            wheelDebug: v.group.userData.glbWheelDebug ?? null,
            probe: (() => {
              const p = v.wheels.find((w) => w.name.startsWith('glbWheelPivot'));
              if (!p) return null;
              p.updateWorldMatrix(true, false);
              return {
                name: p.name,
                pos: [+p.getWorldPosition(new THREE.Vector3()).x.toFixed(2), +p.getWorldPosition(new THREE.Vector3()).y.toFixed(2), +p.getWorldPosition(new THREE.Vector3()).z.toFixed(2)],
                rotX: +p.rotation.x.toFixed(3),
                childCount: p.children.length,
              };
            })(),
            wheelNodes: (() => {
              const r = v.group.getObjectByName('optionalVehicleModel');
              const n: string[] = [];
              r?.traverse((o) => {
                if (/wheel|rad|felge|reifen/i.test(o.name)) n.push(o.name);
              });
              return n.slice(0, 12);
            })(),
          })),
        turrets: () =>
          ((this.world as unknown as {
            vehicleTurrets?: Array<{ pivot: THREE.Object3D; restWorldYaw: number }>;
          }).vehicleTurrets ?? []).map(
            (t) => {
              t.pivot.updateWorldMatrix(true, false);
              const p = t.pivot.getWorldPosition(new THREE.Vector3());
              const barrel = t.pivot.children[0]?.getWorldDirection(new THREE.Vector3());
              const pp = this.player.position;
              const targetYaw = Math.atan2(pp.x - p.x, pp.z - p.z);
              const aimYaw = barrel ? Math.atan2(barrel.x, barrel.z) : null;
              return {
                pos: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)],
                rotY: +t.pivot.rotation.y.toFixed(3),
                aimErr:
                  aimYaw === null
                    ? null
                    : +(((aimYaw - targetYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI).toFixed(3),
              };
            },
          ),
        patrol: () => {
          const pv = (this.world as unknown as {
            patrolVehicle?: { wheels: THREE.Object3D[] } | null;
          }).patrolVehicle;
          if (!pv) return null;
          const p = pv.wheels.find((w) => w.name.startsWith('glbWheelPivot'));
          return p ? { wheels: pv.wheels.length, rotX: +p.rotation.x.toFixed(3) } : { wheels: pv.wheels.length, rotX: null };
        },
        loadedModels: () => getLoadedModelCount(),
      };
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleResizeBound);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.lastTimestamp = performance.now();
    window.addEventListener('keydown', this.handlePerfKey);
    this.scheduleNextFrame();
  }

  private handlePerfKey = (e: KeyboardEvent): void => {
    if (e.code !== 'F3') return;
    e.preventDefault();
    this.perfEnabled = !this.perfEnabled;
    if (this.perfEnabled && !this.perfOverlay) {
      this.perfOverlay = document.createElement('div');
      this.perfOverlay.style.cssText =
        'position:fixed;top:8px;left:8px;z-index:9999;padding:6px 10px;' +
        'font:12px/1.5 monospace;color:#9fe8a9;background:rgba(0,0,0,0.65);' +
        'border:1px solid #2f4a35;border-radius:4px;pointer-events:none;white-space:pre;';
      document.body.appendChild(this.perfOverlay);
    }
    if (this.perfOverlay) this.perfOverlay.style.display = this.perfEnabled ? 'block' : 'none';
  };

  private instrumentComposerPasses(): void {
    if (!this.composer) return;
    for (const pass of this.composer.passes) {
      const name = pass.constructor.name;
      const original = pass.render.bind(pass);
      pass.render = (...args: Parameters<typeof pass.render>): void => {
        const start = performance.now();
        original(...args);
        this.composerPassCpuMs[name] = performance.now() - start;
      };
    }
  }

  private updatePerfOverlay(rawDt: number): void {
    if (rawDt > 0.0001) {
      const fps = 1 / rawDt;
      this.perfFps = this.perfFps === 0 ? fps : this.perfFps * 0.9 + fps * 0.1;
      this.perfFpsMin = this.perfFpsMin === 0 ? fps : Math.min(this.perfFpsMin, fps);
    }
    if (!this.perfEnabled || !this.perfOverlay || this.elapsed - this.lastPerfUi < 0.25) return;
    this.lastPerfUi = this.elapsed;
    // Scene census (throttled to 4 Hz — traverse is too hot for per-frame).
    let meshes = 0;
    let shadowCasters = 0;
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        meshes++;
        if (m.castShadow) shadowCasters++;
      }
    });
    this.perfMeshCount = meshes;
    this.perfShadowCount = shadowCasters;
    const info = this.renderer.info.render;
    const mem = this.renderer.info.memory;
    this.perfOverlay.textContent =
      `${(this.averageFrameTimeMs > 0 ? 1000 / this.averageFrameTimeMs : 0).toFixed(0)} avg fps (min ${this.perfFpsMin.toFixed(0)})  |  ` +
      `last ${(rawDt * 1000).toFixed(1)} ms / avg ${this.averageFrameTimeMs.toFixed(1)} ms  |  ` +
      `map ${this.settings.mapId}  |  phase ${this.phase}\n` +
      `${info.calls} draws  |  ${(info.triangles / 1000).toFixed(1)}k tris  |  ` +
      `${mem.geometries} geo  |  ${mem.textures} tex  |  ${meshes} meshes (${shadowCasters} shadow)\n` +
      `enemies ${this.enemies.getAliveCount()}  |  mixers ${this.enemies.getExtMixerCount()}  |  ` +
      `AI ${this.enemyUpdateCount}  |  LOS/shot ray ${this.enemies.getLosRaycastCount()}/${this.enemies.getShotRaycastCount()}  |  weapon ray ${this.weapons.getRaycastQueryCount()}\n` +
      `mix updates ${this.enemies.getMixerUpdateCount()}  |  update CPU ${this.lastUpdateCpuMs.toFixed(1)} ms  |  render CPU ${this.lastRendererCpuMs.toFixed(1)} ms  |  composer ${this.lastPostProcessCpuMs.toFixed(1)} ms\n` +
      `passes R/B/G/O ${['RenderPass','UnrealBloomPass','ShaderPass','OutputPass'].map(n => `${this.composerPassCpuMs[n]?.toFixed(1) ?? '0.0'}`).join('/')} ms\n` +
      `shadow ${this.renderer.shadowMap.enabled ? (this.settings.quality === 'high' ? '2048' : '1024') : 'off'}  |  DPR ${window.devicePixelRatio.toFixed(2)} / ${this.renderer.getPixelRatio().toFixed(2)}  |  canvas ${this.renderer.domElement.width}x${this.renderer.domElement.height}  |  glb ${getLoadedModelCount()}`;
    this.perfOverlay.style.whiteSpace = 'pre';
  }

  private handleResizeBound = () => this.handleResize();

  private handleVisibilityChange = (): void => {
    this.lastTimestamp = performance.now();
    if (document.visibilityState === 'hidden') {
      this.wasHidden = true;
      if (this.phase === 'playing') this.pauseGame();
      else this.player.clearInputs();
      return;
    }
    if (this.wasHidden) {
      this.wasHidden = false;
      this.lastTimestamp = performance.now();
      if (this.phase === 'paused') this.emitHudSnapshot();
    }
  };

  private handleResize(): void {
    if (this.isDisposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  }

  private createEnvironmentTexture(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    const addCard = (
      width: number,
      height: number,
      color: THREE.Color,
      position: [number, number, number],
    ) => {
      const geo = new THREE.PlaneGeometry(width, height);
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const card = new THREE.Mesh(geo, mat);
      card.position.set(position[0], position[1], position[2]);
      card.lookAt(0, 0, 0);
      envScene.add(card);
    };

    addCard(9, 7, new THREE.Color(5.6, 4.9, 3.9), [5, 7, -6]);
    addCard(7, 5, new THREE.Color(1.6, 3.1, 5.2), [-6, 4, 5]);
    addCard(8, 8, new THREE.Color(2.4, 2.6, 3.1), [0, 9, 0]);
    addCard(10, 6, new THREE.Color(1.1, 1.0, 0.85), [0, -6, 2]);

    const envTex = pmrem.fromScene(envScene, 0.04).texture;
    envScene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) mat.dispose();
    });
    pmrem.dispose();
    return envTex;
  }

  private applyMapLightingProfile(mapId: MapId): void {
    const profile = MAP_LIGHTING_PROFILES[mapId];
    this.renderer.toneMappingExposure = profile.exposure;
    this.scene.environmentIntensity = profile.envIntensity;
    if (this.bloomPass) {
      this.bloomPass.strength = profile.bloomStrength;
      this.bloomPass.radius = profile.bloomRadius;
      this.bloomPass.threshold = profile.bloomThreshold;
    }
  }

  setPreviewWeapon(weaponId: WeaponId): void {
    this.previewWeapon = weaponId;
    if (this.phase === 'title') {
      this.weapons.setShowcaseState(true, this.previewWeapon);
      this.renderNow();
    }
  }

  updateSettings(next: Partial<GameSettings>): void {
    const prevMapId = this.settings.mapId;
    const prevSkin = this.settings.weaponSkin;
    this.settings = { ...this.settings, ...next };
    this.player.sensitivity = this.settings.sensitivity;
    this.sound.setMuted(this.settings.muted);
    if (next.quality) {
      this.world.setShadowQuality(next.quality);
      // Medium quality also skips the bloom composite pass — the single most
      // expensive post effect on weaker GPUs.
      if (this.bloomPass) this.bloomPass.enabled = next.quality !== 'medium';
    }
    let needsRender = false;
    if (this.settings.weaponSkin !== prevSkin) {
      this.weapons.setSkin(this.settings.weaponSkin);
      this.enemies.setWeaponSkin(this.settings.weaponSkin);
      needsRender = true;
    }
    if (this.settings.mapId !== prevMapId) {
      this.world.loadMap(this.settings.mapId);
      this.applyMapLightingProfile(this.settings.mapId);
      this.titleTourAngle = MAP_LIGHTING_PROFILES[this.settings.mapId].tourStartAngle;
      document.body.dataset.map = this.settings.mapId;
      if (this.phase === 'title') {
        this.enemies.spawnTitleTourUnits();
        this.updateTitleTour(0);
      }
      needsRender = true;
    }
    if (needsRender) {
      this.renderNow();
      this.emitHudSnapshot();
    }
  }

  private renderNow(): void {
    if (this.isDisposed) return;
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  enterTitleMode(): void {
    this.phase = 'title';
    document.body.dataset.state = 'title';
    document.body.dataset.map = this.settings.mapId;
    this.player.unlockPointer();
    this.player.clearInputs();
    this.sound.setWindActive(false);
    this.sound.setEngine(false, 0);
    this.vehicle = null;
    this.nearVehicle = null;
    this.radiationIntensity = 0;
    for (const v of this.world.drivableVehicles) v.occupied = false;
    this.weapons.setVisible(false);
    this.weapons.reset();
    this.weapons.setShowcaseState(true, this.previewWeapon);
    this.world.clearPickups();
    this.world.clearDecals();
    this.enemies.spawnTitleTourUnits();
    this.titleTourAngle = MAP_LIGHTING_PROFILES[this.settings.mapId].tourStartAngle;
    this.updateTitleTour(0);
    this.renderNow();
    this.emitHudSnapshot();
  }

  deploy(requestLock = true): void {
    if (requestLock) {
      this.sound.unlock();
      this.sound.setWindActive(true);
    }

    if (this.world.currentMapId !== this.settings.mapId) {
      this.world.loadMap(this.settings.mapId);
    }
    this.applyMapLightingProfile(this.settings.mapId);
    document.body.dataset.map = this.settings.mapId;

    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    const levelCfg = getLevelConfig(this.settings.level);
    this.wave = (this.settings.level - 1) * WAVES_PER_LEVEL + 1;
    this.waveInLevel = 1;
    this.waveClearDelay = 0;
    this.vehicle = null;
    this.nearVehicle = null;
    this.radiationIntensity = 0;
    this.geigerTimer = 0;
    this.enemies.aggroRadius = levelCfg.aggroRadius;
    this.waveBannerTimer = 2.4;
    this.waveClearBannerTimer = 0;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.killFeed = [];
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.hitmarkerTimer = 0;
    this.hitmarkerCrit = false;
    this.hitmarkerKill = false;
    this.damageFlash = 0;
    this.heartbeatTimer = 0;
    this.damageIndicators = [];
    this.isDefeatPending = false;
    this.defeatBeatTimer = 0;
    this.missionSpawnRetryAt = this.elapsed;

    // Operation Blackout: attach the campaign director when the selected
    // mission belongs to this map. Wave-ops deploys leave it null.
    const missionSpec = getMission(this.settings.missionId ?? null);
    const retryCheckpoint = getMissionRetryCheckpoint(missionSpec?.id ?? null, this.missionCheckpointId, this.missionCheckpoint);
    this.missionCheckpoint = retryCheckpoint;
    this.missionCheckpointId = missionSpec?.id ?? null;
    this.mission = missionSpec && missionSpec.mapId === this.settings.mapId
      ? new MissionDirector(missionSpec)
      : null;
    this.mission?.restoreCheckpoint(retryCheckpoint);
    this.lastMissionIndex = this.mission?.currentIndex ?? 0;
    this.missionResult = null;

    this.player.reset(MAP_SPECS[this.settings.mapId].playerSpawn);
    this.weapons.reset();
    if (levelCfg.ammoMult > 1) {
      this.weapons.addAmmo(levelCfg.ammoMult - 1);
    }
    for (const v of this.world.drivableVehicles) v.occupied = false;
    this.weapons.setShowcaseState(false);
    this.weapons.setVisible(true);
    this.world.clearPickups();
    this.world.clearDecals();
    // Mission mode opens with the first objective's assigned encounter wave
    // (or a difficulty-scaled wave when the objective has none).
    const initialWave = this.mission
      ? (this.mission.currentObjective?.spawnWave ?? this.mission.mission.difficultyLevel)
      : this.wave;
    this.wave = initialWave;
    this.spawnMissionEncounter(initialWave);

    if (requestLock) {
      this.player.lockPointer();
    }
    this.renderNow();
    this.emitHudSnapshot();
  }

  private spawnMissionEncounter(wave: number): void {
    if (!this.mission) { this.enemies.spawnWave(wave, this.player.position, this.settings.level); return; }
    const objective = this.mission.currentObjective;
    const encounterOrigin = objective?.x !== undefined && objective.z !== undefined
      ? new THREE.Vector3(objective.x, 0, objective.z)
      : this.player.position;
    // Mission 2's depot targets are World props, never an enemy wave. On a
    // checkpoint deploy, reset the encounter to its authored empty state.
    if (objective?.kind === 'kill' && objective.targetGroup === 'depot') {
      this.enemies.clearAll();
      this.mission.acknowledgeSpawnWave(wave);
      this.mission.setEncounterReady(true);
      return;
    }
    const result = tryMissionSpawn<string>(wave, (requestedWave) => {
      if (objective?.kind === 'kill' && objective.targetGroup === 'armour' && objective.targetIds?.length) {
        this.enemies.clearAll();
        return this.enemies.spawnMissionTarget(getMissionThreatWave(requestedWave, this.settings.level), encounterOrigin, this.settings.level, 'armour', objective.targetIds)
          .filter((id) => this.enemies.hasMissionTarget('armour', id));
      } else {
        const avoidPlayer = encounterOrigin.distanceTo(this.player.position) > 16 ? this.player.position : undefined;
        this.enemies.spawnWave(getMissionThreatWave(requestedWave, this.settings.level), encounterOrigin, this.settings.level, avoidPlayer, true);
        return this.enemies.getAliveCount() > 0 ? [String(requestedWave)] : [];
      }
    }, (resultItems) => objective?.kind === 'kill' && objective.targetGroup === 'armour'
      ? resultItems.length === objective.targetIds?.length
      : resultItems.length > 0);
    if (result.ok) this.mission.acknowledgeSpawnWave(wave);
    else {
      this.mission.retrySpawnWave(wave);
      this.missionSpawnRetryAt = this.elapsed + 1;
      console.error('[mission] encounter spawn failed; request remains pending', wave);
    }
    if (result.ok && objective?.requiresEncounterClear) this.mission.setEncounterStarted();
    const current = this.mission.currentObjective;
    if (current?.kind === 'kill' && current.targetGroup === 'armour') this.mission.setEncounterReady(this.enemies.getAliveCount() === 0);
  }

  private resetCurrentMissionObjective(): void {
    const mission = this.mission;
    if (!mission) return;
    mission.restoreCheckpoint(this.missionCheckpoint);
    this.lastMissionIndex = mission.currentIndex;
    const objective = mission.currentObjective;
    this.world.restoreMissionTargets(objective?.kind === 'kill' ? objective.requiredTargetIds ?? [] : []);
    this.enemies.clearAll();
    const wave = objective?.spawnWave ?? mission.mission.difficultyLevel;
    this.wave = wave;
    if (objective?.kind === 'kill' && objective.targetGroup === 'depot') {
      mission.acknowledgeSpawnWave(wave);
      mission.setEncounterReady(true);
    } else {
      this.spawnMissionEncounter(wave);
    }
    this.emitHudSnapshot();
  }

  private refreshMissionProgress(): void {
    const mission = this.mission;
    if (!mission) return;
    const complete = mission.update(0, this.player.position.x, this.player.position.z, this.enemies.getAliveCount() === 0);
    if (mission.currentIndex !== this.lastMissionIndex) {
      this.lastMissionIndex = mission.currentIndex;
      this.missionCheckpoint = mission.checkpoint();
    }
    this.emitHudSnapshot();
    if (complete || mission.isComplete) this.completeMission();
  }

  private flushMissionDeaths(): void {
    const deaths = this.pendingMissionDeaths.splice(0);
    for (const target of deaths) this.mission?.recordKill(target.group, target.id);
    if (deaths.length) this.refreshMissionProgress();
  }

  pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    document.body.dataset.state = 'paused';
    this.player.unlockPointer();
    this.player.clearInputs();
    this.sound.setWindActive(false);
    this.sound.setEngine(false, 0);
    this.emitHudSnapshot();
  }

  resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.sound.unlock();
    this.sound.setWindActive(true);
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.player.clearInputs();
    this.player.lockPointer();
    this.emitHudSnapshot();
  }

  private triggerGameOver(): void {
    this.phase = 'gameover';
    document.body.dataset.state = 'gameover';
    this.player.unlockPointer();
    this.player.clearInputs();
    this.sound.setWindActive(false);
    this.sound.setEngine(false, 0);
    this.emitHudSnapshot();
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed) return;
    if (this.frameCallbackPending) {
      this.scheduleOverlapCount++;
      return;
    }
    this.frameCallbackPending = true;
    const runFrame = () => {
      this.frameCallbackPending = false;
      this.tick();
    };
    this.frameId = requestAnimationFrame(runFrame);
  }

  private tick(): void {
    if (this.isDisposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    this.lastFrameRawDelta = rawDt;
    this.frameCallbackCount++;
    this.rafCallbackCount++;
    this.lastFrameTimestamp = now;
    const frameMs = rawDt * 1000;
    this.averageFrameTimeMs = this.averageFrameTimeMs === 0 ? frameMs : this.averageFrameTimeMs * 0.9 + frameMs * 0.1;
    // Keep a safety cap for long stalls, but do not discard ordinary 50–100ms
    // frames. The old 50ms ceiling made mission time run 20–30% slow at the
    // 13–18 FPS this scene sustains on mid-range rendering paths.
    const dt = Math.min(Math.max(rawDt, 0.001), 0.1);
    this.lastFrameUsedDelta = dt;
    this.elapsed += dt;

    const updateStart = performance.now();
    if (this.phase === 'title') {
      this.updateTitleTour(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else if (this.phase === 'levelclear') {
      this.world.update(dt, this.elapsed, undefined, this.player.position);
      this.enemies.update(dt, this.player, false, () => {});
    }
    this.lastUpdateCpuMs = performance.now() - updateStart;

    if (this.gradePass) {
      this.gradePass.material.uniforms.uTime.value = this.elapsed;
    }
    this.renderer.info.reset();
    const rendererStart = performance.now();
    if (this.composer && !this.isSoftwareGl) {
      const postStart = performance.now();
      this.composer.render();
      this.lastPostProcessCpuMs = performance.now() - postStart;
    } else {
      this.lastPostProcessCpuMs = 0;
      this.renderer.render(this.scene, this.camera);
    }
    this.lastRendererCpuMs = performance.now() - rendererStart;
    this.updatePerfOverlay(rawDt);

    this.adaptResolution(rawDt);
    this.scheduleNextFrame();
  }

  /**
   * Dynamic resolution scaling: samples frame time every ~90 frames and
   * steps the pixel ratio down when the GPU can't hold ~50fps, stepping back
   * up when there's headroom. Keeps the game smooth on weaker hardware.
   */
  private adaptResolution(rawDt: number): void {
    this.perfAccum += rawDt;
    this.perfFrames++;
    if (this.perfFrames < 90) return;
    const avg = this.perfAccum / this.perfFrames;
    this.perfAccum = 0;
    this.perfFrames = 0;
    if (avg > 0.02 && this.dynScale > 0.5) {
      this.dynScale = Math.max(0.5, this.dynScale - 0.15);
      this.applyDynScale();
    } else if (avg < 0.0135 && this.dynScale < 1) {
      this.dynScale = Math.min(1, this.dynScale + 0.1);
      this.applyDynScale();
    }
  }

  private applyDynScale(): void {
    this.renderer.setPixelRatio(this.basePixelRatio * this.dynScale);
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }

  private updateTitleTour(dt: number): void {
    const profile = MAP_LIGHTING_PROFILES[this.settings.mapId];
    this.titleTourAngle += dt * 0.14;
    this.camera.position.set(
      Math.sin(this.titleTourAngle) * profile.tourRadius,
      profile.tourHeight + Math.sin(this.titleTourAngle * 1.7) * 0.9,
      Math.cos(this.titleTourAngle) * profile.tourRadius - 2,
    );
    this.camera.lookAt(
      profile.tourTarget[0],
      profile.tourTarget[1],
      profile.tourTarget[2],
    );
    this.camera.updateMatrixWorld();
    this.weapons.updateShowcase(dt, this.elapsed);
    this.world.update(dt, this.elapsed);
    this.enemies.update(dt, this.player, true, () => {});
  }

  private addDamageIndicator(attackerPos: THREE.Vector3): void {
    this.player.getForwardXZ(this._playerFwdXZ);
    const angleRad = computeDirectionalDamageAngle(
      this.player.position,
      this._playerFwdXZ,
      attackerPos,
    );
    this.damageIndicators.unshift({ id: this.nextDamageId++, angleRad, life: 1.15 });
    if (this.damageIndicators.length > 4) this.damageIndicators.length = 4;
  }

  private applyPlayerHit(dmg: number, attackerPos: THREE.Vector3): void {
    if (this.isDefeatPending) return;
    this.damageFlash = Math.min(0.95, this.damageFlash + 0.55);
    this.player.triggerImpactPunch(-3.4);
    this.addDamageIndicator(attackerPos);
    const died = this.player.takeDamage(dmg);
    this.emitHudSnapshot();
    if (died) {
      this.notePlayerDown();
      this.isDefeatPending = true;
      this.defeatBeatTimer = 0.48;
    }
  }

  /** Count a local elimination for the multiplayer scoreboard (once per death). */
  private notePlayerDown(): void {
    if (this.mpChannel) {
      this.mpDeaths++;
      this.mpChannel.broadcastScore({ kills: this.kills, deaths: this.mpDeaths });
    }
  }

  private handlePropOutcome(outcome: PropDamageOutcome): void {
    if (!outcome.destroyed || outcome.kind !== 'barrel') return;

    const distToPlayer = Math.hypot(
      outcome.position.x - this.player.position.x,
      outcome.position.z - this.player.position.z,
    );
    this.sound.playExplosion(distToPlayer);
    this.player.addTrauma(
      Math.max(0.2, 0.72 * (1 - Math.min(1, distToPlayer / 24))),
    );
    this.player.triggerImpactPunch(-4.8);

    const blastResults = this.enemies.applyExplosionDamage(
      outcome.position,
      outcome.explosionRadius,
      outcome.explosionDamage,
    );
    this.pendingMissionDeaths.push(...this.enemies.drainMissionKills());
    let blastKills = 0;
    for (const br of blastResults) {
      if (br.killed) {
        blastKills++;
        this.kills++;
        const label = ENEMY_SPECS[br.archetype].label;
        this.killFeed.unshift({
          id: this.nextKillId++,
          text: `BARREL BLAST // ${label}`,
          headshot: false,
          archetype: br.archetype,
          timestamp: this.elapsed,
        });
      }
    }
    if (this.killFeed.length > 4) this.killFeed.length = 4;
    if (blastKills > 0) {
      this.hitmarkerTimer = 0.24;
      this.hitmarkerCrit = false;
      this.hitmarkerKill = true;
      if (this.enemies.getAliveCount() === 0) {
        this.slowMoTimer = 0.42;
      }
    }

    const playerSplash = computeExplosionSplashDamage(
      distToPlayer,
      outcome.explosionRadius,
      46,
    );
    if (playerSplash > 0) {
      this.applyPlayerHit(playerSplash, outcome.position);
    }
    this.emitHudSnapshot();
  }

  private handleFragDetonation(evt: FragDetonationEvent): void {
    const distToPlayer = Math.hypot(
      evt.position.x - this.player.position.x,
      evt.position.y - (this.player.position.y + 0.9),
      evt.position.z - this.player.position.z,
    );
    this.sound.playExplosion(distToPlayer);
    this.player.addTrauma(
      Math.max(0.26, 0.85 * (1 - Math.min(1, distToPlayer / 26))),
    );
    this.player.triggerImpactPunch(-5.2);

    const blastResults = this.enemies.applyExplosionDamage(
      evt.position,
      evt.radius,
      evt.maxDamage,
    );
    this.pendingMissionDeaths.push(...this.enemies.drainMissionKills());
    let fragKills = 0;
    for (const br of blastResults) {
      if (br.killed) {
        fragKills++;
        this.kills++;
        const label = ENEMY_SPECS[br.archetype].label;
        this.killFeed.unshift({
          id: this.nextKillId++,
          text: `FRAG // ${label}`,
          headshot: false,
          archetype: br.archetype,
          timestamp: this.elapsed,
        });
      }
    }
    if (this.killFeed.length > 4) this.killFeed.length = 4;
    if (blastResults.length > 0) {
      this.sound.playHitmarker(false, fragKills > 0);
      this.hitmarkerTimer = fragKills > 0 ? 0.26 : 0.18;
      this.hitmarkerCrit = false;
      this.hitmarkerKill = fragKills > 0;
      if (fragKills > 0 && this.enemies.getAliveCount() === 0) {
        this.slowMoTimer = 0.42;
      }
    }

    const propOutcomes = this.world.damagePropsInRadius(evt.position, evt.radius, evt.maxDamage);
    for (const o of propOutcomes) {
      this.handlePropOutcome(o);
    }

    const playerSplash = computeExplosionSplashDamage(distToPlayer, evt.radius, 52);
    if (playerSplash > 0) {
      this.applyPlayerHit(playerSplash, evt.position);
    }
    this.emitHudSnapshot();
  }

  private updatePlaying(rawDt: number): void {
    this.playingStateUpdateCount++;
    this.lastEngineUpdateTimestamp = performance.now();
    this.lastEngineUpdateDelta = rawDt;
    if (this.isDefeatPending) {
      this.defeatBeatTimer -= rawDt;
      this.damageFlash = Math.min(1, this.damageFlash + rawDt * 1.5);
      this.camera.rotation.z = THREE.MathUtils.damp(this.camera.rotation.z, 0.28, 8, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 0.55, 7, rawDt);
      this.world.update(rawDt, this.elapsed, (evt) => this.handleFragDetonation(evt), this.player.position);
      if (this.defeatBeatTimer <= 0) {
        this.isDefeatPending = false;
        if (this.mission) this.resetCurrentMissionObjective();
        this.triggerGameOver();
      }
      return;
    }

    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - rawDt);
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 1.85);
    this.waveBannerTimer = Math.max(0, this.waveBannerTimer - rawDt);
    this.waveClearBannerTimer = Math.max(0, this.waveClearBannerTimer - rawDt);
    for (let i = this.damageIndicators.length - 1; i >= 0; i--) {
      this.damageIndicators[i].life -= rawDt;
      if (this.damageIndicators[i].life <= 0) {
        this.damageIndicators.splice(i, 1);
      }
    }

    if (this.player.health <= 30 && this.player.health > 0) {
      this.heartbeatTimer -= rawDt;
      if (this.heartbeatTimer <= 0) {
        this.sound.playHeartbeat();
        this.heartbeatTimer = 0.92;
      }
    } else {
      this.heartbeatTimer = 0;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.world.update(rawDt * 0.15, this.elapsed, (evt) => this.handleFragDetonation(evt), this.player.position);
      return;
    }

    let dt = rawDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      dt = rawDt * 0.36;
    }

    const weaponInputs = this.player.consumeWeaponInputs();
    const interactPressed = this.player.consumeInteractPressed();
    const spec = this.weapons.getActiveSpec();
    const isAds =
      weaponInputs.adsHeld &&
      !this.player.isSprinting &&
      !this.weapons.isReloading &&
      !spec.isMelee &&
      !this.weapons.grenadeThrowing;

    let crosshairSpreadPx = 12;

    if (this.vehicle) {
      // ---------------- DRIVING ----------------
      const obstaclesForVehicle = this.world.obstacles.filter(
        (o) => o !== this.vehicle!.vehicle.obstacle,
      );
      this.vehicle.update(
        dt,
        this.player.getVehicleInput(),
        obstaclesForVehicle,
        this.world.ramps,
        () => {
          this.player.addTrauma(0.32);
          this.sound.playSlide();
        },
      );
      this.vehicle.updateCamera(this.camera, dt);
      // Anchor player to vehicle so enemies/radiation/pickups track correctly
      this.player.position.set(
        this.vehicle.position.x,
        this.vehicle.position.y,
        this.vehicle.position.z,
      );
      this.player.velocity.set(0, 0, 0);
      this.sound.setEngine(
        true,
        Math.abs(this.vehicle.speed) / this.vehicle.maxSpeed,
        this.vehicle.vehicle.kind,
      );
      if (interactPressed) {
        this.exitVehicle();
      }
    } else {
      // ---------------- ON FOOT ----------------
      const moveMetrics = this.player.update(
        dt,
        this.world.obstacles,
        this.world.ramps,
        spec.adsFov,
        isAds,
      );

      // Proximity prompt + enter
      this.nearVehicle = this.findNearestVehicle(3.6);
      if (interactPressed && this.nearVehicle && !this.nearVehicle.occupied) {
        this.enterVehicle(this.nearVehicle);
      }
      const missionObj = this.mission?.currentObjective;
      this.missionInteractionAvailable = false;
      if (missionObj?.kind === 'interact' && missionObj.interactionId) {
        const interaction = this.world.canInteract(missionObj.interactionId, this.player.position, this.enemies.getAliveCount() === 0);
        this.missionInteractionAvailable = interaction.available && this.missionCanInteractNow();
      }
      if (interactPressed && missionObj?.kind === 'interact' && missionObj.interactionId) {
        const interaction = this.world.canInteract(missionObj.interactionId, this.player.position, this.enemies.getAliveCount() === 0);
        if (this.missionInteractionAvailable && this.mission!.interact(missionObj.interactionId, interaction.inRange, interaction.lineOfSight, this.enemies.getAliveCount() === 0)) {
          this.sound.playPickup();
          this.refreshMissionProgress();
        }
      }

      const weaponOut = this.weapons.update(
      dt,
      this.player,
      weaponInputs,
      moveMetrics,
      this.enemies.getHitboxMeshes(),
      (hit) => {
        if (!hit.isMelee) this.shotsHit++;
        const res = this.enemies.applyDamage(hit.enemyId, hit.damage, hit.isCrit);
        const killed = Boolean(res?.killed);
        this.sound.playHitmarker(hit.isCrit, killed);
        this.hitmarkerTimer = killed ? 0.22 : 0.16;
        this.hitmarkerCrit = hit.isCrit;
        this.hitmarkerKill = killed;

        if (killed && res) {
          this.kills++;
          const targetActor = this.enemies.reportMissionKill(hit.enemyId);
          if (targetActor) this.pendingMissionDeaths.push(targetActor);
          if (hit.isCrit) this.headshots++;
          const waveFinished = this.enemies.getAliveCount() === 0;
          this.hitstopTimer = waveFinished ? 0.05 : 0.036;
          if (waveFinished) {
            this.slowMoTimer = 0.42;
          }
          this.player.addTrauma(0.14);

          const label = ENEMY_SPECS[res.archetype].label;
          this.killFeed.unshift({
            id: this.nextKillId++,
            text: hit.isMelee
              ? `KNIFE // ${label}`
              : hit.isCrit
                ? `HEADSHOT // ${label}`
                : `ELIMINATED ${label}`,
            headshot: hit.isCrit || hit.isMelee,
            archetype: res.archetype,
            timestamp: this.elapsed,
          });
          if (this.killFeed.length > 4) this.killFeed.length = 4;
          this.emitHudSnapshot(undefined);
        }
      },
      () => {
        this.shotsFired++;
        // Relay gunfire events (throttled) so remote clients can render tracers.
        if (this.mpChannel?.supported) {
          const now = performance.now();
          if (now - this.mpLastShotEventAt > 130) {
            this.mpLastShotEventAt = now;
            this.mpChannel.broadcastEvent({
              k: 'shot',
              x: this.player.position.x,
              y: this.player.position.y + 1.55,
              z: this.player.position.z,
              yaw: this.player.getYawRadians(),
            });
          }
        }
      },
      (outcome) => this.handlePropOutcome(outcome),
      (origin, vel) => {
        this.world.spawnFragGrenade(origin, vel);
        this.mpChannel?.broadcastEvent?.({
          k: 'nade',
          x: origin.x,
          y: origin.y,
          z: origin.z,
        });
      },
      );
      crosshairSpreadPx = weaponOut.crosshairSpreadPx;
    }

    this.enemyUpdateCount++;
    this.enemies.update(dt, this.player, false, (dmg, attackerPos) => {
      this.applyPlayerHit(dmg, attackerPos);
    });
    this.pendingMissionDeaths.push(...this.enemies.drainMissionKills());

    for (let i = this.world.pickups.length - 1; i >= 0; i--) {
      const p = this.world.pickups[i];
      if (!p.active) continue;
      const dx = p.position.x - this.player.position.x;
      const dz = p.position.z - this.player.position.z;
      if (dx * dx + dz * dz < 1.85 * 1.85) {
        if (p.kind === 'health' && this.player.health >= this.player.maxHealth) {
          continue;
        }
        if (p.kind === 'health') {
          this.player.heal(30);
        } else {
          this.weapons.addAmmo(1);
        }
        this.sound.playPickup();
        p.active = false;
        this.scene.remove(p.mesh);
        this.world.pickups.splice(i, 1);
        this.emitHudSnapshot();
      }
    }

    // ---------------- Radiation hazard ----------------
    const rad = getRadiationIntensityAt(
      this.player.position.x,
      this.player.position.z,
      this.settings.mapId,
    );
    this.radiationIntensity = rad ? rad.intensity : 0;
    this.radiationLabel = rad ? rad.zone.label : '';
    this.radiationDps = 0;
    if (rad) {
      const levelCfg = getLevelConfig(this.settings.level);
      const dps = rad.zone.dps * rad.intensity * levelCfg.radiationMult;
      this.radiationDps = dps;
      this.player.health = Math.max(0, this.player.health - dps * rawDt);
      this.damageFlash = Math.max(this.damageFlash, 0.16 * rad.intensity);
      // Geiger click rate scales with intensity
      this.geigerTimer -= rawDt;
      if (this.geigerTimer <= 0) {
        this.sound.playGeiger();
        this.geigerTimer = THREE.MathUtils.lerp(0.55, 0.055, rad.intensity);
      }
      // Sentries near the hot zone agitate
      this.radiationPulseTimer -= rawDt;
      if (this.radiationPulseTimer <= 0) {
        this.radiationPulseTimer = 0.6;
        this.enemies.alertNearRadiation(
          new THREE.Vector3(rad.zone.x, 0, rad.zone.z),
          rad.zone.radius * 0.75,
        );
      }
      if (this.player.health <= 0 && !this.isDefeatPending) {
        this.notePlayerDown();
        this.isDefeatPending = true;
        this.defeatBeatTimer = 0.48;
      }
    } else {
      this.geigerTimer = 0.12;
      this.radiationPulseTimer = 0;
    }

    // ---------------- Multiplayer pose relay ----------------
    if (this.mpChannel && this.mpChannel.supported) {
      this.mpPoseTimer += rawDt;
      if (this.mpPoseTimer >= 0.12) {
        this.mpPoseTimer = 0;
        const horizSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
        const pose: MpPose = {
          x: this.player.position.x,
          y: this.player.position.y,
          z: this.player.position.z,
          yaw: this.player.getYawRadians(),
          hp: Math.round(this.player.health),
          skin: this.settings.weaponSkin,
          dead: this.player.health <= 0 || this.isDefeatPending,
          moving: horizSpeed > 0.8,
          ads: this.player.isAds,
          crouch: this.player.isCrouching || this.player.isSliding,
          reloading: this.weapons.isReloading,
          model: getSelectedCharacterId(),
        };
        this.mpChannel.broadcastPose(pose);
      }
      // Scoreboard heartbeat — keeps remote Tab-scores fresh.
      this.mpScoreTimer += rawDt;
      if (this.mpScoreTimer >= 1.0) {
        this.mpScoreTimer = 0;
        this.mpChannel.broadcastScore({ kills: this.kills, deaths: this.mpDeaths });
      }
      // Simulated squad bots: wander near the deployment zone so the roster,
      // team colors, and scoreboard can be exercised with zero real peers.
      if (this.remoteOps) {
        const spawn = MAP_SPECS[this.settings.mapId].playerSpawn;
        for (const p of this.mpPeers) {
          if (!p.bot) continue;
          const phase = (this.botPhase.get(p.id) ?? Math.random() * Math.PI * 2) + rawDt * 0.35;
          this.botPhase.set(p.id, phase);
          const radius = 5 + (phase % 3);
          const bx = spawn.x + Math.cos(phase) * radius;
          const bz = spawn.z - 6 - Math.sin(phase * 0.7) * radius;
          this.remoteOps.updatePose(p.id, {
            x: bx,
            y: spawn.y,
            z: bz,
            yaw: phase + Math.PI / 2,
            hp: 100,
            skin: p.skin,
            moving: true,
            ads: false,
          });
        }
        this.remoteOps?.update(rawDt, this.player.position);
      }
    }

    // Campaign mission objective tracking (Operation Blackout). Reach
    // objectives advance on position; objective waves spawn on activation.
    if (this.mission && this.phase === 'playing') {
      this.flushMissionDeaths();
      const alive = this.enemies.getAliveCount();
      const finished = this.mission.update(dt, this.player.position.x, this.player.position.z, alive === 0);
      const objWave = this.mission.pendingSpawnWave();
      if (objWave !== null && this.elapsed >= this.missionSpawnRetryAt) {
        this.wave = objWave;
        this.waveBannerTimer = 2.4;
        const objective = this.mission.currentObjective;
        const encounterEmpty = objective?.kind === 'kill' && objective.targetGroup === 'depot';
        if (encounterEmpty) {
          this.mission.acknowledgeSpawnWave(objWave);
          if (alive === 0) this.mission.setEncounterReady(true);
          else this.mission.setEncounterStarted();
        } else this.spawnMissionEncounter(objWave);
        this.sound.playWaveSwell();
        this.missionCheckpoint = this.mission.checkpoint();
        this.emitHudSnapshot();
      }
      if (this.mission.isComplete) { this.completeMission(); return; }
      if (finished) {
        this.completeMission();
        return;
      }
      if (this.mission.currentIndex !== this.lastMissionIndex) {
        this.lastMissionIndex = this.mission.currentIndex;
        this.missionCheckpoint = this.mission.checkpoint();
        this.emitHudSnapshot(crosshairSpreadPx);
      }
      if (alive === 0 && this.mission.currentWave !== null) this.mission.encounterCleared();
    }

    const alive = this.enemies.getAliveCount();
    if (alive === 0 && !this.mission) {
      if (this.waveClearDelay <= 0) {
        this.waveClearDelay = 2.2;
        this.waveClearBannerTimer = 1.65;
        this.sound.playWaveSwell();
        this.emitHudSnapshot(crosshairSpreadPx);
      } else {
        this.waveClearDelay -= rawDt;
        if (this.waveClearDelay <= 0) {
          if (this.waveInLevel >= WAVES_PER_LEVEL) {
            this.completeLevel();
            return;
          }
          this.waveInLevel++;
          this.wave++;
          this.waveBannerTimer = 2.4;
          this.player.heal(15);
          this.weapons.addAmmo(0.5);
          this.enemies.spawnWave(this.wave, this.player.position, this.settings.level);
          this.emitHudSnapshot(crosshairSpreadPx);
        }
      }
    }

    this.world.update(dt, this.elapsed, (evt) => this.handleFragDetonation(evt), this.player.position);

    this.killFeed = this.killFeed.filter((k) => this.elapsed - k.timestamp < 4.5);

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.055) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot(crosshairSpreadPx);
    }
  }

  /** Campaign mission finished — score it, persist progress, show debrief. */
  private completeMission(): void {
    const m = this.mission;
    if (!m || this.phase !== 'playing') return;
    const hud = m.hud();
    const accuracy = this.shotsFired > 0 ? this.shotsHit / this.shotsFired : 0;
    const { stars } = recordMissionResult(m.mission, {
      timeSec: hud.timeSec,
      accuracy,
      headshots: this.headshots,
      kills: this.kills,
      deaths: 0,
    });
    this.missionResult = {
      name: m.mission.name,
      stars,
      timeSec: hud.timeSec,
      accuracy,
    };
    this.sound.playWaveSwell();
    this.completeLevel();
  }

  private completeLevel(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'levelclear';
    document.body.dataset.state = 'levelclear';
    this.player.unlockPointer();
    this.player.clearInputs();
    this.sound.setWindActive(false);
    this.sound.setEngine(false, 0);
    this.sound.playWaveSwell();
    this.remoteOps?.sync([]);
    this.emitHudSnapshot();
  }

  /** Advance to the next difficulty level (capped at MAX_LEVEL) and redeploy. */
  deployNextLevel(): void {
    this.settings.level = Math.min(MAX_LEVEL, this.settings.level + 1);
    this.deploy(true);
  }

  /** Replay the current level from wave 1. */
  replayLevel(): void {
    this.deploy(true);
  }

  private findNearestVehicle(maxDist: number): DrivableVehicle | null {
    let best: DrivableVehicle | null = null;
    let bestD = maxDist;
    for (const v of this.world.drivableVehicles) {
      if (v.occupied) continue;
      const dx = v.group.position.x - this.player.position.x;
      const dz = v.group.position.z - this.player.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private enterVehicle(v: DrivableVehicle): void {
    this.vehicle = new VehicleController(v);
    v.occupied = true;
    this.player.velocity.set(0, 0, 0);
    this.weapons.setVisible(false);
    this.sound.playVehicleDoor();
    this.player.addTrauma(0.08);
  }

  private exitVehicle(): void {
    const vc = this.vehicle;
    if (!vc) return;
    const h = vc.heading;
    // Exit to the right side of the vehicle
    const rx = -Math.cos(h);
    const rz = Math.sin(h);
    const exitX = vc.position.x + rx * (vc.vehicle.halfX + 1.15);
    const exitZ = vc.position.z + rz * (vc.vehicle.halfX + 1.15);
    const floorY = getSurfaceFloorHeight(exitX, exitZ, vc.position.y, 0.5, this.world.obstacles, this.world.ramps);
    this.player.position.set(exitX, floorY, exitZ);
    this.player.velocity.set(0, 0, 0);
    vc.vehicle.occupied = false;
    this.vehicle = null;
    this.weapons.setVisible(true);
    this.sound.setEngine(false, 0);
    this.sound.playVehicleDoor();
  }

  attachMultiplayer(channel: StrikeChannel | null): void {
    for (const u of this.mpUnsubs) u();
    this.mpUnsubs = [];
    this.mpChannel = channel;
    this.mpPeers = [];
    this.mpPoseTimer = 0;
    this.mpScoreTimer = 0;
    this.mpEventTimer = 0;
    this.mpDeaths = 0;
    this.mpDownNotified.clear();
    if (channel) this.mpScores.clear();
    this.remoteOps?.dispose();
    this.remoteOps = null;
    if (!channel) {
      this.emitHudSnapshot();
      return;
    }
    if (channel.supported) {
      this.remoteOps = new RemoteOperators(this.scene);
    }
    const peerEntry = (p: MpPeerInfo) => ({
      id: p.id,
      nickname: p.nickname,
      skin: p.skin,
      side: p.side,
    });
    this.mpUnsubs.push(
      channel.onPeers((peers) => {
        this.mpPeers = peers;
        this.remoteOps?.sync(peers.map(peerEntry));
        this.emitHudSnapshot();
      }),
      channel.onPose((id, pose) => {
        this.remoteOps?.updatePose(id, pose);
        // Elimination detection: pose reports hp<=0 / dead flag.
        if ((pose.dead || pose.hp <= 0) && !this.mpDownNotified.has(id)) {
          this.mpDownNotified.add(id);
          const nick = this.mpPeers.find((p) => p.id === id)?.nickname ?? 'OPERATOR';
          this.mpScores.set(id, {
            ...(this.mpScores.get(id) ?? { kills: 0, deaths: 0 }),
            deaths: (this.mpScores.get(id)?.deaths ?? 0) + 1,
          });
          this.killFeed.unshift({
            id: this.nextKillId++,
            text: `OPERATOR DOWN // ${nick}`,
            headshot: false,
            archetype: 'trooper',
            timestamp: this.elapsed,
          });
          if (this.killFeed.length > 4) this.killFeed.length = 4;
          this.emitHudSnapshot();
        } else if (!pose.dead && pose.hp > 0) {
          this.mpDownNotified.delete(id);
        }
      }),
      channel.onScore((id, score) => {
        this.mpScores.set(id, { kills: score.kills, deaths: score.deaths });
        this.emitHudSnapshot();
      }),
      channel.onStart(() => {
        // Fresh match — wipe the scoreboard.
        this.mpScores.clear();
        this.mpDeaths = 0;
        this.mpDownNotified.clear();
        this.emitHudSnapshot();
      }),
      channel.onEvent((id, event) => {
        // Fire the remote avatar's shoot animation on relayed gunfire.
        if (event.k === 'shot' && id) this.remoteOps?.playShot(id);
      }),
    );
    this.emitHudSnapshot();
  }

  /** Reset the multiplayer scoreboard (called by the host when a match launches). */
  resetMultiplayerScores(): void {
    this.mpScores.clear();
    this.mpDeaths = 0;
    this.mpDownNotified.clear();
    this.emitHudSnapshot();
  }

  getCurrentLevel(): number {
    return this.settings.level;
  }

  private emitHudSnapshot(crosshairSpread = 12): void {
    const spec = this.weapons.getActiveSpec();
    const ammo = this.weapons.getActiveAmmo();

    this.player.getForwardXZ(this._playerFwdXZ);
    const fx = this._playerFwdXZ.x;
    const fz = this._playerFwdXZ.z;
    const rx = -fz;
    const rz = fx;
    const radarRange = 38;
    const radarUnits = this.enemies.getRadarUnits();
    const radarBlips: HudRadarBlip[] = [];
    for (let i = 0; i < radarUnits.length; i++) {
      const u = radarUnits[i];
      const wx = u.x - this.player.position.x;
      const wz = u.z - this.player.position.z;
      let dx = (wx * rx + wz * rz) / radarRange;
      let dz = -(wx * fx + wz * fz) / radarRange;
      const mag = Math.hypot(dx, dz);
      if (mag > 0.92) {
        dx = (dx / mag) * 0.92;
        dz = (dz / mag) * 0.92;
      }
      radarBlips.push({ id: u.id, dx, dz, role: u.role, firing: u.firing });
    }

    const missionInfo = this.mission?.hud() ?? null;
    const objective = this.mission?.currentObjective;
    const worldMarkers: Array<{ id: string; x: number; z: number; target: boolean }> = [];
    if (missionInfo?.marker) {
      worldMarkers.push({ id: objective?.id ?? 'objective', ...missionInfo.marker, target: false });
    } else if (objective?.kind === 'kill' && objective.targetGroup === 'depot') {
      for (const id of objective.requiredTargetIds ?? []) {
        const position = this.world.getMissionTargetPosition(id);
        if (position) worldMarkers.push({ id, ...position, target: true });
      }
    } else if (objective?.kind === 'kill' && objective.targetGroup === 'armour') {
      worldMarkers.push(...this.enemies.getMissionTargetPositions('armour', objective.targetIds ?? []).map((target) => ({ ...target, target: true })));
    }
    const objectiveBlips: HudObjectiveBlip[] = worldMarkers.map((marker) => {
      const wx = marker.x - this.player.position.x;
      const wz = marker.z - this.player.position.z;
      let dx = (wx * rx + wz * rz) / radarRange;
      let dz = -(wx * fx + wz * fz) / radarRange;
      const mag = Math.hypot(dx, dz);
      if (mag > 0.9) { dx = (dx / mag) * 0.9; dz = (dz / mag) * 0.9; }
      return { id: marker.id, dx, dz, distance: Math.hypot(wx, wz), target: marker.target };
    });

    this.onHudUpdate({
      phase: this.phase,
      mapId: this.settings.mapId,
      currentZone: getZoneAt(
        this.player.position.x,
        this.player.position.z,
        this.settings.mapId,
      ),
      weaponSkin: this.settings.weaponSkin,
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      wave: this.waveInLevel,
      enemiesRemaining: this.enemies.getAliveCount(),
      waveBannerTimer: this.waveBannerTimer,
      waveClearBannerTimer: this.waveClearBannerTimer,
      activeWeapon: this.weapons.activeId,
      ammoInMag: ammo.mag,
      magSize: spec.magSize,
      ammoReserve: ammo.reserve,
      isMeleeActive: Boolean(spec.isMelee),
      grenades: this.weapons.grenades,
      maxGrenades: this.weapons.maxGrenades,
      grenadeThrowing: this.weapons.grenadeThrowing,
      isReloading: this.weapons.isReloading,
      reloadProgress: this.weapons.isReloading
        ? Math.min(1, this.weapons.reloadElapsed / spec.reloadTime)
        : 0,
      isAds: this.player.isAds,
      isSprinting: this.player.isSprinting,
      isCrouching: this.player.isCrouching,
      isSliding: this.player.isSliding,
      crosshairSpread,
      hitmarkerTimer: this.hitmarkerTimer,
      hitmarkerCrit: this.hitmarkerCrit,
      hitmarkerKill: this.hitmarkerKill,
      damageFlash: this.damageFlash,
      damageIndicators: this.damageIndicators.map((d) => ({
        id: d.id,
        angleRad: d.angleRad,
        intensity: Math.max(0, Math.min(1, d.life / 1.15)),
      })),
      radarBlips,
      playerYaw: this.player.getYawRadians(),
      pointerLocked: this.player.controls.isLocked,
      killFeed: [...this.killFeed],
      stats: {
        wave: this.waveInLevel,
        kills: this.kills,
        headshots: this.headshots,
        shotsFired: this.shotsFired,
        shotsHit: this.shotsHit,
      },
      levelInfo: {
        level: this.settings.level,
        label: getLevelConfig(this.settings.level).label,
        waveInLevel: this.waveInLevel,
        wavesPerLevel: WAVES_PER_LEVEL,
      },
      vehicle: {
        active: Boolean(this.vehicle),
        nearPrompt: !this.vehicle && Boolean(this.nearVehicle),
        speedKmh: this.vehicle ? Math.round(Math.abs(this.vehicle.speed) * 3.6) : 0,
        label: this.vehicle ? this.vehicle.vehicle.label : this.nearVehicle?.label ?? '',
      },
      radiation: {
        active: this.radiationIntensity > 0.02,
        intensity: this.radiationIntensity,
        dps: this.radiationDps,
      },
      multiplayer: this.buildMultiplayerHud(),
      mission: missionInfo,
      missionInteractionAvailable: this.missionInteractionAvailable,
      objectiveBlips,
      missionResult: this.phase === 'levelclear' ? this.missionResult : null,
    });
  }

  private buildMultiplayerHud() {
    const empty = {
      enabled: false,
      roomCode: '',
      nickname: '',
      isHost: false,
      connected: false,
      peers: [] as MultiplayerPeer[],
      matchMode: this.settings.matchMode,
      tier: this.settings.tier,
      scores: [] as ScoreEntry[],
      selfSide: null,
      friendlyFire: this.settings.friendlyFire,
    };
    if (!this.mpChannel) {
      return empty;
    }
    const self: MultiplayerPeer = {
      id: this.mpChannel.selfId,
      nickname: this.mpChannel.nickname,
      ready: this.mpChannel.isReady,
      isHost: this.mpChannel.isHost,
      skin: this.settings.weaponSkin,
      side: this.mpChannel.selfSide,
    };
    const peers: MultiplayerPeer[] = [self, ...this.mpPeers.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      ready: p.ready,
      isHost: p.isHost,
      skin: p.skin,
      side: p.side,
      bot: p.bot,
    }))];

    // Squad identity comes from lobby picks: alpha/bravo are teams,
    // 'attack' (or unset) means every operator is a rival (FFA-style).
    const squadMode = this.settings.matchMode !== 'survival';
    const sideToTeam = (side?: string): 'alpha' | 'bravo' | null =>
      !squadMode || side === 'attack' || !side
        ? null
        : side === 'alpha' || side === 'bravo'
          ? side
          : null;
    const scores: ScoreEntry[] = peers.map((p, idx) => {
      const sc = p.id === this.mpChannel!.selfId
        ? { kills: this.kills, deaths: this.mpDeaths }
        : this.mpScores.get(p.id) ?? { kills: 0, deaths: 0 };
      const sideTeam = sideToTeam(p.side);
      return {
        id: p.id,
        nickname: p.nickname,
        kills: sc.kills,
        deaths: sc.deaths,
        team: sideTeam ?? (squadMode ? (idx % 2 === 0 ? 'alpha' : 'bravo') : null),
        isSelf: p.id === this.mpChannel!.selfId,
      };
    });
    scores.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.nickname.localeCompare(b.nickname));

    return {
      enabled: true,
      roomCode: this.mpChannel.roomCode,
      nickname: this.mpChannel.nickname,
      isHost: this.mpChannel.isHost,
      connected: this.mpChannel.supported,
      peers,
      matchMode: this.settings.matchMode,
      tier: this.settings.tier,
      scores,
      selfSide: this.mpChannel.selfSide,
      friendlyFire: this.settings.friendlyFire,
    };
  }

  dispose(): void {
    this.isDisposed = true;
    this.frameCallbackPending = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('error', this.loopErrorListener);
    window.removeEventListener('unhandledrejection', this.loopRejectionListener);
    const diagWindow = window as unknown as { __sgLoopDiagnostics?: () => Record<string, unknown>; __sgEngine?: Engine };
    if (diagWindow.__sgLoopDiagnostics === this.loopDiagnosticsReader) delete diagWindow.__sgLoopDiagnostics;
    if (diagWindow.__sgEngine === this) delete diagWindow.__sgEngine;
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResizeBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('keydown', this.handlePerfKey);
    this.perfOverlay?.remove();

    this.enemies.dispose();
    this.weapons.dispose();
    this.player.dispose();
    this.world.dispose();
    for (const u of this.mpUnsubs) u();
    this.mpUnsubs = [];
    this.mpChannel = null;
    this.remoteOps?.dispose();
    this.remoteOps = null;
    this.environmentTexture?.dispose();
    this.environmentTexture = null;
    this.sound.dispose();
    if (this.composer) {
      this.composer.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
