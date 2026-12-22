# Cairnfall - 32-Wave Campaign & Visual Escalation Matrix

Owned by `@doc-gdd`. Grounded directly in [`crates/cairnfall-sim/src/waves.rs`](../../crates/cairnfall-sim/src/waves.rs) and the 16 sculpted `sculta 0.4.7` 3D enemy models in `src/art/models/sculta/`.

## 1. Visual Difficulty Escalation Across 4 Acts
- **Act I: The Rim Watch (Waves 1-8, scale `0.68x-0.96x`, boss `1.22x`):** Scree-Runners, Ash-Hounds, Slag-Mites, Basalt-Backs, and Cinder-Kites descending from the North Flues.
- **Act II: The Rusted Levy (Waves 9-16, scale `0.88x-1.04x`, boss `1.34x`):** Rivet-Bulwarks, regenerative Briar-Maws, Censer-Bearers, Slag-Reavers, and Chitin-Matrons.
- **Act III: The Kiln March (Waves 17-24, scale `0.98x-1.18x`, boss `1.44x`):** Armored Kiln-Pinions, towering Gargoliths, Shard-Binder hexers, and mixed stone-and-air columns.
- **Act IV: The Cairnfall (Waves 25-32, scale `1.12x-1.48x`, boss `1.60x`):** Glass-Harriers, Foundry-Hulks, Oculum processions, and the fortress-scale **Cairn-Breaker**.

## 2. Enemy Skill Legend (Bitmask in `snapshot.buf[o + 11]`)
| Skill Flag | Mechanics | Player Counter |
| :--- | :--- | :--- |
| `Briar-Knit` (bit 0) | Continuous `% max_hp / sec` regeneration | Burst / sustained DPS focus (avoid weak chip damage) |
| `Kiln-Warmth` (bit 1) | Reduces brine slow penalty by `55%` | Maze length + raw DPS / pierce instead of pure slow |
| `Lattice-Shell` (bit 2) | Absorbs raw damage before armor & HP | High fire-rate / multi-target strip + burst finish |
| `Brood-Burst` (bit 3) | Spawns 2 fast Slag-Mites on death | Post-kill AoE (`Bombard`, `Brinewell`, `Cauldron`, `Arc-Crown`) |
| `Shatter-Rush` (bit 4) | Triggers `+45%` speed permanently below `50%` HP | Strong backline finish & deep maze turns |
| `Spore-Mist` (bit 5) | Pulses `+6% max_hp` heal within `2.2` cells every `2.5s` | Concentrated burst / armor-pierce snipers |
| `Cairn-Breaker` (bit 6) | Amber keystone boss aura, heavy seal damage (`5-8` Seals) | Full maze + T3 anti-armor & slow stack |
| `Enraged` / `Ash-Borne` (bit 7) | Ignores ground maze & flies straight to Keystone Cairn | Anti-air coverage (`Crowbow`, `Brinewell`, `Lance`, `Arc-Crown`, `Scorpion`, `Oculum`) |

## 3. Complete 32-Wave Pedagogical Table
| Wave | Act | Name | Composition | Key Stats / Skills | What It Tests |
| ---: | :---: | :--- | :--- | :--- | :--- |
| 1 | I | First Scree | `Scree-Runner x10` | `38 HP`, `0% arm` | Basic placement & opening maze |
| 2 | I | Rim Stragglers | `Scree-Runner x14` | `52 HP`, `5% arm` | Maze extension & dual-flue coverage |
| 3 | I | Ash-Hound Pack | `Ash-Hound x14` | `48 HP`, `2.45 spd` | Fast speed & corner-turn response |
| 4 | I | Quarry Backs | `Basalt-Back x10` | `96 HP`, `32% arm` | Early armor mitigation check |
| 5 | I | Slag-Mite Drift | `Slag-Mite x24` | `34 HP`, `0.28s int` | Early AoE splash & cadence check |
| 6 | I | Hound & Stone | `Basalt-Back x6 + Ash-Hound x12` | `30% arm + 2.40 spd` | Mixed-speed tank front + runner flank |
| 7 | I | Cinder-Kite Updraft | `Cinder-Kite x12` | `Ash-Borne`, `10% arm` | First flying wave: anti-air check |
| 8 | I | Breaker of the North Flue | `Cairn-Breaker x1 + Scree-Runner x8` | `Cairn-Breaker`, `Briar-Knit`, `1.22x` | Act I boss DPS + mild regen + escort |
| 9 | II | Riveted Line | `Rivet-Bulwark x14` | `45% arm` | Heavy armor: rewards armor pierce |
| 10 | II | Briar-Knit March | `Briar-Maw x12` | `Briar-Knit (2.5%/s)` | Punishes weak chip damage |
| 11 | II | Shatter-Rush Pack | `Ash-Hound x16 + Slag-Reaver x6` | `Shatter-Rush` | Fast pack + enraged breakers |
| 12 | II | The Censer Column | `Rivet-Bulwark x8 + Censer-Bearer x6` | `Spore-Mist`, `Lattice-Shell` | Shielded tanks backed by healers |
| 13 | II | High-Flue Sweep | `Cinder-Kite x14 + Kiln-Pinion x4` | `Ash-Borne`, `Kiln-Warmth` | Upgraded anti-air vs slow-resistant flyers |
| 14 | II | The Chitin Spill | `Slag-Mite x28 + Chitin-Matron x4` | `Brood-Burst` | Post-kill AoE swarm check |
| 15 | II | Slag-Reaver Charge | `Slag-Reaver x16` | `Shatter-Rush` | Enrage burst finish check |
| 16 | II | Twin Breakers & Censers | `Cairn-Breaker x2 + Censer-Bearer x4` | `Cairn-Breaker`, `Briar-Knit`, `Spore-Mist`, `1.34x` | Act II boss duo with healers |
| 17 | III | The Gargolith Column | `Gargolith x14` | `Kiln-Warmth`, `55% arm` | Counters pure slow stall |
| 18 | III | Deep-Flue Hatching | `Chitin-Matron x10 + Slag-Mite x16` | `Brood-Burst` | Extreme splitter AoE stress test |
| 19 | III | Kiln-Pinion Flight | `Kiln-Pinion x14` | `Ash-Borne`, `Kiln-Warmth`, `25% arm` | Slow-resistant armored air squadron |
| 20 | III | Iron & Glass Phalanx | `Rivet-Bulwark x12 + Shard-Binder x6` | `50% arm`, `Lattice-Shell`, `Spore-Mist` | Shield-strip + pierce + anti-heal |
| 21 | III | Stone & Cleaver | `Gargolith x8 + Slag-Reaver x16` | `Kiln-Warmth`, `Shatter-Rush` | Slow-resistant front + enraged flankers |
| 22 | III | Mended Brood | `Chitin-Matron x12 + Censer-Bearer x6` | `Brood-Burst`, `Spore-Mist`, `Lattice-Shell` | Healed splitters: sustain + burst AoE |
| 23 | III | Basalt & Updraft | `Gargolith x10 + Kiln-Pinion x10` | `Kiln-Warmth`, `Ash-Borne` | Simultaneous ground + air assault |
| 24 | III | The Fifth-Dynasty Collapse | `Cairn-Breaker x2 + Kiln-Pinion x8` | `Cairn-Breaker`, `Briar-Knit`, `Kiln-Warmth`, `1.44x` | Act III twin bosses + air escort |
| 25 | IV | Glass-Harrier Wing | `Glass-Harrier x12` | `Ash-Borne`, `Lattice-Shell`, `Shatter-Rush` | Endgame shielded speed air |
| 26 | IV | The Undying Foundry | `Foundry-Hulk x10 + Shard-Binder x6` | `65% arm`, `Briar-Knit`, `Spore-Mist` | Extreme armor + sustain |
| 27 | IV | Shatter-Spill Deluge | `Chitin-Matron x16 + Slag-Reaver x14` | `Brood-Burst`, `Shatter-Rush` | Chaotic split + enrage deluge |
| 28 | IV | Kiln-Forged Hulks | `Foundry-Hulk x14` | `68% arm`, `Kiln-Warmth`, `Briar-Knit` | Endgame tank-buster |
| 29 | IV | Oculum Procession | `Shard-Binder x12 + Glass-Harrier x10` | `Lattice-Shell`, `Spore-Mist`, `Ash-Borne` | Shielded mixed arms |
| 30 | IV | Black-Glass Sky | `Glass-Harrier x18 + Kiln-Pinion x10` | `Ash-Borne`, `Lattice-Shell`, `Kiln-Warmth` | Ultimate anti-air exam |
| 31 | IV | Vanguard of the Collapse | `Foundry-Hulk x10 + Shard-Binder x8 + Chitin-Matron x8` | `Briar-Knit`, `Kiln-Warmth`, `Lattice-Shell`, `Spore-Mist`, `Brood-Burst` | Full ground skill gauntlet |
| 32 | IV | The Cairnfall | `Cairn-Breaker x3 + Glass-Harrier x6 + Shard-Binder x4` | `ALL SKILLS`, `1.60x` boss | Final mastery exam -> `Victory` / `Endless` |
