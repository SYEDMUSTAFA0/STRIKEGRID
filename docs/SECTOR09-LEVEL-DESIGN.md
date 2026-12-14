# SECTOR 09 — "BLACKOUT" LEVEL DESIGN

Map id: `dusk_yard` (retitled in-game as **SECTOR 09 — OPERATION BLACKOUT**).
Arena: ~94×94 m playable inside perimeter walls at ±47. Player spawn: south LZ approach `(0, 34.5)`.

Art direction: dusk industrial port under blackout conditions — sodium work lights, cold moon/rim light, haze, ember/ash particles, diesel-and-corrugated-steel palette. Military-only dressing (no civilian houses/sports cars inside the wire).

## Zone plan

```
                 N (z=-47)
   ┌───────────┬──────────────┬──────────────┐
   │  DEPOT +  │  WAREHOUSE   │  (open yard  │
   │  FENCE    │  north edge  │   NE corner) │
   ├───────────┴──────┬───────┴──────────────┤
   │ COMMAND   │                  │ CONTAINER │
   │ FACILITY  │  WEST SERVICE   │ YARD (B)   │
   │ (E zone)  │  ROAD / patrol  │ stacks,    │
   │           │                 │ gantry     │
   ├──────────────────┴──────────────────────┤
   │ CHECKPOINT + LZ / EXTRACTION (A/F)      │
   │  (z ≈ +30..+44, south)                   │
   └─────────────────────────────────────────┘
                 S (z=+47)
```

### A. Outer perimeter & checkpoint (south, z +24..+44)
- Perimeter walls (existing `buildPerimeterWalls`) + inner fence line.
- **Checkpoint:** staggered `street-road-barrier` + `addConcreteBarrier` chicane across the south service road at z≈+36; guard booth (small enterable-ish shelter via boxes), floodlight pole, sandbag-style crate clusters.
- **Guard towers:** `addWatchtower` at the four inner corners (±40, ±38) — overwatch on approaches.
- **LZ-01 / Extraction (F):** existing `addLandingHelipad` at (0, +31) repurposed as the extraction pad — beacons = extraction marker. Mission end trigger radius ≈ 6 m.
- Patrol route: service road loop z≈+40 (patrol truck kept).

### B. Container yard (center, x −20..+20, z −14..+22)
- Denser `addShippingContainer` stacks: rows along x=±8/±16, double-stacked at choke points, leaving 3–4 m lanes (assault routes) and one wide avenue down the middle (vehicle route).
- Gantry crane retained at (0,−16) as landmark; catwalk + ramp onto container roofs retained for verticality.
- Crate clusters, hazard barrels, explosive barrels at lane junctions; industrial lamps on poles.
- Cover rhythm: alternating container walls every ~10 m so firefights have rhythm, not a maze.

### C. Industrial warehouse (east, x +22..+44, z −20..+10)
- New `addWarehouseShell()`: 22×16 m clear-span building — corrugated walls (metal PBR), 6 m eaves, gabled roof, **three open vehicle bays** on the west face + personnel door south, interior columns, roof monitors (skylight strips), interior work lights.
- Interior: shelf/rack rows (`addStaticBox` + crateMat), machinery pads, office nook partitioned at NE corner, floor markings. Enemies use it as a defended strongpoint.

### D. Military vehicle depot (north-center, x −18..+14, z −44..−22)
- Real GLBs via `placeStaticGlb`: `tank.glb`, `apc.glb`, `mrap-4x4.glb`, `cargo-truck-6x6.glb` in staggered hull-down rows (not a firing-line parade — angled, overlapping for cover).
- Maintenance canopy (reuse column/roof pattern), tool crates, fuel barrels (hazard), tire stacks, a second cargo truck nose-down as cover.
- One drivable `addTacticalVehicle` pickup staged at the depot entrance for mission flavor.

### E. Command facility (west strip, x −44..−20, z −16..0)
- `addEnterableTacticalBuilding` at (−31, −8): multi-room interior (ops bay + comms room partition), interior lights — the "secure comms" objective site for later missions. Sited south of the depot fence so it stays accessible from the west service road.
- Exterior: antenna mast, security camera poles, restricted fencing (`addRestrictionPerimeter` segment), signage.

### F. Extraction zone
- LZ helipad (south) doubles as insertion/extraction. Defensive barrels + barriers around it; extraction trigger = standing on pad when objective active.

## Environmental storytelling

- Unfinished cargo op: containers mid-lift near crane, a spilled crate cluster, tire tracks (dark decal strips) on the yard floor.
- Recent combat: explosive barrels scorched, dead ferns, a burnt-out `car-suv` wreck at the checkpoint, sandbagged positions facing north.
- Blackout theme: most work lights OFF or flickering (`flickerLamps`), only checkpoint floodlights + depot strobes on; sky = deep blue-black with ember particles instead of smoke.

## Navigation & pacing

- Primary axis south→north: LZ → checkpoint → container yard → warehouse/depot fork → command facility (optional flank) → back to LZ.
- Alternate routes: catwalk roofs (container tops), warehouse interior (east bypass), service road west of yard.
- Enemy plan (mission 1): checkpoint guards (4), yard patrol (4), warehouse squad (6), depot overwatch (4) — reused `spawnPoints`/`waypoints` re-laid to these zones; wave spawner retained for sandbox mode.

## Performance notes for this layout

- Reuse materials; container stacks built from `addShippingContainer` already share `containerMats`.
- GLB props limited to ~20 unique placements; trees reduced to a perimeter belt only (port = industrial, not forest).
- Watchtowers/warehouse are box geometry — cheap. Draw-call target ≤ ~1,000 in-zone (see PERFORMANCE-REPORT).
