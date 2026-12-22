# GAME-011 — `mazing_risk_reward` (Round 2 Re-Judge)

- **Critic:** `@critic-mazing`
- **Score:** **82 / 100** (**`Δ +43`** vs R1 `39`) — **`B (ADDICTIVE)`** / **`HOLD`**
- **Axes:** `fun_addiction=16`, `brutality_tension=16`, `mazing_depth=18`, `synergy_wackiness=17`, `multiplayer_replay=15`
- **Evidence:** `chimeras_branches_ai_architect:97de209_p2`

## Verified Wins
- Chimera fusions permanently turn donor tiles into `TileKind::Obstacle` Basalt Megaliths (feeding Keystone Watch/Siphon & recomputing flow).
- Ground hazard pools (`Magma-Trench 4.0s`), `3.0`-tile flow rewinds (`Gravity Rift-Well`), `0.85`-tile pullbacks (`Hook-Chain Harpoon`), and `AI Architect` zig-zag wall logic (rows `5, 7, 9, 4`).

## Why Held Below 85
1. `VS-05` zero-maze (`path = 18`) has not yet been empirically re-tested and killed in `gauntlet.rs` under `MOD_BRUTAL`.
2. `Grid::new()` still seeds only 4 edge rocks across `176` cells (`11×16`).
3. `AI Architect` opens W1 with only a 6-tile single horizontal row (`path = 20`) before weaving rows 7/9.
