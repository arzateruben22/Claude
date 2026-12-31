# Motion measurements | BEFORE

The studio advanced each of its 32 actions on six actors at 60 Hz, LOD 1. The 192 takes contain 53,832 samples including each initial pose. The studio returned a skinned foot height for 53,832 samples. There are 480 pair comparisons. These are observations on a flat studio floor. They do not certify the in-game tests, visual quality or performance.

## Comparison across the six actors

Distances are in cm. Slide, single-marker excursion, support offset and joint speed show the largest value from any actor. Low is the smallest signed height of the measured foot vertices. The final columns compare same-action motion at matched times across all 15 pairs. A dot marks unavailable data.

| Action | Slide | One marker | Low | Support offset | Peak °/s | Pair r range | Highest r |
|---|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 0.00 | 0.00 | 0.0 | 204 | -0.170–0.606 | Danny + Tyrone |
| walk | 0.13 | 8.57 | -3.02 | 26.6 | 1412 | 0.250–0.964 | Jordy + Kate |
| jog | 5.12 | 10.07 | -3.02 | 37.3 | 3561 | 0.491–0.987 | Jordy + Kate |
| stop | 0.08 | 14.05 | -3.02 | 22.1 | 1408 | 0.649–0.971 | Jordy + Kate |
| turn | 1.29 | 2.92 | 0.00 | 15.1 | 1011 | 0.703–0.970 | Chad + Kate |
| corner | 21.90 | 23.58 | -3.02 | 44.2 | 1544 | 0.214–0.983 | Jordy + Kate |
| back | 0.07 | 5.26 | -1.20 | 21.2 | 1434 | 0.337–0.975 | Jordy + Kate |
| side | 14.83 | 19.94 | -0.97 | 33.3 | 1860 | 0.288–0.974 | Jordy + Kate |
| pace | 0.01 | 7.65 | -3.02 | 22.1 | 1419 | -0.109–0.990 | Jordy + Kate |
| wave | 0.00 | 0.00 | 0.00 | 0.0 | 248 | 0.098–0.932 | Jordy + Chad |
| talk | 0.00 | 0.00 | 0.00 | 0.0 | 280 | 0.373–0.870 | Jordy + Tyrone |
| laugh | 0.00 | 0.00 | 0.00 | 0.0 | 450 | 0.963–0.996 | Luna + Chad |
| counter | 0.00 | 0.00 | 0.00 | 0.0 | 328 | 0.887–0.999 | Luna + Danny |
| sit | 3.90 | 45.07 | -3.02 | 42.7 | 1172 | 0.618–0.960 | Jordy + Kate |
| stool | 0.67 | 8.72 | -3.02 | 43.7 | 1305 | 0.335–0.965 | Jordy + Danny |
| rise | 0.67 | 6.21 | -1.49 | 42.7 | 694 | 0.524–0.940 | Danny + Kate |
| drink | 0.00 | 0.00 | 0.00 | 0.0 | 453 | 0.207–0.857 | Chad + Tyrone |
| eat | 0.00 | 0.00 | 0.00 | 0.0 | 448 | 0.114–0.845 | Jordy + Chad |
| sway | 0.00 | 0.00 | 0.00 | 1.2 | 602 | -0.518–0.827 | Jordy + Chad |
| two-step | 0.00 | 0.00 | 0.00 | 10.3 | 659 | -0.194–0.588 | Jordy + Chad |
| arm-pump | 0.00 | 0.00 | 0.00 | 0.0 | 861 | -0.394–0.578 | Jordy + Chad |
| cheer | 0.00 | 0.00 | 0.00 | 0.0 | 818 | 0.891–0.991 | Danny + Tyrone |
| groan | 0.00 | 0.00 | 0.00 | 0.0 | 756 | 0.919–0.995 | Danny + Tyrone |
| clap | 0.00 | 0.00 | 0.00 | 0.0 | 488 | 0.398–0.958 | Danny + Tyrone |
| wipe | 0.00 | 0.00 | 0.00 | 0.0 | 253 | 0.602–0.996 | Jordy + Danny |
| pool-stance | 1.92 | 7.12 | -0.54 | 3.3 | 412 | 0.889–1.000 | Danny + Tyrone |
| pool-shot | 1.95 | 7.12 | -0.48 | 2.1 | 508 | 0.816–0.991 | Jordy + Chad |
| dart-throw | 1.04 | 1.04 | 0.00 | 0.0 | 709 | 0.829–0.992 | Jordy + Chad |
| shuffle-slide | 1.62 | 2.43 | 0.00 | 15.1 | 676 | 0.647–0.969 | Jordy + Chad |
| party | 0.00 | 0.00 | 0.00 | 12.7 | 945 | -0.074–0.747 | Jordy + Chad |
| party-small | 0.00 | 0.00 | 0.00 | 0.0 | 416 | 0.056–0.757 | Jordy + Chad |
| shake | 0.00 | 0.00 | 0.00 | 0.0 | 182 | -0.142–0.962 | Danny + Tyrone |

## Reading a take

* The full studio cycle is 22 s for idle, 5.5 s for sit and stool, 4 s otherwise. Rise starts from the studio’s pre-seated pose. This includes transitions and settling beyond the end of shorter reel edits.
* Slide estimates a flat plant when heel and ball on the same foot both stay within 5 mm of floor level for at least 100 ms. The score is the largest horizontal excursion from the interval’s start, measured separately for each marker on each foot. Coverage gives the share of all ticks in a qualifying interval on either foot, including entry and exit poses. A low score can reflect limited contact during the actual action.
* One marker repeats the measurement with only one point at or below 1 cm. Heel roll can produce large excursions even with a fixed pivot. The raw data also includes the 1.9 cm screen used for the contact display. The markers follow the ankle bone from a rest-pose estimate. They cannot identify animator lock state, toe flex or intentional pivots.
* Low is the signed minimum world height at each tick across the active skinned mesh vertices picked by the studio for the feet. Positive values are above the floor. Separate shoe accessories or another mesh may extend farther. A missing-vertex sentinel of 9 m is discarded.
* Knee and elbow flexion use the angles between consecutive world-space limb segments. Zero is straight. The per-side ranges are unsigned degrees and cannot determine reverse bending. Hip height is world Y.
* Balance uses the horizontal distance of the hip projection from the convex hull of heel and ball markers at or below 1.9 cm. Zero means inside. Offset reports the mean and maximum during supported ticks, excluding the studio’s seated flag. In flight or without a low marker there is no offset. A running body can move outside the support area. This estimate lacks mass and momentum.
* Every common bone uses the shortest local quaternion difference in its parent frame. Speed is the angular velocity magnitude in °/s. Acceleration is the magnitude of the vector change per second in °/s². Peaks are unfiltered. Four-place sample rounding introduces noise, particularly in second differences. No separate sculpted finger rigs, face UVs or whole-group rotation are included.
* For each action, Pearson r compares the two actors’ RMS angular speed over all 26 common bones at each matched tick, with no lag adjustment. A shared start cue can increase correlation. The metric does not compare pose directions or establish that a crowd marches in step. Constant signals give no correlation.

## Each take

Left and right use the actor’s own sides. Speed and acceleration each show the peak joint and value. The two peaks may occur at different times. Pair r identifies the closest of the five other actors on the same action.

### Jordy (mateo-reyes)

| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–29 | 13–87 / 13–117 | 66.6–67.4 | 0.0 / 0.0 | foreR 204 | foreR 1015 | Luna 0.150 |
| walk | 0.01 | 69% | 8.37 | -0.73 | 11–69 / 11–68 | 14–85 / 16–86 | 61.7–67.0 | 9.6 / 19.6 | shinR 1408 | shinR 84464 | Kate 0.964 |
| jog | 5.12 | 52% | 10.00 | -0.73 | 11–89 / 11–91 | 14–84 / 16–84 | 61.0–67.2 | 12.7 / 21.3 | shinR 3369 | thighR 216212 | Kate 0.987 |
| stop | 0.01 | 84% | 12.87 | -0.73 | 11–69 / 11–64 | 14–87 / 16–87 | 61.7–67.3 | 3.9 / 19.6 | shinR 1408 | shinR 84464 | Kate 0.971 |
| turn | 1.24 | 100% | 2.69 | 0.00 | 11–61 / 11–54 | 14–16 / 16–17 | 65.5–67.4 | 2.3 / 14.7 | shinL 719 | shinR 40060 | Kate 0.969 |
| corner | 11.44 | 59% | 11.71 | -0.73 | 11–67 / 11–68 | 14–35 / 16–35 | 61.9–67.0 | 10.5 / 21.0 | shinR 1399 | shinL 120518 | Kate 0.983 |
| back | 0.01 | 78% | 2.50 | -1.20 | 11–64 / 11–64 | 14–85 / 16–86 | 60.6–67.3 | 8.0 / 15.3 | shinR 1401 | shinR 127239 | Kate 0.975 |
| side | 14.67 | 87% | 14.67 | -0.24 | 11–65 / 11–62 | 14–85 / 16–86 | 63.4–67.3 | 11.3 / 27.5 | shinR 1856 | shinR 110807 | Kate 0.974 |
| pace | 0.01 | 54% | 7.65 | -0.73 | 11–67 / 11–67 | 14–34 / 16–34 | 61.7–67.0 | 10.9 / 19.4 | shinR 1331 | shinL 91874 | Kate 0.990 |
| wave | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–87 | 66.6–67.4 | 0.0 / 0.0 | foreR 229 | armR 10573 | Chad 0.932 |
| talk | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–87 | 66.6–67.4 | 0.0 / 0.0 | foreR 277 | foreL 5667 | Tyrone 0.870 |
| laugh | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–33 / 16–113 | 66.6–67.4 | 0.0 / 0.0 | foreR 440 | foreR 4560 | Luna 0.994 |
| counter | 0.00 | 100% | 0.00 | 0.00 | 11–28 / 11–11 | 14–30 / 15–16 | 66.7–67.4 | 0.0 / 0.0 | shinL 77 | shinL 1367 | Tyrone 0.995 |
| sit | 0.49 | 43% | 7.16 | -0.70 | 11–92 / 11–91 | 14–83 / 16–84 | 60.4–67.0 | 4.9 / 25.9 | shinL 1088 | shinL 75217 | Kate 0.960 |
| stool | 0.49 | 43% | 7.16 | -0.70 | 11–96 / 11–96 | 14–83 / 16–84 | 61.7–92.3 | 4.4 / 24.6 | shinL 1088 | shinL 65304 | Danny 0.965 |
| rise | 0.08 | 79% | 4.39 | -0.70 | 11–89 / 11–89 | 16–83 / 16–84 | 61.3–67.1 | 3.3 / 26.1 | shinL 682 | footL 47491 | Kate 0.918 |
| drink | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–152 | 66.6–67.4 | 0.0 / 0.0 | foreR 412 | foreR 4433 | Chad 0.855 |
| eat | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–145 | 66.6–67.4 | 0.0 / 0.0 | foreR 400 | foreR 4351 | Chad 0.845 |
| sway | 0.00 | 100% | 0.00 | 0.00 | 11–53 / 11–47 | 14–80 / 16–80 | 64.2–67.3 | 0.0 / 0.0 | shinL 392 | shinL 27582 | Chad 0.827 |
| two-step | 0.00 | 100% | 0.00 | 0.00 | 11–66 / 11–62 | 14–58 / 16–58 | 64.7–67.2 | 2.2 / 8.9 | shinL 451 | shinR 43215 | Chad 0.588 |
| arm-pump | 0.00 | 100% | 0.00 | 0.00 | 13–48 / 11–45 | 14–84 / 16–52 | 63.7–67.3 | 0.0 / 0.0 | armR 654 | shinL 52023 | Chad 0.578 |
| cheer | 0.00 | 78% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–87 | 66.6–73.8 | 0.0 / 0.0 | armL 812 | armL 11340 | Chad 0.975 |
| groan | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–142 / 16–142 | 66.6–67.4 | 0.0 / 0.0 | armR 707 | armR 8369 | Chad 0.982 |
| clap | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–87 | 66.6–67.4 | 0.0 / 0.0 | armR 338 | armR 4268 | Chad 0.940 |
| wipe | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–62 / 16–58 | 66.6–67.4 | 0.0 / 0.0 | foreL 239 | armR 2846 | Danny 0.996 |
| pool-stance | 1.39 | 100% | 5.55 | -0.54 | 21–38 / 11–29 | 14–18 / 16–96 | 66.6–67.4 | 0.5 / 2.1 | foreR 396 | foreR 4710 | Danny 1.000 |
| pool-shot | 1.39 | 100% | 5.33 | -0.09 | 11–38 / 11–25 | 14–87 / 16–116 | 66.6–67.4 | 0.3 / 2.1 | foreR 488 | foreR 7522 | Chad 0.991 |
| dart-throw | 0.57 | 100% | 0.85 | 0.00 | 11–34 / 11–25 | 14–87 / 16–125 | 66.6–67.4 | 0.0 / 0.0 | foreR 709 | foreR 42501 | Chad 0.992 |
| shuffle-slide | 1.17 | 100% | 1.17 | 0.00 | 11–44 / 11–25 | 14–87 / 16–87 | 66.6–67.4 | 2.9 / 15.1 | foreR 378 | foreR 4760 | Chad 0.969 |
| party | 0.00 | 54% | 0.00 | 0.00 | 11–68 / 11–66 | 14–95 / 16–95 | 63.2–70.8 | 3.5 / 11.1 | armL 886 | shinR 79699 | Chad 0.747 |
| party-small | 0.00 | 100% | 0.00 | 0.00 | 11–37 / 11–34 | 14–82 / 16–82 | 65.5–67.3 | 0.0 / 0.0 | foreL 338 | shinL 28105 | Chad 0.757 |
| shake | 0.00 | 100% | 0.00 | 0.00 | 11–29 / 11–25 | 14–87 / 16–87 | 66.6–67.4 | 0.0 / 0.0 | head 172 | head 5798 | Chad 0.795 |

### Luna (luna)

| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–28 | 11–82 / 82–107 | 88.0–88.6 | 0.0 / 0.0 | armR 182 | armR 898 | Jordy 0.150 |
| walk | 0.13 | 60% | 4.21 | -0.29 | 10–67 / 10–61 | 13–81 / 11–82 | 81.3–88.6 | 5.6 / 26.6 | shinR 1074 | shinR 79338 | Chad 0.321 |
| jog | 4.98 | 53% | 10.01 | -0.29 | 10–80 / 10–82 | 13–83 / 11–83 | 78.3–88.5 | 13.1 / 37.3 | shinR 2702 | shinR 149813 | Kate 0.572 |
| stop | 0.02 | 90% | 3.84 | -0.29 | 10–61 / 10–59 | 12–82 / 19–107 | 81.3–88.9 | 2.0 / 19.0 | shinL 928 | shinL 68908 | Tyrone 0.755 |
| turn | 0.05 | 100% | 1.19 | 0.04 | 10–47 / 10–49 | 11–81 / 11–82 | 88.4–88.9 | 1.2 / 8.7 | shinL 756 | shinL 45207 | Danny 0.900 |
| corner | 1.70 | 59% | 10.45 | -0.29 | 10–78 / 10–59 | 15–81 / 16–82 | 75.5–88.7 | 7.5 / 44.2 | shinL 1124 | shinL 59968 | Tyrone 0.317 |
| back | 0.07 | 77% | 5.26 | 0.01 | 10–62 / 10–55 | 13–81 / 11–82 | 77.5–88.6 | 5.1 / 21.2 | shinL 1344 | shinR 94221 | Kate 0.396 |
| side | 10.77 | 85% | 19.94 | -0.03 | 10–58 / 10–57 | 13–81 / 11–82 | 82.9–88.6 | 8.0 / 28.2 | shinR 1423 | shinR 89042 | Danny 0.371 |
| pace | 0.01 | 56% | 3.42 | -0.29 | 10–60 / 10–60 | 18–81 / 19–82 | 79.1–88.6 | 6.1 / 21.1 | shinL 1009 | shinL 60538 | Chad 0.058 |
| wave | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 12–82 / 16–107 | 88.3–88.6 | 0.0 / 0.0 | armR 248 | armR 14908 | Jordy 0.789 |
| talk | 0.00 | 100% | 0.00 | 0.04 | 10–20 / 10–20 | 12–81 / 11–82 | 88.5–88.9 | 0.0 / 0.0 | foreR 245 | foreL 5393 | Chad 0.845 |
| laugh | 0.00 | 100% | 0.00 | 0.04 | 10–20 / 10–20 | 17–81 / 82–112 | 88.5–88.9 | 0.0 / 0.0 | foreL 293 | foreL 3062 | Chad 0.996 |
| counter | 0.00 | 100% | 0.00 | 0.04 | 10–10 / 10–20 | 28–81 / 13–82 | 88.5–88.9 | 0.0 / 0.0 | foreR 317 | armR 3475 | Danny 0.999 |
| sit | 3.90 | 43% | 45.07 | -0.29 | 10–92 / 10–92 | 14–82 / 11–82 | 57.0–88.8 | 10.9 / 42.7 | shinR 923 | footL 53240 | Chad 0.755 |
| stool | 0.67 | 41% | 8.72 | -0.29 | 10–93 / 10–93 | 14–82 / 11–82 | 75.5–90.8 | 7.1 / 43.7 | handL 1305 | handR 153558 | Chad 0.404 |
| rise | 0.67 | 78% | 6.21 | 0.04 | 10–92 / 10–92 | 13–67 / 11–107 | 57.0–88.7 | 7.8 / 42.7 | shinR 677 | footL 53046 | Chad 0.749 |
| drink | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 12–82 / 82–152 | 88.3–88.6 | 0.0 / 0.0 | armR 453 | armR 5279 | Chad 0.836 |
| eat | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 12–82 / 82–145 | 88.3–88.6 | 0.0 / 0.0 | armR 448 | armR 5268 | Tyrone 0.807 |
| sway | 0.00 | 100% | 0.00 | 0.04 | 10–39 / 17–43 | 64–81 / 64–82 | 85.8–88.5 | 0.1 / 1.2 | shinL 285 | shinL 22097 | Tyrone 0.283 |
| two-step | 0.00 | 100% | 0.00 | 0.04 | 10–57 / 10–59 | 58–81 / 58–82 | 86.3–88.5 | 2.2 / 8.7 | shinL 393 | shinL 36635 | Tyrone 0.335 |
| arm-pump | 0.00 | 100% | 0.00 | 0.04 | 10–36 / 18–41 | 81–84 / 30–82 | 85.3–88.5 | 0.0 / 0.0 | armR 861 | shinL 46344 | Tyrone 0.428 |
| cheer | 0.00 | 78% | 0.00 | 0.04 | 10–12 / 16–24 | 12–82 / 22–107 | 88.3–95.4 | 0.0 / 0.0 | armL 793 | armR 11777 | Chad 0.962 |
| groan | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 12–142 / 82–142 | 88.3–88.6 | 0.0 / 0.0 | armR 718 | armR 8418 | Tyrone 0.981 |
| clap | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 12–81 / 72–107 | 88.3–88.6 | 0.0 / 0.0 | armR 488 | armR 6035 | Chad 0.887 |
| wipe | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 62–81 / 46–82 | 88.3–88.6 | 0.0 / 0.0 | foreR 213 | foreR 2634 | Chad 0.948 |
| pool-stance | 1.66 | 11% | 7.12 | 0.04 | 10–22 / 20–28 | 18–81 / 82–96 | 88.3–88.6 | 1.7 / 3.3 | foreL 342 | foreL 4159 | Chad 0.977 |
| pool-shot | 1.66 | 82% | 7.12 | 0.04 | 10–20 / 16–25 | 12–82 / 56–116 | 88.3–88.6 | 0.0 / 0.3 | foreR 446 | foreR 7522 | Jordy 0.949 |
| dart-throw | 0.28 | 100% | 0.28 | 0.04 | 10–16 / 16–24 | 12–82 / 40–125 | 88.3–88.6 | 0.0 / 0.0 | foreR 709 | foreR 42501 | Jordy 0.919 |
| shuffle-slide | 0.18 | 76% | 0.35 | 0.04 | 10–26 / 16–31 | 12–82 / 18–107 | 88.3–88.6 | 0.0 / 0.0 | armR 676 | armR 8358 | Jordy 0.932 |
| party | 0.00 | 58% | 0.00 | 0.04 | 10–56 / 13–58 | 35–95 / 35–95 | 84.8–92.1 | 1.6 / 8.0 | armL 731 | shinL 62093 | Tyrone 0.365 |
| party-small | 0.00 | 100% | 0.00 | 0.04 | 10–24 / 17–32 | 81–82 / 82–82 | 87.1–88.5 | 0.0 / 0.0 | armR 184 | shinL 21330 | Jordy 0.536 |
| shake | 0.00 | 100% | 0.00 | 0.04 | 10–12 / 16–24 | 12–82 / 82–107 | 88.3–88.6 | 0.0 / 0.0 | armR 182 | head 5798 | Jordy 0.693 |

### Danny (danny-tran)

| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–27 | 11–85 / 11–114 | 65.6–66.2 | 0.0 / 0.0 | foreR 204 | foreR 1019 | Tyrone 0.606 |
| walk | 0.07 | 61% | 8.19 | -0.92 | 11–69 / 11–69 | 13–85 / 14–85 | 60.6–66.1 | 7.8 / 17.6 | shinR 1412 | shinL 83255 | Kate 0.699 |
| jog | 5.12 | 52% | 9.84 | -0.92 | 11–91 / 11–91 | 13–85 / 15–85 | 60.0–65.8 | 12.3 / 20.0 | shinR 3349 | thighR 206469 | Chad 0.803 |
| stop | 0.01 | 85% | 14.05 | -0.92 | 11–69 / 11–64 | 13–85 / 14–85 | 60.6–66.2 | 2.7 / 17.6 | shinR 1237 | shinL 83255 | Jordy 0.912 |
| turn | 1.09 | 100% | 2.36 | 0.00 | 11–61 / 11–55 | 13–85 / 14–85 | 64.7–66.2 | 2.1 / 13.4 | shinR 760 | shinR 45618 | Luna 0.900 |
| corner | 9.62 | 61% | 9.86 | -0.92 | 11–68 / 11–68 | 17–85 / 18–85 | 60.9–65.9 | 7.5 / 20.7 | shinR 1457 | shinL 91310 | Jordy 0.610 |
| back | 0.01 | 79% | 2.84 | -0.96 | 11–64 / 11–64 | 13–85 / 14–85 | 59.3–66.0 | 7.0 / 15.3 | shinR 1434 | shinL 127768 | Kate 0.627 |
| side | 14.83 | 85% | 14.83 | -0.30 | 11–66 / 11–63 | 13–85 / 14–85 | 61.3–66.1 | 10.3 / 28.3 | shinR 1778 | shinR 106670 | Kate 0.511 |
| pace | 0.01 | 58% | 6.92 | -0.92 | 11–68 / 11–68 | 18–85 / 19–85 | 60.7–65.9 | 8.3 / 18.9 | shinL 1360 | shinL 80453 | Kate 0.452 |
| wave | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–85 | 65.6–66.2 | 0.0 / 0.0 | foreR 232 | armR 9277 | Tyrone 0.919 |
| talk | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–85 | 65.6–66.2 | 0.0 / 0.0 | foreL 280 | foreL 3117 | Luna 0.803 |
| laugh | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 17–85 / 85–115 | 65.6–66.2 | 0.0 / 0.0 | foreL 316 | foreL 3281 | Luna 0.994 |
| counter | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–11 | 28–85 / 13–85 | 65.7–66.2 | 0.0 / 0.0 | foreR 328 | foreR 3430 | Luna 0.999 |
| sit | 0.47 | 43% | 7.00 | -0.92 | 11–92 / 11–92 | 12–85 / 14–85 | 58.8–65.8 | 4.5 / 26.1 | shinL 1172 | shinL 82871 | Jordy 0.957 |
| stool | 0.47 | 43% | 7.00 | -0.92 | 11–96 / 11–96 | 12–85 / 14–85 | 60.6–90.8 | 4.1 / 25.2 | shinL 1172 | shinL 70297 | Jordy 0.965 |
| rise | 0.06 | 79% | 2.71 | -0.55 | 11–89 / 11–89 | 12–56 / 13–56 | 59.8–66.1 | 3.1 / 26.3 | shinL 686 | footL 47903 | Kate 0.940 |
| drink | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–152 | 65.6–66.2 | 0.0 / 0.0 | foreR 190 | foreR 1774 | Tyrone 0.853 |
| eat | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–145 | 65.6–66.2 | 0.0 / 0.0 | foreR 173 | foreR 1667 | Tyrone 0.830 |
| sway | 0.00 | 100% | 0.00 | 0.00 | 11–52 / 11–50 | 64–85 / 64–85 | 63.1–66.2 | 0.0 / 0.0 | shinL 410 | shinL 33576 | Chad 0.751 |
| two-step | 0.00 | 100% | 0.00 | 0.00 | 11–67 / 11–65 | 58–85 / 58–85 | 63.6–66.2 | 1.6 / 8.2 | shinR 454 | shinL 52712 | Kate 0.494 |
| arm-pump | 0.00 | 100% | 0.00 | 0.00 | 11–48 / 11–46 | 84–85 / 30–85 | 62.6–66.1 | 0.0 / 0.0 | armR 658 | shinR 71579 | Chad 0.423 |
| cheer | 0.00 | 78% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–85 | 65.6–72.6 | 0.0 / 0.0 | armL 818 | armL 11829 | Tyrone 0.991 |
| groan | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–142 / 14–142 | 65.6–66.2 | 0.0 / 0.0 | armR 647 | armR 7687 | Tyrone 0.995 |
| clap | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–85 | 65.6–66.2 | 0.0 / 0.0 | armL 298 | armL 3527 | Tyrone 0.958 |
| wipe | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 62–85 / 46–85 | 65.6–66.2 | 0.0 / 0.0 | armR 207 | armR 2572 | Jordy 0.996 |
| pool-stance | 1.00 | 100% | 5.45 | -0.40 | 21–37 / 11–29 | 18–85 / 85–96 | 65.6–66.2 | 0.2 / 1.1 | foreL 358 | foreL 4268 | Tyrone 1.000 |
| pool-shot | 1.32 | 100% | 5.24 | -0.04 | 11–37 / 11–25 | 13–85 / 14–116 | 65.6–66.2 | 0.1 / 1.1 | foreR 446 | foreR 7522 | Tyrone 0.983 |
| dart-throw | 0.62 | 100% | 0.84 | 0.00 | 11–33 / 11–25 | 13–85 / 14–125 | 65.6–66.2 | 0.0 / 0.0 | foreR 709 | foreR 42501 | Tyrone 0.971 |
| shuffle-slide | 1.15 | 100% | 1.15 | 0.00 | 11–43 / 11–25 | 13–85 / 14–85 | 65.6–66.2 | 2.6 / 13.7 | foreR 368 | foreR 4684 | Tyrone 0.966 |
| party | 0.00 | 54% | 0.00 | 0.00 | 11–68 / 11–67 | 35–95 / 35–95 | 62.1–69.7 | 3.1 / 12.7 | armL 944 | shinL 54973 | Chad 0.715 |
| party-small | 0.00 | 100% | 0.00 | 0.00 | 11–37 / 11–35 | 82–85 / 82–85 | 64.4–66.1 | 0.0 / 0.0 | shinR 241 | shinR 28934 | Luna 0.392 |
| shake | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–25 | 13–85 / 14–85 | 65.6–66.2 | 0.0 / 0.0 | head 172 | head 5821 | Tyrone 0.962 |

### Chad (chad)

| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–86 / 12–119 | 71.9–72.6 | 0.0 / 0.0 | foreR 204 | shinR 1776 | Jordy 0.120 |
| walk | 0.04 | 60% | 5.03 | -3.02 | 3–67 / 4–69 | 12–33 / 15–35 | 66.4–72.1 | 8.9 / 19.1 | shinL 1362 | shinL 81747 | Tyrone 0.458 |
| jog | 5.10 | 49% | 6.39 | -3.02 | 3–88 / 11–87 | 12–84 / 15–84 | 65.5–72.1 | 14.5 / 24.5 | shinR 3561 | shinR 294570 | Danny 0.803 |
| stop | 0.04 | 81% | 5.03 | -3.02 | 3–66 / 3–63 | 12–34 / 13–33 | 66.4–72.6 | 3.7 / 17.5 | shinL 1362 | shinL 81747 | Tyrone 0.897 |
| turn | 1.29 | 100% | 2.92 | 0.05 | 3–54 / 3–57 | 12–14 / 13–15 | 71.0–72.6 | 2.4 / 14.6 | shinL 1011 | shinL 60645 | Kate 0.970 |
| corner | 21.90 | 59% | 23.58 | -3.02 | 3–65 / 11–65 | 12–34 / 15–35 | 66.4–72.3 | 8.7 / 16.9 | shinR 1360 | shinL 112334 | Jordy 0.288 |
| back | 0.01 | 78% | 3.16 | -0.70 | 3–62 / 4–62 | 12–33 / 15–33 | 65.3–72.2 | 8.1 / 17.7 | shinL 1365 | shinR 104806 | Danny 0.445 |
| side | 10.35 | 78% | 18.08 | -0.97 | 3–63 / 6–60 | 12–33 / 15–32 | 66.5–72.2 | 10.3 / 33.3 | shinR 1715 | shinR 102508 | Tyrone 0.381 |
| pace | 0.01 | 52% | 5.76 | -3.02 | 3–65 / 11–65 | 12–33 / 15–34 | 66.3–72.2 | 9.8 / 18.7 | shinL 1419 | shinL 85139 | Tyrone 0.274 |
| wave | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–34 / 13–63 | 71.9–72.6 | 0.0 / 0.0 | foreR 222 | armR 11391 | Jordy 0.932 |
| talk | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–62 / 13–61 | 71.9–72.6 | 0.0 / 0.0 | foreR 252 | foreL 3551 | Luna 0.845 |
| laugh | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–26 / 15–115 | 71.9–72.6 | 0.0 / 0.0 | foreR 450 | foreR 4665 | Luna 0.996 |
| counter | 0.00 | 100% | 0.00 | 0.05 | 3–5 / 3–26 | 12–29 / 14–15 | 71.9–72.6 | 0.0 / 0.0 | shinR 91 | shinL 2310 | Tyrone 0.986 |
| sit | 0.15 | 41% | 6.58 | -3.02 | 3–91 / 3–91 | 12–86 / 15–83 | 60.5–72.5 | 7.1 / 34.5 | shinL 1028 | shinL 61696 | Tyrone 0.897 |
| stool | 0.15 | 41% | 4.34 | -3.02 | 3–95 / 3–95 | 12–86 / 15–83 | 66.3–92.2 | 5.4 / 34.5 | shinL 1028 | shinL 61696 | Tyrone 0.915 |
| rise | 0.15 | 78% | 4.73 | -1.49 | 3–89 / 3–89 | 17–86 / 17–83 | 61.2–72.5 | 4.9 / 34.4 | shinR 680 | footL 45482 | Danny 0.824 |
| drink | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–34 / 13–152 | 71.9–72.6 | 0.0 / 0.0 | foreR 452 | foreR 4948 | Tyrone 0.857 |
| eat | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–34 / 13–145 | 71.9–72.6 | 0.0 / 0.0 | foreR 437 | foreR 4854 | Jordy 0.845 |
| sway | 0.00 | 100% | 0.00 | 0.05 | 3–50 / 4–46 | 12–80 / 15–80 | 69.4–72.5 | 0.0 / 0.0 | shinR 602 | shinR 52160 | Jordy 0.827 |
| two-step | 0.00 | 100% | 0.00 | 0.05 | 3–64 / 3–60 | 12–58 / 15–58 | 69.9–72.4 | 2.4 / 10.3 | shinR 659 | shinR 71243 | Jordy 0.588 |
| arm-pump | 0.00 | 100% | 0.00 | 0.05 | 3–45 / 6–44 | 12–84 / 15–52 | 68.9–72.5 | 0.0 / 0.0 | shinL 806 | shinL 95201 | Jordy 0.578 |
| cheer | 0.00 | 78% | 0.00 | 0.05 | 3–26 / 3–26 | 12–34 / 13–33 | 71.9–79.3 | 0.0 / 0.0 | armR 806 | armR 11406 | Jordy 0.975 |
| groan | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–142 / 13–142 | 71.9–72.6 | 0.0 / 0.0 | armL 756 | armR 9016 | Jordy 0.982 |
| clap | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–72 / 13–72 | 71.9–72.6 | 0.0 / 0.0 | armR 373 | armL 5216 | Jordy 0.940 |
| wipe | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–62 / 15–58 | 71.9–72.6 | 0.0 / 0.0 | foreL 247 | foreL 2967 | Jordy 0.991 |
| pool-stance | 1.55 | 97% | 5.99 | -0.32 | 3–36 / 7–27 | 12–18 / 15–96 | 71.9–72.6 | 0.0 / 0.0 | foreR 403 | foreR 4832 | Tyrone 0.997 |
| pool-shot | 1.55 | 97% | 5.99 | -0.32 | 3–26 / 3–27 | 12–34 / 13–116 | 71.9–72.6 | 0.0 / 0.0 | armL 508 | armL 8787 | Jordy 0.991 |
| dart-throw | 0.89 | 100% | 0.89 | 0.05 | 3–26 / 3–26 | 12–40 / 13–125 | 71.9–72.6 | 0.0 / 0.0 | foreR 709 | foreR 42501 | Jordy 0.992 |
| shuffle-slide | 1.62 | 78% | 2.43 | 0.05 | 3–26 / 3–31 | 12–50 / 13–48 | 71.9–72.6 | 0.0 / 0.0 | armR 459 | armR 6015 | Jordy 0.969 |
| party | 0.00 | 56% | 0.00 | 0.05 | 3–65 / 3–62 | 12–95 / 15–95 | 68.4–76.0 | 3.6 / 11.6 | shinR 945 | shinR 103445 | Jordy 0.747 |
| party-small | 0.00 | 100% | 0.00 | 0.05 | 3–35 / 3–33 | 12–82 / 15–82 | 70.7–72.6 | 0.0 / 0.0 | shinR 416 | shinR 49848 | Jordy 0.757 |
| shake | 0.00 | 100% | 0.00 | 0.05 | 3–26 / 3–26 | 12–34 / 13–33 | 71.9–72.6 | 0.0 / 0.0 | head 171 | head 5826 | Jordy 0.795 |

### Kate (kate-morgan)

| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–27 | 11–81 / 10–115 | 66.7–67.4 | 0.0 / 0.0 | foreR 204 | foreR 981 | Luna -0.079 |
| walk | 0.01 | 69% | 7.32 | -0.93 | 11–69 / 11–68 | 12–50 / 15–53 | 61.7–67.2 | 7.5 / 16.9 | shinR 1400 | shinR 83313 | Jordy 0.964 |
| jog | 5.12 | 52% | 9.99 | -0.93 | 11–89 / 11–91 | 12–82 / 15–82 | 61.2–67.2 | 12.1 / 19.6 | shinR 3445 | shinR 240106 | Jordy 0.987 |
| stop | 0.01 | 84% | 11.91 | -0.93 | 11–69 / 11–64 | 12–81 / 15–85 | 61.7–67.3 | 2.6 / 16.9 | shinR 1400 | shinR 83313 | Jordy 0.971 |
| turn | 1.11 | 100% | 2.41 | 0.00 | 11–57 / 11–58 | 10–24 / 13–27 | 66.1–67.5 | 2.1 / 11.8 | shinL 855 | shinL 54169 | Chad 0.970 |
| corner | 11.60 | 59% | 11.83 | -0.93 | 11–67 / 11–68 | 14–50 / 17–53 | 61.8–67.4 | 7.4 / 19.8 | shinR 1382 | shinL 125084 | Jordy 0.983 |
| back | 0.01 | 78% | 2.81 | -0.97 | 11–64 / 11–64 | 12–50 / 15–53 | 60.8–67.2 | 7.3 / 14.5 | shinR 1400 | shinR 127158 | Jordy 0.975 |
| side | 10.41 | 87% | 14.86 | -0.31 | 11–65 / 11–62 | 12–50 / 15–53 | 63.2–67.2 | 10.5 / 27.0 | shinR 1860 | shinR 111310 | Jordy 0.974 |
| pace | 0.01 | 54% | 6.47 | -0.93 | 11–67 / 11–67 | 17–32 / 18–31 | 61.7–67.3 | 8.3 / 18.4 | shinR 1327 | shinL 102446 | Jordy 0.990 |
| wave | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–85 | 66.7–67.4 | 0.0 / 0.0 | foreR 232 | armR 9807 | Chad 0.568 |
| talk | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–85 | 66.7–67.4 | 0.0 / 0.0 | foreR 243 | foreR 9550 | Jordy 0.623 |
| laugh | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 14–25 / 19–114 | 66.7–67.4 | 0.0 / 0.0 | foreR 392 | foreR 4199 | Danny 0.972 |
| counter | 0.00 | 100% | 0.00 | 0.00 | 11–11 / 11–22 | 17–32 / 12–27 | 67.0–67.4 | 0.0 / 0.0 | foreL 109 | foreR 2045 | Danny 0.899 |
| sit | 0.49 | 43% | 7.15 | -0.93 | 11–91 / 11–91 | 11–66 / 14–68 | 59.1–67.4 | 4.6 / 27.8 | shinL 1054 | shinL 69855 | Jordy 0.960 |
| stool | 0.49 | 43% | 7.15 | -0.93 | 11–96 / 11–96 | 11–66 / 14–68 | 61.7–91.0 | 4.2 / 27.1 | shinL 1054 | shinL 63263 | Jordy 0.965 |
| rise | 0.06 | 78% | 4.38 | -0.57 | 11–89 / 11–89 | 11–78 / 14–81 | 60.0–67.3 | 3.1 / 27.6 | shinR 694 | footL 47217 | Danny 0.940 |
| drink | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–152 | 66.7–67.4 | 0.0 / 0.0 | foreR 210 | foreR 1755 | Jordy 0.599 |
| eat | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–145 | 66.7–67.4 | 0.0 / 0.0 | foreR 206 | foreR 1725 | Chad 0.572 |
| sway | 0.00 | 100% | 0.00 | 0.00 | 11–51 / 11–47 | 17–80 / 19–80 | 64.2–67.3 | 0.0 / 0.0 | shinR 403 | shinR 32906 | Danny 0.659 |
| two-step | 0.00 | 100% | 0.00 | 0.00 | 11–65 / 11–62 | 17–62 / 19–63 | 64.7–67.2 | 1.5 / 8.0 | shinR 453 | shinR 52732 | Danny 0.494 |
| arm-pump | 0.00 | 100% | 0.00 | 0.00 | 11–47 / 11–42 | 17–84 / 19–60 | 63.7–67.3 | 0.0 / 0.0 | armR 743 | shinR 68873 | Luna 0.374 |
| cheer | 0.00 | 78% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–85 | 66.7–74.4 | 0.0 / 0.0 | armR 800 | armL 11733 | Chad 0.952 |
| groan | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–142 / 15–142 | 66.7–67.4 | 0.0 / 0.0 | armR 672 | armR 7953 | Jordy 0.962 |
| clap | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–85 | 66.7–67.4 | 0.0 / 0.0 | armR 279 | armR 3438 | Chad 0.751 |
| wipe | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 17–64 / 19–62 | 66.7–67.4 | 0.0 / 0.0 | armR 232 | armR 2743 | Chad 0.697 |
| pool-stance | 1.87 | 100% | 5.54 | -0.40 | 11–37 / 15–22 | 17–50 / 19–96 | 66.7–67.4 | 0.2 / 0.8 | armL 303 | foreL 3631 | Tyrone 0.917 |
| pool-shot | 1.89 | 100% | 5.54 | -0.40 | 11–27 / 11–22 | 12–81 / 15–116 | 66.7–67.4 | 0.0 / 0.0 | foreR 446 | foreR 7522 | Jordy 0.916 |
| dart-throw | 0.83 | 100% | 0.83 | 0.00 | 11–27 / 11–22 | 12–81 / 15–125 | 66.7–67.4 | 0.0 / 0.0 | foreR 709 | foreR 42501 | Jordy 0.911 |
| shuffle-slide | 1.14 | 80% | 1.88 | 0.00 | 11–27 / 11–25 | 12–81 / 15–85 | 66.7–67.4 | 0.0 / 0.0 | foreR 363 | foreR 4644 | Jordy 0.846 |
| party | 0.00 | 53% | 0.00 | 0.00 | 11–68 / 11–63 | 17–95 / 19–95 | 63.2–70.9 | 2.9 / 11.3 | armR 883 | shinR 76630 | Danny 0.673 |
| party-small | 0.00 | 100% | 0.00 | 0.00 | 11–37 / 11–29 | 17–82 / 19–82 | 65.5–67.3 | 0.0 / 0.0 | shinL 221 | shinL 25115 | Luna 0.395 |
| shake | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–22 | 12–81 / 15–85 | 66.7–67.4 | 0.0 / 0.0 | head 172 | head 5887 | Chad 0.309 |

### Tyrone (marcus-bell)

| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| idle | 0.00 | 100% | 0.00 | 0.00 | 11–27 / 11–27 | 10–81 / 10–116 | 71.6–72.4 | 0.0 / 0.0 | foreR 204 | foreR 1005 | Danny 0.606 |
| walk | 0.01 | 61% | 8.57 | -0.67 | 11–66 / 11–66 | 13–81 / 13–82 | 66.0–72.2 | 10.7 / 22.1 | shinL 1192 | shinL 71505 | Chad 0.458 |
| jog | 5.11 | 52% | 10.07 | -0.67 | 11–87 / 11–88 | 13–82 / 13–82 | 65.1–72.1 | 13.6 / 22.3 | thighR 2711 | thighR 191257 | Jordy 0.704 |
| stop | 0.08 | 90% | 8.57 | -0.67 | 11–66 / 11–62 | 11–81 / 12–82 | 66.0–72.2 | 3.8 / 22.1 | shinL 1192 | shinL 71505 | Chad 0.897 |
| turn | 1.24 | 100% | 2.70 | 0.00 | 11–53 / 11–60 | 10–13 / 11–13 | 70.5–72.4 | 2.3 / 15.1 | shinL 875 | shinL 52503 | Chad 0.967 |
| corner | 1.77 | 56% | 10.21 | -0.67 | 11–65 / 11–65 | 13–32 / 13–34 | 66.0–72.2 | 10.5 / 22.6 | shinL 1544 | shinL 92662 | Jordy 0.342 |
| back | 0.01 | 73% | 2.91 | -1.10 | 11–61 / 11–61 | 13–81 / 13–82 | 64.1–72.0 | 8.3 / 17.2 | shinR 1395 | shinR 133026 | Jordy 0.438 |
| side | 8.22 | 85% | 17.06 | -0.22 | 11–63 / 11–60 | 13–81 / 13–82 | 66.9–72.2 | 11.5 / 31.8 | shinL 1443 | shinR 87686 | Chad 0.381 |
| pace | 0.01 | 56% | 7.35 | -0.67 | 11–65 / 11–65 | 13–31 / 13–32 | 66.0–72.2 | 11.4 / 22.1 | shinL 1127 | shinL 68255 | Chad 0.274 |
| wave | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 11–81 / 12–82 | 71.6–72.4 | 0.0 / 0.0 | foreR 222 | armR 10620 | Danny 0.919 |
| talk | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 13–81 / 13–82 | 71.6–72.4 | 0.0 / 0.0 | foreL 278 | foreR 3150 | Jordy 0.870 |
| laugh | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 13–23 / 13–112 | 71.6–72.4 | 0.0 / 0.0 | foreR 420 | foreR 4392 | Jordy 0.992 |
| counter | 0.00 | 100% | 0.00 | 0.00 | 11–11 / 11–25 | 13–27 / 12–13 | 71.8–72.4 | 0.0 / 0.0 | shinR 66 | shinR 1158 | Jordy 0.995 |
| sit | 0.13 | 41% | 7.28 | -0.65 | 11–91 / 11–91 | 13–81 / 13–81 | 60.7–72.2 | 5.5 / 28.9 | shinR 824 | shinL 50344 | Chad 0.897 |
| stool | 0.13 | 41% | 7.28 | -0.65 | 11–95 / 11–95 | 13–81 / 13–81 | 66.0–92.5 | 4.6 / 28.6 | shinR 950 | shinR 57026 | Chad 0.915 |
| rise | 0.13 | 79% | 4.21 | -0.65 | 11–89 / 11–89 | 18–81 / 24–82 | 61.5–72.2 | 3.6 / 28.7 | shinR 632 | footL 43646 | Jordy 0.850 |
| drink | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 11–81 / 13–152 | 71.6–72.4 | 0.0 / 0.0 | foreR 452 | foreR 5070 | Chad 0.857 |
| eat | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 11–81 / 12–145 | 71.6–72.4 | 0.0 / 0.0 | foreR 445 | foreR 4950 | Chad 0.844 |
| sway | 0.00 | 100% | 0.00 | 0.00 | 11–48 / 11–51 | 13–80 / 13–80 | 69.1–72.2 | 0.0 / 0.0 | shinR 404 | shinR 31459 | Danny 0.638 |
| two-step | 0.00 | 100% | 0.00 | 0.00 | 11–62 / 11–64 | 13–58 / 13–58 | 69.6–72.2 | 2.1 / 9.2 | shinR 440 | shinR 51401 | Danny 0.451 |
| arm-pump | 0.00 | 100% | 0.00 | 0.00 | 11–45 / 11–46 | 13–84 / 13–52 | 68.6–72.3 | 0.0 / 0.0 | armR 616 | shinR 66433 | Luna 0.428 |
| cheer | 0.00 | 78% | 0.00 | 0.00 | 11–26 / 11–27 | 11–81 / 12–82 | 71.6–78.7 | 0.0 / 0.0 | armR 771 | armL 11305 | Danny 0.991 |
| groan | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 11–142 / 12–142 | 71.6–72.4 | 0.0 / 0.0 | armR 702 | armR 8367 | Danny 0.995 |
| clap | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 11–81 / 12–82 | 71.6–72.4 | 0.0 / 0.0 | armR 327 | foreL 4167 | Danny 0.958 |
| wipe | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 13–62 / 13–58 | 71.6–72.4 | 0.0 / 0.0 | armR 253 | armR 3165 | Danny 0.995 |
| pool-stance | 1.92 | 79% | 5.72 | -0.48 | 11–36 / 15–31 | 13–18 / 13–96 | 71.6–72.4 | 0.3 / 1.5 | foreR 412 | foreR 4907 | Danny 1.000 |
| pool-shot | 1.95 | 85% | 5.72 | -0.48 | 11–26 / 11–31 | 11–81 / 12–116 | 71.6–72.4 | 0.0 / 0.0 | foreR 504 | armL 7957 | Danny 0.983 |
| dart-throw | 1.04 | 100% | 1.04 | 0.00 | 11–26 / 11–27 | 11–81 / 12–125 | 71.6–72.4 | 0.0 / 0.0 | foreR 709 | foreR 42501 | Danny 0.971 |
| shuffle-slide | 1.27 | 76% | 2.10 | 0.00 | 11–27 / 11–35 | 11–81 / 12–82 | 71.6–72.4 | 0.0 / 0.0 | armR 418 | armR 5469 | Danny 0.966 |
| party | 0.00 | 56% | 0.00 | 0.00 | 11–62 / 12–65 | 13–95 / 13–95 | 68.2–75.8 | 3.3 / 10.5 | armL 904 | shinL 68554 | Danny 0.634 |
| party-small | 0.00 | 100% | 0.00 | 0.00 | 11–34 / 12–36 | 13–82 / 13–82 | 70.5–72.3 | 0.0 / 0.0 | foreL 346 | shinR 16739 | Luna 0.417 |
| shake | 0.00 | 100% | 0.00 | 0.00 | 11–26 / 11–27 | 11–81 / 12–82 | 71.6–72.4 | 0.0 / 0.0 | head 172 | head 5763 | Danny 0.962 |

## Reproduction

Run from the game directory against the same compiled studio. Set `MOTION_CHROME` to a compatible local Chromium executable if Playwright has no installed shell. The capture advances the studio without drawing each sample. Raw traces are simulation measurements from a separate run of the same controls. The saved video itself is not the source of the numbers.

    node tools/motion/score.mjs tests/out/motion/before-studio before

The original studio HTML has SHA-256 `75f2c90379413840e8f516e32bab1d7839379c2d209b080809bd90b805b3c011`. Append `--resume` to reuse existing samples and run the missing cases or `--from-samples` to recompute a completed report without launching a browser. The runner checks every cached studio hash.

Local output lives under `tests/out/motion/before/`. Each `samples/<id>--<action>.json.gz` contains the tick-wise world coordinates in metres, local quaternions in bone name order and contact measurements. `metrics.json` contains all joint peaks and tick indices, marker windows, offset coverage, RMS traces and pairwise correlations. Tick zero is the initial pose. Tick n is n/60 seconds. The energy array starts at tick one.
