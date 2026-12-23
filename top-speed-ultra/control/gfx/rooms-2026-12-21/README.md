# Private Free Drive · local room check

[Day view](day.jpg) and [night view](night.jpg) are the two 393 × 852 mobile pages in the same local simulation, at DPR 3. Each shows the other driver. These are the visual checkpoints. Error measurements use the moving car meshes across the full drive.

Build the two commits and freeze the game files. Run `GAME_HTML=<candidate> npm test -- --only=online-free-drive`, then `node tests/online-solo.mjs <base> <candidate>`.

The group passed 7/7. At 100 mph the largest observed position error was 0.2913 m. The largest error in the bend and slide was 1.1583 m. The jump, wall, Reset, terminal ramp and two different Anaheim entrances passed with uneven delays. The drive test also verified moderation and the off switch. SwiftShader and a simulated network cannot measure iPhone performance or hosted latency.
