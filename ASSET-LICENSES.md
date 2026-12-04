# STRIKEGRID — Asset Licenses & Manifest

## Textures (Poly Haven — CC0 1.0)
All files in `public/textures/`, 1k JPG, downloaded from `https://dl.polyhaven.org` via the Poly Haven API (`https://api.polyhaven.com`). License: CC0 — https://polyhaven.com/license

| File(s) | Source asset | Maps | Size |
|---|---|---|---|
| `asphalt_{diff,nor,rough,ao}.jpg` | asphalt_02 | base color, normal GL, roughness, AO | ~3.0 MB total |
| `concrete_{diff,nor,rough,ao}.jpg` | concrete_floor_worn_001 | base color, normal GL, roughness, AO | ~0.5 MB total |
| `metal_{diff,nor,rough,ao}.jpg` | rusty_metal_02 | base color, normal GL, roughness, AO | ~1.5 MB total |

Applied in `src/game/World.ts` (dusk_yard / SECTOR 09) via `createPolyHavenSet()` in `src/game/textures.ts`: ground asphalt, concrete structures/barriers, steel + container trim.

## 3D Models

| File | Source | License | Notes |
|---|---|---|---|
| `public/models/soldier_body.glb` | KayKit "Adventurers" Character Pack — github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (`Characters/gltf/Knight.glb`) | CC0 1.0 | 1 skin, 76 anim clips (Idle, Walking_A, Running_A, 1H_Ranged_Shooting, Hit_A, Death_A, Jump_*). NOTE: fantasy knight — placeholder until a military-themed rigged model is sourced; procedural soldier remains fallback. |
| `public/models/{suv,car,pickup,vehicle}.glb` | Pre-existing in repo (provenance unverified — Blender/Khronos/SimLab exports) | UNVERIFIED | Static vehicle shells, no skeletons. Treat as placeholder pending replacement. |
| `unused-assets/soldier_static_20mb.glb` | 3dviewer.net export, removed from `public/` | UNVERIFIED, unusable | 0 animations/skins — archived outside the shipped bundle. |

## Procedural content
All other geometry/materials/characters/weapons are generated in code (`src/game/*.ts`, `textures.ts`) — original work, no third-party assets.

## Stage 5 additions

### Vehicles (Kenney Car Kit — CC0 1.0)
Mirrored at `github.com/Touhid-HZ/shooter-asset-library` (`assets/vehicles/`). Kenney assets are CC0; the mirror repo itself carries no separate license — underlying art is Kenney's.

| File | Source file | Size | Contents |
|---|---|---|---|
| `public/models/suv.glb` | k-car-suv.glb | 203 KB | SUV body, 6 meshes, 1 texture |
| `public/models/truck.glb` | k-car-truck.glb | 172 KB | Pickup truck, 5 meshes |
| `public/models/car.glb` | k-car-sedan.glb | 172 KB | Sedan, fallback class |
| `public/models/vehicle.glb` | k-car-van.glb | 176 KB | Van, generic fallback |

Replaced unverified-provenance exports (`pickup.glb`, old `car/vehicle/suv.glb`) — archived in `unused-assets/`. NOTE: Kenney vehicles are stylized low-poly — verified license and complete geometry (wheels, glass, lights), but not photoreal; flagged as interim until military vehicle models are sourced.

### Characters — still pending
`k-blocky-characters-*` (Kenney, CC0, 27 node-animated clips: idle/walk/sprint/die/shoot) evaluated and REJECTED — blocky cartoon style violates the locked art direction. `soldier_body.glb` remains the KayKit knight placeholder.

## Stage 6 additions — vinish.dev (CC BY 4.0, attribution REQUIRED)

Source: https://vinish.dev/free-3d-models/ — direct GLBs at https://models.vinish.dev/. License: Creative Commons Attribution 4.0 — commercial use allowed, credit required. Each GLB embeds `asset.copyright` credit line.

| File | Source | Size | Verified contents | Status |
|---|---|---|---|---|
| `public/models/soldier_body.glb` | people/soldier.glb — "Soldier" | 1.23 MB | 1 skin, 15.9k tris, clips: Idle, Walk, Run. Camo uniform, helmet, plate vest, boots. Real scale 1.82 m | INTEGRATED (replaces KayKit knight → `unused-assets/soldier_knight_kaykit.glb`) |
| `public/models/apc.glb` | military/apc-8x8.glb — "8x8 Armoured Carrier" | 0.61 MB | 19.9k tris, Turret/Gun/Wheel×8 nodes, real scale | DOWNLOADED — vehicle-class integration pending |
| `public/models/tank.glb` | military/battle-tank.glb — "Main Battle Tank" | 1.87 MB | 23.9k tris, Turret/Gun nodes, 10.4 m | DOWNLOADED — pending |

Attribution: add "Soldier", "8x8 Armoured Carrier", "Main Battle Tank" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 to game credits.

Also catalogued (not yet downloaded): vinish War Zone pack (sandbags, blast barriers, razor wire, guard tower, army tent — ideal Sector 09 props), Houses pack, Street Props, and 36 character-animation clips on a separate rig.
