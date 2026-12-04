# Stage 8.2 — Human Model Inventory & Integration Manifest

Source folder: `human-models/` (15 `.glb` files at repo root, plus this manifest's
copies under `public/models/`).

## Inventory method

Every file was hashed (MD5) to remove duplicates, parsed as GLB (JSON chunk)
to count skins/joints/meshes/images/animations, then copied to `public/models/`
under stable `soldier_mNN.glb` names.

## Unique models found: 13 character GLBs + 1 animation donor

| Registry ID | File | Source file | Size | Skins | Joints | Meshes | Textures | Clips | Status |
|---|---|---|---|---|---|---|---|---|---|
| m01 | `soldier_body.glb` | `Military_Male_01.glb` | 1.96 MB | 1 | 80 | 1 | 10 | 0 | Integrated (default enemy + selectable) |
| m02 | `soldier_m02.glb` | `Military_Male_02.glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m03 | `soldier_m03.glb` | `Military_Male_03.glb` | 1.79 MB | 1 | 80 | 1 | 10 | 0 | Integrated |
| m04 | `soldier_m04.glb` | `Military_Male_04.glb` | 1.54 MB | 1 | 80 | 1 | 8 | 0 | Integrated |
| m05 | `soldier_m05.glb` | `Military_Male_02-custom.glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m06 | `soldier_m06.glb` | `Military_Male_03-custom.glb` | 1.79 MB | 1 | 80 | 1 | 10 | 0 | Integrated |
| m08 | `soldier_m08.glb` | `Military_Male_02-custom (1).glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m09 | `soldier_m09.glb` | `Military_Male_02-custom (2).glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m10 | `soldier_m10.glb` | `Military_Male_02-custom (3).glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m11 | `soldier_m11.glb` | `Military_Male_02-custom (4).glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m12 | `soldier_m12.glb` | `Military_Male_02-custom (5).glb` | 1.11 MB | 1 | 80 | 1 | 4 | 0 | Integrated |
| m15 | `soldier_m15.glb` | `Military_Male_03-custom (1).glb` | 1.79 MB | 1 | 80 | 1 | 10 | 0 | Integrated |
| m16 | `soldier_m16.glb` | `Military_Male_03-custom (3).glb` | 1.79 MB | 1 | 80 | 1 | 10 | 0 | Integrated |
| m17 | `soldier_m17.glb` | `Military_Male_03-custom (4).glb` | 1.79 MB | 1 | 80 | 1 | 10 | 0 | Integrated |
| — | `soldier_anims.glb` | (pre-existing) | 1.29 MB | 1 | 17 | 1 | 9 | 3 | Animation donor (vinish rig, retargeted to Bip01) |

## Unique body designs (verified Stage 8.3)

Vertex/primitive counts prove only **4 distinct geometries** exist; the rest are
texture/camo recolors of the same meshes:

| Family | GLBs | Primitives | Vertex counts | Designs |
|---|---|---|---|---|
| M01 | soldier_body | 5 | 4037+2553+1375+3738+703 | unique |
| M02 | m02, m05, m08–m12 | 2 | 3262+1910 | ONE geometry × 7 textures |
| M03 | m03, m06, m15–m17 | 5 | 4846+2121+2375+1600+1141 | ONE geometry × 6 textures |
| M04 | soldier_m04 | 4 | 4153+1658+3599+2715 | unique |

Selector cards are labeled accordingly (`M02 · Urban`, `M03 · Var C`, …) —
recolors are not presented as different operators.

## Face/head verification (Stage 8.5 — texture + geometry hashes)

Per-primitive material → baseColor texture MD5, and POSITION buffer MD5:

| File | Materials (texture hash) | Head texture | Geometry |
|---|---|---|---|
| soldier_body (M01) | sm002_body[4d5e] head[7d54] helmet[3985] equip[b4a9] knife[7010] | 7d544dab | unique |
| soldier_m02 | sm024_body[9a4a] head[2685] | 26853828 | family B |
| soldier_m03 | sm004_body[2284] head[2e8f] equip[ad7c] helmet[3b5d] pistol[a6b5] | 2e8f362e | family C |
| soldier_m04 | sm005_body[cf69] head[0721] helmet[2c94] equip[a7df] | 07213742 | unique |
| m05, m08–m12 | **identical hashes to m02** | 26853828 | identical POSITION buffers |
| m06, m15–m17 | **identical hashes to m03** | 2e8f362e | identical POSITION buffers |

**Conclusion: exactly 4 distinct faces exist** (groups A–D). The "-custom"
files are duplicate exports — same vertex data, same textures; they differ
only in GLB-internal metadata (exporter/node naming), not in appearance.
There are no hidden face variants to recover.

## Duplicates removed (not copied)

- `Military_Male_03-custom (2).glb` — byte-identical to an existing custom variant.
- Redundant renames created during copy (`soldier_m07/m13/m14/m18/m19/m20`) were
  deleted; they duplicated `soldier_body/m02/m03/m04/m05/m06`.

## Rig compatibility

All 14 character GLBs share the same 3ds Max **Biped** skeleton (80 joints,
`Bip01 ...` naming) and a single skinned mesh with embedded textures. None embed
animation clips. The game retargets clips from `soldier_anims.glb` (vinish 17-bone
rig) onto `Bip01` joints via `Enemies.BIP01_MAP`, so every variant gets
idle/move/combat/death animation through the existing `AnimationMixer` pipeline.
Cloning uses `SkeletonUtils.clone` — each actor gets an independent skeleton.

## License status

**UNVERIFIED.** The `human-models/` folder contains no license file. Treat as
all-rights-reserved until provenance is confirmed; do not publish commercially
without verification. This is flagged in `ASSET-LICENSES.md` scope.

## Rejected

- `Military_Male_03-custom (2).glb` — exact duplicate.
- No `.gltf`, textures, or other file types were present in `human-models/`.
