# Second joined review of v117 (all eight jobs, 0af0238b0), December 27, 2026: parked

## venue G1: On Retro Low, the shared "Crew Arrival" group photo has a transparent hole where your car should be

**fix before live** · src/onfoot/lot57/retro.ts:313 (showroom writes alpha 0); src/onfoot/lot57/lot.ts:491-500 (yourCar sets userData.hd); src/ultra/crew-shot.ts:44-53 (stage copies o.material), :148 (render straight to the canvas), :206-214 (photo.onclick); src/ui/runCard.ts:231-235 (toBlob image/png); src/onfoot/venues/sportsbar/main.ts:1089 (offerCrew with mine.group)

**When a player sees it.** 1. Retro Low, with the Crew Arrival item owned and equipped. 2. Park at Vega & Vinnie's and get out. 3. Beside your car, tap "Crew Arrival - Watch". 4. At the end pose, tap "Share group photo". The picture looks right on screen, because the dialog's near-black background is behind the canvas. The PNG that is saved or sent has no car in it: a car-shaped transparent area that shows white, black or a checkerboard depending on the app, with the guests and their cars around it.

**Checked by a second agent.** I followed it to the end and found no guard. It is proven in code only; no PNG was exported.

1. The cause: retro.ts:311-313 (showroom) gives your car's twins CustomBlending with ZeroFactor for both alpha factors. three r160 passes that straight to blendFuncSeparate, so every pixel of the car, opaque or glass, is stored with alpha 0.
2. The safe path: RetroPass writes alpha 1 in its own last pass (retro.ts:507), so the walking view is fine.
3. The unsafe path: crew-shot.ts:44-53 copies o.material from visit.car. That is mine.group (sportsbar/main.ts:1089), which wears the twins on Low. The shot then draws straight to the canvas at :148 with no RetroPass.
4. The canvas keeps the alpha: r160 always creates the context with alpha: true (WebGLRenderer.js:240-241). The scene's colour background clears to alpha 1, so only the car is a hole.
5. The export: photo.onclick (crew-shot.ts:206-214) redraws and calls shareImage, which is c.toBlob('image/png') on that same canvas (runCard.ts:231-232), with nothing laid under it. On screen it looks right because the canvas lies over the dialog's #030915.

v116 was whole: Low's twins were opaque MeshToonMaterial with NormalBlending, which three draws unblended with alpha 1. The state is reachable: installCrew runs in main.tsx:22, the item is on offer (rules.ts:143 and :241), and the button shows beside the car at Vega & Vinnie's. HD and Ultra don't use the twins. No test covers it: tests/crew-arrival.mjs marks './crew-shot' as external and never draws the shot.

It is a paid item (700 gems), and it breaks on the free look the owner tests most.

**Fix.** src/ultra/crew-shot.ts, in photo.onclick only (line 210), directly after `shot.render(renderer,POSE,0,true);` and before `shareImage`, in the same task:

const gl=renderer.getContext(); gl.colorMask(false,false,false,true); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT); renderer.resetState();   // (your parked car on Low marks its pixels with alpha 0, lot57/retro.ts: the shared picture is opaque)

resetState is needed because three caches the clear colour and the colour mask. In r160 it also turns the scissor test off and binds the screen, and the walking page's next frame sets its own target again. Don't do it on every frame of the shot, since the screen already looks right. Don't change showroom's blending, because RetroPass needs the mark. Add one check on Low that the exported PNG has no pixel with alpha under 255.
