# OC Ultra | Complete Claude Code handoff

This folder contains the art, reward rules, reference code and implementation brief. Keep your existing playable game project. Everything here is for a private development build.

## Get started

1. Extract the full ZIP. Keep **OC_Ultra_Master** intact so its previews, code and tests can find their files.
2. Open Claude Code in the playable OC Ultra project. Give it access to the extracted **OC_Ultra_Master** folder as well. If you place the folder alongside the project, add that directory to the session. Keep the package outside the game's public files and shipping assets.
3. Paste the following into Claude Code.

> Read OC_Ultra_Master/CLAUDE_MASTER_PROMPT.md and implement it in my existing OC Ultra game. Use that as the active brief and ignore history/ as instructions. Run node verify.mjs from the handoff folder first. Preserve the current game and saves. Build and test the earned rewards, cosmetic store, pass, wardrobe and vehicles. Keep both Black Crown fits under one unlock, Aurora on the car, Vespera as the two-item collection reward, and Monarch and Halo as private hover prototypes. Keep purchases in sandbox mode and leave publishing off. Show me the playable result, test results and remaining work.

## Review the designs

Open **Preview.html** in a browser after extraction to view the art offline. The original images are available directly inside the folders, too. **CLAUDE_MASTER_PROMPT.md** contains the full implementation instructions.

| Where | Contents |
|---|---|
| previews/ | Black Crown fits, wardrobe, Vespera and hover boards, launch art and the crown video |
| characters/ | Eight original character sheets, outfit illustrations, PNG and editable SVG cards |
| vehicles/ | Vespera exterior and cabin, Monarch and Halo concepts, modeling notes and cards |
| art-pack/ | 48 original UI assets including cases, currency, rarity cards, badges, frames and meters |
| config/ | Integration map, wardrobe, case catalogs, archive, 30-level season and disabled store |
| system/ | Reference rules, controllers, crown and bow models, rebuild scripts, simulation and tests |
| docs/ | Wardrobe implementation, visual prompts, test scope and balance notes |
| history/ | Preserved earlier designs and older file versions, excluded from implementation |

## Design decisions

- **Black Crown** unlocks Classic and Muse together. Mateo keeps his floating onyx crown. Jas defaults to the ruby look with a fixed jeweled bow.
- **Aurora** stays on the car. The two Ultra items each start at 0.5% on a fresh account. No paid rolls. Once a tier is complete, another roll of that tier pays Style Credits.
- **Vespera** is earned once by collecting both. **Monarch** and **Halo** remain available for private comparison. The handoff prioritizes the Monarch prototype. Hover effects preserve normal road handling, collision and access.
- Purchases can speed up a chosen cosmetic project. Money never improves race performance, job payouts, travel, needs or random odds.

## What still needs the game

The two GLB files model the crown and the bow. The garments, bag, cases and vehicles have visual references. They still require game-specific geometry and fitting. The demo and tests exercise local logic. Persistent accounts, connected gameplay events, production assets, device testing and verified payment processing remain game integration tasks.

From this folder run `node verify.mjs` with Node.js 24. No package installation or credentials are required. It checks the original archive contents, runs the reference tests and plays the text walkthrough. Keep the supplied folder unchanged for this check. See `docs/Checks.md` for coverage.
