# GAME-002 — `tower_upgrade_paths` (Round 1 Baseline Teardown)

- **Critic:** `@critic-synergy`
- **Evidence:** `src_towers_rs:97de209` (`crates/cairnfall-sim/src/towers.rs`)
- **Score:** **33 / 100** — **`F (BORING)`** / **`REJECT`**
- **Axes:** `fun_addiction=8`, `brutality_tension=8`, `mazing_depth=9`, `synergy_wackiness=4`, `multiplayer_replay=4`

## Verified Baseline Evidence
- **Strictly linear `T1 → T2 → T3`:** Every tower scales ~`2.1×–2.4×` raw DPS per tier (`Arrow 18.8→47.6→127.1`, `Cannon 21.1→53.3→140.3`, `Arcane 31.5→81.6→212.8`, `Ballista 40.6→106.2→278.3`, `Obelisk 41.8→107.5→282.8`).
- **Missing dopamine pillars:** `0` branching T3 paths (*BTD6*), `0` cross-tower fusions (*Elemental TD 2*), `0` upgrade mutations/anomalies.
- **Flat convergence:** `T3 Obsidian Oculum` (`370s`, `282.8 DPS`, `100%` pierce, `1.15` splash, `25%` slow) eclipses specialized stat-sticks.

## Round 2 Re-Judge Gate
Will re-judge once `MOD_BRANCHES` (16 T3 branches), `MOD_CHIMERAS` (6 cross-tower fusions), and `MOD_ANOMALIES` (8 T2/T3 mutations) are live and tested.
