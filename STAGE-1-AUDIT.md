# STRIKEGRID — Stage 1 Foundation Audit & Changes

Date: 2026-11-24
Scope: source archive `STRIKEGRID.zip`; no live deployment or CrazyGames portal credentials were supplied.

## Project inventory (verified from source)

- Frontend: React 19 + TypeScript
- Renderer: Three.js 0.187 / WebGL
- Build tool: Vite 8
- Game systems: `Engine.ts`, `World.ts`, `Player.ts`, `Enemies.ts`, `Weapons.ts`, `Audio.ts`, `vehicles.ts`
- Maps declared in `src/game/types.ts` and `src/game/rules.ts`: Sector 09 / Dusk Yard, Arctic Outpost, Desert Compound, Neon Docks, Highland Ridge, Sunken Foundry (6 total)
- Weapon IDs declared in `src/game/types.ts`: 8
- Existing CrazyGames HTML5 SDK v3 script and wrapper are present.
- No `public/` directory or bundled `.glb` / `.gltf` model files were present in this archive. `src/game/modelAssets.ts` supports optional models only when `VITE_EXTERNAL_MODELS=true` and matching files are placed under `public/models/`.
- `src/game/multiplayer.ts` uses `BroadcastChannel` for match-room messages. That enables same-browser / multi-tab testing; it is not internet multiplayer. `onlinePresence.ts` can use Supabase/Firebase for presence and related lobby services, but the inspected match transport itself is not a remote realtime match relay.

## Stage 1 changes applied

1. **CrazyGames SDK initialization order**
   - `src/main.tsx` now awaits `initCrazyGames()` before calling SDK game/data modules.
   - Calls `cgLoadingStart()` after SDK initialization.
   - Hydrates SDK-backed profile/friend data before mounting React.
   - `App.tsx` retains `cgLoadingStop()` after the Three.js engine is constructed.
   - This makes the initial loading measurement sequence: SDK init → loadingStart → data hydration → engine creation → loadingStop.

2. **Idempotent SDK initialization and mute listener registration**
   - `src/game/crazygames.ts` now shares one SDK initialization promise.
   - A listener supplied later by the React app is still registered and receives the current mute state.
   - This fixes the previous early-return behavior where a prior initialization could prevent a later React mute callback from being attached.

3. **Project identity**
   - `package.json` and the root package-lock metadata now identify the package as `strikegrid` version `1.0.0`.
   - `index.html` title and description now use STRIKEGRID branding.

4. **Documentation accuracy**
   - README now lists all six map IDs/names rather than describing only the first three.

## Validation performed

- TypeScript/TSX syntax transpilation: 30 source files parsed, zero syntax diagnostics.
- Rules test suite: 16 passed, 0 failed. The test and rules TypeScript files were transpiled with the globally available TypeScript compiler and executed with Node's test runner.
- JSON parsing: `package.json`, `package-lock.json`, `tsconfig.json`, and `metadata.json` parsed successfully.
- Full Vite production build and full-project typecheck: **not completed**. A clean `npm ci` did not complete within the available execution window; offline install also stopped because the npm cache lacks the locked `ws@8.23.0` tarball. The extracted working copy therefore does not have a complete dependency tree. Do not treat syntax transpilation as a substitute for `npm run build` or `npm run lint`.

## Known blockers / next-stage work

- Realistic character, weapon and vehicle GLB assets are not included. Do not enable `VITE_EXTERNAL_MODELS` until the referenced assets exist and their licenses are verified.
- Match networking is local BroadcastChannel transport, not true cross-device internet multiplayer. A real authoritative/relay transport, server validation, reconnect handling and latency testing are separate work.
- Visual quality redesign has not yet been implemented. Stage 1 is a foundation/integration correction, not a claim that the CrazyGames rejection issue is resolved.
- Need a clean dependency install, production build, browser runtime QA, and CrazyGames SDK portal test before resubmission.
- The supplied shared ChatGPT URL only exposed a login shell when opened; its conversation contents were not accessible for this audit.

## Recommended Stage 2

Start with a playable vertical slice on Sector 09:
1. Lock a realistic art direction and asset budget.
2. Replace one enemy character and the active first-person rifle with licensed, optimized assets.
3. Upgrade a small, representative section of Sector 09 (materials, lighting, cover readability, environment props).
4. Preserve the current combat loop while adding animation, hit feedback and spatial audio.
5. Measure frame time and initial download size before expanding the art pass.
