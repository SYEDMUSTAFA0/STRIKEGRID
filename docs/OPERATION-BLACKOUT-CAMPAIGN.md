# OPERATION BLACKOUT — Campaign Design

Setting: Sector 09 is a coastal military container port. Hostile forces have seized the port and are preparing to move command uplink hardware out through the depot. BLACKOUT is the joint raid to retake the port, destroy the uplink, and extract.

Tone: grounded modern-military (think *Six Days in Fallujah* / *Gray Zone Warfare* pacing, original writing). Radio chatter, objective-driven, no heroics.

## Campaign structure

- 5 missions, single-player, fixed on `dusk_yard` (Sector 09). Later ops may reuse other maps.
- Each mission: briefing screen → deployment → scripted-free objective chain (positional triggers + kill/interaction conditions) → extraction or fail state → debrief with rating (time, accuracy, headshots, deaths).
- Progression persists via `userProfile` (existing): missions unlocked sequentially; completing a mission unlocks the next and awards stars (1–3 by rating thresholds).
- Sandbox "Wave Ops" remains available on all maps — campaign is additive, not a replacement.

## Missions

### M1 — INFILTRATION (vertical slice target)
- **Brief:** Insert at LZ-01 under blackout. Move through the container yard, locate the forward command post (warehouse), then reach the extraction pad.
- **Objectives:**
  1. Breach the yard — reach the container-yard marker past the checkpoint.
  2. Secure the warehouse — reach the warehouse interior marker.
  3. Exfiltrate — reach the LZ pad.
- **Encounter:** checkpoint guards, yard patrol, warehouse squad. Reuses wave spawner at reduced pressure (level-1 config).
- **Fail:** health 0. **Rating:** time + accuracy + headshots.

### M2 — SILENT ENTRY
- **Brief:** Comms are live; go loud on the depot. Sabotage the fuel depot (shoot marked barrels / reach depot marker), then fall back to the yard.
- **Objectives:** destroy 3 marked fuel caches → reach fallback marker → exfil.
- **New systems needed:** marked-objective props, sabotage interaction.

### M3 — COMMUNICATIONS BLACKOUT
- **Brief:** Storm the command facility, destroy the comms array (server room), survive the alarm response.
- **Objectives:** enter command facility → destroy comms array (hold-F channel or destroy marked server) → exfil.
- **New systems:** hold-position channel, alarm wave escalation.

### M4 — THE DEPOT
- **Brief:** The armor is being prepped to move. Kill or disable the tank crew, then exfil via the yard under counterattack.
- **Objectives:** destroy/disable marked tank & APC (marked GLBs) → reach exfil.
- **New systems:** vehicle damage/destruction states for static depot vehicles.

### M5 — EXTRACTION (op finale)
- **Brief:** Command is gone dark. Fight through the port to the LZ, escort window — reach pad before the timer expires while the depot alarms everything.
- **Objectives:** timed exfil run, escalating encounters.
- **New systems:** mission timer, final assault wave.

## Reward & progression rules

- Stars per mission (time, accuracy ≥ thresholds, no deaths for 3★).
- Campaign completion unlocks "BLACKSITE" difficulty tint (hard level config) — cosmetic flag, no new map needed.
- Weapon unlocks: mission 3 completion unlocks MK-14; mission 5 unlocks DGL (already in arsenal list — gate by completion flag).
- No XP treadmill: rewards are unlocks + stars + best-time records.

## Implementation status

- **Implemented (this pass):** mission data model (`src/game/mission.ts`), Mission 1 objective chain, briefing/debrief UI hooks, HUD objective line, campaign entry on the title screen.
- **Not yet:** missions 2–5 scripting, sabotage/channel interactions, vehicle destruction, star persistence wiring beyond localStorage profile.
