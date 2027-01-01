# Cops & Robbers

**Still closed.** The release switches are unchanged. [New touch review](drive-8/review.md) · [Earlier video with game sound, 93 s, 18.3 MB](round.mp4) · [Original 12 drives and 15 issues](BEFORE.md) · [Matched drives](TOUCH.md) · [Diamond Boulevard](diamond.jpg)

## December 31 retest

The eighth independent reviewer played one full round at 375 × 667 with touch, lost by $60 after six swaps, then chose Again. Their scores were 7 for clarity, 7 for ease, 9 for pace, 8 for appearance and 9 for replay. They played the version before the following changes. The thumb harness steps the game between pictures. It can miss short cues and cannot measure real phone speed.

The first chase now heads south on South State College. There are 95 metres of usable directions before the last legal turn at Orangewood. A swipe overrides the traffic assist. It checks the adjacent lane and tells you when it takes over. The paint count identifies who is taking the splashes. At the finish the driver sees the $50 bag bonus, the set score and the real points left to rank up. [Turn](drive-8/375-guide-3.png) · [Return](drive-8/667-guide-5.png) · [Result](drive-8/375-0.png) are isolated UI fixtures.

| Check | Base `2d5e2192` | Revision `af77fccd` |
| --- | --- | --- |
| Rules and splash with shipped streets | 36/38 | 36/38 |
| Same tests on the full town | Both suites passed | 38/38 |
| Full town, 100 scripted first games | 98% wins | 61% wins |
| First splash, median and 90th percentile | 7.2 s and 9.4 s | 4.9 s and 4.9 s |
| Swaps, median and minimum | 3 and 1 | 6 and 1 |
| Moments, median | 14 | 31 |
| Longest quiet stretch, median | 18.6 s | 14.1 s |
| New lane, guidance and route checks | N/A | 9/9 |
| New score and guidance layouts | N/A | 212 results and 32 in-round layouts passed |

The first-game comparison uses `node --import='data:text/javascript,globalThis.__allStreets=true' tests/cops-robbers-play.mjs --rounds=100 --scripts=first`. The full street network is required to reach the intended arena. The shipped map omits the Platinum Triangle start and fails the escape check on both branches. On that map the base stand-in won 100% of first games and took 29.1 seconds to land a splash. Opening only the mode does not reopen the streets. The 100-game results are a scripted proxy, and some games fall outside the requested swap range.

The image pairs, round film and test matrix below are earlier evidence from December 28. A fresh review and the remaining release checks are pending.

| Before on the left, after on the right | Upright | Sideways |
| --- | --- | --- |
| 390 × 844 | [Start](seat-390x844-day.jpg) · [Paint](splashed-390x844-day.jpg) · [Pickup](loose-390x844-night.jpg) | [In reach](reach-844x390-day.jpg) · [Finish](result-844x390-night.jpg) |
| 375 × 667 | [Bag loose](375-loose.jpg) | [Paint](667-paint.jpg) · [Win](667-won.jpg) |

## What changed

Hold Splash to drive and aim. Steer for $150 drops. The blue Cop follows the gold bag. The glove, paint and rival switch colors together. The car eases out of jams. The original Web Audio beat rises from 106 to 141 BPM as the cars close in. Both music and master mute worked in an offline render.

Watch the ring on the map. At Diamond Boulevard, tap Stash to run. Guests step aside and a glance back shows the Cop. Six computer drivers play in sets, with streaks and ten ranks. Cars keep their race tune. Credits pay once after 60 driving seconds, 40 for a win or 20 for a loss.

**Again.** On `2dda0d3` an ordinary click could pass. With a frame 110 ms late, the click moved the car 0 m, then 12 old physics steps carried it 2.49 m forward or 2.51 m in reverse. Again now resets the frame clock and preserves position, speed and held GAS. Quick splashes register on the next physics step.

The mode hooks in `Game.ts` handle input, clock, credit eligibility, bot and marker updates, audio and the map. `Touch.tsx` lets a tap steer during the chase. App and AudioEngine are unchanged.

## Touch reviews

| Out of 10 | Clear | Easy | Fast | Looks | Again |
| --- | --- | --- | --- | --- | --- |
| Original, my review | 4 | 4 | 5 | 6 | 4 |
| Independent 1 | 7 | 8 | 7 | 8 | 6 |
| Independent 2 | 7 | 9 | 8 | 8 | 5 |
| Independent 3 | 8 | 9 | 8.5 | 8.5 | 7 |
| Independent 4 | 7 | 10 | 8 | 8 | 6 |
| Independent 5 | 7 | 9 | 8 | 8 | 6 |
| Independent 6 | 8 | 9 | 8 | 8 | 8 |
| Independent 7, v124 | 8 | 9 | 9 | 8 | 7 |

Seven fresh agents played without seeing the code. I revised steering, prompts and paint. Lifting Splash at the buzzer accidentally started a rematch for reviewer 5. Again now requires a fresh press. Reviewer 6 looked for the map ring on the street. Reviewer 7 won upright holding Splash alone and lost sideways while steering. They liked the instant restart but found the droplets unclear and saw shimmer and a [cash pickup partly hidden by the mirror and Cop marker](mirror.png).

**Steering felt optional.** In 16 separate rematches Splash alone won 7/8. Steering also won 7/8 with more drops (2.6 vs 1.1). Twelve had over six swaps. Stronger drivers and speed changes were inconsistent. Changing the boundary earlier reduced swaps but yielded 16/16 wins twice. I left that change out.

## December 28 verification

After merging `claude/pursuit-one` at `edd5ce1`, TypeScript and the production build passed. Play used 100 rounds per active script. No existing tests or limits changed.

| Check | Base `edd5ce1` | Branch `324bd73` |
| --- | --- | --- |
| Rules / splash | 21 + 17 passed | 21 + 17 passed |
| Play | Pass | Pass |
| First wins / first splash by 8 s | 98% / 85% | 59% / 100% |
| Regular wins / median swaps | 58% / 4 | 58.5% / 5 |
| Median moments, first / chaser | 14 / 10 | 30 / 30 |
| Idle wins | 0/10 | 0/10 |
| Foot, day / night | Pass, 19.1 / 19.1 s, +6 draws | Pass, 19.8 / 19.8 s, +6 draws |
| Stash / touch / loss | All pass | All pass |
| Spots, first run and repeat | Fail, pass | Both pass |
| Frames | 5 overlaps sideways, exit 0 | 0 reported |
| Transitions | Pass | Pass |
| No new programs, 13 drives × 3 looks | 38/39 | 39/39 |
| Phone budget, menu / Pursuit GPU model | Pass, 86.1 / 94.9 MB | Pass, 86.1 / 94.9 MB |
| Boot + modes + venues + Cops | 93/94 twice | 93/94 then 94/94 |

**All 18 Cops checks passed twice on the branch.** Both base runs missed F and Enter. On the first branch run the Lot 57 parking test had no saved position to compare with the stationary car. The full repeat passed. Retro desktop Pursuit linked one shader on the base and passed on repeat.

**Spots.** After swaps the Cop reached a stationary player within 25 seconds at 25/30 locations on the base, then 29/30 on repeat. The branch reached 30/30 twice.

**Extra tests.** Ladder, route and replay passed. Again jumped 0 m at rest and ±25 m/s. Lifting Splash kept the result at 375, 390 and 667 px. Driving added six draw calls with a drop and five with a loose bag. Repeated finishes paid once.

**Limits.** In the simulator 379/400 active rounds had 3–6 swaps. Each had at least 22 events including animations of earned cash every five seconds. The median longest quiet stretch was 14.1 s. Regular Robber starts landed a splash by eight seconds 83/100 times. Matched touch rounds went from 3 to 7 wins in 12, with 7 in the swap range. The video has seven swaps. Losing and reclaiming the bag on foot stretched one trip to 26.9 s. Taking a freeway still exits street play.

I reviewed captures and video in contact sheets and enlarged problem frames. The picture pairs are staged. Diamond and the matched drives predate v124. One rotation with rendering stopped produced a blank frame. Live rotation worked both ways. Ultra night showed black patches on both builds in [Mesa](ultra-night-paint.jpg) that disappeared in [SwiftShader](swift-paint.jpg). [Other screen issues](TOUCH.md).

Chromium used emulated touch and software WebGL. The video uses a stepped game clock and 48 kHz game audio. I couldn’t verify physical iPhone performance or human win rates.
