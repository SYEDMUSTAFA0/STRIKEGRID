# STRIKEGRID rebuild roadmap

This roadmap is based on the audit and intentionally preserves working foundations while reducing uncertainty in a strict order.

## 0. Reproduce and baseline

1. Establish a reliable browser test harness for localhost; capture page errors and a screenshot.
2. Add no new gameplay features until title, deploy, pointer lock, F3 telemetry, and a 30-second active run are observable.
3. Record baseline hardware/renderer, load time, FPS/frame time, calls/triangles, memory, GLB failures, and console output.

## 1. Fix the runtime contract

1. Find the hang source with startup timing marks around CrazyGames init, React mount, Engine construction, world build, model probes, post-processing, and first frame.
2. Make loading staged and visible; defer nonessential title-tour models, remote/optional variants, and expensive effects until after first playable frame.
3. Add fatal/nonfatal error reporting and a deterministic fallback mode.

## 2. Make the campaign genuinely playable

1. Replace the positional-only mission director with objective contracts for reach, kill, and interact.
2. Bind kill objectives to explicit target groups/entities; bind interact objectives to explicit world targets with prompt, progress, feedback, and completion event.
3. Gate reach objectives where required on encounter completion; add checkpoint state, restart behavior, and persistence rules.
4. Build automated mission tests for every objective type and every campaign mission, then browser-test M1 end to end.

## 3. Lock Sector 09 as the quality bar

1. Treat Sector 09 as the vertical-slice reference; pause expansion of the six-map breadth.
2. Replace generic blocks with a small modular industrial kit: wall/roof/door/interior/service pieces, trim, decals, dirt, cables, lighting fixtures, and believable cover.
3. Validate real-world measurements: player, doors, stairs, cover, vehicles, sightlines, spawn safety, and interior navigation.
4. Remove or quarantine art-direction outliers (fantasy plants, cyberpunk bikes, sports/future cars) unless an authored brief requires them.

## 4. Lighting/material/weapon polish

1. Establish a calibrated dusk lighting setup with controlled exposure, contact shadows, interior/exterior transitions, and limited emissive sources.
2. Expand material response with variation masks, decals, wet/dry states, edge wear, dust, and grime; keep texture memory within the measured budget.
3. Rework one first-person weapon to a professional reference standard: mesh proportions, hand contact, optic alignment, recoil, reload, sound layers, muzzle flash, shell behavior, and ADS.

## 5. AI, vehicles, and interaction depth

1. Add navigation/cover/alert tuning after the environment is stable; profile LOS and animation costs under full waves.
2. Decide whether military vehicles are dressing, drivable, or combat entities. Implement only the selected class with proper collisions, camera, damage, entry/exit, and audio.
3. Add meaningful interactables and destruction only where mission design uses them.

## 6. Multiplayer/platform hardening

1. Keep BroadcastChannel as an offline/demo adapter.
2. Define server-authoritative requirements before exposing competitive modes.
3. Lock down backend policies, validate messages, add reconnect/timeout behavior, and test voice permissions/failure states.

## 7. Release verification

Browser matrix: Chrome/Edge, high/medium quality, software/real GPU, 16:9 and narrow viewport, mouse/keyboard and touch. Acceptance gates: no startup hang, no uncaught console errors, M1 complete, kill/interact objectives complete, checkpoint restart works, settings/pause work, stable frame-time budget, and license credits ship with the build.

## Largest risks

1. Runtime hang hides the true visual/performance baseline.
2. Campaign architecture advertises objective types the runtime cannot execute.
3. Art breadth is diluting a coherent military identity.
4. Optional assets and fallbacks can conceal failed or unlicensed content.
5. Peer-authoritative multiplayer is unsuitable for competitive trust.

