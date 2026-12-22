/**
 * Cairnfall Northern Rim palette tokens sampled directly from assets/cairnfall_banner.jpg
 * and enriched for WotLK moody twilight-obsidian + warm amber brazier + icy brine-cyan VFX.
 * Owned by @art-vfx. Strict erasable TypeScript.
 */

export type RgbTuple = readonly [number, number, number];
export type RgbaTuple = readonly [number, number, number, number];

export interface PaletteSpec {
  readonly skyTop: RgbaTuple;
  readonly skyMid: RgbaTuple;
  readonly skyHorizon: RgbaTuple;
  readonly fogColor: RgbaTuple;
  readonly moonBloom: RgbTuple;
  readonly auroraCyan: RgbTuple;

  readonly snowLight: RgbaTuple;
  readonly snowAlt: RgbaTuple;
  readonly tileGrout: RgbaTuple;
  readonly trackOchre: RgbaTuple;
  readonly tundraBorder: RgbaTuple;
  readonly cliffDark: RgbaTuple;
  readonly cliffRidge: RgbaTuple;
  readonly obsidianDark: RgbaTuple;
  readonly frostRime: RgbaTuple;
  readonly wallIron: RgbaTuple;
  readonly brassTrim: RgbaTuple;
  readonly verdigris: RgbaTuple;

  readonly spawnGlow: RgbaTuple;
  readonly spawnMid: RgbaTuple;
  readonly goalGlow: RgbaTuple;
  readonly brazierCore: RgbaTuple;
  readonly brazierOuter: RgbaTuple;
  readonly ember: RgbaTuple;
  readonly ashSmoke: RgbaTuple;
  readonly scorchDark: RgbaTuple;
  readonly frostDecal: RgbaTuple;

  readonly pathLeft: RgbaTuple;
  readonly pathRight: RgbaTuple;
  readonly validGhost: RgbaTuple;
  readonly fundsGhost: RgbaTuple;
  readonly occupiedGhost: RgbaTuple;
  readonly invalidGhost: RgbaTuple;
  readonly selectRing: RgbaTuple;
  readonly buildDust: RgbaTuple;
  readonly guideTower: RgbaTuple;
  readonly guideRock: RgbaTuple;

  readonly sunDir: RgbTuple;
  readonly sunColor: RgbTuple;
  readonly rimColor: RgbTuple;
  readonly ambientSky: RgbTuple;
  readonly ambientGround: RgbTuple;

  readonly hdrLightningCore: RgbTuple;
  readonly hdrLightningHalo: RgbTuple;
  readonly hdrFireCore: RgbTuple;
  readonly hdrFireOuter: RgbTuple;
  readonly hdrFrostCore: RgbTuple;
  readonly hdrVoidCore: RgbTuple;
  readonly hdrShardGold: RgbTuple;
  readonly hdrHealEmerald: RgbTuple;

  readonly towerProjColors: readonly RgbTuple[];
  readonly factionHex: readonly string[];
}

export const PALETTE: PaletteSpec = Object.freeze({
  // Environment & Twilight Sky (cool steel-slate atmospheric depth, Icecrown / Howling Fjord mood)
  skyTop: [0.05, 0.06, 0.11, 1.0] as const,          // #0D0F1C Deep moonlit twilight zenith
  skyMid: [0.10, 0.13, 0.21, 1.0] as const,          // #1A2136 Storm cloud mid
  skyHorizon: [0.15, 0.18, 0.28, 1.0] as const,      // #262E47 Cool steel-blue canyon haze
  fogColor: [0.11, 0.13, 0.20, 1.0] as const,        // #1C2133 Volumetric ravine distance fog
  moonBloom: [0.60, 0.70, 0.84] as const,            // #99B3D6 Silver-blue moon bloom
  auroraCyan: [0.22, 0.78, 0.86] as const,           // #38C7DB Subtle cold northern rim glow

  // Plateau & Basalt Canyon (calm weathered Fifth-Dynasty stone)
  snowLight: [0.57, 0.54, 0.50, 1.0] as const,       // #918A80 Weathered ash-limestone A
  snowAlt: [0.46, 0.44, 0.41, 1.0] as const,         // #757069 Weathered soot-limestone B
  tileGrout: [0.20, 0.20, 0.22, 1.0] as const,       // #333338 Deep recessed mortar grout
  trackOchre: [0.44, 0.36, 0.26, 1.0] as const,      // #705C42 Worn ochre caravan trail
  tundraBorder: [0.14, 0.15, 0.19, 1.0] as const,    // #242630 Charcoal basalt apron
  cliffDark: [0.09, 0.10, 0.14, 1.0] as const,       // #171A24 Columnar basalt cliff deep
  cliffRidge: [0.24, 0.26, 0.33, 1.0] as const,      // #3D4254 Moonlit basalt ridge
  obsidianDark: [0.06, 0.06, 0.09, 1.0] as const,    // #0F0F17 Wet volcanic obsidian
  frostRime: [0.72, 0.82, 0.90, 1.0] as const,       // #B8D1E6 Wind-swept frost rime
  wallIron: [0.30, 0.28, 0.27, 1.0] as const,        // #4D4844 Retaining wall riveted iron
  brassTrim: [0.84, 0.64, 0.30, 1.0] as const,       // #D6A34D Hammered antique brass
  verdigris: [0.24, 0.48, 0.44, 1.0] as const,       // #3D7A70 Oxidized bronze patina

  // Focal Emissives & Gameplay Contrast
  spawnGlow: [0.95, 0.28, 0.12, 1.0] as const,       // #F2471F North Flue molten crimson-amber
  spawnMid: [0.60, 0.13, 0.07, 1.0] as const,        // #992112 North Flue deep ember wash
  goalGlow: [0.98, 0.64, 0.20, 1.0] as const,        // #FAA333 Keystone Cairn warm amber
  brazierCore: [0.98, 0.74, 0.34, 1.0] as const,     // #FABD57 Warm glowing brazier heart
  brazierOuter: [0.88, 0.32, 0.08, 1.0] as const,    // #E05214 Deep ember brazier edge
  ember: [0.95, 0.42, 0.12, 1.0] as const,           // #F26B1F Dying hearth-spark embers
  ashSmoke: [0.14, 0.14, 0.17, 1.0] as const,        // #24242B Billowing volcanic ash plume
  scorchDark: [0.07, 0.05, 0.05, 0.80] as const,     // #120D0D Lingering explosion scorch decal
  frostDecal: [0.46, 0.76, 0.86, 0.52] as const,     // #75C2DB Lingering brine/frost rime decal

  // Paths, Ghosts & Diegetic Rings (restrained translucent WotLK hues, zero whiteout)
  pathLeft: [0.18, 0.72, 0.80, 0.58] as const,       // #2EB8CC Left Flue icy brine-cyan ribbon
  pathRight: [0.85, 0.56, 0.16, 0.58] as const,      // #D98F29 Right Flue forged amber-gold ribbon
  validGhost: [0.16, 0.68, 0.42, 0.62] as const,     // #29AD6B Muted emerald valid placement
  fundsGhost: [0.76, 0.56, 0.20, 0.64] as const,     // #C28F33 Soft antique-gold (insufficient shards)
  occupiedGhost: [0.44, 0.48, 0.56, 0.52] as const,  // #707A8F Muted slate (occupied/protected)
  invalidGhost: [0.72, 0.18, 0.22, 0.66] as const,   // #B82E38 Dark crimson-iron (blocks path)
  selectRing: [0.78, 0.58, 0.22, 0.72] as const,     // #C79438 Muted hammered-brass ring
  buildDust: [0.62, 0.58, 0.52, 1.0] as const,       // #9E9485 Basalt slam dust & stone chips
  guideTower: [0.34, 0.40, 0.48, 0.24] as const,     // #57667A Subtle weathered iron-slate tower guide
  guideRock: [0.36, 0.42, 0.50, 0.20] as const,      // #5C6B80 Subtle slate rock guide

  // Lighting Rig (Silver-Warm Moonlight + Bruised Twilight Fill + Warm Brazier Bounce)
  sunDir: [0.48, 0.78, 0.40] as const,
  sunColor: [0.88, 0.90, 0.96] as const,             // #E0E6F5 Crisp moonlit key light
  rimColor: [0.98, 0.60, 0.26] as const,             // #FA9942 Warm volcanic canyon rim
  ambientSky: [0.28, 0.30, 0.44] as const,           // #474D70 Steel-blue twilight fill
  ambientGround: [0.16, 0.12, 0.12] as const,        // #291F1F Warm dark basalt bounce

  // Calibrated HDR VFX Bloom Accents (matched to UnrealBloomPass threshold 1.28)
  hdrLightningCore: [1.15, 1.62, 1.82] as const,     // Crisp cyan-white arc filament
  hdrLightningHalo: [0.20, 0.82, 1.08] as const,     // Electric brine-cyan corona
  hdrFireCore: [1.38, 0.76, 0.22] as const,          // Rich molten orange blast center
  hdrFireOuter: [0.95, 0.28, 0.08] as const,         // Crimson-amber fireball edge
  hdrFrostCore: [0.42, 1.12, 1.32] as const,         // Crisp icy brine shatter flash
  hdrVoidCore: [1.28, 0.26, 0.88] as const,          // Obsidian Oculum rift flash
  hdrShardGold: [1.32, 0.92, 0.24] as const,         // Warm antique-gold Shard Siphon tether/mote
  hdrHealEmerald: [0.26, 1.12, 0.68] as const,       // Spore-Mist restorative burst

  // 8 Works Projectile Hues
  towerProjColors: Object.freeze([
    [0.95, 0.89, 0.72] as const, // 0 Crowbow (#F2E3B8)
    [0.28, 0.94, 0.96] as const, // 1 Brinewell (#47F0F5)
    [0.98, 0.54, 0.18] as const, // 2 Slag-Bombard (#FA8A2E)
    [0.80, 0.42, 1.00] as const, // 3 Quartz-Lance (#CC6BFF)
    [0.14, 0.86, 0.88] as const, // 4 Tide-Cauldron (#24DBE0)
    [0.72, 0.97, 1.00] as const, // 5 Arc-Crown (#B8F7FF)
    [0.27, 0.88, 0.58] as const, // 6 Thorn-Scorpion (#45E094)
    [0.95, 0.28, 0.56] as const, // 7 Obsidian Oculum (#F2478F)
  ]),

  // 4 Rim Order Accent Hex Strings
  factionHex: Object.freeze([
    '#38e8ff', // Drowned Oath
    '#66e0ff', // Arc-Saints
    '#3be39c', // Briar-Graft
    '#f042ac', // Black-Glass
  ]),
});
