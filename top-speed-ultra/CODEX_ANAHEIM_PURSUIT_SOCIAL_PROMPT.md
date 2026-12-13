# Codex master prompt: Anaheim streets, Pursuit, social (owner, 2026-12-13)

Owner: "focus on actual streets in Anaheim like platinum triangle, harbor blvd, near Disney, etc, when on the free
drive mode both [online] and offline. Also improve any aspects of the pursuit game mode to make the game very engaging
... Also any additional social aspects to implement."

Paste the quote block into a new Codex chat on the game's environment, highest model and effort. Put the track you
want in the last line (A, B or C); run one track at a time. The Anaheim street and building data is already in the
repo (Claude built it 2026-12-13), so Codex needs no extra network access.

> You are a senior game developer continuing **Top Speed OC: Ultra**, a phone-first, first-person driving game on
> Orange County's real roads (three.js + React + Vite, single-file build), in `top-speed-ultra/` on branch
> `claude/pursuit-one`.
>
> **Setup:** `git fetch origin claude/pursuit-one && git checkout -B claude/pursuit-one FETCH_HEAD`;
> `git log -1 --format=%ci` must be 2026-12-13 or later (else stop and tell me). Branch `codex/<track>-<topic>`.
> Never touch `main` or anything outside `top-speed-ultra/` (the repo root is a client's website).
>
> **Read first:** `AGENTS.md`, `CLAUDE.md` (rules), `PROJECT_OC_MASTER_PROMPT.md`, `PROJECT_OC_ROADMAP.md`,
> `PROJECT_OC_TECHNICAL_NOTES.md`, `PROJECT_OC_STYLE_GUIDE.md`, `tools/oc-network/README.md`, the tops of
> `PROJECT_OC_PROGRESS.md` and `PROJECT_OC_HANDOFF.md` (including its Fable prompts "live servers" and "live
> proximity chat"), and `src/game/` (Game.ts, world/, traffic/, the Pursuit code) and `src/net/`.
>
> ## Track A: drivable Anaheim streets in Free Drive
> Today the map is OC's freeways and ramps; streets only appear as overpasses. Add a drivable street district in
> Anaheim: the Platinum Triangle (Katella Ave, State College Blvd, Orangewood Ave, Gene Autry Way, around the stadium
> and arena area), Harbor Blvd and Katella Ave through the resort district, Disney Way, Ball Rd, Anaheim Blvd and
> Lincoln Ave downtown, joined to I-5, CA-57 and CA-22 at their real interchanges.
> - **Data (already built, in the repo; don't download anything):** `src/data/anaheim/` holds real street and
>   building data from Overture Maps / OpenStreetMap (ODbL): `resort-slice.json` (Harbor Blvd, Katella, Disney Way,
>   Ball Rd, West St to the I-5), `downtown-slice.json` (Lincoln Ave, Anaheim Blvd), `slice.json` and
>   `sportsbar-slice.json` (the Platinum Triangle: Katella, State College, Orangewood, Gene Autry Way, the stadium
>   and arena area), `streets-city.json` (every street in Anaheim, for joining the districts) and the
>   `*freeway-link.json` files (real exits from the game's freeways to the streets). The format is documented in
>   `tools/anaheim/README.md` (decimetres, delta-coded, game coordinates that line up with `oc-network.json`).
>   Overture has no lane counts: pick lanes by class. Theme-park interiors are already emptied: show a generic walled
>   resort area there. Never use Google Maps, Street View or any other proprietary source; never trace screenshots.
>   Credit the data the way the freeway data is credited.
> - **Look:** real street layout and widths, medians, sidewalks, signals at real intersections, street-name signs (not the brand-like ones: Disney Way, Disneyland Dr, Magic Way stay unsigned until I decide)
>   (street names are fine), palms and the light-industrial / hotel / stadium-district feel. Buildings are generic,
>   our own designs. **No real brands:** no Disney, Angels, Ducks or any other trademark, logo, sign, character or
>   recognisable attraction; the theme-park area is a walled resort district with generic hotels and parking
>   structures. The game's own venues (Vega & Vinnie's) can live there.
> - **Driving:** traffic that stops at lights and turns, pedestrians on crosswalks (they never get hit: stop or pass
>   through cleanly), parked cars, a slower speed sense than the freeway. Free Drive spawn options "Anaheim: Platinum
>   Triangle" and "Anaheim: Harbor Blvd".
> - **Offline first:** everything works with no network (part of the single-file build). Online is the same map with
>   other players once the live servers exist; build nothing that claims online play is live.
> - **Budget:** stream the district in tiles; the phone memory budget (`ios-app/PERF.md`) and the `phone` group's GPU
>   memory check must pass; Retro Low stays stylised. Proof: before/after frames by day and night at 1440 and 375
>   wide, a drive from I-5 into the district, `npm test -- --only=boot,render,perf,phone,modes`.
> - Big feature: do it in slices (data → road mesh → intersections/signals → traffic → dressing), one PR each.
>
> ## Track B: make Pursuit more engaging
> Study the current Pursuit (intro, cops, roadblocks, sirens, bust, end card, the rewarded continue) and improve
> what keeps a player coming back, for example: heat levels that escalate (more units, spike strips, a helicopter
> spotlight at night), close-call and near-miss scoring with combos, evasion zones (lose them under overpasses, in
> tunnels or traffic), daily and weekly challenges with fixed seeds, short goals per run ("escape in under 3 min",
> "no damage"), personal bests and ghost replays of your best run, clearer HUD for heat, cops' positions and the
> escape meter, better end card with the run's highlights, and Pursuit routes through the new Anaheim streets.
> Rules: rewards are earned credits/XP/cosmetics by driving only; nothing sold that helps in Pursuit; no loot boxes;
> the rewarded continue stays as in CLAUDE.md (once, run leaves the leaderboard). Proof: `--only=pursuit,modes` and
> screenshots of each new piece; play balance notes (how long a run lasts at each heat level) in PROGRESS.
>
> ## Track C: social features
> Build what works **offline or through the existing interfaces** now, honestly labelled:
> - Shareable things: a photo mode (pause, free camera, filters, our logo watermark) and a run-card image to share;
>   ghost files of a best run a friend can race (import/export, offline).
> - Player profile card (name, car, crew colour, badges earned by driving), crews / car clubs with a tag, and a
>   "meet-up" spot in the Platinum Triangle lot.
> - Online pieces (friends list, leaderboards across players, meet-ups with real people, proximity chat): design and
>   build them against `src/net/` (`ChatTransport`) and the live-rooms work on branch
>   `claude/top-speed-ultra-servers-tl35ze` (read it, don't merge it), behind a feature flag that's off. In the game
>   they show as "Coming soon". Multiplayer is roadmap only: never claim it exists.
> - Safety for a 13+ audience: report and block on everything with other players, text filter, no open voice by
>   default, no sharing of real names or locations.
>
> ## Every track, how to work
> - One slice at a time; say in one line what you'll change before you start.
> - Before/after from frozen builds (`npm run build` empties `dist/`: copy it aside first); Playwright headless
>   Chromium with `--use-angle=swiftshader`.
> - Targeted tests only for what you touched. A test that failed before you is pre-existing: note it; never skip or
>   disable a test.
> - Rules from CLAUDE.md: our own car brands only, original or licensed audio, store in test mode, never sell power
>   or credits, no premium currency, purchases 13+, honest claims.
> - **Before you stop:** dated entry (Pacific time) at the top of `PROJECT_OC_PROGRESS.md` with changes, proof paths
>   and exact test results (never invent one); what's left in `PROJECT_OC_HANDOFF.md`; commit, push, open a pull
>   request into `claude/pursuit-one`, and tell me the branch name, a plain-English list of what changed, and what
>   didn't work. Don't publish anything.
>
> **This run: Track ___** (A, B or C).
