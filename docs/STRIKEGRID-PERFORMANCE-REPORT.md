# STRIKEGRID — Performance Report (Phase E, interim)

Measurement method: `scripts/capture.mjs` (playwright-core + system Chrome,
SwiftShader software rasterizer, 1600×900, pixelRatio forced 1 by the engine's
software-GL path). Renderer counters read from `renderer.info.render` after
in-game deployment. F3 overlay exposes the same counters live.

> Caveat: SwiftShader is a CPU rasterizer — absolute FPS numbers here are a
> worst-case floor, not representative of a gaming GPU. Draw calls, triangles,
> geometry and texture counts are renderer-independent and directly comparable
> before/after.

## Sector 09 (`dusk_yard`) — before vs after rebuild

| Metric | Before (old yard) | After (Blackout port) | Delta |
|---|---|---|---|
| Draw calls | 1,564 | 1,023 | **−35%** |
| Triangles | ~772k | ~309k (308,837) | **−60%** |
| Geometries | 1,194 | 612 | −49% |
| Textures | 248 | 189 | −24% |
| GLB props placed | ~40 scattered | ~30 purposeful | — |

Re-measured on the final build (`scripts/capture.mjs`, 31 samples):
drawCalls 1,023 · triangles 308,837 · geometries 612 · textures 189 ·
pixelRatio 1. avgFps 43.3 under SwiftShader with minFps 0.2 (one load hitch —
software rasterizer noise, not a GPU signal).

Primary wins: removed the scattered `house-*`/sports-car/civilian GLB dressing,
replaced forest belt with a sparse perimeter, and de-duplicated materials
(containers share 5 materials; warehouse/booth reuse map materials).

## Frame rate

- SwiftShader headless: avg ~43 fps over 31 samples with a single 0.2 fps load
  hitch (scene-dependent, CPU-bound rasterization). Not meaningful for the
  60 fps target — a discrete GPU is required for a real number. The F3 overlay + `window.__sgEngine` hook are in place for on-hardware
  measurement (`scripts/capture.mjs` reproduces the census).
- Engine already has: dynamic resolution scaling (`adaptResolution`, ~50 fps
  target), software-GL fallback (shadows/composer off), shadow-caster height
  gate (>1.6 m only), frustum culling (default), and per-frame HUD throttling.

## Known remaining bottlenecks (not yet fixed)

1. **Draw calls still ~1k** — target ≤700. Next lever: `InstancedMesh` for
   container stacks, barriers, fence segments, and container-prop GLBs
   (currently each `placeStaticGlb` clone = several draws).
2. **GLB clones share geometry but not materials** in some paths — audit
   `placeStaticGlb` for material dedupe on repeated props (containers, poles).
3. **Point lights**: ~10 active (lamps + warehouse interior + command) — each
   adds per-fragment cost on forward renderer. Candidates: bake interior light
   to emissive-only, reduce warehouse to 1 light, cull lights by distance.
4. **Shadow pass** roughly doubles draw calls; consider `castShadow=false` on
   container stacks >2 high or a tighter shadow camera.
5. **Enemy mixers**: retargeted GLB anims per enemy — verify distance culling
   (`updateExtAnim` LOD) under heavy waves (M5 spawns wave 16).
6. **Texture memory**: 189 textures — several 2K PBR sets; consider KTX2/Basis
   for the Poly Haven sets (loader already supports it).

## Verification commands

- `node scripts/capture.mjs "http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1" out 15`
- F3 in-game for live overlay.
