# GAME-003 — `mazing_risk_reward` (Round 1 Baseline Teardown)

- **Critic:** `@critic-mazing`
- **Evidence:** `gauntlet_vs05_grid_rs:97de209` (`crates/cairnfall-sim/src/grid.rs`, `crates/cairnfall-sim/src/bin/gauntlet.rs`)
- **Score:** **39 / 100** — **`F (BORING)`** / **`REJECT`**
- **Axes:** `fun_addiction=10`, `brutality_tension=8`, `mazing_depth=8`, `synergy_wackiness=7`, `multiplayer_replay=6`

## Verified Baseline Evidence
- **Zero-maze survival:** `VS-05` outer-flank firing line keeps shortest path from North Flues `(2,0)`/`(8,0)` to Keystone Cairn `(5,15)` at **`18` tiles** and survives to **Wave 32**.
- **Sparse plateau:** `Grid::new()` places only `4` symmetric edge obstacles (`(0,4),(10,4),(0,11),(10,11)`) across `176` cells (`11×16`).
- **No vanilla spatial payoffs:** With `MOD_NONE = 0`, no Formations, Keystone Watch bonuses, hazard burn pools, or obstacle-creating Chimera fusions reward creative pathing.

## Round 2 Re-Judge Gate
Will re-judge once `MOD_BRUTAL` breaks lazy `18`-tile straight lanes and terrain-shaping mechanics (Basalt Megalith Chimera donors, Magma-Trench pools, Gravity Rift-Well rewinds, Hook-Chain yanks) are verified.
