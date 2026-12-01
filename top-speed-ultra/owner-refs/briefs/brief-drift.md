# PHONE DRIFT (queued; the owner, 2026-11-17: "yes if we can add something more seamlessly integrated once i give the go
# to continue with the updates / fixes") -- NOT STARTED (everything paused)

Today the phone's touch controls (src/ui/Touch.tsx) are the steering area, BRAKE and GAS only; the handbrake exists on
the keyboard (Space) and a pad (A/X) (src/game/input.ts), not on touch. The owner asked "how do you drift on mobile
device?" and wants a drift control on the phone that is SEAMLESSLY INTEGRATED, not a bolted-on button: e.g. a handbrake
built into the pedal cluster (a slide-down or a lever-shaped tab on the BRAKE pedal's edge, or a swipe gesture from BRAKE
toward the steering side), styled like the cockpit's pedal-style keys and the v20 Thrust integration, clear of the Clear
Path / ability and THRUST jump keys, with the haptic/visual feedback the cluster already uses, and the drift readout
(Physics drift.angle/active) shown in the cluster/HUD while sliding. Phone-first: one-thumb reachable at 390x844, large
enough to hit while steering, no accidental pulls. Keep Physics.ts as is (input only). Tests: a touch handbrake pull sets
Controls.handbrake and starts a drift at speed on Sport; no overlap with the other HUD keys; phone group passes.
Opus-class (UI + input). Ask the owner to pick between 2 mock variants (frames) before the final polish.

## WHERE AND HOW (added 2026-11-22, "MAXIMUM OVERDRIVE")
Worktree /home/user/Claude/tsu-drift/top-speed-ultra, branch claude/drift, from 5e16ab4 (live v24). Files: src/ui/Touch.tsx
(yours), src/game/input.ts (touch handbrake path), src/ui/HUD.tsx (drift readout only), styles for the new control.
Another lane (claude/menu) rebuilds App.tsx's menu/Settings: don't edit App.tsx beyond a one-line wiring if needed.
Build ONE integrated variant (owner said "seamlessly integrated"): a lever-shaped HANDBRAKE tab on the BRAKE pedal's
inner edge that you slide/pull toward the steering side (plus a quick swipe from BRAKE toward STEER does the same),
with a short haptic (navigator.vibrate where supported) and a visual pull state; plus a compact DRIFT readout (angle +
a chain timer) in the cluster/HUD while drifting. Clear of CLEAR PATH and JUMP; no accidental pulls (a pull needs a
deliberate 18+ px slide). Keep the keyboard Space and pad A/X handbrake. Also save a second variant only as a mock
frame (a separate DRIFT key above BRAKE) for the owner to compare.
PROVE: tsc (both configs); npm run build (one owner-test mark); npm test -- --only=boot,phone,abilities (one at a time;
df -h first); new checks: a touch pull sets Controls.handbrake and starts a drift at speed on Sport; a tap on BRAKE
does not; no overlap with the other HUD keys at 390x844 and 844x390; the drift readout shows while drifting. Frames at
390x844 DPR 3 (pull state, drift readout, the mock variant). Log in PROJECT_OC_PROGRESS.md.

## OWNER UPDATE (2026-11-22): there is no Drift mode any more; drifting lives in FREE DRIVE (and daily goals). The
drift readout shows in any mode while drifting; its chain score is what Free Drive's "Best drift" uses.
