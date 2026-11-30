# Phase 3: functional rig (2026-11-30 PT)

`OC_Hypercar_P3.blend` is built from `../phase2b/OC_Hypercar_P2b.blend` by `scripts/build_p3.py`. The rig follows
the conventions in the game's `src/game/vehicle/PlayerCar.ts`: per wheel a steer group with a spin group inside it,
and lights found by name.

| Object | What it is |
| --- | --- |
| `OC_Hypercar` | The root empty. Everything is parented under it. |
| `wheel_XX_steer` > `wheel_XX_spin` > `wheel_XX_tyre` (+ barrel, spokes, hub, centre lock, disc) | The steer group sits at the hub and turns about Z (fronts only, `steers`). The spin group turns about X and carries `radius_m`. |
| `wheel_XX_caliper` | Under the steer group: it steers but never spins. |
| `headL` / `headR`, `tailL` / `tailR` | Headlamp blades and the red tail blades. |
| `brakeGlow` | The red strip under the tail blades. Off by default; the game raises its emission on the brakes. |
| `sigL` / `sigR` | Amber front and rear strips. Off by default; the game blinks them. |
| `reverse` | White, rear centre, off by default. |
| `drl` | Groups the ice-blue V edges, splitter, sill, skirt and diffuser-fin lights. |
| `door_L_hinge` / `door_R_hinge` > `door_L` / `door_R` | Dihedral doors: hinge at the A-pillar base, open about local X (positive is up), max 75°. |
| `eye`, `steer_column` | Anchors. They are provisional; Phase 4 sets them from the cockpit. The game's hypercar eye is (−0.27, 1.01, 0.0) in game axes, which is (0.27, 0.0, 1.01) here. |
| `collision_hull` | A convex hull of the body, 188 tris, hidden in renders. |
| `collision_box` | 4.72 × 2.04 × 1.10 m, matching cars.ts halfL 2.36 / halfW 1.02. |

**Axes:** Blender has front at −Y and Z up. The game has front at −Z and Y up. At glTF export (Phase 5/6) the root
turns 180° about Z so the car faces the game's −Z.

**Proof:** `rig_checks.txt` has 25 checks, all passing. They cover the hierarchy, each tyre centred on its pivot
(0 mm), every named object, the hull at most 300 tris, and the box size. `p3_pose.jpg` shows `scripts/pose_p3.py`'s
posed copy: front wheels steered 25°, all wheels spun, the left door open 60°, and brake, signal and reverse lit.

**Physics coupling:** nothing in the physics changes. The box is the physics' own size. How the game's PlayerCar
drives these nodes from a loaded GLB is Phase 6, and the design is Fable-class (see the Fable prompt in
`../audit-phase1/AUDIT.md`).

**Manual modeling flagged:** the inner door skins and door shuts. The doors are cut from the TRELLIS shell, so an
open door shows a hollow (visible in `p3_pose.jpg`).
