# STRIKEGRID — Stage 8.8: Military Hands, Rifle Grip, Aiming & Combat Animation Correction

Status: **implemented and runtime-verified**. Both hands now stay on the
rifle through locomotion, aiming, firing and reload on the supplied military
GLBs.

---

## 1. Root causes discovered

1. **Rifle orientation was a blind constant.** `attachRifleToSkeleton` applied
   a hand-tuned euler rotation inside the hand bone. Measured at runtime: the
   muzzle sat ~0.7 m from the hand and pointed sideways/backward — the rifle
   was effectively detached from the arm chain.
2. **No left-hand constraint.** Nothing tied the support hand to the weapon;
   it followed whatever the (pistol-based) clips did — floating beside the
   body during idle/walk.
3. **IK/aim math aliasing bug (found during verification).** The first IK
   pass silently did nothing: the world-delta quaternion scratch buffer was
   overwritten with identity before the weighted slerp, so every corrective
   rotation evaluated to identity. Caught by measuring wrist→foregrip
   distance (0.48 m) instead of trusting that "clips play".
4. **Pistol clips ≠ rifle clips.** UAL has no rifle aim/fire/reload set
   (UAL2 is melee-only), so `Pistol_*` clips alone produce wrong weapon
   interaction even when the body motion is plausible.

## 2. Bone mapping / retargeting review

`retarget.ts` was re-audited: world-space delta
`R_dst = (R_src·R_src_bind⁻¹)·R_dst_bind` per joint, pelvis position track
for root motion, 30 fps resample. Verified outputs on 4 models: correct limb
world motion (walk stride ≈0.63 m, run ≈1.17 m, crouch pelvis 0.9→0.44 m,
death head 1.54→0.04 m). No cumulative-rotation or space-conversion defects
found; remaining artifact is semantic (pistol vs rifle poses), addressed by
the constraint layer below rather than re-baking clips.

## 3. Weapon rig architecture (`src/game/weaponRig.ts`, new)

Hierarchy (built by `attachRifleToSkeleton` in `soldierAnims.ts`):

```
Bip01_R_Hand
 └─ weapon_anchor   (grip contact offset in palm space, per-model tunable)
     └─ rifle_aim_pivot   (rotation-only; driven to desired world orientation)
         ├─ rifle_body     (recoil offset) → receiver/barrel/mag/stock/sight/grip meshes
         │    └─ rifle_muzzle
         ├─ rifle_foregrip (IK target, +Z barrel frame)
         └─ rifle_magwell  (reload path reference)
```

Weapon local frame: **+Z = muzzle, +Y = up, origin = pistol-grip contact**.
Mesh offsets were re-laid so the grip contact is the pivot origin; muzzle at
z≈0.75.

Per frame, after `mixer.update()`:

1. **Right-hand finger wrap** — corrective twist rotating the hand bone so
   the finger direction points at the receiver (angle-limited ≤1.2 rad,
   weight-blended). Keeps the palm on the pistol grip.
2. **Aim constraint** — `aimPivot` world quaternion is driven to the desired
   direction: aim mode → toward `aimTarget` (enemy player-chest / ADS);
   otherwise level character-forward with a slight ready pitch. Smoothed at
   ~14/s. The grip contact stays planted in the palm because only the pivot
   rotates.
3. **Recoil** — decaying kick on `rifle_body` (−4.5 cm, −0.1 rad pitch,
   ~7/s decay) triggered on every `shoot` overlay; muzzle moves with it.
4. **Left-arm two-bone IK** — analytic shoulder→elbow→wrist solve with a
   pole-directed elbow (outward+down from the spine). During `reload` the IK
   target follows a scripted rifle-space path: foregrip → mag well →
   tilt-out → mag well → foregrip (smoothstep keys), producing release →
   magazine interaction → return without arm-through-weapon passes.
5. **Left-hand finger wrap** — same corrective twist toward the contact
   point so fingers close on the handguard.

IK blend per action (`SOLDIER_IK_WEIGHTS`, shared by enemies/MP/inspect):
1.0 for idle/walk/run/crouch/aim/shoot/reload, 0.45 sprint (weapon-carry),
0.35 hit, 0.4 jump, 0 death.

## 4. Per-model configuration

`getGripTuning(modelId)` returns `{ anchorPos, readyPitch, poleBias }`;
`GRIP_TUNING` is keyed by character id for proportion outliers. All 14
supplied rigs share the identical Biped skeleton (verified: same 80 bone
names), so defaults fit every GLB — measured wrist→grip ≈5.7 cm and
wrist→foregrip ≈5 cm on m01/m02/m05/m08/m10.

## 5. Integration

- **Enemies** (`Enemies.ts`): `extWeapon` rig created in `applyExternalBody`;
  `updateWeaponRig` runs inside the existing 55 m skeletal culling gate —
  distant enemies skip IK entirely. `aim` follows `extAction==='aim'`,
  `aimTarget` = player chest (+1.2 m), `reloadT` derived from the overlay
  timer, recoil triggered in `extPlayOverlay('shoot')`.
- **Multiplayer** (`multiplayer.ts` + `Engine.ts`): remote GLB avatars get
  `attachRifleToSkeleton` + `createWeaponRig`; `update(dt, playerPos)` drives
  the same constraint (aim = ADS flag, 60 m gate). Recoil on `playShot`.
- **Inspect** (`ModelInspect.tsx`): `/?inspect=1` now has `sprint`/`jump`
  buttons plus **pause**, **skeleton** (SkeletonHelper per model) and
  **ik markers** (foregrip/magwell/muzzle spheres riding the rifle)
  toggles. Weapon pipeline runs identically to gameplay.

## 6. Runtime verification (measured, not screenshots-only)

`?inspect=1`, all 14 GLBs:

| Check | Result |
|---|---|
| Left wrist → foregrip | **0.050–0.059 m** in idle, aim, walk (samples over full stride) |
| Right wrist → grip pivot | 0.057 m (palm depth) |
| Muzzle direction (ready) | level +Z, ~6 cm above grip line |
| Aim pose | muzzle 0.79 m forward at head height, both wrists on weapon |
| Reload | wrist 0.32 m from foregrip → **0.02 m from mag well** mid-clip → back to 0.05 m |
| Death | pelvis → ground, IK weight → 0, weapon follows hand |
| In-game | 3/3 enemies `weapon:true`, mixers + patrol states live |

Before/after: previously muzzle floated ~0.7 m off-axis and the left hand
never touched the weapon; now both contacts hold through every tested state.

## 7. Performance

IK = 2-bone analytic solve (~10 quaternion ops) + 2 finger-align twists per
visible soldier per frame — no per-frame allocation (scratch objects on the
rig state). Gated by the existing 55 m enemy culling and a 60 m MP gate;
mixers/clips/caching/`SkeletonUtils.clone` unchanged.

## 8. Remaining limitations

- Aim/fire/reload **body** animation is still the UAL pistol set — the
  weapon-facing correctness comes from the constraint layer (aim pivot +
  two-hand IK + scripted reload path), not from rifle-specific clips. A
  dedicated rifle animation set would improve elbow/shoulder aesthetics.
- Sprint uses partial IK (0.45) — a proper rifle-carry clip would look
  better than the blended solution.
- Right-hand fingers wrap via corrective twist, not per-finger curl
  animation; finger bones are mapped but not individually posed.
- MP remote-soldier IK verified through the shared pipeline, not a live
  two-client session.
