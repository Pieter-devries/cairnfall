/**
 * Shared immutable contracts between Rust/WASM sim, Art renderer, and UI.
 * Owned by @coding-manager.
 */

export interface GridCoord {
  readonly col: number;
  readonly row: number;
}

export interface TowerTierSpec {
  readonly cost: number;
  readonly damage: number;
  readonly fireRate: number;
  readonly range: number;
  readonly projSpeed: number;
  readonly splash: number;
  readonly slowFactor: number;
  readonly slowDur: number;
  readonly chain: number;
  readonly pierce: number;
  readonly hitsAir: boolean;
  readonly hitsGround: boolean;
}

export interface TowerKindSpec {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly short: string;
  readonly model: string;
  readonly hotkey: string;
  readonly role: string;
  readonly accent: string;
  readonly factionId: number | null;
  readonly footprint: readonly [number, number];
  readonly tiers: readonly TowerTierSpec[];
}

export interface FactionSpec {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly passive: string;
  readonly signatureTowerId: number;
  readonly accent: string;
  readonly sellRefund: number;
  readonly fireRateMult: number;
  readonly rangeMult: number;
  readonly slowDurMult: number;
  readonly frostDmgMult: number;
  readonly bonusPierce: number;
}

export interface WaveMeta {
  readonly wave: number;
  readonly act: number;
  readonly actName: string;
  readonly tag: string;
  readonly name: string;
  readonly playerTest: string;
}

export interface SnapshotView {
  buf: Float32Array;
  gold: number;
  lives: number;
  wave: number;
  state: number;
  factionId: number;
  kills: number;
  score: number;
  avgPathLen: number;
  timeElapsed: number;
  waveCountdown: number;
  towerCount: number;
  creepCount: number;
  projCount: number;
  vfxCount: number;
  leftPathLen: number;
  rightPathLen: number;
  tilesOffset: number;
  leftPathOffset: number;
  rightPathOffset: number;
  towersOffset: number;
  creepsOffset: number;
  projsOffset: number;
  vfxOffset: number;
}

export interface ModulesView {
  buf: Float32Array;
  flags: number;
  heat: number;
  mutatorId: number;
  formationCount: number;
  relicMask: number;
  draft: [number, number, number];
  powerCds: [number, number, number];
  totalReactions: number;
  totalSiphonGold: number;
  totalInterestGold: number;
  towerCount: number;
  towersOffset: number;
}

export interface RosterPlayerView {
  playerId: number;
  factionId: number;
  isAi: boolean;
  aiStyle: number;
  alive: boolean;
  gold: number;
  lives: number;
  wave: number;
  income: number;
  kills: number;
  mercsSent: number;
  avgPathLen: number;
  score: number;
}

export interface RosterView {
  buf: Float32Array;
  playerCount: number;
  viewPlayer: number;
  winnerId: number;
  playersOffset: number;
  players: RosterPlayerView[];
}

export interface BranchSpec {
  readonly id: number;
  readonly name: string;
  readonly desc: string;
}

export interface PathUpgradeSpec {
  readonly name: string;
  readonly desc: string;
  readonly cost: number;
  readonly dmgAdd: number;
  readonly dmgMult: number;
  readonly fireRateMult: number;
  readonly rangeAdd: number;
  readonly splashAdd: number;
  readonly pierceAdd: number;
  readonly slowBonus: number;
  readonly slowDurAdd: number;
  readonly chainAdd: number;
  readonly multiShotAdd: number;
  readonly antiAir: boolean;
  readonly armorShred: number;
  readonly burnDps: number;
  readonly stunDur: number;
  readonly knockback: number;
  readonly bountyAdd: number;
  readonly executeBonus: number;
  readonly shieldMult: number;
}

export interface EffectiveTowerStats {
  damage: number;
  fireRate: number;
  range: number;
  projSpeed: number;
  splash: number;
  slowFactor: number;
  slowDur: number;
  chain: number;
  pierce: number;
  hitsAir: boolean;
  hitsGround: boolean;
  multiShot: number;
  armorShred: number;
  burnDps: number;
  stunDur: number;
  knockback: number;
  bountyAdd: number;
  executeBonus: number;
  shieldMult: number;
}

export const GRID_COLS = 28;
export const GRID_ROWS = 40;
export const CELL_COUNT = GRID_COLS * GRID_ROWS;

export const NAV_CELL_SIZE = 0.5;
export const WORLD_WIDTH = GRID_COLS * NAV_CELL_SIZE; // 14.0
export const WORLD_HEIGHT = GRID_ROWS * NAV_CELL_SIZE; // 20.0

export const SPAWN_LEFT: Readonly<GridCoord> = Object.freeze({ col: 6, row: 0 });
export const SPAWN_RIGHT: Readonly<GridCoord> = Object.freeze({ col: 20, row: 0 });
export const SPAWN_SIZE = 2;
export const GOAL_CELL: Readonly<GridCoord> = Object.freeze({ col: 13, row: 38 });
export const GOAL_SIZE = 2;

export const PERIMETER_ROCKS: readonly Readonly<GridCoord>[] = Object.freeze([
  Object.freeze({ col: 0, row: 10 }),
  Object.freeze({ col: 26, row: 10 }),
  Object.freeze({ col: 0, row: 26 }),
  Object.freeze({ col: 26, row: 26 }),
]);

export const SNAPSHOT_MAX_LEN = 12288;

export const TILE_KIND = Object.freeze({
  EMPTY: 0,
  TOWER: 1,
  SPAWN: 2,
  GOAL: 3,
  OBSTACLE: 4,
});

export const GAME_STATE = Object.freeze({
  PREP: 0,
  WAVE_ACTIVE: 1,
  VICTORY: 2,
  DEFEAT: 3,
  ENDLESS: 4,
});

export const SNAPSHOT_LAYOUT = Object.freeze({
  HEADER_LEN: 16,
  TOWER_STRIDE: 11,
  CREEP_STRIDE: 12,
  PROJ_STRIDE: 7,
  VFX_STRIDE: 7,
});

export const CREEP_SKILLS = Object.freeze({
  NONE: 0,
  REGEN: 1 << 0,
  FROST_WARD: 1 << 1,
  MAGIC_SHIELD: 1 << 2,
  SPLITTER: 1 << 3,
  HASTE_SURGE: 1 << 4,
  AURA_HEAL: 1 << 5,
  BOSS: 1 << 6,
  ENRAGED_ACTIVE: 1 << 7,
});

export const TOWER_KINDS: readonly TowerKindSpec[] = Object.freeze([
  {
    id: 0,
    key: 'arrow',
    name: 'Crowbow',
    short: 'Crowbow',
    model: 'tower_arrow',
    hotkey: '1',
    role: 'Fast iron-quarrel battery (air + ground)',
    accent: '#3be39c',
    factionId: 2,
    footprint: [2, 2],
    tiers: [
      { cost: 25, damage: 15, fireRate: 1.50, range: 4.0, projSpeed: 16.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.10, hitsAir: true, hitsGround: true },
      { cost: 35, damage: 30, fireRate: 1.75, range: 4.4, projSpeed: 18.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.20, hitsAir: true, hitsGround: true },
      { cost: 70, damage: 66, fireRate: 2.10, range: 4.9, projSpeed: 20.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.30, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 1,
    key: 'frost',
    name: 'Brinewell',
    short: 'Brinewell',
    model: 'tower_frost',
    hotkey: '2',
    role: 'Chilled brine splash slow (air + ground)',
    accent: '#38e8ff',
    factionId: 0,
    footprint: [2, 2],
    tiers: [
      { cost: 35, damage: 13, fireRate: 1.00, range: 3.8, projSpeed: 12.0, splash: 1.25, slowFactor: 0.66, slowDur: 2.4, chain: 0, pierce: 0.25, hitsAir: true, hitsGround: true },
      { cost: 50, damage: 28, fireRate: 1.15, range: 4.2, projSpeed: 13.0, splash: 1.55, slowFactor: 0.56, slowDur: 3.0, chain: 0, pierce: 0.35, hitsAir: true, hitsGround: true },
      { cost: 95, damage: 58, fireRate: 1.30, range: 4.6, projSpeed: 14.0, splash: 1.85, slowFactor: 0.46, slowDur: 3.6, chain: 0, pierce: 0.50, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 2,
    key: 'cannon',
    name: 'Slag-Bombard',
    short: 'Bombard',
    model: 'tower_cannon',
    hotkey: '3',
    role: 'Heavy molten slag siege mortar (ground only)',
    accent: '#f5a623',
    factionId: 1,
    footprint: [3, 3],
    tiers: [
      { cost: 50, damage: 44, fireRate: 0.65, range: 4.2, projSpeed: 10.5, splash: 1.70, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.15, hitsAir: false, hitsGround: true },
      { cost: 75, damage: 92, fireRate: 0.76, range: 4.6, projSpeed: 11.5, splash: 2.05, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.25, hitsAir: false, hitsGround: true },
      { cost: 135, damage: 195, fireRate: 0.90, range: 5.1, projSpeed: 12.5, splash: 2.40, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.35, hitsAir: false, hitsGround: true },
    ],
  },
  {
    id: 3,
    key: 'arcane',
    name: 'Quartz-Lance',
    short: 'Lance',
    model: 'tower_arcane',
    hotkey: '4',
    role: 'Armor-piercing thermal beam (air + ground)',
    accent: '#c76bff',
    factionId: 3,
    footprint: [2, 2],
    tiers: [
      { cost: 55, damage: 34, fireRate: 1.08, range: 4.6, projSpeed: 17.5, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.80, hitsAir: true, hitsGround: true },
      { cost: 85, damage: 74, fireRate: 1.24, range: 5.1, projSpeed: 19.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.90, hitsAir: true, hitsGround: true },
      { cost: 155, damage: 164, fireRate: 1.44, range: 5.6, projSpeed: 21.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 1.00, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 4,
    key: 'glacier',
    name: 'Tide-Cauldron',
    short: 'Cauldron',
    model: 'tower_glacier',
    hotkey: '5',
    role: 'Deep-chill brine basin AoE (air + ground)',
    accent: '#28d8ff',
    factionId: 0,
    footprint: [3, 3],
    tiers: [
      { cost: 65, damage: 34, fireRate: 0.84, range: 4.2, projSpeed: 12.5, splash: 2.10, slowFactor: 0.54, slowDur: 3.1, chain: 0, pierce: 0.42, hitsAir: true, hitsGround: true },
      { cost: 100, damage: 76, fireRate: 0.96, range: 4.6, projSpeed: 13.5, splash: 2.45, slowFactor: 0.44, slowDur: 3.7, chain: 0, pierce: 0.56, hitsAir: true, hitsGround: true },
      { cost: 175, damage: 168, fireRate: 1.12, range: 5.0, projSpeed: 14.5, splash: 2.85, slowFactor: 0.36, slowDur: 4.4, chain: 0, pierce: 0.72, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 5,
    key: 'tesla',
    name: 'Arc-Crown',
    short: 'Arc-Crown',
    model: 'tower_tesla',
    hotkey: '5',
    role: 'Galvanic chain-lightning spire (3/4/6 targets)',
    accent: '#66e0ff',
    factionId: 1,
    footprint: [2, 2],
    tiers: [
      { cost: 70, damage: 30, fireRate: 1.18, range: 4.4, projSpeed: 26.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 3, pierce: 0.52, hitsAir: true, hitsGround: true },
      { cost: 105, damage: 64, fireRate: 1.35, range: 4.8, projSpeed: 28.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 4, pierce: 0.66, hitsAir: true, hitsGround: true },
      { cost: 185, damage: 145, fireRate: 1.54, range: 5.3, projSpeed: 30.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 6, pierce: 0.82, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 6,
    key: 'ballista',
    name: 'Thorn-Scorpion',
    short: 'Scorpion',
    model: 'tower_ballista',
    hotkey: '5',
    role: 'Long-range barbed siege sniper (air + ground)',
    accent: '#3be39c',
    factionId: 2,
    footprint: [2, 2],
    tiers: [
      { cost: 65, damage: 58, fireRate: 0.82, range: 6.0, projSpeed: 22.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.68, hitsAir: true, hitsGround: true },
      { cost: 95, damage: 132, fireRate: 0.94, range: 6.6, projSpeed: 24.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.82, hitsAir: true, hitsGround: true },
      { cost: 170, damage: 295, fireRate: 1.08, range: 7.4, projSpeed: 26.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.96, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 7,
    key: 'obelisk',
    name: 'Obsidian Oculum',
    short: 'Oculum',
    model: 'tower_obelisk',
    hotkey: '5',
    role: 'True-damage shattered glass monolith (AoE slow)',
    accent: '#f042ac',
    factionId: 3,
    footprint: [2, 2],
    tiers: [
      { cost: 75, damage: 44, fireRate: 1.12, range: 4.9, projSpeed: 22.0, splash: 0.95, slowFactor: 0.84, slowDur: 1.3, chain: 0, pierce: 1.00, hitsAir: true, hitsGround: true },
      { cost: 115, damage: 96, fireRate: 1.28, range: 5.4, projSpeed: 24.0, splash: 1.20, slowFactor: 0.78, slowDur: 1.6, chain: 0, pierce: 1.00, hitsAir: true, hitsGround: true },
      { cost: 200, damage: 215, fireRate: 1.48, range: 6.1, projSpeed: 26.0, splash: 1.45, slowFactor: 0.72, slowDur: 2.0, chain: 0, pierce: 1.00, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 8,
    key: 'depth_mortar',
    name: 'Depth-Mortar',
    short: 'Mortar',
    model: 'tower_depth_mortar',
    hotkey: '3',
    role: 'Heavy pressurized brine mortar (ground AoE + slow)',
    accent: '#2ec4b6',
    factionId: 0,
    footprint: [3, 3],
    tiers: [
      { cost: 50, damage: 38, fireRate: 0.66, range: 4.3, projSpeed: 10.5, splash: 1.75, slowFactor: 0.76, slowDur: 2.0, chain: 0, pierce: 0.22, hitsAir: false, hitsGround: true },
      { cost: 75, damage: 82, fireRate: 0.78, range: 4.7, projSpeed: 11.5, splash: 2.10, slowFactor: 0.68, slowDur: 2.5, chain: 0, pierce: 0.32, hitsAir: false, hitsGround: true },
      { cost: 135, damage: 174, fireRate: 0.92, range: 5.2, projSpeed: 12.5, splash: 2.45, slowFactor: 0.60, slowDur: 3.0, chain: 0, pierce: 0.44, hitsAir: false, hitsGround: true },
    ],
  },
  {
    id: 9,
    key: 'siphon_spire',
    name: 'Siphon Spire',
    short: 'Siphon',
    model: 'tower_siphon_spire',
    hotkey: '4',
    role: 'High-pierce pressurized water jet (air + ground)',
    accent: '#4ea8de',
    factionId: 0,
    footprint: [2, 2],
    tiers: [
      { cost: 55, damage: 32, fireRate: 1.12, range: 4.5, projSpeed: 18.0, splash: 0, slowFactor: 0.86, slowDur: 1.5, chain: 0, pierce: 0.78, hitsAir: true, hitsGround: true },
      { cost: 85, damage: 70, fireRate: 1.28, range: 5.0, projSpeed: 19.5, splash: 0, slowFactor: 0.80, slowDur: 1.9, chain: 0, pierce: 0.88, hitsAir: true, hitsGround: true },
      { cost: 155, damage: 154, fireRate: 1.48, range: 5.5, projSpeed: 21.0, splash: 0, slowFactor: 0.74, slowDur: 2.4, chain: 0, pierce: 0.98, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 10,
    key: 'spark_repeater',
    name: 'Spark-Repeater',
    short: 'Repeater',
    model: 'tower_spark_repeater',
    hotkey: '1',
    role: 'Rapid twin-coil dart gun with 2-chain mini-arc',
    accent: '#66e0ff',
    factionId: 1,
    footprint: [2, 2],
    tiers: [
      { cost: 25, damage: 12, fireRate: 1.45, range: 3.9, projSpeed: 22.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 2, pierce: 0.14, hitsAir: true, hitsGround: true },
      { cost: 35, damage: 25, fireRate: 1.68, range: 4.3, projSpeed: 24.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 2, pierce: 0.24, hitsAir: true, hitsGround: true },
      { cost: 70, damage: 55, fireRate: 1.98, range: 4.8, projSpeed: 26.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 3, pierce: 0.34, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 11,
    key: 'static_pylon',
    name: 'Static Pylon',
    short: 'Pylon',
    model: 'tower_static_pylon',
    hotkey: '2',
    role: 'Insulated shock pylon (air + ground slow + chain)',
    accent: '#5ce1e6',
    factionId: 1,
    footprint: [2, 2],
    tiers: [
      { cost: 35, damage: 13, fireRate: 1.04, range: 3.9, projSpeed: 24.0, splash: 0, slowFactor: 0.72, slowDur: 2.0, chain: 2, pierce: 0.25, hitsAir: true, hitsGround: true },
      { cost: 50, damage: 28, fireRate: 1.18, range: 4.3, projSpeed: 25.5, splash: 0, slowFactor: 0.62, slowDur: 2.5, chain: 3, pierce: 0.36, hitsAir: true, hitsGround: true },
      { cost: 95, damage: 58, fireRate: 1.34, range: 4.7, projSpeed: 27.0, splash: 0, slowFactor: 0.52, slowDur: 3.1, chain: 4, pierce: 0.48, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 12,
    key: 'fulminator',
    name: 'Fulminator',
    short: 'Fulminator',
    model: 'tower_fulminator',
    hotkey: '4',
    role: 'Dual-rail galvanic accelerator (air + ground pierce)',
    accent: '#72efdd',
    factionId: 1,
    footprint: [2, 2],
    tiers: [
      { cost: 55, damage: 36, fireRate: 1.02, range: 4.7, projSpeed: 25.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.76, hitsAir: true, hitsGround: true },
      { cost: 85, damage: 78, fireRate: 1.18, range: 5.2, projSpeed: 27.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.88, hitsAir: true, hitsGround: true },
      { cost: 155, damage: 172, fireRate: 1.36, range: 5.7, projSpeed: 29.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.98, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 13,
    key: 'harpoon',
    name: 'Harpoon Rail',
    short: 'Harpoon',
    model: 'tower_harpoon',
    hotkey: '1',
    role: 'Pressurized brine harpoon battery (air + ground chill)',
    accent: '#38e8ff',
    factionId: 0,
    footprint: [2, 2],
    tiers: [
      { cost: 25, damage: 14, fireRate: 1.44, range: 4.0, projSpeed: 17.0, splash: 0, slowFactor: 0.86, slowDur: 1.2, chain: 0, pierce: 0.14, hitsAir: true, hitsGround: true },
      { cost: 35, damage: 29, fireRate: 1.68, range: 4.4, projSpeed: 18.5, splash: 0, slowFactor: 0.80, slowDur: 1.6, chain: 0, pierce: 0.24, hitsAir: true, hitsGround: true },
      { cost: 70, damage: 64, fireRate: 2.00, range: 4.9, projSpeed: 20.5, splash: 0, slowFactor: 0.74, slowDur: 2.0, chain: 0, pierce: 0.34, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 14,
    key: 'spore_censer',
    name: 'Spore-Censer',
    short: 'Censer',
    model: 'tower_spore_censer',
    hotkey: '2',
    role: 'Swinging briar-spore AoE slow (air + ground)',
    accent: '#80ed99',
    factionId: 2,
    footprint: [2, 2],
    tiers: [
      { cost: 35, damage: 14, fireRate: 0.96, range: 3.9, projSpeed: 12.5, splash: 1.35, slowFactor: 0.68, slowDur: 2.3, chain: 0, pierce: 0.28, hitsAir: true, hitsGround: true },
      { cost: 50, damage: 30, fireRate: 1.12, range: 4.3, projSpeed: 13.5, splash: 1.65, slowFactor: 0.58, slowDur: 2.9, chain: 0, pierce: 0.40, hitsAir: true, hitsGround: true },
      { cost: 95, damage: 62, fireRate: 1.28, range: 4.7, projSpeed: 14.5, splash: 1.95, slowFactor: 0.48, slowDur: 3.5, chain: 0, pierce: 0.54, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 15,
    key: 'root_catapult',
    name: 'Root-Catapult',
    short: 'Catapult',
    model: 'tower_root_catapult',
    hotkey: '3',
    role: 'Lashed ironwood siege catapult (ground AoE + slow)',
    accent: '#a7c957',
    factionId: 2,
    footprint: [3, 3],
    tiers: [
      { cost: 50, damage: 42, fireRate: 0.64, range: 4.3, projSpeed: 11.0, splash: 1.72, slowFactor: 0.78, slowDur: 1.8, chain: 0, pierce: 0.20, hitsAir: false, hitsGround: true },
      { cost: 75, damage: 88, fireRate: 0.75, range: 4.7, projSpeed: 12.0, splash: 2.08, slowFactor: 0.70, slowDur: 2.3, chain: 0, pierce: 0.30, hitsAir: false, hitsGround: true },
      { cost: 135, damage: 186, fireRate: 0.88, range: 5.2, projSpeed: 13.0, splash: 2.42, slowFactor: 0.62, slowDur: 2.8, chain: 0, pierce: 0.42, hitsAir: false, hitsGround: true },
    ],
  },
  {
    id: 16,
    key: 'needle_bough',
    name: 'Needle-Bough',
    short: 'Bough',
    model: 'tower_needle_bough',
    hotkey: '4',
    role: 'Rapid barbed bone-spine launcher (high pierce)',
    accent: '#52b788',
    factionId: 2,
    footprint: [2, 2],
    tiers: [
      { cost: 55, damage: 30, fireRate: 1.22, range: 4.8, projSpeed: 20.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.74, hitsAir: true, hitsGround: true },
      { cost: 85, damage: 66, fireRate: 1.40, range: 5.3, projSpeed: 22.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.86, hitsAir: true, hitsGround: true },
      { cost: 155, damage: 148, fireRate: 1.62, range: 5.9, projSpeed: 24.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.96, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 17,
    key: 'splinter_prism',
    name: 'Splinter-Prism',
    short: 'Prism',
    model: 'tower_splinter_prism',
    hotkey: '1',
    role: 'Floating obsidian needle prism (long-range pierce)',
    accent: '#d975ff',
    factionId: 3,
    footprint: [2, 2],
    tiers: [
      { cost: 25, damage: 14, fireRate: 1.42, range: 4.3, projSpeed: 19.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.24, hitsAir: true, hitsGround: true },
      { cost: 35, damage: 28, fireRate: 1.64, range: 4.7, projSpeed: 21.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.36, hitsAir: true, hitsGround: true },
      { cost: 70, damage: 62, fireRate: 1.94, range: 5.2, projSpeed: 23.0, splash: 0, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.48, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 18,
    key: 'rime_lens',
    name: 'Rime-Lens',
    short: 'Rime-Lens',
    model: 'tower_rime_lens',
    hotkey: '2',
    role: 'Cryo-glass concave dish (splash slow + pierce)',
    accent: '#b892ff',
    factionId: 3,
    footprint: [2, 2],
    tiers: [
      { cost: 35, damage: 14, fireRate: 0.98, range: 4.0, projSpeed: 16.0, splash: 1.15, slowFactor: 0.68, slowDur: 2.2, chain: 0, pierce: 0.48, hitsAir: true, hitsGround: true },
      { cost: 50, damage: 30, fireRate: 1.14, range: 4.4, projSpeed: 17.5, splash: 1.45, slowFactor: 0.58, slowDur: 2.7, chain: 0, pierce: 0.62, hitsAir: true, hitsGround: true },
      { cost: 95, damage: 64, fireRate: 1.30, range: 4.9, projSpeed: 19.0, splash: 1.75, slowFactor: 0.48, slowDur: 3.2, chain: 0, pierce: 0.78, hitsAir: true, hitsGround: true },
    ],
  },
  {
    id: 19,
    key: 'basalt_lobber',
    name: 'Basalt-Lobber',
    short: 'Lobber',
    model: 'tower_basalt_lobber',
    hotkey: '3',
    role: 'Obsidian magma-glass cluster mortar (ground only)',
    accent: '#ff6b9d',
    factionId: 3,
    footprint: [3, 3],
    tiers: [
      { cost: 50, damage: 46, fireRate: 0.62, range: 4.4, projSpeed: 11.0, splash: 1.65, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.30, hitsAir: false, hitsGround: true },
      { cost: 75, damage: 96, fireRate: 0.74, range: 4.8, projSpeed: 12.0, splash: 2.00, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.42, hitsAir: false, hitsGround: true },
      { cost: 135, damage: 204, fireRate: 0.86, range: 5.3, projSpeed: 13.0, splash: 2.35, slowFactor: 1, slowDur: 0, chain: 0, pierce: 0.54, hitsAir: false, hitsGround: true },
    ],
  },
]);

export const FACTIONS: readonly FactionSpec[] = Object.freeze([
  {
    id: 0,
    key: 'drowned_oath',
    name: 'Drowned Oath',
    passive: '+25% slow duration & +12% brine damage',
    signatureTowerId: 4,
    accent: '#38e8ff',
    sellRefund: 0.75,
    fireRateMult: 1.0,
    rangeMult: 1.0,
    slowDurMult: 1.25,
    frostDmgMult: 1.12,
    bonusPierce: 0.0,
  },
  {
    id: 1,
    key: 'arc_saints',
    name: 'Arc-Saints',
    passive: '+12% fire rate across all works',
    signatureTowerId: 5,
    accent: '#66e0ff',
    sellRefund: 0.75,
    fireRateMult: 1.12,
    rangeMult: 1.0,
    slowDurMult: 1.0,
    frostDmgMult: 1.0,
    bonusPierce: 0.0,
  },
  {
    id: 2,
    key: 'briar_graft',
    name: 'Briar-Graft',
    passive: '85% salvage refund & +15% armor pierce',
    signatureTowerId: 6,
    accent: '#3be39c',
    sellRefund: 0.85,
    fireRateMult: 1.0,
    rangeMult: 1.0,
    slowDurMult: 1.0,
    frostDmgMult: 1.0,
    bonusPierce: 0.15,
  },
  {
    id: 3,
    key: 'black_glass',
    name: 'Black-Glass',
    passive: '+15% range & +1 bonus Shard every 4 kills',
    signatureTowerId: 7,
    accent: '#f042ac',
    sellRefund: 0.75,
    fireRateMult: 1.0,
    rangeMult: 1.15,
    slowDurMult: 1.0,
    frostDmgMult: 1.0,
    bonusPierce: 0.0,
  },
]);

export const CREEP_MODELS = Object.freeze([
  'creep_scout',
  'creep_wolf',
  'creep_beetle',
  'creep_brute',
  'creep_hawk',
  'creep_shieldbearer',
  'creep_troll',
  'creep_shaman',
  'creep_berserker',
  'creep_broodmother',
  'creep_wyvern',
  'creep_golem',
  'creep_lich',
  'creep_seraph',
  'creep_dreadnought',
  'creep_overlord',
]);

export const ALL_MODEL_KEYS = Object.freeze([
  'tower_arrow',
  'tower_frost',
  'tower_cannon',
  'tower_arcane',
  'tower_glacier',
  'tower_tesla',
  'tower_ballista',
  'tower_obelisk',
  'tower_depth_mortar',
  'tower_siphon_spire',
  'tower_spark_repeater',
  'tower_static_pylon',
  'tower_fulminator',
  'tower_harpoon',
  'tower_spore_censer',
  'tower_root_catapult',
  'tower_needle_bough',
  'tower_splinter_prism',
  'tower_rime_lens',
  'tower_basalt_lobber',
  ...CREEP_MODELS,
  'prop_spawn_rift',
  'prop_ice_sanctum',
  'prop_frost_pine',
  'prop_glacier_rock',
]);

export const CURATED_WAVES = 32;

export const WAVE_METADATA: readonly WaveMeta[] = Object.freeze([
  { wave: 1, act: 1, actName: 'The Rim Watch', tag: 'Mazing', name: 'Vespernewt Drift', playerTest: 'Basic placement & opening maze against Vespernewts' },
  { wave: 2, act: 1, actName: 'The Rim Watch', tag: 'Mazing', name: 'Vespernewt Pack', playerTest: 'Maze extension & dual-flue coverage' },
  { wave: 3, act: 1, actName: 'The Rim Watch', tag: 'Fast', name: 'Tallowvulp Run', playerTest: 'Fast Tallowvulp speed & corner-turn response' },
  { wave: 4, act: 1, actName: 'The Rim Watch', tag: 'Armor', name: 'Thornweaver Brood', playerTest: 'Early armor mitigation vs Thornweavers' },
  { wave: 5, act: 1, actName: 'The Rim Watch', tag: 'Swarm', name: 'Furnax & Newts', playerTest: 'Early AoE splash & Furnax tortoise shell check' },
  { wave: 6, act: 1, actName: 'The Rim Watch', tag: 'Mixed', name: 'Furnax & Vulps', playerTest: 'Mixed-speed Furnax front + Tallowvulp flank' },
  { wave: 7, act: 1, actName: 'The Rim Watch', tag: 'Ash-Borne', name: 'Cindrel Updraft', playerTest: 'First Ash-Borne wave: anti-air vs Cindrels' },
  { wave: 8, act: 1, actName: 'The Rim Watch', tag: 'Boss', name: 'Elder Furnax of the Flue', playerTest: 'Act I boss DPS + Briar-Knit + escort' },
  { wave: 9, act: 2, actName: 'The Rusted Levy', tag: 'Armor', name: 'Brakkar Line', playerTest: 'Heavy armor: rewards high-pierce Brakkars' },
  { wave: 10, act: 2, actName: 'The Rusted Levy', tag: 'Briar-Knit', name: 'Osteophyte March', playerTest: 'Briar-Knit regen: punishes weak chip vs Osteophytes' },
  { wave: 11, act: 2, actName: 'The Rusted Levy', tag: 'Shatter-Rush', name: 'Arcwinder Pack', playerTest: 'Fast pack + Shatter-Rush Arcwinder vipers' },
  { wave: 12, act: 2, actName: 'The Rusted Levy', tag: 'Spore-Mist', name: 'The Mycelis Column', playerTest: 'Lattice-Shell Brakkars backed by Mycelis healers' },
  { wave: 13, act: 2, actName: 'The Rusted Levy', tag: 'Ash-Borne', name: 'Cindrel High-Flue', playerTest: 'Upgraded anti-air vs Kiln-Warmth Cindrels' },
  { wave: 14, act: 2, actName: 'The Rusted Levy', tag: 'Brood-Burst', name: 'Siphon Broodmother', playerTest: 'Brood-Burst matrons: sustained post-kill AoE' },
  { wave: 15, act: 2, actName: 'The Rusted Levy', tag: 'Shatter-Rush', name: 'Arcwinder Charge', playerTest: 'Shatter-Rush burst check: finish wounded vipers' },
  { wave: 16, act: 2, actName: 'The Rusted Levy', tag: 'Boss', name: 'Twin Osteophytes & Mycelis', playerTest: 'Act II boss duo guarded by Mycelis healers' },
  { wave: 17, act: 3, actName: 'The Kiln March', tag: 'Kiln-Warmth', name: 'The Gargolith Column', playerTest: 'Kiln-Warmth + 55% armor: counters pure slow' },
  { wave: 18, act: 3, actName: 'The Kiln March', tag: 'Brood-Burst', name: 'Deep-Flue Broodmothers', playerTest: 'Heavy Siphon Broodmother deluge: extreme AoE test' },
  { wave: 19, act: 3, actName: 'The Kiln March', tag: 'Ash-Borne', name: 'Vaporwing Flight', playerTest: 'Slow-resistant armored Vaporwing squadron' },
  { wave: 20, act: 3, actName: 'The Kiln March', tag: 'Spore-Mist', name: 'Lodegast Phalanx', playerTest: 'High-armor front + Lattice-Shell Lodegasts' },
  { wave: 21, act: 3, actName: 'The Kiln March', tag: 'Kiln-Warmth', name: 'Gargolith & Arcwinder', playerTest: 'Kiln-Warmth Gargoliths + enraged Arcwinder flankers' },
  { wave: 22, act: 3, actName: 'The Kiln March', tag: 'Brood-Burst', name: 'Mended Broodmothers', playerTest: 'Healed splitters: sustain + burst AoE check' },
  { wave: 23, act: 3, actName: 'The Kiln March', tag: 'Mixed', name: 'Gargolith & Vaporwing', playerTest: 'Simultaneous armored Gargoliths + Vaporwing assault' },
  { wave: 24, act: 3, actName: 'The Kiln March', tag: 'Boss', name: 'Twin Calciners', playerTest: 'Act III twin Calciner bosses with Vaporwing escort' },
  { wave: 25, act: 4, actName: 'The Cairnfall', tag: 'Ash-Borne', name: 'Fulgoray Wing', playerTest: 'Lattice-Shell enraged Fulgorays: peak burst anti-air' },
  { wave: 26, act: 4, actName: 'The Cairnfall', tag: 'Armor', name: 'The Calciner Foundry', playerTest: '65% armor Calciner hulks + Spore-Mist Lodegasts' },
  { wave: 27, act: 4, actName: 'The Cairnfall', tag: 'Brood-Burst', name: 'Broodmother Deluge', playerTest: 'Dense Siphon Broodmother + Arcwinder deluge' },
  { wave: 28, act: 4, actName: 'The Cairnfall', tag: 'Armor', name: 'Kiln-Forged Calciners', playerTest: 'Endgame armor check: 68% armor + Kiln-Warmth + Briar-Knit' },
  { wave: 29, act: 4, actName: 'The Cairnfall', tag: 'Mixed', name: 'Lodegast Procession', playerTest: 'Shielded mixed arms: Lodegast heal + Fulgoray strike' },
  { wave: 30, act: 4, actName: 'The Cairnfall', tag: 'Ash-Borne', name: 'Fulgoray Sky', playerTest: 'Peak anti-air exam: Lattice-Shell + Kiln-Warmth Fulgorays' },
  { wave: 31, act: 4, actName: 'The Cairnfall', tag: 'Gauntlet', name: 'Archon Vanguard', playerTest: 'Full ground skill gauntlet before the Archon of Cael-Tor' },
  { wave: 32, act: 4, actName: 'The Cairnfall', tag: 'Boss', name: 'Archon of Cael-Tor', playerTest: 'Final mastery exam: Archons of Cael-Tor + Fulgoray & Lodegast' },
]);

export const FACTION_TOWER_IDS: readonly (readonly [number, number, number, number, number])[] = Object.freeze([
  [13, 1, 8, 9, 4],   // Drowned Oath
  [10, 11, 2, 12, 5], // Arc-Saints
  [0, 14, 15, 16, 6], // Briar-Graft
  [17, 18, 19, 3, 7], // Black-Glass
]);

export function getFactionTowers(factionId: number): TowerKindSpec[] {
  const ids = FACTION_TOWER_IDS[factionId] ?? FACTION_TOWER_IDS[0];
  return ids.map((id) => TOWER_KINDS[id]);
}

/**
 * Zero-allocation parser for the packed Float32Array snapshot emitted by Rust WASM.
 */
export function parseSnapshotView(buf: Float32Array): SnapshotView {
  const gold = buf[0] | 0;
  const lives = buf[1] | 0;
  const wave = buf[2] | 0;
  const state = buf[3] | 0;
  const factionId = buf[4] | 0;
  const kills = buf[5] | 0;
  const score = buf[6] | 0;
  const avgPathLen = buf[7] | 0;
  const timeElapsed = buf[8];
  const waveCountdown = buf[9];
  const towerCount = buf[10] | 0;
  const creepCount = buf[11] | 0;
  const projCount = buf[12] | 0;
  const vfxCount = buf[13] | 0;
  const leftPathLen = buf[14] | 0;
  const rightPathLen = buf[15] | 0;

  let offset = SNAPSHOT_LAYOUT.HEADER_LEN;
  const tilesOffset = offset;
  offset += CELL_COUNT;
  const leftPathOffset = offset;
  offset += leftPathLen;
  const rightPathOffset = offset;
  offset += rightPathLen;
  const towersOffset = offset;
  offset += towerCount * SNAPSHOT_LAYOUT.TOWER_STRIDE;
  const creepsOffset = offset;
  offset += creepCount * SNAPSHOT_LAYOUT.CREEP_STRIDE;
  const projsOffset = offset;
  offset += projCount * SNAPSHOT_LAYOUT.PROJ_STRIDE;
  const vfxOffset = offset;

  return {
    buf,
    gold,
    lives,
    wave,
    state,
    factionId,
    kills,
    score,
    avgPathLen,
    timeElapsed,
    waveCountdown,
    towerCount,
    creepCount,
    projCount,
    vfxCount,
    leftPathLen,
    rightPathLen,
    tilesOffset,
    leftPathOffset,
    rightPathOffset,
    towersOffset,
    creepsOffset,
    projsOffset,
    vfxOffset,
  };
}

// ---------------------------------------------------------------------------
// 10 Pluggable Modular Gameplay Subsystems (default MOD_NONE = 0)
// ---------------------------------------------------------------------------

export const MODULES_LAYOUT = Object.freeze({
  HEADER_LEN: 15,
  TOWER_STRIDE: 11,
});

export const MODULE_FLAGS = Object.freeze({
  NONE: 0,
  FORMATIONS: 1 << 0,
  MODIFIERS: 1 << 1,
  ALCHEMY: 1 << 2,
  HARVESTERS: 1 << 3,
  RELICS: 1 << 4,
  VETERANCY: 1 << 5,
  TARGETING: 1 << 6,
  POWERS: 1 << 7,
  MUTATORS: 1 << 8,
  ASCENSION: 1 << 9,
  BRANCHES: 1 << 10,
  CHIMERAS: 1 << 11,
  ANOMALIES: 1 << 12,
  BRUTAL: 1 << 13,
  ALL: 0x3fff,
});

export const MODULES_CATALOG = Object.freeze([
  { flag: 1 << 0, bit: 0, key: 'formations', name: 'Cairn-Lines', short: 'Lines', desc: 'Grid synergies: Kiln Battery, Bastion 2x2, Conduit, Keystone Watch' },
  { flag: 1 << 1, bit: 1, key: 'modifiers', name: 'Socketed Runes', short: 'Runes', desc: '2 modifier sockets per work with 8 Caldera upgrades' },
  { flag: 1 << 2, bit: 2, key: 'alchemy', name: '4-Humor Alchemy', short: 'Alchemy', desc: 'Brine, Cinder, Surge, and Briar primers trigger combo detonations' },
  { flag: 1 << 3, bit: 3, key: 'harvesters', name: 'Shard Harvesters', short: 'Siphon', desc: 'Early-send bonus, +5% interest, and megalith Shard Siphon works' },
  { flag: 1 << 4, bit: 4, key: 'relics', name: 'Caldera Relics', short: 'Relics', desc: 'Draft 1 of 3 permanent relics after Waves 4, 8, 16, and 24' },
  { flag: 1 << 5, bit: 5, key: 'veterancy', name: 'Work Veterancy', short: 'Ranks', desc: 'Earn XP per hit and kill across 5 ranks with Ascendant capstones' },
  { flag: 1 << 6, bit: 6, key: 'targeting', name: 'Targeting Modes', short: 'Target', desc: 'Per-work priority: First, Last, Strongest, Weakest, Air First' },
  { flag: 1 << 7, bit: 7, key: 'powers', name: 'Rim Powers', short: 'Powers', desc: '3 cooldown powers: Kiln Barrage, Brine Flash-Freeze, Galvanic Overclock' },
  { flag: 1 << 8, bit: 8, key: 'mutators', name: 'Weather Mutators', short: 'Weather', desc: '6-wave rotating Rim conditions altering range, armor, and bounties' },
  { flag: 1 << 9, bit: 9, key: 'ascension', name: 'Babel Heat', short: 'Heat', desc: 'Ascension 0 to 10 difficulty scaling, boss shields, and score mult' },
  { flag: 1 << 10, bit: 10, key: 'branches', name: 'T3 Branches', short: 'Branch', desc: '16 wild Tier-3 evolution branches (2 per work archetype)' },
  { flag: 1 << 11, bit: 11, key: 'chimeras', name: 'Chimera Fusions', short: 'Chimera', desc: 'Fuse adjacent T2+ works into Tier-4 hybrids leaving a basalt megalith' },
  { flag: 1 << 12, bit: 12, key: 'anomalies', name: 'Crucible Anomalies', short: 'Anomaly', desc: 'Deterministic mutation rolled on T2 or T3 upgrades' },
  { flag: 1 << 13, bit: 13, key: 'brutal', name: 'Brutal Crucible', short: 'Brutal', desc: 'Lower bounties, tougher faster waves, Boss Cairn-Quake & flankers' },
]);

export const MODIFIERS_CATALOG = Object.freeze([
  { id: 1, cost: 20, name: 'Serrated', desc: '+22% damage, +12% armor pierce' },
  { id: 2, cost: 22, name: 'Quicksilver', desc: '+25% fire rate' },
  { id: 3, cost: 18, name: 'Farsight', desc: '+25% range' },
  { id: 4, cost: 28, name: 'Volatile', desc: '+0.65 splash radius' },
  { id: 5, cost: 25, name: 'Tithe', desc: '+2 Shards on kill' },
  { id: 6, cost: 24, name: 'Chilling', desc: 'Adds 25% slow for 1.5s' },
  { id: 7, cost: 26, name: 'Executioner', desc: '+40% damage vs below 35% HP' },
  { id: 8, cost: 22, name: 'Shattering', desc: '+50% damage vs Lattice-Shell' },
]);

export const RELICS_CATALOG = Object.freeze([
  { id: 0, name: 'Crucible Prism', desc: '+35% alchemy reaction damage' },
  { id: 1, name: 'Dynastic Mainspring', desc: '+18% fire rate in first 8s of wave' },
  { id: 2, name: 'Basalt Ledger', desc: '+15% salvage refund and -10% upgrade cost' },
  { id: 3, name: 'Oculum Eye', desc: 'Every 5th shot crits for 2x damage' },
  { id: 4, name: 'Ashwood Siphon', desc: '+2 Seals on Boss wave clear' },
  { id: 5, name: 'Kiln Bellows', desc: '+25% splash radius' },
  { id: 6, name: 'Lead Counterweight', desc: '+30% damage vs Bosses' },
  { id: 7, name: 'Tallow Seal', desc: 'Blocks first leak each Act' },
  { id: 8, name: 'Copper Winding', desc: '+1 Arc-Crown chain target' },
  { id: 9, name: 'Serrated Rivets', desc: '+10% global armor pierce' },
  { id: 10, name: 'Quarry Tithe', desc: '+15% kill bounty' },
  { id: 11, name: 'Keystone Ward', desc: '+12% global range' },
]);

export const POWERS_CATALOG = Object.freeze([
  { id: 0, key: 'barrage', name: 'Kiln Barrage', short: 'Barrage', cooldown: 28, radius: 2.5, desc: 'AoE slag burst (60 + 22/wave) + Cinder primer' },
  { id: 1, key: 'freeze', name: 'Brine Flash-Freeze', short: 'Freeze', cooldown: 32, radius: 3.0, desc: 'Heavy 75% slow for 3.5s + Brine primer' },
  { id: 2, key: 'overclock', name: 'Galvanic Overclock', short: 'Overclock', cooldown: 35, radius: 2.6, desc: 'Works inside radius fire 45% faster for 6s' },
]);

export const MUTATORS_CATALOG = Object.freeze([
  { id: 0, name: 'Clear Rim', desc: 'Standard Rim pass conditions' },
  { id: 1, name: 'Ash-Gale', desc: '+12% range, Ash-Borne -10% speed' },
  { id: 2, name: 'Magnetite Storm', desc: '+20% Arc-Crown and Surge dmg, creeps +10% spd' },
  { id: 3, name: 'Brine Mist', desc: 'Spawns enter primed with Brine (4s)' },
  { id: 4, name: 'Thermal Updraft', desc: '+15% Bombard and Cinder dmg, -15% slow effect' },
  { id: 5, name: 'High Pressure', desc: '+20% creep armor, +25% kill bounty' },
]);

export const TARGETING_MODES = Object.freeze([
  'First',
  'Last',
  'Strongest',
  'Weakest',
  'Air First',
]);

export const VETERANCY_RANKS = Object.freeze([
  'Recruit',
  'Blooded',
  'Hardened',
  'Rim-Forged',
  'Ascendant',
]);

export const FORMATION_LABELS = Object.freeze([
  { bit: 1 << 0, name: 'Kiln Battery' },
  { bit: 1 << 1, name: 'Bastion Redoubt' },
  { bit: 1 << 2, name: 'Conduit' },
  { bit: 1 << 3, name: 'Keystone Watch' },
]);

/**
 * Zero-allocation parser for the packed Float32Array modules buffer emitted by Rust WASM.
 * Per-tower row (11 floats): [id, targeting, rank, mod0, mod1, formationMask, isSiphon, xp, branch, chimera, anomaly].
 */
export function parseModulesView(buf: Float32Array): ModulesView {
  const flags = buf[0] | 0;
  const heat = buf[1] | 0;
  const mutatorId = buf[2] | 0;
  const formationCount = buf[3] | 0;
  const relicMask = buf[4] >>> 0;
  const draft: [number, number, number] = [buf[5] | 0, buf[6] | 0, buf[7] | 0];
  const powerCds: [number, number, number] = [buf[8], buf[9], buf[10]];
  const totalReactions = buf[11] | 0;
  const totalSiphonGold = buf[12] | 0;
  const totalInterestGold = buf[13] | 0;
  const towerCount = buf[14] | 0;
  const towersOffset = MODULES_LAYOUT.HEADER_LEN;

  return {
    buf,
    flags,
    heat,
    mutatorId,
    formationCount,
    relicMask,
    draft,
    powerCds,
    totalReactions,
    totalSiphonGold,
    totalInterestGold,
    towerCount,
    towersOffset,
  };
}

// ---------------------------------------------------------------------------
// Wacky T3 Branches, Chimera Fusions, Crucible Anomalies & Multiplayer Wars
// ---------------------------------------------------------------------------

export const BRANCHES_CATALOG: Readonly<Record<number, readonly BranchSpec[]>> = Object.freeze({
  0: [
    { id: 1, name: 'Split-Volley Flock', desc: '3-arrow fan volley hitting up to 3 targets' },
    { id: 2, name: 'Hook-Chain Harpoon', desc: 'Pulls non-bosses back 0.85 tiles (2.5s ICD)' },
  ],
  1: [
    { id: 1, name: 'Flash-Brine Geyser', desc: 'Every 3rd shot knocks back in 2.4 rad + Brine' },
    { id: 2, name: 'Salt-Leech Mire', desc: '-15% armor shred 3.5s + 3s per chilled kill' },
  ],
  2: [
    { id: 1, name: 'Cluster-Cinder Mortar', desc: 'Spawns 4 sub-munition blasts at 42% dmg' },
    { id: 2, name: 'Magma-Trench Lobber', desc: 'Leaves 4.0s burning ground hazard pool' },
  ],
  3: [
    { id: 1, name: 'Prismatic Refractor', desc: 'Bounces beam to up to 2 nearby allied works' },
    { id: 2, name: 'Vitriol Meltdown', desc: '+25% stacking dmg on same target (cap +175%)' },
  ],
  4: [
    { id: 1, name: 'Abyssal Maelstrom', desc: 'Every 3rd blast pulls ground creeps inward' },
    { id: 2, name: 'Glacial Salt-Shatter', desc: 'Every 4th hit freezes 1.1s; frozen death bursts' },
  ],
  5: [
    { id: 1, name: 'Overload Conductor', desc: '+28% dmg per nearby Arc-Crown (up to 2)' },
    { id: 2, name: 'Polarity Reverser', desc: 'Blocks regen and aura-heal for 3.0s + jolt' },
  ],
  6: [
    { id: 1, name: 'Briar-Spore Impaler', desc: 'Pierces 4 creeps in line + death spore burst' },
    { id: 2, name: 'Graft-Harvester', desc: 'Every 3rd kill grants +5 permanent base dmg' },
  ],
  7: [
    { id: 1, name: 'Gravity Rift-Well', desc: 'Every 6th shot teleports non-boss back 3 tiles' },
    { id: 2, name: 'Void-Tax Monolith', desc: '20% overkill to Shards + Oculum resonance' },
  ],
  8: [
    { id: 1, name: 'Abyssal Depth-Charge', desc: 'Wide pressurized brine blast with lingering chill' },
    { id: 2, name: 'Riptide Barrage', desc: 'Fires twin shallow-arc brine mortar shells' },
  ],
  9: [
    { id: 1, name: 'Tidal Lance', desc: 'High-pressure jet shreds 25% armor on hit' },
    { id: 2, name: 'Brine Undertow', desc: 'Chilled beam leaps to a nearby secondary foe' },
  ],
  10: [
    { id: 1, name: 'Twin Coil Volley', desc: 'Rapid double spark darts with extended chain' },
    { id: 2, name: 'Arc Overload', desc: 'Every 4th shot jolts target with bonus shock' },
  ],
  11: [
    { id: 1, name: 'Static Field', desc: 'Pulsing shock ring slows ground and air packs' },
    { id: 2, name: 'Ground Fault', desc: 'Chains to extra targets with armor shred' },
  ],
  12: [
    { id: 1, name: 'Railgun Overdrive', desc: 'Heavy piercing slug with massive boss execute' },
    { id: 2, name: 'Capacitor Storm', desc: 'Faster rail cycling with secondary arc jump' },
  ],
  13: [
    { id: 1, name: 'Barbed Trident', desc: 'Chilled harpoon bleeds armor down over time' },
    { id: 2, name: 'Twin Winch Line', desc: 'Fires paired light harpoons across both lanes' },
  ],
  14: [
    { id: 1, name: 'Bramble Cloud', desc: 'Wide spore mist lingers and weakens armor' },
    { id: 2, name: 'Rot Bloom', desc: 'Poisons slowed creeps for steady thorn DPS' },
  ],
  15: [
    { id: 1, name: 'Thorn Cluster', desc: 'Splits boulder into thorny shrapnel sub-blasts' },
    { id: 2, name: 'Tangling Rootball', desc: 'Entangles ground packs in heavy briar slow' },
  ],
  16: [
    { id: 1, name: 'Spine Volley', desc: 'Fans twin barbed needles down the choke' },
    { id: 2, name: 'Hollow Fang', desc: 'High-velocity lance shreds armored flyers' },
  ],
  17: [
    { id: 1, name: 'Refracted Shard', desc: 'Fast obsidian splinter splits to 2 nearby foes' },
    { id: 2, name: 'Focus Needle', desc: 'Extends prism range with higher armor pierce' },
  ],
  18: [
    { id: 1, name: 'Cryo Mirror', desc: 'Widens frosted glass splash with deep chill' },
    { id: 2, name: 'Fracture Beam', desc: 'High-pierce cryo pulse breaks energy shields' },
  ],
  19: [
    { id: 1, name: 'Magma Shardfall', desc: 'Clustered obsidian shards scorch ground packs' },
    { id: 2, name: 'Slag Detonation', desc: 'Heavy molten glass shell burns and shreds armor' },
  ],
});

export const CHIMERAS_CATALOG = Object.freeze([
  { id: 1, name: 'Scald-Boiler', a: 2, b: 1, desc: 'Steam-geyser bombs triggering Scalding Mist bursts' },
  { id: 2, name: 'Prism-Dynamo', a: 5, b: 3, desc: '8-target 100%-pierce refracting lightning laser' },
  { id: 3, name: 'Bramble-Howitzer', a: 6, b: 2, desc: 'Wildfire Combustion fire-pods + magma pool' },
  { id: 4, name: 'Rift-Repeater', a: 0, b: 7, desc: '3.2/s 100%-pierce obsidian minigun + teleport proc' },
  { id: 5, name: 'Storm-Maelstrom', a: 4, b: 5, desc: 'Inward vortex + auto Overload Shock stun bursts' },
  { id: 6, name: 'Mire-Impale', a: 1, b: 6, desc: 'Corrosive brine lances: armor to 0% + regen block' },
]);

export const ANOMALIES_CATALOG = Object.freeze([
  { id: 1, name: 'Twin-Linked', desc: '2x projectiles at 0.62x damage each' },
  { id: 2, name: 'Glass-Crucible', desc: '+65% damage, -15% range' },
  { id: 3, name: 'Midas-Slag', desc: '+4 Shards per kill' },
  { id: 4, name: 'Ricochet-Shard', desc: '+2 chain bounces' },
  { id: 5, name: 'Overclocked-Spring', desc: '+38% fire rate' },
  { id: 6, name: 'Seal-Mender', desc: '+1 Seal every 25 kills (cap 20)' },
  { id: 7, name: 'Volatile-Core', desc: '+0.85 splash radius' },
  { id: 8, name: 'Cursed-Execution', desc: '+80% dmg below 45% HP, -10% above 90% HP' },
]);

export const MERCS_CATALOG = Object.freeze([
  { id: 0, name: 'Ash-Hound Pack', cost: 25, income: 3, count: 3, desc: '3x fast Ash-Hounds' },
  { id: 1, name: 'Rivet-Bulwark', cost: 45, income: 6, count: 2, desc: '2x armored Rivet-Bulwarks' },
  { id: 2, name: 'Censer-Bearer', cost: 65, income: 9, count: 2, desc: '2x shielded Spore-Mist healers' },
  { id: 3, name: 'Kiln-Pinion Air', cost: 90, income: 13, count: 2, desc: '2x Ash-Borne Kiln-Pinions' },
  { id: 4, name: 'Gargolith', cost: 140, income: 21, count: 1, desc: '1x heavy 56% armor Gargolith' },
  { id: 5, name: 'Glass-Harrier', cost: 200, income: 32, count: 2, desc: '2x shielded fast Ash-Borne Harriers' },
  { id: 6, name: 'Cairn-Breaker', cost: 320, income: 52, count: 1, desc: '1x Boss send with 5 Seal penalty' },
]);

export const AI_STYLES = Object.freeze([
  'Architect',
  'Rusher',
  'Alchemist',
  'Brutal',
]);

export const ROSTER_LAYOUT = Object.freeze({
  HEADER_LEN: 3,
  PLAYER_STRIDE: 13,
});

/**
 * Zero-allocation parser for the packed Float32Array multiplayer roster buffer.
 * Header (3 floats): [playerCount, viewPlayer, winnerId (-1 while ongoing)].
 * Per-player (13 floats): [playerId, factionId, isAi, aiStyle, alive, gold, lives, wave, income, kills, mercsSent, avgPathLen, score].
 */
export function parseRosterView(buf: Float32Array): RosterView {
  const playerCount = buf[0] | 0;
  const viewPlayer = buf[1] | 0;
  const winnerId = buf[2] | 0;
  const playersOffset = ROSTER_LAYOUT.HEADER_LEN;
  const players: RosterPlayerView[] = [];

  for (let i = 0; i < playerCount; i++) {
    const o = playersOffset + i * ROSTER_LAYOUT.PLAYER_STRIDE;
    players.push({
      playerId: buf[o] | 0,
      factionId: buf[o + 1] | 0,
      isAi: buf[o + 2] > 0.5,
      aiStyle: buf[o + 3] | 0,
      alive: buf[o + 4] > 0.5,
      gold: buf[o + 5] | 0,
      lives: buf[o + 6] | 0,
      wave: buf[o + 7] | 0,
      income: buf[o + 8] | 0,
      kills: buf[o + 9] | 0,
      mercsSent: buf[o + 10] | 0,
      avgPathLen: buf[o + 11] | 0,
      score: buf[o + 12] | 0,
    });
  }

  return {
    buf,
    playerCount,
    viewPlayer,
    winnerId,
    playersOffset,
    players,
  };
}

// ---------------------------------------------------------------------------
// BTD6 3-Path Crosspath Upgrade System (4-2-0 Rule: 20 x 3 x 4 = 240 Upgrades)
// ---------------------------------------------------------------------------

export const PATH_UPGRADES: readonly (readonly (readonly PathUpgradeSpec[])[])[] = Object.freeze([
  // Kind 0
  [
    [
      {"name":"Twin Fletcher","desc":"+1 quarrel per volley","cost":30,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Barbed Fans","desc":"+10 dmg, +15% pierce","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Triple Flock","desc":"+1 quarrel, +28% speed","cost":105,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.28,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Sky-Reaper Battery","desc":"5-bolt hail, +35% dmg","cost":185,"dmgAdd":22,"dmgMult":1.35,"fireRateMult":1.25,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":2,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Bodkin Tips","desc":"+12 dmg, +20% pierce","cost":30,"dmgAdd":12,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Serrated Quills","desc":"+12 burn/bleed DPS","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.1,"burnDps":12,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Hook-Chain Bolt","desc":"Yanks foes back, +40% exec","cost":100,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":16,"stunDur":0,"knockback":0.35,"bountyAdd":0,"executeBonus":0.4,"shieldMult":0},
      {"name":"Ironwood Executioner","desc":"+65% dmg, shreds armor","cost":180,"dmgAdd":42,"dmgMult":1.65,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":22,"stunDur":0,"knockback":0.45,"bountyAdd":0,"executeBonus":0.6,"shieldMult":0},
    ],
    [
      {"name":"Spyglass Sight","desc":"+1.0 range, +10% rate","cost":28,"dmgAdd":3,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Tithe Quarrels","desc":"+1 Shard/kill, +0.6 range","cost":52,"dmgAdd":8,"dmgMult":1,"fireRateMult":1,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Wind-Piercer","desc":"+1.1 range, +35% speed","cost":98,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.35,"rangeAdd":1.1,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Hawk-Eyed Warden","desc":"+1.4 range, +3s bounty","cost":175,"dmgAdd":46,"dmgMult":1.4,"fireRateMult":1.25,"rangeAdd":1.4,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":3,"executeBonus":0.25,"shieldMult":0},
    ],
  ],
  // Kind 1
  [
    [
      {"name":"Cold Brine","desc":"+8% slow, +0.6s dur","cost":35,"dmgAdd":5,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Glacial Snap","desc":"0.25s freeze, +0.35 rad","cost":60,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0.35,"pierceAdd":0.1,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.25,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Permafrost Well","desc":"0.55s freeze, +0.45 rad","cost":110,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.15,"slowBonus":0.1,"slowDurAdd":0.8,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.55,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Absolute Zero","desc":"0.90s freeze nova, +50% dmg","cost":190,"dmgAdd":48,"dmgMult":1.5,"fireRateMult":1.18,"rangeAdd":0.6,"splashAdd":0.65,"pierceAdd":0.2,"slowBonus":0.1,"slowDurAdd":1.2,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.9,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Caustic Salt","desc":"15% armor shred on hit","cost":35,"dmgAdd":6,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Brittle Crust","desc":"+30% shield dmg, 25% shred","cost":62,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.3},
      {"name":"Salt-Leech Mire","desc":"+2s kill bounty, 35% shred","cost":112,"dmgAdd":28,"dmgMult":1.2,"fireRateMult":1.12,"rangeAdd":0.2,"splashAdd":0.35,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":14,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.4},
      {"name":"Acidic Deluge","desc":"50% shred, +60% shield dmg","cost":195,"dmgAdd":52,"dmgMult":1.45,"fireRateMult":1.22,"rangeAdd":0.4,"splashAdd":0.55,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.5,"burnDps":24,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.6},
    ],
    [
      {"name":"Wide Nozzle","desc":"+0.8 range, +0.35 splash","cost":32,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.8,"splashAdd":0.35,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Brine Surge","desc":"Knockback 0.28u, +18% rate","cost":58,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.28,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Flash Geyser","desc":"Strong 0.55u knockback","cost":105,"dmgAdd":22,"dmgMult":1.18,"fireRateMult":1.2,"rangeAdd":0.7,"splashAdd":0.45,"pierceAdd":0,"slowBonus":0.05,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.55,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Tidal Monsoon","desc":"Massive splash & pushback","cost":185,"dmgAdd":42,"dmgMult":1.4,"fireRateMult":1.28,"rangeAdd":1,"splashAdd":0.75,"pierceAdd":0.15,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.75,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
  ],
  // Kind 2
  [
    [
      {"name":"Heavy Powder","desc":"+32 dmg, +0.40 splash","cost":40,"dmgAdd":32,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0.4,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Cluster Shells","desc":"+48 dmg, +0.55 splash","cost":72,"dmgAdd":48,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.2,"splashAdd":0.55,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Catapult Mortar","desc":"+85 dmg, 0.3s shell stun","cost":130,"dmgAdd":85,"dmgMult":1.25,"fireRateMult":1.12,"rangeAdd":0.4,"splashAdd":0.65,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.3,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Caldera Obliterator","desc":"+160 dmg, massive blast","cost":230,"dmgAdd":160,"dmgMult":1.55,"fireRateMult":1.15,"rangeAdd":0.6,"splashAdd":0.9,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":24,"stunDur":0.45,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Slag Pitch","desc":"20 burn DPS on impact","cost":38,"dmgAdd":16,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":20,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Molten Shrapnel","desc":"Shreds 20% armor, +30 burn","cost":70,"dmgAdd":32,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0.25,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":30,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Magma Trench","desc":"42 burn DPS, +35% dmg","cost":128,"dmgAdd":56,"dmgMult":1.35,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":42,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Pyroclast Core","desc":"65 burn DPS, 45% shred","cost":220,"dmgAdd":110,"dmgMult":1.5,"fireRateMult":1.22,"rangeAdd":0.5,"splashAdd":0.6,"pierceAdd":0.35,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.45,"burnDps":65,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Flak Fuse","desc":"Unlocks anti-air flak!","cost":42,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.5,"splashAdd":0.2,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Fast Breech","desc":"+28% fire rate, +0.6 rng","cost":72,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Twin-Tube Battery","desc":"Fires 2 shells per volley","cost":132,"dmgAdd":30,"dmgMult":1.1,"fireRateMult":1.2,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Sky-Breaker Flak","desc":"3 shells, massive AA reach","cost":225,"dmgAdd":58,"dmgMult":1.38,"fireRateMult":1.3,"rangeAdd":1.1,"splashAdd":0.55,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0.2,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
    ],
  ],
  // Kind 3
  [
    [
      {"name":"Focused Prism","desc":"+28 dmg, +10% pierce","cost":42,"dmgAdd":28,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Vitriol Beam","desc":"+48 dmg, +30% execute","cost":76,"dmgAdd":48,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.3,"shieldMult":0},
      {"name":"Thermal Lance","desc":"+90 dmg, +40% shield dmg","cost":135,"dmgAdd":90,"dmgMult":1.25,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.35,"shieldMult":0.4},
      {"name":"Sun-Eater Beam","desc":"+180 dmg, true meltdown","cost":240,"dmgAdd":180,"dmgMult":1.6,"fireRateMult":1.24,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":30,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.55,"shieldMult":0.6},
    ],
    [
      {"name":"Split Facet","desc":"Refracts to +2 targets","cost":42,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Crystal Echo","desc":"+2 chain, +18% fire rate","cost":74,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Prism Cascade","desc":"+2 chain, +35% dmg","cost":132,"dmgAdd":42,"dmgMult":1.35,"fireRateMult":1.15,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.2},
      {"name":"Solar Lattice","desc":"+3 chain, rapid prism arc","cost":230,"dmgAdd":82,"dmgMult":1.5,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":3,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.35},
    ],
    [
      {"name":"Long Aperture","desc":"+1.0 range, +25% shield","cost":38,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
      {"name":"Dispel Flare","desc":"+45% shield, 20% shred","cost":68,"dmgAdd":20,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.45},
      {"name":"Shatter Pulse","desc":"0.35s stun, +2s bounty","cost":125,"dmgAdd":42,"dmgMult":1.22,"fireRateMult":1.15,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":0,"stunDur":0.35,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.6},
      {"name":"Astral Regulator","desc":"+1.2 rng, heavy shield break","cost":215,"dmgAdd":78,"dmgMult":1.45,"fireRateMult":1.25,"rangeAdd":1.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.45,"burnDps":0,"stunDur":0.5,"knockback":0,"bountyAdd":3,"executeBonus":0.3,"shieldMult":0.8},
    ],
  ],
  // Kind 4
  [
    [
      {"name":"Deep Basin","desc":"+0.45 splash, +8% slow","cost":45,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0.45,"pierceAdd":0.1,"slowBonus":0.08,"slowDurAdd":0.5,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Riptide Pull","desc":"+0.45 rad, 0.35u slow knock","cost":80,"dmgAdd":28,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.1,"slowBonus":0.06,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.35,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Vortex Surge","desc":"+0.60 rad, 0.45s freeze","cost":142,"dmgAdd":58,"dmgMult":1.25,"fireRateMult":1.15,"rangeAdd":0.4,"splashAdd":0.6,"pierceAdd":0.15,"slowBonus":0.08,"slowDurAdd":0.8,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.45,"knockback":0.45,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Abyssal Maelstrom","desc":"Massive freeze vortex","cost":250,"dmgAdd":110,"dmgMult":1.5,"fireRateMult":1.22,"rangeAdd":0.7,"splashAdd":0.85,"pierceAdd":0.2,"slowBonus":0.08,"slowDurAdd":1.2,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.85,"knockback":0.65,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Boiling Steam","desc":"22 burn DPS, +20% pierce","cost":44,"dmgAdd":18,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":22,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Scald Plume","desc":"+42 dmg, 30% armor shred","cost":78,"dmgAdd":42,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":0,"splashAdd":0.3,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":32,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.3},
      {"name":"Acidic Geyser","desc":"48 burn DPS, +40% dmg","cost":138,"dmgAdd":72,"dmgMult":1.4,"fireRateMult":1.16,"rangeAdd":0.3,"splashAdd":0.4,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.4,"burnDps":48,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.45},
      {"name":"Caldera Cauldron","desc":"72 burn DPS, 55% shred","cost":240,"dmgAdd":130,"dmgMult":1.55,"fireRateMult":1.25,"rangeAdd":0.5,"splashAdd":0.6,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.55,"burnDps":72,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.6},
    ],
    [
      {"name":"Frost Shards","desc":"+0.8 range, +18% rate","cost":42,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Rime Tithe","desc":"+2 Shards/kill, +0.5 rng","cost":75,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.14,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0},
      {"name":"Glacial Execute","desc":"+45% exec vs <40% HP","cost":135,"dmgAdd":50,"dmgMult":1.25,"fireRateMult":1.2,"rangeAdd":0.6,"splashAdd":0.3,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.3,"knockback":0,"bountyAdd":2,"executeBonus":0.45,"shieldMult":0},
      {"name":"Oath-Keeper's Vat","desc":"+3s bounty, 0.6s shatter","cost":230,"dmgAdd":96,"dmgMult":1.48,"fireRateMult":1.28,"rangeAdd":1,"splashAdd":0.55,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.6,"knockback":0,"bountyAdd":3,"executeBonus":0.65,"shieldMult":0},
    ],
  ],
  // Kind 5
  [
    [
      {"name":"Copper Coils","desc":"+2 chain targets, +12 dmg","cost":45,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Forked Arc","desc":"+2 chain, +18% fire rate","cost":82,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Overload Relay","desc":"+2 chain, +38% dmg","cost":145,"dmgAdd":50,"dmgMult":1.38,"fireRateMult":1.18,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Tempest Crown","desc":"12-target storm spire","cost":255,"dmgAdd":92,"dmgMult":1.6,"fireRateMult":1.25,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":3,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.2,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Arc Disruptor","desc":"+40% dmg vs shields","cost":42,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.4},
      {"name":"Stun Pulse","desc":"0.22s stun, +15% shred","cost":78,"dmgAdd":28,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0.22,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.4},
      {"name":"Polarity Reverser","desc":"0.40s stun, knockback","cost":140,"dmgAdd":52,"dmgMult":1.25,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":0,"stunDur":0.4,"knockback":0.22,"bountyAdd":0,"executeBonus":0,"shieldMult":0.6},
      {"name":"Ion Cataclysm","desc":"Heavy stun & shield melt","cost":240,"dmgAdd":98,"dmgMult":1.48,"fireRateMult":1.22,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0.4,"burnDps":0,"stunDur":0.6,"knockback":0.35,"bountyAdd":0,"executeBonus":0,"shieldMult":0.9},
    ],
    [
      {"name":"Capacitor Bank","desc":"+22% fire rate, +0.6 rng","cost":40,"dmgAdd":8,"dmgMult":1,"fireRateMult":1.22,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Surge Tithe","desc":"+2s bounty, +18% rate","cost":75,"dmgAdd":18,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0},
      {"name":"Dynamo Loop","desc":"+30% rate, +0.8 range","cost":136,"dmgAdd":42,"dmgMult":1.22,"fireRateMult":1.3,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0},
      {"name":"Perpetual Coil","desc":"Hyper-rate arc torrent","cost":235,"dmgAdd":84,"dmgMult":1.45,"fireRateMult":1.4,"rangeAdd":1,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":3,"executeBonus":0,"shieldMult":0},
    ],
  ],
  // Kind 6
  [
    [
      {"name":"Heavy Limb","desc":"+42 dmg, +10% pierce","cost":44,"dmgAdd":42,"dmgMult":1,"fireRateMult":1,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Heartseeker","desc":"+78 dmg, +35% execute","cost":80,"dmgAdd":78,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.35,"shieldMult":0},
      {"name":"Titanic Harpoon","desc":"+140 dmg, +50% execute","cost":145,"dmgAdd":140,"dmgMult":1.28,"fireRateMult":1.12,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0.25,"knockback":0,"bountyAdd":0,"executeBonus":0.5,"shieldMult":0},
      {"name":"Leviathan Slayer","desc":"+260 dmg, Boss wrecker","cost":255,"dmgAdd":260,"dmgMult":1.6,"fireRateMult":1.18,"rangeAdd":1.2,"splashAdd":0,"pierceAdd":0.3,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":0,"stunDur":0.4,"knockback":0,"bountyAdd":0,"executeBonus":0.75,"shieldMult":0.3},
    ],
    [
      {"name":"Thorn Barbs","desc":"22 burn/poison DPS","cost":42,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":22,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Spore Pod","desc":"+0.85 splash burst","cost":76,"dmgAdd":36,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":0,"splashAdd":0.85,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":32,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Bramble Piercer","desc":"+2 chain pierce, 42 DPS","cost":136,"dmgAdd":65,"dmgMult":1.28,"fireRateMult":1.14,"rangeAdd":0.4,"splashAdd":0.45,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":42,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Verdant Plague","desc":"+3 chain, massive spore AoE","cost":238,"dmgAdd":120,"dmgMult":1.5,"fireRateMult":1.22,"rangeAdd":0.6,"splashAdd":0.7,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":3,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":65,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Fast Winch","desc":"+26% fire rate","cost":40,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.26,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Twin Bolts","desc":"+1 bolt/volley, +1s bounty","cost":78,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Rapid Auto-Bow","desc":"+32% rate, +0.9 range","cost":138,"dmgAdd":48,"dmgMult":1.2,"fireRateMult":1.32,"rangeAdd":0.9,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0},
      {"name":"Graft-Harvester","desc":"3-bolt siege gatling","cost":235,"dmgAdd":92,"dmgMult":1.42,"fireRateMult":1.35,"rangeAdd":1,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":3,"executeBonus":0.25,"shieldMult":0},
    ],
  ],
  // Kind 7
  [
    [
      {"name":"Void Pull","desc":"0.35u knockback, +22 dmg","cost":48,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0.25,"pierceAdd":0,"slowBonus":0.06,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.35,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Singularity Lens","desc":"0.60u pull-back, +0.4 rad","cost":86,"dmgAdd":46,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.4,"splashAdd":0.4,"pierceAdd":0,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.2,"knockback":0.6,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Rift Warp","desc":"0.95u warp-back, 0.45s stun","cost":150,"dmgAdd":88,"dmgMult":1.32,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0.5,"pierceAdd":0,"slowBonus":0.08,"slowDurAdd":0.8,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.45,"knockback":0.95,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Event Horizon","desc":"Huge warp-back & true AoE","cost":260,"dmgAdd":165,"dmgMult":1.55,"fireRateMult":1.25,"rangeAdd":0.8,"splashAdd":0.7,"pierceAdd":0,"slowBonus":0.1,"slowDurAdd":1,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.75,"knockback":1.35,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Obsidian Tithe","desc":"+2s kill bounty, +18 dmg","cost":45,"dmgAdd":18,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0},
      {"name":"Glass Fracture","desc":"+45% shield, 24 burn DPS","cost":84,"dmgAdd":38,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":24,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.45},
      {"name":"Void Siphon","desc":"+4s bounty, +42% exec","cost":148,"dmgAdd":72,"dmgMult":1.3,"fireRateMult":1.18,"rangeAdd":0.4,"splashAdd":0.3,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":36,"stunDur":0,"knockback":0,"bountyAdd":4,"executeBonus":0.42,"shieldMult":0.55},
      {"name":"Black-Glass Monarch","desc":"+6s bounty, huge void dmg","cost":255,"dmgAdd":145,"dmgMult":1.58,"fireRateMult":1.25,"rangeAdd":0.7,"splashAdd":0.55,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":52,"stunDur":0,"knockback":0,"bountyAdd":6,"executeBonus":0.65,"shieldMult":0.8},
    ],
    [
      {"name":"Mirror Halo","desc":"+0.9 range, +18% rate","cost":44,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.9,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Prism Split","desc":"+2 chain arcs, +0.6 rng","cost":82,"dmgAdd":28,"dmgMult":1,"fireRateMult":1.16,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Hyper-Oculum","desc":"+32% rate, +0.9 range","cost":145,"dmgAdd":58,"dmgMult":1.25,"fireRateMult":1.32,"rangeAdd":0.9,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Omniscient Eye","desc":"Full-map rapid true beam","cost":250,"dmgAdd":118,"dmgMult":1.5,"fireRateMult":1.38,"rangeAdd":1.5,"splashAdd":0.4,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.25,"shieldMult":0.35},
    ],
  ],
  // Kind 8
  [
    [
      {"name":"Brine Shells","desc":"+30 dmg, +0.40 splash","cost":40,"dmgAdd":30,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0.4,"pierceAdd":0.12,"slowBonus":0.06,"slowDurAdd":0.5,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Tidal Crash","desc":"+46 dmg, +0.55 splash","cost":72,"dmgAdd":46,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.2,"splashAdd":0.55,"pierceAdd":0.12,"slowBonus":0.06,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.3,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Abyssal Lob","desc":"+80 dmg, 0.35s shell stun","cost":130,"dmgAdd":80,"dmgMult":1.25,"fireRateMult":1.12,"rangeAdd":0.4,"splashAdd":0.65,"pierceAdd":0.16,"slowBonus":0.08,"slowDurAdd":0.8,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.35,"knockback":0.45,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Maelstrom Battery","desc":"+150 dmg, huge chill blast","cost":230,"dmgAdd":150,"dmgMult":1.52,"fireRateMult":1.16,"rangeAdd":0.6,"splashAdd":0.9,"pierceAdd":0.25,"slowBonus":0.1,"slowDurAdd":1,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0.55,"knockback":0.65,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Salt Charge","desc":"15% shred, +20 dmg","cost":38,"dmgAdd":20,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.16,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Acid Foam","desc":"25% shred, +30 shield dmg","cost":70,"dmgAdd":34,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0.25,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":18,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.3},
      {"name":"Bilge Deluge","desc":"38% shred, +35% dmg","cost":128,"dmgAdd":58,"dmgMult":1.35,"fireRateMult":1.16,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.38,"burnDps":30,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.45},
      {"name":"Hadal Corrosion","desc":"52% shred, +65% shield","cost":220,"dmgAdd":108,"dmgMult":1.5,"fireRateMult":1.22,"rangeAdd":0.5,"splashAdd":0.6,"pierceAdd":0.35,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.52,"burnDps":48,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.65},
    ],
    [
      {"name":"Sky-Spout Fuse","desc":"Unlocks anti-air flak!","cost":42,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.5,"splashAdd":0.2,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Pressure Pump","desc":"+28% fire rate, +0.6 rng","cost":72,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Twin Spouts","desc":"Fires 2 shells per volley","cost":132,"dmgAdd":30,"dmgMult":1.1,"fireRateMult":1.2,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Squall Bombard","desc":"3 shells, air-burst chill","cost":225,"dmgAdd":56,"dmgMult":1.38,"fireRateMult":1.3,"rangeAdd":1.1,"splashAdd":0.55,"pierceAdd":0.2,"slowBonus":0.06,"slowDurAdd":0.5,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0.22,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
    ],
  ],
  // Kind 9
  [
    [
      {"name":"Hydro Cutter","desc":"+26 dmg, +10% pierce","cost":42,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.02,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Frost Stream","desc":"+44 dmg, +28% execute","cost":76,"dmgAdd":44,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0.06,"slowDurAdd":0.5,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.28,"shieldMult":0},
      {"name":"Trench Lance","desc":"+86 dmg, +40% shield dmg","cost":135,"dmgAdd":86,"dmgMult":1.25,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0.12,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.35,"shieldMult":0.4},
      {"name":"Riptide Beam","desc":"+172 dmg, deep armor melt","cost":240,"dmgAdd":172,"dmgMult":1.58,"fireRateMult":1.24,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0.08,"slowDurAdd":0.9,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":0,"stunDur":0.3,"knockback":0,"bountyAdd":0,"executeBonus":0.55,"shieldMult":0.6},
    ],
    [
      {"name":"Forked Jet","desc":"Splits to +2 targets","cost":42,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Mist Cascade","desc":"+2 chain, +18% fire rate","cost":74,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0.04,"slowDurAdd":0.4,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Undertow Arc","desc":"+2 chain, +35% dmg","cost":132,"dmgAdd":40,"dmgMult":1.35,"fireRateMult":1.16,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.05,"slowBonus":0.05,"slowDurAdd":0.4,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.2},
      {"name":"Siren Conduit","desc":"+3 chain, rapid water arc","cost":230,"dmgAdd":78,"dmgMult":1.5,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0.06,"slowDurAdd":0.6,"chainAdd":3,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.35},
    ],
    [
      {"name":"Deep Sight","desc":"+1.0 range, +25% shield","cost":38,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
      {"name":"Salt Tithe","desc":"+2s bounty, 20% shred","cost":68,"dmgAdd":20,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.4},
      {"name":"Surge Knock","desc":"0.35u knockback, +0.8 rng","cost":125,"dmgAdd":42,"dmgMult":1.22,"fireRateMult":1.15,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":0,"stunDur":0.25,"knockback":0.35,"bountyAdd":2,"executeBonus":0,"shieldMult":0.55},
      {"name":"Tide Regulator","desc":"+1.2 rng, heavy shield break","cost":215,"dmgAdd":76,"dmgMult":1.45,"fireRateMult":1.25,"rangeAdd":1.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.45,"burnDps":0,"stunDur":0.45,"knockback":0.5,"bountyAdd":3,"executeBonus":0.3,"shieldMult":0.75},
    ],
  ],
  // Kind 10
  [
    [
      {"name":"Twin Spark","desc":"+1 bolt per volley","cost":30,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Wired Coils","desc":"+1 chain, +15% pierce","cost":55,"dmgAdd":8,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Voltaic Burst","desc":"+1 bolt, +26% rate","cost":105,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.26,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Arc-Storm Array","desc":"3-bolt chaining hail","cost":185,"dmgAdd":20,"dmgMult":1.35,"fireRateMult":1.25,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Charged Tips","desc":"+10 dmg, +20% pierce","cost":30,"dmgAdd":10,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Static Breaker","desc":"+30% shield, 10% shred","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.1,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.3},
      {"name":"Jolt Lance","desc":"0.22s stun, +35% exec","cost":100,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.18,"burnDps":0,"stunDur":0.22,"knockback":0,"bountyAdd":0,"executeBonus":0.35,"shieldMult":0.45},
      {"name":"Overvolt Needle","desc":"+60% dmg, shield melt","cost":180,"dmgAdd":38,"dmgMult":1.6,"fireRateMult":1.16,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0.28,"burnDps":0,"stunDur":0.35,"knockback":0,"bountyAdd":0,"executeBonus":0.55,"shieldMult":0.65},
    ],
    [
      {"name":"Coil Antenna","desc":"+1.0 range, +12% rate","cost":28,"dmgAdd":3,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Copper Tithe","desc":"+1s bounty, +0.6 range","cost":52,"dmgAdd":7,"dmgMult":1,"fireRateMult":1.04,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Quick Relay","desc":"+1.0 range, +32% speed","cost":98,"dmgAdd":18,"dmgMult":1,"fireRateMult":1.32,"rangeAdd":1,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Tesla Sentry","desc":"+1.3 range, +3s bounty","cost":175,"dmgAdd":40,"dmgMult":1.38,"fireRateMult":1.25,"rangeAdd":1.3,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":3,"executeBonus":0.25,"shieldMult":0},
    ],
  ],
  // Kind 11
  [
    [
      {"name":"Static Field","desc":"+8% slow, +0.6s dur","cost":35,"dmgAdd":5,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Arc Lock","desc":"0.25s stun, +1 chain","cost":60,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.25,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Stasis Coil","desc":"0.52s stun, +1 chain","cost":110,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0.1,"slowDurAdd":0.8,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.52,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"EMP Obelisk","desc":"0.85s chain stun, +50% dmg","cost":190,"dmgAdd":48,"dmgMult":1.5,"fireRateMult":1.18,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0.1,"slowDurAdd":1.1,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.85,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Ozone Shred","desc":"15% armor shred on hit","cost":35,"dmgAdd":6,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Shield Drain","desc":"+35% shield, 25% shred","cost":62,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.35},
      {"name":"Magnetize","desc":"+2s bounty, 35% shred","cost":112,"dmgAdd":28,"dmgMult":1.2,"fireRateMult":1.12,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.5},
      {"name":"Sunder Grid","desc":"50% shred, +70% shield","cost":195,"dmgAdd":52,"dmgMult":1.45,"fireRateMult":1.22,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0.5,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.7},
    ],
    [
      {"name":"Tall Mast","desc":"+0.8 range, +1 chain","cost":32,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Pulse Surge","desc":"0.25u knockback, +18% rate","cost":58,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.25,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Repulsor Arc","desc":"0.50u knockback, +1 chain","cost":105,"dmgAdd":22,"dmgMult":1.18,"fireRateMult":1.2,"rangeAdd":0.7,"splashAdd":0,"pierceAdd":0,"slowBonus":0.05,"slowDurAdd":0.4,"chainAdd":1,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.5,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Storm Beacon","desc":"Wide knockback chain web","cost":185,"dmgAdd":42,"dmgMult":1.4,"fireRateMult":1.28,"rangeAdd":1,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.7,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
  ],
  // Kind 12
  [
    [
      {"name":"Rail Capacitor","desc":"+30 dmg, +10% pierce","cost":42,"dmgAdd":30,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Gauss Slug","desc":"+52 dmg, +30% execute","cost":76,"dmgAdd":52,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.15,"knockback":0,"bountyAdd":0,"executeBonus":0.3,"shieldMult":0},
      {"name":"Thunder Rail","desc":"+96 dmg, +40% shield","cost":135,"dmgAdd":96,"dmgMult":1.25,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.22,"burnDps":0,"stunDur":0.25,"knockback":0,"bountyAdd":0,"executeBonus":0.38,"shieldMult":0.4},
      {"name":"Fulminant Core","desc":"+190 dmg, 0.4s stun rail","cost":240,"dmgAdd":190,"dmgMult":1.6,"fireRateMult":1.24,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.38,"burnDps":0,"stunDur":0.4,"knockback":0,"bountyAdd":0,"executeBonus":0.58,"shieldMult":0.6},
    ],
    [
      {"name":"Arc Splitter","desc":"Chains to +2 targets","cost":42,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Coil Bounce","desc":"+2 chain, +18% rate","cost":74,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Surge Cascade","desc":"+2 chain, +35% dmg","cost":132,"dmgAdd":44,"dmgMult":1.35,"fireRateMult":1.15,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
      {"name":"Ion Stormrail","desc":"+3 chain, rapid arc rail","cost":230,"dmgAdd":84,"dmgMult":1.5,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":3,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.4},
    ],
    [
      {"name":"Long Barrel","desc":"+1.0 range, +25% shield","cost":38,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
      {"name":"Breaker Shot","desc":"+45% shield, 20% shred","cost":68,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.45},
      {"name":"Bounty Slug","desc":"+2s bounty, 0.35s stun","cost":125,"dmgAdd":44,"dmgMult":1.22,"fireRateMult":1.15,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":0,"stunDur":0.35,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.6},
      {"name":"Saint's Cannon","desc":"+1.2 rng, massive pierce","cost":215,"dmgAdd":80,"dmgMult":1.45,"fireRateMult":1.25,"rangeAdd":1.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.45,"burnDps":0,"stunDur":0.5,"knockback":0,"bountyAdd":3,"executeBonus":0.3,"shieldMult":0.8},
    ],
  ],
  // Kind 13
  [
    [
      {"name":"Twin Harpoons","desc":"+1 harpoon per volley","cost":30,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Barbed Flukes","desc":"+10 dmg, +15% pierce","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0.04,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Triple Salvo","desc":"+1 harpoon, +26% speed","cost":105,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.26,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0.04,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Whaler's Battery","desc":"5-spear chill volley","cost":185,"dmgAdd":22,"dmgMult":1.35,"fireRateMult":1.25,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0.06,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":2,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Rime Barbs","desc":"+10 dmg, +20% pierce","cost":30,"dmgAdd":10,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0.06,"slowDurAdd":0.5,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Ice Anchors","desc":"0.28u pull, 12% shred","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.02,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0.04,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.12,"burnDps":0,"stunDur":0,"knockback":0.28,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Drag Chain","desc":"0.42u pull, +40% exec","cost":100,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0.04,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.18,"burnDps":0,"stunDur":0,"knockback":0.42,"bountyAdd":0,"executeBonus":0.4,"shieldMult":0},
      {"name":"Kraken Tether","desc":"+65% dmg, heavy yank","cost":180,"dmgAdd":42,"dmgMult":1.65,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0.06,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.28,"burnDps":0,"stunDur":0.25,"knockback":0.58,"bountyAdd":0,"executeBonus":0.58,"shieldMult":0},
    ],
    [
      {"name":"Brine Sight","desc":"+1.0 range, +10% rate","cost":28,"dmgAdd":3,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Salvage Lines","desc":"+1s bounty, +0.6 range","cost":52,"dmgAdd":8,"dmgMult":1,"fireRateMult":1,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Gale Rail","desc":"+1.1 range, +35% speed","cost":98,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.35,"rangeAdd":1.1,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Oath-Rail Warden","desc":"+1.4 range, +3s bounty","cost":175,"dmgAdd":44,"dmgMult":1.4,"fireRateMult":1.25,"rangeAdd":1.4,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":3,"executeBonus":0.25,"shieldMult":0},
    ],
  ],
  // Kind 14
  [
    [
      {"name":"Thick Spores","desc":"+8% slow, +0.6s dur","cost":35,"dmgAdd":5,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0.25,"pierceAdd":0,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Snare Vines","desc":"0.22s root, +0.35 rad","cost":60,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0.35,"pierceAdd":0.1,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.22,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Bramble Bloom","desc":"0.48s root, +0.45 rad","cost":110,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.15,"slowBonus":0.1,"slowDurAdd":0.8,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.48,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Overgrowth Cloud","desc":"0.80s root nova, +50% dmg","cost":190,"dmgAdd":48,"dmgMult":1.5,"fireRateMult":1.18,"rangeAdd":0.6,"splashAdd":0.65,"pierceAdd":0.2,"slowBonus":0.1,"slowDurAdd":1.2,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.8,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Rot Powder","desc":"15% shred, 12 poison DPS","cost":35,"dmgAdd":6,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":12,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Blight Haze","desc":"25% shred, 22 poison DPS","cost":62,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0.2,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":22,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
      {"name":"Spore Tax","desc":"+2s bounty, 35% shred","cost":112,"dmgAdd":28,"dmgMult":1.2,"fireRateMult":1.12,"rangeAdd":0.2,"splashAdd":0.35,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":34,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.35},
      {"name":"Mycelial Plague","desc":"50% shred, heavy poison","cost":195,"dmgAdd":52,"dmgMult":1.45,"fireRateMult":1.22,"rangeAdd":0.4,"splashAdd":0.55,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.5,"burnDps":52,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.55},
    ],
    [
      {"name":"Wide Fume","desc":"+0.8 range, +0.35 splash","cost":32,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.8,"splashAdd":0.35,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Briar Gust","desc":"0.26u push, +18% rate","cost":58,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.26,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Gale Censer","desc":"0.52u push, +0.45 splash","cost":105,"dmgAdd":22,"dmgMult":1.18,"fireRateMult":1.2,"rangeAdd":0.7,"splashAdd":0.45,"pierceAdd":0,"slowBonus":0.05,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.52,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Forest Tempest","desc":"Massive spore knockback","cost":185,"dmgAdd":42,"dmgMult":1.4,"fireRateMult":1.28,"rangeAdd":1,"splashAdd":0.75,"pierceAdd":0.15,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.72,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
  ],
  // Kind 15
  [
    [
      {"name":"Ironwood Rocks","desc":"+32 dmg, +0.40 splash","cost":40,"dmgAdd":32,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0.4,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Bramble Pods","desc":"+48 dmg, +0.55 splash","cost":72,"dmgAdd":48,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.2,"splashAdd":0.55,"pierceAdd":0.12,"slowBonus":0.05,"slowDurAdd":0.5,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Timber Breaker","desc":"+84 dmg, 0.35s root stun","cost":130,"dmgAdd":84,"dmgMult":1.25,"fireRateMult":1.12,"rangeAdd":0.4,"splashAdd":0.65,"pierceAdd":0.18,"slowBonus":0.06,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.35,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Elder Trebuchet","desc":"+158 dmg, massive snare","cost":230,"dmgAdd":158,"dmgMult":1.55,"fireRateMult":1.15,"rangeAdd":0.6,"splashAdd":0.9,"pierceAdd":0.25,"slowBonus":0.08,"slowDurAdd":0.9,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.18,"burnDps":0,"stunDur":0.55,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Thorn Pitch","desc":"20 poison DPS on impact","cost":38,"dmgAdd":16,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":20,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Sap Shrapnel","desc":"20% shred, +30 poison","cost":70,"dmgAdd":32,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0.25,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":30,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Rot Trench","desc":"42 poison DPS, +35% dmg","cost":128,"dmgAdd":56,"dmgMult":1.35,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.32,"burnDps":42,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Plague Heart","desc":"64 poison DPS, 45% shred","cost":220,"dmgAdd":108,"dmgMult":1.5,"fireRateMult":1.22,"rangeAdd":0.5,"splashAdd":0.6,"pierceAdd":0.35,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.45,"burnDps":64,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Canopy Fuse","desc":"Unlocks anti-air pods!","cost":42,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.5,"splashAdd":0.2,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Spring Arm","desc":"+28% fire rate, +0.6 rng","cost":72,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Twin Slings","desc":"Fires 2 pods per volley","cost":132,"dmgAdd":30,"dmgMult":1.1,"fireRateMult":1.2,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Briar Flak","desc":"3 pods, sweeping AA reach","cost":225,"dmgAdd":58,"dmgMult":1.38,"fireRateMult":1.3,"rangeAdd":1.1,"splashAdd":0.55,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0.22,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
    ],
  ],
  // Kind 16
  [
    [
      {"name":"Heartwood Thorns","desc":"+24 dmg, +10% pierce","cost":42,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.04,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Venom Tip","desc":"+42 dmg, +32% execute","cost":76,"dmgAdd":42,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.3,"splashAdd":0,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":16,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.32,"shieldMult":0},
      {"name":"Graft Lance","desc":"+80 dmg, +40% shield","cost":135,"dmgAdd":80,"dmgMult":1.25,"fireRateMult":1.2,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.22,"burnDps":24,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.4,"shieldMult":0.4},
      {"name":"Apex Thorn","desc":"+165 dmg, lethal execute","cost":240,"dmgAdd":165,"dmgMult":1.58,"fireRateMult":1.26,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":36,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.65,"shieldMult":0.55},
    ],
    [
      {"name":"Split Needles","desc":"+1 needle per volley","cost":42,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Bough Echo","desc":"+2 chain, +16% rate","cost":74,"dmgAdd":20,"dmgMult":1,"fireRateMult":1.16,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0.05,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Briar Cascade","desc":"+2 chain, +35% dmg","cost":132,"dmgAdd":36,"dmgMult":1.35,"fireRateMult":1.15,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.08,"slowBonus":0,"slowDurAdd":0,"chainAdd":2,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.2},
      {"name":"Thorn Lattice","desc":"+3 chain, multi-needle","cost":230,"dmgAdd":72,"dmgMult":1.48,"fireRateMult":1.26,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":3,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.3},
    ],
    [
      {"name":"Keen Bark","desc":"+1.0 range, +25% shield","cost":38,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
      {"name":"Sap Tithe","desc":"+2s bounty, 20% shred","cost":68,"dmgAdd":18,"dmgMult":1,"fireRateMult":1.14,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.4},
      {"name":"Snare Spine","desc":"0.30s stun, +0.8 range","cost":125,"dmgAdd":38,"dmgMult":1.22,"fireRateMult":1.18,"rangeAdd":0.8,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.3,"burnDps":0,"stunDur":0.3,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.55},
      {"name":"Briar Warden","desc":"+1.2 rng, high-rate pierce","cost":215,"dmgAdd":70,"dmgMult":1.45,"fireRateMult":1.28,"rangeAdd":1.2,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.42,"burnDps":0,"stunDur":0.45,"knockback":0,"bountyAdd":3,"executeBonus":0.3,"shieldMult":0.7},
    ],
  ],
  // Kind 17
  [
    [
      {"name":"Double Shard","desc":"+1 shard per volley","cost":30,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Razor Glass","desc":"+10 dmg, +20% pierce","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Mirror Volley","desc":"+1 shard, +28% speed","cost":105,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.28,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Glass-Hail Spire","desc":"5-shard true pierce hail","cost":185,"dmgAdd":22,"dmgMult":1.35,"fireRateMult":1.25,"rangeAdd":0.5,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":2,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Void Edge","desc":"+12 dmg, +25% pierce","cost":30,"dmgAdd":12,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Fracture Burn","desc":"+35% shield, 12 burn","cost":55,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.04,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.1,"burnDps":12,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.35},
      {"name":"Obsidian Fang","desc":"+26 dmg, +40% execute","cost":100,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0.2,"splashAdd":0,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":18,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.4,"shieldMult":0.45},
      {"name":"Shatter-Execution","desc":"+65% dmg, true cutter","cost":180,"dmgAdd":42,"dmgMult":1.65,"fireRateMult":1.15,"rangeAdd":0.4,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":24,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0.6,"shieldMult":0.65},
    ],
    [
      {"name":"Clear Optic","desc":"+1.0 range, +10% rate","cost":28,"dmgAdd":3,"dmgMult":1,"fireRateMult":1.1,"rangeAdd":1,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Glass Tithe","desc":"+1s bounty, +0.6 range","cost":52,"dmgAdd":8,"dmgMult":1,"fireRateMult":1,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Horizon Lens","desc":"+1.2 range, +34% rate","cost":98,"dmgAdd":22,"dmgMult":1,"fireRateMult":1.34,"rangeAdd":1.2,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":1,"executeBonus":0,"shieldMult":0},
      {"name":"Black-Glass Eye","desc":"+1.5 range, +3s bounty","cost":175,"dmgAdd":44,"dmgMult":1.4,"fireRateMult":1.25,"rangeAdd":1.5,"splashAdd":0,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":3,"executeBonus":0.25,"shieldMult":0},
    ],
  ],
  // Kind 18
  [
    [
      {"name":"Frosted Glass","desc":"+8% slow, +0.6s dur","cost":35,"dmgAdd":5,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.08,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Cryo Prism","desc":"0.28s freeze, +0.35 rad","cost":60,"dmgAdd":12,"dmgMult":1,"fireRateMult":1.06,"rangeAdd":0,"splashAdd":0.35,"pierceAdd":0.12,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.28,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Void Winter","desc":"0.58s freeze, +0.45 rad","cost":110,"dmgAdd":26,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.16,"slowBonus":0.1,"slowDurAdd":0.8,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.58,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Stillness Lens","desc":"0.95s freeze nova, +50% dmg","cost":190,"dmgAdd":50,"dmgMult":1.5,"fireRateMult":1.18,"rangeAdd":0.6,"splashAdd":0.65,"pierceAdd":0.22,"slowBonus":0.1,"slowDurAdd":1.2,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.95,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"True Frost","desc":"15% shred, +15% pierce","cost":35,"dmgAdd":6,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.15,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Prism Break","desc":"+35% shield, 25% shred","cost":62,"dmgAdd":15,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.15,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.25,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.35},
      {"name":"Shatter Tax","desc":"+2s bounty, 35% shred","cost":112,"dmgAdd":30,"dmgMult":1.2,"fireRateMult":1.12,"rangeAdd":0.2,"splashAdd":0.35,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.35,"burnDps":16,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.48},
      {"name":"Glass-Rime Ruin","desc":"50% shred, +70% shield","cost":195,"dmgAdd":54,"dmgMult":1.46,"fireRateMult":1.22,"rangeAdd":0.4,"splashAdd":0.55,"pierceAdd":0.25,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.5,"burnDps":28,"stunDur":0,"knockback":0,"bountyAdd":2,"executeBonus":0,"shieldMult":0.7},
    ],
    [
      {"name":"Wide Aperture","desc":"+0.8 range, +0.35 splash","cost":32,"dmgAdd":4,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.8,"splashAdd":0.35,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Rift Push","desc":"0.30u knockback, +18% rate","cost":58,"dmgAdd":10,"dmgMult":1,"fireRateMult":1.18,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.3,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Mirror Gale","desc":"0.58u knockback, +0.45 rad","cost":105,"dmgAdd":22,"dmgMult":1.18,"fireRateMult":1.2,"rangeAdd":0.7,"splashAdd":0.45,"pierceAdd":0,"slowBonus":0.05,"slowDurAdd":0.4,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.58,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Event Frost","desc":"Massive true-pierce wave","cost":185,"dmgAdd":44,"dmgMult":1.4,"fireRateMult":1.28,"rangeAdd":1,"splashAdd":0.75,"pierceAdd":0.15,"slowBonus":0.08,"slowDurAdd":0.6,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0.8,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
  ],
  // Kind 19
  [
    [
      {"name":"Dense Core","desc":"+34 dmg, +0.40 splash","cost":40,"dmgAdd":34,"dmgMult":1,"fireRateMult":1,"rangeAdd":0,"splashAdd":0.4,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Basalt Cluster","desc":"+50 dmg, +0.55 splash","cost":72,"dmgAdd":50,"dmgMult":1,"fireRateMult":1.08,"rangeAdd":0.2,"splashAdd":0.55,"pierceAdd":0.12,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Glass Meteor","desc":"+90 dmg, 0.32s stun","cost":130,"dmgAdd":90,"dmgMult":1.25,"fireRateMult":1.12,"rangeAdd":0.4,"splashAdd":0.65,"pierceAdd":0.16,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":0,"stunDur":0.32,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Obsidian Impact","desc":"+170 dmg, huge blast","cost":230,"dmgAdd":170,"dmgMult":1.56,"fireRateMult":1.15,"rangeAdd":0.6,"splashAdd":0.9,"pierceAdd":0.24,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.2,"burnDps":20,"stunDur":0.48,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
    ],
    [
      {"name":"Glass Shrapnel","desc":"22 burn DPS, +18% pierce","cost":38,"dmgAdd":18,"dmgMult":1,"fireRateMult":1.05,"rangeAdd":0,"splashAdd":0,"pierceAdd":0.18,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0,"burnDps":22,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Void Ash","desc":"22% shred, +32 burn","cost":70,"dmgAdd":34,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0,"splashAdd":0.25,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.22,"burnDps":32,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.3},
      {"name":"Caldera Slag","desc":"44 burn DPS, +35% dmg","cost":128,"dmgAdd":60,"dmgMult":1.35,"fireRateMult":1.15,"rangeAdd":0.3,"splashAdd":0.45,"pierceAdd":0.22,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.32,"burnDps":44,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.45},
      {"name":"Vitrified Core","desc":"68 burn DPS, 48% shred","cost":220,"dmgAdd":114,"dmgMult":1.52,"fireRateMult":1.22,"rangeAdd":0.5,"splashAdd":0.6,"pierceAdd":0.3,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":false,"armorShred":0.48,"burnDps":68,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.6},
    ],
    [
      {"name":"Shard Flak","desc":"Unlocks anti-air flak!","cost":42,"dmgAdd":14,"dmgMult":1,"fireRateMult":1.12,"rangeAdd":0.5,"splashAdd":0.2,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Swift Loader","desc":"+28% fire rate, +0.6 rng","cost":72,"dmgAdd":24,"dmgMult":1,"fireRateMult":1.28,"rangeAdd":0.6,"splashAdd":0,"pierceAdd":0,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":0,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Dual Crater","desc":"Fires 2 boulders/volley","cost":132,"dmgAdd":32,"dmgMult":1.1,"fireRateMult":1.2,"rangeAdd":0.5,"splashAdd":0.3,"pierceAdd":0.1,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0},
      {"name":"Sky-Shatter","desc":"3 boulders, huge AA reach","cost":225,"dmgAdd":60,"dmgMult":1.38,"fireRateMult":1.3,"rangeAdd":1.1,"splashAdd":0.55,"pierceAdd":0.2,"slowBonus":0,"slowDurAdd":0,"chainAdd":0,"multiShotAdd":1,"antiAir":true,"armorShred":0,"burnDps":0,"stunDur":0.22,"knockback":0,"bountyAdd":0,"executeBonus":0,"shieldMult":0.25},
    ],
  ],
]);

export function canUpgradePath(pathTiers: readonly number[], path: number): boolean {
  if (path < 0 || path >= 3) return false;
  const cur = pathTiers[path] | 0;
  if (cur >= 4) return false;
  let active = 0;
  let otherHigh = false;
  for (let i = 0; i < 3; i++) {
    if (i === path) continue;
    if ((pathTiers[i] | 0) > 0) active++;
    if ((pathTiers[i] | 0) > 2) otherHigh = true;
  }
  if (cur === 0 && active >= 2) return false;
  if (cur >= 2 && otherHigh) return false;
  return true;
}

export function visualTierFromPaths(pathTiers: readonly number[]): number {
  return 1 + Math.max(pathTiers[0] | 0, pathTiers[1] | 0, pathTiers[2] | 0);
}

export function computeEffectiveTowerStats(kindId: number, pathTiers: readonly number[]): EffectiveTowerStats {
  const base = TOWER_KINDS[kindId].tiers[0];
  let damage = base.damage;
  let fireRate = base.fireRate;
  let range = base.range;
  let projSpeed = base.projSpeed;
  let splash = base.splash;
  let slowFactor = base.slowFactor;
  let slowDur = base.slowDur;
  let chain = base.chain;
  let pierce = base.pierce;
  let hitsAir = base.hitsAir;
  let hitsGround = base.hitsGround;
  let multiShot = 1;
  let armorShred = 0;
  let burnDps = 0;
  let stunDur = 0;
  let knockback = 0;
  let bountyAdd = 0;
  let executeBonus = 0;
  let shieldMult = 0;

  const table = PATH_UPGRADES[kindId];
  for (let path = 0; path < 3; path++) {
    const cap = Math.min(4, pathTiers[path] | 0);
    for (let t = 0; t < cap; t++) {
      const u = table[path][t];
      damage = Math.fround((Math.fround(damage + u.dmgAdd)) * u.dmgMult);
      fireRate = Math.fround(fireRate * u.fireRateMult);
      range = Math.fround(range + u.rangeAdd);
      splash = Math.fround(splash + u.splashAdd);
      pierce = Math.min(1, Math.fround(pierce + u.pierceAdd));
      if (u.slowBonus > 0) slowFactor = Math.max(0.22, Math.fround(slowFactor - u.slowBonus));
      slowDur = Math.fround(slowDur + u.slowDurAdd);
      chain += u.chainAdd;
      multiShot += u.multiShotAdd;
      if (u.antiAir) hitsAir = true;
      if (u.armorShred > armorShred) armorShred = u.armorShred;
      if (u.burnDps > burnDps) burnDps = u.burnDps;
      if (u.stunDur > stunDur) stunDur = u.stunDur;
      if (u.knockback > knockback) knockback = u.knockback;
      bountyAdd += u.bountyAdd;
      executeBonus = Math.fround(executeBonus + u.executeBonus);
      shieldMult = Math.fround(shieldMult + u.shieldMult);
    }
  }
  return {
    damage, fireRate, range, projSpeed, splash, slowFactor, slowDur, chain, pierce,
    hitsAir, hitsGround, multiShot, armorShred, burnDps, stunDur, knockback, bountyAdd,
    executeBonus, shieldMult,
  };
}
