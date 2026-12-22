# Cairnfall: 14 Pluggable Gameplay Modules & Independent Critics

Owned by `@doc-gdd`. Backed by `crates/cairnfall-sim/src/modules/` (`MOD_ALL = 0x3FFF`) and `src/shared/constants.js`.

## 1. Modular Rulesets (`ModuleFlags` Bitmask)

Default runs use `MOD_NONE = 0` to preserve vanilla balance across the 32-wave campaign and the 20-build gauntlet. Toggle any combination live from the **Mods** (Systems Lab) modal or via `sim_set_module_flags(flags)`.

| Bit | Flag | Module | Summary |
| :---: | :--- | :--- | :--- |
| `0` | `1 << 0` | **Formations** | Spatial grid synergies recomputed on place/sell: Kiln Battery (3+ identical in row/col, `+18%` fire rate), Bastion Redoubt (2x2 block, `+15%` dmg / `+10%` pierce), Conduit (Brinewell/Cauldron + Arc-Crown/Bombard, `+25%` dmg/splash or `+1` chain), Keystone Watch (adjacent to obstacle/goal, `+15%` range). |
| `1` | `1 << 1` | **Modifiers** | 2 socket slots per tower with 8 Caldera modifiers (`1..8`): Serrated (`20s`), Quicksilver (`22s`), Farsight (`18s`), Volatile (`28s`), Tithe (`25s`), Chilling (`24s`), Executioner (`26s`), Shattering (`22s`). Refunded on sell. |
| `2` | `1 << 2` | **Alchemy** | 4-Humor primers (Brine, Cinder, Surge, Briar) and 4 detonations: Scalding Mist (`+35%` burst true dmg), Overload Shock (`1.8` rad AoE + `0.35s` stun), Wildfire Combustion (`2.0` rad fiery AoE), Grounding Circuit (`-20%` armor shred `4s` + `+3s`). |
| `3` | `1 << 3` | **Harvesters** | Early-send bonus (`+1s` per remaining second, cap `12`), bank interest (`+5%` Shards on wave clear, cap `40s`), and obstacle-adjacent Shard Siphon (`+8 / +14 / +22s` per wave clear while disabling weapon). |
| `4` | `1 << 4` | **Relics** | 12 Caldera relics with deterministic 3-choice drafts after Waves `4, 8, 16, 24`. |
| `5` | `1 << 5` | **Veterancy** | Tower XP from damage and kills across 5 ranks (`Recruit`, `Blooded` @60, `Hardened` @180, `Rim-Forged` @400, `Ascendant` @800). `+5%` dmg, `+3%` fire rate, `+2%` range per rank plus Rank 4 capstones. |
| `6` | `1 << 6` | **Targeting** | Per-tower 5-mode target priority: `First`, `Last`, `Strongest`, `Weakest`, `Air First`. |
| `7` | `1 << 7` | **Powers** | 3 active Rim Warden abilities cast on the arena during active waves: Kiln Barrage (`28s` CD), Brine Flash-Freeze (`32s` CD), Galvanic Overclock (`35s` CD). |
| `8` | `1 << 8` | **Mutators** | Deterministic 6-mutator wave rotation: Clear Rim, Ash-Gale, Magnetite Storm, Brine Mist, Thermal Updraft, High Pressure. |
| `9` | `1 << 9` | **Ascension** | Babel Heat `0..10`: creep HP `+10%/heat`, speed `+2.5%/heat` above Heat 2, armor `+2%/heat`, Boss extra Lattice-Shell at Heat 5+, starting Shard penalty `-15s / -25s`, score multiplier `1.0 + 0.12 * heat`. |
| `10` | `1 << 10` | **T3 Branches** | 16 wild Tier-3 Evolution Branches (2 unique evolutions per tower from Tier 2). See [MULTIPLAYER_AND_WACKY.md](MULTIPLAYER_AND_WACKY.md). |
| `11` | `1 << 11` | **Chimera Fusions** | 6 Tier-4 cross-tower Chimera fusions converting the partner tile into a Basalt Megalith. |
| `12` | `1 << 12` | **Crucible Anomalies** | 8 deterministic LCG upgrade mutations (`1..8`) rolled on T2/T3 upgrades. |
| `13` | `1 << 13` | **Brutal Crucible** | `-18%` bounties, `+22%` Act II-IV HP, `+12%` speed, Boss Cairn-Quake tower stun & flankers at 50% HP, `+1` Boss leak Seal penalty. |

`MOD_ALL = 0x3FFF` enables all 14 subsystems simultaneously.

## 2. Zero-GC Modules Buffer (`sim_pack_modules_state`)

Separate from `SNAPSHOT_LAYOUT` (`16 / 8 / 12 / 7 / 7`), `modules_buf` uses:
- **Header (15 floats):** `[flags, heat, mutator_id, formation_count, relic_mask, draft0, draft1, draft2, power_cd0, power_cd1, power_cd2, total_reactions, total_siphon_gold, total_interest_gold, tower_count]`
- **Per-tower (11 floats):** `[id, targeting_mode, rank, mod0, mod1, formation_mask, is_siphon, xp, branch, chimera, anomaly]`

## 3. Independent Critic Departments

- **Art Critic Arm (`art-critic`):** 5 visual specialists grading screenshots against a 100-point rubric (`critics/RANKINGS.md`, `npm run critics:verify`).
- **Gameplay Critic Division (`game-critic`):** 5 ruthless mechanics critics grading replayability, economy brutality, synergies, mazing risk, and multiplayer (`critics/GAMEPLAY_RANKINGS.md`, `npm run critics:game:verify`).
