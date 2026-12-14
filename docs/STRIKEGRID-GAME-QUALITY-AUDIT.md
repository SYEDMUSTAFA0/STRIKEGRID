# STRIKEGRID — Game Quality Audit (Phase A)

Date: 2026-12-08 · Auditor: Devin · Build inspected: `dusk_yard` ("Sector 09") at `?autostart=1`, level 1.

## 1. Engine & rendering architecture

- **Stack:** Vite + React 19 + TypeScript + Three.js 0.187. Single-page app; all gameplay is imperative Three.js inside `src/game/`, React only renders menus/HUD (`src/App.tsx`, `src/components/`).
- **Renderer:** `THREE.WebGLRenderer`, ACES tone mapping, PCFSoft shadows, `EffectComposer` with `UnrealBloomPass` + custom cinematic grade shader (vignette/grain/CA) + `OutputPass`. Software-GL (SwiftShader) detection disables shadows/composer.
- **Dynamic resolution:** `Engine.adaptResolution()` samples frame time every ~90 frames and steps pixel ratio down/up (target ~50 fps).
- **Diagnostics:** F3 toggles an on-screen overlay (fps avg/min, frame ms, draw calls, tris, geometries, textures, mesh + shadow-caster census, enemy/mixer/GLB counts, resolution). `window.__sgEngine` exposes the engine for QA scripts (`scripts/capture.mjs`).
- **Asset pipeline:** GLBs loaded once via `loadOptionalModel`/`modelAssets.ts` (GLTFLoader + KTX2/Basis transcoder from `public/libs/basis`), cloned per placement. `configureModelLoader(renderer)` wired in Engine.

## 2. World / level architecture

- `World.ts` (~4,500 LOC) procedurally builds one of **6 maps** (`MapId`): `dusk_yard`, `arctic_outpost`, `desert_compound`, `neon_docks`, `highland_ridge`, `sunken_foundry`. Each `build*()` places sky dome, lights, ground plane (Poly Haven PBR sets: asphalt/concrete/metal), zones, props, spawn points and AI waypoints.
- Collision = 2D AABB obstacle list + ramp colliders + `getSurfaceFloorHeight`; raycast targets list for bullets/LOS. Destructible props (crates/barrels) with explosive barrels.
- Shared zone builder `buildSharedZonesAndVehicles()` gives every map the same 5-zone template: landing helipad (south), enterable tactical building (west), forest (east), restriction fence (north), plus 4 drivable tactical vehicles and a patrol truck.
- **Sector 09 = `dusk_yard`** is "Dusk Yard": container stacks, catwalks, gantry crane, warehouse *canopy* (not a building), scattered GLB dressing (`placeSector09Props`: tank/APC/MRAP/truck, container-proz, trees, houses, street props).

## 3. Why it looks/feels like a prototype — findings

1. **No art direction / no place identity.** Sector 09 is a generic dusk-lit container yard. The requested "industrial military port" (checkpoint, depot, command facility, extraction) does not exist. Zones are gameplay rectangles (`getZoneAt` is pure x/z thresholds), not designed spaces.
2. **Set dressing is scattered, not composed.** `placeSector09Props()` drops ~40 GLBs at hand-picked coordinates with no road network, no sight-line logic, no landmarks. Houses (`house-*.glb`) and sports cars sit inside a military compound — tonal clash.
3. **"Warehouse" is a canopy.** North area has columns + roof slab only — no walls, no interior, no doors. Fails the "accessible warehouse" requirement.
4. **Vehicles are static set dressing** for Sector 09 (`placeStaticGlb`, `collide:true`); the 4 *drivable* vehicles per map are low-poly procedural `addTacticalVehicle` models, not the supplied `vechicle-models/` GLBs. Tank/APC turrets do track the player (Stage 8.9) but hulls can't be driven.
5. **No campaign.** Game mode is wave-survival only (`spawnWave`, 3 waves/level, 8 levels). "MISSION BRIEF" in the menu is static flavor text ("OBJECTIVE: SURVIVE"). No objectives, no extraction, no mission flow, no story.
6. **Enemy AI** is state-machine (patrol/alert/attack/ko) with roles (rusher/rifleman/marksman) and GLB soldier models + retargeted anims — functional but encounters are spawn-wave driven, not authored.
7. **Progression** = level/tier selection + weapon skins + character select; no unlocks, ratings, or mission rewards.
8. **Performance baseline (measured, SwiftShader headless — software rasterizer, worst case):**
   - `dusk_yard` in-game: **~1,564 draw calls, ~772k triangles, 1,194 geometries, 248 textures**, 1564 draws is the dominant cost.
   - rAF throughput under SwiftShader ≈ 0.4–14 fps depending on scene; on a real GPU this is still far above a healthy draw-call budget for 60 fps. Shadow pass roughly doubles draw calls (small clutter casts shadows only >1.6 m, good, but GLB props each add several draws).
   - GLB count loaded at runtime: all optional models fetched eagerly per map placement; clones share geometry but materials/textures are per-clone where `placeStaticGlb` doesn't dedupe.
9. **Multiplayer** exists (WebRTC mesh, lobbies, squads, voice) — out of scope for the campaign overhaul but must not regress.
10. **Audio** (`Audio.ts`, 654 LOC) covers weapons/reload/footsteps/explosions/wave stingers; no mission radio chatter or objective stingers yet.

## 4. Asset inventory (verified on disk)

- `human-models/` → `public/models/soldier_*.glb` (14 military males, Biped rig) + `soldier_anims_ual.glb` (CC0 UAL clips, retargeted). License UNVERIFIED per Stage 8.2 manifest.
- `vechicle-models/` → 64 GLBs → 12 unique vehicles: tank, APC 8x8, MRAP 4x4, cargo truck 6x6 (military); rest civilian cars/bikes. KTX2 fixed; 64/64 load.
- Environment GLBs in `public/models/`: houses ×5, containers, trees ×5, bushes/ferns/stumps, street props (barrier, pole, billboard, dumpster), `abm-TerrainWalls01_Art`.
- PBR texture sets (Poly Haven): asphalt, concrete, metal (diff/nor/rough/ao).
- Weapons: procedural + `weapon-*.glb` models; 8 weapon slots.

## 5. Bugs / risks observed

- Port 3000 conflict is environmental, not a game bug.
- Headless/SwiftShader run exposes heavy jank; on hidden tabs rAF throttles (expected).
- `placeStaticGlb` clones entire GLB scenes — no instancing for repeated props (containers/trees/barriers), a draw-call multiplier.
- `house-*` and sports-car props inside the military map hurt cohesion (documented, to be removed from Sector 09).

## 6. Audit conclusion

The codebase has strong *systems* (combat, AI, vehicles, MP, animation retargeting, perf diagnostics) but weak *art direction* and *mission design*. The highest-leverage fix is not more assets — it is (a) a composed, zone-driven Sector 09 layout, (b) a mission/objective layer on top of existing combat, (c) draw-call reduction via instancing/LOD, (d) UI that presents it as a campaign.
