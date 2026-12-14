/**
 * OPERATION BLACKOUT — campaign mission data + runtime director.
 *
 * Missions are positional objective chains driven by the player's location
 * (and, later, scripted triggers). The director is pure logic — Engine owns
 * spawning, phase transitions and HUD emission.
 * See docs/OPERATION-BLACKOUT-CAMPAIGN.md for the full campaign design.
 */

export type MissionId = 'op_blackout_m1' | 'op_blackout_m2' | 'op_blackout_m3' | 'op_blackout_m4' | 'op_blackout_m5';

export type ObjectiveKind = 'reach' | 'kill' | 'interact';

export interface MissionObjectiveSpec {
  id: string;
  text: string;
  kind: ObjectiveKind;
  /** World position for 'reach' objectives (Sector 09 coordinates). */
  x?: number;
  z?: number;
  radius?: number;
  /** Enemy wave to spawn when this objective becomes active. */
  spawnWave?: number;
  targetGroup?: string;
  targetCount?: number;
  targetIds?: string[];
  requiredTargetIds?: string[];
  interactionId?: string;
  requiresEncounterClear?: boolean;
}

export interface MissionSpec {
  id: MissionId;
  index: number;
  name: string;
  codename: string;
  mapId: 'dusk_yard';
  briefing: string;
  difficultyLevel: number;
  objectives: MissionObjectiveSpec[];
  /** Par time (seconds) for the 3-star rating. */
  parTime: number;
}

export const CAMPAIGN_MISSIONS: readonly MissionSpec[] = [
  {
    id: 'op_blackout_m1',
    index: 1,
    name: 'INFILTRATION',
    codename: 'BLACKOUT I',
    mapId: 'dusk_yard',
    briefing:
      'Hostile forces hold the port under blackout. Insert at LZ-01, move through the ' +
      'container yard, locate the forward command post in the warehouse, and exfiltrate.',
    difficultyLevel: 1,
    parTime: 360,
    objectives: [
      {
        id: 'breach-yard',
        text: 'Breach the container yard',
        kind: 'reach',
        x: 0, z: 8, radius: 7,
        spawnWave: 1,
      },
      {
        id: 'secure-warehouse',
        text: 'Secure the warehouse',
        kind: 'reach',
        x: 32, z: -2, radius: 9,
        spawnWave: 4,
      },
      {
        id: 'exfil',
        text: 'Exfiltrate at LZ-01',
        kind: 'reach',
        x: 0, z: 40, radius: 6.5,
      },
    ],
  },
  {
    id: 'op_blackout_m2',
    index: 2,
    name: 'SILENT ENTRY',
    codename: 'BLACKOUT II',
    mapId: 'dusk_yard',
    briefing:
      'The depot is being prepped to move hardware. Sabotage the fuel caches, then fall ' +
      'back through the yard to the LZ.',
    difficultyLevel: 2,
    parTime: 420,
    objectives: [
      { id: 'depot-insert', text: 'Infiltrate the vehicle depot', kind: 'reach', x: -4, z: -30, radius: 8, spawnWave: 4 },
      { id: 'sabotage', text: 'Destroy the fuel caches', kind: 'kill', spawnWave: 7, targetGroup: 'depot', requiredTargetIds: ['cache-a', 'cache-b', 'cache-c'], targetCount: 3, requiresEncounterClear: true },
      { id: 'fallback', text: 'Fall back to the container yard', kind: 'reach', x: 0, z: 10, radius: 8 },
      { id: 'exfil', text: 'Exfiltrate at LZ-01', kind: 'reach', x: 0, z: 40, radius: 6.5 },
    ],
  },
  {
    id: 'op_blackout_m3',
    index: 3,
    name: 'COMMUNICATIONS BLACKOUT',
    codename: 'BLACKOUT III',
    mapId: 'dusk_yard',
    briefing:
      'Storm the command facility and destroy the comms array. Expect the alarm to ' +
      'bring every reserve in the port down on you.',
    difficultyLevel: 3,
    parTime: 480,
    objectives: [
      { id: 'cmd-entry', text: 'Enter the command facility', kind: 'reach', x: -31, z: -8, radius: 7, spawnWave: 7 },
      { id: 'destroy-comms', text: 'Destroy the comms array', kind: 'interact', spawnWave: 10, interactionId: 'comms-array', x: -31, z: -8, radius: 3, requiresEncounterClear: true },
      { id: 'exfil', text: 'Exfiltrate at LZ-01', kind: 'reach', x: 0, z: 40, radius: 6.5 },
    ],
  },
  {
    id: 'op_blackout_m4',
    index: 4,
    name: 'THE DEPOT',
    codename: 'BLACKOUT IV',
    mapId: 'dusk_yard',
    briefing:
      'The armour is being staged to move. Kill the tank crew, disable the vehicles, ' +
      'and exfil while the depot alarms everything.',
    difficultyLevel: 4,
    parTime: 540,
    objectives: [
      { id: 'depot-assault', text: 'Assault the vehicle depot', kind: 'reach', x: 0, z: -33, radius: 10, spawnWave: 10 },
      { id: 'disable-armour', text: 'Disable the armour', kind: 'kill', x: 0, z: -33, spawnWave: 13, targetGroup: 'armour', targetIds: ['armour-a', 'armour-b', 'armour-c', 'armour-d'], requiredTargetIds: ['armour-a', 'armour-b', 'armour-c', 'armour-d'], targetCount: 4, requiresEncounterClear: true },
      { id: 'exfil', text: 'Exfiltrate at LZ-01', kind: 'reach', x: 0, z: 40, radius: 6.5 },
    ],
  },
  {
    id: 'op_blackout_m5',
    index: 5,
    name: 'EXTRACTION',
    codename: 'BLACKOUT V',
    mapId: 'dusk_yard',
    briefing:
      'Command is dark. Fight through the port to LZ-01 — the window is closing and the ' +
      'whole garrison knows you are coming.',
    difficultyLevel: 5,
    parTime: 420,
    objectives: [
      { id: 'yard-break', text: 'Fight through the container yard', kind: 'reach', x: 0, z: 4, radius: 9, spawnWave: 10 },
      { id: 'depot-fight', text: 'Punch through the depot fence', kind: 'reach', x: 0, z: -24, radius: 7, spawnWave: 13 },
      { id: 'final-push', text: 'Reach the LZ — timed', kind: 'reach', x: 0, z: 40, radius: 6.5, spawnWave: 16 },
    ],
  },
];

export function getMission(id: MissionId | null | undefined): MissionSpec | null {
  if (!id) return null;
  return CAMPAIGN_MISSIONS.find((m) => m.id === id) ?? null;
}

export function getMissionRetryCheckpoint(missionId: string | null, savedMissionId: string | null, checkpoint: number): number {
  return missionId !== null && missionId === savedMissionId ? checkpoint : 0;
}

export function getMissionTargetGroup(missionId: MissionId, targetId: string): string | null {
  if (missionId === 'op_blackout_m2' && targetId.startsWith('cache-')) return 'depot';
  if (missionId === 'op_blackout_m4' && targetId.startsWith('armour-')) return 'armour';
  return null;
}

// ---------------------------------------------------------------------------
// Campaign progress persistence (localStorage — works offline & for guests).
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'strikegrid_campaign_v1';

export interface CampaignProgress {
  completed: MissionId[];
  /** Best star rating (1-3) per mission. */
  stars: Partial<Record<MissionId, number>>;
  bestTime: Partial<Record<MissionId, number>>;
}

export function loadCampaignProgress(): CampaignProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { completed: [], stars: {}, bestTime: {} };
    const p = JSON.parse(raw) as CampaignProgress;
    return {
      completed: Array.isArray(p.completed) ? p.completed : [],
      stars: p.stars ?? {},
      bestTime: p.bestTime ?? {},
    };
  } catch {
    return { completed: [], stars: {}, bestTime: {} };
  }
}

export function isMissionUnlocked(mission: MissionSpec): boolean {
  if (mission.index === 1) return true;
  const p = loadCampaignProgress();
  return p.completed.includes(CAMPAIGN_MISSIONS[mission.index - 2].id);
}

export function recordMissionResult(
  mission: MissionSpec,
  stats: { timeSec: number; accuracy: number; headshots: number; kills: number; deaths: number },
): { stars: number; progress: CampaignProgress } {
  const progress = loadCampaignProgress();
  // 3★: under par, ≥60% accuracy, no deaths. 2★: ≥60% accuracy and ≤1 death; otherwise 1★.
  let stars = 1;
    if (stats.accuracy >= 0.6 && stats.deaths <= 1) stars = 2;
    if (stats.timeSec <= mission.parTime && stats.accuracy >= 0.6 && stats.deaths === 0) stars = 3;
  if (!progress.completed.includes(mission.id)) progress.completed.push(mission.id);
  progress.stars[mission.id] = Math.max(progress.stars[mission.id] ?? 0, stars);
  progress.bestTime[mission.id] = Math.min(progress.bestTime[mission.id] ?? Infinity, stats.timeSec);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // storage unavailable — progress is session-only
  }
  return { stars, progress };
}

export function recordCampaignKill(ids: Set<string>, expected: readonly string[], id: string): boolean {
  if (!expected.includes(id) || ids.has(id)) return false;
  ids.add(id);
  return true;
}

export function tryMissionSpawn<T>(wave: number, spawn: (wave: number) => T[], valid: (result: T[]) => boolean): { ok: boolean; result: T[] } {
  try {
    const result = spawn(wave);
    return { ok: valid(result), result };
  } catch {
    return { ok: false, result: [] };
  }
}

// ---------------------------------------------------------------------------
// Runtime director
// ---------------------------------------------------------------------------

export interface MissionHudInfo {
  id: MissionId;
  name: string;
  codename: string;
  objectiveIndex: number;
  objectiveTotal: number;
  objectiveText: string;
  briefing: string;
  timeSec: number;
  complete: boolean;
  progress: number;
  progressTarget: number;
  marker: { x: number; z: number; radius: number } | null;
  interactionPrompt: string | null;
}

export class MissionDirector {
  private spec: MissionSpec;
  private index = 0;
  private elapsed = 0;
  private done = false;
  /** Wave numbers already requested from the engine. */
  private spawnedWaves = new Set<number>();
  private activeWave: number | null = null;
  private killReady = false;
  private progress = 0;
  private killedIds = new Set<string>();
  private checkpointIndex = 0;
  private encounterReady = true;
  private awaitingEncounterClear = false;
  private reachTracking = false;
  private reachArmed = false;

  constructor(spec: MissionSpec) {
    this.spec = spec;
    this.done = spec.objectives.length === 0;
  }

  get mission(): MissionSpec {
    return this.spec;
  }

  get isComplete(): boolean {
    return this.done;
  }

  get currentObjective(): MissionObjectiveSpec | null {
    return this.spec.objectives[this.index] ?? null;
  }

  get waveState(): ReadonlySet<number> { return this.spawnedWaves; }

  get currentIndex(): number { return this.index; }

  get objectiveProgress(): number { return this.progress; }

  get targetGroup(): string | null { return this.currentObjective?.targetGroup ?? null; }
  get targetIds(): readonly string[] { return this.currentObjective?.targetIds ?? this.currentObjective?.requiredTargetIds ?? []; }
  get requiredTargetIds(): readonly string[] { return this.currentObjective?.requiredTargetIds ?? []; }
  get isEncounterReady(): boolean { return this.encounterReady && !this.awaitingEncounterClear; }

  private advance(): void {
    this.index++;
    this.progress = 0; this.killedIds.clear();
    this.reachTracking = false; this.reachArmed = false;
    this.checkpointIndex = this.index;
  }

  /** Called every frame while playing. Returns true when mission completes. */
  update(dt: number, px: number, pz: number, encounterClear = true): boolean {
    if (this.done) return true;
    this.elapsed += dt;
    const obj = this.currentObjective;
    if (!obj) {
      this.done = true;
      return true;
    }
    if (obj.kind === 'reach' && obj.x !== undefined && obj.z !== undefined && (!obj.requiresEncounterClear || encounterClear)) {
      const r = obj.radius ?? 5;
      const dx = px - obj.x;
      const dz = pz - obj.z;
      const inside = dx * dx + dz * dz <= r * r;
      if (!this.reachTracking) {
        this.reachTracking = true;
        this.reachArmed = !inside;
      } else if (!inside) {
        this.reachArmed = true;
      }
      if (inside && this.reachArmed) {
        this.advance();
        if (this.index >= this.spec.objectives.length) {
          this.done = true;
          return true;
        }
      }
    }
    if (obj.kind === 'kill' && this.progress >= (obj.targetCount ?? 1) && (!obj.requiresEncounterClear || (encounterClear && this.encounterReady && !this.awaitingEncounterClear))) {
      this.advance();
      if (this.index >= this.spec.objectives.length) { this.done = true; return true; }
    }
    if (obj.kind === 'interact' && this.progress === 1 && (!obj.requiresEncounterClear || (encounterClear && this.encounterReady && !this.awaitingEncounterClear))) {
      this.advance();
      if (this.index >= this.spec.objectives.length) { this.done = true; return true; }
    }
    return false;
  }

  recordKill(targetGroup: string, entityId: string): boolean {
    const obj = this.currentObjective;
    if (this.done || obj?.kind !== 'kill' || obj.targetGroup !== targetGroup) return false;
    if ((obj.requiredTargetIds?.length && !obj.requiredTargetIds.includes(entityId)) || this.killedIds.has(entityId)) return false;
    this.killedIds.add(entityId);
    this.progress = Math.min(obj.targetCount ?? 1, this.progress + 1);
    if (this.progress >= (obj.targetCount ?? 1)) this.killReady = true;
    return true;
  }

  setEncounterStarted(): void { this.awaitingEncounterClear = true; this.encounterReady = false; }

  setEncounterReady(ready: boolean): void { this.encounterReady = ready; }

  interact(interactionId: string, inRange: boolean, hasLineOfSight: boolean, encounterClear: boolean): boolean {
    const obj = this.currentObjective;
    if (this.done || obj?.kind !== 'interact' || this.progress >= 1 || obj.interactionId !== interactionId || !inRange || !hasLineOfSight || (obj.requiresEncounterClear && (!encounterClear || !this.isEncounterReady))) return false;
    this.progress = 1;
    return true;
  }

  checkpoint(): number { return this.checkpointIndex; }

  restoreCheckpoint(index: number): void {
    this.index = Math.max(0, Math.min(index, Math.max(0, this.spec.objectives.length - 1)));
    this.checkpointIndex = this.index;
    this.progress = 0; this.killedIds.clear(); this.spawnedWaves.clear(); this.activeWave = null; this.killReady = false; this.encounterReady = true; this.awaitingEncounterClear = false;
    this.reachTracking = false; this.reachArmed = false;
    this.done = this.spec.objectives.length === 0;
    this.elapsed = 0;
  }

  restart(): void { this.restoreCheckpoint(0); }

  /** Marks a wave as already spawned (e.g. the deploy-time encounter). */
  acknowledgeSpawnWave(wave: number): void {
    this.spawnedWaves.add(wave);
    this.activeWave = wave;
  }

  /** Objective that just became active and wants a wave spawn, if any. */
  pendingSpawnWave(): number | null {
    const obj = this.currentObjective;
    if (!obj || obj.spawnWave === undefined) return null;
    if (this.spawnedWaves.has(obj.spawnWave)) return null;
    return obj.spawnWave;
  }

  retrySpawnWave(wave: number): void { this.spawnedWaves.delete(wave); }

  requestSpawnWave(): number | null { return this.pendingSpawnWave(); }

  get currentWave(): number | null { return this.activeWave; }

  encounterCleared(): void { this.activeWave = null; this.awaitingEncounterClear = false; this.encounterReady = true; }

  hud(): MissionHudInfo {
    const obj = this.currentObjective;
    return {
      id: this.spec.id,
      name: this.spec.name,
      codename: this.spec.codename,
      objectiveIndex: Math.min(this.index + 1, this.spec.objectives.length),
      objectiveTotal: this.spec.objectives.length,
      objectiveText: this.done ? 'MISSION COMPLETE' : (obj?.text ?? ''),
      briefing: this.spec.briefing,
      timeSec: this.elapsed,
      complete: this.done,
      progress: this.progress,
      progressTarget: obj?.kind === 'kill' ? (obj.targetCount ?? 1) : 1,
      marker: obj && (obj.kind === 'reach' || obj.kind === 'interact') && obj.x !== undefined && obj.z !== undefined
        ? { x: obj.x, z: obj.z, radius: obj.radius ?? 5 }
        : null,
      interactionPrompt: obj?.kind === 'interact' ? `[E] ${obj.text}` : null,
    };
  }
}
