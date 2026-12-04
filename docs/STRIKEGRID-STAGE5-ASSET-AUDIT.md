# Stage 5 Asset Audit — STRIKEGRID

## Classification summary
- KEEP: all six map layouts, collision, gameplay systems, procedural soldier fallback, procedural weapon viewmodels, particle/VFX pools.
- UPGRADED (this pass): dusk_yard ground/concrete/steel materials → Poly Haven CC0 photo PBR; all vehicle GLBs → verified Kenney CC0.
- REPLACE pending: KayKit knight (`soldier_body.glb`) — fantasy, not military; needs a modern military rigged GLB (none verified-scriptable this session).
- REMOVE: unverified 3dviewer/SimLab vehicle exports + 20 MB static soldier — moved to `unused-assets/`.
- OPTIMIZE pending: KTX2/basis compression, texture atlasing, LOD on props.

## Lowest-budget contributors remaining
1. Procedural enemy/player soldiers (detailed but stylized materials) — awaiting military GLB.
2. Procedural weapon viewmodels — functional, stylized.
3. Five non-dusk_yard maps still on procedural canvas textures — `createPolyHavenSet()` is reusable; apply per-map palettes next.
4. Kenney vehicles are clean but stylized low-poly — acceptable placeholder, not final military art.

## Integrated this pass
- Poly Haven CC0 textures: asphalt_02, concrete_floor_worn_001, rusty_metal_02 (diff/nor/rough/AO, 1k JPG).
- Kenney CC0 vehicles via github.com/Touhid-HZ/shooter-asset-library mirror: k-car-suv→suv.glb, k-car-truck→truck.glb, k-car-sedan→car.glb, k-car-van→vehicle.glb.
