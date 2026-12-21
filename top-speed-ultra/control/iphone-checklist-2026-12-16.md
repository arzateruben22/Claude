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

### Added December 20 (the hand-off work finished that day; only a real iPhone can settle these)

11a. **The first picture after Get out, on Ultra and on High.** The test computer draws that one frame in 6 to 8
    seconds because it has no graphics chip, so it can't say how long your phone holds it. Our own code now takes
    under 0.2 s of it at both venues, on every setting. Watch that moment at both venues and say whether the
    picture freezes, and for about how long (a screen recording is best).
11b. **Vega & Vinnie's reflections, High and Ultra.** The room's reflection (floor, bar top, brass, the door glass)
    is now made over the first seven pictures after you step out, not all at once. Watch the door and the windows as
    you step out and walk in. A fail is a visible flick in the glass or floor shine in the first second, or
    reflections that stay sky-coloured once you're inside.
11c. **Vega & Vinnie's must never go black on High or Ultra.** The check that catches a black picture now reads the
    screen a different way (no waiting on the graphics chip). Play there for two minutes on each setting, in and
    out of the door. A fail is a black or frozen screen. If the phone can't draw a setting it should say so in a
    short message and drop one setting by itself within a couple of seconds.
11d. **Get out twice in a row.** Park, Get out, Drive, pull forward, Park again, Get out again, at each venue on
    Ultra. The second time should be at least as smooth as the first, with no missing glow, shadows or shading.
11e. **The car on the lot's slope.** If you stop in the Diamond Boulevard aisle without braking and don't touch
    anything, the car rolls back very slowly (a few inches in a few seconds) until you tap Park, and again after
    Drive if you touch nothing. Parked, it stays put. Say if that slow roll bothers you; it is how the car has
    always behaved on a slope, and nothing changed it.
11f. **Low at Vega & Vinnie's.** Low is what the phone starts on. The people standing round the lot are now made
    while you are still parked, so they should all be there in the first picture after Get out (before, they
    appeared one by one over the first second). A fail is someone popping in after that first picture.
11g. **Driving away, Ultra.** Sit back down and tap Drive at each venue on Ultra. The test computer measures up to
    a quarter of a second of our own work in that one picture, the most of any hand-off. Say if the picture
    sticks as the car view comes back.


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
