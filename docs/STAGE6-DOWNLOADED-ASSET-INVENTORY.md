# Stage 6B — Downloaded Asset Inventory

## human-models/ (15 GLBs, ~21 MB)
Bipped 3ds Max rigs ("Bip01 ...", 80 joints incl. facial bones), skinned, **NO embedded animations**.
Variants Military_Male_01..04 + "-custom" recolors (1724–4135 tris, 4–10 textures each).
- `Military_Male_01.glb` → **INTEGRATED** as `public/models/soldier_body.glb` (enemy body).
- 02/03/04 + custom recolors → available as additional enemy variants (same rig, different textures).
- LICENSE: **UNKNOWN — no license file in folder.** Integration is for local testing; confirm source/license before commercial publish.
- Animation: clips retargeted at runtime from `soldier_anims.glb` (vinish soldier Idle/Walk/Run) via `retargetAnimationClip()` Bip01 bone map in `Enemies.ts`.

## vechicle-models/ (~56 MB)
- vinish.dev military (CC BY 4.0): apc-8x8, battle-tank, mrap-4x4, cargo-truck-6x6 — detailed, real scale, Turret/Gun/Wheel nodes. apc+tank already in public/models; mrap/cargo-truck available.
- Kenney Car Kit (CC0): car-kit-* (police, firetruck, race-future, sedan-sports, suv) + "-custom" recolors — low-poly stylized, ~700-1000 tris.
- Bikes: carbon-racing (286 meshes!), cyberpunk-motorbike, urban-bicycle — stylized.

## OTHERS/ (~12 MB)
- Realistic trees: oak-tree (3.9k tri), birch-tree (3.3k), pine-tree (9.9k), dead-tree, autumn-maple, tree-stump — usable for maps.
- avatar-garden-* : stylized palm/bush/flower/stone set — garden look, marginal fit.
- shipping-container-proz.glb (2.4k tri, detailed container) — candidate to replace procedural containers.
- abm-TerrainWalls01_Art.glb, ship-cannon.glb — set dressing candidates.
- Gemini.glb — 76-mesh/77-anim demo asset, NOT suitable, ignore.
- LICENSE: mixed/unknown per file (Grab3D/avatar packs) — verify before publish.

## Integration status
DONE: Military_Male_01 enemies (retargeted anims), vinish soldier anim donor, vinish apc/tank GLBs staged.
PENDING: vehicle class wiring (military vehicles are 8-10 m — need scale/orientation pass), prop GLB placement in World builders, weapon viewmodel GLBs, license verification for human-models + OTHERS.
