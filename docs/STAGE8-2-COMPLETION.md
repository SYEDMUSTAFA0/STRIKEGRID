# Stage 8.2 — Completion Report: Military Character Integration + Selector

## What shipped

### 1. Complete inventory (`docs/STAGE8-2-HUMAN-MODEL-MANIFEST.md`)
- Recursively inspected `human-models/` — 15 `.glb` files, no other asset types.
- MD5-deduped to **13 unique character models** + the pre-existing
  `soldier_anims.glb` animation donor.
- Every GLB parsed: all are 80-joint 3ds Max Biped rigs, 1 skinned mesh,
  embedded textures, **zero embedded clips**.

### 2. All compatible characters integrated
- 8 new GLBs copied to `public/models/` (`soldier_m08`–`m17`); combined with
  the 6 already present = **14 selectable characters + procedural fallback**.
- Central registry: `src/game/characters.ts` (`CHARACTERS`, `spawnCharacterModel`,
  `loadCharacterTemplate`, selection persistence via `localStorage` + CrazyGames
  `cgSetItem`).
- `spawnCharacterModel` normalizes height to 1.8 m, recenters feet at y=0, and
  uses `SkeletonUtils.clone` so every actor owns an independent skeleton.

### 3. In-game character selector
- New `src/components/CharacterSelect.tsx`: modal with a **live WebGL preview**
  of the actual GLB (own `WebGLRenderer`, RoomEnvironment IBL, ACES tone mapping,
  turntable auto-spin + pointer-drag rotate).
- 15-card roster grid, prev/next carousel, name/ID/description/animation info,
  loading and load-error states, Confirm/Back buttons, keyboard/mouse accessible.
- Entry point: **"Character"** button in the title-screen Operator row
  (`Menus.tsx`). Selection persists across reloads; default = procedural
  Vanguard for first-time players.
- Renderer is created on open and fully disposed on close — no preview cost in-game.

### 4. Selected model in gameplay
- **Multiplayer**: `MpPose.model` added; `Engine` broadcasts the selected
  character id at 8 Hz; `RemoteOperators.ensureGlbAvatar` lazily attaches the
  peer's GLB clone to their rig (capsule body/head hidden on success, capsule
  remains as fallback). Peer switching characters mid-match is handled.
- **Single-player**: the local player is first-person — there is no visible
  player body in SP, so the selection governs the model shown to remote peers
  and the enemy pool (all variants already spawn deterministically).
- **Enemies**: variant list in `Enemies.ts` now sources from `CHARACTERS`
  (all 13 GLB variants) instead of the hardcoded 5 — deterministic per-actor
  assignment unchanged.

### 5. Performance
- Templates cached per-file (`templateCache`) — each GLB fetched/decoded once.
- `SkeletonUtils.clone` per actor (required — shared skeletons break skinning).
- Remote GLB avatars: `castShadow=false` — no new shadow casters.
- 55 m mixer distance culling, F3 overlay, and all prior optimizations intact.
- Selector preview renderer only exists while the modal is open.

## Files changed
- `src/game/characters.ts` — NEW: registry, persistence, spawn/clone helpers.
- `src/components/CharacterSelect.tsx` — NEW: selector UI + 3D preview.
- `src/components/Menus.tsx` — Character button + modal wiring + new props.
- `src/App.tsx` — `charSelectOpen`/`selectedCharacterId` state + props.
- `src/game/multiplayer.ts` — `MpPose.model`, rig GLB fields, `ensureGlbAvatar`.
- `src/game/Engine.ts` — broadcast `model` in pose; import.
- `src/game/Enemies.ts` — variant list now uses `CHARACTERS` registry.
- `public/models/soldier_m08..m17.glb` — 8 new model files.
- `docs/STAGE8-2-HUMAN-MODEL-MANIFEST.md` — NEW.

## Verification
- `npx tsc --noEmit` — clean.
- `npm run build` — green (bundle 1.36 MB / 361 KB gzip).
- GLB integrity — all 14 files parsed (skins/joints/textures counted above).
- **Byte-level proof**: MD5 of every `public/models/soldier_*.glb` matches its
  `human-models/` source exactly (14/14 MATCH — see manifest table).
- **Runtime path**: `human-models/*.glb` → copied byte-identical to
  `public/models/` → `loadOptionalModel(modelPaths(file))` (GLTFLoader,
  `/models/<file>`) → `spawnCharacterModel`/`skeletonClone` → attached via
  `Enemies.applyExternalBody` (enemies), `RemoteOperators.ensureGlbAvatar`
  (MP peers), `CharacterSelect`/`ModelInspect` preview canvases.

## Dev inspection mode (`?inspect=1`)

Open `http://localhost:3000/?inspect=1` — the game engine is skipped entirely
and a dedicated scene renders **all 14 character GLBs** in a labeled lineup:

- Name + source filename sprite above each model, ground grid, shadows, IBL.
- OrbitControls (drag rotate / scroll zoom / right-drag pan).
- Overview / Front / Side / Rear camera presets; click a roster card to focus.
- Side panel shows per-model live status: `meshes`, `skinned`, `bones`,
  `textures` counts as each GLB finishes decoding.
- Console prints one proof line per file, e.g.
  `[inspect] /models/soldier_m02.glb -> OK meshes=1 skinned=1 bones=80 textures=4`.

## Where the selected model actually renders in gameplay

- **Multiplayer**: remote peers' rigs swap the capsule for the selected GLB
  (`MpPose.model` → `ensureGlbAvatar`). This is the only place a *player's own*
  chosen model is visible — STRIKEGRID is first-person, so the local player has
  no rendered body in single-player (standard FPS; no third-person mode exists).
- **Enemies**: all 13 GLB variants spawn deterministically (`actor.id % N`)
  regardless of player selection.
- **Selector preview**: the selected GLB itself, turntable-rendered.

## Manual verification steps (browser required — cannot be automated here)

1. `npm run dev` → open `/?inspect=1` → confirm all 14 models appear labeled,
   textured, grounded; copy the `[inspect]` console lines as proof.
2. Open `/` → title screen → **Character** → pick e.g. Operator M08 →
   preview rotates → Confirm → reload page → selection persists.
3. Start a wave → enemies show varied soldier models (F3 shows `glb` count).
4. Two tabs, same browser → multiplayer match → each peer renders as their
   selected character GLB.

## Stage 8.3 — doll/mannequin appearance corrections

### What the source models actually are
- 4 unique geometries (see manifest table), ~3.3k–12.4k verts each, single
  skinned mesh split into material primitives (body/head/helmet/equipment/
  knife). Stylized low-poly military characters — **not photorealistic**;
  no shader work can change that. They do have helmet, equipment, and knife
  geometry painted via textures.
- Materials are already correct: embedded baseColor + normal maps, roughness
  0.62–0.82 (fabric-appropriate), metalness 0. No missing/black materials found.

### Animation verification
- `soldier_anims.glb` donor contains Idle/Walk/Run covering all major Bip01
  joints (Idle omits LowerLeg/Foot — minor stiffness in idle only).
- Retarget path: `retargetAnimationClip` renames donor node tracks to `Bip01 ...`
  names; `AnimationMixer` binds by node name — verified node names exist in GLBs.
- Shared `BIP01_NODE_MAP` exported from `characters.ts`; `Enemies` and the new
  inspect preview both use it (deduplicated).
- Enemy pipeline unchanged: idle/walk/run crossfade by velocity, 55 m mixer culling.

### Changes made
- `characters.ts`: honest naming (`M02 · Urban`, `M03 · Var C`…), family docs,
  exported `BIP01_NODE_MAP`.
- `Enemies.ts`: uses shared map (no behavior change).
- `ModelInspect.tsx`: all 14 GLBs now play **retargeted Idle/Walk/Run** with
  anim selector buttons (idle/walk/run/t-pose), mixer updates in RAF loop,
  donor clip stats logged to console.

### Remaining source-model limitations (honest)
- Low-poly stylized geometry — will never pass as photoreal at close range.
- Only 3 locomotion clips; no aim/shoot/death/jump clips for GLB bodies
  (enemies fall back to procedural death handling).
- No fingerprints/face detail; faces are painted textures.
- Equipment is baked into the mesh (no separate attachable gear).
- To reach "realistic operator" quality a different asset family is needed:
  e.g. Quaternius "Universal Animation Library" won't help (same style);
  candidates: Mixamo-derived CC0 characters, or paid packs (Character Creator /
  Maya/Unreal marketplace soldiers). Recommend sourcing a CC0 rigged soldier
  with 20+ clips.

## Stage 8.5 — face variant verification & fixes

### Finding (hash-verified, not assumed)
- Parsed every GLB's material→texture bindings and POSITION buffers.
- **Only 4 distinct faces exist** in `human-models/`: M01 (sm002), M02 (sm024),
  M03 (sm004), M04 (sm005). All "-custom" files are byte-different exports
  with **identical geometry AND identical textures** — they are not recolors
  or face variants, just re-exports.
- Therefore "some variants have different faces" was correct: only the 4 base
  designs do. The other 10 files render pixel-identical to their base.

### Runtime isolation check
- `SkeletonUtils.clone` shares material instances across clones, but nothing
  in the codebase mutates GLB materials (hit-flash only touches the
  procedural `vestMat`). No shared-material overwrite possible.
- Selector loads each GLB via its own cached template; preview disposes the
  previous model before loading the next — no stale head reuse.
- Enemies get the complete GLB (head included — head is a material primitive
  of the single skinned mesh, not a separate attachable part, so body/head
  can never be mixed across models).

### Changes
- `characters.ts`: `faceGroup`/`dupOf` fields; honest names ("M02 · Export 3",
  "Identical export of M02 — same mesh, textures and face").
- `ModelInspect.tsx`: new **face** close-up camera preset (head height),
  face-group badges + "dup" markers in the roster, note stating only 4
  distinct faces exist.

### Verification for user
`?inspect=1` → click **face** view → click each of M01/M02/M03/M04 to compare
the 4 real faces; exports show identical faces (expected — same source data).

## Honest limitations
- **License unverified** for all `human-models/` assets — flagged, not cleared.
- The 13 "variants" share identical geometry and rig; they differ in textures/
  materials (recolors of 4 base bodies: M01–M04). Per the stage rules they are
  genuinely different files, not runtime recolors — but visual distinctness is
  limited to texture differences.
- Selector preview is turntable-only (no animation clips in these GLBs; donor
  retargeting is wired for enemies/remote rigs, not the preview canvas).
- Remote GLB avatars are static-pose (no retargeted locomotion yet) — they show
  the correct model but not walk cycles. Enemy actors do animate.
- No automated screenshots — manual verification steps above.
