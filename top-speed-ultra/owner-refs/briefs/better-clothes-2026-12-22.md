# Better clothes, better with every rarity (2026-12-22)

The owner: "Also make better clothes and keep making them better depending on rarity".

Branch: `claude/better-clothes-2026-12-22`, started from `claude/v97-2026-12-22`. Never touch `main` or anything outside `top-speed-ultra/`. Do not
merge into `claude/pursuit-one` or update a live link: message the landing chat.

## Today
Six sets in `src/ultra/wardrobe/` (`outfits.ts`, `details.ts`, `fit.ts`, `signature.ts`), each in two fits (Classic and Muse), worn by eight characters:
Coastline (common), Nightwave (rare), Prism Street (epic), Black Crown (ultra), and the project sets Nightfall Tailoring and Silverline Racing (no
rarity). They are mostly recoloured blocks: at phone size a common tee and an ultra jacket look about equally finished (see
`control/gfx/r8-wardrobe/ultra-1440-after.jpg`). Tests: `tests/wardrobe.mjs`, `wardrobe-menu`, `wardrobe-stage`, `wardrobe-wallet`.

## The rarity ladder (anyone should tell the tier at arm's length, without the badge)
| Tier | Clothes |
|---|---|
| Common | A real garment: collar, hem, sleeve ends, folds, cotton that looks like cotton. One clean graphic. Never cheap or ugly |
| Rare | Adds layers and shaped pieces: open jacket over a tee, ribbed cuffs, zips, pockets, stitching, printed or woven pattern, better shoes |
| Epic | A full head-to-toe look with its own silhouette: straps, panels, hardware, two or three materials (leather, satin, metal), a pattern that catches light, an accessory |
| Ultra | A showpiece: tailored shape, embroidery, metal and stones that glint, a moving part (a coat tail, ribbon, chain or cape edge), a slow light or shimmer of its own, a signature entrance in the preview |
Project sets sit between Epic and Ultra. Each step up adds more shape AND more material AND more life, never only brighter colour or glow.
Build the ladder as shared parts (collars, plackets, zips, cuffs, folds, stitching, fabric finishes), so every later outfit gets them.

## Order
1. **The six sets, remade**, Black Crown first (the top sets the bar), then Prism Street, Nightwave, Coastline, Nightfall, Silverline. Both fits.
   Keep each set's id, name, colours, slots and owners. Send the owner a phone-size row, Common to Ultra, before and after.
2. **New sets, one per rarity**: design pictures to the owner first, in the chat; build after their yes. New case items follow every rule for gems and
   cases in CLAUDE.md: same odds per rarity, buyable directly, nothing offered before it exists, client and server lists in step.
3. The Wardrobe and the case reveal show the clothes well: closer camera, good light, slow turn; the rarity's own backdrop, quiet at Common.

## Rules
- Looks only, never power. No real fashion or car brand, logo or pattern that reads as one; nothing revealing; family-friendly.
- The cast's own approved looks (Chad's suit, Kate's gym set, Jordy, Jas and the rest) do not change unless an outfit is equipped. Luna's dress is
  another chat's. The outfit shows everywhere the player is seen: menu, wardrobe, on foot, getting out, the driver's sleeves and gloves at the wheel.
- Retro Low and Ultra both; Retro keeps its flat look and still tells the tiers apart by shape. Moving parts stop with Reduce Motion.
- One draw per figure mesh; triangle caps in `tests/wardrobe.mjs` hold (raise none without saying so). Built in code: no new image files, as the
  artifact is 16.07 MB of a 16.78 MB hard limit. phone-budget no worse than v97.
- One builder, one fresh-eyes review ("rank these four by rarity without labels" must come out right), at most one repair round. No timers.

## Proof
Phone-size before-and-after sheets in `control/onfoot/better-clothes-2026-12-22/`: the ladder row in both fits, each set front and back, a close-up,
on foot by day and night, at the wheel. The wardrobe tests, regression cast, cast-pack, store and phone, chad-look and kate-look, `npx tsc --noEmit -p .`,
build and size. Results in `PROJECT_OC_PROGRESS.md`. Never invent results.
