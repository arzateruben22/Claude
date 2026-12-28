# Second joined review of v117 (all eight jobs, 0af0238b0), December 27, 2026: garage

## garage G1: The whole Garage now opens over a paused drive, and its Drive button swaps the car in the middle of a run

**fix before live** · top-speed-ultra/src/ui/garage/CarCards.tsx:63-71 (drive -> game.applyCarChoice); ways in: src/ui/App.tsx:1158 (Pause > Store) and 1237-1238 (panel and Store onGarage over the drive), src/ui/Store.tsx:125 (Rewards), 322 and 420 (See them in the Garage / See your OC Hypercar), src/ultra/Rewards.tsx:245-248, src/ui/App.tsx:625-630; effect: src/game/Game.ts:2569-2583, 5665-5667, 5703, 5710, 5745-5765; src/ui/BestsCard.tsx:43

**When a player sees it.** Start Pursuit or Free Drive, tap Pause > Store > Rewards > the Tempesta or Aurora > 'See it in the Garage' / 'Preview in Garage' (any player can do this, nothing owned). The full Garage opens over the paused drive. Tap Cars, pick another car you own, tap Drive, go Back and Resume. You are now in the other car at the same speed and place, in the same run: a slow car traded for the fastest one at Heat 5, for example. The run is then filed under the last car.

**Checked by a second agent.** I followed the whole path. App.tsx:1158 (Pause > Store), Store.tsx rewards, Rewards.tsx:245-248 preview() and App.tsx:625-630 open the full GaragePanel over the paused drive (App.tsx:1237). CarCards.tsx:63-71 shows Drive on every owned car and calls game.applyCarChoice() with no check. Game.ts:2569-2583 then changes this.driving, the live physics numbers and the car's body at once. The game's own rule at Game.ts:2533 only does this on the menu ('a run keeps its car until the next start').

It does not come from v116. There a preview link opened only the Atelier page: the Cars and Paint tabs were drawn only when no studio was open, and its Back went to the Store. v116's other ways into the garage are on the menu.

The mix-up in the records is also right. The board is fixed in beginScores (Game.ts:5710), while model, car and tune are read at the end (5665-5666, 5745-5765). BestsCard.tsx:43 leaves out only runs marked 'Unleashed'. So a Free Drive begun in the OC Hypercar at 402 mph and ended in a GT puts 402 mph on the open 'Top speed' tile under the GT. The missing thrust after swapping into the OC Hypercar is right too: setHyper(true) runs only at 612 and 2150.

One correction for the fix: Game.attract is private (Game.ts:1269), so the card can't read it.

**Fix.** 1) src/game/Game.ts, beside applyCarChoice, add: `/** the Garage's Drive: on the menu at once; over a drive the choice waits for the next start (start() applies it) */ takeCar() { if (this.attract) this.applyCarChoice(); return this.attract; }`.

2) src/ui/garage/CarCards.tsx:67, replace `game.applyCarChoice(); p.onMsg(...)` with `const now = game.takeCar(); p.onMsg(now ? the same words as today : `${e.name}: from your next drive`)`.

3) In entriesOf and the row at line 78, say 'For your next drive' in place of 'Driving it' when the picked car is not yet the one on the road (game.carId differs from the car in game.driving; add a small public getter). The status message alone is only read by a screen reader.

4) Main menu after such a pick: in startAttract (Game.ts:2097, after `this.mode = 'free'`; quitToMenu has already run bankRun by then) add `if (this.driving !== this.carId) this.applyCarChoice();`.

Putting the Vespera body on or off can stay live. It changes looks only, and v116 allowed it from Pause as well.

Add to garage-routes.mjs: open the Garage from Pause, tap Drive on another car, and check that the car on the road is unchanged after Resume and changed after Restart.

## garage G2: After Rewards' 'See it in the Garage', the Race tab sends you back to Rewards instead of Race

**fix before live** · top-speed-ultra/src/ui/App.tsx:359-365 (setPanel) with 967-972 (openTab); src/ultra/Rewards.tsx:245-248; src/ultra/returnRoute.ts:7-17; test gap: tests/garage-routes.mjs:71-78

**When a player sees it.** In the menu: Rewards tab > Aurora, the Tempesta or the OC Vespera (or a case that just gave the Tempesta) > 'See it in the Garage' / 'Preview in Garage'. Put it on or tap Drive, then tap the Race tab to go and drive. The game shows that item's page in Rewards. A second tap on Race is needed. The same thing can happen later: from that Garage tap Driver, come back to the Garage, tap Race, and the old Rewards page opens.

**Checked by a second agent.** openTab('race') (App.tsx:967-972) calls setPanel(null) without `back`. Line 361 treats any null from the Garage as Back: returnAfterPreview() finds the route that preview() left (returnRoute.ts:7-14), so p becomes 'store' and the Store mounts on that Rewards item. The first tap on Race never reaches Race.

Nothing in between clears the route. Line 365 skips garage, cast and store, so a trip Garage > Driver > Garage > Race still jumps to Rewards.

v116 has the same line (App.tsx:366), so the rule is older. In v117, though, the preview lands on the working Garage with Drive on it, so 'put it on, then tap Race' is now the normal next step.

**Fix.** src/ui/App.tsx, first line of openTab: `forgetReward();` (already imported at line 79). openRewards() runs after it for the Rewards tab, so that tab still works. A tap on Garage while already in the Garage should forget the route too, because its trail is cleared there. Add to garage-routes.mjs: preview from Rewards, tap Race, expect the Race page.

## garage G3: The OC Vespera is offered like a normal car to drive, and nothing says that Pursuit gives you the plain Tempesta instead

**fix before live** · top-speed-ultra/src/ui/garage/Vespera.tsx:48-66; src/ultra/atelier.ts:22-26; src/game/Game.ts:3253; also src/ui/menu/Home.tsx:49 and the Home car row (App.tsx MenuCars, fit: true)

**When a player sees it.** A player who owns the OC Vespera and the Tempesta opens the Garage, taps Drive on the OC Vespera, sees 'Driving it' and sees the Vespera on the Home page, picks Pursuit and starts. The car on the road is the Tempesta, in its own body and paint.

**Checked by a second agent.** Game.ts:3253 calls fitted(car, owned, mode === 'free'), and atelier.ts:22-23 returns '' when it is not Free Drive. So in Pursuit the Tempesta drives in its own body and paint.

The card (Vespera.tsx:48-66, CarCards.tsx entriesOf) says 'Drives like the Rossini Tempesta', 'Your Rossini Tempesta wears', 'Driving it' and 'Looks only', never Free Drive. Home's car picture shows the fitted body whatever the mode (MenuCars, fit: true).

The behaviour itself is not new. v116 did say 'Equipped for Free Drive.' when it was put on (v116 CollectionStage.tsx apply()), and that line is gone. Only a player who owns the Vespera and the Tempesta sees the surprise. Neither comes easily, and what is missing is one sentence, so it is cheap to put right before it goes live.

**Fix.** src/ui/garage/Vespera.tsx: under {stats} in the `have` branch, or beside the gx-why line, add one line: 'Worn in Free Drive. In Pursuit the Tempesta drives in its own body.' Take the car's name from donor.name. Change the message in wear() to `Your ${donor.name} wears the OC Vespera in Free Drive`. No change to the game code. Showing the body in Pursuit would be the owner's decision.

## garage M1: Back says 'Garage' but goes to Race (or Pause) after 'Get Aurora' from a Rewards preview

**fix before live** · top-speed-ultra/src/ui/App.tsx:378 (setTrail(stepTo(...))) with src/ui/menu/trail.ts:8-12; src/ui/garage/Garage.tsx:82 (reward()); src/ultra/Rewards.tsx:519 (the Back label); src/ui/App.tsx:404 (closeSheet)

**When a player sees it.** Rewards tab > Cases > Aurora > 'Preview in Garage' > 'Get Aurora' (the only button on that card). Rewards opens on Aurora with '‹ Garage' at the top. Tap it: the Race page opens, not the Garage, and the colour being tried is gone.

The same happens with Projects > OC Vespera > 'Preview in Garage' > one of its two parts > '‹ Garage', and with the Tempesta's 'See the odds'. From Pause the same Back closes everything to the Pause card.

Why: the first trip leaves the trail as [store]. Going from the Garage to the Store finds 'store' already on the trail and cuts it to []. Rewards still labels its Back from the route's to: 'Garage', but closeSheet reads the empty trail and goes to null. I ran the real stepTo on these steps: garage [store], store [], then null.

garage-routes.mjs tests preview then Back, and Garage tab > part > Back, but never the two joined.

**Fix.** src/ui/App.tsx:378, in setPanel, replace `setTrail(stepTo(was,previous,y,p));` with: `setTrail(previous==='garage'&&p==='store'&&!back ? [...was.filter((s)=>s.page!=='store'&&s.page!=='garage'),{page:'garage',y}] : stepTo(was,previous,y,p));`. Going on from the Garage to the Store or Rewards then always leaves the Garage as the page behind it. The way back from a preview passes back=true and is not touched. Once openTab forgets the route (G2), no tab tap reaches this line. Add to garage-routes.mjs: Rewards > Aurora > preview > Get Aurora > Back = the Garage on Aurora.

## phone G1: After Aurora is tried on or worn in Paint & Wheels, every colour tapped after it still shows Aurora on the car, and that wrong picture is kept for the session

**fix before live** · top-speed-ultra/src/game/Game.ts:2689-2692 (restyleStage) and 2775-2789 (setRevealPaint), with src/ultra/atelier.ts wearPearl, src/ultra/pearl.ts applyPearl and src/preview/car.ts:119-131 (restyleCar). The wrong picture is kept at Game.ts:3203-3217 (liveShown, keepLook).

**When a player sees it.** 1) Open Garage, then Paint & Wheels, and let the live car come up. 2) Tap Aurora. It is in every car's list whether you own it or not, so this is an obvious first tap on the new page. The car turns pearl. 3) Tap black, red or any other colour. The card, name, tick and saved setting all change, but the car on the stage stays Aurora. Every later colour does the same until you leave the page or change the wheels. 4) After half a second at rest, the game saves that stage as the new colour's own picture. For any colour except the car's factory one, going back to Paint & Wheels, the car cards or Home then shows the car in Aurora under the other colour's name until the page is reloaded. Home uses the same picture unless worn garage lighting or trim gives it a different key. The car you drive has the right paint. The same happens when a player who wears Aurora takes it off by picking another paint.

**Checked by a second agent.** I tried to refute it and could not. restyleCar (src/preview/car.ts:119-131) changes only meshes whose material is still listed in g.userData.materials. applyPearl (src/ultra/pearl.ts:42-55) puts its own material on every 'paint' and 'mirrorPaint' mesh and leaves that list alone, so the next restyleCar finds nothing to swap. restyleStage (Game.ts:2689-2692) has no step that takes the pearl off. LiveCar (src/ui/CarPicture.tsx) rebuilds the stage only for car, body, rim, reveal, butterfly or box. A colour only reaches setRevealPaint, which restyles the stage that is already there. The state is easy to reach: colors.ts always lists Aurora, owned or not. I ran the real buildCar, restyleCar and applyPearl from this commit under Node with a stand-in canvas, for rossini-gt, rossini-scarlatta, rossini-corsa and oc-hyper in both the phone and high models. All eight stayed 'aurora_wrap/ffffff' after black was picked. The kept picture also follows from the code. liveShown sets r.pic to 500 ms later, renderStills waits while r.pic is set, and keepLook then saves the stage under showKey(r.show), which is already the new colour. The one exception is a look with a shipped picture (shippedLook), which is never saved. A fitted OC Vespera hides the fault, because setRevealPaint returns early for a body. v116's setRevealPaint only ever got garage and store paints, and Aurora had its own stage, so this is new. The car you drive is right: PlayerCar.planBodywork clears cfg and rebuilds it. The existing test (tests/garage-routes.mjs, 'Aurora ... is worn at a tap') reads only the card's data and the wallet. I did not look at it in a browser.

**Fix.** Two small edits. (1) src/ultra/pearl.ts, applyPearl: right after the `continue` line in the loop add `mesh.userData.under ??= mesh.material;`. (2) src/game/Game.ts, restyleStage: as its first line, before restyleCar, add `for (const o of stage.car.children as THREE.Mesh[]) if (o.userData.under) { o.material = o.userData.under; delete o.userData.under; }`. I ran the same logic under Node on the four cars in both models: after Aurora then black, every paint and mirror mesh reads 'paint/101010', and Aurora still goes on. PlayerCar and the parked cars never read `under`, so nothing changes for them. The moving pearl's materials are still freed by the stage's own dispose. Add a check to tests/garage-routes.mjs: after Aurora and then another colour, no mesh of __game's open stage car has a material named 'aurora_wrap'.

## garage G4: 'See venues' on a locked colour does not bring you back to that colour

**later** · top-speed-ultra/src/ui/garage/Paint.tsx:73 (onGoals); src/ui/App.tsx:822 (onGoals -> setPanel('goals')) and 367 (land(null))

**When a player sees it.** Garage > Paint & Wheels > a venue colour that is still locked is tried on > 'See venues' > Goals opens > Back. The Garage opens on the Cars page at the car you drive, not on the colour or the Paint page you left.

**Checked by a second agent.** Paint.tsx:73 calls onGoals, which is passed straight through (Garage.tsx:103) to setPanel('goals') (App.tsx:822). Nothing notes the colour, and App.tsx:367 clears any note for pages other than garage and store. Back mounts a new GaragePanel with no landing, so it opens on Cars at the car being driven.

The page name on Back is right ('Garage') and nothing is lost except the player's place. Only the locked venue colours lead there.

**Fix.** Garage.tsx:103: `onGoals={(color) => { land({ color }); onGoals(); }}`. Paint.tsx: change the prop type to `(color: string) => void` and line 73 to `onClick={() => onGoals(on.id)}`. App.tsx:367: `if (p !== 'garage' && p !== 'store' && p !== 'goals') land(null);`. Do it together with the wrong-car fix below (the landing should carry the car as well).

## garage M2: Coming back from the Store or Rewards, the tried colour is on the car you drive, not on the car you were painting

**later** · top-speed-ultra/src/ui/garage/Garage.tsx:71 (paintCar = useState(game.carId)), 82 and 103 (land({ color }) without the car); src/ui/garage/landing.ts:4

**When a player sees it.** You drive the Rossini GT and also own the Folata. Garage > Cars > Folata > 'Paint & Wheels' > tap a locked Founders colour (Solar Flare) > 'See the package' > Back. The page now reads 'Solar Flare on the Rossini GT', and the paints and wheels below are the GT's. If the player got the colour on that trip (Aurora with gems, for example), 'Put it on' for a Founders finish goes on the GT.

v116 could not do this: its Paint tab was only ever for the car you drive. v117 lets every owned car have its own Paint page, but the note for the way back holds only the colour, and the new GaragePanel starts from game.carId.

**Fix.** landing.ts: type `{ color: string; car?: string }`. Garage.tsx:71: `useState(asked && 'color' in asked && asked.car ? asked.car : game.carId)`. Add `car: paintCar` to the land() calls with a colour: line 82 in reward(), line 103 in onStore, and the new one for onGoals from G4. Links from the Store and Rewards previews pass no car and keep opening on the car you drive.

## phone M1: With Aurora (or another Ultra wrap) on, the new Garage shows every car in it, but Home still shows each car in the paint underneath

**later** · top-speed-ultra/src/ui/App.tsx:1456 and 1471 (the Home car strip) and src/ui/menu/Home.tsx:50 (the street picture) use equippedPaint(). The new Garage uses wornLook() from src/ui/garage/colors.ts:31 (CarCards.tsx:57 and 190, Paint.tsx through coloursOf). Game.stageShow (Game.ts:2660-2669) adds no wrap by itself: carFinish gets only the 'garage' and 'light' slots, or none.

**When a player sees it.** A player who owns Aurora opens Garage, then Paint & Wheels, and taps Aurora. The card says 'On your car', and every car card in the Garage is pearl. They go back to Home. The same car's card, its colour dot and the big street picture still show the old red, black or other paint. In a Free Drive the car is Aurora again. In v116 the Garage's own cards also showed the paint underneath, so the two pages agreed. The new Garage makes them disagree. I proved this by reading the code, not with a picture.

**Fix.** In App.tsx:1456 replace `equippedPaint(c.id)` with `wornLook(c.id)`, and in Home.tsx:50 replace `equippedPaint(car.id)` with `wornLook(car.id)`, both imported from the garage's colors.ts. The dot, the street tint and the picture then all follow, and a fitted OC Vespera still covers the paint through `fit: true`. Repair G1 first, because both pages share the same kept pictures. One cost to know: for a player who wears a wrap, each car's picture is then its own and is made again each session. The loading screen may therefore wait up to its existing limit of 6 s (STILLS_MAX_MS). To avoid that, use wornLook only for the car being driven (`on ? wornLook(c.id) : equippedPaint(c.id)`).
