# Design: Halftone Dark

Dark only. Warm near-black surfaces, bone-white type, one coral accent, a halftone dot texture, and the 45 lb plate as
the motif. It should feel like a well-lit gym at night: calm, confident, a little industrial. Tokens live in
`css/style-kit.css` (don't fork it; add to `css/spotme.css`). Colours are HSL triplets used as `hsl(var(--x) / alpha)`.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--background` | #0e0d0c | page |
| `--card` | #161413 | raised panels |
| `--muted` | #201f1d | wells, hover |
| `--border` / `--input` | #2f2c27 / #45413a | hairlines / field borders |
| `--foreground` | #eae5dc | text |
| `--muted-foreground` | #a7a095 | secondary text |
| `--brand` | #f3573f coral | the one primary action, PRs, live/asking states, focus ring |
| `--ok` / `--warn` | #60be8f / #f0b44c | verified, online / at the gym, cautions |
| Levels | green / yellow / blue / red | bumper plates: Beginner, Intermediate, Advanced, Elite (`.dot.<level>`, `.lv-<level>`) |
| Fonts | Inter Tight (display), Inter (body), JetBrains Mono (labels, counters) | |
| Radii | 12 fields · 16 cards · 24 panels · pill | |

## Principles

1. **One primary action per screen**, in coral (Log workout in the header is the global one). Everything else is secondary
   (outlined) or a text link.
2. **Compact lists.** Rows show who, what, where, when, and the action. Details open on tap. Paginate (5 feed cards, 6
   partner rows) with "Show more".
3. **Never cut off names or gyms.** Let them wrap. Clamp only free text (notes) to one line.
4. **Every control visibly does something** right where it was tapped (an inline panel or state change), not only a toast.
5. **Real data only.** Effects (the review wall, the PR helix) show real content; samples are labelled.
6. **Motion:** 150–250 ms for UI, ease-out, transforms/opacity only; signature motion (helix, wall, spotter pulse) is slow
   and calm. Everything respects `prefers-reduced-motion`.
7. **Phone first:** 320 / 390 / 1280 checks; 16 px inputs; 44 px targets; safe-area insets; bottom bar never covers content.
   On phones a page head is one short band (26 px title beside the plate; Partners adds gym + time side by side and
   Filters as one 44 px row), so content starts above the fold: two lifters at 390 × 664.
8. **Session times are the gym's clock.** "Today 6:00 PM" is today at the gym. A viewer on another clock gets the zone's
   short name after the time ("Today 6:00 PM PST") and nothing else changes. `whenLabel(date, min, now, s.tz, viewerTz)`.

## Components (where to find them)

`.card`, `.btn` (`-brand`, `-primary`, `-secondary`, `-ghost`, `-sm`), `.chip` (`aria-pressed`), `.seg` (segmented),
`.pill` (`-brand`, `-xs`), `.picker` (select or input with an icon), `.link-btn`, `.avatar` + `.dot.<level>`,
sheets (`<dialog class="sheet">`, sticky `.sheet-foot`), `#toast`, `.bottom-nav.bn-expand`, `.page-head` with the plate
(`.ph-plate`), the Feed's `.w-mini`, Partners' `.p-card` (its time line wraps between `.p-nb` parts), the status panel
`.st-panel`, the helix `.hx-*`, the review wall `.wall-*`, the stepper `.st`/`.st-dot`/`.st-line` (taken: don't reuse
these names).

## When the owner pastes a component (React/shadcn/Tailwind)

Find the idea that helps Spot Me, pick the spot where it serves a real task, rebuild it in vanilla JS + CSS with these
tokens, feed it real data, keep reduced-motion and keyboard support, and tell the owner where it went and what you left out.
