# STRIKEGRID performance audit

## Measurements obtained

No trustworthy in-game FPS, frame time, draw-call, triangle, memory, or texture-usage measurement was obtained. The browser launch reached the page but the browser automation timed out while inspecting the loaded frame tree, so the engine could not be driven to F3 or sampled. These values are intentionally not invented.

Repository-side measurements:

- `npm run lint`: passed.
- `npm run build`: passed in 12.60 s.
- Production JS: 1,521.14 KB minified / 415.33 KB gzip.
- Basis transcoder: 57.52 KB JS plus 527.33 KB WASM / 248.94 KB gzip.
- CSS: 65.18 KB / 11.05 KB gzip.
- Build warning: one chunk exceeds 500 KB.
- Vite warning: `__dirname` in config is unsupported by native config loading.
- 16 rules tests: passed.

## Instrumentation present

F3 toggles an overlay reporting smoothed FPS/min FPS, raw frame ms, map, phase, renderer calls, rendered triangles, geometry count, texture count, mesh/shadow counts, alive enemies, external animation mixers, loaded GLB count, and effective pixel width. This is useful but only measures after the engine is running; it does not capture JS heap, GPU memory, texture byte size, load waterfall, long tasks, or per-system CPU time.

## Likely hang/performance contributors

- `Engine` runs a requestAnimationFrame loop and may render through EffectComposer with bloom, grade, and OutputPass.
- World construction creates large procedural scenes and many raycast targets; many meshes cast/receive shadows.
- Enemies perform LOS raycasts and animation updates; the code throttles LOS, but full-wave cost is not measured.
- Weapons and World maintain several dynamic effects/instanced pools, which is good for allocations but still adds draw/state work.
- Optional GLBs are HEAD-probed then loaded asynchronously; many variants are requested by character/vehicle systems. A failed load can fall back, but the loading storm is not budgeted.
- The initial React/Three bundle is monolithic and the title scene can initialize substantial world, enemy-tour, audio, post-processing, and model code before the player has deployed.
- KTX2/Basis support adds decoder setup and asset complexity; no loading-time/error telemetry is visible in the audit path.

## Required next measurement pass

Use a stable browser or Playwright run that can expose `window.__sgEngine`, enable F3, and collect at least 30 seconds at title, spawn, active combat, full wave, interior, and each quality setting. Record median/p1 FPS and frame time, renderer calls/triangles, geometry/textures, loaded GLBs, alive enemies/mixers, JS heap where available, load timings, console errors, and GPU renderer. Separately profile CPU with browser Performance and GPU with WebGL timing if available.

## Performance verdict

The project contains diagnostics and some pooling/throttling, but the reported hang is unresolved. A passing build is not evidence of runtime performance. The first optimization target should be startup and the first 30 seconds, because that is where model probes, world construction, post-processing, title tour, and React initialization converge.

