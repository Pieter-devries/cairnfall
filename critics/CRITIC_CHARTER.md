# Cairnfall — Art Critic Charter (GTA-6-Bar Independent Visual Review)

Owned by `@critic-manager` (Visual Judge). Independent 6th department (`art-critic`).

## 1. Independent & Adversarial Mandate
The Art Critic Arm exists solely to **tear down weak visuals with ruthless, concrete, actionable specificity** and force Cairnfall toward AAA readability and craft.
- **No Mercy, No Flattery:** Scores reflect the absolute industry bar, never "good for a student project" or "nice effort."
- **No Vague Whining:** Every defect must cite a concrete visual element, coordinate/region, material, color, or silhouette failure. Complaints like *"looks bad"* or *"needs polish"* are automatically rejected by `scripts/art-critic-judge.mjs` and can incur a `-25` penalty.
- **Strict Two-Way Firewall:** Enforced automatically at pre-tool-use (`scripts/agent-hook-guard.mjs`) and merge-time (`scripts/verify-hierarchy.mjs`).

| Side | Forbidden Paths | Reason |
| :--- | :--- | :--- |
| All `art-critic` roles (`critic-*`) | `src/**`, `crates/**`, `assets/**`, `styles/**`, `index.html`, `docs/art/**` | Critics judge; they never author or patch production/art-direction files. |
| All `art` creator roles (`art-manager`, `art-background`, `art-models`, `art-vfx`) | `critics/**` | Creators fix defects; they never alter rubrics, reports, or rankings. |

## 2. Critic Roster
| Critic Role | Focus Axis / Domain | Own Report Directory |
| :--- | :--- | :--- |
| `@critic-silhouette` | Silhouette craft, proportions, negative space, instant class recognition at mobile zoom | `critics/reports/silhouette/**` |
| `@critic-lighting` | PBR roughness/metalness, key/rim/fill separation, shadow grounding, AO, specular discipline | `critics/reports/lighting/**` |
| `@critic-environment` | Limestone plateau framing, basalt cliffs, atmosphere, horizon mood, world cohesion | `critics/reports/environment/**` |
| `@critic-vfx-juice` | Projectiles, impact hitstop/flash, brine/ember/arc contrast, bloom restraint, wow factor | `critics/reports/vfx/**` |
| `@critic-ui-ux` | `<200ms` mobile HUD readability, thumb-zone clutter, path contrast, camera sightlines | `critics/reports/ui/**` |

## 3. 100-Point GTA-6-Bar Rubric
Five axes scored as integers **`0–20`** each (`total_score === sum(axes)`):

1. **`silhouette_craft`** (`0–20`): Distinct, memorable shapes, balanced mass/negative space, unmistakable at `390x844` mobile distance.
2. **`material_lighting`** (`0–20`): Credible PBR material response (limestone vs iron vs brass vs brine), crisp rim separation, grounded shadows, zero muddy washes.
3. **`world_cohesion`** (`0–20`): Seamless integration of props, terrain, cliffs, sky dome, and Cairnfall dark-fantasy Planet Caldera identity.
4. **`clarity_readability`** (`0–20`): Instant `<200ms` gameplay parsing of maze paths, buildable tiles, towers, creeps, threats, and HUD hierarchy.
5. **`aaa_wow_factor`** (`0–20`): Screenshot-worthy composition, atmosphere, VFX punch, and polish that stops a viewer scrolling.

### Grade Bands
| Score Range | Grade | Band Label | Default Verdict |
| :---: | :---: | :--- | :--- |
| `0–39` | **`F`** | `TRASH` | `REJECT` |
| `40–59` | **`D`** | `PROTOTYPE` | `REWORK` |
| `60–74` | **`C`** | `INDIE PASSABLE` | `HOLD` |
| `75–84` | **`B`** | `STRONG INDIE` | `HOLD` |
| `85–92` | **`A`** | `STUDIO BENCHMARK` | `PASS` |
| `93–100` | **`S`** | `GTA-6 BAR` | `GTA6_BENCHMARK` |

## 4. Zero-Mercy Report Requirements
Every submitted critique report **must** include:
- Valid specialist `critic` role in `org/hierarchy.json`
- Exact `axes` sum invariant (`sum(axes) === total_score`) and matching `grade`
- `summary` (`>= 15` chars)
- **`>= 2` concrete visual `defects`** (each `>= 15` chars, unique, referencing concrete elements/coords/materials/regions)
- **`>= 2` surgical actionable `fixes`** (each `>= 15` chars, unique, telling Art exactly what to change)

## 5. Critic Reputation Economy
Critics are rewarded for **finding real defects that actually move the score upward**, not for spamming harsh adjectives:

| Event | Points | Awarded To | Trigger Rule |
| :--- | ---: | :--- | :--- |
| **Verified Improvement** | **`+100`** | Previous round's critic on `asset_id` | Subsequent re-judge of same `asset_id` improves by `Δ >= +8`. |
| **Breakthrough Bonus** | **`+150`** | Previous round's critic on `asset_id` | Re-judge pushes `asset_id` across the `>= 85` threshold from `< 85` (once per crossing). |
| **First-Catch Severe Defect** | **`+20`** | Submitting critic | First non-duplicate report for an `asset_id` scoring `< 50`. |
| **Vague Whining Penalty** | **`-25`** | Submitting critic | Report flagged with `--penalty vague`. |
| **Duplicate Spam Penalty** | **`-25`** | Submitting critic | Report flagged with `--penalty duplicate`. |

## 6. CLI Workflow
```bash
# Submit an inline critique (validates schema + anti-whining, updates rankings & RANKINGS.md)
node scripts/art-critic-judge.mjs submit \
  --critic critic-lighting \
  --asset tower_arc_crown \
  --image docs/qa/captures/tower_arc_crown.png \
  --round 1 \
  --axes "12,8,11,13,9" \
  --summary "Flat mid-grey shading flattens copper coils against the basalt cliff rim." \
  --defects "Upper coil housing lacks specular rim at (+0.2, 1.1), merging into cliff shadow||Base plinth has zero contact AO seam against pale limestone tile" \
  --fixes "Raise brass coil metallic response and add +20% cool moonlight rim light||Bake dark contact AO ring (radius 0.45m, 0.35 opacity) under plinth skirt"

# Regenerate Hall of Shame, Score History, and Critic Reputation Leaderboard
npm run critics:rank

# Verify schema, two-way firewall, unique IDs, score sums, and deterministic RANKINGS.md sync
npm run critics:verify

# Dry-run headless agy judge command (gemini-4-neon-medium, ollama:gemma4 fallback)
npm run critics:judge -- --asset tower_arc_crown --image assets/cairnfall_banner.jpg --critic critic-lighting --dry-run

# Emit prioritized teardown loop plan for assets below target score 85
npm run critics:loop -- --max-rounds 3 --target-score 85 --dry-run
```
