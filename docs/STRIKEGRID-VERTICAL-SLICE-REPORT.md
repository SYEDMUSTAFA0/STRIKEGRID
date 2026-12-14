# STRIKEGRID — Sector 09 Vertical Slice Report

Date: 2026-12-08 · Scope: Phase B (environment) + Phase C (Mission 1) + Phase E
(measurement). Phases D (presentation polish) and F (missions 2–5 content) are
partial — see "Incomplete" below.

## What was built

### Environment — `dusk_yard` is now "SECTOR 09 — BLACKOUT" (`src/game/World.ts`)

`buildDuskYard()` was rewritten as a composed industrial military port
(`docs/SECTOR09-LEVEL-DESIGN.md`):

- **A/F — Checkpoint + LZ:** jersey-barrier chicane, concrete barriers, guard
  booth (4 walls + door + roof), 3 floodlights (2 flickering), crate cover,
  extraction helipad at (0,40) with beacons, 2 guard towers at south corners.
- **B — Container yard:** 20 `addShippingContainer` units in ranked rows +
  double-stack strongpoint + west/east columns, gantry crane (walkable span),
  2 catwalk platforms with ramps, crate clusters, hazard/explosive barrels,
  5 work lamps (3 dead/flickering for the blackout mood).
- **C — Warehouse:** new `addWarehouseShell()` — 26×20 m clear-span building,
  corrugated PBR walls, 3 vehicle bays + personnel door, interior columns,
  skylight strips, rack shelving, office nook, 2 warm interior lights.
- **D — Vehicle depot:** `addRestrictionPerimeter` fence at z=−20 with two
  gates, maintenance canopy, fuel-vapour radiation pocket (matches
  `RADIATION_ZONES.dusk_yard`), staging rows of real GLBs: tank, 2× APC,
  MRAP, 2× cargo trucks (hull-down, overlapping for cover).
- **E — Command facility:** `addEnterableTacticalBuilding` at (−31,−8) on the
  west service strip (south of the depot fence, reachable from the patrol
  road), comms antenna mast, crate dressing.
- **West service road:** kept clear for the patrol loop; wrecked SUVs, poles,
  billboard, dumpsters via `placeSector09Props()` (rewritten — all civilian
  houses/sports cars removed).
- **Drivables:** tactical SUV (west yard) + depot pickup at the fence gate;
  patrol truck loops the south service road.
- **Zones/HUD:** `getZoneAt` is now map-aware for `dusk_yard`; per-map zone
  labels via `MapSpec.zoneNames` → LZ/EXTRACTION, CONTAINER YARD, WAREHOUSE,
  VEHICLE DEPOT, COMMAND FACILITY.

### Campaign — OPERATION BLACKOUT (`src/game/mission.ts` + Engine/App/Menus/HUD)

- `MissionDirector` runtime + `CAMPAIGN_MISSIONS` data for all 5 missions
  (M1 fully scripted; M2–M5 data-complete but gated — see Incomplete).
- M1 "INFILTRATION" verified end-to-end in headless Chrome: objective chain
  BREACH YARD → SECURE WAREHOUSE → EXFILTRATE, wave-4 spawn on objective 2,
  completion → debrief with star rating, time, accuracy.
- Progress persists in localStorage (`strikegrid_campaign_v1`): completion,
  best stars, best time. Missions unlock sequentially.
- Title screen: "Operation Blackout — Campaign" selector (Wave Ops + M1–M5
  with lock states and star display) on Sector 09; mission brief text swaps
  to the operation briefing; `?mission=op_blackout_m1` URL param for QA.
- HUD: top-center objective tracker (codename, objective n/m, text, timer).
- Debrief: levelclear screen shows mission name, ★ rating, time, accuracy.

## Verified by automated test (`scripts/missiontest.mjs`)

```
start obj: BREACH THE CONTAINER YARD
pos=(0,8)    -> obj "SECURE THE WAREHOUSE"   (wave 4 spawned, 8 hostiles)
pos=(32,-2)  -> obj "EXFILTRATE AT LZ-01"
pos=(0,40)   -> state=levelclear, "OPERATION COMPLETE", ★☆☆ debrief
```

`tsc --noEmit` clean; `vite build` clean (11.9 s).

## Screenshots (evidence)

`audit-shots/slice/` — captured via headless Chrome + SwiftShader:
01 title/campaign UI · 02 spawn/LZ · 03 checkpoint · 04 container yard ·
05 warehouse exterior · 06 warehouse interior · 07 depot · 08 command ·
09 west road · 10 yard wide. Retaken after the command-facility relocation;
warehouse interior/exterior now verified as distinct frames (avg pixel diff
30.1 vs 0.2 for the earlier duplicate). Luminance-checked: no all-black or
blown-out frames (avg lum 55–67 in-game, black pixels ≤21.5%; title 26.6).

## Performance (measured — see STRIKEGRID-PERFORMANCE-REPORT.md)

Draw calls 1,564 → 1,023 (−35%), triangles 772k → 309k (−60%), geometries
1,194 → 612, textures 248 → 189. Real-GPU FPS still needs on-hardware
measurement; instancing/LOD/light-culling work is queued in the report.

## Incomplete / known gaps (honest list)

- **Missions 2–5 are data-only** — objectives exist but 'kill'/'interact'
  kinds have no runtime handlers; they are locked behind M1 completion and
  cannot soft-lock Wave Ops.
- **No mission briefing screen** — briefing shows in the title menu and HUD
  tracker; no dedicated pre-mission briefing/debrief video or radio chatter.
- **Enemy placement is wave-driven**, not authored patrol routes per zone —
  `spawnPoints`/`waypoints` were re-laid for the new layout but encounters
  are not yet mission-scripted beyond objective wave triggers.
- **Depot vehicles are static set dressing** — not drivable, no damage
  states (M4 "disable armour" needs this).
- **No soldier helmet/face detail pass, no weapon-attachment system, no
  character unlocks** — Phase D items pending.
- **Audio:** no mission radio chatter or objective stingers yet.
- **Multiplayer:** campaign is solo-only; MP unaffected.
- **GPU FPS unverified** — SwiftShader numbers are a floor, not a target.
- **`?vehicles=1`/inspect modes** unchanged; other 5 maps untouched.
