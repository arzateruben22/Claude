# Guests who come over

Run `node --test tests/guest-visits.mjs` and `node tests/chat-replies.mjs`.
In twelve seeded ten-minute standing visits, 107 guests approached and all 107
reached speaking distance. The shortest interval between approaches was 34.5 s.
In 24 further simulations of calls from nearby groups, there were 15–17 unsolicited
starts per ten minutes. The tests also cover obstructions, walking away, masking,
visit-only recall, game reactions and the local-voice fallback.

For each frozen build, run `node tests/venue-guests.mjs <dist> before` or
`node tests/venue-guests.mjs <dist> after`. Both standalone pages are required.
Strips read left to right, then top to bottom. The same evening camera moves
15 cm from the first frame to the last. The four moments are arrival, approach,
question and reply. Only the conversation clock advances between sampled game
frames. These are Low at 375 × 812 and 1440 × 810, DPR 1, Saturday 21:00.
SwiftShader is a software estimate. GPU memory tracks the whole page across
both widths. Actual iPhone frame time and installed voices still need a device.

| Venue and width | Peak calls before → after | Peak triangles before → after | Reply 1 |
|---|---:|---:|---:|
| lot57 375 | 72 → 72 | 112,061 → 112,061 | 245 × 56 |
| lot57 1440 | 85 → 85 | 128,545 → 128,545 | 120 × 56 |

The lot57 page peaked at 111.6 MiB in both runs. Dani came over, asked
where the player was from and responded to their choice. The test then
sent “you look dumb” through the text field, verified the “hater” response
and waited for the guest to return.

The original 390 × 844 action test missed the bartender after the player moved
from a truck and turned to the storefront. `node --test tests/guest-sight.mjs`
checks both directions across the real wall and window on all three presets.
Stale first frames fell from 24/30 to 0/30. A person who stays in view still
gets two wall checks per ten frames.
