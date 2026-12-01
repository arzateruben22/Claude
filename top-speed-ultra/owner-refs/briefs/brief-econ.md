# ECONOMY: miles unlock the cars, Road Points and the free OC Hypercar, cash from driving, the venue passport, daily goals (owner, 2026-11-17..22: "MAXIMUM OVERDRIVE")

Worktree /home/user/Claude/tsu-econ/top-speed-ultra, branch claude/economy, from 5e16ab4 (live v24). Read the game's
CLAUDE.md (store rules!), PROJECT_OC_MONETIZATION.md, src/game/cars.ts (prices/levels), the credits/XP code (grep
"credits", "xp", "profile" in src/game and src/ui), src/game/settings.ts (storage patterns), the venue code entry
(src/onfoot/...). The owner's decisions (scratchpad = /tmp/claude-0/-home-user-Claude/104ede24-b5bc-5131-bb4c-1bc7e86a4fd2/scratchpad):
wf/brief-hyper-earn.md, wf/brief-venue-rewards.md, wf/brief-roadmap-2026-11-18.md items 3, 4, 6. Read all three.

## Build (data + logic in NEW files src/game/progress*.ts; small UI components in NEW src/ui/progress*.tsx)

1. MILES: count ACTIVE miles (unpaused, above 40 mph, a driver input in the last 30 s), per device, persisted with a
   version; a migration for existing players (start at 0; anyone who already owns a car keeps it).
2. CARS UNLOCK BY MILES: Rossini GT from the start; Brio at 50 mi; Corsa at 150 mi; Vela E at 300 mi. Replace the
   credit price/level gate in the garage with the miles gate (keep cars already bought). Garage card: "Unlocks at 150 mi
   · 87 / 150" with a bar; an unlock moment (toast + card glow) when reached.
3. ROAD POINTS + FOUNDERS' ROAD: points = miles x traffic multiplier (Light 1, Medium 1.25, Extreme 1.5, Zero/Drift
   0.5; until the menu lane's four modes land, map today's traffic densities onto these four); 500 points by
   Dec 31, 2026 unlocks the OC Hypercar for free forever (the standard car; the paid Founder Edition keeps its
   numbered plaque, Glacier Silver paint and Founder Ice lights). Progress widget ("312 / 500 to the OC Hypercar",
   countdown to Dec 31) as a component the menu can place; after-run line. Update PROJECT_OC_MONETIZATION.md and the
   store copy ("earn it free by driving, or get the Founder Edition now").
4. CASH (the existing credits, renamed in the UI to "cash" only if the owner's word fits the code; keep one currency):
   earned from runs (existing rules) PLUS a speed bonus: cash per active mile above 150 mph and above 200 mph (tunable
   constants, modest). Cash is earned only: never sold, no premium currency. Spent on cosmetics in the garage and on
   Vega & Vinnie's access (a one-time entry "membership" at a small cash price; Stoppage Time = Vega & Vinnie's).
5. VENUE PASSPORT + MARKETER JOB: per venue stamps (first visit; each spot discovered: bar, patio, back yard, side
   exit, the lot; sitting; ordering; talking to an NPC) and ACTIVE time there; venue time also pays Road Points (capped
   50 a day) and, at Vega & Vinnie's, cash as the bar's "marketer" (per active minute socialising/at the venue, capped
   daily). Ladder per venue: First visit (stamp) -> Regular (all spots + 1 h: a profile/run-card badge) -> Local legend
   (5 h: a cosmetic tied to the venue). A passport card in the venue HUD + a menu widget component.
6. DAILY GOALS + STREAKS (the engagement engine, ethical): 3 daily goals (e.g. drive 10 active miles; hold 150 mph for
   20 s; visit a venue), each paying cash/points; a daily streak (+bonus, one free "streak saver" per week); weekly
   challenge. Guardrails in code and copy: no spending prompts, nothing random-for-money, no loss-aversion timers on
   purchases, a gentle "time for a break?" after 60 min, honest numbers.

## Rules and boundaries

- Store rules: never sell power, cash or progress; no loot boxes; test mode only; nothing free taken away.
- Another lane (claude/menu) rebuilds src/ui/App.tsx's menu/Settings and styles.css: keep your App.tsx changes minimal
  (mounting your components, garage card gate) and put everything else in your new files, so the merge is easy.
  claude/drift edits src/ui/Touch.tsx: don't edit it. Don't edit src/onfoot/people/*, src/preview/hands*, Physics.ts.
- Saved data is on the device until the hosted backend exists: say so in copy where it matters.

## Prove

npx tsc --noEmit (both configs); npm run build (one owner-test mark); npm run store:sync and store:check if the
catalog/cosmetics change; npm test -- --only=boot,modes,store,phone,venues (one at a time; df -h first, free space if
under 1 GB). New checks: active-mile counting (idle/paused/slow/no-input don't count); the unlock gates at 50/150/300;
Road Points multipliers and the 500 + Dec 31 rule; speed-bonus cash; the venue passport stamps and the daily caps;
daily goals/streaks with a mocked clock; a pre-existing owned car stays owned. Frames: garage cards with progress at
390x844 and 1280x720; the Hypercar progress widget; an unlock moment; the passport card at Vega & Vinnie's; the daily
goals panel. Log in PROJECT_OC_PROGRESS.md.

## OWNER UPDATE (2026-11-22 ~4:45 PM PT): THREE DIFFICULTIES
The menu now has FREE DRIVE + EASY / MEDIUM / EXTREME (no Zero/Drift mode). Road Points multipliers: Easy 1, Medium
1.25, Extreme 1.5; Free Drive 1 (whatever its traffic). Extreme runs also pay bigger cash (e.g. x1.5) so stepping up is
worth it. Until the menu lane lands, map today's densities: light -> Easy, normal/moderate -> Medium, heavy/expert ->
Extreme; none -> Free Drive. Daily goals may include a drift goal (e.g. "a 5-second drift in Free Drive").
