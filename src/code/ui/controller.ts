/**
 * Mobile-First, Desktop-Second UI & 3D Touch/Mouse Input Controller (Strict Erasable TypeScript).
 * Sprint 5: Floating zero-reflow confirm bar & 3-path 4-2-0 upgrade inspector,
 * BTD6 drag-from-dock-to-map placement, and inline SVG tower silhouettes with 3x3 siege badges.
 * Owned by @code-ui-polish.
 */

import {
  AI_STYLES,
  ANOMALIES_CATALOG,
  BRANCHES_CATALOG,
  canUpgradePath,
  CHIMERAS_CATALOG,
  computeEffectiveTowerStats,
  CREEP_SKILLS,
  CURATED_WAVES,
  FACTIONS,
  GAME_STATE,
  getFactionTowers,
  MERCS_CATALOG,
  MODIFIERS_CATALOG,
  MODULE_FLAGS,
  MODULES_CATALOG,
  MODULES_LAYOUT,
  MUTATORS_CATALOG,
  PATH_UPGRADES,
  POWERS_CATALOG,
  RELICS_CATALOG,
  SNAPSHOT_LAYOUT,
  TARGETING_MODES,
  TOWER_KINDS,
  VETERANCY_RANKS,
  WAVE_METADATA,
} from '../../shared/constants.ts';
import { SoundFx } from './audio.ts';
import { MultiplayerClient } from './multiplayer-client.ts';
import type { MpRoomMessage } from './multiplayer-client.ts';

type PathCheckStatus = 'ok' | 'max' | 'locked';

interface PreviewResult {
  valid: boolean;
  delta: number;
  reason?: string;
  cost?: number;
}

interface SnapshotLike {
  buf?: Float32Array;
  gold: number;
  lives: number;
  wave: number;
  avgPathLen: number;
  state: number;
  waveCountdown: number;
  factionId: number;
  score: number;
  kills: number;
  projCount: number;
  towerCount: number;
  towersOffset: number;
  creepCount: number;
  creepsOffset: number;
  vfxCount: number;
  vfxOffset: number;
}

interface ModulesLike {
  buf?: Float32Array;
  flags: number;
  heat: number;
  mutatorId: number;
  totalReactions: number;
  formationCount: number;
  totalSiphonGold: number;
  totalInterestGold: number;
  towerCount: number;
  towersOffset: number;
  powerCds?: ArrayLike<number>;
  draft?: ArrayLike<number>;
}

interface RosterPlayerLike {
  playerId: number;
  alive: boolean;
  gold: number;
  isAi: boolean;
  aiStyle: number;
  wave: number;
  lives: number;
  income: number;
}

interface RosterLike {
  players?: RosterPlayerLike[];
}

interface TowerInfo {
  id: number;
  col: number;
  row: number;
  kind: number;
  tier: number;
  investedGold: number;
  pathA: number;
  pathB: number;
  pathC: number;
}

interface TowerModuleInfo {
  targetingMode: number;
  rank: number;
  mod0: number;
  mod1: number;
  formationMask: number;
  isSiphon: boolean;
  xp: number;
  branch: number;
  chimera: number;
  anomaly: number;
}

interface GhostCell {
  col: number;
  row: number;
  fw: number;
  fh: number;
  valid: boolean;
  delta: number;
  reason: string;
  cost: number;
  locked: boolean;
}

interface PendingFusion {
  c1: number;
  r1: number;
  c2: number;
  r2: number;
  name: string;
}

interface DockDragState {
  kind: number;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
  fw: number;
  fh: number;
  btn: HTMLButtonElement;
}

interface RosterCardEntry {
  card: HTMLDivElement;
  label: HTMLElement;
  peek: HTMLButtonElement;
  meta: HTMLDivElement;
}

interface PathCardRefs {
  btn: HTMLButtonElement;
  pips: HTMLSpanElement[];
  tierLabel: HTMLSpanElement;
  name: HTMLElement;
  desc: HTMLSpanElement;
  cost: HTMLSpanElement;
}

interface SimLike {
  runtime?: string;
  init(factionId: number): void;
  getSnapshot(): SnapshotLike;
  previewPlace(col: number, row: number, kindId: number): PreviewResult;
  placeTower(col: number, row: number, kindId: number): number;
  upgradeTower(col: number, row: number): boolean;
  upgradePath?(col: number, row: number, path: number): boolean;
  sellTower(col: number, row: number): number;
  startWave(): boolean;
  getModuleFlags?(): number;
  setModuleFlags?(flags: number): void;
  getModulesState?(): ModulesLike | null;
  setAscension?(heat: number): void;
  pickRelic?(slotIdx: number): boolean;
  castPower?(powerId: number, col: number, row: number): boolean;
  setTargeting?(col: number, row: number, mode: number): boolean;
  toggleSiphon?(col: number, row: number): boolean;
  installModifier?(col: number, row: number, modId: number): boolean;
  upgradeBranch?(col: number, row: number, branch: number): boolean;
  fuseTowers?(c1: number, r1: number, c2: number, r2: number): number;
  mpInit?(players: Array<{ factionId: number; isAi: boolean; aiStyle: number }>, flags: number): void;
  mpStep?(dt: number): void;
  mpSetViewPlayer?(playerId: number): void;
  mpGetSnapshot?(): SnapshotLike;
  mpGetModulesState?(): ModulesLike | null;
  mpGetRoster?(): RosterLike | null;
  mpPlaceTower?(playerId: number, col: number, row: number, kindId: number): number;
  mpUpgradeTower?(playerId: number, col: number, row: number): boolean;
  mpUpgradePath?(playerId: number, col: number, row: number, path: number): boolean;
  mpUpgradeBranch?(playerId: number, col: number, row: number, branch: number): boolean;
  mpFuseTowers?(playerId: number, c1: number, r1: number, c2: number, r2: number): number;
  mpSellTower?(playerId: number, col: number, row: number): number;
  mpStartWave?(playerId: number): boolean;
  mpSendMerc?(fromPlayer: number, toPlayer: number, mercId: number): boolean;
  mpCastPower?(playerId: number, powerId: number, col: number, row: number): boolean;
}

interface RendererLike {
  mode?: string;
  loadProgress?: { loaded: number; total: number };
  modelStats: { count: number };
  resetCamera(): void;
  zoomCamera(factor: number): void;
  orbitCamera(dYaw: number, dPitch?: number): void;
  panCamera(dx: number, dy: number): void;
  screenToGrid(clientX: number, clientY: number, fw?: number, fh?: number): { col: number; row: number } | null;
}

interface UiCallbacks {
  onSpeedChange(speed: number): void;
}

interface DomRefs {
  canvasStack: HTMLElement;
  hudGold: HTMLElement;
  hudLives: HTMLElement;
  hudWave: HTMLElement;
  hudPath: HTMLElement;
  hudRuntime: HTMLElement;
  hudModels: HTMLElement;
  btnSpeed: HTMLButtonElement;
  btnMute: HTMLButtonElement;
  btnResetCam: HTMLButtonElement;
  btnWave: HTMLButtonElement;
  btnMods: HTMLButtonElement;
  btnVersus: HTMLButtonElement;
  btnFactionMenu: HTMLButtonElement;
  mpRoster: HTMLElement;
  mercTray: HTMLElement;
  mercTargetLabel: HTMLElement;
  mercButtons: HTMLElement;
  wavePreview: HTMLElement;
  wpMeta: HTMLElement;
  wpTag: HTMLElement;
  wpName: HTMLElement;
  mutatorPill: HTMLElement;
  mutatorName: HTMLElement;
  mutatorDesc: HTMLElement;
  powersBar: HTMLElement;
  waveToast: HTMLElement;
  waveToastKicker: HTMLElement;
  waveToastTitle: HTMLElement;
  towerDock: HTMLElement;
  confirmBar: HTMLElement;
  confirmLabel: HTMLElement;
  btnConfirmPlace: HTMLButtonElement;
  btnCancelPlace: HTMLButtonElement;
  inspector: HTMLElement;
  inspTitle: HTMLElement;
  inspAbc: HTMLElement;
  inspStats: HTMLElement;
  inspPaths: HTMLElement;
  btnUpgrade: HTMLButtonElement;
  btnSell: HTMLButtonElement;
  btnCloseInsp: HTMLButtonElement;
  inspModsRow: HTMLElement;
  inspRank: HTMLElement;
  inspForms: HTMLElement;
  inspBranch: HTMLElement;
  inspChimera: HTMLElement;
  inspAnomaly: HTMLElement;
  inspChimeraHint: HTMLElement;
  inspBranches: HTMLElement;
  btnBranch1: HTMLButtonElement;
  btnBranch2: HTMLButtonElement;
  btnFuse: HTMLButtonElement;
  btnTargeting: HTMLButtonElement;
  btnSiphon: HTMLButtonElement;
  inspSockets: HTMLElement;
  btnSocket0: HTMLButtonElement;
  btnSocket1: HTMLButtonElement;
  modPicker: HTMLElement;
  modalBackdrop: HTMLElement;
  btnPresetClassic: HTMLButtonElement;
  btnPresetChaos: HTMLButtonElement;
  btnPresetBrutal: HTMLButtonElement;
  presetSummary: HTMLElement | null;
  factionGrid: HTMLElement;
  modsModal: HTMLElement;
  btnCloseMods: HTMLButtonElement;
  btnModsAll: HTMLButtonElement;
  btnModsVanilla: HTMLButtonElement;
  heatSlider: HTMLInputElement;
  heatVal: HTMLElement;
  modsList: HTMLElement;
  modsTelReactions: HTMLElement;
  modsTelFormations: HTMLElement;
  modsTelSiphon: HTMLElement;
  modsTelInterest: HTMLElement;
  relicModal: HTMLElement;
  relicGrid: HTMLElement;
  versusModal: HTMLElement;
  btnCloseVersus: HTMLButtonElement;
  btnVsTabAi: HTMLButtonElement;
  btnVsTabOnline: HTMLButtonElement;
  vsPanelAi: HTMLElement;
  vsPanelOnline: HTMLElement;
  btnVs1Ai: HTMLButtonElement;
  btnVs2Ai: HTMLButtonElement;
  btnVs3Ai: HTMLButtonElement;
  vsAiSlots: HTMLElement;
  vsAllMods: HTMLInputElement;
  vsBrutal: HTMLInputElement;
  btnVsStartAi: HTMLButtonElement;
  btnVsCreate: HTMLButtonElement;
  vsRoomInput: HTMLInputElement;
  btnVsJoin: HTMLButtonElement;
  vsRoomStatus: HTMLElement;
  vsLobbyPlayers: HTMLElement;
  btnVsAddAi: HTMLButtonElement;
  btnVsOnlineMods: HTMLButtonElement;
  btnVsLeave: HTMLButtonElement;
  btnVsOnlineStart: HTMLButtonElement;
  endgameModal: HTMLElement;
  endgameTitle: HTMLElement;
  endgameSummary: HTMLElement;
  btnEndless: HTMLButtonElement;
  btnRestart: HTMLButtonElement;
}

const FORMATION_LABELS: ReadonlyArray<readonly [number, string]> = [
  [1 << 0, 'Kiln Battery'],
  [1 << 1, 'Bastion'],
  [1 << 2, 'Conduit'],
  [1 << 3, 'Keystone'],
];

const POWER_SHORT_LABELS: readonly string[] = ['Barrage', 'Freeze', 'Overclock'];

const TOUCH_PLACE_OFFSET_Y = -72;

const START_PRESET_SUMMARIES: Record<'classic' | 'chaos' | 'brutal', string> = {
  classic: 'Vanilla 32-wave balance and 4-2-0 crosspath upgrades.',
  chaos: 'All 14 modules enabled: Chimeras, Relics, Alchemy and Formations.',
  brutal: 'Brutal Crucible plus all 14 modules for veteran Wardens.',
};

const PATH_LETTERS: readonly string[] = ['A', 'B', 'C'];

const ORDER_CREST_SVGS: readonly string[] = [
  // 0: Drowned Oath (anchor-cairn)
  `<svg class="order-crest" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#101c22" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.7"/><path d="M16 6v17M11 11h10M9 18c0 4.5 3.1 7.5 7 7.5s7-3 7-7.5M12 18l-3 1.5M20 18l3 1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="7" r="2.2" fill="#ece5d8"/></svg>`,
  // 1: Arc-Saints (lightning-crown)
  `<svg class="order-crest" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#101b24" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.7"/><path d="M8 21l2.5-9L16 16l5.5-4L24 21H8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M17.5 5.5L13 14h4l-2 7" fill="none" stroke="#fff4c9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // 2: Briar-Graft (thorn-sigil)
  `<svg class="order-crest" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#111e18" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.7"/><path d="M16 25c0-6-5-9-5-14 0-3 2.2-5 5-5s5 2 5 5c0 5-5 8-5 14z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M9 14l3 1.5M23 14l-3 1.5M11 19l3-1M21 19l-3-1M16 9v10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  // 3: Black-Glass (obsidian-eye)
  `<svg class="order-crest" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#1a111a" stroke="currentColor" stroke-width="1.6" stroke-opacity="0.7"/><polygon points="16,5 25,16 16,27 7,16" fill="#0d0b12" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 16c2-3.4 4.2-4.8 6.5-4.8s4.5 1.4 6.5 4.8c-2 3.4-4.2 4.8-6.5 4.8s-4.5-1.4-6.5-4.8z" fill="none" stroke="#f0b0d8" stroke-width="1.5"/><circle cx="16" cy="16" r="2.2" fill="currentColor"/></svg>`,
];

// Crisp inline SVG silhouettes for all 20 Cairnfall works (24x24 viewBox)
const TOWER_ICON_SVGS: readonly string[] = [
  // 0: Crowbow (bolt crossbow)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13c3.5-5 12.5-5 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 4v16M9 7l3-3 3 3M5 13l7 4 7-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // 1: Brinewell (frost-brine basin & spout)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l3.2 5.4a4.5 4.5 0 1 1-6.4 0L12 3z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M4 18h16M6 21h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  // 2: Slag-Bombard (heavy siege mortar, 3x3)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17l7.5-9.5 4 3.2L10 20.2z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="18.2" cy="5.6" r="2.1" fill="currentColor"/><path d="M4 20h15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  // 3: Quartz-Lance (tall faceted crystal spear)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2.5 16.5,9.5 12,20.5 7.5,9.5" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 2.5v18M7.5 9.5h9" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.7"/></svg>`,
  // 4: Tide-Cauldron (wide boiling cauldron, 3x3)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h16v3.5a7.2 7.2 0 0 1-16 0V10z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M7.5 7.2c1-1.6 2.5-1.6 3.5 0s2.5 1.6 3.5 0 2-1.6 3 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M3 10h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  // 5: Arc-Crown (lightning crown spire)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19l2.5-8 4.2 3.5L12 8l1.3 6.5L17.5 11l2.5 8H4z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 3l-2.5 4h3L11.5 10.5" fill="none" stroke="#fff2b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // 6: Thorn-Scorpion (barbed torsion tail)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18c0-6 4.5-11 11-11h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M16 4l4 3-4 3M7 18l3-2.5M10 13.5l3 1.5M4 20h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // 7: Obsidian Oculum (diamond monolith + iris)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 20.5,12 12,21 3.5,12" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6.8 12c1.6-2.4 3.4-3.4 5.2-3.4s3.6 1 5.2 3.4c-1.6 2.4-3.4 3.4-5.2 3.4s-3.6-1-5.2-3.4z" fill="none" stroke="#f0b0d8" stroke-width="1.4"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/></svg>`,
  // 8: Depth-Mortar (diving-bell brine mortar, 3x3)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19l1.5-8.5a4.5 4.5 0 0 1 9 0L18 19H6z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="#8df5ff"/><path d="M4 19h16M9 4.5a3.5 3.5 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  // 9: Siphon Spire (fluted brine obelisk + jet)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 20l1.2-13L12 3l1.8 4L15 20H9z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6 14c1.2-1.8 2.2-1.8 3 0M15 14c1.2-1.8 2.2-1.8 3 0M5 20h14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  // 10: Spark Repeater (twin coil barrels + bolt)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18l3-7h6l3 7H6z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 11V5M15 11V5M12 3l-1.5 3h3L12 9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // 11: Static Pylon (tripod insulator + halo ring)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6l-5 14M12 6l5 14M12 6v14M7.5 16h9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="12" cy="7.5" rx="6" ry="2.2" fill="none" stroke="#fff2b8" stroke-width="1.5"/><circle cx="12" cy="5.5" r="2" fill="currentColor"/></svg>`,
  // 12: Fulminator (dual-rail magnetic cannon)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16l10-9M8 20l10-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 18l12-12" stroke="#fff2b8" stroke-width="1.5" stroke-linecap="round"/><circle cx="19" cy="5" r="2" fill="currentColor"/></svg>`,
  // 13: Harpoon Rail (barbed trident bolt)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19L19 5M19 5h-5M19 5v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 14.5l-2-5 5 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  // 14: Spore Censer (gallows arch + hanging censer)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20V7a4 4 0 0 1 4-4h6M14 3v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="14" cy="11.5" r="3.4" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.6"/><circle cx="18.5" cy="9" r="1.2" fill="currentColor"/><circle cx="10" cy="16" r="1.1" fill="currentColor"/></svg>`,
  // 15: Root Catapult (torsion siege arm + boulder, 3x3)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M7 19l4-8 5 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 16L17 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="18" cy="5.5" r="2.3" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.5"/></svg>`,
  // 16: Needle Bough (forked bough + 3 spines)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20v-7M12 13L7 8M12 13l5-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M12 10V3M7 8L5 5M17 8l2-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  // 17: Splinter Prism (gimballed obsidian needle)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-opacity="0.7"/><polygon points="12,3 14.5,12 12,21 9.5,12" fill="currentColor" fill-opacity="0.26" stroke="#f0b0d8" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  // 18: Rime Lens (concave dish + cryo focus gem)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13a8 8 0 0 0 16 0" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="8.5" r="3" fill="#e8c8ff" fill-opacity="0.35" stroke="currentColor" stroke-width="1.5"/><path d="M8 20h8M12 17v3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  // 19: Basalt Lobber (3-claw altar + magma orb, 3x3)
  `<svg class="dock-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l2-7M19 19l-2-7M12 20v-4M4 19h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="8.5" r="4" fill="#ff9a4a" fill-opacity="0.32" stroke="currentColor" stroke-width="1.6"/></svg>`,
];

function getTowerFootprint(kindId: number): readonly [number, number] {
  const def = TOWER_KINDS[kindId] as { footprint?: readonly [number, number] } | undefined;
  const fp = def?.footprint;
  if (fp && fp.length >= 2) return [fp[0] | 0 || 2, fp[1] | 0 || 2];
  return kindId === 2 || kindId === 4 || kindId === 8 || kindId === 15 || kindId === 19 ? [3, 3] : [2, 2];
}

function getPathStatus(tiers: readonly [number, number, number], pathIdx: number): PathCheckStatus {
  const cur = tiers[pathIdx] | 0;
  if (cur >= 4) return 'max';
  if (typeof canUpgradePath === 'function') {
    return canUpgradePath([tiers[0], tiers[1], tiers[2]], pathIdx) ? 'ok' : 'locked';
  }
  let active = 0;
  let otherHigh = false;
  for (let i = 0; i < 3; i++) {
    if (i === pathIdx) continue;
    if ((tiers[i] | 0) > 0) active++;
    if ((tiers[i] | 0) > 2) otherHigh = true;
  }
  if (cur === 0 && active >= 2) return 'locked';
  if (cur >= 2 && otherHigh) return 'locked';
  return 'ok';
}

export class GameUIController {
  sim: SimLike;
  renderer: RendererLike;
  callbacks: UiCallbacks;
  sfx: SoundFx;

  speed: number;
  selectedBuildKind: number | null;
  ghostCell: GhostCell | null;
  inspectedPos: { col: number; row: number } | null;
  inspectedTower: TowerInfo | null;

  // Read-only HUD diff state for toasts & layered SFX
  lastWave: number;
  lastState: number | null;
  lastKills: number;
  lastProjCount: number;
  lastCountdownPositive: boolean;
  hornPlayedForWave: number;
  toastTimer: ReturnType<typeof setTimeout> | null;
  lastTowerCdNorm: Map<number, number>;
  lastBossIds: Set<number>;
  lastVfxCount: number;

  // Modular Systems Lab UI state
  armedPowerId: number | null;
  modPickerOpen: boolean;
  renderedDraftKey: string;
  renderedModsFlags: number;
  pendingFusion: PendingFusion | null;
  startPresetFlags: number;
  rosterCardPool: Map<number, RosterCardEntry>;
  renderedBranchKey: string;
  renderedPathsKey: string;
  pathCardRefs: PathCardRefs[];

  // Versus AI & Online Multiplayer state
  mpActive: boolean;
  mpOnline: boolean;
  mpLocalPlayerId: number;
  mpViewPlayerId: number;
  mpSelectedTargetId: number;
  mpAiCount: number;
  mpAiStyles: number[];
  mpTab: 'ai' | 'online';
  mpLastStepTs: number;
  mpLobby: MpRoomMessage | null;
  mpRoomCode: string;
  mpLocalFaction: number;
  mpClient: MultiplayerClient;

  // Pointer & drag-from-dock state
  pointers: Map<number, { x: number; y: number; type: string }>;
  dragMoved: boolean;
  wasMultiTouch: boolean;
  rightDragging: boolean;
  lastPinchDist: number;
  lastPinchAngle: number;
  downPos: { x: number; y: number };
  lastDrag: { x: number; y: number };
  dockDrag: DockDragState | null;
  suppressDockClickUntil: number;

  dom: DomRefs;

  constructor(sim: SimLike, renderer: RendererLike, callbacks: UiCallbacks) {
    this.sim = sim;
    this.renderer = renderer;
    this.callbacks = callbacks;
    this.sfx = new SoundFx();

    this.speed = 1;
    const defaultRoster = getFactionTowers(0);
    this.selectedBuildKind = defaultRoster[0] ? defaultRoster[0].id : 0;
    this.ghostCell = null;
    this.inspectedPos = null;
    this.inspectedTower = null;

    this.lastWave = 0;
    this.lastState = null;
    this.lastKills = 0;
    this.lastProjCount = 0;
    this.lastCountdownPositive = false;
    this.hornPlayedForWave = 0;
    this.toastTimer = null;
    this.lastTowerCdNorm = new Map();
    this.lastBossIds = new Set();
    this.lastVfxCount = 0;

    this.armedPowerId = null;
    this.modPickerOpen = false;
    this.renderedDraftKey = '';
    this.renderedModsFlags = -1;
    this.pendingFusion = null;
    this.startPresetFlags = MODULE_FLAGS.NONE;
    this.rosterCardPool = new Map();
    this.renderedBranchKey = '';
    this.renderedPathsKey = '';
    this.pathCardRefs = [];

    this.mpActive = false;
    this.mpOnline = false;
    this.mpLocalPlayerId = 0;
    this.mpViewPlayerId = 0;
    this.mpSelectedTargetId = 1;
    this.mpAiCount = 1;
    this.mpAiStyles = [0, 3, 2];
    this.mpTab = 'ai';
    this.mpLastStepTs = 0;
    this.mpLobby = null;
    this.mpRoomCode = '';
    this.mpLocalFaction = 0;
    this.mpClient = new MultiplayerClient((msg) => this.handleMpEvent(msg));

    this.pointers = new Map();
    this.dragMoved = false;
    this.wasMultiTouch = false;
    this.rightDragging = false;
    this.lastPinchDist = 0;
    this.lastPinchAngle = 0;
    this.downPos = { x: 0, y: 0 };
    this.lastDrag = { x: 0, y: 0 };
    this.dockDrag = null;
    this.suppressDockClickUntil = 0;

    this.dom = this.bindDom();
    this.bindEvents();
    this.renderFactionModal();
    this.renderModsList();
    this.renderPowersBar();
    this.renderMercTray();
    this.renderAiSlotSelectors();
  }

  bindDom(): DomRefs {
    const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
      document.getElementById(id) as T;
    return {
      canvasStack: $('canvas-stack'),
      hudGold: $('hud-gold'),
      hudLives: $('hud-lives'),
      hudWave: $('hud-wave'),
      hudPath: $('hud-path'),
      hudRuntime: $('hud-runtime'),
      hudModels: $('hud-models'),
      btnSpeed: $<HTMLButtonElement>('btn-speed'),
      btnMute: $<HTMLButtonElement>('btn-mute'),
      btnResetCam: $<HTMLButtonElement>('btn-reset-cam'),
      btnWave: $<HTMLButtonElement>('btn-wave'),
      btnMods: $<HTMLButtonElement>('btn-mods'),
      btnVersus: $<HTMLButtonElement>('btn-versus'),
      btnFactionMenu: $<HTMLButtonElement>('btn-faction-menu'),
      mpRoster: $('mp-roster'),
      mercTray: $('merc-tray'),
      mercTargetLabel: $('merc-target-label'),
      mercButtons: $('merc-buttons'),
      wavePreview: $('wave-preview'),
      wpMeta: $('wp-meta'),
      wpTag: $('wp-tag'),
      wpName: $('wp-name'),
      mutatorPill: $('mutator-pill'),
      mutatorName: $('mutator-name'),
      mutatorDesc: $('mutator-desc'),
      powersBar: $('powers-bar'),
      waveToast: $('wave-toast'),
      waveToastKicker: $('wave-toast-kicker'),
      waveToastTitle: $('wave-toast-title'),
      towerDock: $('tower-dock'),
      confirmBar: $('confirm-bar'),
      confirmLabel: $('confirm-label'),
      btnConfirmPlace: $<HTMLButtonElement>('btn-confirm-place'),
      btnCancelPlace: $<HTMLButtonElement>('btn-cancel-place'),
      inspector: $('tower-inspector'),
      inspTitle: $('insp-title'),
      inspAbc: $('insp-abc'),
      inspStats: $('insp-stats'),
      inspPaths: $('insp-paths'),
      btnUpgrade: $<HTMLButtonElement>('btn-upgrade'),
      btnSell: $<HTMLButtonElement>('btn-sell'),
      btnCloseInsp: $<HTMLButtonElement>('btn-close-insp'),
      inspModsRow: $('insp-mods-row'),
      inspRank: $('insp-rank'),
      inspForms: $('insp-forms'),
      inspBranch: $('insp-branch'),
      inspChimera: $('insp-chimera'),
      inspAnomaly: $('insp-anomaly'),
      inspChimeraHint: $('insp-chimera-hint'),
      inspBranches: $('insp-branches'),
      btnBranch1: $<HTMLButtonElement>('btn-branch-1'),
      btnBranch2: $<HTMLButtonElement>('btn-branch-2'),
      btnFuse: $<HTMLButtonElement>('btn-fuse'),
      btnTargeting: $<HTMLButtonElement>('btn-targeting'),
      btnSiphon: $<HTMLButtonElement>('btn-siphon'),
      inspSockets: $('insp-sockets'),
      btnSocket0: $<HTMLButtonElement>('btn-socket-0'),
      btnSocket1: $<HTMLButtonElement>('btn-socket-1'),
      modPicker: $('mod-picker'),
      modalBackdrop: $('modal-backdrop'),
      btnPresetClassic: $<HTMLButtonElement>('btn-preset-classic'),
      btnPresetChaos: $<HTMLButtonElement>('btn-preset-chaos'),
      btnPresetBrutal: $<HTMLButtonElement>('btn-preset-brutal'),
      presetSummary: document.getElementById('preset-summary'),
      factionGrid: $('faction-grid'),
      modsModal: $('mods-modal'),
      btnCloseMods: $<HTMLButtonElement>('btn-close-mods'),
      btnModsAll: $<HTMLButtonElement>('btn-mods-all'),
      btnModsVanilla: $<HTMLButtonElement>('btn-mods-vanilla'),
      heatSlider: $<HTMLInputElement>('heat-slider'),
      heatVal: $('heat-val'),
      modsList: $('mods-list'),
      modsTelReactions: $('mods-tel-reactions'),
      modsTelFormations: $('mods-tel-formations'),
      modsTelSiphon: $('mods-tel-siphon'),
      modsTelInterest: $('mods-tel-interest'),
      relicModal: $('relic-modal'),
      relicGrid: $('relic-grid'),
      versusModal: $('versus-modal'),
      btnCloseVersus: $<HTMLButtonElement>('btn-close-versus'),
      btnVsTabAi: $<HTMLButtonElement>('btn-vs-tab-ai'),
      btnVsTabOnline: $<HTMLButtonElement>('btn-vs-tab-online'),
      vsPanelAi: $('vs-panel-ai'),
      vsPanelOnline: $('vs-panel-online'),
      btnVs1Ai: $<HTMLButtonElement>('btn-vs-1ai'),
      btnVs2Ai: $<HTMLButtonElement>('btn-vs-2ai'),
      btnVs3Ai: $<HTMLButtonElement>('btn-vs-3ai'),
      vsAiSlots: $('vs-ai-slots'),
      vsAllMods: $<HTMLInputElement>('vs-all-mods'),
      vsBrutal: $<HTMLInputElement>('vs-brutal'),
      btnVsStartAi: $<HTMLButtonElement>('btn-vs-start-ai'),
      btnVsCreate: $<HTMLButtonElement>('btn-vs-create'),
      vsRoomInput: $<HTMLInputElement>('vs-room-input'),
      btnVsJoin: $<HTMLButtonElement>('btn-vs-join'),
      vsRoomStatus: $('vs-room-status'),
      vsLobbyPlayers: $('vs-lobby-players'),
      btnVsAddAi: $<HTMLButtonElement>('btn-vs-add-ai'),
      btnVsOnlineMods: $<HTMLButtonElement>('btn-vs-online-mods'),
      btnVsLeave: $<HTMLButtonElement>('btn-vs-leave'),
      btnVsOnlineStart: $<HTMLButtonElement>('btn-vs-online-start'),
      endgameModal: $('endgame-modal'),
      endgameTitle: $('endgame-title'),
      endgameSummary: $('endgame-summary'),
      btnEndless: $<HTMLButtonElement>('btn-endless'),
      btnRestart: $<HTMLButtonElement>('btn-restart'),
    };
  }

  renderFactionModal(): void {
    this.dom.factionGrid.innerHTML = '';
    for (const f of FACTIONS) {
      const sig = TOWER_KINDS[f.signatureTowerId];
      const roster = getFactionTowers(f.id);
      const rosterNames = roster.map((t) => t.name).join(', ');
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'faction-card';
      const displayAccent = f.id === 3 ? '#c9499c' : f.accent;
      card.style.setProperty('--accent', displayAccent);
      card.innerHTML = `
        <div class="faction-head">
          <div class="faction-title-wrap">
            ${ORDER_CREST_SVGS[f.id] || ''}
            <strong>${f.name}</strong>
          </div>
          <span class="faction-tag">${sig.short}</span>
        </div>
        <p class="faction-passive">${f.passive}</p>
        <span class="faction-sig">Works: ${rosterNames}</span>
      `;
      card.addEventListener('click', () => {
        this.startNewGame(f.id);
      });
      this.dom.factionGrid.appendChild(card);
    }
  }

  startNewGame(factionId: number): void {
    this.mpActive = false;
    this.mpOnline = false;
    this.mpLocalFaction = factionId;
    this.mpLocalPlayerId = 0;
    this.mpViewPlayerId = 0;
    this.sim.init(factionId);
    if (typeof this.sim.setModuleFlags === 'function') {
      this.sim.setModuleFlags(this.startPresetFlags);
    }
    const roster = getFactionTowers(factionId);
    this.selectedBuildKind = roster[0] ? roster[0].id : 0;
    this.ghostCell = null;
    this.inspectedPos = null;
    this.inspectedTower = null;
    this.pendingFusion = null;
    this.renderedPathsKey = '';
    this.dockDrag = null;
    this.dom.mpRoster.hidden = true;
    this.dom.mercTray.hidden = true;
    this.dom.versusModal.hidden = true;
    this.dom.btnVersus.classList.toggle('is-active', false);
    this.lastWave = 0;
    this.lastState = null;
    this.lastKills = 0;
    this.lastProjCount = 0;
    this.lastCountdownPositive = false;
    this.hornPlayedForWave = 0;
    this.lastTowerCdNorm.clear();
    this.lastBossIds.clear();
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.dom.waveToast.hidden = true;
    this.dom.modsModal.hidden = true;
    this.dom.relicModal.hidden = true;
    this.armedPowerId = null;
    this.modPickerOpen = false;
    this.renderedDraftKey = '';
    this.dom.modalBackdrop.hidden = true;
    this.dom.endgameModal.hidden = true;
    this.renderer.resetCamera();
    this.rebuildTowerDock(factionId);
    this.sfx.playPlace();
  }

  rebuildTowerDock(factionId: number): void {
    const towers = getFactionTowers(factionId);
    if (this.selectedBuildKind !== null && !towers.some((t) => t.id === this.selectedBuildKind)) {
      this.selectedBuildKind = towers[0] ? towers[0].id : null;
    }
    this.dom.towerDock.innerHTML = '';
    for (const def of towers) {
      const [fw, fh] = getTowerFootprint(def.id);
      const isSiege = fw >= 3 || fh >= 3;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.dataset.kind = String(def.id);
      btn.style.setProperty('--accent', def.accent);
      const iconSvg = TOWER_ICON_SVGS[def.id] || '';
      const sizeBadge = isSiege ? `<span class="dock-size-badge">${fw}×${fh}</span>` : '';
      btn.innerHTML = `
        <span class="dock-key">${def.hotkey}</span>
        ${sizeBadge}
        ${iconSvg}
        <span class="dock-name">${def.short}</span>
        <span class="dock-cost">${def.tiers[0].cost}s</span>
      `;
      btn.addEventListener('pointerdown', (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.dockDrag = {
          kind: def.id,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          fw,
          fh,
          btn,
        };
      });
      btn.addEventListener('click', () => {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now < this.suppressDockClickUntil) return;
        this.selectedBuildKind = def.id;
        this.inspectedPos = null;
        this.inspectedTower = null;
        this.ghostCell = null;
        this.syncDockSelection();
      });
      this.dom.towerDock.appendChild(btn);
    }
    this.syncDockSelection();
  }

  isInsideCanvasStack(clientX: number, clientY: number): boolean {
    if (!this.dom.canvasStack || typeof this.dom.canvasStack.getBoundingClientRect !== 'function') {
      return false;
    }
    const r = this.dom.canvasStack.getBoundingClientRect();
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }

  getModulesSafe(): ModulesLike | null {
    if (this.mpActive && typeof this.sim.mpGetModulesState === 'function') {
      try {
        return this.sim.mpGetModulesState();
      } catch {
        return null;
      }
    }
    if (typeof this.sim.getModulesState !== 'function') return null;
    try {
      return this.sim.getModulesState();
    } catch {
      return null;
    }
  }

  getActiveSnapshot(): SnapshotLike;
  getActiveSnapshot<T extends SnapshotLike>(sim: { getSnapshot(): T; mpGetSnapshot?(): T }): T;
  getActiveSnapshot<T extends SnapshotLike>(
    sim: { getSnapshot(): T; mpGetSnapshot?(): T } = this.sim as unknown as { getSnapshot(): T; mpGetSnapshot?(): T }
  ): T {
    if (this.mpActive && typeof sim.mpGetSnapshot === 'function') {
      try {
        return sim.mpGetSnapshot();
      } catch {
        return sim.getSnapshot();
      }
    }
    return sim.getSnapshot();
  }

  renderMercTray(): void {
    this.dom.mercButtons.innerHTML = '';
    for (const m of MERCS_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'merc-btn';
      btn.dataset.mercId = String(m.id);
      btn.title = `${m.name}: ${m.desc}`;
      const nameEl = document.createElement('strong');
      nameEl.textContent = m.name.split(' ')[0];
      const costEl = document.createElement('span');
      costEl.textContent = `${m.cost}s +${m.income}`;
      btn.appendChild(nameEl);
      btn.appendChild(costEl);
      btn.addEventListener('click', () => {
        if (!this.mpActive || typeof this.sim.mpSendMerc !== 'function') return;
        const targetId = this.pickMercTargetId();
        if (targetId < 0) return;
        const ok = this.sim.mpSendMerc(this.mpLocalPlayerId, targetId, m.id);
        if (ok) {
          this.sfx.playSell();
          this.showToast('MERC SENT', `${m.name} -> P${targetId + 1}`, 'boss', 1600);
          if (this.mpOnline) {
            this.mpClient.sendCmd('send_merc', { toPlayer: targetId, mercId: m.id });
          }
        } else {
          this.sfx.playBlocked();
        }
      });
      this.dom.mercButtons.appendChild(btn);
    }
  }

  pickMercTargetId(): number {
    if (this.mpViewPlayerId !== this.mpLocalPlayerId) return this.mpViewPlayerId;
    if (this.mpSelectedTargetId !== this.mpLocalPlayerId) return this.mpSelectedTargetId;
    const roster = typeof this.sim.mpGetRoster === 'function' ? this.sim.mpGetRoster() : null;
    if (roster && roster.players) {
      const rival = roster.players.find((p) => p.playerId !== this.mpLocalPlayerId && p.alive);
      if (rival) return rival.playerId;
    }
    return -1;
  }

  renderAiSlotSelectors(): void {
    this.dom.vsAiSlots.innerHTML = '';
    for (let i = 0; i < this.mpAiCount; i++) {
      const row = document.createElement('div');
      row.className = 'vs-ai-row';
      const label = document.createElement('strong');
      label.textContent = `Rival ${i + 1}`;
      const sel = document.createElement('select');
      sel.className = 'vs-select';
      AI_STYLES.forEach((styleName: string, idx: number) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `AI ${styleName}`;
        if ((this.mpAiStyles[i] | 0) === idx) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        this.mpAiStyles[i] = Number(sel.value) | 0;
      });
      row.appendChild(label);
      row.appendChild(sel);
      this.dom.vsAiSlots.appendChild(row);
    }
  }

  startVersusAiMatch(): void {
    if (typeof this.sim.mpInit !== 'function') {
      this.showToast('WASM REQUIRED', 'Versus AI requires Rust WASM build', 'boss', 2200);
      return;
    }
    const players: Array<{ factionId: number; isAi: boolean; aiStyle: number }> = [
      { factionId: this.mpLocalFaction, isAi: false, aiStyle: 0 },
    ];
    for (let i = 0; i < this.mpAiCount; i++) {
      players.push({
        factionId: (this.mpLocalFaction + i + 1) % FACTIONS.length,
        isAi: true,
        aiStyle: this.mpAiStyles[i] | 0,
      });
    }
    let flags = this.dom.vsAllMods.checked ? MODULE_FLAGS.ALL : MODULE_FLAGS.NONE;
    if (this.dom.vsBrutal.checked) flags |= MODULE_FLAGS.BRUTAL;
    this.mpActive = true;
    this.mpOnline = false;
    this.mpLocalPlayerId = 0;
    this.mpViewPlayerId = 0;
    this.mpSelectedTargetId = 1;
    this.mpLastStepTs = performance.now();
    this.sim.mpInit(players, flags);
    if (typeof this.sim.mpSetViewPlayer === 'function') this.sim.mpSetViewPlayer(0);
    this.dom.versusModal.hidden = true;
    this.dom.modalBackdrop.hidden = true;
    this.dom.btnVersus.classList.toggle('is-active', true);
    this.rebuildTowerDock(this.mpLocalFaction);
    this.renderer.resetCamera();
    this.sfx.playWaveStart();
    this.showToast('VERSUS MATCH', `Defeat ${this.mpAiCount} AI rival${this.mpAiCount > 1 ? 's' : ''}`, 'act', 2400);
  }

  handleMpEvent(msg: MpRoomMessage | null): void {
    if (!msg) return;
    if (msg.type === 'ws_open') {
      this.dom.vsRoomStatus.textContent = 'Connected to room server.';
      return;
    }
    if (msg.type === 'ws_close') {
      this.dom.vsRoomStatus.textContent = 'Disconnected from room server.';
      return;
    }
    if (msg.type === 'error') {
      this.dom.vsRoomStatus.textContent = String(msg.message || msg.code || 'Room error');
      return;
    }
    if (msg.type === 'room_created' || msg.type === 'room_joined') {
      this.mpRoomCode = msg.roomCode || '';
      this.mpLocalPlayerId = (msg.slot ?? 0) | 0;
      this.dom.vsRoomInput.value = this.mpRoomCode;
      this.dom.vsRoomStatus.textContent = `Room ${this.mpRoomCode} | Seat ${this.mpLocalPlayerId + 1}`;
      return;
    }
    if (msg.type === 'room_state') {
      this.mpLobby = msg;
      this.renderOnlineLobby(msg);
      return;
    }
    if (msg.type === 'match_started') {
      if (typeof this.sim.mpInit !== 'function') return;
      const players = (msg.players || []).map((p) => ({
        factionId: p.factionId | 0,
        isAi: Boolean(p.isAi),
        aiStyle: (p.aiStyle ?? 0) | 0,
      }));
      this.mpActive = true;
      this.mpOnline = true;
      this.mpViewPlayerId = this.mpLocalPlayerId;
      this.mpSelectedTargetId = players.findIndex((_, i) => i !== this.mpLocalPlayerId);
      if (this.mpSelectedTargetId < 0) this.mpSelectedTargetId = 0;
      this.mpLastStepTs = performance.now();
      this.sim.mpInit(players, (msg.moduleFlags ?? 0) >>> 0);
      if (typeof this.sim.mpSetViewPlayer === 'function') this.sim.mpSetViewPlayer(this.mpLocalPlayerId);
      this.dom.versusModal.hidden = true;
      this.dom.modalBackdrop.hidden = true;
      this.dom.btnVersus.classList.toggle('is-active', true);
      const localEntry = players[this.mpLocalPlayerId] || players[0];
      if (localEntry) this.rebuildTowerDock(localEntry.factionId);
      this.renderer.resetCamera();
      this.sfx.playWaveStart();
      this.showToast('ONLINE MATCH', `Room ${msg.roomCode || ''}`, 'act', 2400);
      return;
    }
    if (msg.type === 'cmd' && this.mpActive && this.mpOnline) {
      const pid = Number(msg.playerId ?? 0) | 0;
      if (pid === this.mpLocalPlayerId) return;
      const p = (msg.payload || {}) as Record<string, number>;
      if (msg.action === 'place_tower') this.sim.mpPlaceTower?.(pid, p.col, p.row, p.kind);
      else if (msg.action === 'upgrade_tower') this.sim.mpUpgradeTower?.(pid, p.col, p.row);
      else if (msg.action === 'upgrade_path') this.sim.mpUpgradePath?.(pid, p.col, p.row, p.path);
      else if (msg.action === 'upgrade_branch') this.sim.mpUpgradeBranch?.(pid, p.col, p.row, p.branch);
      else if (msg.action === 'fuse_towers') this.sim.mpFuseTowers?.(pid, p.c1, p.r1, p.c2, p.r2);
      else if (msg.action === 'sell_tower') this.sim.mpSellTower?.(pid, p.col, p.row);
      else if (msg.action === 'start_wave') this.sim.mpStartWave?.(pid);
      else if (msg.action === 'send_merc') this.sim.mpSendMerc?.(pid, p.toPlayer, p.mercId);
      else if (msg.action === 'cast_power') this.sim.mpCastPower?.(pid, p.powerId, p.col, p.row);
    }
  }

  renderOnlineLobby(room: MpRoomMessage): void {
    this.dom.vsLobbyPlayers.innerHTML = '';
    const players = room.players || [];
    for (const p of players) {
      const row = document.createElement('div');
      row.className = 'vs-lobby-row';
      const order = FACTIONS[p.factionId] ? FACTIONS[p.factionId].name : `Order ${p.factionId}`;
      const left = document.createElement('strong');
      left.textContent = `${p.name || 'Warden'}${p.isAi ? ' (AI)' : ''}`;
      const right = document.createElement('span');
      right.textContent = order;
      row.appendChild(left);
      row.appendChild(right);
      this.dom.vsLobbyPlayers.appendChild(row);
    }
    this.dom.btnVsOnlineStart.disabled = players.length < 2;
    this.dom.vsRoomStatus.textContent = `Room ${room.roomCode || ''} | ${players.length}/4 players | Mods 0x${((room.moduleFlags ?? 0) >>> 0).toString(16)}`;
  }

  areTowersFootprintAdjacent(a: TowerInfo, b: TowerInfo): boolean {
    if (a.id === b.id) return false;
    const [aw, ah] = getTowerFootprint(a.kind);
    const [bw, bh] = getTowerFootprint(b.kind);
    const xTouch = a.col + aw === b.col || b.col + bw === a.col;
    const yOverlap = a.row < b.row + bh && b.row < a.row + ah;
    const yTouch = a.row + ah === b.row || b.row + bh === a.row;
    const xOverlap = a.col < b.col + bw && b.col < a.col + aw;
    return (xTouch && yOverlap) || (yTouch && xOverlap);
  }

  listSnapshotTowers(snapshot: SnapshotLike): TowerInfo[] {
    const out: TowerInfo[] = [];
    const b = snapshot.buf;
    if (!b) return out;
    const stride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
    const hasPaths = stride >= 11;
    for (let i = 0; i < snapshot.towerCount; i++) {
      const o = snapshot.towersOffset + i * stride;
      out.push({
        id: b[o] | 0,
        col: b[o + 1] | 0,
        row: b[o + 2] | 0,
        kind: b[o + 3] | 0,
        tier: b[o + 4] | 0,
        investedGold: b[o + 7] | 0,
        pathA: hasPaths ? (b[o + 8] | 0) : 0,
        pathB: hasPaths ? (b[o + 9] | 0) : 0,
        pathC: hasPaths ? (b[o + 10] | 0) : 0,
      });
    }
    return out;
  }

  findAdjacentChimeraHint(snapshot: SnapshotLike, t: TowerInfo): string | null {
    if (!t) return null;
    for (const other of this.listSnapshotTowers(snapshot)) {
      if (!this.areTowersFootprintAdjacent(t, other)) continue;
      if (t.tier >= 2 && other.tier >= 2) continue;
      const recipe = CHIMERAS_CATALOG.find(
        (c) => (c.a === t.kind && c.b === other.kind) || (c.a === other.kind && c.b === t.kind)
      );
      if (recipe) {
        const partnerDef = TOWER_KINDS[other.kind];
        return `Pair w/ ${partnerDef ? partnerDef.short : 'partner'} @ T2+ -> ${recipe.name}`;
      }
    }
    return null;
  }

  findAdjacentChimeraPartner(
    snapshot: SnapshotLike,
    t: TowerInfo
  ): { recipe: (typeof CHIMERAS_CATALOG)[number]; partner: TowerInfo } | null {
    if (!t || t.tier < 2) return null;
    for (const other of this.listSnapshotTowers(snapshot)) {
      if (!this.areTowersFootprintAdjacent(t, other) || other.tier < 2) continue;
      const recipe = CHIMERAS_CATALOG.find(
        (c) => (c.a === t.kind && c.b === other.kind) || (c.a === other.kind && c.b === t.kind)
      );
      if (recipe) {
        return { recipe, partner: other };
      }
    }
    return null;
  }

  syncVersusHud(snapshot: SnapshotLike): void {
    if (!this.mpActive) {
      this.dom.mpRoster.hidden = true;
      this.dom.mercTray.hidden = true;
      return;
    }
    const roster = typeof this.sim.mpGetRoster === 'function' ? this.sim.mpGetRoster() : null;
    this.dom.mpRoster.hidden = !roster;
    this.dom.mercTray.hidden = !roster;
    if (!roster || !roster.players) return;

    const activeIds = new Set<number>();
    let localGold = snapshot.gold;
    for (const p of roster.players) {
      activeIds.add(p.playerId);
      if (p.playerId === this.mpLocalPlayerId) localGold = p.gold;
      let entry = this.rosterCardPool.get(p.playerId);
      if (!entry) {
        const card = document.createElement('div');
        const top = document.createElement('div');
        top.className = 'roster-top';
        const label = document.createElement('strong');
        const peek = document.createElement('button');
        peek.type = 'button';
        peek.className = 'roster-peek';
        peek.addEventListener('click', () => {
          this.mpViewPlayerId = p.playerId;
          if (p.playerId !== this.mpLocalPlayerId) this.mpSelectedTargetId = p.playerId;
          this.sim.mpSetViewPlayer?.(p.playerId);
        });
        top.appendChild(label);
        top.appendChild(peek);
        const meta = document.createElement('div');
        meta.className = 'roster-meta';
        card.appendChild(top);
        card.appendChild(meta);
        this.dom.mpRoster.appendChild(card);
        entry = { card, label, peek, meta };
        this.rosterCardPool.set(p.playerId, entry);
      }

      const nextClass = `roster-card${p.playerId === this.mpViewPlayerId ? ' is-viewed' : ''}${p.alive ? '' : ' is-elim'}`;
      if (entry.card.className !== nextClass) entry.card.className = nextClass;
      const roleTag = p.isAi
        ? `AI ${AI_STYLES[p.aiStyle] || ''}`
        : (p.playerId === this.mpLocalPlayerId ? 'YOU' : `P${p.playerId + 1}`);
      if (entry.label.textContent !== roleTag) entry.label.textContent = roleTag;
      const peekText = p.playerId === this.mpViewPlayerId ? 'VIEW' : 'Peek';
      if (entry.peek.textContent !== peekText) entry.peek.textContent = peekText;
      const metaText = `W${p.wave} | ▲${p.lives} | +${p.income}s`;
      if (entry.meta.textContent !== metaText) entry.meta.textContent = metaText;
    }

    if (this.rosterCardPool.size !== activeIds.size) {
      for (const [pid, entry] of this.rosterCardPool) {
        if (!activeIds.has(pid)) {
          if (typeof entry.card.remove === 'function') entry.card.remove();
          this.rosterCardPool.delete(pid);
        }
      }
    }

    const targetId = this.pickMercTargetId();
    const targetPlayer = roster.players.find((p) => p.playerId === targetId);
    this.dom.mercTargetLabel.textContent = targetPlayer
      ? `-> ${targetPlayer.isAi ? `AI ${AI_STYLES[targetPlayer.aiStyle]}` : `P${targetPlayer.playerId + 1}`}`
      : 'No rival';
    const mercBtns = this.dom.mercButtons.querySelectorAll<HTMLButtonElement>('.merc-btn');
    let idx = 0;
    for (const btn of mercBtns) {
      const m = MERCS_CATALOG[idx++];
      if (m) btn.disabled = !targetPlayer || !targetPlayer.alive || localGold < m.cost;
    }
  }

  getModuleFlagsSafe(): number {
    if (typeof this.sim.getModuleFlags === 'function') {
      return this.sim.getModuleFlags() | 0;
    }
    const m = this.getModulesSafe();
    return m ? (m.flags | 0) : 0;
  }

  renderModsList(): void {
    this.dom.modsList.innerHTML = '';
    const flags = this.getModuleFlagsSafe();
    for (const mod of MODULES_CATALOG) {
      const label = document.createElement('label');
      const isOn = (flags & mod.flag) !== 0;
      label.className = `mod-toggle-card${isOn ? ' is-on' : ''}`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = isOn;
      input.dataset.flag = String(mod.flag);
      input.addEventListener('change', () => {
        if (typeof this.sim.setModuleFlags !== 'function') return;
        const cur = this.getModuleFlagsSafe();
        const next = input.checked ? (cur | mod.flag) : (cur & ~mod.flag);
        this.sim.setModuleFlags(next);
        this.renderedModsFlags = -1;
        this.syncModsCheckboxes(next);
      });
      const textWrap = document.createElement('div');
      textWrap.className = 'mod-toggle-text';
      const title = document.createElement('strong');
      title.textContent = mod.name;
      const desc = document.createElement('span');
      desc.textContent = mod.desc;
      textWrap.appendChild(title);
      textWrap.appendChild(desc);
      label.appendChild(input);
      label.appendChild(textWrap);
      this.dom.modsList.appendChild(label);
    }
    this.renderedModsFlags = flags;
  }

  syncModsCheckboxes(flags: number): void {
    const cards = this.dom.modsList.querySelectorAll('.mod-toggle-card');
    let i = 0;
    for (const card of cards) {
      const mod = MODULES_CATALOG[i++];
      if (!mod) continue;
      const isOn = (flags & mod.flag) !== 0;
      card.classList.toggle('is-on', isOn);
      const firstChild = card.children ? (card.children[0] as HTMLInputElement | undefined) : undefined;
      if (firstChild) {
        firstChild.checked = isOn;
      }
    }
    this.renderedModsFlags = flags;
  }

  renderPowersBar(): void {
    this.dom.powersBar.innerHTML = '';
    POWERS_CATALOG.forEach((p, idx: number) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'power-btn';
      btn.dataset.powerId = String(idx);
      btn.title = `${p.name}: ${p.desc || ''}`;
      btn.textContent = POWER_SHORT_LABELS[idx] || p.name;
      btn.addEventListener('click', () => {
        if (this.armedPowerId === idx) {
          this.armedPowerId = null;
        } else {
          this.armedPowerId = idx;
          this.ghostCell = null;
          this.showToast('POWER ARMED', `Tap arena for ${p.name}`, 'act', 2000);
        }
      });
      this.dom.powersBar.appendChild(btn);
    });
  }

  renderModifierPicker(gold: number): void {
    this.dom.modPicker.innerHTML = '';
    for (const mod of MODIFIERS_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mod-pick-btn';
      btn.disabled = gold < mod.cost;
      btn.title = mod.desc || mod.name;
      const nameEl = document.createElement('strong');
      nameEl.textContent = mod.name;
      const costEl = document.createElement('span');
      costEl.textContent = `${mod.cost}s`;
      btn.appendChild(nameEl);
      btn.appendChild(costEl);
      btn.addEventListener('click', () => {
        if (!this.inspectedPos || typeof this.sim.installModifier !== 'function') return;
        const ok = this.sim.installModifier(this.inspectedPos.col, this.inspectedPos.row, mod.id);
        if (ok) {
          this.sfx.playUpgrade();
          this.modPickerOpen = false;
        } else {
          this.sfx.playBlocked();
        }
      });
      this.dom.modPicker.appendChild(btn);
    }
  }

  findTowerModuleInfo(modules: ModulesLike | null, towerId: number): TowerModuleInfo | null {
    if (!modules || !modules.buf) return null;
    const b = modules.buf;
    const stride = MODULES_LAYOUT.TOWER_STRIDE;
    for (let i = 0; i < modules.towerCount; i++) {
      const o = modules.towersOffset + i * stride;
      if ((b[o] | 0) === towerId) {
        return {
          targetingMode: b[o + 1] | 0,
          rank: b[o + 2] | 0,
          mod0: b[o + 3] | 0,
          mod1: b[o + 4] | 0,
          formationMask: b[o + 5] | 0,
          isSiphon: (b[o + 6] | 0) !== 0,
          xp: b[o + 7] | 0,
          branch: stride >= 11 ? (b[o + 8] | 0) : 0,
          chimera: stride >= 11 ? (b[o + 9] | 0) : 0,
          anomaly: stride >= 11 ? (b[o + 10] | 0) : 0,
        };
      }
    }
    return null;
  }

  formatFormations(mask: number): string {
    const names: string[] = [];
    for (const [bit, label] of FORMATION_LABELS) {
      if ((mask & bit) !== 0) names.push(label);
    }
    return names.join(' | ');
  }

  getModifierName(modId: number): string {
    if (!modId) return '';
    const found = MODIFIERS_CATALOG.find((m) => m.id === modId);
    return found ? found.name : `Mod ${modId}`;
  }

  ensurePathCardPool(): void {
    if (this.pathCardRefs.length === 3 || !this.dom.inspPaths) return;
    this.dom.inspPaths.innerHTML = '';
    this.pathCardRefs = [];
    for (let pathIdx = 0; pathIdx < 3; pathIdx++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `path-card path-${pathIdx}`;
      btn.dataset.path = String(pathIdx);

      const head = document.createElement('div');
      head.className = 'path-head';
      const tierLabel = document.createElement('span');
      tierLabel.className = 'path-label';
      tierLabel.textContent = `Path ${PATH_LETTERS[pathIdx]}`;
      const pipsWrap = document.createElement('span');
      pipsWrap.className = 'path-pips';
      const pips: HTMLSpanElement[] = [];
      for (let p = 0; p < 4; p++) {
        const pip = document.createElement('span');
        pip.className = 'path-pip';
        pipsWrap.appendChild(pip);
        pips.push(pip);
      }
      head.appendChild(tierLabel);
      head.appendChild(pipsWrap);

      const name = document.createElement('strong');
      name.className = 'path-name';
      const desc = document.createElement('span');
      desc.className = 'path-desc';
      const cost = document.createElement('span');
      cost.className = 'path-cost';

      btn.appendChild(head);
      btn.appendChild(name);
      btn.appendChild(desc);
      btn.appendChild(cost);

      btn.addEventListener('click', () => this.upgradeSelectedPath(pathIdx));
      this.dom.inspPaths.appendChild(btn);
      this.pathCardRefs.push({ btn, pips, tierLabel, name, desc, cost });
    }
  }

  upgradeSelectedPath(pathIdx: number): void {
    if (!this.inspectedPos || !this.inspectedTower) return;
    const t = this.inspectedTower;
    const tiers: readonly [number, number, number] = [t.pathA, t.pathB, t.pathC];
    if (getPathStatus(tiers, pathIdx) !== 'ok') {
      this.sfx.playBlocked();
      return;
    }
    let ok = false;
    if (this.mpActive && typeof this.sim.mpUpgradePath === 'function') {
      ok = this.sim.mpUpgradePath(this.mpLocalPlayerId, t.col, t.row, pathIdx);
    } else if (typeof this.sim.upgradePath === 'function') {
      ok = this.sim.upgradePath(t.col, t.row, pathIdx);
    } else if (this.mpActive && typeof this.sim.mpUpgradeTower === 'function') {
      ok = this.sim.mpUpgradeTower(this.mpLocalPlayerId, t.col, t.row);
    } else {
      ok = this.sim.upgradeTower(t.col, t.row);
    }

    if (ok) {
      this.sfx.playUpgrade();
      this.renderedPathsKey = '';
      const snap = this.getActiveSnapshot();
      const updated = this.findTowerAt(snap, t.col, t.row);
      const nextA = updated ? updated.pathA : t.pathA + (pathIdx === 0 ? 1 : 0);
      const nextB = updated ? updated.pathB : t.pathB + (pathIdx === 1 ? 1 : 0);
      const nextC = updated ? updated.pathC : t.pathC + (pathIdx === 2 ? 1 : 0);
      const def = TOWER_KINDS[t.kind];
      this.showToast('UPGRADED', `${def ? def.name : 'Tower'} ${nextA}-${nextB}-${nextC}`, 'act', 1400);
      if (updated) {
        this.inspectedTower = updated;
        this.syncPathCards(updated, snap.gold);
        const faction = FACTIONS[snap.factionId] || FACTIONS[0];
        const eff = typeof computeEffectiveTowerStats === 'function'
          ? computeEffectiveTowerStats(updated.kind, [updated.pathA, updated.pathB, updated.pathC])
          : def.tiers[Math.max(0, Math.min(def.tiers.length - 1, updated.tier - 1))];
        this.dom.inspStats.textContent = `DMG ${Math.round(eff.damage)} | RNG ${(eff.range * faction.rangeMult).toFixed(1)} | ${eff.hitsAir ? 'Air+Ground' : 'Ground'}`;
        this.dom.btnSell.textContent = `Sell (+${Math.round(updated.investedGold * faction.sellRefund)}s)`;
      }
      if (this.mpOnline) {
        this.mpClient.sendCmd('upgrade_path', { col: t.col, row: t.row, path: pathIdx });
      }
    } else {
      this.sfx.playBlocked();
    }
  }

  syncPathCards(t: TowerInfo, gold: number): boolean {
    const pathsTable = PATH_UPGRADES[t.kind];
    if (!pathsTable || !this.dom.inspPaths) {
      if (this.dom.inspPaths) this.dom.inspPaths.hidden = true;
      if (this.dom.inspAbc) this.dom.inspAbc.hidden = true;
      return false;
    }

    this.ensurePathCardPool();
    this.dom.inspPaths.hidden = false;
    if (this.dom.inspAbc) {
      this.dom.inspAbc.hidden = false;
      this.dom.inspAbc.textContent = `${t.pathA}-${t.pathB}-${t.pathC}`;
    }

    const tiers: readonly [number, number, number] = [t.pathA, t.pathB, t.pathC];
    const cacheKey = `${t.id}:${t.kind}:${t.pathA}:${t.pathB}:${t.pathC}`;
    const needsRebuild = cacheKey !== this.renderedPathsKey;

    for (let p = 0; p < 3; p++) {
      const ref = this.pathCardRefs[p];
      if (!ref) continue;
      const curTier = tiers[p];
      const status = getPathStatus(tiers, p);
      const specList = pathsTable[p];
      const nextSpec = curTier < 4 ? specList[curTier] : null;
      const curSpec = curTier > 0 ? specList[curTier - 1] : null;

      if (needsRebuild) {
        for (let i = 0; i < 4; i++) {
          ref.pips[i].classList.toggle('is-filled', i < curTier);
        }
        ref.btn.classList.toggle('is-max', status === 'max');
        ref.btn.classList.toggle('is-locked', status === 'locked');
        ref.tierLabel.textContent = `Path ${PATH_LETTERS[p]}`;
        if (status === 'max') {
          ref.name.textContent = curSpec ? curSpec.name : 'Mastered';
          ref.desc.textContent = curSpec ? curSpec.desc : 'Path complete';
          ref.cost.textContent = 'MAX';
        } else if (status === 'locked') {
          ref.name.textContent = nextSpec ? nextSpec.name : 'Crosspath Sealed';
          ref.desc.textContent = curTier === 0 ? 'Max 2 active paths' : 'Secondary cap T2';
          ref.cost.textContent = 'LOCKED';
        } else if (nextSpec) {
          ref.name.textContent = nextSpec.name;
          ref.desc.textContent = nextSpec.desc;
          ref.cost.textContent = `${nextSpec.cost}s`;
        }
      }

      const affordable = status === 'ok' && nextSpec !== null && gold >= nextSpec.cost;
      ref.btn.disabled = status !== 'ok' || !affordable;
      ref.btn.classList.toggle('is-unaffordable', status === 'ok' && !affordable);
    }

    if (needsRebuild) {
      this.renderedPathsKey = cacheKey;
    }
    return true;
  }

  syncModulesUI(): ModulesLike | null {
    const modules = this.getModulesSafe();
    const flags = modules ? (modules.flags | 0) : 0;

    this.dom.btnMods.classList.toggle('is-active', flags !== 0);

    if (!this.dom.modsModal.hidden) {
      if (flags !== this.renderedModsFlags) {
        this.syncModsCheckboxes(flags);
      }
      if (modules) {
        this.dom.heatVal.textContent = `${modules.heat | 0}`;
        this.dom.heatSlider.value = String(modules.heat | 0);
        this.dom.modsTelReactions.textContent = `${modules.totalReactions | 0}`;
        this.dom.modsTelFormations.textContent = `${modules.formationCount | 0}`;
        this.dom.modsTelSiphon.textContent = `${modules.totalSiphonGold | 0}s`;
        this.dom.modsTelInterest.textContent = `${modules.totalInterestGold | 0}s`;
      }
    }

    const showMutator = Boolean(modules && (flags & MODULE_FLAGS.MUTATORS) !== 0);
    this.dom.mutatorPill.hidden = !showMutator;
    if (showMutator && modules) {
      const mut = MUTATORS_CATALOG[modules.mutatorId] || MUTATORS_CATALOG[0];
      this.dom.mutatorName.textContent = mut.name;
      this.dom.mutatorDesc.textContent = mut.desc || '';
    }

    const showPowers = Boolean(modules && (flags & MODULE_FLAGS.POWERS) !== 0);
    this.dom.powersBar.hidden = !showPowers;
    if (showPowers && modules) {
      const btns = this.dom.powersBar.querySelectorAll<HTMLButtonElement>('.power-btn');
      let idx = 0;
      for (const btn of btns) {
        const cd = modules.powerCds ? (modules.powerCds[idx] || 0) : 0;
        const shortName = POWER_SHORT_LABELS[idx] || (POWERS_CATALOG[idx] ? POWERS_CATALOG[idx].name : `P${idx + 1}`);
        btn.disabled = cd > 0.05;
        btn.textContent = cd > 0.05 ? `${shortName} (${Math.ceil(cd)}s)` : shortName;
        btn.classList.toggle('is-armed', this.armedPowerId === idx && cd <= 0.05);
        idx++;
      }
    } else if (this.armedPowerId !== null) {
      this.armedPowerId = null;
    }

    const draft = modules && modules.draft ? modules.draft : [-1, -1, -1];
    const hasDraft = Boolean(modules && (flags & MODULE_FLAGS.RELICS) !== 0 && draft[0] >= 0);
    if (hasDraft) {
      const key = `${draft[0]},${draft[1]},${draft[2]}`;
      if (key !== this.renderedDraftKey) {
        this.renderedDraftKey = key;
        this.dom.relicGrid.innerHTML = '';
        for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
          const relicId = draft[slotIdx];
          if (relicId < 0) continue;
          const relic = RELICS_CATALOG[relicId];
          if (!relic) continue;
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'relic-card';
          const nameEl = document.createElement('strong');
          nameEl.textContent = relic.name;
          const descEl = document.createElement('span');
          descEl.textContent = relic.desc || '';
          card.appendChild(nameEl);
          card.appendChild(descEl);
          card.addEventListener('click', () => {
            if (typeof this.sim.pickRelic === 'function' && this.sim.pickRelic(slotIdx)) {
              this.sfx.playUpgrade();
              this.dom.relicModal.hidden = true;
              this.renderedDraftKey = '';
              this.showToast('RELIC BOUND', relic.name, 'act', 2400);
            }
          });
          this.dom.relicGrid.appendChild(card);
        }
      }
      this.dom.relicModal.hidden = false;
    } else {
      this.dom.relicModal.hidden = true;
      this.renderedDraftKey = '';
    }

    return modules;
  }

  syncDockSelection(): void {
    for (const btn of this.dom.towerDock.querySelectorAll<HTMLElement>('.dock-btn')) {
      const id = Number(btn.dataset.kind);
      btn.classList.toggle('active', id === this.selectedBuildKind);
    }
  }

  updateDragPreview(clientX: number, clientY: number, isTouch = false): void {
    const drag = this.dockDrag;
    if (!drag || !drag.active) return;
    const pickY = isTouch ? clientY + TOUCH_PLACE_OFFSET_Y : clientY;
    if (!this.isInsideCanvasStack(clientX, pickY)) {
      this.ghostCell = null;
      return;
    }
    const cell = this.renderer.screenToGrid(clientX, pickY, drag.fw, drag.fh);
    if (!cell) {
      this.ghostCell = null;
      return;
    }
    const check = this.sim.previewPlace(cell.col, cell.row, drag.kind);
    this.ghostCell = {
      col: cell.col,
      row: cell.row,
      fw: drag.fw,
      fh: drag.fh,
      valid: check.valid,
      delta: check.delta,
      reason: check.reason || (check.valid ? 'ok' : 'blocks'),
      cost: check.cost || TOWER_KINDS[drag.kind]?.tiers[0]?.cost || 0,
      locked: false,
    };
  }

  placeTowerAt(col: number, row: number, kindId: number): boolean {
    const id = this.mpActive && typeof this.sim.mpPlaceTower === 'function'
      ? this.sim.mpPlaceTower(this.mpLocalPlayerId, col, row, kindId)
      : this.sim.placeTower(col, row, kindId);
    if (id > 0) {
      this.sfx.playPlace();
      if (this.mpOnline) {
        this.mpClient.sendCmd('place_tower', { col, row, kind: kindId });
      }
      return true;
    }
    this.sfx.playBlocked();
    return false;
  }

  bindEvents(): void {
    const el = this.dom.canvasStack;

    const isOverlayTarget = (target: EventTarget | null): boolean => {
      const node = target as { closest?: (sel: string) => Element | null } | null;
      return Boolean(node && typeof node.closest === 'function' && node.closest('#tower-inspector, #confirm-bar, #wave-toast'));
    };

    const stopOverlayPointerDown = (e: Event): void => {
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    };
    if (this.dom.inspector && typeof this.dom.inspector.addEventListener === 'function') {
      this.dom.inspector.addEventListener('pointerdown', stopOverlayPointerDown);
    }
    if (this.dom.confirmBar && typeof this.dom.confirmBar.addEventListener === 'function') {
      this.dom.confirmBar.addEventListener('pointerdown', stopOverlayPointerDown);
    }

    el.addEventListener('contextmenu', (e: MouseEvent) => e.preventDefault());

    el.addEventListener('pointerdown', (e: PointerEvent) => {
      if (isOverlayTarget(e.target)) return;
      if (typeof el.setPointerCapture === 'function') {
        el.setPointerCapture(e.pointerId);
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      if (this.pointers.size === 1) {
        this.dragMoved = false;
        this.wasMultiTouch = false;
        this.downPos = { x: e.clientX, y: e.clientY };
      }
      this.lastDrag = { x: e.clientX, y: e.clientY };

      if (e.button === 2) {
        this.rightDragging = true;
        return;
      }

      if (this.pointers.size === 2) {
        this.dragMoved = true;
        this.wasMultiTouch = true;
        const [a, b] = Array.from(this.pointers.values());
        this.lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
        this.lastPinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
      }
    });

    el.addEventListener('pointermove', (e: PointerEvent) => {
      if (!this.pointers.has(e.pointerId) && isOverlayTarget(e.target)) return;
      if (this.dockDrag && this.dockDrag.active) return;
      if (this.pointers.has(e.pointerId)) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

        if (this.pointers.size === 2) {
          this.dragMoved = true;
          const [a, b] = Array.from(this.pointers.values());
          const dist = Math.hypot(b.x - a.x, b.y - a.y);
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          if (this.lastPinchDist > 10 && dist > 10) {
            this.renderer.zoomCamera(this.lastPinchDist / dist);
          }
          let dAng = angle - this.lastPinchAngle;
          if (dAng > Math.PI) dAng -= Math.PI * 2;
          if (dAng < -Math.PI) dAng += Math.PI * 2;
          this.renderer.orbitCamera(-dAng * 0.65);
          this.lastPinchDist = dist;
          this.lastPinchAngle = angle;
          return;
        }

        const dx = e.clientX - this.lastDrag.x;
        const dy = e.clientY - this.lastDrag.y;
        const totalDist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
        if (totalDist > 8) {
          this.dragMoved = true;
        }
        if (this.dragMoved) {
          if (this.rightDragging) {
            this.renderer.orbitCamera(-dx * 0.007, dy * 0.005);
          } else {
            this.renderer.panCamera(dx, dy);
          }
        }
        this.lastDrag = { x: e.clientX, y: e.clientY };
        return;
      }

      // Desktop hover preview with multi-footprint support (suppressed while inspecting a placed tower)
      if (e.pointerType === 'mouse' && this.selectedBuildKind !== null) {
        if (this.inspectedPos !== null || this.inspectedTower !== null) {
          this.ghostCell = null;
          return;
        }
        const [fw, fh] = getTowerFootprint(this.selectedBuildKind);
        const cell = this.renderer.screenToGrid(e.clientX, e.clientY, fw, fh);
        if (cell) {
          const check = this.sim.previewPlace(cell.col, cell.row, this.selectedBuildKind);
          this.ghostCell = {
            col: cell.col,
            row: cell.row,
            fw,
            fh,
            valid: check.valid,
            delta: check.delta,
            reason: check.reason || (check.valid ? 'ok' : 'blocks'),
            cost: check.cost || TOWER_KINDS[this.selectedBuildKind]?.tiers[0]?.cost || 0,
            locked: false,
          };
        } else {
          this.ghostCell = null;
        }
      }
    });

    const onPointerEnd = (e: PointerEvent): void => {
      if (!this.pointers.has(e.pointerId) && isOverlayTarget(e.target)) return;
      if (!this.pointers.has(e.pointerId)) return;
      const wasRight = e.button === 2 || this.rightDragging;
      const pointerType = e.pointerType;
      this.pointers.delete(e.pointerId);
      if (e.button === 2) this.rightDragging = false;

      if (this.pointers.size === 1) {
        const [remaining] = Array.from(this.pointers.values());
        this.lastDrag = { x: remaining.x, y: remaining.y };
        return;
      }

      if (wasRight && !this.dragMoved) {
        this.cancelSelection();
        return;
      }

      if (!this.dragMoved && !this.wasMultiTouch && this.pointers.size === 0) {
        this.handleCellTap(e.clientX, e.clientY, pointerType === 'touch');
      }
    };

    el.addEventListener('pointerup', onPointerEnd);
    el.addEventListener('pointercancel', onPointerEnd);

    // BTD6 drag-from-dock-to-map global pointer tracking
    window.addEventListener('pointermove', (e: PointerEvent) => {
      const drag = this.dockDrag;
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (!drag.active) {
        const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        if (dist <= 8) return;
        drag.active = true;
        this.selectedBuildKind = drag.kind;
        this.inspectedPos = null;
        this.inspectedTower = null;
        this.armedPowerId = null;
        this.modPickerOpen = false;
        this.syncDockSelection();
        drag.btn.classList.toggle('is-dragging', true);
      }
      this.updateDragPreview(e.clientX, e.clientY, e.pointerType === 'touch');
    });

    const finishDockDrag = (e: PointerEvent, cancelled: boolean): void => {
      const drag = this.dockDrag;
      if (!drag || e.pointerId !== drag.pointerId) return;
      this.dockDrag = null;
      if (!drag.active) return;

      drag.btn.classList.toggle('is-dragging', false);
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.suppressDockClickUntil = now + 260;

      const pickY = e.pointerType === 'touch' ? e.clientY + TOUCH_PLACE_OFFSET_Y : e.clientY;
      if (!cancelled && this.isInsideCanvasStack(e.clientX, pickY)) {
        const cell = this.renderer.screenToGrid(e.clientX, pickY, drag.fw, drag.fh);
        if (cell) {
          this.placeTowerAt(cell.col, cell.row, drag.kind);
        }
      }
      this.ghostCell = null;
    };

    window.addEventListener('pointerup', (e: PointerEvent) => finishDockDrag(e, false));
    window.addEventListener('pointercancel', (e: PointerEvent) => finishDockDrag(e, true));

    el.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        if (isOverlayTarget(e.target)) return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.09 : 0.92;
        this.renderer.zoomCamera(factor);
      },
      { passive: false }
    );

    // Top bar controls
    this.dom.btnSpeed.addEventListener('click', () => {
      this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 3 : 1;
      this.dom.btnSpeed.textContent = `${this.speed}×`;
      this.callbacks.onSpeedChange(this.speed);
    });

    this.dom.btnMute.addEventListener('click', () => {
      this.sfx.setMuted(!this.sfx.muted);
      this.dom.btnMute.textContent = this.sfx.muted ? 'Muted' : 'Audio';
    });

    this.dom.btnResetCam.addEventListener('click', () => this.renderer.resetCamera());
    this.dom.btnMods.addEventListener('click', () => {
      this.dom.modsModal.hidden = !this.dom.modsModal.hidden;
      if (!this.dom.modsModal.hidden) {
        this.syncModsCheckboxes(this.getModuleFlagsSafe());
      }
    });
    this.dom.btnVersus.addEventListener('click', () => {
      this.dom.versusModal.hidden = !this.dom.versusModal.hidden;
    });
    this.dom.btnCloseVersus.addEventListener('click', () => {
      this.dom.versusModal.hidden = true;
    });
    const setVsTab = (tab: 'ai' | 'online'): void => {
      this.mpTab = tab;
      this.dom.btnVsTabAi.classList.toggle('is-active', tab === 'ai');
      this.dom.btnVsTabOnline.classList.toggle('is-active', tab === 'online');
      this.dom.vsPanelAi.hidden = tab !== 'ai';
      this.dom.vsPanelOnline.hidden = tab !== 'online';
    };
    this.dom.btnVsTabAi.addEventListener('click', () => setVsTab('ai'));
    this.dom.btnVsTabOnline.addEventListener('click', () => setVsTab('online'));
    const setAiCount = (n: number): void => {
      this.mpAiCount = n;
      this.dom.btnVs1Ai.classList.toggle('is-active', n === 1);
      this.dom.btnVs2Ai.classList.toggle('is-active', n === 2);
      this.dom.btnVs3Ai.classList.toggle('is-active', n === 3);
      this.renderAiSlotSelectors();
    };
    this.dom.btnVs1Ai.addEventListener('click', () => setAiCount(1));
    this.dom.btnVs2Ai.addEventListener('click', () => setAiCount(2));
    this.dom.btnVs3Ai.addEventListener('click', () => setAiCount(3));
    this.dom.btnVsStartAi.addEventListener('click', () => this.startVersusAiMatch());
    this.dom.btnVsCreate.addEventListener('click', () => {
      this.mpClient.createRoom({
        name: 'Warden',
        factionId: this.mpLocalFaction,
        moduleFlags: this.dom.vsAllMods.checked ? MODULE_FLAGS.ALL : this.getModuleFlagsSafe(),
      });
    });
    this.dom.btnVsJoin.addEventListener('click', () => {
      const code = String(this.dom.vsRoomInput.value || '').trim().toUpperCase();
      if (!code) return;
      this.mpClient.joinRoom({ roomCode: code, name: 'Rival', factionId: (this.mpLocalFaction + 1) % 4 });
    });
    this.dom.btnVsAddAi.addEventListener('click', () => {
      this.mpClient.addAi({ aiStyle: 3, factionId: 2 });
    });
    this.dom.btnVsOnlineMods.addEventListener('click', () => {
      const next = this.mpLobby && ((this.mpLobby.moduleFlags ?? 0) >>> 0) === MODULE_FLAGS.ALL ? 0 : MODULE_FLAGS.ALL;
      this.mpClient.setModules(next);
    });
    this.dom.btnVsLeave.addEventListener('click', () => {
      this.mpClient.leaveRoom();
      this.mpLobby = null;
      this.dom.vsLobbyPlayers.innerHTML = '';
      this.dom.vsRoomStatus.textContent = 'Left room.';
    });
    this.dom.btnVsOnlineStart.addEventListener('click', () => {
      this.mpClient.startMatch();
    });
    this.dom.btnCloseMods.addEventListener('click', () => {
      this.dom.modsModal.hidden = true;
    });
    this.dom.btnModsAll.addEventListener('click', () => {
      if (typeof this.sim.setModuleFlags !== 'function') return;
      this.sim.setModuleFlags(MODULE_FLAGS.ALL);
      this.syncModsCheckboxes(MODULE_FLAGS.ALL);
    });
    this.dom.btnModsVanilla.addEventListener('click', () => {
      if (typeof this.sim.setModuleFlags !== 'function') return;
      this.sim.setModuleFlags(MODULE_FLAGS.NONE);
      this.syncModsCheckboxes(MODULE_FLAGS.NONE);
      this.armedPowerId = null;
      this.modPickerOpen = false;
    });
    this.dom.heatSlider.addEventListener('input', () => {
      const heat = Number(this.dom.heatSlider.value) | 0;
      this.dom.heatVal.textContent = `${heat}`;
      if (heat > 0 && typeof this.sim.setModuleFlags === 'function') {
        const cur = this.getModuleFlagsSafe();
        if ((cur & MODULE_FLAGS.ASCENSION) === 0) {
          this.sim.setModuleFlags(cur | MODULE_FLAGS.ASCENSION);
          this.syncModsCheckboxes(cur | MODULE_FLAGS.ASCENSION);
        }
      }
      if (typeof this.sim.setAscension === 'function') {
        this.sim.setAscension(heat);
      }
    });
    this.dom.btnFactionMenu.addEventListener('click', () => {
      this.dom.modalBackdrop.hidden = false;
    });
    const setStartPreset = (preset: 'classic' | 'chaos' | 'brutal'): void => {
      this.startPresetFlags = preset === 'chaos'
        ? (MODULE_FLAGS.ALL & ~(MODULE_FLAGS.BRUTAL || 0))
        : preset === 'brutal'
          ? MODULE_FLAGS.ALL
          : MODULE_FLAGS.NONE;
      this.dom.btnPresetClassic.classList.toggle('is-active', preset === 'classic');
      this.dom.btnPresetChaos.classList.toggle('is-active', preset === 'chaos');
      this.dom.btnPresetBrutal.classList.toggle('is-active', preset === 'brutal');
      if (this.dom.presetSummary) {
        this.dom.presetSummary.textContent = START_PRESET_SUMMARIES[preset];
        this.dom.presetSummary.className = `preset-summary is-${preset}`;
      }
    };
    this.dom.btnPresetClassic.addEventListener('click', () => setStartPreset('classic'));
    this.dom.btnPresetChaos.addEventListener('click', () => setStartPreset('chaos'));
    this.dom.btnPresetBrutal.addEventListener('click', () => setStartPreset('brutal'));

    this.dom.btnWave.addEventListener('click', () => {
      this.triggerNextWave();
    });

    this.dom.btnConfirmPlace.addEventListener('click', () => this.commitLockedPlacement());
    this.dom.btnCancelPlace.addEventListener('click', () => this.cancelSelection());

    this.dom.btnUpgrade.addEventListener('click', () => {
      if (!this.inspectedPos) return;
      const ok = this.mpActive && typeof this.sim.mpUpgradeTower === 'function'
        ? this.sim.mpUpgradeTower(this.mpLocalPlayerId, this.inspectedPos.col, this.inspectedPos.row)
        : this.sim.upgradeTower(this.inspectedPos.col, this.inspectedPos.row);
      if (ok) {
        this.sfx.playUpgrade();
        if (this.mpOnline) this.mpClient.sendCmd('upgrade_tower', this.inspectedPos);
      } else {
        this.sfx.playBlocked();
      }
    });

    this.dom.btnSell.addEventListener('click', () => {
      if (!this.inspectedPos) return;
      const refund = this.mpActive && typeof this.sim.mpSellTower === 'function'
        ? this.sim.mpSellTower(this.mpLocalPlayerId, this.inspectedPos.col, this.inspectedPos.row)
        : this.sim.sellTower(this.inspectedPos.col, this.inspectedPos.row);
      if (refund > 0) {
        this.sfx.playSell();
        if (this.mpOnline) this.mpClient.sendCmd('sell_tower', this.inspectedPos);
        this.inspectedPos = null;
        this.inspectedTower = null;
        this.renderedPathsKey = '';
      }
    });

    const handleBranch = (branch: number): void => {
      if (!this.inspectedPos) return;
      const ok = this.mpActive && typeof this.sim.mpUpgradeBranch === 'function'
        ? this.sim.mpUpgradeBranch(this.mpLocalPlayerId, this.inspectedPos.col, this.inspectedPos.row, branch)
        : typeof this.sim.upgradeBranch === 'function'
          ? this.sim.upgradeBranch(this.inspectedPos.col, this.inspectedPos.row, branch)
          : false;
      if (ok) {
        this.sfx.playUpgrade();
        if (this.mpOnline) {
          this.mpClient.sendCmd('upgrade_branch', { ...this.inspectedPos, branch });
        }
        this.showToast('EVOLUTION FORGED', `Branch ${branch === 1 ? 'A' : 'B'} active`, 'act', 2000);
      } else {
        this.sfx.playBlocked();
      }
    };
    this.dom.btnBranch1.addEventListener('click', () => handleBranch(1));
    this.dom.btnBranch2.addEventListener('click', () => handleBranch(2));

    this.dom.btnFuse.addEventListener('click', () => {
      if (!this.pendingFusion) return;
      const { c1, r1, c2, r2, name } = this.pendingFusion;
      const cid = this.mpActive && typeof this.sim.mpFuseTowers === 'function'
        ? this.sim.mpFuseTowers(this.mpLocalPlayerId, c1, r1, c2, r2)
        : typeof this.sim.fuseTowers === 'function'
          ? this.sim.fuseTowers(c1, r1, c2, r2)
          : 0;
      if (cid > 0) {
        this.sfx.playChimeraFuse();
        if (this.mpOnline) this.mpClient.sendCmd('fuse_towers', { c1, r1, c2, r2 });
        this.pendingFusion = null;
        this.renderedPathsKey = '';
        this.showToast('CHIMERA FUSED', name, 'boss', 2600);
      } else {
        this.sfx.playBlocked();
      }
    });

    this.dom.btnCloseInsp.addEventListener('click', () => {
      this.inspectedPos = null;
      this.inspectedTower = null;
      this.modPickerOpen = false;
      this.renderedPathsKey = '';
    });

    this.dom.btnTargeting.addEventListener('click', () => {
      if (!this.inspectedPos || !this.inspectedTower || typeof this.sim.setTargeting !== 'function') return;
      const modules = this.getModulesSafe();
      const info = this.findTowerModuleInfo(modules, this.inspectedTower.id);
      const nextMode = ((info ? info.targetingMode : 0) + 1) % TARGETING_MODES.length;
      if (this.sim.setTargeting(this.inspectedPos.col, this.inspectedPos.row, nextMode)) {
        this.sfx.playPlace();
      }
    });

    this.dom.btnSiphon.addEventListener('click', () => {
      if (!this.inspectedPos || typeof this.sim.toggleSiphon !== 'function') return;
      if (this.sim.toggleSiphon(this.inspectedPos.col, this.inspectedPos.row)) {
        this.sfx.playPlace();
      } else {
        this.sfx.playBlocked();
        this.showToast('SIPHON BLOCKED', 'Place adjacent to a basalt megalith', 'boss', 2000);
      }
    });

    const togglePicker = (): void => {
      this.modPickerOpen = !this.modPickerOpen;
      if (this.modPickerOpen) {
        this.renderModifierPicker(this.sim.getSnapshot().gold);
      }
    };
    this.dom.btnSocket0.addEventListener('click', togglePicker);
    this.dom.btnSocket1.addEventListener('click', togglePicker);

    this.dom.btnEndless.addEventListener('click', () => {
      this.dom.endgameModal.hidden = true;
      this.triggerNextWave();
    });

    this.dom.btnRestart.addEventListener('click', () => {
      this.dom.endgameModal.hidden = true;
      this.dom.modalBackdrop.hidden = false;
    });

    // Desktop keyboard shortcuts
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!this.dom.versusModal.hidden) {
          this.dom.versusModal.hidden = true;
          return;
        }
        if (!this.dom.modsModal.hidden) {
          this.dom.modsModal.hidden = true;
          return;
        }
        this.cancelSelection();
        return;
      }
      if (!this.dom.modalBackdrop.hidden || !this.dom.modsModal.hidden || !this.dom.relicModal.hidden || !this.dom.versusModal.hidden) return;
      const snap = this.sim.getSnapshot();
      const towers = getFactionTowers(snap.factionId);
      if (e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        if (towers[idx]) {
          this.selectedBuildKind = towers[idx].id;
          this.inspectedPos = null;
          this.inspectedTower = null;
          this.modPickerOpen = false;
          this.armedPowerId = null;
          this.renderedPathsKey = '';
          this.syncDockSelection();
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.triggerNextWave();
      } else if (e.key === 'u' || e.key === 'U') {
        if (this.inspectedPos && this.inspectedTower) {
          this.upgradeSelectedPath(0);
        }
      } else if (e.key === 's' || e.key === 'S') {
        if (this.inspectedPos && this.sim.sellTower(this.inspectedPos.col, this.inspectedPos.row) > 0) {
          this.sfx.playSell();
          this.inspectedPos = null;
          this.inspectedTower = null;
          this.modPickerOpen = false;
          this.renderedPathsKey = '';
        }
      } else if (e.key === 'r' || e.key === 'R') {
        this.renderer.resetCamera();
      }
    });
  }

  getActName(act: number): string {
    if (act === 1) return 'The Rim Watch';
    if (act === 2) return 'The Rusted Levy';
    if (act === 3) return 'The Kiln March';
    if (act === 4) return 'The Cairnfall';
    return 'Endless Pass';
  }

  getActRoman(act: number): string {
    if (act === 1) return 'I';
    if (act === 2) return 'II';
    if (act === 3) return 'III';
    if (act === 4) return 'IV';
    return 'E';
  }

  showToast(kicker: string, title: string, tone = 'clear', durationMs = 2600): void {
    this.dom.waveToastKicker.textContent = kicker;
    this.dom.waveToastTitle.textContent = title;
    this.dom.waveToast.className = `wave-toast is-${tone}`;
    this.dom.waveToast.hidden = false;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (typeof setTimeout === 'function') {
      this.toastTimer = setTimeout(() => {
        this.dom.waveToast.hidden = true;
        this.toastTimer = null;
      }, durationMs);
    }
  }

  triggerNextWave(): void {
    const snap = this.getActiveSnapshot();
    const upcoming = snap.wave + 1;
    const ok = this.mpActive && typeof this.sim.mpStartWave === 'function'
      ? this.sim.mpStartWave(this.mpLocalPlayerId)
      : this.sim.startWave();
    if (!ok) return;
    if (this.mpOnline) this.mpClient.sendCmd('start_wave', {});
    this.hornPlayedForWave = upcoming;
    if (upcoming <= CURATED_WAVES && upcoming % 8 === 0) {
      this.sfx.playBossHorn();
    } else {
      this.sfx.playWaveStart();
    }
  }

  syncWavePreview(snapshot: SnapshotLike): void {
    if (snapshot.state === GAME_STATE.DEFEAT) {
      this.dom.wavePreview.hidden = true;
      return;
    }
    this.dom.wavePreview.hidden = false;
    const isActive = snapshot.wave > 0 && snapshot.waveCountdown <= 0 && snapshot.state !== GAME_STATE.VICTORY;
    const previewWave = snapshot.wave === 0
      ? 1
      : (snapshot.waveCountdown > 0 || snapshot.state === GAME_STATE.VICTORY)
        ? snapshot.wave + 1
        : snapshot.wave;
    const meta = WAVE_METADATA[previewWave - 1] || null;
    if (meta) {
      const actLabel = meta.actName || this.getActName(meta.act);
      const tagLabel = meta.tag || (meta.wave % 8 === 0 ? 'Boss' : 'Assault');
      const tagLow = tagLabel.toLowerCase();
      this.dom.wpMeta.textContent = `${isActive ? 'NOW' : 'NEXT'} W${meta.wave} | ${actLabel}`;
      this.dom.wpName.textContent = meta.name;
      this.dom.wpTag.textContent = tagLabel;
      this.dom.wpTag.className = `wp-tag${tagLow.includes('boss') ? ' is-boss' : tagLow.includes('ash-borne') || tagLow.includes('air') ? ' is-air' : ''}`;
    } else {
      this.dom.wpMeta.textContent = `${isActive ? 'NOW' : 'NEXT'} E${previewWave} | Endless Pass`;
      this.dom.wpName.textContent = 'Ashfall Surge';
      this.dom.wpTag.textContent = 'Endless';
      this.dom.wpTag.className = 'wp-tag is-boss';
    }
  }

  cancelSelection(): void {
    this.ghostCell = null;
    this.inspectedPos = null;
    this.inspectedTower = null;
    this.armedPowerId = null;
    this.modPickerOpen = false;
    this.renderedPathsKey = '';
  }

  findTowerAt(snapshot: SnapshotLike, col: number, row: number): TowerInfo | null {
    const b = snapshot.buf;
    if (!b) return null;
    const stride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
    const hasPaths = stride >= 11;
    for (let i = 0; i < snapshot.towerCount; i++) {
      const o = snapshot.towersOffset + i * stride;
      const tCol = b[o + 1] | 0;
      const tRow = b[o + 2] | 0;
      const kind = b[o + 3] | 0;
      const [fw, fh] = getTowerFootprint(kind);
      if (col >= tCol && col < tCol + fw && row >= tRow && row < tRow + fh) {
        return {
          id: b[o] | 0,
          col: tCol,
          row: tRow,
          kind,
          tier: b[o + 4] | 0,
          investedGold: b[o + 7] | 0,
          pathA: hasPaths ? (b[o + 8] | 0) : 0,
          pathB: hasPaths ? (b[o + 9] | 0) : 0,
          pathC: hasPaths ? (b[o + 10] | 0) : 0,
        };
      }
    }
    return null;
  }

  handleCellTap(clientX: number, clientY: number, isTouch: boolean): void {
    // Hit-test existing towers at raw 1x1 cell first so tapping any corner of a 2x2 or 3x3 tower inspects it
    const pickCell = this.renderer.screenToGrid(clientX, clientY, 1, 1);
    if (!pickCell) {
      this.cancelSelection();
      return;
    }

    if (this.armedPowerId !== null && typeof this.sim.castPower === 'function') {
      const pid = this.armedPowerId;
      const p = POWERS_CATALOG[pid];
      const ok = this.sim.castPower(pid, pickCell.col, pickCell.row);
      this.armedPowerId = null;
      if (ok) {
        this.sfx.playWaveStart();
        this.showToast('POWER CAST', p ? p.name : 'Rim Power', 'act', 1800);
      } else {
        this.sfx.playBlocked();
        this.showToast('POWER READY LATER', 'Cast during an active wave', 'boss', 1800);
      }
      return;
    }

    const snap = this.getActiveSnapshot();
    const existing = this.findTowerAt(snap, pickCell.col, pickCell.row);
    if (existing) {
      this.inspectedPos = { col: existing.col, row: existing.row };
      this.inspectedTower = existing;
      this.modPickerOpen = false;
      this.ghostCell = null;
      this.renderedPathsKey = '';
      return;
    }

    if (this.selectedBuildKind === null) return;
    const [fw, fh] = getTowerFootprint(this.selectedBuildKind);
    const pickY = isTouch ? clientY + TOUCH_PLACE_OFFSET_Y : clientY;
    const cell = this.renderer.screenToGrid(clientX, pickY, fw, fh) || pickCell;

    // Mobile two-tap confirmation: first tap previews & locks, second tap on same anchor commits
    if (isTouch) {
      if (
        this.ghostCell &&
        this.ghostCell.locked &&
        this.ghostCell.col === cell.col &&
        this.ghostCell.row === cell.row
      ) {
        this.commitLockedPlacement();
        return;
      }
      const check = this.sim.previewPlace(cell.col, cell.row, this.selectedBuildKind);
      this.ghostCell = {
        col: cell.col,
        row: cell.row,
        fw,
        fh,
        valid: check.valid,
        delta: check.delta,
        reason: check.reason || (check.valid ? 'ok' : 'blocks'),
        cost: check.cost || TOWER_KINDS[this.selectedBuildKind]?.tiers[0]?.cost || 0,
        locked: true,
      };
      this.inspectedPos = null;
      this.inspectedTower = null;
      this.renderedPathsKey = '';
      if (!check.valid) this.sfx.playBlocked();
      return;
    }

    // Desktop click builds immediately
    if (this.placeTowerAt(cell.col, cell.row, this.selectedBuildKind)) {
      this.ghostCell = null;
    }
  }

  commitLockedPlacement(): void {
    if (!this.ghostCell || this.selectedBuildKind === null) return;
    if (this.placeTowerAt(this.ghostCell.col, this.ghostCell.row, this.selectedBuildKind)) {
      this.ghostCell = null;
    }
  }

  getRenderUiState(): {
    selectedBuildKind: number | null;
    ghostCell: GhostCell | null;
    inspectedTower: TowerInfo | null;
  } {
    const inspecting = this.inspectedTower !== null || this.inspectedPos !== null;
    return {
      selectedBuildKind: this.selectedBuildKind,
      ghostCell: inspecting ? null : this.ghostCell,
      inspectedTower: this.inspectedTower,
    };
  }

  syncHud(rawSnapshot: SnapshotLike): void {
    if (this.mpActive && typeof this.sim.mpStep === 'function') {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = this.mpLastStepTs > 0 ? Math.min(0.05, Math.max(0, (now - this.mpLastStepTs) / 1000)) : (1 / 60);
      this.mpLastStepTs = now;
      this.sim.mpStep(dt * this.speed);
    }
    const snapshot = this.mpActive ? this.getActiveSnapshot() : rawSnapshot;
    this.syncVersusHud(snapshot);

    this.dom.hudGold.textContent = `${snapshot.gold}s`;
    this.dom.hudLives.textContent = `${snapshot.lives}`;
    this.dom.hudWave.textContent = snapshot.wave > CURATED_WAVES
      ? `E${snapshot.wave}`
      : `${snapshot.wave}/${CURATED_WAVES}`;
    this.dom.hudPath.textContent = `${snapshot.avgPathLen}`;
    const isRust = this.sim.runtime === 'rust-wasm';
    this.dom.hudRuntime.textContent = isRust ? 'RUST WASM' : 'WASM INIT';
    this.dom.hudRuntime.className = `badge ${isRust ? 'badge-rust' : 'badge-js'}`;
    if (this.renderer.mode === 'three-pbr') {
      const prog = this.renderer.loadProgress || { loaded: this.renderer.modelStats.count, total: 40 };
      this.dom.hudModels.textContent = prog.loaded < prog.total
        ? `LOADING ${prog.loaded}/${prog.total}`
        : `3D PBR ${prog.loaded}/${prog.total}`;
    } else if (this.renderer.mode === 'canvas2d-fallback') {
      this.dom.hudModels.textContent = '2D FALLBACK';
    } else {
      this.dom.hudModels.textContent = this.renderer.modelStats.count > 0
        ? `SCULTA ${this.renderer.modelStats.count} GLB`
        : '2D FALLBACK';
    }

    // Update Wave button label
    if (snapshot.state === GAME_STATE.DEFEAT) {
      this.dom.btnWave.textContent = 'Keystone Cairn Breached';
      this.dom.btnWave.disabled = true;
    } else if (snapshot.state === GAME_STATE.VICTORY) {
      this.dom.btnWave.textContent = 'Continue Endless';
      this.dom.btnWave.disabled = false;
    } else if (snapshot.wave === 0) {
      const nextMeta = WAVE_METADATA[0];
      this.dom.btnWave.textContent = 'Start Wave 1';
      this.dom.btnWave.title = `W1 ${nextMeta.name}: ${nextMeta.playerTest}`;
      this.dom.btnWave.disabled = false;
    } else if (snapshot.waveCountdown > 0) {
      const nextMeta = WAVE_METADATA[snapshot.wave] || null;
      this.dom.btnWave.textContent = `Send W${snapshot.wave + 1} (${Math.ceil(snapshot.waveCountdown)}s)`;
      this.dom.btnWave.title = nextMeta ? `W${nextMeta.wave} ${nextMeta.name}: ${nextMeta.playerTest}` : `Endless Wave ${snapshot.wave + 1}`;
      this.dom.btnWave.disabled = false;
    } else {
      const curMeta = WAVE_METADATA[snapshot.wave - 1] || null;
      this.dom.btnWave.textContent = curMeta ? `W${snapshot.wave}: ${curMeta.name}` : `Wave ${snapshot.wave} Active`;
      this.dom.btnWave.title = curMeta ? `Act ${curMeta.act}: ${curMeta.playerTest}` : `Endless Wave ${snapshot.wave}`;
      this.dom.btnWave.disabled = true;
    }

    // Update dock affordability
    for (const btn of this.dom.towerDock.querySelectorAll<HTMLElement>('.dock-btn')) {
      const def = TOWER_KINDS[Number(btn.dataset.kind)];
      if (def) btn.classList.toggle('unaffordable', snapshot.gold < def.tiers[0].cost);
    }

    // Live-revalidate ghost preview
    if (this.ghostCell && this.selectedBuildKind !== null) {
      const liveCheck = this.sim.previewPlace(this.ghostCell.col, this.ghostCell.row, this.selectedBuildKind);
      this.ghostCell.valid = liveCheck.valid;
      this.ghostCell.delta = liveCheck.delta;
      this.ghostCell.reason = liveCheck.reason || (liveCheck.valid ? 'ok' : 'blocks');
      this.ghostCell.cost = liveCheck.cost || TOWER_KINDS[this.selectedBuildKind]?.tiers[0]?.cost || 0;
    }

    // Floating zero-reflow two-tap confirm bar
    if (this.ghostCell && this.ghostCell.locked && this.selectedBuildKind !== null) {
      const def = TOWER_KINDS[this.selectedBuildKind];
      this.dom.confirmBar.hidden = false;
      this.dom.btnConfirmPlace.disabled = !this.ghostCell.valid;
      if (this.ghostCell.valid) {
        this.dom.confirmLabel.textContent = `${def.short} (${def.tiers[0].cost}s) • Maze ${this.ghostCell.delta >= 0 ? '+' : ''}${this.ghostCell.delta}`;
      } else if (this.ghostCell.reason === 'funds') {
        this.dom.confirmLabel.textContent = `Need ${this.ghostCell.cost || def.tiers[0].cost}s Shards (have ${snapshot.gold}s)`;
      } else if (this.ghostCell.reason === 'blocks') {
        this.dom.confirmLabel.textContent = 'Cannot block creep path';
      } else {
        this.dom.confirmLabel.textContent = 'Tile occupied or protected';
      }
    } else {
      this.dom.confirmBar.hidden = true;
    }

    const modules = this.syncModulesUI();

    // Floating zero-reflow 3-path tower inspector sync
    if (this.inspectedPos) {
      this.inspectedTower = this.findTowerAt(snapshot, this.inspectedPos.col, this.inspectedPos.row);
      if (this.inspectedTower) {
        const t = this.inspectedTower;
        const def = TOWER_KINDS[t.kind];
        const faction = FACTIONS[snapshot.factionId] || FACTIONS[0];
        const refund = Math.round(t.investedGold * faction.sellRefund);
        const eff = typeof computeEffectiveTowerStats === 'function'
          ? computeEffectiveTowerStats(t.kind, [t.pathA, t.pathB, t.pathC])
          : def.tiers[Math.max(0, Math.min(def.tiers.length - 1, t.tier - 1))];
        this.dom.inspector.hidden = false;
        const usingPaths = this.syncPathCards(t, snapshot.gold);
        this.dom.inspTitle.textContent = usingPaths ? def.name : `${def.name} • Tier ${t.tier}`;
        const dmgLabel = Math.round(eff.damage);
        const rngLabel = (eff.range * faction.rangeMult).toFixed(1);
        this.dom.inspStats.textContent = `DMG ${dmgLabel} | RNG ${rngLabel} | ${eff.hitsAir ? 'Air+Ground' : 'Ground'}`;
        if (usingPaths) {
          this.dom.btnUpgrade.hidden = true;
        } else if (t.tier < 3) {
          const nextCost = def.tiers[t.tier].cost;
          this.dom.btnUpgrade.hidden = false;
          this.dom.btnUpgrade.textContent = `Upgrade T${t.tier + 1} (${nextCost}s)`;
          this.dom.btnUpgrade.disabled = snapshot.gold < nextCost;
        } else {
          this.dom.btnUpgrade.hidden = true;
        }
        this.dom.btnSell.textContent = `Sell (+${refund}s)`;

        const mFlags = modules ? (modules.flags | 0) : 0;
        const mInfo = this.findTowerModuleInfo(modules, t.id);
        const showVet = Boolean((mFlags & MODULE_FLAGS.VETERANCY) !== 0 && mInfo);
        const showForm = Boolean((mFlags & MODULE_FLAGS.FORMATIONS) !== 0 && mInfo && mInfo.formationMask !== 0);
        const showTgt = Boolean((mFlags & MODULE_FLAGS.TARGETING) !== 0 && mInfo);
        const showMods = Boolean((mFlags & MODULE_FLAGS.MODIFIERS) !== 0 && mInfo);
        const showSiphon = Boolean((mFlags & MODULE_FLAGS.HARVESTERS) !== 0 && mInfo);
        const showBranchChip = Boolean(mInfo && mInfo.branch > 0);
        const showChimeraChip = Boolean(mInfo && mInfo.chimera > 0);
        const showAnomalyChip = Boolean(mInfo && mInfo.anomaly > 0);
        const branchOpts = BRANCHES_CATALOG[t.kind] || [];
        const showBranchBtns = Boolean(
          (mFlags & (MODULE_FLAGS.BRANCHES || 0)) !== 0 &&
          !usingPaths &&
          t.tier === 2 &&
          (!mInfo || mInfo.branch === 0) &&
          (!mInfo || mInfo.chimera === 0) &&
          branchOpts.length >= 2
        );
        const fusionMatch = (mFlags & (MODULE_FLAGS.CHIMERAS || 0)) !== 0 && (!mInfo || mInfo.chimera === 0)
          ? this.findAdjacentChimeraPartner(snapshot, t)
          : null;
        const chimeraHint = !fusionMatch && (mFlags & (MODULE_FLAGS.CHIMERAS || 0)) !== 0 && (!mInfo || mInfo.chimera === 0)
          ? this.findAdjacentChimeraHint(snapshot, t)
          : null;

        this.dom.inspModsRow.hidden = !(showVet || showForm || showMods || showSiphon || showBranchChip || showChimeraChip || showAnomalyChip || showBranchBtns || fusionMatch || chimeraHint);

        this.dom.inspChimeraHint.hidden = !chimeraHint;
        if (chimeraHint) {
          this.dom.inspChimeraHint.textContent = chimeraHint;
        }

        this.dom.inspRank.hidden = !showVet;
        if (showVet && mInfo) {
          this.dom.inspRank.textContent = VETERANCY_RANKS[mInfo.rank] || `Rank ${mInfo.rank}`;
        }

        this.dom.inspForms.hidden = !showForm;
        if (showForm && mInfo) {
          this.dom.inspForms.textContent = this.formatFormations(mInfo.formationMask);
        }

        this.dom.inspBranch.hidden = !showBranchChip;
        if (showBranchChip && mInfo) {
          const bObj = branchOpts.find((b) => b.id === mInfo.branch);
          this.dom.inspBranch.textContent = bObj ? bObj.name : `Branch ${mInfo.branch}`;
        }

        this.dom.inspChimera.hidden = !showChimeraChip;
        if (showChimeraChip && mInfo) {
          const cObj = CHIMERAS_CATALOG.find((c) => c.id === mInfo.chimera);
          this.dom.inspChimera.textContent = cObj ? cObj.name : `Chimera ${mInfo.chimera}`;
        }

        this.dom.inspAnomaly.hidden = !showAnomalyChip;
        if (showAnomalyChip && mInfo) {
          const aObj = ANOMALIES_CATALOG.find((a) => a.id === mInfo.anomaly);
          this.dom.inspAnomaly.textContent = aObj ? aObj.name : `Anomaly ${mInfo.anomaly}`;
        }

        this.dom.inspBranches.hidden = !showBranchBtns;
        if (showBranchBtns) {
          const nextCost = def.tiers[2] ? def.tiers[2].cost : 0;
          const branchKey = `${t.kind}:${nextCost}:${branchOpts[0].name}:${branchOpts[1].name}`;
          if (branchKey !== this.renderedBranchKey) {
            this.renderedBranchKey = branchKey;
            const renderBranchBtn = (btn: HTMLButtonElement, opt: { name: string; desc: string }): void => {
              btn.innerHTML = `<strong class="branch-btn-title">${opt.name} (${nextCost}s)</strong><span class="branch-btn-desc">${opt.desc}</span>`;
              btn.title = opt.desc;
            };
            renderBranchBtn(this.dom.btnBranch1, branchOpts[0]);
            renderBranchBtn(this.dom.btnBranch2, branchOpts[1]);
          }
          this.dom.btnBranch1.disabled = snapshot.gold < nextCost;
          this.dom.btnBranch2.disabled = snapshot.gold < nextCost;
        } else {
          this.renderedBranchKey = '';
        }

        if (fusionMatch) {
          this.pendingFusion = {
            c1: t.col,
            r1: t.row,
            c2: fusionMatch.partner.col,
            r2: fusionMatch.partner.row,
            name: fusionMatch.recipe.name,
          };
          this.dom.btnFuse.hidden = false;
          this.dom.btnFuse.textContent = `Fuse -> ${fusionMatch.recipe.name}`;
          this.dom.btnFuse.title = fusionMatch.recipe.desc;
        } else {
          this.pendingFusion = null;
          this.dom.btnFuse.hidden = true;
        }

        this.dom.btnTargeting.hidden = !showTgt;
        if (showTgt && mInfo) {
          this.dom.btnTargeting.textContent = `Target: ${TARGETING_MODES[mInfo.targetingMode] || 'First'}`;
        }

        this.dom.btnSiphon.hidden = !showSiphon;
        if (showSiphon && mInfo) {
          this.dom.btnSiphon.textContent = mInfo.isSiphon ? 'Siphoning' : 'Siphon';
          this.dom.btnSiphon.classList.toggle('is-active', mInfo.isSiphon);
        }

        this.dom.inspSockets.hidden = !showMods;
        if (showMods && mInfo) {
          const s0 = mInfo.mod0 ? this.getModifierName(mInfo.mod0) : '+ Socket';
          const s1 = mInfo.mod1 ? this.getModifierName(mInfo.mod1) : '+ Socket';
          this.dom.btnSocket0.textContent = s0;
          this.dom.btnSocket1.textContent = s1;
          this.dom.btnSocket0.classList.toggle('is-filled', mInfo.mod0 > 0);
          this.dom.btnSocket1.classList.toggle('is-filled', mInfo.mod1 > 0);
          this.dom.btnSocket0.disabled = mInfo.mod0 > 0;
          this.dom.btnSocket1.disabled = mInfo.mod1 > 0;
          const canPick = this.modPickerOpen && (mInfo.mod0 === 0 || mInfo.mod1 === 0);
          this.dom.modPicker.hidden = !canPick;
        } else {
          this.dom.modPicker.hidden = true;
          this.modPickerOpen = false;
        }
      } else {
        this.inspectedPos = null;
        this.modPickerOpen = false;
        this.renderedPathsKey = '';
        this.dom.inspector.hidden = true;
      }
    } else {
      this.dom.inspector.hidden = true;
    }

    // Wave / Act / Boss / Combat transition SFX & Toasts
    if (snapshot.wave > this.lastWave && snapshot.wave > 0) {
      const curMeta = WAVE_METADATA[snapshot.wave - 1] || null;
      const isBossWave = snapshot.wave <= CURATED_WAVES && snapshot.wave % 8 === 0;
      if (this.hornPlayedForWave !== snapshot.wave) {
        this.hornPlayedForWave = snapshot.wave;
        if (isBossWave) this.sfx.playBossHorn();
      }
      if (curMeta && isBossWave) {
        this.showToast('BOSS WARNING', curMeta.name, 'boss', 3200);
      } else if (curMeta && (snapshot.wave === 9 || snapshot.wave === 17 || snapshot.wave === 25)) {
        const actLabel = curMeta.actName || this.getActName(curMeta.act);
        this.showToast(`ACT ${this.getActRoman(curMeta.act)}`, actLabel, 'act', 3000);
      }
    } else if (
      this.lastWave > 0 &&
      snapshot.waveCountdown > 0 &&
      !this.lastCountdownPositive &&
      snapshot.state !== GAME_STATE.DEFEAT &&
      snapshot.state !== GAME_STATE.VICTORY
    ) {
      const nextMeta = WAVE_METADATA[snapshot.wave] || null;
      this.sfx.playWaveClear();
      this.showToast(
        `WAVE ${this.lastWave} HELD`,
        nextMeta ? `Next: ${nextMeta.name}` : 'Prepare the Pass',
        'clear',
        2400
      );
    }

    // Signature per-tower shot foley (rising edge of cdNorm > 0.86)
    const b = snapshot.buf;
    if (b && snapshot.towerCount > 0) {
      const tStride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
      for (let i = 0; i < snapshot.towerCount; i++) {
        const o = snapshot.towersOffset + i * tStride;
        const tid = b[o] | 0;
        const kind = b[o + 3] | 0;
        const cdNorm = b[o + 6];
        const prevCd = this.lastTowerCdNorm.get(tid) || 0;
        if (cdNorm > 0.86 && prevCd <= 0.86 && snapshot.state === GAME_STATE.WAVE_ACTIVE) {
          this.sfx.playTowerShot(kind);
        }
        this.lastTowerCdNorm.set(tid, cdNorm);
      }
      if (this.lastTowerCdNorm.size > snapshot.towerCount + 16) {
        const liveIds = new Set<number>();
        for (let i = 0; i < snapshot.towerCount; i++) liveIds.add(b[snapshot.towersOffset + i * tStride] | 0);
        for (const k of this.lastTowerCdNorm.keys()) {
          if (!liveIds.has(k)) this.lastTowerCdNorm.delete(k);
        }
      }
    }

    // Track fresh VFX bursts (explosions kind 0, chain lightning kind 1)
    if (b && snapshot.vfxCount > 0) {
      const vStride = SNAPSHOT_LAYOUT.VFX_STRIDE;
      for (let i = 0; i < snapshot.vfxCount; i++) {
        const o = snapshot.vfxOffset + i * vStride;
        const vKind = b[o] | 0;
        const ttlNorm = b[o + 6];
        if (ttlNorm > 0.88) {
          if (vKind === 0) this.sfx.playExplosion('slag');
          else if (vKind === 1) this.sfx.playChainLightning();
        }
      }
    }

    // Detect boss vs standard creep deaths
    let bossDied = false;
    if (b) {
      const curBossIds = new Set<number>();
      const cStride = SNAPSHOT_LAYOUT.CREEP_STRIDE;
      for (let i = 0; i < snapshot.creepCount; i++) {
        const o = snapshot.creepsOffset + i * cStride;
        const skills = b[o + 11] | 0;
        if ((skills & CREEP_SKILLS.BOSS) !== 0) {
          curBossIds.add(b[o] | 0);
        }
      }
      if (snapshot.kills > this.lastKills) {
        for (const bid of this.lastBossIds) {
          if (!curBossIds.has(bid)) {
            bossDied = true;
            break;
          }
        }
        this.sfx.playCreepDeath(bossDied);
      }
      this.lastBossIds = curBossIds;
    } else if (snapshot.kills > this.lastKills) {
      this.sfx.playCreepDeath(false);
    }

    this.syncWavePreview(snapshot);

    // Endgame Victory / Defeat modal
    if (snapshot.state === GAME_STATE.VICTORY && this.dom.endgameModal.hidden) {
      if (this.lastState !== GAME_STATE.VICTORY) this.sfx.playVictory();
      this.dom.endgameTitle.textContent = 'Keystone Cairn Defended!';
      this.dom.endgameSummary.textContent = `Cleared all ${CURATED_WAVES} waves • Score ${snapshot.score} • Kills ${snapshot.kills}`;
      this.dom.btnEndless.hidden = false;
      this.dom.endgameModal.hidden = false;
    } else if (snapshot.state === GAME_STATE.DEFEAT && this.dom.endgameModal.hidden) {
      if (this.lastState !== GAME_STATE.DEFEAT) this.sfx.playDefeat();
      this.dom.endgameTitle.textContent = 'Keystone Cairn Breached';
      this.dom.endgameSummary.textContent = `Fell on Wave ${snapshot.wave} • Score ${snapshot.score} • Kills ${snapshot.kills}`;
      this.dom.btnEndless.hidden = true;
      this.dom.endgameModal.hidden = false;
    }

    this.lastWave = snapshot.wave;
    this.lastState = snapshot.state;
    this.lastKills = snapshot.kills;
    this.lastProjCount = snapshot.projCount;
    this.lastCountdownPositive = snapshot.waveCountdown > 0;
  }
}
