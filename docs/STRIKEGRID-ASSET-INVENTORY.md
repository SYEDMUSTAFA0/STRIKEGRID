# STRIKEGRID asset inventory

Audit date: 2026-12-11. Variants and `custom (n)` duplicates are grouped as families; they are not counted as unique models. Asset facts come from filenames, source manifests, GLB metadata, and `ASSET-LICENSES.md`. No paid assets are recommended.

## Runtime model families

| Family / files | Texture/material state | Animation | Scale / integration | Purpose and assessment |
|---|---|---|---|---|
| Soldier family: `public/models/soldier_body.glb`, `human-models/Military_Male_01..04.glb` and custom variants | Embedded GLB materials/textures; runtime uses `soldier_body.glb` as primary optional model, procedural fallback remains | `soldier_body.glb`: Idle/Walk/Run; `soldier_anims_ual.glb` is a separate animation source | Manifest states ~1.82 m for the integrated vinish soldier | Enemy/operator bodies. Military model is the correct direction; integration is partial and animation coverage is limited. |
| Military vehicles: `apc.glb`, `mrap-4x4.glb`, `cargo-truck-6x6.glb`, `tank.glb` | Embedded materials/textures; 9–13 images/materials depending on model | None | APC ~8.0 m, MRAP ~7.5 m, truck ~8.7 m, tank ~10.4 m | Sector 09 static dressing and vehicle families. APC/tank have turret/gun nodes; APC/MRAP/truck have wheel nodes. Drivability is not established for these military models. |
| Civilian car family: `car-kit-*`, `car-*.glb`, police/firetruck/SUV/sedan/race/future variants | Usually embedded single low-poly texture/material; some manifests report implausibly huge raw dimensions, so normalization is essential | None | Runtime normalized by target length | Dressing/traffic placeholders. Many are stylistically inconsistent with a military port. |
| Two-wheel family: urban bicycles, carbon racing bikes, cyberpunk motorbikes | Embedded textures; some use Basis/KTX2 | None | Normalized by vehicle code | Non-military dressing; poor fit for Sector 09 unless tightly justified. |
| Environment props: terrain walls, shipping containers, trees, bushes, rocks, plants, stumps, cannon | Mixed embedded materials and procedural wrappers | None | No universal scale guarantee | Set dressing. Several families are fantasy/seasonal or generic and should not enter the military art set. |
| Archived/unused: `unused-assets/pickup.glb`, `car.glb`, `vehicle.glb`, static soldier, knight | Mixed/unverified | Static soldier has 0 animations; KayKit knight has clips but wrong art direction | Not runtime-critical | Preserve for provenance/history only. |

## Texture inventory

`public/textures/` contains Poly Haven CC0 1k JPG sets: asphalt, concrete, and rusty metal, each with diffuse/base color, normal, roughness, and AO maps. `src/game/textures.ts` also generates procedural PBR-like canvas textures, facial sets, contact shadows, decals, and several material libraries. The project therefore has texture coverage, but not a broad material library: wood, painted composite, rubber, glass, dirt, decals, wetness, dust, grime, and interior materials are not represented with equivalent depth.

## Licensing/provenance

- Poly Haven textures: CC0 1.0.
- Vinish soldier/APC/tank: CC BY 4.0; attribution is required in shipped credits.
- Kenney vehicle lineage documented as CC0, but many runtime vehicles are stylized low-poly.
- Several older/unverified vehicle exports are explicitly marked unverified in `ASSET-LICENSES.md`.
- `human-models/` and many source folders do not carry per-file license metadata in the repository; provenance must be confirmed before redistribution.

## Integration status

GLB loading is optional, cached, HEAD-probed, Meshopt-enabled, and KTX2-capable, with procedural fallback. That is resilient, but it can issue many asynchronous model probes during world construction and can mask failed content behind a fallback. The asset registry knows vehicle families and target lengths, while World, Enemies, Weapons, and character selection each request their own paths. There is no single authoritative content manifest that proves every supplied file is reachable, licensed, scale-correct, and visible in a shipped map.

