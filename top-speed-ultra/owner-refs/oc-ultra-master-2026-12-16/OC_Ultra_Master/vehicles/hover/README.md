# Monarch and Halo | Private vehicle prototypes

Use `previews/OC_Ultra_Hover_Cards.png` in the handoff root to compare the two styles. The cars are design candidates for a private garage. Keep both separate from the existing Vespera collection award, paid products, pass, active roll pools and credit redemptions.

| Design | Source view | Secondary reference |
|---|---|---|
| Monarch | art/OC_Monarch.png | art/Monarch_Arrival.png shows scale with Mateo and Jas |
| Halo | art/OC_Halo.png | art/Halo_Coast_Drive.png shows the chase view |

Build Monarch first. Use obsidian panels, a gold roofline, four tucked rectangular lift pads and a warm pool of light. Preserve the open gap between body and pavement at low graphics quality. The Halo coupe uses a silver body, a glass roof, four recessed cyan lift rings and a thin ruby rear loop. The gap in the illustrations exaggerates the effect. The vehicle stays on the road.

Use the presentation reference under `system/hover` in the handoff root. Keep the real car, seat anchors, camera, physics and handling fixed. Only the exterior geometry receives the lift and tilt. Start each test with the correct size and seating capacity. Check the complete movement envelope for clipping. Use a fixed pose for reduced motion and restore the ordinary presentation immediately in unsafe views, competitive modes, door interactions and first person. Cancel the cue on dismissal and skip. Never delay input or let a player bypass an obstacle.

A private test drive can use a developer-only temporary appearance flag. Clear it on exit. Never write a test appearance to player ownership. Keep all live releases off. If a compatible base model is missing, show the cards in the private gallery and report the missing rig. The included images are concept art. Both hover bodies still need modeling.
