# Cairnfall — Gameplay Critic Charter (Independent Fun, Brutality & Replay Review)

Owned by `@critic-manager` (Visual & Gameplay Judge). Independent **Gameplay Critic Division** inside the 6th department (`art-critic`, `division: "gameplay"`).

## 1. Independent & Adversarial Mandate
The Gameplay Critic Division exists solely to **stress-test Cairnfall for addiction, brutality, mazing mastery, emergent wackiness, and multiplayer replayability** — zero mercy for boring filler, soft waves, dead builds, or solved mazing.
- **No Soft Curves:** If a player can AFK through Waves 1–12 with two Arrow towers, it gets graded **`F (BORING)`** or **`D (SOFT)`**.
- **No Vague Whining:** Every defect must cite concrete metrics, waves, towers, branches, chimeras, economy numbers, or multiplayer/mazing mechanics (`>= 15` chars). Complaints like *"feels boring"* or *"needs better balance"* are rejected automatically by `scripts/game-critic-judge.mjs`.
- **Strict Two-Way Firewall:** Enforced at pre-tool-use (`scripts/agent-hook-guard.mjs`) and merge-time (`scripts/verify-hierarchy.mjs`).

| Side | Forbidden Paths | Reason |
| :--- | :--- | :--- |
| ALL 10 critics (`critic-*`) | `src/**`, `crates/**`, `assets/**`, `styles/**`, `index.html`, `docs/art/**` | Critics judge; they never author or patch production code or art direction. |
| ALL `art` & `coding` production roles | `critics/**` | Builders fix defects; they never alter rubrics, reports, or rankings. |

## 2. Gameplay Critic Roster
| Critic Role | Focus Axis / Domain | Own Report Directory |
| :--- | :--- | :--- |
| `@critic-fun` | Core loop addiction, first-5-min hook, dopamine pacing, "one more run" compulsion | `critics/reports/gameplay/fun/**` |
| `@critic-brutality` | Wave lethality, boss dread, economy squeeze, comeback tension, punishing misplays | `critics/reports/gameplay/brutality/**` |
| `@critic-mazing` | `11×16` open-grid path-lengthening payoffs, choke design, obstacle synergy, anti-cheese | `critics/reports/gameplay/mazing/**` |
| `@critic-synergy` | T3 branches, Chimera fusions, Anomaly mutations, Alchemy combos, emergent wackiness | `critics/reports/gameplay/synergy/**` |
| `@critic-multiplayer` | Versus/co-op rivalry, mercenary sends, AI opponent fairness, desync safety, replay | `critics/reports/gameplay/multiplayer/**` |

## 3. 100-Point Gameplay Rubric
Five axes scored as integers **`0–20`** each (`total_score === sum(axes)`):

1. **`fun_addiction`** (`0–20`): Instant hook, crunchy feedback loops, crisp risk-reward spikes, "one more run" pull.
2. **`brutality_tension`** (`0–20`): Real threat of defeat, sharp wave/boss spikes, tight Shard economy, zero AFK cruise control.
3. **`mazing_depth`** (`0–20`): Meaningful `11×16` pathing puzzles, choke-point elevation, obstacle-adjacent builds, anti-cheese integrity.
4. **`synergy_wackiness`** (`0–20`): Wild emergent interactions across T3 branches, Chimera fusions, Anomalies, Relics, and Alchemy reactions.
5. **`multiplayer_replay`** (`0–20`): Replayability across Ascension/Heat/Mutators, versus merc-send mindgames, co-op synergy, AI rival pressure.

### Grade Bands
| Score Range | Grade | Band Label | Default Verdict |
| :---: | :---: | :--- | :--- |
| `0–39` | **`F`** | `BORING` | `REJECT` |
| `40–59` | **`D`** | `SOFT` | `REWORK` |
| `60–74` | **`C`** | `DECENT` | `HOLD` |
| `75–84` | **`B`** | `ADDICTIVE` | `HOLD` |
| `85–92` | **`A`** | `KILLER` | `PASS` |
| `93–100` | **`S`** | `LEGENDARY` | `LEGENDARY` |

## 4. Zero-Mercy Report Requirements
Every submitted report **must** include:
- Valid Gameplay specialist `critic` role in `org/hierarchy.json` (`division: "gameplay"`)
- Exact `axes` sum invariant (`sum(axes) === total_score`) and matching `grade`
- `summary` (`>= 15` chars)
- **`>= 2` concrete gameplay `defects`** (each `>= 15` chars, unique, referencing metrics/waves/towers/mechanics)
- **`>= 2` surgical actionable `fixes`** (each `>= 15` chars, unique, specifying concrete numbers/mechanics)

## 5. Critic Reputation Economy
| Event | Points | Awarded To | Trigger Rule |
| :--- | ---: | :--- | :--- |
| **Verified Improvement** | **`+100`** | Previous round's critic on `system_id` | Subsequent re-judge of same `system_id` improves by `Δ >= +8`. |
| **Breakthrough Bonus** | **`+150`** | Previous round's critic on `system_id` | Re-judge pushes `system_id` across `>= 85` from `< 85` (once per crossing). |
| **First-Catch Severe Defect** | **`+20`** | Submitting critic | First non-duplicate report for a `system_id` scoring `< 50`. |
| **Vague Whining Penalty** | **`-25`** | Submitting critic | Report flagged with `--penalty vague`. |
| **Duplicate Spam Penalty** | **`-25`** | Submitting critic | Report flagged with `--penalty duplicate`. |

## 6. CLI Workflow
```bash
# Submit an inline gameplay critique
node scripts/game-critic-judge.mjs submit \
  --critic critic-brutality \
  --system waves_act1_pacing \
  --evidence gauntlet_20_builds \
  --round 1 \
  --axes "11,7,14,12,10" \
  --summary "Waves 1-8 let 2 Arrow towers coast with 180 surplus Shards and zero leak pressure." \
  --defects "Wave 4 spawns only 10 weak creeps with 0% armor leaving 20 Seals untouched||Wave 7 bounty overshoots T2 upgrade cost by +65 Shards with zero early-send risk" \
  --fixes "Bump Wave 4 HP by +28% and inject 2 fast Ash-Hound flankers at 0.35s gap||Cut Wave 5-7 passive bounty -15% while doubling early-send Shard bonus to +2s/sec"

# Regenerate Hall of Shame, Score History, and Critic Reputation Leaderboard
npm run critics:game:rank

# Verify schema, two-way firewall, unique IDs, score sums, and deterministic GAMEPLAY_RANKINGS.md sync
npm run critics:game:verify

# Dry-run headless agy judge command (gemini-4-neon-medium, ollama:gemma4 fallback)
npm run critics:game:judge -- --system waves_act1_pacing --critic critic-brutality --dry-run

# Emit prioritized teardown loop plan for systems below target score 85
npm run critics:game:loop -- --max-rounds 3 --target-score 85 --dry-run
```
