import * as THREE from 'three';
import type { MatchModeId, DifficultyTierId, SquadSide, WeaponSkinId } from './types';
import { getCharacter, spawnCharacterModel } from './characters';
import {
  attachRifleToSkeleton,
  buildSoldierActions,
  getSoldierAnimationClips,
  type SoldierActionKey,
} from './soldierAnims';
import {
  createWeaponRig,
  getGripTuning,
  updateWeaponRig,
  SOLDIER_IK_WEIGHTS,
  type WeaponRigState,
} from './weaponRig';

/**
 * Lightweight browser multiplayer layer.
 *
 * - BroadcastChannel transport for same-browser / multi-tab play (zero config).
 * - Optional WebSocket/WebRTC signaling hook: set `relayUrl` to enable; when the
 *   relay is unreachable the channel transparently falls back to local-only
 *   (bots/squad behavior — gameplay continues solo with zero errors).
 */

export interface MpPeerInfo {
  id: string;
  nickname: string;
  ready: boolean;
  isHost: boolean;
  lastSeen: number;
  skin?: WeaponSkinId;
  status?: string;
  /** Lobby combat role: solo striker or named squad. */
  side?: SquadSide;
  /** Simulated squad member injected by the host (no real client). */
  bot?: boolean;
}

export interface MpPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  skin?: WeaponSkinId;
  dead?: boolean;
  moving?: boolean;
  ads?: boolean;
  /** Crouched / sliding stance. */
  crouch?: boolean;
  /** Magazine reload in progress. */
  reloading?: boolean;
  /** Selected character id (see characters.ts) for remote avatar rendering. */
  model?: string;
}

export interface MpMatchConfig {
  mapId: string;
  level: number;
  mode: MatchModeId;
  tier: DifficultyTierId;
  /** Allow damage between teammates (default off = squad protection). */
  friendlyFire?: boolean;
}

export interface MpScore {
  kills: number;
  deaths: number;
}

/** Non-positional combat/lobby events relayed between room members. */
export interface MpEvent {
  k: 'shot' | 'nade' | 'elim' | 'hit' | 'wave' | 'chat';
  id?: string;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  victim?: string;
  killer?: string | null;
  weapon?: string;
  text?: string;
  ts: number;
}

export interface MpInvite {
  fromId: string;
  fromCallsign: string;
  roomCode: string;
  mode?: MatchModeId;
}

interface WireMessage {
  t:
    | 'hello'
    | 'roster'
    | 'ready'
    | 'start'
    | 'pose'
    | 'event'
    | 'score'
    | 'invite'
    | 'lobby'
    | 'bye';
  room: string;
  id: string;
  nick?: string;
  ready?: boolean;
  mapId?: string;
  level?: number;
  cfg?: MpMatchConfig;
  pose?: MpPose;
  event?: MpEvent;
  score?: MpScore;
  invite?: { to: string; roomCode: string; mode?: MatchModeId };
  skin?: WeaponSkinId;
  side?: SquadSide;
  bot?: boolean;
  ts: number;
}

type PeersListener = (peers: MpPeerInfo[]) => void;
type StartListener = (payload: MpMatchConfig & { hostId: string }) => void;
type PoseListener = (id: string, pose: MpPose) => void;
type EventListener = (id: string, event: MpEvent) => void;
type ScoreListener = (id: string, score: MpScore) => void;
type InviteListener = (invite: MpInvite) => void;
type LobbyConfigListener = (cfg: MpMatchConfig) => void;

const CHANNEL_PREFIX = 'strikegrid-room-';
const HEARTBEAT_MS = 1400;
const PEER_TIMEOUT_MS = 6000;

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export class StrikeChannel {
  public readonly roomCode: string;
  public readonly selfId: string;
  public readonly nickname: string;
  public readonly isHost: boolean;
  public supported = true;

  private bc: BroadcastChannel | null = null;
  private peers = new Map<string, MpPeerInfo>();
  private ready = false;
  private skin: WeaponSkinId = 'standard';
  private side: SquadSide = 'attack';
  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;
  private disposed = false;
  private readonly peersListeners = new Set<PeersListener>();
  private readonly startListeners = new Set<StartListener>();
  private readonly poseListeners = new Set<PoseListener>();
  private readonly eventListeners = new Set<EventListener>();
  private readonly scoreListeners = new Set<ScoreListener>();
  private readonly inviteListeners = new Set<InviteListener>();
  private readonly lobbyConfigListeners = new Set<LobbyConfigListener>();

  private constructor(roomCode: string, nickname: string, isHost: boolean) {
    this.roomCode = roomCode;
    this.nickname = nickname;
    this.isHost = isHost;
    this.selfId = `${isHost ? 'H' : 'J'}-${Math.random().toString(36).slice(2, 8)}`;

    if (typeof BroadcastChannel === 'undefined') {
      this.supported = false;
      return;
    }
    try {
      this.bc = new BroadcastChannel(CHANNEL_PREFIX + roomCode);
      this.bc.onmessage = (ev: MessageEvent<WireMessage>) => this.handleMessage(ev.data);
    } catch {
      this.supported = false;
      this.bc = null;
    }

    this.send({ t: 'hello', ready: this.ready });
    this.heartbeatTimer = window.setInterval(() => {
      if (this.disposed) return;
      this.send({ t: 'hello', ready: this.ready });
      // Keep simulated squad members alive on remote clients.
      for (const bot of this.botPeers()) this.announceBot(bot);
    }, HEARTBEAT_MS);
    this.pruneTimer = window.setInterval(() => this.prunePeers(), PEER_TIMEOUT_MS);
  }

  static createRoom(nickname: string): StrikeChannel {
    return new StrikeChannel(generateRoomCode(), nickname, true);
  }

  static joinRoom(roomCode: string, nickname: string): StrikeChannel {
    return new StrikeChannel(roomCode.trim().toUpperCase(), nickname, false);
  }

  get isReady(): boolean {
    return this.ready;
  }

  /** This client's chosen lobby combat role (attack / alpha / bravo). */
  get selfSide(): SquadSide {
    return this.side;
  }

  /** Pick a combat role before match start — synced to the whole room. */
  setSide(side: SquadSide): void {
    this.side = side;
    this.send({ t: 'hello', ready: this.ready, side });
    this.emitPeers();
  }

  /**
   * Host-only: inject simulated squad members into the room roster so the
   * lobby/team-up flow can be tested with zero real players. Bots are
   * re-announced on every heartbeat so remote clients never prune them, and
   * each client renders them as wandering remote operators locally.
   */
  simulateBots(bots: ReadonlyArray<{ nickname: string; side: SquadSide }>): void {
    if (!this.isHost || !this.bc || this.disposed) return;
    for (const b of bots.slice(0, 6)) {
      const id = `BOT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const peer: MpPeerInfo = {
        id,
        nickname: b.nickname.slice(0, 12).toUpperCase(),
        ready: true,
        isHost: false,
        lastSeen: Date.now(),
        side: b.side,
        bot: true,
      };
      this.peers.set(id, peer);
      this.announceBot(peer);
    }
    this.emitPeers();
  }

  /** Host-only: remove all simulated squad members from the room. */
  clearBots(): void {
    if (!this.isHost) return;
    for (const [id, p] of this.peers) {
      if (!p.bot) continue;
      this.peers.delete(id);
      this.sendAs(id, { t: 'bye' });
    }
    this.emitPeers();
  }

  private botPeers(): MpPeerInfo[] {
    return [...this.peers.values()].filter((p) => p.bot);
  }

  /** Post a wire message impersonating a bot id (roster announcements). */
  private sendAs(id: string, partial: Partial<WireMessage>): void {
    if (!this.bc || this.disposed) return;
    const msg: WireMessage = {
      t: 'hello',
      room: this.roomCode,
      id,
      nick: 'BOT',
      ts: Date.now(),
      ...partial,
    };
    try {
      this.bc.postMessage(msg);
    } catch {
      // ignore
    }
  }

  private announceBot(p: MpPeerInfo): void {
    this.sendAs(p.id, {
      t: 'hello',
      nick: p.nickname,
      ready: p.ready,
      side: p.side,
      bot: true,
    });
  }

  getPeerList(): MpPeerInfo[] {
    return [...this.peers.values()].sort((a, b) => a.nickname.localeCompare(b.nickname));
  }

  setReady(ready: boolean): void {
    this.ready = ready;
    this.send({ t: 'ready', ready });
    this.emitPeers();
  }

  /** Host-only: broadcast deploy start to the room. */
  startMatch(cfg: MpMatchConfig): void {
    this.send({ t: 'start', cfg, mapId: cfg.mapId, level: cfg.level });
  }

  setSkin(skin: WeaponSkinId): void {
    this.skin = skin;
    this.send({ t: 'hello', ready: this.ready, skin });
  }

  broadcastPose(pose: MpPose): void {
    this.send({ t: 'pose', pose });
  }

  /** Relay a combat/lobby event (shot tracer, nade, elimination, etc). */
  broadcastEvent(event: Omit<MpEvent, 'ts'>): void {
    this.send({ t: 'event', event: { ...event, ts: Date.now() } });
  }

  /** Publish this client's live scoreboard line (kills/deaths). */
  broadcastScore(score: MpScore): void {
    this.send({ t: 'score', score });
  }

  /** Host-only: push the current lobby ruleset to all clients (pre-match sync). */
  broadcastLobbyConfig(cfg: MpMatchConfig): void {
    if (!this.isHost) return;
    this.send({ t: 'lobby', cfg });
  }

  /** Send a room invite to a specific player id / friend code (same-browser). */
  sendInvite(to: string, roomCode: string, mode?: MatchModeId): void {
    this.send({ t: 'invite', invite: { to, roomCode, mode } });
  }

  /** Broadcast a text-chat line to the whole room (lobby + in-match). */
  sendChat(text: string): void {
    const body = text.trim().slice(0, 280);
    if (!body) return;
    this.broadcastEvent({ k: 'chat', text: body });
  }

  /** Subscribe to room text chat (filters the generic event stream). */
  onChat(cb: (id: string, text: string, ts: number) => void): () => void {
    return this.onEvent((id, event) => {
      if (event.k === 'chat' && event.text) cb(id, event.text, event.ts);
    });
  }

  onEvent(cb: EventListener): () => void {
    this.eventListeners.add(cb);
    return () => this.eventListeners.delete(cb);
  }

  onScore(cb: ScoreListener): () => void {
    this.scoreListeners.add(cb);
    return () => this.scoreListeners.delete(cb);
  }

  onInvite(cb: InviteListener): () => void {
    this.inviteListeners.add(cb);
    return () => this.inviteListeners.delete(cb);
  }

  onLobbyConfig(cb: LobbyConfigListener): () => void {
    this.lobbyConfigListeners.add(cb);
    return () => this.lobbyConfigListeners.delete(cb);
  }

  onPeers(cb: PeersListener): () => void {
    this.peersListeners.add(cb);
    cb(this.getPeerList());
    return () => this.peersListeners.delete(cb);
  }

  onStart(cb: StartListener): () => void {
    this.startListeners.add(cb);
    return () => this.startListeners.delete(cb);
  }

  onPose(cb: PoseListener): () => void {
    this.poseListeners.add(cb);
    return () => this.poseListeners.delete(cb);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.send({ t: 'bye' });
    for (const bot of this.botPeers()) this.sendAs(bot.id, { t: 'bye' });
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    if (this.pruneTimer !== null) window.clearInterval(this.pruneTimer);
    try {
      this.bc?.close();
    } catch {
      // ignore
    }
    this.bc = null;
    this.peers.clear();
    this.peersListeners.clear();
    this.startListeners.clear();
    this.poseListeners.clear();
    this.eventListeners.clear();
    this.scoreListeners.clear();
    this.inviteListeners.clear();
    this.lobbyConfigListeners.clear();
  }

  private send(partial: Partial<WireMessage>): void {
    if (!this.bc || this.disposed) return;
    const msg: WireMessage = {
      t: 'hello',
      room: this.roomCode,
      id: this.selfId,
      nick: this.nickname,
      skin: this.skin,
      side: this.side,
      ts: Date.now(),
      ...partial,
    };
    try {
      this.bc.postMessage(msg);
    } catch {
      // sandboxed environments may block postMessage — stay silent
    }
  }

  private handleMessage(msg: WireMessage): void {
    if (!msg || msg.room !== this.roomCode || msg.id === this.selfId) return;
    const now = Date.now();

    switch (msg.t) {
      case 'hello': {
        const existing = this.peers.get(msg.id);
        const wasNew = !existing;
        const peerSkin = msg.skin || existing?.skin;
        const peerSide = msg.side || existing?.side;
        const peerBot = Boolean(msg.bot) || existing?.bot === true;
        this.peers.set(msg.id, {
          id: msg.id,
          nickname: msg.nick || 'OPERATOR',
          ready: Boolean(msg.ready),
          isHost: msg.id.startsWith('H-'),
          lastSeen: now,
          skin: peerSkin,
          side: peerSide,
          bot: peerBot || undefined,
        });
        if (
          wasNew ||
          existing?.ready !== Boolean(msg.ready) ||
          existing?.nickname !== (msg.nick || 'OPERATOR') ||
          existing?.skin !== peerSkin ||
          existing?.side !== peerSide ||
          Boolean(existing?.bot) !== peerBot
        ) {
          this.emitPeers();
        }
        // Host answers with roster so late joiners sync immediately
        if (this.isHost) {
          this.send({
            t: 'roster',
            ready: this.ready,
          });
        }
        break;
      }
      case 'roster': {
        // Non-hosts ignore roster payloads beyond heartbeat; peers already tracked.
        break;
      }
      case 'ready': {
        const p = this.peers.get(msg.id);
        if (p) {
          p.ready = Boolean(msg.ready);
          p.lastSeen = now;
          this.emitPeers();
        }
        break;
      }
      case 'start': {
        const cfg = msg.cfg ?? {
          mapId: String(msg.mapId || 'dusk_yard'),
          level: Math.max(1, Math.floor(msg.level || 1)),
          mode: 'survival' as MatchModeId,
          tier: 'easy' as DifficultyTierId,
        };
        for (const l of this.startListeners) {
          l({ ...cfg, hostId: msg.id });
        }
        break;
      }
      case 'pose': {
        if (msg.pose) {
          for (const l of this.poseListeners) l(msg.id, msg.pose);
        }
        break;
      }
      case 'event': {
        if (msg.event) {
          for (const l of this.eventListeners) l(msg.id, msg.event);
        }
        break;
      }
      case 'score': {
        if (msg.score) {
          for (const l of this.scoreListeners) l(msg.id, msg.score);
        }
        break;
      }
      case 'invite': {
        const inv = msg.invite;
        if (inv) {
          // Deliver only when addressed to this client (id or we accept all —
          // BroadcastChannel rooms are already scoped; invites target lobby UI).
          for (const l of this.inviteListeners) {
            l({
              fromId: msg.id,
              fromCallsign: msg.nick || 'OPERATOR',
              roomCode: inv.roomCode,
              mode: inv.mode,
            });
          }
        }
        break;
      }
      case 'lobby': {
        // Clients mirror the host's lobby selection (mode/arena/tier).
        if (msg.cfg && !this.isHost) {
          for (const l of this.lobbyConfigListeners) l(msg.cfg);
        }
        break;
      }
      case 'bye': {
        this.peers.delete(msg.id);
        this.emitPeers();
        break;
      }
    }
  }

  private prunePeers(): void {
    const now = Date.now();
    let changed = false;
    for (const [id, p] of this.peers) {
      if (p.bot) continue; // bots are re-announced by the host heartbeat
      if (now - p.lastSeen > PEER_TIMEOUT_MS) {
        this.peers.delete(id);
        changed = true;
      }
    }
    if (changed) this.emitPeers();
  }

  private emitPeers(): void {
    const list = this.getPeerList();
    for (const l of this.peersListeners) l(list);
  }
}

// ---------------------------------------------------------------------------
// Remote operator visualization (simple capsule rig per peer)
// ---------------------------------------------------------------------------

const _remoteGeoBody = new THREE.CapsuleGeometry(0.34, 0.85, 4, 10);
const _remoteGeoHead = new THREE.SphereGeometry(0.21, 10, 8);

export interface RemoteOperatorEntry {
  id: string;
  nickname?: string;
  skin?: WeaponSkinId;
  side?: SquadSide;
}

/** Squad-role tints — override skin/palette colors for team identification. */
const TEAM_TINTS: Record<SquadSide, number> = {
  alpha: 0xf59e0b,
  bravo: 0x38bdf8,
  attack: 0xf87171,
};

const TEAM_TAGS: Record<SquadSide, string> = {
  alpha: '[A] ',
  bravo: '[B] ',
  attack: '[X] ',
};

/** WEAPON_SKIN accent colors reused as remote-operator team tints. */
const SKIN_TINTS: Record<string, number> = {
  standard: 0x38bdf8,
  desert_tan: 0xfbbf24,
  arctic_camo: 0x7dd3fc,
  carbon_gold: 0xfacc15,
};

function makeNameSprite(nickname: string, colorCss: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = colorCss;
    ctx.fillText(nickname.slice(0, 14).toUpperCase(), 128, 28);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.7, 0.37, 1);
  sprite.position.y = 2.15;
  return sprite;
}

/**
 * Shared animation donor for remote GLB avatars. Clips come from the soldier
 * animation library (Quaternius UAL retargeted onto Bip01 + the legacy vinish
 * donor) and are already baked for the "Bip01 ..." joint names every character
 * rig in characters.ts uses.
 */

function cssForHex(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

interface GlbAnimRig {
  glbObj?: THREE.Object3D;
  glbMixer?: THREE.AnimationMixer | null;
  glbActions?: Map<SoldierActionKey, THREE.AnimationAction> | null;
  glbAction?: SoldierActionKey | null;
  glbOverlayKey?: SoldierActionKey | null;
  glbOverlayTimer?: number;
  moving?: boolean;
  crouch?: boolean;
  ads?: boolean;
  reloading?: boolean;
  reloadWas?: boolean;
  deadPose?: boolean;
  shootTimer?: number;
  /** Two-hand weapon rig (IK + aim constraint) for GLB avatars. */
  glbWeapon?: WeaponRigState | null;
}

interface RemoteRig extends GlbAnimRig {
  group: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  sprite?: THREE.Sprite;
  dead: boolean;
  side?: SquadSide;
  bodyMesh?: THREE.Mesh;
  headMesh?: THREE.Mesh;
  glbModel?: string;
  glbPending?: boolean;
  lastHp?: number;
}

export class RemoteOperators {
  private readonly rigs = new Map<string, RemoteRig>();
  private readonly scene: THREE.Scene;
  private readonly palette = [0x38bdf8, 0xf59e0b, 0xa78bfa, 0x34d399, 0xf472b6, 0xfacc15];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  sync(entries: Iterable<string | RemoteOperatorEntry>): void {
    const wanted = new Map<string, RemoteOperatorEntry>();
    for (const e of entries) {
      if (typeof e === 'string') wanted.set(e, { id: e });
      else wanted.set(e.id, e);
    }
    for (const [id, rig] of this.rigs) {
      if (!wanted.has(id)) {
        rig.glbMixer?.stopAllAction();
        this.scene.remove(rig.group);
        for (const m of rig.mats) m.dispose();
        const spr = rig.group.children.find((c) => c instanceof THREE.Sprite) as
          | THREE.Sprite
          | undefined;
        if (spr) {
          spr.material.map?.dispose();
          spr.material.dispose();
        }
        this.rigs.delete(id);
      }
    }
    let i = 0;
    for (const [id, entry] of wanted) {
      const existing = this.rigs.get(id);
      if (!existing) {
        const color = entry.side
          ? TEAM_TINTS[entry.side]
          : entry.skin
            ? (SKIN_TINTS[entry.skin] ?? this.palette[i % this.palette.length])
            : this.palette[i % this.palette.length];
        i++;
        const bodyMat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.6,
          metalness: 0.3,
          emissive: color,
          emissiveIntensity: 0.12,
        });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
        const group = new THREE.Group();
        const body = new THREE.Mesh(_remoteGeoBody, bodyMat);
        body.position.y = 0.95;
        const head = new THREE.Mesh(_remoteGeoHead, darkMat);
        head.position.y = 1.72;
        group.add(body, head);
        const rig: (typeof this.rigs extends Map<string, infer R> ? R : never) = {
          group,
          mats: [bodyMat, darkMat],
          sprite: undefined,
          dead: false,
          side: entry.side,
          bodyMesh: body,
          headMesh: head,
        };
        let sprite: THREE.Sprite | undefined;
        if (entry.nickname) {
          const tag = entry.side ? TEAM_TAGS[entry.side] : '';
          sprite = makeNameSprite(`${tag}${entry.nickname}`, cssForHex(color));
          group.add(sprite);
        }
        rig.sprite = sprite;
        this.scene.add(group);
        this.rigs.set(id, rig);
      } else {
        // Squad reassignment mid-lobby: recolor rig + rebuild name tag.
        if (entry.side !== existing.side) {
          existing.side = entry.side;
          const color = entry.side
            ? TEAM_TINTS[entry.side]
            : this.palette[0];
          const bodyMat = existing.mats[0];
          bodyMat.color.setHex(color);
          bodyMat.emissive.setHex(color);
          if (existing.sprite && entry.nickname) {
            const tag = entry.side ? TEAM_TAGS[entry.side] : '';
            const fresh = makeNameSprite(`${tag}${entry.nickname}`, cssForHex(color));
            fresh.position.copy(existing.sprite.position);
            existing.group.remove(existing.sprite);
            existing.sprite.material.map?.dispose();
            existing.sprite.material.dispose();
            existing.group.add(fresh);
            existing.sprite = fresh;
          }
        } else if (entry.nickname && !existing.sprite) {
          const color = existing.side ? TEAM_TINTS[existing.side] : this.palette[0];
          const tag = existing.side ? TEAM_TAGS[existing.side] : '';
          const sprite = makeNameSprite(`${tag}${entry.nickname}`, cssForHex(color));
          existing.group.add(sprite);
          existing.sprite = sprite;
        }
      }
    }
  }

  updatePose(id: string, pose: MpPose): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    rig.group.position.set(pose.x, pose.y, pose.z);
    rig.group.rotation.y = pose.yaw;
    rig.moving = Boolean(pose.moving);
    rig.crouch = Boolean(pose.crouch);
    rig.ads = Boolean(pose.ads);
    rig.reloading = Boolean(pose.reloading);
    rig.deadPose = Boolean(pose.dead || pose.hp <= 0);
    // Damage flinch: hp dropped since last pose -> play the hit one-shot.
    if (rig.lastHp !== undefined && pose.hp < rig.lastHp && !rig.deadPose) {
      this.playOverlay(rig, 'hit');
    }
    rig.lastHp = pose.hp;
    this.ensureGlbAvatar(rig, pose.model);
    const dead = rig.deadPose;
    if (dead !== rig.dead) {
      rig.dead = dead;
      // Tip the procedural capsule over when eliminated; GLB avatars play
      // their own death clip instead, so only the fallback rig rotates.
      if (!rig.glbObj) {
        rig.group.rotation.x = dead ? -Math.PI / 2 : 0;
        rig.group.position.y = dead ? pose.y + 0.25 : pose.y;
      }
    }
  }

  /** Lazily attaches the peer's selected character GLB; capsule stays as fallback. */
  private ensureGlbAvatar(rig: RemoteRig, modelId?: string): void {
    const want = modelId && modelId !== 'proc' ? modelId : null;
    if (want === (rig.glbModel ?? null) || rig.glbPending) return;
    if (rig.glbObj) {
      rig.glbMixer?.stopAllAction();
      rig.group.remove(rig.glbObj);
      rig.glbObj = undefined;
      rig.glbMixer = null;
      rig.glbActions = null;
      rig.glbAction = null;
      rig.glbOverlayKey = null;
      rig.glbOverlayTimer = 0;
      rig.shootTimer = 0;
      rig.glbWeapon = null;
    }
    rig.glbModel = want ?? undefined;
    if (!want) {
      if (rig.bodyMesh) rig.bodyMesh.visible = true;
      if (rig.headMesh) rig.headMesh.visible = true;
      if (rig.glbMixer) {
        rig.glbMixer.stopAllAction();
        rig.glbMixer = null;
        rig.glbActions = null;
        rig.glbAction = null;
      }
      rig.glbWeapon = null;
      return;
    }
    rig.glbPending = true;
    void spawnCharacterModel(getCharacter(want), 1.8).then((obj) => {
      rig.glbPending = false;
      if (!obj || rig.glbModel !== want) return;
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.castShadow = false;
      });
      rig.group.add(obj);
      rig.glbObj = obj;
      // Bone-attached rifle so remote soldiers visibly hold their weapon.
      const rifle = attachRifleToSkeleton(obj, getGripTuning(want).anchorPos);
      if (rifle) rig.glbWeapon = createWeaponRig(obj, rifle, getGripTuning(want));
      if (rig.bodyMesh) rig.bodyMesh.visible = false;
      if (rig.headMesh) rig.headMesh.visible = false;
      this.setupGlbAnimation(rig, obj);
    });
  }

  /**
   * Builds the AnimationMixer/action map for a spawned GLB avatar from the
   * shared Bip01 soldier clip set; bind pose is kept when clips are missing.
   */
  private setupGlbAnimation(rig: GlbAnimRig, root: THREE.Object3D): void {
    if (rig.glbMixer || rig.glbObj !== root) return;
    void getSoldierAnimationClips().then((clips) => {
      if (rig.glbObj !== root || rig.glbMixer || clips.length === 0) return;
      const built = buildSoldierActions(root, clips);
      if (!built) return;
      rig.glbMixer = built.mixer;
      rig.glbActions = built.actions;
      rig.glbAction = null;
      rig.glbOverlayKey = null;
      rig.glbOverlayTimer = 0;
      const initial: SoldierActionKey =
        rig.deadPose && built.actions.has('death') ? 'death' : 'idle';
      const act = built.actions.get(initial);
      if (act) {
        act.play();
        rig.glbAction = initial;
      }
    });
  }

  /** Play a one-shot overlay (shoot/reload/hit) over the avatar's base pose. */
  private playOverlay(rig: GlbAnimRig, key: SoldierActionKey): void {
    const actions = rig.glbActions;
    if (!actions || rig.deadPose) return;
    const act = actions.get(key);
    if (!act) return;
    if (rig.glbOverlayKey === key && (rig.glbOverlayTimer ?? 0) > 0) return;
    if (rig.glbOverlayKey && rig.glbOverlayKey !== key) {
      actions.get(rig.glbOverlayKey)?.fadeOut(0.08);
    }
    const base = rig.glbAction ? actions.get(rig.glbAction) : null;
    if (base) base.fadeOut(0.1);
    act.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.08).play();
    rig.glbOverlayKey = key;
    rig.glbOverlayTimer = act.getClip().duration;
    if (key === 'shoot' && rig.glbWeapon) rig.glbWeapon.recoil = 1;
  }

  /** Triggers a one-shot shoot animation on a remote GLB avatar. */
  playShot(id: string): void {
    const rig = this.rigs.get(id);
    if (!rig?.glbActions || rig.deadPose) return;
    this.playOverlay(rig, 'shoot');
  }

  /** Advances all avatar mixers — call once per rendered frame. */
  update(dt: number, playerPos?: THREE.Vector3): void {
    for (const [, rig] of this.rigs) {
      const mixer = rig.glbMixer;
      const actions = rig.glbActions;
      if (!mixer || !actions || actions.size === 0) continue;

      // Overlay lifecycle.
      if ((rig.glbOverlayTimer ?? 0) > 0) {
        rig.glbOverlayTimer = (rig.glbOverlayTimer ?? 0) - dt;
        if (rig.glbOverlayTimer <= 0) {
          rig.glbOverlayTimer = 0;
          const overlay = rig.glbOverlayKey ? actions.get(rig.glbOverlayKey) : null;
          if (overlay) overlay.fadeOut(0.15);
          rig.glbOverlayKey = null;
          const base = rig.glbAction ? actions.get(rig.glbAction) : actions.get('idle');
          if (base) base.fadeIn(0.18);
        }
      }
      const overlayActive = (rig.glbOverlayTimer ?? 0) > 0;

      // Reload one-shot triggers on the rising edge of the reloading flag.
      if (rig.reloading && !rig.reloadWas) this.playOverlay(rig, 'reload');
      rig.reloadWas = Boolean(rig.reloading);

      let desired: SoldierActionKey = 'idle';
      if (rig.deadPose) {
        desired = actions.has('death') ? 'death' : 'idle';
      } else if (rig.crouch) {
        desired = rig.moving
          ? actions.has('crouchMove')
            ? 'crouchMove'
            : actions.has('walk')
              ? 'walk'
              : 'idle'
          : actions.has('crouchIdle')
            ? 'crouchIdle'
            : 'idle';
      } else if (rig.ads) {
        desired = actions.has('aim') ? 'aim' : 'idle';
      } else if (rig.moving) {
        desired = actions.has('run') ? 'run' : actions.has('walk') ? 'walk' : 'idle';
      }
      if (!actions.has(desired)) desired = 'idle';

      if (desired !== rig.glbAction) {
        const prev = rig.glbAction ? actions.get(rig.glbAction) : null;
        const next = actions.get(desired) ?? actions.get('idle');
        if (next && next !== prev) {
          if (overlayActive) next.play();
          else next.reset().fadeIn(0.18).play();
          if (prev) prev.fadeOut(0.18);
          rig.glbAction = desired;
        }
      } else if (!overlayActive) {
        const cur = actions.get(desired);
        if (cur && cur.weight < 0.99) cur.fadeIn(0.1);
      }
      mixer.update(dt);

      // Two-hand weapon constraint (IK + aim). Distance-gated like enemies.
      const w = rig.glbWeapon;
      if (w && (!playerPos || rig.group.position.distanceToSquared(playerPos) < 60 * 60)) {
        const activeKey =
          (rig.glbOverlayTimer ?? 0) > 0 && rig.glbOverlayKey
            ? rig.glbOverlayKey
            : rig.glbAction ?? 'idle';
        const reloadClip = actions.get('reload')?.getClip();
        const reloadT =
          rig.glbOverlayKey === 'reload' && reloadClip && reloadClip.duration > 0
            ? 1 - (rig.glbOverlayTimer ?? 0) / reloadClip.duration
            : -1;
        updateWeaponRig(w, {
          aim: rig.ads === true && !rig.deadPose,
          aimTarget: null,
          ik: rig.deadPose ? 0 : SOLDIER_IK_WEIGHTS[activeKey] ?? 1,
          reloadT,
          dt,
        });
      }
    }
  }

  dispose(): void {
    for (const [, rig] of this.rigs) {
      rig.glbMixer?.stopAllAction();
      this.scene.remove(rig.group);
      for (const m of rig.mats) m.dispose();
      const spr = rig.group.children.find((c) => c instanceof THREE.Sprite) as
        | THREE.Sprite
        | undefined;
      if (spr) {
        spr.material.map?.dispose();
        spr.material.dispose();
      }
    }
    this.rigs.clear();
  }
}
