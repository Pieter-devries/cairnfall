# Cairnfall: Northern Rim Art Direction Bible

- **Status:** LOCKED CANON (High-Pop Pass)
- **Visual North Star:** [`assets/cairnfall_banner.jpg`](../../assets/cairnfall_banner.jpg)
- **Setting:** Planet Caldera, Fifth-Dynasty Northern Rim Pass
- **Universe Alignment:** Grounded dark fantasy matching the Four Primal Humors (Cinder, Brine, Surge, Briar), Precursor Scarcity, tactile physical weight (soot, salt, wet iron, cracked stone), and dry deadpan gravity.
- **Owners:** `@art-director` (canon), `@art-sculptor` (28 `.sculta` to `.glb` models), `@art-camera` (canyon diorama, lighting, fog, VFX), `@code-ui-polish` (UI typography and basalt-brass HUD).

---

## 1. Visual Pillars

1. **Twilight Basalt Canyon Pass:** Jagged charcoal basalt crags frame a narrow Fifth-Dynasty pass beneath a bruised indigo-violet sky, pierced by cold silver moonlight and twin magenta-crimson fissures venting smoke from the North Flues.
2. **Instant `<200ms` Mobile Mazing Readability:** Ash-salted pale limestone buildable tiles (`#BCB9B4` / `#9F9D99`) sit sharply against dark charcoal cliffs (`#25242B` / `#16161C`). Side-by-side brine-cyan and ember-amber flow ribbons trace both routes clearly down to the warm lantern-amber Keystone Cairn at `390x844`.
3. **Banner-True Fortifications:** Every tower and landmark on the board echoes the silhouettes in `cairnfall_banner.jpg`: dry-stacked fieldstone cairns, circular glowing brine basins, verdigris copper lattice lightning spires, riveted cast-iron siege bombards, and cracked void-black obsidian monoliths.
4. **Precursor Scarcity & Salvaged Iron:** Ninety percent of the pass reads as mortal dynastic work: dressed stone, hammered brass, scorched timber, riveted iron, and verdigris bronze. Only the Obsidian Oculum and deep vent glass show alien seamless volcanic black glass with hairline ocular fractures.
5. **Zero Alpine Residue:** No snow caps, no pine needles, no white marble keeps, no ice blue stone, and no arctic cyan rock remain on any prop, tower, or enemy asset.

---

## 2. Locked High-Pop Naming Canon

All numeric IDs, mechanical stats, `.glb` filenames, and skill bitmask positions stay unchanged. Every `short` label fits on a single mobile dock button (`<= 9` characters). Zero em-dashes or en-dashes appear in any label or role string.

### 2.1 Core Setting Terms
| Concept | Locked Name | Glyph / Unit |
| :--- | :--- | :--- |
| Game Title | **Cairnfall** | N/A |
| Goal Bastion | **The Keystone Cairn** | `▲ 20` Seals |
| Spawn Gates | **North Flues** | Twin fissures at `(2,0)` and `(8,0)` |
| Currency | **Shards** | `◆` / `s` suffix (e.g. `135s`) |
| Factions | **Rim Orders** | 4 playable orders |
| Towers | **Works** | 4 Core + 1 Order Work per run |
| Air Trait | **Ash-Borne** | Ignores ground maze |
| Campaign Acts | **I: The Rim Watch** / **II: The Rusted Levy** / **III: The Kiln March** / **IV: The Cairnfall** | Waves 1 to 32 |

### 2.2 The 4 Rim Orders (Factions 0..3)
| ID | Key | Locked Name | 1-Line Identity | Unchanged Mechanical Passive |
| :---: | :--- | :--- | :--- | :--- |
| 0 | `drowned_oath` | **Drowned Oath** | Deep-brine keepers who drown the pass in freezing mineral fog. | `+25% slow duration & +12% brine damage` |
| 1 | `arc_saints` | **Arc-Saints** | Galvanic zealots who wind verdigris copper until the stone sings. | `+12% fire rate across all works` |
| 2 | `briar_graft` | **Briar-Graft** | Thorn-fed siegesmiths who strip every wreck for sharper bolts. | `85% salvage refund & +15% armor pierce` |
| 3 | `black_glass` | **Black-Glass** | Keepers of the cracked monolith who take their tithe in Shards. | `+15% range & +1 bonus Shard every 4 kills` |

### 2.3 The 8 Works (4 Core + 4 Order Signature Works)
| ID | Key | Model File | Locked Name | Mobile `short` | Order | Role String (UI-safe) |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | `arrow` | `tower_arrow` | **Crowbow** | `Crowbow` (7) | Core | `Fast iron-quarrel battery (air + ground)` |
| 1 | `frost` | `tower_frost` | **Brinewell** | `Brinewell` (9) | Core | `Chilled brine splash slow (air + ground)` |
| 2 | `cannon` | `tower_cannon` | **Slag-Bombard** | `Bombard` (7) | Core | `Heavy molten slag siege mortar (ground only)` |
| 3 | `arcane` | `tower_arcane` | **Quartz-Lance** | `Lance` (5) | Core | `Armor-piercing thermal beam (air + ground)` |
| 4 | `glacier` | `tower_glacier` | **Tide-Cauldron** | `Cauldron` (8) | Drowned Oath | `Deep-chill brine basin AoE (air + ground)` |
| 5 | `tesla` | `tower_tesla` | **Arc-Crown** | `Arc-Crown` (9) | Arc-Saints | `Galvanic chain-lightning spire (3/4/6 targets)` |
| 6 | `ballista` | `tower_ballista` | **Thorn-Scorpion** | `Scorpion` (8) | Briar-Graft | `Long-range barbed siege sniper (air + ground)` |
| 7 | `obelisk` | `tower_obelisk` | **Obsidian Oculum** | `Oculum` (6) | Black-Glass | `True-damage shattered glass monolith (AoE slow)` |

### 2.4 The 16 Enemies (Acts I to IV)
Model keys (`creep_scout` through `creep_overlord`) remain locked. **Gargolith** stays canonical from the broader Planet Caldera bestiary.

| ID | Act | Model Key | Locked Name | Silhouette Archetype |
| :---: | :---: | :--- | :--- | :--- |
| 0 | I | `creep_scout` | **Scree-Runner** | Hunched ash-cloak raider with pick-spike |
| 1 | I | `creep_wolf` | **Ash-Hound** | Lean soot-furred quadruped with bared iron teeth |
| 2 | I | `creep_beetle` | **Slag-Mite** | Low domed cinder-carapace swarm crawler |
| 3 | I | `creep_brute` | **Basalt-Back** | Broad shoulder-slab quarry breaker with iron maul |
| 4 | II | `creep_hawk` | **Cinder-Kite** | Ash-Borne glider with ember-tipped feather spans |
| 5 | II | `creep_shieldbearer` | **Rivet-Bulwark** | Heavy slab-tower shield wall with riveted iron helm |
| 6 | II | `creep_troll` | **Briar-Maw** | Regenerating vine-bound brute with petrified jaw |
| 7 | II | `creep_shaman` | **Censer-Bearer** | Hooded acolyte carrying swinging spore-mist brazier |
| 8 | III | `creep_berserker` | **Slag-Reaver** | Dual-cleaver fanatic cracked open with ember veins |
| 9 | III | `creep_broodmother` | **Chitin-Matron** | Six-legged armored carrier hauling hot slag egg sac |
| 10 | III | `creep_wyvern` | **Kiln-Pinion** | Armored furnace-winged Ash-Borne terror |
| 11 | III | `creep_golem` | **Gargolith** | Towering dynastic masonry colossus bound in iron straps |
| 12 | IV | `creep_lich` | **Shard-Binder** | Floating ossuary-ash hexer orbiting cracked crystal rings |
| 13 | IV | `creep_seraph` | **Glass-Harrier** | Four-winged black-glass blade flyer with glowing seams |
| 14 | IV | `creep_dreadnought` | **Foundry-Hulk** | Smokestack siege juggernaut with boiler chest furnace |
| 15 | IV | `creep_overlord` | **Cairn-Breaker** | Fortress-scale iron-and-basalt siege king with crown core |

### 2.5 The 8 Enemy Skills (Bitmask 0..7)
| Bit | Flag | Locked Name | Short Counter Hint |
| :---: | :--- | :--- | :--- |
| 0 | `REGEN` | **Briar-Knit** | Continuous HP regen: focus burst DPS |
| 1 | `FROST_WARD` | **Kiln-Warmth** | `55%` slow resistance: lengthen maze + raw DPS |
| 2 | `MAGIC_SHIELD` | **Lattice-Shell** | Absorptive shield: high cadence strip + pierce |
| 3 | `SPLITTER` | **Brood-Burst** | Spawns 2 fast Slag-Mites on death: post-kill AoE |
| 4 | `HASTE_SURGE` | **Shatter-Rush** | `+45%` speed below `50%` HP: backline finish |
| 5 | `AURA_HEAL` | **Spore-Mist** | Pulses `+6%` max HP heal (`2.2` cells): snipe healer |
| 6 | `BOSS` | **Cairn-Breaker** | Boss crown aura, heavy Seal loss (`5 to 8` Seals) |
| 7 | `ENRAGED_ACTIVE` | **Enraged** | Runtime flag active once Shatter-Rush triggers |

### 2.6 The 32 Waves
| Wave | Act | Locked Name | Wave | Act | Locked Name |
| ---: | :---: | :--- | ---: | :---: | :--- |
| 1 | I | First Scree | 17 | III | The Gargolith Column |
| 2 | I | Rim Stragglers | 18 | III | Deep-Flue Hatching |
| 3 | I | Ash-Hound Pack | 19 | III | Kiln-Pinion Flight |
| 4 | I | Quarry Backs | 20 | III | Iron & Glass Phalanx |
| 5 | I | Slag-Mite Drift | 21 | III | Stone & Cleaver |
| 6 | I | Hound & Stone | 22 | III | Mended Brood |
| 7 | I | Cinder-Kite Updraft | 23 | III | Basalt & Updraft |
| 8 | I | Breaker of the North Flue | 24 | III | The Fifth-Dynasty Collapse |
| 9 | II | Riveted Line | 25 | IV | Glass-Harrier Wing |
| 10 | II | Briar-Knit March | 26 | IV | The Undying Foundry |
| 11 | II | Shatter-Rush Pack | 27 | IV | Shatter-Spill Deluge |
| 12 | II | The Censer Column | 28 | IV | Kiln-Forged Hulks |
| 13 | II | High-Flue Sweep | 29 | IV | Oculum Procession |
| 14 | II | The Chitin Spill | 30 | IV | Black-Glass Sky |
| 15 | II | Slag-Reaver Charge | 31 | IV | Vanguard of the Collapse |
| 16 | II | Twin Breakers & Censers | 32 | IV | The Cairnfall |

---

## 3. Master Color & Material Palette (`assets/cairnfall_banner.jpg`)

Every hex value is sampled directly from the locked banner. Linear floats are provided for `palette.js`, GLSL shaders, and `.sculta` materials (`sRGB` calibrated).

### 3.1 Environment & Atmospheric Palette
| Role | Hex | RGB `(0..1)` | Notes |
| :--- | :--- | :--- | :--- |
| Twilight Zenith Sky | `#1A1B29` | `(0.10, 0.11, 0.16)` | Bruised indigo-violet zenith |
| Storm Cloud Mid | `#2B2A3E` | `(0.17, 0.16, 0.24)` | Rolling overcast shelf |
| Valley Fog Haze | `#3D3C4F` | `(0.24, 0.24, 0.31)` | Distance aerial perspective |
| Silver Moon Bloom | `#9BA8BA` | `(0.61, 0.66, 0.73)` | Upper-left cloud break light |
| North Flue Hot Core | `#E84282` | `(0.91, 0.26, 0.51)` | Incandescent magenta-crimson fissure |
| North Flue Mid Glow | `#B0255E` | `(0.69, 0.15, 0.37)` | Reflected canyon wall magma glow |
| North Flue Soot Plume | `#6E495C` | `(0.43, 0.29, 0.36)` | Rising ash cloud lit from below |
| Basalt Cliff Deep | `#16161C` | `(0.09, 0.09, 0.11)` | Columnar fracture shadow face |
| Basalt Cliff Mid | `#25242B` | `(0.15, 0.14, 0.17)` | Primary flank & drop-wall rock |
| Basalt Cliff Ridge | `#3A3841` | `(0.23, 0.22, 0.25)` | Moonlit bevel edges & retaining crests |
| Retaining Wall Iron | `#4D4844` | `(0.30, 0.28, 0.27)` | Riveted palisade & iron brackets |
| Limestone Tile Light | `#BCB9B4` | `(0.74, 0.73, 0.71)` | Buildable plateau alternating tile A |
| Limestone Tile Ash | `#9F9D99` | `(0.62, 0.62, 0.60)` | Buildable plateau alternating tile B |
| Limestone Tile Shade | `#777678` | `(0.47, 0.46, 0.47)` | Tile bevel grout & recessed seams |
| Track Mud & Ochre | `#8C7A63` | `(0.55, 0.48, 0.39)` | Worn central pass & dry grass roots |
| Dead Scrub Grass | `#6E5F47` | `(0.43, 0.37, 0.28)` | Sparse wind-flattened tufts |

### 3.2 Focal Emissive & Gameplay Contrast Tokens
| Role | Hex | RGB `(0..1)` | Notes |
| :--- | :--- | :--- | :--- |
| Left Flue Path Ribbon | `#4DF0EA` | `(0.30, 0.94, 0.92)` | Cold brine-cyan route (left half of trunk) |
| Right Flue Path Ribbon | `#F5B34C` | `(0.96, 0.70, 0.30)` | Ember-amber route (right half of trunk) |
| Keystone Cairn Core | `#F5B847` | `(0.96, 0.72, 0.28)` | Warm lantern-amber bastion beacon |
| Drifting Embers | `#F28D38` | `(0.95, 0.55, 0.22)` | Ambient sparks & bombard muzzle blasts |
| Brine Pool Core | `#4DF0EA` | `(0.30, 0.94, 0.92)` | Brinewell & Tide-Cauldron liquid surface |
| Brine Pool Rim | `#1E969C` | `(0.12, 0.59, 0.61)` | Submerged stone shelf falloff |
| Galvanic Arc Core | `#B0F8FF` | `(0.69, 0.97, 1.00)` | Arc-Crown spark core |
| Galvanic Arc Halo | `#52D6EB` | `(0.32, 0.84, 0.92)` | Arc-Crown outer discharge fork |
| Oculum Fracture | `#D64294` | `(0.84, 0.26, 0.58)` | Obsidian Oculum hairline cracks & shards |
| Valid Ghost Ring | `#38EB8F` | `(0.22, 0.92, 0.56)` | Crisp placement confirm |
| Invalid Ghost Ring | `#FA4257` | `(0.98, 0.26, 0.34)` | Blocked flue / zero-path warning |

### 3.3 Core PBR Material Swatches (`.sculta`)
| Material Class | Albedo Hex | Metallic | Roughness | Usage |
| :--- | :--- | :---: | :---: | :--- |
| Ash Fieldstone | `#8E8A80` | `0.04` | `0.86` | Dry-stacked cairns, masonry plinths |
| Dressed Basalt | `#2C2A31` | `0.10` | `0.78` | Bastion walls, monolith steps, cliff rocks |
| Dark Cast Iron | `#383333` | `0.82` | `0.34` | Bombard barrel, bands, rivets, flue collar |
| Brushed Forged Steel | `#64605C` | `0.86` | `0.28` | Quarrel heads, torsion springs, armor trim |
| Weathered Brass | `#B89042` | `0.85` | `0.28` | Ward bands, calipers, lantern cages, finials |
| Verdigris Bronze | `#3E5C54` | `0.65` | `0.42` | Arc-Crown lattice, brine valves, pipes |
| Oxidized Copper | `#7E4F37` | `0.82` | `0.30` | Coils, windings, rivets, heat shields |
| Charred Heartwood | `#4A372A` | `0.05` | `0.82` | Bombard carriage, Crowbow frame, Scorpion rail |
| Void-Black Glass | `#111018` | `0.42` | `0.10` | Obsidian Oculum, Glass-Harrier blades |
| Ash-Leather / Hide | `#4C3E34` | `0.04` | `0.84` | Act I raiders, hounds, straps |
| Bone-Ash | `#C4BCA8` | `0.06` | `0.68` | Horns, rib-cages, Shard-Binder masks |
| Briar-Rot / Sap | `#3B7A57` | `0.10` | `0.58` | Briar-Maw vines, barbed bolts, spore glow |

---

## 4. The 4 Rim Order Material Languages

| Rim Order | Silhouette Motif | Primary Metals & Stone | Emissive / VFX Hue | Signature Work |
| :--- | :--- | :--- | :--- | :--- |
| **Drowned Oath** | Low round sunken stone vessels, thick riveted lips, venting steam plumes | Ash fieldstone `#5B5752`, verdigris bronze `#3E5C54`, mineral brine crust `#9DAEB0` | `#4DF0EA` (brine cyan) + `#1E969C` (deep teal rim) | **Tide-Cauldron** |
| **Arc-Saints** | Tall tapered open-truss lattice masts topped by twin-prong discharge crowns | Verdigris bronze `#3E5C54`, oxidized copper `#7E4F37`, dark iron `#383333` | `#B0F8FF` (arc white-cyan) + `#52D6EB` (spark blue) | **Arc-Crown** |
| **Briar-Graft** | Low squat timber-and-steel torsion engines studded with hooked iron thorns | Charred heartwood `#4A372A`, hammered steel `#64605C`, weathered brass `#B89042` | `#45D993` (briar-sap emerald) + `#94E8B6` (barb trail) | **Thorn-Scorpion** |
| **Black-Glass** | Razor-edged four-sided obsidian slabs hovering slightly above stepped basalt plinths | Void-black volcanic glass `#111018`, dressed basalt `#2C2A31`, dark pewter `#46434F` | `#E04A98` (ocular magenta) + `#8C2360` (fracture dim) | **Obsidian Oculum** |

---

## 5. Exact 3D Sculpt Briefs (`@art-sculptor`)

All 28 `.sculta` files in `src/art/models/sculta/` keep their **exact existing filenames** and output matching `.glb` files. Every script uses `units("m")`, **Z-up** orientation, base grounded strictly at `z = 0`, single-tile footprint contained within `0.86 x 0.86 m` (except props on border cells or boss scales), and passes watertight manifold checks (`WT=ok NM=0 B=0` via `sculta 0.4.7` `bevel()`, `cut()`, `shell()`, `revolve()`).

### 5.1 Environment & Landmark Props (4 Files)

| File (Keep Exact Name) | New Subject | Height / Footprint | Exact Sculpt & Material Brief |
| :--- | :--- | :--- | :--- |
| `prop_frost_pine.sculta` | **Dry-Stacked Stone Cairn** | `H = 1.18 m`, `Ø = 0.68 m` | **ZERO pine needles, ZERO wood trunk, ZERO snow.** Build 8 to 10 tapered, slightly offset chamfered polygon fieldstone courses (`#8E8A80` / `#6E6A63` / `#7C786F`), wider flat base slabs settling into ash scree, topped by a single tilted capstone. Wrap one recessed brass ward collar (`#B89042`, metallic `0.85`) around course 5 with 2 tiny ember-amber rune slits (`#F28D38`) facing front so the cairn reads warm against twilight basalt. |
| `prop_glacier_rock.sculta` | **Cracked Volcanic Basalt Megalith** | `H = 0.84 m`, `W = 0.88 m` | **ZERO snow cap, ZERO blue tundra tone.** Sculpt 3 interlocking columnar basalt shards angled unevenly out of the tile (`#1C1B21`, `#2C2A31`, `#3A3841`), using beveled vertical ribs and sharp sheared tops. Carve one diagonal fissure channel down the hero face inset with a recessed ember-orange molten slag seam (`#F28D38` low roughness `0.15`) barely hinting at heat below the crust. |
| `prop_ice_sanctum.sculta` | **The Keystone Cairn** | `H = 1.62 m`, `W = 0.96 m` | **ZERO white marble, ZERO icy blue dome or cyan crystal.** Fortified dark basalt bastion: stepped octagonal plinth (`#2C2A31`), four heavy corner iron piers (`#383333`) with beveled crenellations and brass corner clamps (`#B89042`), central recessed circular iron brazier rim ringing four arched buttresses. Suspended inside the iron ribs floats a carved chamfered diamond monolith core glowing warm **lantern-amber** (`#F5B847`, roughness `0.10`), circled by a thin tilted brass gimbal ring. |
| `prop_spawn_rift.sculta` | **North Flue** | `H = 1.48 m`, `W = 0.94 m` | Ruptured twin volcanic basalt crag gate matching the glowing canyon valley in `cairnfall_banner.jpg`. Two jagged, inward-leaning cleaved rock spires (`#16161C` / `#25242B`) anchored by a heavy riveted cast-iron containment collar (`#383333` with brass flange bolts `#B89042`) spanning the upper mouth. Inset a recessed jagged vertical vent cavity blazing hot **magenta-crimson** (`#E84282` core, `#B0255E` upper spill) so ground and air units visibly erupt out of a broken planetary flue. |

### 5.2 The 8 Works / Towers (8 Files)

Every tower sits on a distinct silhouette plinth (square masonry for Crowbow/Scorpion, sunken circular ring for Brinewell/Tide-Cauldron, bolted octagonal apron for Slag-Bombard/Arc-Crown, stepped basalt slab for Quartz-Lance/Obsidian Oculum).

| File | Work Name | Height / Footprint | Exact Sculpt & Material Brief |
| :--- | :--- | :--- | :--- |
| `tower_arrow.sculta` | **Crowbow** | `H = 1.24 m`, `W = 0.78 m` | Square chamfered ash-stone footing (`#7C786F`), squat timber-and-iron tripod turret frame (`#4A372A` / `#383333`) with angled iron bracing plates (NO blue pitched roof!). Top carries a compact twin-arm repeating quarrel rack of forged steel (`#64605C`), wound brass ratchet drum (`#B89042`), and a cluster of 3 steel bolt-tips aimed forward along `+X`. |
| `tower_frost.sculta` | **Brinewell** | `H = 0.56 m`, `Ø = 0.84 m` | **Banner-matched sunken cyan brine basin (Core).** Low circular ring of fitted weathered stone voussoirs (`#5B5752` / `#7C786F`) banded by two riveted iron hoops (`#383333`) and one brass pressure spigot (`#B89042`). Cut a crisp recessed bowl (`shell()`/`cut()`) filled slightly below the lip with a flat luminous **cyan brine pool** (`#4DF0EA`, roughness `0.06`) bordered by a dark wet teal inner shelf (`#1E969C`). Optional low stone lip notches give instant read at steep camera angles. |
| `tower_cannon.sculta` | **Slag-Bombard** | `H = 0.92 m`, `W = 0.84 m` | **Banner-matched cast-iron siege mortar.** Heavy limestone anchor slab (`#7C786F`), chunky stepped charred heartwood carriage (`#4A372A`) reinforced with flat iron cheek straps and brass trunnion bolts (`#B89042`). Cradle a short, wide, brutal flared cast-iron bombard barrel (`#383333`, metallic `0.85`) angled up at `38°` toward `+X`, with two heavy reinforcing muzzle rings and a warm orange-amber slag glow deep inside the recessed bore (`#F28D38`). |
| `tower_arcane.sculta` | **Quartz-Lance** | `H = 1.40 m`, `Ø = 0.78 m` | Hexagonal dressed basalt pedestal (`#2C2A31`) with three sweeping forged-iron tripod jaws (`#383333` / `#64605C`) clasping a tall, faceted hexagonal clear-amber-violet quartz prism (`#C76BFF` mid, `#E9B8FF` inner core, roughness `0.08`). Add a thin rotating-looking brass aperture ring (`#B89042`) mid-height so it reads as an ancient optical beam instrument salvaged from a mountain flue, not a wizard crystal stick. |
| `tower_glacier.sculta` | **Tide-Cauldron** | `H = 0.86 m`, `Ø = 0.90 m` | **Banner-matched Hero Brine Basin (Drowned Oath).** Massive double-tiered stone and iron caldera cauldron dwarfing the Brinewell: dark iron buttress ribs (`#383333`), verdigris bronze manifold pipes (`#3E5C54`) curving into the lip, brass pressure gauge dial (`#B89042`), and a wide brimming abyssal cyan brine surface (`#4DF0EA`) crowned by 3 small jutting salt-mineral crystal fins around the outer rim (never tall ice spires!). |
| `tower_tesla.sculta` | **Arc-Crown** | `H = 1.68 m`, `W = 0.78 m` | **Banner-matched Hero Copper Lightning Spire (Arc-Saints).** Tallest tower in the game. Flared square basalt plinth (`#2C2A31`) anchored by brass grounding rods, tapered open-frame 4-leg **verdigris bronze & oxidized copper lattice mast** (`#3E5C54` / `#7E4F37`) tied by horizontal cross-braces (`box()` struts forming clean daylight gaps!). Crown with two tiered copper insulator collars, a wide riveted brass collector platform, and a sharp twin-prong halo discharge crown glowing pale ice-cyan (`#B0F8FF`). |
| `tower_ballista.sculta` | **Thorn-Scorpion** | `H = 1.02 m`, `W = 0.86 m` | Low octagonal granite & iron base (`#4C4946` / `#383333`) with heavy heartwood winch pedestal (`#4A372A`). Long grooved firing rail tilted `14°` upward toward `+X`, wide swept laminated steel-and-briar torsion bow arms (`#64605C` / `#3B7A57`) braced by vertical brass torsion drums (`#B89042`), twin toothed crank wheels, and one oversized barbed emerald-steel lance loaded in the track (`#45D993` tip). |
| `tower_obelisk.sculta` | **Obsidian Oculum** | `H = 1.56 m`, `W = 0.78 m` | **Banner-matched Hero Monolith (Black-Glass).** Stepped dark basalt plinth (`#2C2A31` / `#1C1B21`) inlaid with faint pewter corner clamps. Rising from a narrow collar hovers a razor-sharp, four-sided tapered **void-black volcanic glass obelisk** (`#111018`, metallic `0.42`, roughness `0.10`) with crisp beveled chamfer edges catching cool silver moonlight. Split the obelisk face with one recessed diagonal seam and floating core shard glowing **ocular magenta-rose** (`#D64294`). |

### 5.3 The 16 Enemies: Act I to IV Material & Silhouette Escalation (16 Files)

**Global Creep Rules:**
- Purge **100%** of old icy-blue hides, glacier granite, frost orbs, white-blue fur, and sky-blue hawk feathers.
- Readability rule: against pale ash-limestone tiles (`#BCB9B4` / `#9F9D99`), enemy **bodies stay dark and grounded** (`#1A181E` to `#5C4E42`) while **Act highlights and skill tells pop cleanly** (Act I warm rust/bone; Act II oxidized bronze + briar green; Act III furnace slag orange; Act IV void-black glass + magenta-crimson/brass-gold).
- Facing convention: front faces `+X`, bottom rests cleanly at `z = 0` (airborne units hover visibly via base offset `z = 0.25 to 0.45` inside their sculpt or runtime lift).

| File | Act | Locked Name | Height / Scale | Material & Silhouette Escalation Brief |
| :--- | :---: | :--- | :---: | :--- |
| `creep_scout.sculta` | I | **Scree-Runner** | `0.78x` | Lean hunched bipedal scavenger in ash-brown wool/leather cloak (`#4C3E34`), iron rimmed skull-hood (`#383333`), bone mask plate (`#C4BCA8`), angled forward with a scavenged iron pick. |
| `creep_wolf.sculta` | I | **Ash-Hound** | `0.84x` | Low predatory quadruped: charcoal soot-fur body (`#2E2926`), gaunt angled spine, pale bone-ash rib ridge (`#9E9382`), riveted brass muzzle collar (`#B89042`), ember eyes (`#F28D38`). |
| `creep_beetle.sculta` | I | **Slag-Mite** | `0.68x` | Low fast scuttling beetle: dark slag-iron domed carapace (`#2A2426`), 6 stubby iron legs, glowing warm-ember rear furnace vent (`#F28D38`) instead of cyan chitin! |
| `creep_brute.sculta` | I | **Basalt-Back** | `0.96x` | Wide hulking silhouette: thick ash-grey hide (`#4A4440`), lashed basalt shoulder slabs (`#25242B`) bound by iron straps (`#383333`), stubby bone horns (`#C4BCA8`), dragging a square quarry maul. |
| `creep_hawk.sculta` | II | **Cinder-Kite** | `0.88x` | Swept angular Ash-Borne glider: soot-black body (`#221E24`), wide tattered ash-slate wings (`#3F3A40`) edged with smoldering ember tips (`#E87A35`), hooked brass-grey beak. |
| `creep_shieldbearer.sculta` | II | **Rivet-Bulwark** | `0.98x` | Towering slab shield dominates `+X` front face: oxidized dark iron tower shield (`#383333`) with brass rivet grid (`#B89042`) and central sight slit glowing dull ember (`#D96B27`); heavy dark-iron helm and greaves behind. |
| `creep_troll.sculta` | II | **Briar-Maw** | `1.04x` | Hunched regenerating beast: dark peat-olive hide (`#2F3A32`), asymmetric gnarled back hump sprouted with barbed petrified roots (`#4A372A`) and bright **briar-sap green spore pods** (`#45D993`) signaling Briar-Knit regen. |
| `creep_shaman.sculta` | II | **Censer-Bearer** | `0.94x` | Tall hooded acolyte in tattered soot-burgundy vestments (`#3D252E`), weathered brass mitre/hood rim (`#B89042`), raised iron staff holding a pierced swinging **emerald-green spore-mist censer** (`#45D993`). |
| `creep_berserker.sculta` | III | **Slag-Reaver** | `0.98x` | Aggressive forward-leaning raider in dark bronze pauldrons (`#5E4532`), scarred ash skin (`#594D46`), twin notched furnace-heated cleavers glowing orange-red (`#E85D2A`), cracked ember chest plate signaling Shatter-Rush. |
| `creep_broodmother.sculta` | III | **Chitin-Matron** | `1.06x` | Wide menacing 6-legged iron-chitin arachnid (`#241F22` carapace, `#423836` plated legs) towing a massive translucent amber-crimson **molten egg sac** (`#E05A2B` core, `#8A281E` ribs) signaling Brood-Burst splits! |
| `creep_wyvern.sculta` | III | **Kiln-Pinion** | `1.12x` | Heavy armored Ash-Borne dragon-kite: riveted basalt chest scales (`#2C2A31`), broad ribbed bronze-iron bat wings (`#4C3A32` frame, `#6B3424` glowing heat membrane), twin flue-vent horns trailing ember heat (`#F28D38`). |
| `creep_golem.sculta` | III | **Gargolith** | `1.18x` | **Canonical Fifth-Dynasty stone titan:** stacked blocky weathered basalt masonry torso (`#2C2A31` / `#4A4644`), heavy iron repair brackets and corner bolts (`#383333` / `#B89042`), recessed furnace-amber core slit in chest (`#F5A623`), slab pillar fists. Zero sapphire/glacier crystal! |
| `creep_lich.sculta` | IV | **Shard-Binder** | `1.12x` | Hovering shrouded prelate in void-charcoal tattered robes (`#18141E`), pale bone-ash death mask (`#C4BCA8`), orbiting ring of three tilted dark obsidian shards cracked with **magenta ocular seams** (`#D64294`) signaling Lattice-Shell + Spore-Mist. |
| `creep_seraph.sculta` | IV | **Glass-Harrier** | `1.22x` | Menacing four-winged X-silhouette flyer: sleek dart body of void-black volcanic glass (`#111018`), razor blade-wings etched with sharp **crimson-magenta fracture edges** (`#E84282`), brass crown harness (`#B89042`). |
| `creep_dreadnought.sculta` | IV | **Foundry-Hulk** | `1.32x` | Hulking walking blast-furnace: blackened riveted steel armor hull (`#1E1C21`), twin vertical brass-banded **exhaust smokestacks** behind the shoulders, wide barred furnace grate across the chest blazing hot molten orange-gold (`#F58220`). |
| `creep_overlord.sculta` | IV | **Cairn-Breaker** | `1.48x` | **Fortress-scale boss colossus (tallest unit on the board).** Massive dark basalt-and-black-iron warlord (`#16141B` / `#28242C`), spiked horned iron crown dusted in weathered gold (`#D4A43C`), glowing **magenta-crimson rift heart** (`#E84282`) caged behind chest bars, twin jagged shoulder exhaust spikes, and a floating shattered amber-magenta halo behind the helm! Zero ice shoulders or blue-white armor! |

---

## 6. Canyon Diorama, Lighting, Fog & VFX Rules (`@art-camera`)

### 6.1 Canyon Diorama Geometry (Echoing `cairnfall_banner.jpg`)
1. **Sky Dome / Gradient Backdrop:** Curved sky hemisphere spanning zenith `#1A1B29` through storm-cloud violet `#2B2A3E` down to hazy horizon `#3D3C4F`. Include a soft off-center upper-left silver moonlight bloom (`#9BA8BA`) and a subtle low magenta-crimson horizon wash (`#B0255E` at low opacity) directly behind the twin North Flues.
2. **Jagged Flanking & North Canyon Walls:** Replace any flat rectangular border plane with low-poly faceted basalt cliff ridges climbing steeply on the Left (`x < -1.8`), Right (`x > GRID_COLS + 1.8`), and North (`z < -1.4`) sides. At the North gap between the two North Flues (`col 2` and `col 8`), carve twin vertical crag walls split by jagged **glowing magenta-crimson fissure veins** (`#E84282` / `#B0255E`). Keep walls strictly **outside** camera sightlines so zero tiles are occluded from either desktop or mobile pitch!
3. **Low Crenellated Retaining Walls:** Run low weathered basalt-and-iron retaining ramparts (`#25242B` / `#4D4844`, height `~0.42 m`) along the Left and Right outer ledges just beyond the buildable rim apron, framing the battlefield like a real fortified mountain pass.
4. **Side-by-Side Split Path Ribbons (Fixes Center-Trunk Overlap):** On shared tiles where the left and right North Flue routes overlap down the center lane, offset the **left brine-cyan ribbon** (`#4DF0EA`) `-0.14` units perpendicular and the **right ember-amber ribbon** (`#F5B34C`) `+0.14` units perpendicular (twin crisp 2-strand ribbons with subtle directional chevrons). Both paths stay 100% distinct from spawn to Keystone Cairn.
5. **Buildable Limestone Plateau:** Keep checkerboard contrast crisp (`#BCB9B4` vs `#9F9D99`) with thin recessed basalt-ash seams (`#777678`), sitting cleanly on a stepped charcoal cliff skirt (`#16161C` / `#25242B`).

### 6.2 Lighting & Atmospheric Fog Rig
- **Key Light (Silver-Warm Rim Moonlight):** Directional `[0.48, 0.78, 0.40]`, color `#E8E2D5` (restrained cool-warm silver so pale limestone stays readable without turning garish orange or icy blue).
- **Hemisphere Sky Fill:** Bruised twilight `#4C4761`.
- **Ground Bounce:** Warm dark basalt `#241E22`.
- **3 Local Point Lights (Pool / Static):**
  1. **North Flue Left (`col 2, row 0`):** Magenta-crimson `#E84282`, short falloff (`r = 4.2`), subtle flicker (`±8%`).
  2. **North Flue Right (`col 8, row 0`):** Magenta-crimson `#E84282`, short falloff (`r = 4.2`), offset phase flicker.
  3. **Keystone Cairn (`col 5, row 15`):** Warm lantern-amber `#F5B847`, warm radius (`r = 4.8`), steady breathing pulse.
- **Distance Fog:** Soft exponential or linear twilight haze (`#2B2A3E` to `#3D3C4F`) starting *behind* row 0 (`north cliff valley`) so the distant fissure feels vast while all 11x16 gameplay tiles keep 100% crisp contrast.

### 6.3 Ambient & Combat VFX Rules
- **Drifting Pass Embers:** Lightweight instanced/point particle bed (`40 to 60` tiny orange-amber sparks `#F28D38` drifting slowly diagonally upward from north to south across the flanks; capped low for smooth 60fps mobile WebGL2).
- **Brine Steam Wisps:** Soft low-alpha pale cyan rings rising gently above `Brinewell` and `Tide-Cauldron` pools.
- **Arc-Crown Lightning:** Twin-strand jagged cyan bolts (`#B0F8FF` core + `#52D6EB` outer arc) snapping between chained targets (`3 / 4 / 6` hops).
- **Boss Bar:** Sleek top-center basalt-and-brass boss health plate appearing when any `Cairn-Breaker` enters the pass, with crimson-amber HP fill and subtle gold corner brackets.
- **Shard Popups:** Tiny crisp floating `+4s` amber text sprites fading upward over kills (`#F5B847`, never cluttering mobile sightlines).
- **Tower Projectile Hues (`palette.js`):**
  - `0 Crowbow`: `#EDE0B8` (steel-brass bolt)
  - `1 Brinewell`: `#4DF0EA` (chilled brine glob)
  - `2 Slag-Bombard`: `#F28D38` (molten slag shell)
  - `3 Quartz-Lance`: `#C76BFF` (focused thermal beam)
  - `4 Tide-Cauldron`: `#29D9D5` (abyssal brine wave)
  - `5 Arc-Crown`: `#B0F8FF` (galvanic chain arc)
  - `6 Thorn-Scorpion`: `#45D993` (barbed briar-steel lance)
  - `7 Obsidian Oculum`: `#E84282` (shattered obsidian shard)

### 6.4 Mobile & Desktop Framing Invariants
- Keep `fitDefaultCamera()` solving exact bounding box fit across `1440x900`, `1280x720`, and `390x844` so **all 11 columns x 16 rows**, both **North Flues**, the full **Keystone Cairn**, and the front basalt cliff skirt remain uncropped with `0px` canvas backing vs CSS x DPR mismatch.
- New flanking canyon ridges and retaining walls sit **outside** gameplay bounds and never obstruct touch-picking on columns `0` or `10`.

---

## 7. Typography & UI Craft Rules (`@code-ui-polish`)

### 7.1 Type Pairing & Hierarchy
- **Display / Headers / Titles:** Carved engraved serif (`Cinzel`, fallback `'Palatino Linotype', 'Book Antiqua', Georgia, serif`) in uppercase or title case with generous tracking (`0.04em to 0.08em`) for `Cairnfall`, Rim Order names, Wave banners, and End-of-Run titles.
- **UI Labels, Costs, Rules & Stats:** Crisp geometric sans-serif (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`) with `font-variant-numeric: tabular-nums` on Shards (`135s`), Seals (`20`), Wave (`0/32`), Path (`18`), and tower stats.
- **Flavor Subtext (when shown):** Muted warm-stone serif italic (`#A89E91`) separated strictly beneath mechanical rules lines by a fine brass hairline (`rgba(196, 174, 138, 0.22)`). Never mix lore prose and numbers in the same sentence.

### 7.2 Weathered Basalt & Brass Surface Tokens
- `--bg`: `#0E0D12` (deep obsidian basalt void)
- `--panel`: `rgba(20, 18, 25, 0.90)` (dark slate glass with subtle top specular hairline)
- `--border`: `rgba(196, 174, 138, 0.22)` (aged brass bezel)
- `--border-strong`: `rgba(245, 184, 71, 0.55)` (active amber keystone selection)
- `--text`: `#ECE5D8` (warm ash-parchment primary text, high contrast `>12:1` on `--panel`)
- `--muted`: `#A89E91` (weathered limestone secondary text)
- `--accent-gold`: `#F5B847` (Keystone amber: Shards, Confirm, Upgrade, Victory)
- `--accent-brine`: `#4DF0EA` (Drowned Oath / Brinewell / Left flue)
- `--accent-arc`: `#8CECF5` (Arc-Saints / Arc-Crown)
- `--accent-briar`: `#45D993` (Briar-Graft / Thorn-Scorpion)
- `--accent-glass`: `#E04A98` (Black-Glass / Obsidian Oculum / North Flues)

### 7.3 Layout & Purity Contracts
- **Mobile (`390x844`):** Single-line top HUD badges (`white-space: nowrap`, zero wrap, zero horizontal overflow), bottom thumb-zone 5-card Work dock using 1-word `short` labels (`<= 9` chars), floating amber confirm button during placement preview.
- **Desktop (`>= 900px`):** Persistent right-hand inspector rail with 2-column Work dock where the 5th **Order Signature Work** button spans full-width (`grid-column: 1 / -1`) as the hero action card.
- **Copy Purity:** Zero em-dashes (`\u2014`) or en-dashes (`\u2013`) in any UI file, zero generic pop-fantasy clichés, zero AI filler words, and zero dry utility-guild terminology.

---

## 8. Asset Acceptance Gate
- Every `.sculta` rebuild passes `npm run build:models:sculta` with `WT=ok NM=0 B=0` and quad-view inspection verifying zero leftover snow, pine needles, white marble, or icy-blue textures.
- `tests/unslop.test.js` stays green across `index.html`, `src/shared/constants.js`, `src/code/ui/controller.js`, `docs/gdd/GAME_DESIGN.md`, `docs/gdd/WAVES_32.md`, and `docs/art/ART_DIRECTION.md`.
- Live headless Chrome WebGL2 captures across `1440x900`, `1280x720`, and `390x844` verify side-by-side split path ribbons, drifting embers, glowing North Flues, amber Keystone Cairn, basalt canyon silhouette, and `0px` canvas aspect drift.
