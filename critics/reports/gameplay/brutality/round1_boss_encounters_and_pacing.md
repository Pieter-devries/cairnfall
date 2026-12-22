# GAME-006 — `boss_encounters_and_pacing` (Round 1 Baseline Teardown)

- **Critic:** `@critic-brutality`
- **Evidence:** `src_waves_sim_rs:97de209` (`crates/cairnfall-sim/src/waves.rs`, `crates/cairnfall-sim/src/sim.rs`)
- **Score:** **38 / 100** — **`F (BORING)`** / **`REJECT`**
- **Axes:** `fun_addiction=9`, `brutality_tension=6`, `mazing_depth=11`, `synergy_wackiness=7`, `multiplayer_replay=5`

## Verified Baseline Evidence
- **Boss stats:** W8 (`520 HP`, `1.05 spd`, `22% arm`, `1.2%/s regen`, `5` Seals), W16 (`1,103×2 HP`, `1.10 spd`, `30% arm`, `5` Seals), W24 (`3,803+1,026 shield ×2`, `1.12 spd`, `36% arm`, `6` Seals), W32 (`15,771+5,735 shield ×3`, `1.15 spd`, `42% arm`, `8` Seals).
- **Zero tower counter-play:** `SKILL_BOSS` adds only a crown visual and heavy leak damage — **zero tower stuns, zero HP-threshold flanker spawns, zero phase shifts**.
- **Act I ramp:** Waves 1–5 and 7 are single-trait mono-groups (`10 Scouts`, `14 Wolves`, `10 Brutes`, `24 Beetles`, `12 Hawks`); only Wave 6 mixes two types.

## Round 2 Re-Judge Gate
Will re-judge once Boss **Cairn-Quake** (periodic `7.0s` tower stun within `2.2` cells for `1.2s` + VFX ring) and `<=50% HP` **Ash-Hound** flanker phase spawns are live and verified.
