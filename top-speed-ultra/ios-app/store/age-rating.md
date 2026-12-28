# Age rating questionnaire: our answers and why (A12)

App Store Connect > the app > App Information > Age Rating. Apple computes the rating from the answers; it is not
chosen. Answers below are for **version 1 as the app build is today** (`npm run build:ios`): the Chad Pack hidden, no
chat, no web store. Apple revised the questionnaire and the age bands (4+, 9+, 13+, 16+, 18+) in 2025; the question
wording here follows the categories as we know them and **must be matched to the form as App Store Connect shows it on
the day** (it could not be opened from here). If an answer here does not fit a question as Apple words it, answer
from the facts in the "Why" column.

## The answers

| Question (Apple's category) | Answer | Why (what the game has, and where) |
| --- | --- | --- |
| Cartoon or fantasy violence | **None** | No fighting, no weapons, no injuries. |
| Realistic violence | **Infrequent / mild** | Cars crash into traffic and walls (no injuries, no people hurt, no blood: the car stops or the run ends). Pursuit is a police chase: police cars follow you and a "Busted" bar fills while a unit is close; at Heat 5 a SWAT barricade can close the far left lane, with officers behind shields, no firearms; touching it ends the run and hurts nobody; no arrest scene, no weapons, no shooting. If Apple's guidance treats car crashes with no injury as "none", pick None. |
| Prolonged graphic or sadistic realistic violence | **None** | |
| Guns or other weapons | **None** | No weapons anywhere. |
| Profanity or crude humour | **None** | The game's lines were written without swearing. (Not machine-checked; a final read of the on-foot venues' lines is worth doing: `src/onfoot/engine/sim/lines.ts`.) |
| Mature or suggestive themes | **None** | |
| Horror or fear themes | **None** | |
| Alcohol, tobacco or drug use or references | **Infrequent / mild** | Two on-foot venues are a taproom (Lot 57) and a sports bar (Vega & Vinnie's). Other guests hold pints and the venue menus name beers; the player's own menu is alcohol-free on purpose ("you drove here": `src/onfoot/lot57/items.ts`, a sign says "Driving tonight? Everything on the right is alcohol-free."). No tobacco, no drugs, no drunk driving. This is the answer most likely to raise the rating above the lowest band. |
| Sexual content or nudity | **None** | Characters are fully dressed, stylised blocky figures. |
| Medical or treatment information | **None** | |
| Simulated gambling | **None** | The bar's pool, darts and shuffleboard are friendly games: nothing is wagered, no stakes, no tokens (`src/onfoot/engine/sim/games.ts`: "Friendly games: nothing is wagered, ever."). |
| Contests | **None** | No prizes. Bests and boards are on the device only. |
| Loot boxes (paid random items) | **TODO (owner): this answer was "No" and is no longer true for a build that has After Hours Cases** | Since 2026-12-16 the game has After Hours Cases: random items, opened with Ultra Gems, which can be bought. In a build that shows them the honest answer is **Yes**, and Apple may raise the rating. "No" is right only for a build without them. |
| Unrestricted web access | **No** | The game has no browser. The few links (the credits' licences) open in Safari, outside the app. |
| User-generated content | **No** | The only thing a player types is their own driver name, shown on their own run cards on their own phone; nothing is shared. (Proximity chat is a test in owner mode only, which the app build cannot turn on, so it never loads.) |
| Messaging and chat | **No** | Same: no chat in the app build. |
| Advertising | **Yes** (from 2026-12-09; owner's rule in CLAUDE.md "Ads") | Freeway billboards in Free Drive (our own house ads today, labelled "Ad" / "Test ad") and an opt-in rewarded ad to continue a Pursuit run after the police stop you. One full-screen (interstitial) ad after every fifth finished run, on the results screen only (owner, 2026-12-23); today our own test ad. Ad requests set **max ad content rating Teen** (`src/ads/admob.ts` `maxAdContentRating: 'Teen'`), not child-directed. See "Ads and the rating" below. |
| In-app purchases | **Yes** (if any product ships in v1: see `products.md`) | Non-consumable cosmetics and one founder car. Apple asks this separately from the rating. |
| Parental controls / age assurance (if asked) | **No parental controls of our own; the store asks the player's birth month and year before any purchase and refuses under 13** | The age question is neutral and keeps only "13 or over" (`src/store/account.ts`). Under 18, the store asks for a parent's or guardian's yes. |

## The expected result, and what would change it

- With the answers above the deciding answer is the alcohol references (infrequent / mild). Under the old bands that
  gave 12+; under the 2025 bands we expect **13+**, or 9+ if Apple counts background references in a venue as
  milder. Apple computes it; we can't check it from here.
- **The Chad Pack (if it ever ships in the app):** the game sells it 18+ (the store's age box says "I'm 18 or over").
  Apple's rating is for the whole app, not one purchase, so either the app's content justifies 18+ (it doesn't:
  nothing in the pack is adult content as Apple defines it), or the 18+ rule is the store's own rule on top of the
  rating, kept by the age question. Decide with the owner before the pack ships (B5); it may also need a lawyer's word
  on why the pack is 18+ in the first place.
- **Ads and the rating (2026-12-09).** Apple's rating covers the app's own content; ads are answered as "Advertising:
  Yes" and must suit the rating. So: AdMob's max ad content rating **Teen (T)** in code, and in the AdMob console
  (Blocking controls > Sensitive categories) **block**: Gambling and betting (incl. social casino), Dating, Alcohol,
  Drugs and supplements, Sexual and reproductive health, Weight loss, Get-rich-quick, Religion, Politics, References to
  sex, Tobacco/vaping. **Decision on alcohol** (the brief asked): block alcohol ads even though Vega & Vinnie's is a
  bar in the game. Our own V&V house ad advertises the bar as "Sports Bar & Cantina · Patio · Games" and shows no
  drink; a paid alcohol ad to a 13+ audience is a different thing (in the US most alcohol ad codes require a mostly
  21+ audience, which a 13+ game can't promise). The owner can reverse it in the AdMob console; say so in DECISIONS.
  Rewarded ads also go through AdMob's general category review; keep "General categories" open.
- **The police chase** is the theme a reviewer is most likely to look at. Nothing in it rewards hurting anyone: you
  escape, you don't fight.
- Setting the rating higher than the answers give is possible in App Store Connect (an "age rating override"); not
  needed today.
