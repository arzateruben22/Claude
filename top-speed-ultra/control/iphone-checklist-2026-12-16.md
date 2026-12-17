# iPhone check · December 16, 2026

For the owner, on a real iPhone. Nothing below has been tried on a phone yet. The test computer has no real
graphics chip, so it can't tell how smooth the game feels on yours.

Open https://claude.ai/artifact/3RkEetQBRvcm3dpNeVwMgV in Safari once the integration build is published there.
Later, run the same steps in the iPhone app build. Close other apps first. Keep the phone plugged in or above 30%
battery, since Low Power Mode slows the game down.

**If something looks wrong:** take a screenshot (side button + volume up). If it moves wrong (a stall, a flash, a
jump), use a screen recording (Control Center, Screen Recording) and say roughly when it happened. Write down the
step number, the graphics setting and the time of day in the game.

## A. One drive, no loading screens

1. Start Free Drive on a freeway. Drive to Anaheim, then to Diamond Boulevard (the taproom).
2. No loading screen, black screen or fade should appear anywhere on the way. Note any you see.
3. Slow down near the venue. Park should only work once you've almost stopped. At speed it says "Stop to park".
4. Tap Park, then Get out. The view turns from the seat to the door and you're standing outside, all in one move.
5. Walk around for a minute. Then go back to the car and tap Drive. You should be back in the seat with the
   traffic still moving and the car where you left it.
6. Drive on to Vega & Vinnie's (the cantina). Park, Get out, walk inside, come back, Drive. Same checks.
7. Stay at one venue until closing ("Last call"). You should be walked back to your car door, then drive off with
   no jump and no loading screen.
8. Start an activity or a delivery. Stop at a venue on the way, walk, then drive on. The activity should still be
   running, and a delivery should pay once.

## B. Smoothness at the hand-offs

9. Watch Get out and Drive closely at both venues. A hitch looks like the picture freezing, then jumping ahead.
   A short freeze under a quarter of a second is the limit. Longer than that, or more than one freeze, is a fail.
10. Do step 9 on Retro Low first, then again on Ultra (Settings, Graphics). Note which feels worse, and where:
    the moment you step out, the first look at the venue, or the moment you sit back down.
11. On Ultra, also watch for the phone getting hot or the game slowing down after a few visits.

## C. Rewards, Wallet and cases (test mode)

12. Open Rewards. The page should say it is a test, with no real charge. Nothing should ask for a real card.
13. Before buying or opening any case, check that the exact odds and the guarantee counter ("Exact odds · next
    case") are shown on that screen, with the real-money price next to it.
14. Open one case with test gems. Afterwards the counter should move. Every prize should be a look for the car or
    the driver, never cash, gems or speed.
15. In the iPhone app build, buying should be closed ("coming soon") until the server side is connected.

## D. Looks: wardrobe, garage and showroom

16. Open the Wardrobe. Try on two outfits and check the preview changes before you equip anything.
17. Open the Garage. Preview a paint and a finish on the car you drive. The car on the stage should change before
    you buy or equip anything. Under-car lights should show under your car in the garage and when parked at either
    venue.
18. Open your showcase card. It should show your car, paint and wrap. A wrap the stage can't draw says "(not
    shown)" instead of showing the wrong thing.
19. Take a photo in Photo Mode and save it. In the app build it should have no claude.ai link printed on it.

## E. What to send back

20. For each step, send pass or fail, with any screenshots or recordings. Include the iPhone model and iOS version
    (Settings, General, About).
