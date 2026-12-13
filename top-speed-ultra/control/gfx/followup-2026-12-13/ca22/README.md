# CA-22 to The City Drive · December 13 Pacific

Both CA-22 exits remain transfers. The driving layer reaches The City Drive South from the north. The existing northbound endpoint sits on the stadium extract’s southern clip edge. The freeway data contains the actual off-ramps but no street bridge named The City Drive. Extending a line across the missing streets would invent the alignment and legal turns.

## What the files cover

The [coverage report](coverage.json) checks 19,388 raw segments across the stadium, sports bar, resort, downtown and citywide layers. It measures from each last raw ramp point to every segment, including rail and footways, before any road class or gameplay filtering. The smallest distances came from the stadium layer. These are conservative lower bounds for street coverage. They differ from the driving switch because the car changes layers 30 m before the ramp ends.

| Exit | Nearest raw line | Displacement at the game switch | Replacement connector candidates in the stadium layer |
| --- | ---: | ---: | ---: |
| CA-22 East 339 | 770.08 m | 763.59 m | 0 |
| CA-22 West 1016 | 562.92 m | 536.76 m | 0 |

The new offline tool also checks an additional approved street slice against the real overlap connector. It follows explicit, directed connector IDs and rejects missing projection or licence metadata. It never downloads or imports a road. See [the input recipe](../../../../tools/anaheim/README.md#ca-22-source-coverage).

The existing stadium file reached one real northbound overlap connector and neither ramp endpoint. The tool exited 1 as intended. All three groups in `node tests/ca22.mjs` passed, including reverse one-way restrictions and invalid connector rejection. `node tests/anaheim-graph.mjs` passed 15 continuous entries and two transfers. Its 90 s traffic run recorded 11 turns, five stops and five restarts.

## Driver message

The existing notification previously repeated the current road sign. It wrapped to two lines at 375 px. The replacement says that an unmapped section was skipped. The green sign retains the street name. The new wording appears only for transfers.

| Before | After |
| --- | --- |
| ![Arrival with the street named twice](before-ramp-339.png) | ![Arrival with map gap explained](after-ramp-339.png) |

[Camera and layout log](transfer.json) from 375 × 812, DPR 1, standard Low, clear day, 89° cockpit field of view, 22 m/s before the transfer. Playwright used headless Chromium with SwiftShader. The script stepped the browser clock so the 1.4 s notice would remain visible while the software renderer drew the scene. It directly invoked the switch at the ramp station with the live Free Drive HUD.

- The initial 339 check stopped at the one-line assertion. The comparison then collected every screenshot before applying that same limit. Both CA-22 messages failed on the reference at 38.59 px. The revised run passed all three views with a height of 24.30 px and no browser errors.
- On I-5 North ramp 124, the notice still read “Anaheim · Anaheim Way” and the measured position change was zero. The transfers preserved their previous displacement. The change added 22 bytes to the web build. The 13,547,002-byte frozen reference was `2fdea01`. The isolated 13,547,024-byte build includes the change committed as `e5597db`.
- Raw screenshots are under `tests/out/followup/{before,after}-ramp-{339,1016,124}.png` in the Anaheim worktree.

Run in the game folder with a frozen copy of each build. The reference camera run intentionally reports the old wrapping failure.

```sh
node tools/anaheim/ca22.mjs
node tests/ca22.mjs
node tests/anaheim-graph.mjs
npm run build
node control/gfx/followup-2026-12-13/ca22/transfer.mjs "$BEFORE_HTML" before
node control/gfx/followup-2026-12-13/ca22/transfer.mjs dist/top-speed-ultra.html after
```
