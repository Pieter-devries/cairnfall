# Cairnfall: Wacky Evolutions, Chimera Fusions & Versus Multiplayer

Owned by `@doc-gdd`. Grounded in `crates/cairnfall-sim/src/modules/{branches,chimeras,anomalies,brutal}.rs`, `crates/cairnfall-sim/src/{multiplayer,ai_opponent}.rs`, and `scripts/multiplayer-server.mjs`.

## 1. 16 Tier-3 Evolution Branches (`MOD_BRANCHES = 1 << 10`)

Upgrading a Tier-2 work unlocks a choice between two wild evolutions via `sim_upgrade_branch(col, row, 1|2)`.

| Work | Branch A (`1`) | Branch B (`2`) |
| :--- | :--- | :--- |
| **Crowbow** | Split-Volley Flock (3-arrow fan volley) | Hook-Chain Harpoon (pulls non-bosses back `0.85` tiles, `2.5s` ICD) |
| **Brinewell** | Flash-Brine Geyser (every 3rd shot knocks back in `2.4` rad + Brine) | Salt-Leech Mire (`-15%` armor shred `3.5s` + `3s` bounty on chilled kill) |
| **Slag-Bombard** | Cluster-Cinder Mortar (4 sub-munition blasts at `42%` dmg) | Magma-Trench Lobber (`4.0s` burning ground hazard pool) |
| **Quartz-Lance** | Prismatic Refractor (bounces beam to up to 2 nearby allied works) | Vitriol Meltdown (`+25%` stacking dmg on same target, cap `+175%`) |
| **Tide-Cauldron** | Abyssal Maelstrom (every 3rd blast pulls ground creeps inward) | Glacial Salt-Shatter (every 4th hit freezes `1.1s`; frozen death bursts) |
| **Arc-Crown** | Overload Conductor (`+28%` dmg per nearby Arc-Crown, up to 2) | Polarity Reverser (blocks regen & aura-heal `3.0s` + jolt) |
| **Thorn-Scorpion** | Briar-Spore Impaler (pierces 4 creeps in line + death spore burst) | Graft-Harvester (every 3rd kill adds `+5` permanent base dmg) |
| **Obsidian Oculum** | Gravity Rift-Well (every 6th shot teleports non-boss back 3 tiles) | Void-Tax Monolith (`20%` overkill to Shards + Oculum resonance) |

## 2. 6 Tier-4 Chimera Fusions (`MOD_CHIMERAS = 1 << 11`)

Orthogonally adjacent Tier-2+ partner works fuse via `sim_fuse_towers(c1, r1, c2, r2)`. The partner cell converts into a permanent `TileKind::Obstacle` Basalt Megalith, refreshing BFS flow fields and spatial formations.

| ID | Chimera | Recipe | Effect |
| :---: | :--- | :--- | :--- |
| `1` | **Scald-Boiler** | Slag-Bombard + Brinewell | Steam-geyser bombs triggering Scalding Mist bursts |
| `2` | **Prism-Dynamo** | Arc-Crown + Quartz-Lance | 8-target `100%`-pierce refracting lightning laser |
| `3` | **Bramble-Howitzer** | Thorn-Scorpion + Slag-Bombard | Wildfire Combustion fire-pods + magma pool |
| `4` | **Rift-Repeater** | Crowbow + Obsidian Oculum | `3.2/s` `100%`-pierce obsidian minigun + teleport proc |
| `5` | **Storm-Maelstrom** | Tide-Cauldron + Arc-Crown | Inward vortex + auto Overload Shock stun bursts |
| `6` | **Mire-Impale** | Brinewell + Thorn-Scorpion | Corrosive brine lances: armor to `0%` + regen block |

## 3. 8 Crucible Anomalies (`MOD_ANOMALIES = 1 << 12`) & Brutal Crucible (`MOD_BRUTAL = 1 << 13`)

Deterministic LCG mutations (`1..8`) rolled on T2/T3 upgrades: **Twin-Linked**, **Glass-Crucible**, **Midas-Slag**, **Ricochet-Shard**, **Overclocked-Spring**, **Seal-Mender**, **Volatile-Core**, **Cursed-Execution**.

**Brutal Crucible** sharpens tension with `-18%` bounties, `+22%` Act II-IV HP, `+12%` speed, Boss **Cairn-Quake** (`7.0s` cadence, `2.2` rad `1.2s` tower stun) plus 4 fast Wolf flankers at `50%` HP, and `+1` extra Boss leak Seal penalty.

## 4. Versus AI & Online Human+AI Multiplayer

2 to 4 parallel passes run inside `MatchSim` (`mp_*` WASM C-ABI exports, `17` functions). Players outlast rivals, send 7 mercenary types to raise wave-clear income, and peek any rival pass live.

- **4 AI Personalities:** `Architect` (deep mazing), `Rusher` (aggressive early mercs), `Alchemist` (reaction-focused synergy builds), `Brutal` (counter-sends Ash-Borne mercs against ground-only rivals).
- **7 Mercenaries:** `Ash-Hound Pack` (`25s`, `+3`), `Rivet-Bulwark` (`45s`, `+6`), `Censer-Bearer` (`65s`, `+9`), `Kiln-Pinion Air` (`90s`, `+13`), `Gargolith` (`140s`, `+21`), `Glass-Harrier` (`200s`, `+32`), `Cairn-Breaker` (`320s`, `+52`).
- **Online WebSocket Room Relay:** `scripts/multiplayer-server.mjs` attaches a zero-dependency RFC-6455 `/ws` endpoint to `scripts/dev-server.mjs` (create/join rooms, add/remove AI seats, lockstep `cmd` relay, 64KB frame limit). Browser UI connects via `src/code/ui/multiplayer-client.js`.

## 5. Independent Gameplay Critic Division

5 ruthless mechanics critics evaluate Cairnfall's economy, mazing depth, synergies, pacing, and multiplayer independently under `critics/GAMEPLAY_RANKINGS.md` (`npm run critics:game:verify`).
