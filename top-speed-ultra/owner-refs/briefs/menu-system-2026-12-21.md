# Menu system plan: OC Ultra in look B, "Neon"

For the builder, 2026-12-22. The owner's pick: "I'm doing option B - neon".

**How to read it.** Line numbers are from `claude/pursuit-one` at `c9e9e2779`; later commits there change documents only. Paths start at `top-speed-ultra/`. A check's number, such as 9978, is a line of `tests/regression.mjs`; a test's name is a file in `tests/`. Parts in `code` come from `control/ui/menu-look-2026-12-21/kit.css`; in the game each gets the prefix `nx-`. The pictures he picked from are `shots/_owner-1` to `_owner-4` in that folder.

| Files named without a folder | Folder |
|---|---|
| `App.tsx`, `Store.tsx`, `Settings.tsx`, `progress.tsx`, `styles.css`, every page and stylesheet not listed below | `src/ui/` |
| `Rewards.tsx`, `rewards.css`, `rules.ts`, `returnRoute.ts`, `CollectionStage.tsx`, `atelier.css`, `ShowcasePanel.tsx`, `Account.tsx`, `FinishPreview.tsx`, `crew.ts` | `src/ultra/` |
| `Game.ts`, `cars.ts`, `settings.ts` | `src/game/` |
| `reveal.ts`; `AdLayer.tsx`; `main.tsx`, `platform.ts` | `src/preview/`; `src/ads/`; `src/` |

**The chat boxes are not in this plan.** The owner chose G1 "Clear" for them: "Let's do G1 for the chat boxes". `owner-refs/briefs/chat-glass-2026-12-21.md` owns the talk panel, the typing field, the speech bubbles, the drive's chat panel and the story's message bubbles. Nothing here restyles them. The Messages page is laid out round those bubbles; on that plain page they wear G1's solid tint, because there is nothing behind them to blur.

The driving HUD keeps its look, with the street-activity and Cops & Robbers cards on it.

**Answers to section 9 (session, 2026-12-21 ~5:41 PM PT).** The build goes with the recommendations: one dark Neon look (1), the
Store line corrected because it is untrue (2), one set of neon colours for every car (3), the Founder Edition leading the
Store (4), the plainer names (6). The owner approved these ("approve the rest", ~5:43 PM PT). Open: the feedback address (5), which the owner sends later.

## 1. Five rules a player would feel

1. **One thing to press.** A screen has one glowing button at most, and a page other than Race three glowing things at most.
2. **One way back.** Top left, always, and it says where it goes.
3. **Three taps to any page.** What you own goes on with one tap. Starting a drive and paying ask once more, on purpose.
4. **Nothing shouts.** Seven text sizes, none under 12 px. Neon marks only what is live. Only the street behind Race moves on its own.
5. **No surprises about money.** Prices, odds, limits and ages show before the button that spends, never behind a tap.

## 2. The map

Taps count from Race. "Audit" is the screen's number in `control/ui/menu-audit-2026-12-21/table.md`. The id is what tests pass to `window.__menu.go()`.

| Tab | Page | Today's name | id | Taps | Audit |
|---|---|---|---|---|---|
| **Race** | Race | Home | `race` | 0 | 1 2 3 |
| | Start on | | `start` | 1 | 28 |
| | Exits | | `exits` | 2 | 29 |
| | Anaheim activities, Free Drive only | | `activities` | 2 | 26 |
| **Garage** | Cars | Vehicles | `cars` | 1 | 11 |
| | Paint & wheels | Paint & Wheels | `paint` | 2 | 12 13 |
| | Collection | Ultra collection | `collection` | 2 | 14 |
| **Driver** | Driver | Character; Profile's top | `driver` | 1 | 16 17 19 |
| | Wardrobe | | `wardrobe` | 2 | 18 |
| | Founders' Road | Goals and passport | `road` | 2 | 23 |
| | Best scores | Bests | `bests` | 2 | 15 |
| | My card | Showcase | `card` | 2 | 22 |
| | Stats and achievements | Profile | `stats` | 2 | 19 |
| **Rewards** | Goals | Tonight | `goals` | 1 | 32 33 |
| | Looks | Projects | `looks` | 2 | 34 35 |
| | Cases | | `cases` | 2 | 36 37 |
| | Pass | | `pass` | 2 | 38 39 |
| | Store | Store; Wallet | `store` | 2 | 30 40 41 |
| | Item, Review and pay, Receipt | | `item/<sku>` | 3 | 31 |
| | Reward | | `reward/<id>` | 3 | 42 |
| **More** | More | "…" | `more` | 1 | 4 |
| | Messages; a thread | | `messages` | 2 | 20 |
| | The 405 mile | Club | `mile` | 2 | 21 |
| | World Map | | `map` | 2 | 24 |
| | Homes; a home | Lifestyle | `homes` | 2 | 25 |
| | Account & saves | | `account` | 2 | none |
| | Loop Lab, web only | | none | 2 | none |
| **Top bar** | Settings, a sheet | | `settings` | 1 | 5 |
| | Its sections; Feedback | | `settings/graphics` and so on; `feedback` | 2 | 5 to 10, 27 |
| **In a drive** | Paused; quick menu; Go to; results | | `nav` for Go to | | 43 to 49 |

**Shortcuts** open the same page, and Back returns to where you were. A tab's first page has no Back, unless a shortcut opened it: then it says "‹ Race" or "‹ Garage".

| Button | Where it sits | Opens |
|---|---|---|
| Settings | Top bar of Race, Garage, Driver, More | Settings |
| The portrait | Top bar of Race, Garage | Driver |
| The gem chip; "See packs" | Rewards | Store, at the gem packs |
| The car's name; a locked car's card | Race | Cars, on that car |
| Founders' Road card | Race | Founders' Road |
| Driver row; "See the odds" | Garage | Driver; Cases |

**Back** is 44 px, top left: a cyan chevron and the place's name, read aloud as "Back to Driver". It follows a real stack: `panel` (`App.tsx:88`) stays the top page and `menu/nav.ts` adds the trail. Each page also adds a browser history entry, so an iPhone's edge swipe goes back one page; where the page may not write history, the trail works alone. Escape is Back. A sheet also closes when you pull it down. Tapping the tab you are on returns to its first page. A new page puts the focus on its title.

| You are on | Back goes to |
|---|---|
| Start on; its Exits | Race; Start on |
| Activities | The page you came from (today always Start on: `App.tsx:650`) |
| Item, Reward, a review | The Rewards segment it belongs to, same scroll |
| Garage or Wardrobe opened to preview a reward | That reward, same scroll (`returnRoute.ts`) |
| A thread; a map opened from a home; Go to opened from the map | Messages; Homes; World Map |
| World Map, Store, Settings or Garage opened in a drive | Paused |

**Done** sits on sheets only, top right: Settings, Car details, Founder details, a home, Account & saves. Reviews say Cancel, Radio says Close, results say Main menu.

**Sideways.** When the window is wider than tall, desktop included, the tab bar becomes a 68 px rail at `max(10px, left inset)`. It replaces the top bar's Garage, Bests and Profile links (`App.tsx:996-998`), which offer no way back to Race.

**In a drive** no page shows the tab bar or the rail, and Back says "‹ Paused".

| Today | Becomes |
|---|---|
| "…" menu (`App.tsx:1000-1005`) and its 40-word Store text (870) | The More tab |
| Bests tab (1034) and link (997) | Driver > Best scores |
| Profile (1785-1842) | Driver and its pages; Messages, The 405 mile, Account & saves in More |
| Store sheet with a Rewards link (`Store.tsx:123-127`); Wallet tab (`returnRoute.ts:2`) | Rewards > Store |
| Driver card in Club (`Club.tsx`, `DriverCard`); Showcase's three tabs | Driver > My card |
| Feedback in "…" | Settings only |
| Settings' ‹, ✕ and Done (`Settings.tsx:81-85, 175-179`) | One Done |
| "Characters · Roadmap" (`WorldMap.tsx:280`); "Drive at Diamond Boulevard" in Club, which repeats a start (`settings.ts:293`) | Deleted |
| Done rows at the end of pages | Deleted |

## 3. Every screen

Every page opens with its `back`, where it has one, then a 34 px title. "Pinned" means above the tab bar on a dark fade; every main button that would end below the first view is pinned. Sideways, a page with a stage has two columns: the picture left; words and controls right, the button pinned at the foot, the title on Back's line.

A first view holds at most six blocks, 60 words of ours and 100 words in all. A page is 2.5 screens long at most, except a list of one-line rows.

**One rule for looks** (characters, outfits, paint, wheels, finishes, the Collection). Yours: a tap puts it on and a tick shows; a second tap takes off what can come off. Not yours: a tap shows it on the stage, and the one button under the stage says its price or where it comes from.

**A row's mark says what a tap does.** A chevron opens a page. A tick picks and returns to Race. A play mark starts the drive at once.

**Words.** Pounds, feet and miles. "Cash", never "credits". "Looks only" for "Cosmetics only". Every title, tab and button lives in one file, `menu/words.ts`.

### 3a. Menus

| Screen (title) | Main action | First view, in order | Behind a row or sheet | Deleted | Longest text |
|---|---|---|---|---|---|
| **Race** (the car's name) | Start run, Start pursuit or Start round | Hero: the OC mark in silver (`styles.css:93`), Settings, portrait; route `pill`; "Your car", name, "711 hp · 0-60 in 3.3 s · 211 mph". `cars`, the HD build's pictures. `modes`: two cards; three across, with 15 px titles on two lines at most and no sub lines, once Cops & Robbers merges. Free Drive's sub line is "Best drift 3,640" once there is one, else "No timer. Drive anywhere." One 50 px row: in Free Drive `seg` Offline, Online, "Soon" drawn beside Online by CSS; else the mode's rule (3c). `btn primary`. Below: `fr` compact | Starts, exits, activities (the route) | "Choose your car", "Choose your mode", 01 and 02, slants, stripes, the desktop score chip | Name 12 characters; rule two lines of 13 px |
| **Start on** | Tap a row | Search. Free Drive: Anaheim activities, four Anaheim starts. Pursuit: two Anaheim chases, "Unranked", length in miles. Then ten freeways, a row each with a 44 px button for each direction | A direction's exits | The grid of shields, Back button | One line; sub line 40 characters |
| **Exits** (the direction) | Tap a row | Search. "You start a quarter mile before your exit." The usual start first, where there is one (`settings.ts:298-311`: 12 of 20 directions). Then exit name and miles; "Left exit" on left exits only | None | "exit right"; the sentence about lanes and map data | Exit name, two lines |
| **Anaheim activities** | Tap a row | Cops & Robbers, once merged. Then name, kind, length, your best, "+45 cash" | How to stop at the last marker | "Back to starts" | Name 20 characters |
| **Garage, Cars** (Garage) | Use this car; on the one you drive a quiet "Driving it" | `seg` Cars, Paint & wheels, Collection. `stage` card: car, name 28, `chip`, ‹ 05 / 06 ›, neighbours showing 12 px; Replay reveal on the Founder Edition. Main. `stats`, weight in pounds. Rows: Car details; Founder details, on the Founder Edition; Driver, with portrait and name. One line: cash, miles, "cars open by miles, the Tempesta from cases; cash buys looks" | Car details: the car's text and tunes; the Rovente's pack text and TEST switch. Founder details: crest, "042 / 200" or TEST, Glacier Silver, Founder Ice, the plaques, the flames | Map picture, "‹ Menu", the third "Locked" label, the founder window's date (`App.tsx:1567`) | Chip 24 characters |
| **Garage, Paint & wheels** (Garage) | None for a look of yours; else "Buy · 800 cash", or where it comes from | `seg`. `stage`, held while the picks scroll: the car you were looking at if it is yours, else the one you drive. Its name, then "Rossini Red · Forged Twin". Swatches, five across. Founders finishes, "With the Founders package in the Store. Looks only." Two wheel rows | None | The Ultra collection link; paying at the first tap (`App.tsx:1487`) | Finish name, two lines of 12 px |
| **Garage, Collection** (Garage) | None for a look of yours; else See the cases | `seg`. `stage`, "Skip animation" only while it plays. `seg`: Front, Rear, and Butterfly doors on the OC Vespera. Two looks as `car` tiles. Name, rarity, "Looks only" | What to collect | Its own back bar, Equip | Three lines of 15 px |
| **Driver** | Wardrobe | `stage` upright, name 28, age, height, build. Six faces across, 52 px. Main. Chad pack row: "18+ · coming soon". Rows: your name and level `meter`; Founders' Road; Best scores; My card; Stats and achievements | Name and colour: the colour is the portrait's ring, the first one the kit's magenta. The pack: Chad, its text, TEST switch | Profile's three tabs, letter badge, the paragraph over the stage, "Drive as", Back button | Name 20 characters (its input's limit) |
| **Wardrobe** | None for an outfit of yours; else where it comes from | `stage` with Rotate, "Skip animation" while a reveal plays. `seg`: Set, Top, Bottom, Shoes, Gloves. Outfit tiles with rarity; Remove on a piece. Black Crown's two fits. One hint line. Default as `btn text` | None | The second title bar, Equip, Cancel; Back takes the id `wardrobe-cancel` | Hint, two lines |
| **Founders' Road** | None | `fr` full, both goals in words, no date. Active miles, next car. A row a venue: its rung and stamps | Each venue's passport; how miles count | Done | Goal, two lines |
| **Best scores** | None | `stats`: Pursuit, Fastest minute, Best drift, Top speed. `seg` Pursuit, Free Drive. Top runs, Unleashed ones marked. "Saved on this device · online boards aren't built yet" | None | Map picture, Done | One line a run |
| **My card** | Share by link where it works, else Share card | `stage` with the featured car. Race alias, club and tag, crew colour. What the card shows: cars, wraps, outfits, badges | Featured car. The link sheet: who sees it, ages 13 and over, tick box, Revoke link. Recent shares | Its three tabs, "Back to profile" | Two lines |
| **Shared collection** (a visitor's link) | Open game | The car's name, "Shared garage snapshot", what is in it; or "This link is unavailable." | None | None | Two lines |
| **Stats and achievements** | None | `stats`. Active miles and Road Points (`data-miles-line`). Season medal. Freeways driven. Achievements. Venue badges. "Saved on this device only" | None | None | One line |
| **Rewards, Goals** (Rewards, on all five) | "Cases · 1 ready"; quiet at none | Gem `chip`. Test-mode line. `seg`: Goals, Looks, Cases, Pass, Store. `card hero`: weekly goals out of 10, what the next one gives, until when. Today: three goals, streak. This week: the challenge and three of the ten | All ten, with the clean-drive rule; how gems are earned; milestones | "Play your way" paragraph | Goal, two lines |
| **Looks** | None; tap a tile | In rotation, until when. Style projects with `meter`. Bundles. Case items to buy directly. Style archive. Your collection | None | The terms mid-page; they close the page once | Name 22 characters |
| **Cases** | "Open a case · Free", pinned; at none "See weekly goals" | Case `card hero`. Tempesta `card`. Exact odds. Guarantees, with "After 12 misses Ultra rises to 10%." 1 case, 10 cases as `btn secondary`. Who can buy. Row: Buy one directly | Both "How it works" folds, closed (`Rewards.tsx:97-101, 138-140`) | The two item grids, now in Looks | Notes, 13 px |
| **Review** (sheet, named for what it buys: a case, a pack, the Pass, the Club, a look) | "Open now · $0.00", "Confirm test purchase" or "Use gems" | What, how many. Dollars and gems, balance before and after. A case or the starter pack: full odds, both guarantees, the Tempesta card with its free route, who can buy. The Club: renewal terms, links and their tick box. Asked once: month, year, region (US, Belgium, other). Under 18: a parent's tick box. Cancel. A refusal takes the button's place: wrong age or region; sign in first; short by N gems, with See packs; checkout closed; wallet changed (`Rewards.tsx:302-317`) | The same folds, closed | None | As the law needs |
| **Opened case** | Continue | The opening, rarity, prize, "Saved to your collection." View reward | None | None | Two lines |
| **Pass** | Review · $9.99 | `card hero`: California Nights, `meter` of 30, price, test tag, its end date in PT, no renewal. 30 levels, two lines each: `chip` Free and its reward; `chip` Pass and its reward, locked until owned, "+100 gems" every sixth level. After the season: "Season closed. Earned items stay in your collection." | How levels are earned | The LV, Free, Premium header | One line a reward |
| **Store** | Buy, on the leading card (question 4) | Test-mode line. Ages line. Gems and Style Credits. Founder Edition `card`: $24.99, "200 made", its one line, the free route. OC Hypercar `card`: $9.99, its one line, the free route. Founders package `card`: five finishes, price, "Founder extras until March 31, 2027". Chad pack row: 18+, coming soon. Gem packs, starter pack, Club | Each item's page. Your items, with number and receipts. Account: email, badges, Sign in, Sign out, Restore purchases. Cancel Club. History. Terms | Rewards link, two opening paragraphs, sticky Done | Item name 28 characters |
| **Item** (its name) | Buy, with its price | Picture, price with its test tag, Comes with, what it changes, small print. Yours: "Owned". Founder Edition gone: "All 200 are taken.", and the OC Hypercar's `card` in place of Buy | Terms | None | Three lines a point |
| **Review and pay** (sheet) | The pay button | Item, price, test tag, what you get, age or sign-in, tick boxes, licence line, card. A refused card: the reason in red above the button | None | None | As the law needs |
| **Receipt** (sheet, "It's yours to use") | Use it, else Done | What you got, the receipt, "Test mode: nothing was charged." Stripe's return lands here; a cancelled checkout lands on the item with "Nothing was charged." (`Store.tsx:358-364, 434-443`) | None | None | Two lines |
| **Reward** (its name) | Equip or Remove; not yours: Get directly, in gems and dollars. The Tempesta is never sold: See the cases | Preview, rarity, project `meter`, Pin or Pause project, Redeem with Style Credits, the plate's list of approved texts (`FinishPreview.tsx:25-31`) | None | "Back to" button | Two lines |
| **More** | None | Rows: Messages (count), The 405 mile, World Map, Homes, Account & saves. Web only: Loop Lab | None | Profile, Goals, Character, Store, Feedback rows | Sub line 40 characters |
| **Messages** | In a thread: Set it up | `seg` Messages, Contacts. Face, name, last line, unread dot. Thread: the bubbles, job card | None | The second back control | Last line, one line |
| **The 405 mile** | Run the mile | Your best, a friend's. "Rossini GT. I-405 North. Under two minutes." Load ghost, Share best | How the mile counts; what is planned | Two paragraphs | Two lines |
| **World Map** | Start on or Navigate to, once you pick | Map, full screen. Title, credit line. Zoom. Lower 46 %, or the right half sideways: `seg` Freeways, Places; rows of 56 px (40 today) | A freeway's exits | Back at the foot | Place text, two lines |
| **Homes** | In a home's sheet: Buy or Start here | Cash, homes owned, "nothing here costs real money". Nine rows: name, area, price or "Yours" | The home: text, exit, level, Live here, On the map, Sell | Four buttons a card | Name 22 characters |
| **Account & saves** (sheet) | Sign in with Apple, or Back up this device; none where the build has no cloud | Where your progress is kept. Email sign-in. Saved version, restore, previous save, wallet in use, analytics tick box | Delete account, with its warnings; privacy policy | ✕ | Three lines |
| **Settings** (sheet) | None | Seven rows, each with its value now, then Feedback | Each section, controls unchanged. Graphics: Retro Low, Ultra; Founder flames for a Founder Edition owner; Performance details, closed. Driving: a `slider` and three presets. Sound: a `switch` and five `slider`s. The word Graphics keeps its five-tap device test (`DeviceTest.tsx:20-34`) | Dropdown, Menu theme (question 1) | Help, one line; Ultra's three |
| **Feedback** | Share; where the phone can't, Copy | "What happened?" text box. Privacy line. Copy, quiet | "Details we add", closed: the report | Back button | Two lines |
| **Loading** | None | Its picture as it is; bar and words in B's faces | None | None | One line |

**A locked car in the Garage** has no glowing button:

| Car | Chip | Under the stage |
|---|---|---|
| Opens by miles | "Opens at 300 mi" | Its `meter` |
| Tempesta | "After Hours Cases · Epic" | Its counter and guarantee; "See the odds" as `btn secondary` |
| OC Hypercar | "Free by driving" | `fr` full, then a quiet row, "Or get it in the Store" |
| Rovente | "Chad Pack · 18+" | "Not on sale: nothing can be bought yet." |

### 3b. In a drive

| Screen (title) | Main action | First view, in order | Behind a row or sheet | Deleted | Longest text |
|---|---|---|---|---|---|
| **Paused** | Resume | Mode, title 28, clock line with "simulated", run line. Main. Tiles Map, Store, Settings. Restart, End drive. "Cops & Robbers here" on an Anaheim street, once merged. Photo mode in the corner. Sideways: two columns | None | The large OC mark | Run line, two lines |
| **Quick menu** | Lift on a choice | The choice's name in the middle, six round buttons of 72 px, Auto-drive as a seventh; a neon ring on the one under your finger | None | None | "Auto-drive off" |
| **Go to** | Tap a row | Search. Places. Ten freeways with two direction buttons. Clear route | None | The grid of shields, Back button | Help, one line |
| **Radio** | None | Now playing. Three stations, each with a star. Volume `slider`. Off, Close. "Fictional stations" line | None | None | Station, one line |
| **Drive result** (the reason) | Drive again | Mode, reason 28, score 34, bests `card`, `stats`, jobs done, miles and Founders' Road line. A row, "Local leaderboard · this device only". Pinned: main, Share run, Main menu | Top runs, under that row; the other numbers | The large OC mark | Reason, two lines |
| **Pursuit result** (the reason) | Drive again | Reason, time escaped 34 and its heat, three goal ticks, next target, bests `card`, the same leaderboard row and pinned buttons. After an Anaheim chase: distance out of its goal, "Anaheim · Unranked", no leaderboard | Points, top runs, the other numbers | The large OC mark | Target, two lines |
| **Park, Get out** (the venue) | Park, then Get out | "Park at Vega & Vinnie's". Parked: note, membership with its cash price when asked, main, Drive on. The street prompt (`App.tsx:959-963`) uses the same part | None | None | Note, two lines |
| **Vega & Vinnie's title** | None | The art, OC mark, address, name 34, bar, status, percent, "simulated" note | None | The rule that hides the note sideways (`venueTitle.css:26`) | Note, two lines |
| **Photo mode** | Share photo | Back, the untouched picture, `seg` Orbit, Pan, distance `slider`, `seg` Original, Sunset, Noir | None | None | One line |
| **Pursuit's intro; Crew Arrival** | None | "Tap to skip"; "Crew Arrival · Watch", then "Skip animation" (`crew.ts:18, 57`) | None | None | One line |
| **Ad prompts**, app only | Watch ad | Title 22, its three terms; "No thanks" beside it, as large. Tracking prompt: Continue. No ad: See results | None | None | Three lines |
| **Small cards**: Retro Low notice, Graphics reset, errors, graphics check, device test | Their one button; the check's says "Skip check" | Title 22, words as they are | None | None | Three lines |
| **On foot**: Paused, Order (Diamond Boulevard); Settings, Tonight, Order and the other sheets (Vega & Vinnie's) | As today | Layouts stay; Vega & Vinnie's settings follow the owner's picture of 2026-12-08. Colours, faces, corners and buttons become B's | None | None | As today |

### 3c. Words that must stay on the screen

| Words | Where | From |
|---|---|---|
| "A crash ends the run. Your Fastest Minute is your best 60 s average speed." | Race's rule row, Pursuit | Shortens `settings.ts:267` |
| "vs the computer · 90 s. The Robber banks cash while moving; the Cop takes the bag with a touch." | Race's rule row, Cops & Robbers | Shortens that branch's `#tag-line` |
| Exact odds, each item's share | Cases; its review | `Rewards.tsx:122-124` |
| Counters: Epic 0/8, Ultra 0/24, Tempesta 0/4 | Cases; its review | `Rewards.tsx:44-102, 109-120` |
| Most it can take | Tempesta card, both guarantee rows, the review | As the counters |
| Real-money cost, "150 gems · ≈$1.50" | Every gem price | `Rewards.tsx:26` |
| 13+, a parent or guardian under 18; paid cases US only, off in Belgium | The Store's ages line; under the case buttons; every review | `Store.tsx:390`, `Rewards.tsx:298, 311, 424` |
| "End a manual Free Drive after a full active mile with no crash or wrong-way driving." | All ten goals | `Rewards.tsx:378` |
| Chad pack 18+ | Its Store row, Driver, its car in the Garage | `App.tsx:1531` |
| Test mode, nothing charged | Under the Rewards title; the Store's first line; under every price | `Store.tsx:128-134, 170` |
| "Free by driving: 400 active miles and a 4:00 Heat 5 chase" | Both hypercar cards in the Store | `owner-refs/briefs/founder-200-2026-12-21.md` |
| "200 made"; the number left only when the store is live and its server answers | The Founder Edition's card and page | The same brief |
| "Founder extras until March 31, 2027" | The Founders package only. No date on any car or on Founders' Road: "Yes remove the closing date" | `Store.tsx:235`; check 9987 |
| Map credit | World Map, under the title; Settings > Credits | `WorldMap.tsx:253` |
| "Simulated" | Pause clock, Credits, venue title, passports | `Settings.tsx`, `progress.tsx:151` |
| "Local leaderboard · this device only" | Results | Check 1742 |

### 3d. What each build changes

The tables above describe the web test build.

| Build | Differences |
|---|---|
| Owner's test build | Every car says "Use this car". Chip "Owner mode · test build" by the Garage title. The private build's Collection has four looks (`CollectionStage.tsx:21-22`): Rolling road shows on OC Monarch and OC Halo only |
| Public web build | Sells nothing: "Coming soon" in place of every Buy, no test tags, no TEST switches, no "Or get it in the Store". Cases open free only; "Case purchases coming soon." No Testing row (`ownerAllowed()`) |
| Website | The public build, with Privacy and Support under Feedback, 44 px each |
| Live build | "Secure checkout" for the test line; Stripe's page takes the card; no Testing row |
| iPhone app | No Online and no Loop Lab; Free Drive's rule row says "No timer. Drive anywhere." Coming-soon items and their cars stay hidden (`platform.ts:21`). Apple's prices and sheet; `#store-restore` on the Store. Gems, Pass and cases sell only with Apple's wallet (`Rewards.tsx:155`), else as on the public build |

## 4. Components

**The kit, as it stands,** with nine corrections:

| In the study | In the game |
|---|---|
| Mode titles 20 px | 17 px; 20 is not one of the seven sizes |
| Portrait and round buttons 40 px | 44 px to touch; the portrait 44 drawn |
| Words read through the tab bar | Pages fade out 24 px above it |
| Every card blurs what is behind it | Solid cards on plain pages |
| Locked cars at half light | Full light; the lock line and the missing ring say it |
| Grey words, 56 % white | 70 % at any size under 17 px |
| The fifth Rewards pill runs off the screen | A fixed `seg`, each part as wide as its word; Wardrobe too |
| "Founders' Road" wraps under a car's picture | Lock lines stay on one line |
| Neon on any fill | Sliders and ticks plain cyan; a sheet's top edge a white hairline |

| Part | Size | States | In look B |
|---|---|---|---|
| `screen`, `stack` | Sides 20, gaps 16 or 10 | | #030308, two blooms, 28 px grid |
| `topbar`, `iconbtn`, `avatar` | 52 px; 44 to touch | pressed, focus | Dark glass; the portrait's ring in your colour |
| `back`, `pill` | 44 px | pressed, focus | Cyan words; glass with the shield |
| `card`, `.hero`, `.flush` | Radius 16, padding 18 | | Edge light at 45 %; full, with a status light, on the one hero |
| `btn` primary, secondary, text | 56, 48, 44 px | pressed, busy, disabled at 40 % with its reason beside it | Gradient with dark words; hairline; cyan words |
| `seg` | 50 px, 44 inside | selected, disabled | Cyan tint and ring |
| `row` | 56 px or more | pressed, picked, disabled | Hairlines, inside one `card flush` |
| `stats`, `meter`, `steps` | Numbers 28; bars 6 px | none, part, done, next | Gradient fill; green when done |
| `chip`, `chip gem` | 24 px; gem 44 to touch | good, line | Quiet glass |
| `cars`, `modes` | Picture 110 x 74; card 16:11 | picked, locked | Neon ring |
| `tabbar`, rail | 64 px high; 68 px wide | current, unread dot on More | Gradient icon with a light under it |
| `fr` | Compact, full | open, earned | Two rings, the car's own picture; its two `.pg-bar`s stay for screen readers (9978 reads one). The compact card says "Heat 5 chase"; the full one "Heat 5 chase, in one Pursuit run" |

**Missing parts:**

| Part | Size | States | In look B |
|---|---|---|---|
| Sheet | Phone: full width, 24 px short of the top, radius 20. Wide: 560 px, centred. Head 52 px, title 17, Done | open, busy | Page colour at 96 %, the page behind at 40 % |
| List with a search | Field stays under the title; rows 56; group names 12 | typing, no match | "No exit called X" |
| Slider | Bar 6, knob 24, touch 44, value at the right | focus, disabled | Cyan fill, white knob |
| Switch | 52 x 32; the whole row is the target | on, off, disabled | On: cyan. Off: grey glass |
| Stepper | ‹ value ›, 44 each | at an end | The Garage's 05 / 06 |
| Text field | 50 px, words 17 (under 16 an iPhone zooms the page) | focus, error under it | Cyan ring in use, red when wrong |
| Tick box | 24, row 44 | on, off | Cyan tick |
| Tile, swatch | Two across, 4:3 picture; 44 px circle | picked, locked | The neon ring of `cars` |
| Toast | 52 px, words 15; today's queue and places | info, good, bad | Solid dark, a 3 px light in its colour |
| Empty state | Icon 24, line 17, line 13, one quiet button | | "No messages yet." |
| Result card | 420 px at most; one number 34 | win, loss, new best | Edge light; the number glows |
| Stage | Canvas 16:9 (6196 measures it); upright for people | still, live, locked, moving | The plaza behind the car; "Skip animation" or "Replay", 44 px |
| Pinned button | `btn primary` over the tab bar | | Dark fade behind |

## 5. Motion and sound

One transition, 180 ms, ease-out: a fade with a 16 px slide. Going in slides from the right, back from the left, sheets from below; tabs only fade. It replaces the 260 ms cross-fade (`App.tsx:175, 1178`).

On press a button shrinks to 98 % in 80 ms and its light gathers under it: the wide glow fades to half as a tighter, brighter one fades in. Both are drawn ahead, so only opacity changes. It opens again over 160 ms. Meters move only when their number changes.

Your car answers when you pick it: its tail lights rise and fall once, and power, 0-60 and top speed roll to their new numbers in 180 ms.

Two show moments stay: a case opening (0.84 s, `rewards.css:53`) and the garage stages.

No tap sounds. The menu keeps its music (`Game.ts:360`). Start plays one 0.2 s rising tone made in code, at the Music volume, as the music fades (`Game.ts:1246`), with a light buzz in the app (`platform.ts:46`; its plugin is still to be added).

Reduced motion: no slide, shrink, stage move or tail lights. Pages fade in 100 ms and numbers change at once.

## 6. The backdrop

Race puts your own car on a live neon street. The Garage hangs a picture of the neon plaza behind its live car. Every other page is the plain dark page.

| | Today's freeway | Street behind Race | Plaza behind the Garage's car |
|---|---|---|---|
| Your car and paint | Yes | Yes | Yes |
| Graphics memory, Retro Low | 102 MB, peak 115.2 | 97.1 MB on Lincoln at night | About 3.7 MB on top of the stage |
| Graphics memory, Ultra | Not measured | 229.5 MB in the budget test, 286.9 in the picture script | The same 3.7 MB |
| Draw calls, triangles, Retro Low | 404, 563k (`ios-app/PERF.md:39`) | 174, 281k | One call more |
| Drawn | Every frame | On a phone, 30 a second at most | Only while it moves (`reveal.ts:14`) |

Memory and street numbers are neon pass 3's, from `control/gfx/anaheim-neon3/` on `claude/anaheim-neon3-2026-12-21` (`README.md:130-132`, `final/final-phone-stats.json`): models at 393 x 852, three pixels a point.

**The street** (phase 1). Night for every car. Each car keeps its own weather (`cars.ts:38-51`), and the Rossini GT's becomes rain, as in the picture he picked. The car is parked and no other car drives: one would stop behind yours and fill the picture. One camera, no cuts: the picked picture's rear view, moved with `camera.setViewOffset` so the car sits 62 % across and 58 % down the hero, clear of the words. Night frames show the paint almost black, so raise the car's reflections for the menu; a new light would rebuild every shader. Reduced motion holds one frame.

**The plaza** (phase 2). Shoot a 1280 x 720 picture of the plaza (x -7910, z -9560: `control/gfx/banners-2026-12-21/capture.mjs:36`) through the stage's own lens (`reveal.ts:102-111`), with no car in it. Hang it behind the car in `reveal.ts`; hide the strip lights and the turntable, so the car stands on the wet floor as in the picked picture. The strips' reflections stay in the paint. Prism garage lighting keeps its violet strips, because it shows nowhere else (`Game.ts:1656`). The Founder Edition keeps its ring of light, and in its reveal the plaza comes up where the room's lights do (`reveal.ts:245`).

**Two pictures a car.** The Garage swipes plaza pictures. Race's strip and the Founders' Road card keep the dark room, as in the pictures he picked. The cost: eight more shipped files, 0.4 MB, and one more drawing of a repainted car from the stage already built for it.

**Memory.** The cap is 350 MB on the peak (`tests/anaheim-budget.mjs:107, 112`). Covering a scene stops its drawing and frees nothing (`Game.ts:3317-3320, 3393-3404`), so the Garage's stage stands on top of the street. Phase 1 measures that peak on Ultra at phone size. Over 325 MB, the Garage frees the street, and Race builds it again.

## 7. Phones

Race's hero takes what the controls leave: `min(300px + top inset, window − bottom inset − 98px − controls)`. The 98 is the tab bar's 74 and the 24 px fade. The controls are 408 px; with under 750 px between the insets they are compact, 354 px: gaps 12, car pictures 64, modes 88. If the hero would fall under 190 px, it stays 190 and Start is pinned.

| Window | Insets | Race | Start ends at | Fade or edge at |
|---|---|---|---|---|
| 390 x 844 | none | Hero 300 | 708 | 746 |
| 393 x 852 | 59 top, 34 bottom | Hero 312, 59 of it under the notch | 720 | 720 |
| 390 x 715, the claude.ai app | 34 bottom | Compact, hero 229 | 583 | 583 |
| 375 x 667 | none | Compact, hero 215 | 569 | 569 |
| 844 x 390 | 21 bottom | Rail; hero 46 %, controls 54 %; pictures 58, modes 2:1, gaps 12 | 353 | 369 |
| 667 x 375 | none | The same | 329 | 375 |
| 1280 x 720 | none | Rail; controls 480 at most, the hero takes the rest | 405 | 720 |

The first row is measured from the study's picture; the others add up the parts.

- **Safe areas.** The hero runs under the notch; no word or control does. Rail, pinned button and sheets add their inset (`tests/safe-areas.mjs`).
- **Large text.** Sizes are in rem and rows grow. At 125 % nothing is cut; Race may scroll, with Start pinned.
- **Targets** 44 px. **Contrast** 4.5:1, measured from pictures. **More contrast** (`prefers-contrast: more`): words full white, cards solid.
- **Reduced transparency,** or no blur support: solid #0b0d18.
- **Blur** only where something moves behind: the tab bar on Race, the buttons on the hero, the pause panel.

| 34 | 28 | 22 | 17 | 15 | 13 | 12 |
|---|---|---|---|---|---|---|
| Page titles; Race's car name; a result's one number | Car and driver names, `stats` numbers | Card titles | Rows, mode titles, main button | Body, segments, values | Notes, sub lines | Eyebrows, chips, tab labels, legal lines |

Today `styles.css` sets text 414 times in 39 sizes, 107 of them under 12 px.

## 8. Build phases

Each phase ships alone. Phase 1 puts one look on everything: the new shell, the street and Race, plus a skin that gives every page not yet rebuilt B's colours, faces and corners and the 12 px floor. Later phases rebuild layouts.

**Order.** Phase 1 starts when HD cars (`claude/menu-cars-hd-2026-12-21`) and neon pass 3 are merged. Cops & Robbers, Founder Fire and the 200 Founder Editions merge before it starts or after it ships, never during: they edit the same lines of `App.tsx`. Phase 3 needs the 200 editions, which ship with Founder Fire and the emblem. Phase 4 needs the chat glass.

| | Phase 1: shell, street, Race | Phase 2: the Garage | Phase 3: Driver and Rewards | Phase 4: places and the drive |
|---|---|---|---|---|
| New files | `src/ui/menu/`: `kit.css`, `skin.css`, `nav.ts`, `words.ts`, `Shell`, `parts`, `icons`, `Home`, `More`, `Driver` | `menu/Garage.tsx`, the plaza picture, eight car pictures (the HD build's `tools/car-pictures.mjs`) | `menu/Item.tsx` | none |
| Files changed | `App.tsx`, `Game.ts`, `cars.ts`, `Settings.tsx`, `styles.css`, `main.tsx`, `Rewards.tsx` and `Store.tsx` (frames), `returnRoute.ts`, font scripts, `ios-app/fonts/` | `reveal.ts`, `Game.ts` (pictures), `App.tsx:1409-1783`, `CollectionStage.tsx`, `atelier.css` | `CastPicker`, `Wardrobe`, `ShowcasePanel`, `DriverCard`, `FinishPreview`, `BestsCard`, `progress`, `Rewards`, `Store`, their CSS | `WorldMap`, `Homes`, `Messages`, `Club`, `Account`, `Activities`, `App.tsx` (start, Go to, pause, results, park), `PhotoMode`, `RadialMenu`, `RadioCard`, `crew.ts`, `AdLayer`, `venueTitle.css`, `notices.css`, both on-foot pages. `skin.css` and the old menu CSS go |
| Pictures | Race with two and three modes, on Retro Low and Ultra; More; Settings and each section; Driver; five Rewards segments; then every other audit screen once in the skin | Its segments with an owned, a miles-locked and a case-locked car, and the locked OC Hypercar | Every page it rebuilds; Cases and Store top to foot; a review, a refusal, a receipt | Every page and panel it rebuilds |

Pictures are taken at 390 x 844, 375 x 667, 844 x 390 and 1280 x 720; Race also at 390 x 715; Race, Cases and Settings again at 125 % text.

### Phase 1, step by step

| Step | Do this | Where |
|---|---|---|
| 1. Free the HUD | Seven rules style the menus' `.btn` and `.seg button` together with the HUD's `.tbtn`. Give `.tbtn` its own copy, same values | `styles.css:226, 312, 313, 318, 319, 322, 325` |
| 2. Fence the old CSS | Old class names stay on new elements as test hooks; their old look must not follow. Add `:where(.old, .old *)` to the element each old menu rule styles, before any `::before`. It adds no weight. Not at the start of the rule: 43 lines begin at `:root[data-…]` and 20 hold `.overlay.menu[data-panel=…]`. Put `class="old"` on every page not yet rebuilt, pause, results and the cards over the drive included | `styles.css` |
| 3. Add the kit | `kit.css` is the study's file with `nx-` names (its own names already mean other things: `styles.css:312-330, 548-551, 604, 646, 884, 924`), section 4's corrections and rem sizes. There is no look switch: `<html data-look>` is already the graphics choice (`App.tsx:630`). Import after `styles.css`, before the three HUD files | `main.tsx:5-10` |
| 4. Add the skin | On `.old`, re-point the old tokens: `--skew` 0; `--f-display` and `--f-title` to Chakra Petch; `--f-ui`, `--f-text` and `--f-mono` to Inter; colours and corners to B's. Then the 12 px floor. Fourteen component files set their own colours and small text: `activities`, `club`, `founders`, `notices`, `photo`, `progress`, `pursuitResult`, `wardrobe`, `atelier`, `cloud`, `profilePanel`, `ranks`, `rewards`, `showcase`. Re-colour them in `skin.css`, not in the files; its rules begin with `.old`, so they win in any order. Keep `--ink: #f6fbff` on `.themed`: 7364 reads it | `styles.css:84-150, 443-456` |
| 5. Fonts | Inter, 48 KB, and its licence from the study's `fonts/`. Both scripts take only files named by weight (one also counts twelve): teach them one variable file. A line in Credits | `ios-app/fonts/`, `scripts/single-file.mjs:79-87`, `scripts/build-site.mjs:58-64` |
| 6. Navigation | The trail, history entries, focus and Escape; Enter still starts from Race. `window.__menu.go(id)` opens a page; `window.__menu.leave()` presses the page's own way out, old or new | `App.tsx:88, 309-349, 577-601` |
| 7. Shell | Top bar, five tabs, rail. Both hidden in a drive. Keep `.overlay.menu`, `.sheet`, `.sheet-body`, `.sheet-scroll`, `.mp-bar`, `.mp-tabs`, `.mp-who` | `App.tsx:989-1037`, `styles.css:721-743` |
| 8. Race | As in 3a and 7. Keep, nested as now: `.mp-loc`, `.mp-hero .mp-carline b`, `#run-brief`, `.mp-car[data-car]`, `.mp-modes > .modes > .mode-cell > [role="radio"]`, `.mode-text b`, `.mode-text > span`, `.mp-modes > .mp-net .net`, `.heat-one` and the switch's `small` (both for screen readers only), `#mode-line`, `.mp-go .btn.go`, `.mp-slot[data-slot="road-points"]` with today's `data-pg` marks, its `open-goals` button over the whole card; once merged, `.modes > .tag-cell > [role="radio"]` and `#tag-line` | `App.tsx:777-861, 1376-1406` |
| 9. Driver and More | Driver shows today's character picker, then its five rows. Founders' Road opens today's Goals and passport whole; Best scores, My card and Stats open today's Bests, Showcase and Profile body. Messages, The 405 mile and Account open from More. A shared card's link still opens over Race. Old Done and Back rows go | `App.tsx:492-505, 734-760, 863-876, 1785-1842` |
| 10. Rewards | Five segments over today's contents; Store shows the Store, then the wallet. The `‹ Store` header and the Wallet tab go. Back from Stripe or a sign-in link, the app still opens on the Store. Notices wait on every segment that shows a price and on every review | `Rewards.tsx:359-488`, `returnRoute.ts:2`, `App.tsx:217, 347-349` |
| 11. Settings | The sheet, one section at a time, Feedback with its new box. Keep `#set-…`, `.sgroup` and every control's label. The menu is always dark; a saved theme stays saved, unused | `Settings.tsx`, `App.tsx:631-644, 722-733` |
| 12. The street | `startAttract` calls `enterCity` with x -7716, z -12917, heading 1.85 (`control/gfx/anaheim-neon2/scripts/shoot.mjs:20`) in place of lines 1210-1215. Not for a direct link or the device test: they keep the freeway. Each menu step runs `stepStreets` with no traffic and holds the car still, as a parked car is (3652-3656); no autopilot (3252) | `Game.ts:464, 1198, 3637, 3649` |
| 13. Its camera and sky | One shot in place of `SHOTS`, with the view offset; clear the offset when a drive starts. On the menu the hour is always night, whatever Settings > World says; weather as now, with the Rossini GT's set to rain. Raise the parked car's reflections (`envMapIntensity`) and put them back at Start | `Game.ts:114-119, 1611-1617, 4221-4239`, `cars.ts:38` |
| 14. Its pace | On a phone draw no frame within 1/30 s of the last, except in the graphics check and on covered pages. While that holds, `adapt()` restarts the governor and returns before it records (2686); otherwise a good phone is judged slow and loses quality | `Game.ts:3229, 2682-2692` |
| 15. Covering | Every page but Race calls `setCovered(true)`, at any width. The graphics check uncovers the scene while it runs | `App.tsx:271, 466-480` |
| 16. Coming back | `quitToMenu` has no loading screen, so Race shows at once and the street fades in with its first frame. At boot the loading screen waits for it, as it does for the car pictures | `Game.ts:1479`, `App.tsx:439-458` |

**Checks.** Run only the groups these belong to; the whole suite runs before a release.

| Phase 1 | |
|---|---|
| Demands that change | 689 and 6133: no Store tile; the keys line stays in Driving. 1386: the portrait opens Driver. 2467: the word Race on the rail; no 01 and 02. 2860: "No timer. Drive anywhere."; no light half. 3033, 8277: rows on a sheet; the report under "Details we add". 3055, 3110, 6087: dark only. 6119: Settings is a sheet over the page it opened from. 6141: the level is on Driver. `public-build`, `app-build`, `site`, `device-test`: Settings' rows. `ultra-preview`, `ultra-storeflow`, `ultra-rewards`: the segments' names |
| Steps only | The helpers at 131-175 change once and carry every check that uses them. Then every press of Done, Back, More, `.dock` or the bar's Garage that opens or leaves a page: 1355, 2486, 2504, 2528, 3140, 4242, 4457, 4617, 4683, 6154, 6196, 7364, 7757, 7870, 8183, 8198, 8221, 8319, 8354, 8521, 8690, 8822, 8887, 8935, 8973, 9076, 9198, 9505, 9528, 9996, 10028, 10168, 10219, 10427, 10712, 10730, 10743, 10879, 11402, 11449, 11469; groups cast and cast-pack; `safe-area-tour`, `social`, `showcase`, `cloud-panel`, `club-browser`, `club-pilot`, `club-signed-browser`, `drive-journeys`, `store-screenshots`. 8815 and 9090 press the checkout's own Done and stay |
| Lost their freeway | 10487 counts the freeway's lamps: start a Free Drive on I-405 North first. `anaheim`, `anaheim-entries`, `anaheim-visibility`: `g.leaveCity()` after `g.attract=false` |
| Must pass untouched | 1842, 2827, 6063, 6067, 7310, 7680, 7704, 8162, 9978, 10416, 10858; the "menu cars" checks and `menu-cars-hd`; the Cops & Robbers menu check, once merged; `phone-budget`, `anaheim-budget`, `anaheim-overlap-budget`, `frame-pacing`, `transitions`, `anaheim-park`, `anaheim-pursuit`, `venue-direct`, `vv-title`, `notices`, `pursuit-result`, `wardrobe-stage`, `cases-13`, `tempesta-cases` |

| Phase | Demands that change | Steps only | Must pass untouched |
|---|---|---|---|
| 2 | 4242, 4321, 4457, 4683, 10028, 10168: "Drive" is "Use this car". 4537, 11430: "Vehicles" is "Cars". 4457, 6154: the character card is a row; the OC Hypercar's chip. 9058: a tap shows a finish, its button opens the Store. 11413: the Rovente's words are in Car details | 11430, 11449: so is its TEST switch. `ultra-garage-frames`, `ultra-rewards` (`.oc-studio-go`, `.oc-studio-bar`) | 4617, 6196, 7680, 8183, 8198, 9097, 9117, 11469. "Paint & Wheels" stays the segment's accessible name: ten checks and `ultra-garage-frames` press it. "menu cars", `menu-cars-hd` (new pictures), `anaheim-budget`, `frame-pacing` |
| 3 | 8521: "Open a case · Free". 8690, 8728, 8973, 11402: details move to the item's page (the 200 build changes 8690 and 8728 first). 9996: goals in Rewards, passports behind rows. 10951, 11187, 11204, 11261, `wardrobe-stage`, `wardrobe-menu`: a tap puts it on. `ultra-rewards`: 30 level rows, not 31. `showcase`, `social`: My card is one page | 8822, 8887, 8935, 9076, 9198, 9210, 10219; `app-build`, `public-build`, `site`, `ultra-preview`, `ultra-storeflow`, `cloud-panel` | 2504, 8511, 8644, 8671, 8756, 8779, 8798, 8852, 8872, 9026, 9058, 10936, 11021, 11039, 11231; `cases-13`, `tempesta-cases`, `tempesta-server`, `ultra-ledger`, `wardrobe-wallet`, `founder-extras` |
| 4 | 8221: a home's buttons sit in its sheet. `social`: no Diamond Boulevard button | 7149, 8244; `club-browser`, `club-pilot`, `club-signed-browser` | 1742, 2937, 7161, 7310, 7364, 7812, 7870, 8277, 8319, 9505, 9528, 9877; `pursuit-result`, `notices`, `vv-title`, `anaheim-park`, `anaheim-pursuit`, `venue-direct`, `cops-robbers` with its pause and menu checks, `onfoot`, `onfoot-talkwalk`, `sportsbar`, `vv-hud` |

**New checks, all in phase 1**

| File | What it proves |
|---|---|
| `tests/menu-map.mjs` | Every id opens once, in the taps promised (`collection` joins in phase 2, `item` in phase 3). Each page has a way back, and it lands where section 2 says, also from a shortcut and by the browser's back. No tab bar in a drive |
| `tests/menu-look.mjs` | At the four sizes, on each rebuilt page: only the seven sizes, targets, contrast, one glowing button, the word budget, 3c's words visible, the whole main button in view on load, nothing under an inset, no sideways scroll |
| `tests/menu-scene.mjs` | On a phone page at most 30 drawings a second. 20 s on Race on Ultra leave the governor at level 0 and `tsu.display` as it was. A covered page draws no street. A direct link and the device test build none |

`menu-look.mjs` starts from the audit's `audit.mjs` and `analyse.py`, kept in `control/ui/menu-audit-2026-12-21/`.

**Phase 1 is done** when its checks pass, its pictures are in `control/ui/menus-neon-1/`, and `PROJECT_OC_PROGRESS.md` holds these numbers before and after: boot, Start on the default freeway, the return to the menu, and the peak memory of Race on Retro Low, Race on Ultra and the Garage over the street on Ultra.

## 9. Risks and questions for the owner

**Risks**

1. **Start may take longer.** Today's menu freeway is the default start's own spot (`settings.ts:299`, `Game.ts:1211`), so Start finds it half built. If the default start grows by over a second, build its road while Race sits idle: freeway and streets together peak at 266.6 MB on Ultra by day (neon pass 3, `README.md:131`).
2. **Fencing the old CSS is the largest piece of phase 1** and can break a page nobody looks at. The skin's pictures of every audit screen are its proof.
3. **The Store's terms are a draft** for the owner's lawyer (`Store.tsx:395`). This plan moves them and changes one line (question 2).

**Questions**

Phase 1 needs answers to 1, 3 and 6. Without them it builds the recommendations, which can be undone until phase 4 removes the old CSS. Phase 3 needs 2 and 4.

1. **Retire the Light menu theme?** Look B is one dark look. I recommend yes. A saved choice stays saved, in case Light returns.
2. **Correct one line in the Store terms?** It says "No loot boxes and no premium currency" (`Store.tsx:389`), untrue since gems and cases came on 2026-12-16. I recommend: "Ultra Gems are the one premium currency. After Hours Cases are random: their exact odds and guarantees show before you buy or open one."
3. **One set of neon colours for every car?** On 2026-10-21 he asked for every car to bring its own atmosphere, and it still tints the results, the Store and the map. I recommend yes: neon in every menu, and each car keeps its own weather behind Race. The driving HUD stays as it is.
4. **Which card leads the Store with the glowing button?** His order of 2026-11-16 is the Chad pack, the Founders package, then the hypercar. I recommend the Founder Edition, the OC Hypercar, the Founders package, then the Chad pack as a row, because it can't be bought yet.
5. **Where should feedback go?** The game sends nothing, and its text says "send it to us wherever you got the game". I recommend one email address, opened by Share. Until he gives one, Share and Copy work as today.
6. **The plainer names?** Goals for Tonight, Looks for Projects, My card for Showcase, Homes for Lifestyle, The 405 mile for Club. I recommend yes: "Tonight" is also Vega & Vinnie's own sheet, and "Club" is also a subscription. One file changes if he says no.

## Reviewed and rejected

- **Start the drive when you tap an exit:** an exit is a choice, and Start stays the one press that begins the drive; the row's tick says so.
- **Take the Driver row out of the Garage:** it is in the Garage picture the owner picked.
- **"Saved on this phone":** the game also runs on computers, so "this device" is the true word.
- **Spell out "Heat 5 chase" on the small Founders' Road card:** the picked picture has the short label; the full card spells it out.
