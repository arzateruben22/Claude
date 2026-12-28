# Second joined review of v117 (all eight jobs, 0af0238b0), December 27, 2026: face

## venue G2: The dashboard displays are repainted only once you are seated again, so if the phone emptied their canvases they stay black while you climb in

**later (unproven)** · src/game/Game.ts:2472 (wiped.n++ in setFoot(false)); :7069-7075 (setFoot(false) comes after await cross.returnToSeat()); :6803-6815 (hold(false) restarts the drive's frames earlier); :6789 (parkGpu disposes the drive's textures); src/preview/car-dash.ts:124-125 and src/game/vehicle/PlayerCar.ts:499 (they repaint when wiped.n changes)

**When a player sees it.** 1. Get out at either venue and stay long enough that iOS throws away the contents of idle canvases. 2. Tap Drive. The picture switches back to the driving view partway through the climb in, and the cockpit is in view as you go through the door and sit. The displays are blank for the rest of that move (roughly 0.6 to 0.9 s by the step's timings) and come on at the moment you are seated.

**Checked by a second agent.** The order of events is as the reader says, but nothing in the code proves a player would ever see it.

The order: parkGpu disposes the drive's textures (Game.ts:6789). At the swap, uploadAhead (:6847) and then hold(false) (:6833) bring them back from the canvases. car-dash.ts:59 and :127 and PlayerCar.ts:470-471 are still CanvasTexture. The displays repaint on their own only if a value or wiped.n changed (car-dash.ts:125, PlayerCar.ts:499). wiped.n++ sits in setFoot(false) (:2472), which drive() reaches only after `await cross.returnToSeat()` (:7069-7074). So the whole drive half of the climb in, up to 0.92 s (WAY_BACK), shows whatever the canvas still holds.

What is not proven is the trigger. If the browser's graphics process dies, the drive's context is lost too, and onContextRestored already does wiped.n++ (:4137), so that case repaints in time. Only a phone that empties an idle canvas while the drive's context stays alive would show blank displays. That is the face job's own assumption in its comment, not something the code or a test shows. v116 had no repaint here at all, so nothing got worse.

The state to look at: Retro Low, first person, on foot. Zero the dash canvases (set width = width), tap Drive, and film the climb in.

**Fix.** src/game/Game.ts: delete the line `if (!on) wiped.n++;` from setFoot (line 2472). Put `wiped.n++;` with the same comment inside hold()'s existing block `if (!on && this.driveParked) { ... }` (line 6805), right after `this.driveParked = false`. That is exactly the case in which the textures were let go and are sent again. Every way back from a walk passes through it: the normal climb in, a lost walking page, a quit, and a failed mount after parkGpu.

The resume callback (:6833-6837) draws once before updateCockpit runs, so one frame may still be blank. That is acceptable. The displays' repaint then falls at the start of the climb in instead of at its end, so check on the phone that this adds no hitch at the swap. If it does, leave the line where it is.
