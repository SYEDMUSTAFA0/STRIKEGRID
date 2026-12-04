# STAGE 8.6 — Vehicle Model Integration Report

## Root cause: why the cars looked white

The "white-patterned placeholder cars" were **not** the downloaded models at all.
Four legacy files in `public/models/` — `suv.glb`, `truck.glb`, `car.glb`,
`vehicle.glb` (pre-existing Kenney `k-car-*` exports, provenance unverified)
reference their texture as an **external URI** (`Textures/colormap.png`) that
does not exist in the repo. `GLTFLoader` cannot resolve it, so every material
renders with a default white base color.

Worse, `vehicles.ts` listed those files **first** in every fallback chain, so
they always won over the real downloaded models:

- SUV: `suv.glb` (broken) → `car-suv.glb` (real) — broken one loaded first
- Pickup: `truck.glb` (broken) → `cargo-truck-6x6.glb` (real)

Secondary bug: `queueOptionalVehicleModel()` **hid the GLB's own wheel meshes**
(`wheel-*` node names) while keeping the procedural wheel assembly — so even
when a correct GLB loaded, its wheels were stripped and replaced by wheels
positioned for the procedural body, which mismatched the GLB proportions.

## Task 1 — Folder inspection (`vechicle-models/`)

57 `.glb` files inspected (GLB JSON chunk parsed: meshes, primitives,
materials, textures, images, animations, node names). All files embed their
textures (`image/webp` or `image/jpeg`+`image/png`, zero external URIs).

### Military (vinish.dev, embedded JPEG/PNG textures)

| File | Size | Meshes | Prims | Mats | Tex/Img | Wheels | Turret | Anim |
|---|---|---|---|---|---|---|---|---|
| `apc-8x8.glb` | 643 KB | 4 | 20 | 11 | 11/11 | Wheel_1R..4L (8, separate) | Turret+Gun nodes | 0 |
| `battle-tank.glb` | 1.96 MB | 3 | 16 | 10 | 13/13 | track wheels (named) | Turret+Gun nodes | 0 |
| `mrap-4x4.glb` | 756 KB | 4 | 16 | 9 | 9/9 | Wheel_FR/FL/BR/BL | Turret+Gun nodes | 0 |
| `cargo-truck-6x6.glb` | 1.03 MB | 2 | 13 | 10 | 9/9 | Wheel_FR..BL (6, separate) | none | 0 |

### Civilian — Kenney car-kit (embedded WebP atlas, 1 material each)

| File | Size | Meshes | Mats | Tex/Img | Wheel nodes |
|---|---|---|---|---|---|
| `car-kit-suv.glb` | 62 KB | 4 | 1 | 1/1 | wheel-back, wheel-front-left/right (separate) |
| `car-kit-police.glb` | 60 KB | 4 | 1 | 1/1 | same layout |
| `car-kit-sedan-sports.glb` | 58 KB | 4 | 1 | 1/1 | same layout |
| `car-kit-firetruck.glb` | 66 KB | 4 | 1 | 1/1 | same layout |
| `car-kit-race-future.glb` | 54 KB | 3 | 1 | 1/1 | wheel nodes present |

### Motorcycles / bikes

| File | Size | Meshes | Mats | Tex/Img | Anim | Notes |
|---|---|---|---|---|---|---|
| `bikes-cyberpunk-motorbike-custom (1).glb` (+9 recolors) | 512–573 KB | 3 | 2 | 2/2 | 0 | Sketchfab "neo tokyo" rig; customs are texture recolors |
| `bikes-carbon-racing-bike*.glb` (10 files) | 3.85 MB | 286 | 31 | 11/11 | **1 clip** | Very heavy; 9 `-custom` files are byte-size-identical recolor exports |
| `bikes-urban-bicycle*.glb` (8 files) | 1.29 MB | 175 | 23 | 6/6 | 0 | 7 `-custom` files byte-identical recolors |

### Rejected / not integrated

- **All `-custom (N)` variants as separate code paths** — verified as recolor/
  duplicate exports of the canonical mesh (identical mesh/material/texture
  counts; only texture bytes differ). Per user request ("add all the
  vehicles") every variant file was still copied into `public/models/` and is
  wired in as a **texture-recolor variant**: `World.VEHICLE_VARIANTS` pools
  them per vehicle family and `pickVehicleVariant()` deterministically assigns
  a different colorway per dressing slot, and all of them appear in the
  `?inspect=1&kind=vehicles` lineup.
- **`suv.glb`, `truck.glb`, `car.glb`, `vehicle.glb`** (legacy `public/models/`
  Kenney `k-car-*`) — external `Textures/colormap.png` reference that does not
  exist → rendered white. **Deleted** from `public/models/`.

## Task 2 — Pipeline trace (what was actually loading)

`vehicles.ts` `queueOptionalVehicleModel()` → `loadOptionalModel(modelPaths(...))`
→ `GLTFLoader` → `normalizeVehicleModel()` → hides procedural body children,
keeps `wheelRoot`+shadow. Because the broken `*.glb` placeholders sorted first
in every path list, every drivable vehicle resolved to a texture-less white
shell. `World.placeStaticGlb()` (tank/APC/MRAP/cargo/trees/props) already used
the correct embedded-texture files — those were fine.

## Task 3–6 — Integration changes

**Files added to `public/models/` (52 new copies, sanitized URL-safe names):**
- `car-race.glb` ← `vechicle-models/car-kit-race-future.glb`
- All `-custom`/`-custom-N` recolor variants for: car-kit-suv (8),
  car-kit-sedan-sports (8), car-kit-race-future (10), bikes-carbon-racing-bike
  (9), bikes-cyberpunk-motorbike (10), bikes-urban-bicycle (7)
- Canonical `bikes-carbon-racing-bike.glb` + `bikes-cyberpunk-motorbike-custom.glb`
  + `bikes-urban-bicycle-custom.glb` (canonical files already present under the
  `bike-*`/`car-*` aliases were skipped as byte-identical duplicates — 12 skips)

**Already present and verified byte-identical (MD5) to `vechicle-models/` sources:**
`apc.glb`←`apc-8x8.glb`, `tank.glb`←`battle-tank.glb`, `mrap-4x4.glb`,
`cargo-truck-6x6.glb`, `car-suv.glb`←`car-kit-suv.glb`,
`car-police.glb`←`car-kit-police.glb`, `car-sport.glb`←`car-kit-sedan-sports.glb`,
`car-firetruck.glb`←`car-kit-firetruck.glb`, `bike-city.glb`←`bikes-urban-bicycle.glb`,
`bike-motor.glb`←`bikes-cyberpunk-motorbike-custom (1).glb`.

**Files changed:**

- `src/game/vehicles.ts`
  - SUV chain: `car-suv.glb → car-sport.glb → car-race.glb` (all embedded-texture
    user models; legacy placeholders removed).
  - Pickup chain: `cargo-truck-6x6.glb → car-police.glb → car-suv.glb`
    (6x6 cargo truck fits the military theme; police car fallback).
  - Motorcycle chain unchanged (`bike-motor.glb → bike-city.glb` — already
    pointed at user models).
  - `queueOptionalVehicleModel()`: stopped hiding GLB `wheel-*` nodes; call
    sites now preserve only the blob shadow, so the **GLB's own wheels render**
    and the mismatched procedural wheel assembly is hidden on upgrade.
    Dead `topLevelNamedMatches()` helper removed.
- `src/game/World.ts` — added `car-race.glb` + two `bikes-carbon-racing-bike`
  placements to the Sector 09 dressing pass; new `VEHICLE_VARIANTS` pools +
  `pickVehicleVariant()` assign a deterministic recolor per slot so parked
  vehicles show color variety across all downloaded variants.
- `src/components/ModelInspect.tsx` — added `?inspect=1&kind=vehicles` lineup
  mode rendering **all ~57 vehicle GLBs** (every family + every recolor
  variant) with per-model load stats (dev/verification tool).
- `public/models/{suv,truck,car,vehicle}.glb` — **deleted** (broken placeholders).

**Preserved:** original geometry, proportions (`normalizeVehicleModel` scales
footprint only), embedded textures/materials (no material overrides), ground
offset (`position.y = 0` on normalized root), collision AABBs, raycast targets,
map switching (template cache + `currentMapId` guard), shadow pass.

## Task 6 — Vehicle classification

| Vehicle | Role |
|---|---|
| `bike-motor/bike-city` (drivable spawn) | **Drivable** — existing player enter/drive controls unchanged |
| `car-suv`/`cargo-truck`/`car-police` (drivable spawns) | **Drivable** — same controls; GLB wheels are static (procedural spin hidden with the procedural body) |
| `tank`, `apc`, `mrap-4x4`, `cargo-truck` (Sector 09 props) | **Static + shootable** — `placeStaticGlb(collide)` registers collision + raycast targets; not drivable |
| `car-*`, `bike-*` dressing props | **Static + shootable** — same path |

No vehicle was claimed drivable without the existing drive system; military
vehicles remain static set-dressing by design.

## Verification

- `npx tsc --noEmit` — clean.
- `npm run build` — succeeds (only the pre-existing chunk-size warning).
- `npx tsx --test src/game/rules.test.ts` — 16/16 pass.
- Dev server: all 11 vehicle GLBs return `200 model/gltf-binary`.
- Visual lineup: `http://localhost:3000/?inspect=1&kind=vehicles` renders every
  integrated vehicle GLB with original materials for side-by-side verification.
- GLB JSON audit confirms every integrated file embeds its textures (no
  external URIs) — the white-material failure mode is eliminated at the source.

## Remaining limitations

- Kenney car-kit/bike models are stylized low-poly (1-material atlas) — that is
  the actual downloaded asset, not a placeholder.
- GLB wheels on drivable vehicles do not spin (procedural wheel animation is
  hidden together with the procedural body); handling/physics unchanged.
- Recolor variants share identical geometry — they are texture swaps, not
  distinct models; documented per-family in the manifest above.
- `bikes-carbon-racing-bike` (286 meshes / 3.85 MB) is placed as static
  dressing only — too heavy to clone per-frame for drivable use.
- Military vehicles have Turret/Gun nodes but no turret animation is wired;
  they are static props.
