# TRAFFIC MODES + LEADERBOARD (queued; the owner, 2026-11-17; NOT STARTED, everything paused)

Owner: the actual game gets only these traffic situations: ZERO traffic with drift mode enabled, and LIGHT, MEDIUM,
EXTREME traffic. A seamless pop-up leaderboard once a run starts/ends. Rule proposed to the owner (awaiting his OK):
- Speed boards (Light / Medium / Extreme, one board each): FASTEST MINUTE = the best average speed over any continuous
  60 s of a run (mph, one decimal). A crash or a reset breaks the stretch; ties go to whoever set it first. HUD shows a
  live 60 s meter vs your best; Thrust is jump-only so it can't spike the score.
- Zero traffic / Drift mode board: DRIFT SCORE = best single continuous drift chain: (angle x speed) summed over the
  drift's time; a crash or a straight-line pause > 1.5 s ends the chain.
- The car used is shown on each entry (filter by car later); fairness note: the store must never sell a faster car.
- Seamless UI: a slide-in card at the end of a run (rank, gap to the next place, personal best, Share), and a small
  toast mid-run on a new personal best; no full-screen interruption while driving.
- Global boards need the hosted backend (Supabase) or the artifact's room/db; until then: personal bests only, labelled
  honestly. Replaces the current Free Drive / Speed Survival scoring and the density setting (light/medium/...) in Settings.

OWNER (2026-11-17): "another leaderboard ... with hyper cars included since you need to buy those". => TWO boards per
mode: OPEN (every free/earnable car; the OC Hypercar may enter only in its race tune, at or under the Rossini Corsa, per
PROJECT_OC_MONETIZATION.md rule 3a) and HYPERCAR UNLEASHED (only the OC Hypercar in Unleashed). The end-of-run card shows
the board the run counted on, with a tab to flip between them. Paid speed never ranks against free cars. This changes
rule 3a's "Unleashed bests stay on your device" to "Unleashed bests go to their own separate board": update
PROJECT_OC_MONETIZATION.md and the store copy ("its Unleashed runs ... are marked") when built.
