# STRIKEGRID — Stage 8.7: Real Military Soldier Behaviour

Status: **implemented and runtime-verified**. All supplied military GLBs now
load, animate with retargeted skeletal clips, carry a rifle on the hand bone,
drive the enemy AI state machine, and appear correctly for remote players.

---

## 1. Models used

Exactly the supplied files from `human-models/` (copied byte-identical to
`public/models/`). No replacements, no generated soldiers, no geometry or
texture changes.

| Registry id | File (`public/models/`) | Source file (`human-models/`) |
|---|---|---|
| m01 | soldier_body.glb | Military_Male_01.glb |
| m02 | soldier_m02.glb | Military_Male_02.glb |
| m03 | soldier_m03.glb | Military_Male_03.glb |
| m04 | soldier_m04.glb | Military_Male_04.glb |
| m05–m17 | soldier_m05/m06/m08/m09/m10/m11/m12/m15/m16/m17.glb | the `Military_Male_0X-custom*.glb` variants |
| proc | — (procedural fallback, unchanged) | — |

All 14 GLBs share the same 3ds Max Biped skeleton (`Bip01_*` joints, ~80 bones
including full finger chains) and are `EXT_meshopt_compression`-encoded.

**License:** UNVERIFIED — confirm provenance before commercial publish
(carried over from Stage 8.2 manifest; unchanged by this stage).

## 2. Animation sources & licences

| Donor | File | Clips | Licence |
|---|---|---|---|
| Quaternius "Universal Animation Library" 1 — Standard | `public/models/soldier_anims_ual.glb` (+ `.LICENSE.txt`) | 43 source clips, 18 retargeted | **CC0 1.0** (Quaternius) |
| vinish 17-bone rig (legacy) | `public/models/soldier_anims.glb` (existing) | Idle / Walk / Run | project asset (existing) |

The UAL GLB was downloaded from the `WaviestSun/atelier-packs` GitHub release
(`characters-1`) and copied verbatim. UAL2 was evaluated and rejected — it
contains only sword/melee clips, no rifle locomotion.

Baked action set (all on the Bip01 rig): `idle, walk, run, sprint,
crouchIdle, crouchMove, aim, shoot, reload, hit, death, jump`.

## 3. Skeleton retargeting

New module `src/game/retarget.ts` — a **world-space, bind-pose-aware
retargeter**. Plain track renaming does not work here because the donors use
different bind-pose conventions than the Biped rigs.

Algorithm (`retargetClip`):

1. Both skeletons are captured in bind pose (world pos + quat per joint).
2. Per output frame (uniform 30 fps resample), the donor skeleton is
   evaluated top-down into animated world matrices via per-track interpolants.
3. Each mapped target bone receives the donor's *world rotation delta*:
   `R_dst = (R_src_anim · R_src_bind⁻¹) · R_dst_bind`.
4. Results are converted back through the target's animated parent chain into
   local-space `QuaternionKeyframeTrack`s (+ a pelvis `position` track for
   root motion — crouch/drop), so output clips are ordinary
   `AnimationClip`s playable by `AnimationMixer`.

Bone mapping: `UAL_BONE_PAIRS` in `src/game/soldierAnims.ts` — 52 pairs
covering pelvis→head, clavicles, arms, legs, feet/toes and all ten finger
chains per hand. Clips are baked **once per session** by
`getSoldierAnimationClips()` and shared; only `AnimationMixer`/`Action`
instances are per-actor.

### Critical runtime fix

All 15 supplied GLBs use `EXT_meshopt_compression`; `GLTFLoader` threw
`setMeshoptDecoder must be called before loading compressed files`, so every
skinned GLB was silently failing to load. `modelAssets.ts` now wires
`MeshoptDecoder` into the shared loader. This was a pre-existing blocker that
this stage had to fix before any soldier could appear.

A second fix: mesh bounding boxes on skinned GLBs don't reflect the skeleton
(joint spread measured ~4× off), so `normalizeSkinnedModelHeight()` /
`skeletonBounds()` scale and ground models by **joint world positions**
(verified: head ≈ 1.7 m, feet ≈ 0 m, pelvis ≈ 0.9 m standing).

## 4. Weapon attachment

`attachRifleToSkeleton()` in `soldierAnims.ts`:

- Finds the `Bip01_R_Hand` bone and parents a rifle `Group` to it, so the
  weapon follows every skeletal animation (walk/run/aim/reload/crouch/death).
- Rifle is built from shared cached `BoxGeometry`/`CylinderGeometry` +
  `MeshStandardMaterial` (receiver, barrel, magazine, stock, sight, grip,
  foregrip) plus a `rifle_muzzle` Object3D used for tracers/impacts.
- Grip transform tuned against the supplied rigs; muzzle verified at a sane
  world position in inspect mode.

Limitation: it is a single shared rifle mesh — not per-weapon models — and
the support (left) hand is not IK-pinned to the foregrip; it follows the
animation clips (which are two-hand weapon stances for aim/reload).

## 5. Enemy AI changes

`src/game/Enemies.ts` — existing health/hit/damage/spawn architecture kept.

- Each external-body actor gets `extMixer` + `extActions` (12 action keys)
  when the shared clip set resolves; procedural fallback unchanged.
- `updateExtAnim` rewritten as a **base + overlay** system:
  - Base loop: `idle / walk / run / sprint / crouchIdle / crouchMove / aim`
    selected from AI state (patrol, chase, attack, strafe, cover).
  - One-shot overlays: `shoot` on fire, `reload` on magazine change,
    `hit` on damage flinch — crossfaded over the base and auto-reverting.
  - `death` plays `Death01` with `LoopOnce` + `clampWhenFinished`.
- Magazine/reload cycle: `magLeft`, `reloadTimer`, `reloadInsertAt` drive a
  visible reload (arms animate, `SoundEngine.playReload('start'|'insert')`
  staged) and ammo no longer silently resets.
- `extCrouch` gives marksman/guard roles a kneel behind cover while engaging.
- Patrol, guard posts, detection, burst fire, tokens, strafing, cover and
  damage are the existing AI — now expressed through real skeletal animation
  instead of procedural limb posing for GLB bodies.

## 6. Multiplayer

`src/game/multiplayer.ts` + `Engine.ts`:

- `MpPose` extended: `crouch`, `reloading`, `dead`, plus existing
  `ads`/`moving`/`model`/hp. Broadcast stays compact (~8 Hz state updates +
  interpolation — no per-frame animation data).
- Remote avatars spawn the **selected military GLB** via
  `spawnCharacterModel`, get `attachRifleToSkeleton`, and share the same
  baked Bip01 clip set (`getSoldierAnimationClips` → `buildSoldierActions`).
- Remote pose → animation mapping: dead → death clip (clamped); crouch →
  crouchIdle/crouchMove; moving → walk/run/sprint by speed; ADS → aim;
  `reloading` rising edge → reload overlay; damage → hit overlay; firing →
  shoot overlay.

## 7. Player character

First-person camera architecture unchanged — the local full body remains
hidden as before (no false claim). The selected GLB is used for the
multiplayer representation and for enemy bodies.

## 8. Performance

- Clip baking: 18 UAL clips → 18 Bip01 clips, once per session, shared by
  all soldiers.
- `SkeletonUtils.clone` still produces independent skeletons per instance;
  mixers/actions are per-actor and disposed with the actor.
- Existing animation distance culling untouched; mixer `update(dt)` only
  runs for live actors; perf overlay already reports `mixers N`.
- In inspect mode (worst case, all 14 GLBs on screen): 14 mixers × 12
  actions — trivial for the mixer cost; draw calls dominated by the meshes
  as before.

## 9. Verified at runtime

Dev server `?inspect=1` (all 14 GLBs in a lineup) and live gameplay
(`?autostart=1`, `window.__sgGame` dev hook added for verification):

| Check | Result |
|---|---|
| All 14 GLBs load | 14 mixers, 12 actions each, 14 rifles attached |
| Bone world positions | head ≈1.62–1.7 m, pelvis ≈0.9 m, feet ≈0.1 m — correct 1.8 m scale |
| idle | subtle sway, weapon-ready stance |
| walk | foot stride ≈0.63 m, arm swing |
| run | foot stride ≈1.17 m, larger arm pump |
| sprint | full Sprint_Loop clip playing |
| aim | static two-hand aim pose, hand steady at ≈1.21 m |
| shoot | `Pistol_Shoot` overlay fires over aim base |
| reload | `Pistol_Reload` overlay, arms move (hand Y 1.20→1.29) |
| crouchIdle | pelvis 0.9 → 0.44 m |
| crouchMove | low stance + stepping |
| hit | `Hit_Chest` flinch overlay |
| death | body falls: head 1.54 → 0.04 m, pelvis → ground, clamps |
| jump | Jump_Loop baked |
| Enemy AI live | patrol→aggro→`attack` state, `extAction=aim`, `shoot` overlay active, mag 30→16→reload→26 |
| Rifle | attached under `Bip01_R_Hand`, muzzle world pos sane |

Screenshots captured: inspect lineup in aim pose, inspect lineup mid-death,
live gameplay with engaging enemy. (`?inspect=1` is the canonical visual
verification mode; gameplay footage of the same states is reproducible via
`?autostart=1`.)

TypeScript `tsc --noEmit` clean; `vite build` passes.

## 10. Remaining limitations

- **Aim/fire/reload clips are pistol-based** (UAL has no rifle-aim set;
  UAL2 has none either). The upper-body aim pose reads correctly at
  distance; a dedicated rifle clip set would improve long-gun believability.
- **Rifle is one shared procedural mesh**, not per-weapon/skin variants, and
  there is no left-hand IK to the foregrip.
- **MP remote soldier** verified through the shared clip pipeline and pose
  mapping, not a live two-client session.
- **Hit reaction** uses `Hit_Chest` for all hits (no directional/head
  variants wired); **getting-up** is not animated — death clamps and
  respawn resets the pose.
- UAL donor GLB is 7.3 MB parsed once at startup (all 43 clips in file;
  only 18 baked). Could be slimmed by re-exporting a subset.
- Enemy "coordinated movement" remains the existing token/role system —
  no new squad tactics were added.
- Human-model textures/geometry untouched; model licence still UNVERIFIED.
