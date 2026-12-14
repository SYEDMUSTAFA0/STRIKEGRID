# STRIKEGRID current-state audit

Audit date: 2026-12-11. Scope: repository, source, supplied assets, build/tests, and a browser launch attempt. No game/source files were changed.

## Executive result

STRIKEGRID is a substantial vertical slice, not yet a polished modern military FPS. It has a coherent Three.js engine, a playable solo wave loop in code, a Sector 09 level definition, procedural weapons/effects, menus/HUD, optional GLB loading, and offline multiplayer plumbing. The strongest evidence is static: `npm run lint`, `npm run build`, and all 16 rules tests pass.

The requested browser verification could not be completed. The local page was reached at `http://localhost:3000/?map=dusk_yard&autostart=1`, but the browser surface timed out while reading the loaded frame tree. Therefore movement, shooting, reload, enemy combat, mission completion, pause/settings, console errors, and measured GPU performance remain unverified in a real browser run.

## Repository/system map

- React entry: `src/main.tsx` → `src/App.tsx`.
- Runtime: `src/game/Engine.ts`, `World.ts`, `Player.ts`, `Enemies.ts`, `Weapons.ts`.
- Campaign: `mission.ts`, `rules.ts`, campaign docs, HUD/menu integration.
- Rendering: WebGLRenderer, EffectComposer, bloom, grade shader, OutputPass, PMREM RoomEnvironment, configurable shadows.
- Content: procedural geometry/materials plus optional `/public/models/*.glb` assets; GLTFLoader uses Meshopt and KTX2 support.
- Front end: HUD, menus, character selection, auth/profile, friends/lobby, chat, voice, touch controls.
- Platform: CrazyGames SDK adapter with local fallback; same-browser BroadcastChannel multiplayer; optional Supabase/Firebase REST adapters.

## Verified

- TypeScript no-emit check passed.
- Production Vite build passed.
- 16 deterministic rules tests passed.
- Build output: 1.52 MB minified JS chunk, 57.5 KB Basis JS, 527 KB Basis WASM, 65 KB CSS.
- The build emits a Vite warning about `__dirname` in `vite.config.ts` and a chunk-size warning.
- Source contains diagnostics for FPS, frame time, draw calls, triangles, geometry/texture counts, mesh/shadow counts, enemy count, animation mixers, loaded GLBs, and resolution, toggled with F3.

## Current strengths

- Clear separation between UI, engine, world, actors, weapons, audio, and platform services.
- Good deterministic helpers for collision, ramps, spread, damage, waves, zones, radiation, and mission result scoring.
- Reusable pooled VFX and shell/smoke/explosion objects show awareness of allocation pressure.
- Collision/raycast targets are explicitly maintained; Player has XZ sliding resolution and ramp/step handling.
- Soldier model normalization, animation retargeting, vehicle wheel/turret helpers, and fallback paths are thoughtfully scaffolded.
- Settings expose sensitivity, quality, mute, map, weapon skin, mode, tier, level, and friendly fire.

## Current weaknesses/blockers

- Runtime launch was not observable through the browser automation surface; the reported hanging is not cleared.
- Campaign data declares `kill` and `interact` objectives, but `MissionDirector.update()` advances only `reach`. Engine calls the director with position only. M2/M3/M4 objective chains therefore cannot complete as authored.
- Mission progression is mostly radius checks; no robust objective-specific target identity, interaction target, trigger feedback, checkpoint/restart system, or save/resume contract is evident.
- Visual quality is driven largely by primitive geometry, procedural materials, bloom and colored lights. Asset provenance and fidelity are mixed, with many stylized/civilian variants beside military assets.
- All six maps are named in settings, while Sector 09 is the only authored campaign map. Several environments are likely theme variants rather than production-grade spaces.
- Online features are broad but operationally unverified and intentionally permissive in the documented backend examples; multiplayer is peer/message based, not authoritative.

## Risk rating

High: runtime hang, incomplete campaign objective semantics, visual art-direction mismatch, and unmeasured performance. Medium: asset licensing/provenance, multiplayer trust/cheat resistance, mobile/touch quality, and long-session disposal/leak behavior.

