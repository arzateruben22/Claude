# ChatGPT: get Cops & Robbers ready to open (December 27, 2026)

Work only inside top-speed-ultra/.

GOAL: Cops & Robbers is my third game mode. It is built, but it is switched off and its card says COMING SOON, because it is not good enough yet. The last honest score was 6 out of 10 for fun. Make it so fun, so clear and so good looking that I can open it.
It has to be super easy, fast and fun, the kind of game where you tap AGAIN without thinking.

START HERE
- Create the branch chatgpt/cops-robbers-open from claude/pursuit-one.
- Read CLAUDE.md, owner-refs/briefs/cops-robbers-pov-2026-12-21.md (how the mode plays; it wins over the older brief), owner-refs/briefs/cops-and-robbers-2026-12-21.md, and in PROJECT_OC_PROGRESS.md the entries "Cops and Robbers: the fun pass" and "Cops & Robbers in first person: finished, reviewed and repaired".
- What is there today: a 90 second round in first person against a computer driver, on Anaheim's streets. One side has the bag of cash. You splash the other car with glowing paint from a toy launcher worn like a glove. Three splashes pop the bag loose, whoever grabs it is the Robber, and the sides swap. The Robber can get out at Diamond Boulevard, run in and grab a stash. Then a result card with AGAIN.
- The mode's files: src/game/copsRobbers.ts, splash.ts, splashView.ts, splasher.ts, tagMarks.ts, footRound.ts, src/game/anaheim/TagBot.ts, src/ui/TagHud.tsx, src/ui/tagFoot.ts, src/onfoot/lot57/tagSpot.ts, tagChase.ts, footBot.ts.
- It is closed by COPS_SOON in src/platform.ts. Leave that exactly as it is: I open the mode myself. For your own testing, set window.__copsOpen = true before the page loads, as its tests do.

STEP 1: PLAY IT BEFORE YOU CHANGE ANYTHING
- Play at least 12 rounds with real touches on an iPhone sized screen (390 x 844), upright and sideways, day and night, Retro and Ultra, as Cop and as Robber. Take a picture every two seconds.
- Write down the 15 worst things a new player would feel, worst first, and a score from 1 to 10 for: clear, easy, fast, good looking, "one more round". Commit that list first. It is your work list.

STEP 2: FIX IT, IN THIS ORDER
1. Clear in two seconds. A new player must know at once who they are, where the bag is and what to do. One big glowing marker on the bag you can see from far away, one color per side everywhere (blue Cop, gold Robber), one short line at a time, nothing else in the way of the road.
2. Easy. Steering plus one button. The launcher helps you aim. No dead time, no getting stuck, no hunting for the other car.
3. Fast. Something fun happens about every five seconds: a splash, a near miss, a cash drop, the bag popping, a swap, a shortcut. Add at most three new ideas. Each must work the same for both sides and be understood without reading.
4. Good looking. The launcher, the paint, the splashes on the windshield, the bag, the flying cash and the other driver's car should look finished and HD, and glow at night with the neon city. The launcher must always look like a colorful toy, never like a gun, from any angle.
5. The part on foot. It should feel like a real chase through Diamond Boulevard: you see the other one, you see the stash, people move out of the way, and it is over in 15 to 25 seconds. Getting out, running and getting back in is one shot, with no loading screen.
6. The ending. A big happy moment when you win, a fair one when you lose, the result in one second, AGAIN right under the thumb and driving again one second later. The six named computer drivers, streaks and ranks should make you want to beat the next one.
7. Sound. There is no music in a round today. Make a light chase beat in code (Web Audio) that speeds up when the other car is close. Do not add long audio files: they cost too much memory on a phone. Everything must also work with the sound off.

NUMBERS TO HIT (tests/cops-robbers-play.mjs plays rounds by itself)
- First splash within 8 seconds in 9 of 10 first rounds. A new player wins 55 to 65 percent. 3 to 6 swaps a round. At least 15 moments in 90 seconds. A player who does nothing always loses. Nobody is ever paid twice.
- The check "AGAIN starts the next round from the same spot" in node tests/regression.mjs --only=cops-robbers has been failing. Find out why on claude/pursuit-one first, then fix the real cause.

RULES
- Words: splash, paint, tank, refill. Never shoot, gun, kill, weapon, ammo or target. Nobody gets hurt. Bystanders and other cars can never be splashed.
- It is against the computer. Never say or hint that it is online or multiplayer.
- Nothing new is sold. No paid car, color or item makes anyone stronger here. Paid cars keep their race tune in a round. Credits stay 40 for a win and 20 for a loss, only after 60 seconds of driving.
- One drive: no loading screen, fade, blackout or pause screen anywhere on the way in, out, on foot or back.
- It must run smoothly on an iPhone: at most 6 more draw calls than normal driving, no new shader made while driving (tests/no-new-programs.mjs), and stay inside tests/phone-budget.mjs. Don't raise a limit or weaken a test to pass.
- Our own names and designs only: no real brands, police departments or logos, and no copied sounds or music.
- Claude is working in the same repo right now on the cars, everyone's hands, the graphics, Pursuit, the other places and the menus. Do not edit src/preview/, src/ultra/, src/onfoot/blocky/, src/game/render/, src/game/pursuit/, src/game/vehicle/, src/game/CabinStep.ts, src/game/anaheim/StreetMesh.ts, src/game/anaheim/DayStreet.ts, src/onfoot/schefller/, src/onfoot/venues/, src/ui/HUD.tsx, the garage, the store or any package file. In Game.ts, App.tsx, Touch.tsx and AudioEngine.ts change only the lines this mode needs, as few as possible. If you need more there, write it down for me.
- No keys, emails or account details in the repo. Never touch main. Don't push to claude/pursuit-one or any other claude/ branch.

CHECK BEFORE YOU SAY IT IS DONE
- Merge the newest claude/pursuit-one into your branch, then run npx tsc --noEmit -p tsconfig.game.json and npm run build.
- Run these on claude/pursuit-one first and then on your branch, so you can show which failures were already there: tests/cops-robbers.mjs, tests/splash.mjs, tests/cops-robbers-play.mjs --rounds=100, tests/cops-robbers-foot.mjs (day and night), tests/cops-robbers-stash.mjs, tests/cops-robbers-touch.mjs, tests/cops-robbers-loss.mjs, tests/cops-robbers-spots.mjs, tests/cops-robbers-frames.mjs, tests/transitions.mjs, tests/no-new-programs.mjs, tests/phone-budget.mjs, and tests/regression.mjs --only=cops-robbers,boot,modes,venues. Read the top of each test for how to run it.
- Let someone with fresh eyes who has not seen the code (a new agent) play it by touch and score it again: clear, easy, fast, good looking, "one more round". Keep going until every score is at least 8.5, or tell me honestly where it stopped and why.
- Look at every picture yourself. Nothing may overlap, float, flicker or be cut off, on a small phone (375 x 667), upright and sideways.

DELIVER
- In top-speed-ultra/control/cops-robbers-open-2026-12-28/: before and after pictures side by side, one full round as a short video (upright phone, under 20 MB), and a short README.md: what changed, the scores before and after, the test results before and after, what you could not do or check.
- Don't edit PROJECT_OC_PROGRESS.md, PROJECT_OC_HANDOFF.md or owner-refs/.
- Open one pull request into claude/pursuit-one titled "Cops & Robbers: ready to open". Do not merge it.
- If something blocks you, finish the rest and tell me exactly what is missing. Never say you checked something you did not.
