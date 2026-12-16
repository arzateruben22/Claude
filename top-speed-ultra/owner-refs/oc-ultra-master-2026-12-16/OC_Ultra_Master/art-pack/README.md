# OC Ultra | After Hours

The four design boards in previews show the intended look on a dark surface. Use the individual assets for game UI. The balance, progress, badges and controls shown on the boards are examples. No gameplay, purchases, probabilities or changes to the game project are included.

## Art and layout

- **Cases** — Both 1536 × 1024 source renders have alpha. Treat the open and closed cases as independent stills. Their scale and hinge positions vary. For an actual opening animation, use an articulated 3D model or a purpose-built sequence.
- **Currency** — The ice-blue diamond represents Ultra Gems. The round violet star token represents earned Style Credits. The bundle signifies a gem pack. Its visible count is decorative. Display quantity and localized price separately.
- **Collection** — A neutral back keeps the reward hidden until the reveal. The four faces use a word, color and one to four metallic slashes to indicate cosmetic rarity. Rank badges use the same slash count. These are separate from the two slashes that identify the gem currency.
- **Showroom** — The reveal illustration is a composition reference. The illustrated card and case are part of this still. Use its lighting as a guide for an interactive scene.
- **Meters** — The values demonstrate independent progress counters. The Epic and Ultra bars count consecutive misses toward the corresponding guarantee. At 14 Ultra misses, the demo is already in the boosted odds range. Display any odds from the actual authoritative game rules.

| Tier | Example | Accent | Slashes |
|---|---|---|---:|
| Common | Coastal plate frame | Silver #E0EAF4 | 1 |
| Rare | Pacific Tide underglow | Blue #77C4FF | 2 |
| Epic | Prism garage lighting | Violet #D7AFFF | 3 |
| Ultra | Aurora animated wrap | Iridescent ice #96FFF4 | 4 |

## For a later Claude Code session

Extract this folder locally alongside the economy brief. Use manifest.json to map individual assets. Do not import previews as controls. Follow the game's current UI stack and reuse its type system. Avoid shipping the entire source pack in the startup bundle.

- The finished cards under cards are self-contained SVGs and 2× PNG exports. IDs on each SVG use the prefix oc-{tier}- followed by art, rarity, title or category. Namespace IDs per instance when repeating inline SVGs. Use the matching files in frames for a transparent art window and no text. Put a square image behind the window at x 20, y 100, width 560, height 560 in the 600 × 864 viewBox. Provide live text in the header and footer. Use the finished card as the placement guide.
- For a live meter, take the corresponding SVG in meters. Set the integer text on ocu-{stem}-value, aria-valuenow on the root and the width of ocu-{stem}-fill to 684 multiplied by the current value divided by its maximum. Clamp to the track. Use integer counts for segmented tracks. The label is ocu-{stem}-label. Handle a completed tier as an earned outcome according to the economy rules. The PNG sample already contains the demonstration values.
- Preview UI is a static artistic proposal. Retain earned-only cases, a separate gem store and guaranteed item choice for Style Credit redemptions. Keep the rendering independent of reward selection. The economy brief and game state govern all values.
- The notes folder contains the art prompts for future variants. Review final assets at actual phone and controller sizes before integrating.
