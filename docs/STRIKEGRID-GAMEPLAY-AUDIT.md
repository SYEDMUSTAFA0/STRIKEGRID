# STRIKEGRID gameplay audit

## Verified by source/tests

- Player movement supports WASD/arrows, sprint, crouch/slide, jump, gravity, ramp height, step-up probing, XZ circle/AABB sliding, pointer lock, touch actions, and vehicle entry/use paths.
- Weapons define eight loadout slots in rules/tests, with rifle/pistol/shotgun/marksman/melee/grenade behavior, ADS, spread, recoil, hit damage, headshot multiplier, reload, impact raycasts, shell/effect pools, and audio callbacks.
- Enemy code has patrol/post, alert/detection, LOS raycasts, attack token limiting, roles/archetypes, damage/hit regions, death/KO, animation mixers, weapon effects, and wave spawning.
- Engine handles title/playing/paused/gameover/levelclear phases, wave banners, kills, hitmarkers, damage indicators, HUD snapshots, multiplayer pose/events/scores, and CrazyGames lifecycle calls.
- Collision and gameplay rule helpers are covered by 16 passing deterministic tests.

## Mission objective audit

`mission.ts` declares three objective kinds: `reach`, `kill`, and `interact`. The runtime director accepts only `dt`, player x, and player z. Its update logic contains a reach-radius check and no branches for kill or interact. Engine calls this positional update each frame. Therefore:

| Objective kind | Authored | Runtime evidence | Result |
|---|---|---|---|
| Reach | M1–M5 | Position/radius check advances index | Implemented in code; browser completion unverified |
| Kill | M2 sabotage, M4 disable armour | No target identity, kill counter contract, or objective branch in MissionDirector | Incomplete/broken |
| Interact | M3 destroy comms | Player has generic interact input and vehicles use it, but no mission target binding/interaction completion path | Incomplete/broken |

This is the most important functional finding. Campaign progression cannot be considered complete while the authored non-reach objectives are unreachable.

## Campaign/progression

Five Operation Blackout missions are data-defined on `dusk_yard`, with unlocks, localStorage progress, time/accuracy/death star scoring, and debrief UI fields. There is no demonstrated checkpoint/restart system in the inspected mission/runtime path. A death appears to feed gameover rather than a mission checkpoint contract. Objective completion is positional and can be bypassed by teleporting or entering a radius, with no explicit encounter-cleared gate for reach objectives.

## Combat/AI risks

The AI architecture is more complete than the campaign layer, but important behavior remains unverified in a live browser: detection latency, cover selection, navigation around interiors, enemy spawn placement, hitbox feel, damage tuning, death animation completion, and wave transition timing. Raycast-based LOS is throttled/staggered, which is good for cost, but the world raycast target list is broad and must be profiled under full waves.

## Pause/settings/input

React owns menu/pause state while Engine owns the phase and pointer lock. Escape/P are documented, M mute and Tab scoreboard/Enter chat are wired at App level. This split is workable but vulnerable to focus ordering and stale refs. Browser verification of pause, settings changes, pointer lock release/reacquisition, reload, and input suppression was unavailable due to the hang.

## Multiplayer

BroadcastChannel provides same-browser rooms, presence, lobby config, peer pose, events, scores, chat, invites, and optional voice signaling. This is suitable for a local/demo layer. It is not authoritative simulation: clients appear able to publish their own pose/events/scores, so production multiplayer would need a server-authoritative model, validation, rate limits, reconciliation, and anti-cheat policy. External Supabase/Firebase integrations are broad but not testable from the repository’s no-backend environment.

