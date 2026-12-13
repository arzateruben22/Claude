# Club rooms integration

The shipped Club tab runs offline. Its name, tag and colour are indexes into fixed palettes on this device. The player can opt to export a PNG or a JSON racing line. A ghost holds only decimetres from the start, lateral offset, elapsed milliseconds and a format identifier. It cannot write a score or name. Loading one does not replace the owner's best.

## Service boundary

`src/net/clubRoom.ts` targets the `OnlineTransport` API on `claude/top-speed-ultra-servers-tl35ze` at `d301871`. That branch is separate. It provides the room ticket flow, session IDs, room presence, text, blocks and reports. Its live venue work does not supply a Lot 57 room or an account directory here. This build contains no server URL or credentials for Club. No Club room opens at startup.

- `VITE_CLUB_ROOMS` defaults off. The module's factory rejects a missing 13+ gate, token or private room code before constructing a transport. An enabled test build alone cannot join a room. The client still needs a server that admits the signed-in player, checks age and issues a room ticket.
- A future integration must provision the `lot57` room on the server. Supply `joinClub` with the authenticated ticket request, the avatar's position in virtual lot space, and a service factory. Never use real names, GPS, address books or platform usernames. The client accepts preset handles and phrases, applies the existing text filter, and exposes no voice or signalling controls.
- The room follows the server branch's 16-person friend room cap and 20 m on-foot text radius. The server must enforce both limits, throttling, phrase filtering, moderation and two-way blocking. Room `block` and `report` use session IDs. A service must resolve them to accounts privately.
- Supply a `Directory` that returns only mutually approved friends and verified standing-mile results under session-scoped IDs. Keep requests pending until the other player accepts. Never treat an exported ghost, local time or local save as a verified run. Every member, chat line, friend and leaderboard row returned to the UI has report and block actions. The directory must persist those actions across sessions.
- Before a live release, attach visible report and block controls to each player surface, test reconnects and server refusals, enforce the server-side checks above and confirm the review process for reports. Until then the app shows “Coming soon”.

## Verification

Run `node tests/club-room.mjs` for both flag states using a simulated room. Run `node tests/social-data.mjs` for the ghost format, timing and disposal checks. After a build, `node tests/social.mjs` exercises the 375 px phone flow in headless Chromium and writes proof to `tests/out/social/`.
