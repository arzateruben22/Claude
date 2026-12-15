# Ten-minute iPhone drive

Use the offline game build. A browser run on a computer cannot establish iPhone performance.

1. **Start cool.** Disconnect the charger, keep brightness fixed, turn off Low Power Mode and keep the screen awake. Record the phone model, iOS and build versions, battery percentage and whether the room or phone is already warm. Keep the same case and orientation between trials.
2. **Choose a run.** At the main menu select the car and graphics preset, time and weather. Record them. Open Settings → Graphics. Tap the **Graphics heading** above the options five times. Tap **Start device test**. The page reloads once to start counting WebGL allocations before graphics initialize.
3. **Let it drive.** Stay on screen for ten minutes. The automatic route starts on I-405 North with moderate traffic requested. Each minute repeats three 20-second cruise targets. The meter shows elapsed time, frame interval, draw calls and estimated WebGL memory. Watch for hitches, blank frames, forced dimming or a reload. At minute five note warmth. Use Stop for an incomplete report. Stop immediately for a temperature warning or uncomfortable heat.
4. **Save the result.** Tap **Copy report**, then paste into Notes. If clipboard access is unavailable, copy the selected text manually. Add ending battery percentage, warmth and the time of any fault. A lost session, warning, stuck vehicle, incomplete report or few frames needs investigation. Report the last visible time even if the app closed. Exit and reload returns to normal play.
5. **Compare.** Repeat from cool on the other preset. Afterward drive into each venue at night, walk out, return to the car and switch quality twice. Record any freeze or position jump separately.

The 300 MB goal applies to the WebGL estimate. It omits driver overhead, other app memory and operating-system allocations. Counting allocations also adds work. A 15% rise in average frame time from minutes 1–2 to 9–10 flags a possible slowdown. Compare the traffic, draw calls and resolution scale in the report. Workload and adaptive quality can mimic or mask heat. Only the device can show a thermal warning. Keep the score capped pending real runs.
