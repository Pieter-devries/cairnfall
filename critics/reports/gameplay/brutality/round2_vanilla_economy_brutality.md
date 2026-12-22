# GAME-010 — `vanilla_economy_brutality` (Round 2 Re-Judge)

- **Critic:** `@critic-brutality`
- **Score:** **79 / 100** (**`Δ +42`** vs R1 `37`) — **`B (ADDICTIVE)`** / **`HOLD`**
- **Axes:** `fun_addiction=16`, `brutality_tension=16`, `mazing_depth=16`, `synergy_wackiness=16`, `multiplayer_replay=15`
- **Evidence:** `brutal_rs_gauntlet_audit:77rust_40js`

## Verified Wins
- `MOD_BRUTAL` (`-18%` bounties min `1s`, `+22%` Wave 9+ HP, `+12%` speed, `+1` boss leak), Babel Heat `0–10` (`-15s/-25s` start penalty), and Versus merc-send economy create genuine risk-reward squeeze.

## Why Held Below 85
1. Cold-launch `MOD_NONE = 0` still leaves `12/16` builds finishing W32 with `20/20` Seals and `750–2,873s` unspent Shards.
2. `crates/cairnfall-sim/src/bin/gauntlet.rs` has **0 `MOD_BRUTAL` sweeps** proving Brutal actually breaks soft builds empirically.
3. Start modal lacks a quick Classic / Brutal / Chaos 14 preset selector.
