# Main menu: the owner's new style (brief, 2026-12-09)

Owner: "Apply these as the new styles". Refs: `owner-refs/images/menu-style-2026-12-09/menu-pursuit-selected.png`
(Pursuit chosen) and `menu-free-drive-selected.png` (Free Drive chosen). Decision entry in `owner-refs/DECISIONS.md`.
These are mockups (AI-drawn): match the layout, type, shapes, colours and states, not the painted pixels.

## Build (the Race tab of the main menu, src/ui/App.tsx + styles.css; phone first, 390x844, then desktop)
1. Header: the existing OC ULTRA logo top left; a settings gear and a profile button top right (the profile button
   is the character: Tyrone's portrait by default, opens the character picker; owner asked earlier today that the
   character icon "pop up"). Keep any existing theme/menu buttons reachable (fold into the gear if needed).
2. Route chip under the header: an interstate shield with the route number and the start name ("I-405 NORTH ›");
   tap opens the existing start picker. Draw the shield ourselves (SVG), generic.
3. Hero: keep the live 3D menu scene behind (the chosen car from behind on the freeway; night look if the scene
   allows, but the scene is the game's real render, not a painted image). Over it, the chosen car's display name
   very large, italic, heavy (display font), left aligned. Drop the "Any interchange. Your own pace." tagline.
4. Car strip: three (or however many unlocked/shown) cars side by side, each a car image with its name under it in
   italic; slashes between; the chosen one gets a check and an ice-blue underline. Reuse the existing car card
   renders/thumbnails. Locked behaviour as today.
5. Modes: two slanted parallelogram cards, icon + italic name (Free Drive road icon; Pursuit badge icon). Unselected:
   dim glass. Free Drive selected: brighter text, ice-blue glowing top edge. Pursuit selected: red-to-blue glowing
   border, a soft police light-bar glow, a check top right. Pursuit heat choice stays reachable as today.
6. Offline | Online segmented switch centred under the modes (it now applies to both modes visually; keep today's
   rules for what Online does in each mode; Online stays honest, multiplayer is roadmap).
7. Start: a slanted brushed-metal bar, italic heavy text with a ›. Free Drive: "START RUN" with two ice-blue stripes
   at the left. Pursuit: "START PURSUIT" with red and blue stripes.
8. Bottom tabs Race / Garage / Bests as today, matched to the refs (icon over label, ice underline on the active one).

Rules: our own brands only; reduced-motion, focus states, 44 px targets, 4.5:1 text. Light theme should still work.

## Proof
- Shots at 390x844 (DPR 2, both modes selected) and 1440x900, side by side with the refs; save to tests/out/menu-style/.
- `npm run build && npm test -- --only=<the menu groups>` (find them in tests/regression.mjs: menu, phone, cast, the
  car picker); update selectors that encode the old menu and say which.
- Log in PROJECT_OC_PROGRESS.md and PROJECT_OC_HANDOFF.md. Commit and push. Don't publish.
