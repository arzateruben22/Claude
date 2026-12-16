# Guests who come over

Run `node --test tests/guest-visits.mjs tests/guest-sight.mjs` (11/11) and
`node tests/chat-replies.mjs` (15/15 both builds). In twelve seeded ten-minute
standing visits, 107 guests approached and all 107 reached speaking distance.
The shortest interval between approaches was 34.5 s. In 24 more simulations of
calls from nearby groups, there were 15–17 unsolicited starts per ten minutes.
Tests cover obstructions, walking away, masking, visit-only recall, game reactions
and the local-voice fallback.

For each frozen build, run `node tests/venue-guests.mjs <dist> before` or
`node tests/venue-guests.mjs <dist> after`. Both standalone pages are required.
Strips read left to right, then top to bottom. The evening camera moves 15 cm
across four moments of arrival, approach, question and reply. Only the guest
clock advances between sampled game frames. Low at 375 × 812 and 1440 × 810,
DPR 1, Saturday 21:00. The yard was Packed and the TV floor was Open.
SwiftShader provides software estimates. GPU memory tracks each page across
both widths. iPhone frame time and installed voices still need a device. In both builds,
Low fills in guest models over the first few V&V frames, so shirts and faces
can change while the models appear.

| Venue and width | Peak calls before → after | Peak triangles before → after | Reply 1 |
|---|---:|---:|---:|
| lot57 375 | 72 → 72 | 112,061 → 112,061 | 245 × 56 |
| lot57 1440 | 85 → 85 | 128,545 → 128,545 | 120 × 56 |
| V&V 375 | 95 → 95 | 93,681 → 93,681 | 120 × 56 |
| V&V 1440 | 97 → 97 | 98,813 → 98,813 | 120 × 56 |

Peaks stayed at 111.6 MiB for lot57 and 103.5 MiB for V&V. Dani asked where
the player was from. Dominic offered a lime soda. Both followed up on a reply.
The test checks all replies are at least 44 px and clear of other controls.
It also checks that V&V head markers paint behind the dialogue, then sends “you look dumb” through the text field, checks for the “hater”
response and waits for the guest to return.

`node tests/onfoot.mjs --only=actions,actions-phone` went from 20/21 to 21/21.
The 390 × 844 action test missed the bartender after turning to the storefront.
Across all presets, stale first frames at the wall and window fell from 24/30
to 0/30. A person who stays in view still gets two wall checks per ten frames.
