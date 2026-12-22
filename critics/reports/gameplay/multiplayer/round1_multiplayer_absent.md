# GAME-005 — `multiplayer_absent` (Round 1 Baseline Teardown)

- **Critic:** `@critic-multiplayer`
- **Evidence:** `baseline_singleplayer_only:97de209` (no `multiplayer.rs`, `ai_opponent.rs`, or WebSocket room server)
- **Score:** **27 / 100** — **`F (BORING)`** / **`REJECT`**
- **Axes:** `fun_addiction=7`, `brutality_tension=6`, `mazing_depth=9`, `synergy_wackiness=5`, `multiplayer_replay=0`

## Verified Baseline Evidence
- **0 multiplayer:** Single local board only; no `MatchSim`, no parallel passes, no WebSocket room protocol, no deterministic lockstep relay.
- **0 mercenary send economy:** None of *WC3 Wintermaul Wars* / *Legion TD 2*'s signature "starve your maze to send creeps for income snowball" tension exists.
- **0 AI rivals:** Solo players have no reactive opponent scanning anti-air or armor-pierce gaps to punish greedy builds.

## Round 2 Re-Judge Gate
Will re-judge once `MatchSim` (2–4 players, 7 WMW mercenaries), 4 AI personalities (`AI_ARCHITECT`, `AI_RUSHER`, `AI_ALCHEMIST`, `AI_BRUTAL`), and RFC-6455 WebSocket room server + live roster HUD are shipped and passing tests.
