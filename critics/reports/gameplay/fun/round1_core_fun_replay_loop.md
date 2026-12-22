# GAME-004 — `core_fun_replay_loop` (Round 1 Baseline Teardown)

- **Critic:** `@critic-fun`
- **Evidence:** `baseline_mod_none:97de209` (`docs/gdd/MODULES_10.md`, `crates/cairnfall-sim/src/sim.rs`)
- **Score:** **38 / 100** — **`F (BORING)`** / **`REJECT`**
- **Axes:** `fun_addiction=10`, `brutality_tension=8`, `mazing_depth=10`, `synergy_wackiness=6`, `multiplayer_replay=4`

## Verified Baseline Evidence
- **Default `MOD_NONE = 0` hides all spice:** New players boot into the flattest solo ruleset with Formations, Modifiers, Alchemy, Harvesters, Relics, Veterancy, Targeting, Powers, Mutators, and Ascension all turned off.
- **No run-to-run divergence:** Linear `T1→T3` towers + fixed 32-wave roster + zero Anomaly rolls + zero Relic drafts = solved static loop with weak "one more run" pull.
- **Passive mid-wave loop:** Zero active powers, zero branch pivots, zero rival merc sends — mostly watching projectiles resolve.

## Round 2 Re-Judge Gate
Will re-judge once wild modules, active decisions every 3–5 waves, Brutal/Heat Ascension goals, and AI/PvP rivalry drive high-dopamine replayability.
