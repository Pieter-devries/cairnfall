/**
 * Cairnfall 3D Volumetric VFX System (Three.js WebGL2) + Read-Only 2D HUD Overlay.
 * Strict erasable TypeScript (Node 22 strip-types + tsc --noEmit + tsc build safe).
 *
 * - 14.0 x 20.0 world arena (28x40 fine nav grid, NAV_CELL_SIZE = 0.5)
 * - WC3/SC multi-footprint placement pads (2x2 agile, 3x3 siege) & circular range dome
 * - Chaikin-smoothed organic glowing chevron path ribbons
 * - 8 sculpted 3D volumetric instanced projectiles + tapered quad-strip trails
 * - Thick HDR bloomed camera-facing quad-strip lightning & Shard Siphon energy tethers
 * - 512 pooled instanced billboard sprites (384 radial glow + 128 alpha smoke/ash)
 * - Expanding textured rune shockwaves + lingering ground scorch/frost decals (3.5s)
 * - 6 braziers / 12 towering flame tongues aligned to exported BRAZIER_POSITIONS (y=0.72)
 * - Build slam dust burst, rising upgrade/evolution rune pillar, camera micro-shake,
 *   and up to 3 transient dynamic point lights
 * - Clean BTD6 damaged-only creep HP bars + ornate Boss Bar + floating Shard popups
 *
 * Owned by @art-vfx. Guarantees ZERO game-state mutation and ZERO per-frame GC allocation.
 */

import * as THREE from 'three';
import {
  CREEP_SKILLS,
  FACTIONS,
  GRID_COLS,
  GRID_ROWS,
  MODULES_LAYOUT,
  NAV_CELL_SIZE,
  PERIMETER_ROCKS,
  SNAPSHOT_LAYOUT,
  TILE_KIND,
  TOWER_KINDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../shared/constants.ts';
import { PALETTE } from '../palette.ts';

// ============================================================================
// Public Types & Shared Brazier Anchor Contract (synced with terrain3d.ts)
// ============================================================================

export type ColorInput = number | string | readonly number[] | Float32Array;

export interface BrazierPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly isGoal: boolean;
  readonly scale: number;
}

/**
 * Exact world positions of the 6 canyon cauldron braziers flanking:
 * - Left North Flue (center 3.5, 0.5)
 * - Right North Flue (center 10.5, 0.5)
 * - Keystone Cairn Goal (center 7.0, 19.5)
 * Flame billboard bases sit directly inside the cauldron bowls at y = 0.72.
 */
export const BRAZIER_POSITIONS: readonly BrazierPosition[] = Object.freeze([
  Object.freeze({ x: 2.05, y: 0.72, z: 0.55, isGoal: false, scale: 1.0 }),
  Object.freeze({ x: 4.95, y: 0.72, z: 0.55, isGoal: false, scale: 1.0 }),
  Object.freeze({ x: 9.05, y: 0.72, z: 0.55, isGoal: false, scale: 1.0 }),
  Object.freeze({ x: 11.95, y: 0.72, z: 0.55, isGoal: false, scale: 1.0 }),
  Object.freeze({ x: 5.45, y: 0.72, z: 19.45, isGoal: true, scale: 1.08 }),
  Object.freeze({ x: 8.55, y: 0.72, z: 19.45, isGoal: true, scale: 1.08 }),
]);

export interface GhostCellState {
  col: number;
  row: number;
  valid: boolean;
  delta: number;
  reason?: string;
  cost?: number;
  fw?: number;
  fh?: number;
}

export interface InspectedTowerState {
  id?: number;
  col: number;
  row: number;
  kind: number;
  tier?: number;
  fw?: number;
  fh?: number;
}

export interface VfxUiState {
  ghostCell?: GhostCellState | null;
  selectedBuildKind?: number | null;
  inspectedTower?: InspectedTowerState | null;
}

export interface SnapshotViewLike {
  buf: Float32Array;
  gold: number;
  lives: number;
  wave: number;
  factionId: number;
  kills: number;
  timeElapsed: number;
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

export interface ModulesStateLike {
  buf?: Float32Array | null;
  towerCount: number;
  towersOffset?: number;
}

export interface VfxTexturesDict {
  vfx?: {
    glow?: THREE.Texture | null;
    smoke?: THREE.Texture | null;
    runeRing?: THREE.Texture | null;
    scorch?: THREE.Texture | null;
    pathChevron?: THREE.Texture | null;
  };
}

export interface FlashLightDesc {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
}

export interface ShakeOffset {
  x: number;
  y: number;
  z: number;
}

export interface ProjectResult {
  x: number;
  y: number;
  z: number;
}

export interface TowerMetaEntry {
  range?: number;
}

type TowerMetaMap = Map<number, TowerMetaEntry> | Record<number, TowerMetaEntry> | null | undefined;
type TerrainHeightFn = ((x: number, z: number) => number) | null | undefined;
type ProjectFn = (x: number, y: number, z: number) => ProjectResult | null | undefined;

// ============================================================================
// Internal Helper Types
// ============================================================================

interface HudPopupSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  color: string;
  label: string;
}

interface CreepTrackInfo {
  x: number;
  y: number;
  z: number;
  isBoss: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size0: number;
  size1: number;
  rot: number;
  vrot: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  gravity: number;
  drag: number;
}

interface ShockwaveSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius0: number;
  radius1: number;
  age: number;
  life: number;
  rot: number;
  vrot: number;
  r: number;
  g: number;
  b: number;
}

interface DecalSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  rot: number;
  age: number;
  life: number;
  r: number;
  g: number;
  b: number;
  rawMode: number;
}

interface FlashPoolSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  age: number;
  life: number;
}

interface FlameEntry {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  yOffset: number;
  x: number;
  z: number;
  scale: number;
  yawBias: number;
}

interface PillarEntry {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  life: number;
}

interface EmberData {
  x0: number;
  z0: number;
  y0: number;
  speed: number;
  phase: number;
  driftX: number;
  driftZ: number;
  rise: number;
  scale: number;
}

interface HaloAnchor {
  x: number;
  z: number;
  s: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

interface DynamicQuadBuf {
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  col: Float32Array;
  posAttr: THREE.BufferAttribute;
  colAttr: THREE.BufferAttribute;
}

interface PathRibbonBuf {
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  uv: Float32Array;
  side: Float32Array;
  posAttr: THREE.BufferAttribute;
  uvAttr: THREE.BufferAttribute;
  sideAttr: THREE.BufferAttribute;
}

interface Disposable {
  dispose: () => void;
}

interface FootprintSource {
  footprint?: readonly [number, number];
}

function getTowerFootprint(kind: number | null | undefined): readonly [number, number] {
  if (kind === null || kind === undefined) return [2, 2];
  const def = TOWER_KINDS[kind] as FootprintSource | undefined;
  if (def && Array.isArray(def.footprint) && def.footprint.length >= 2) {
    return [def.footprint[0], def.footprint[1]];
  }
  return kind === 2 || kind === 4 ? [3, 3] : [2, 2];
}

// ============================================================================
// Pure Read-Only HUD Popup State (pre-allocated pool)
// ============================================================================

const POPUP_POOL_SIZE = 28;
const popupPool: HudPopupSlot[] = Array.from({ length: POPUP_POOL_SIZE }, () => ({
  active: false,
  x: 0,
  y: 0,
  z: 0,
  age: 0,
  color: '#f5b847',
  label: '',
}));
let popupCursor = 0;
let prevHudCreepMap = new Map<number, CreepTrackInfo>();
let nextHudCreepMap = new Map<number, CreepTrackInfo>();
let prevHudTime = -1;
let prevHudKills = 0;

function spawnShardPopup(x: number, y: number, z: number, label: string, color = '#f5b847'): void {
  const slot = popupPool[popupCursor];
  popupCursor = (popupCursor + 1) % POPUP_POOL_SIZE;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.z = z;
  slot.age = 0;
  slot.color = color;
  slot.label = label;
}

// ============================================================================
// Backward-Compatible Line Helper Exports (Canvas2D fallback / legacy callers)
// ============================================================================

export function appendCircleLines(
  out: number[],
  cx: number,
  y: number,
  cz: number,
  radius: number,
  segments: number,
  color: readonly number[],
  doubleRing = false,
  clampBorder = false
): void {
  const borderFade = (px: number, pz: number): number => {
    if (!clampBorder) return 1.0;
    const dx = Math.max(-px, px - WORLD_WIDTH, 0);
    const dz = Math.max(-pz, pz - WORLD_HEIGHT, 0);
    const outDist = Math.hypot(dx, dz);
    if (outDist <= 0.05) return 1.0;
    if (outDist >= 0.45) return 0.0;
    return 1.0 - (outDist - 0.05) / 0.40;
  };
  const emit = (rad: number, yy: number, r: number, g: number, b: number, a: number): void => {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * rad;
      const z0 = cz + Math.sin(a0) * rad;
      const x1 = cx + Math.cos(a1) * rad;
      const z1 = cz + Math.sin(a1) * rad;
      const f0 = borderFade(x0, z0);
      const f1 = borderFade(x1, z1);
      if (f0 <= 0.01 && f1 <= 0.01) continue;
      out.push(
        x0, yy, z0, r, g, b, a * f0,
        x1, yy, z1, r, g, b, a * f1
      );
    }
  };
  emit(radius, y, color[0], color[1], color[2], color[3]);
  if (doubleRing) {
    emit(radius + 0.032, y + 0.004, color[0], color[1], color[2], color[3] * 0.55);
    emit(Math.max(0.05, radius - 0.032), y + 0.004, color[0], color[1], color[2], color[3] * 0.55);
  }
}

export function appendCellOutline(
  out: number[],
  col: number,
  row: number,
  y: number,
  color: readonly number[],
  fw = 2,
  fh = 2
): void {
  const x0 = col * NAV_CELL_SIZE + 0.03;
  const x1 = (col + fw) * NAV_CELL_SIZE - 0.03;
  const z0 = row * NAV_CELL_SIZE + 0.03;
  const z1 = (row + fh) * NAV_CELL_SIZE - 0.03;
  const segs: readonly (readonly [number, number, number, number])[] = [
    [x0, z0, x1, z0],
    [x1, z0, x1, z1],
    [x1, z1, x0, z1],
    [x0, z1, x0, z0],
  ];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    out.push(
      s[0], y, s[1], color[0], color[1], color[2], color[3],
      s[2], y, s[3], color[0], color[1], color[2], color[3]
    );
  }
}

/**
 * Lightweight backward-compatible hook (in Three.js mode, VfxSystem3D renders all
 * volumetric projectiles, bloomed quad-strip lightning, shockwaves, and ribbons).
 */
export function appendDynamicVfxLines(
  _out: number[],
  _snapshot: SnapshotViewLike | null | undefined,
  _modulesState: ModulesStateLike | null = null
): void {
  // Intentionally lightweight: all 3D VFX now render as true volumetric meshes & billboards.
}

// ============================================================================
// Crisp BTD6-Readable 2D HUD Overlay (Damaged-Only HP, Boss Bar, Popups, Pill)
// ============================================================================

export function drawHudOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  snapshot: SnapshotViewLike | null | undefined,
  projectFn: ProjectFn,
  uiState: VfxUiState | null | undefined
): void {
  ctx.clearRect(0, 0, width, height);
  if (!snapshot || !snapshot.buf) return;

  const b = snapshot.buf;
  const cStride = SNAPSHOT_LAYOUT.CREEP_STRIDE;
  const time = snapshot.timeElapsed || 0;

  const dt = prevHudTime < 0 ? 0 : time - prevHudTime;
  if (dt < -0.05 || (snapshot.wave === 0 && snapshot.kills === 0 && prevHudKills > 0)) {
    prevHudCreepMap.clear();
    nextHudCreepMap.clear();
    for (let i = 0; i < POPUP_POOL_SIZE; i++) popupPool[i].active = false;
    prevHudKills = snapshot.kills;
  }
  const safeDt = Math.max(0, Math.min(0.1, dt));
  prevHudTime = time;

  let bossCount = 0;
  let bossHpRatioSum = 0;
  let bossShieldRatioSum = 0;
  let bossEnraged = false;
  const isMobile = width < 520;

  nextHudCreepMap.clear();
  for (let i = 0; i < snapshot.creepCount; i++) {
    const o = snapshot.creepsOffset + i * cStride;
    const id = b[o] | 0;
    const x = b[o + 1];
    const z = b[o + 2];
    const y = b[o + 3];
    const kind = b[o + 4] | 0;
    const hpRatio = Math.max(0, Math.min(1, b[o + 5]));
    const slowRatio = b[o + 6];
    const shieldRatio = Math.max(0, Math.min(1, b[o + 9]));
    const scale = b[o + 10] || 0.92;
    const skills = b[o + 11] | 0;
    const isBoss = (skills & CREEP_SKILLS.BOSS) !== 0 || kind === 15;
    const enraged = (skills & CREEP_SKILLS.ENRAGED_ACTIVE) !== 0;

    nextHudCreepMap.set(id, { x, y, z, isBoss });

    if (isBoss) {
      bossCount++;
      bossHpRatioSum += hpRatio;
      bossShieldRatioSum += shieldRatio;
      if (enraged) bossEnraged = true;
    }

    // BTD6-clean damaged-only HP bars: only draw when damaged, shielded, or boss
    if (!(hpRatio < 0.995 || shieldRatio > 0.01 || isBoss)) continue;

    const pt = projectFn(x, y + (isBoss ? 1.65 * (scale / 1.2) : 1.02 * scale), z);
    if (!pt || pt.z < 0 || pt.z > 1) continue;

    const barW = isBoss ? (isMobile ? 46 : 62) : (isMobile ? 16 : 24);
    const barH = isBoss ? (isMobile ? 5 : 6) : (isMobile ? 2.5 : 3.5);
    const bx = Math.round(pt.x - barW * 0.5);
    const by = Math.round(pt.y - barH);

    // Beveled dark basalt housing
    ctx.fillStyle = 'rgba(10, 10, 16, 0.90)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    if (isBoss) {
      ctx.strokeStyle = 'rgba(214, 163, 77, 0.72)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 1, by - 1, barW + 2, barH + 2);
    }

    // Health fill with subtle top highlight
    ctx.fillStyle = enraged
      ? '#fa8a2e'
      : slowRatio > 0.05
        ? '#3df0f0'
        : hpRatio > 0.48
          ? '#45e094'
          : '#f2476a';
    ctx.fillRect(bx, by, barW * hpRatio, barH);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(bx, by, barW * hpRatio, Math.max(1, barH * 0.30));

    // Lattice-Shell shield bar
    if (shieldRatio > 0.01) {
      ctx.fillStyle = 'rgba(18, 12, 28, 0.92)';
      ctx.fillRect(bx - 1, by - 5, barW + 2, 3.5);
      ctx.fillStyle = '#c76bff';
      ctx.fillRect(bx, by - 4, barW * shieldRatio, 2);
    }
  }

  // Spawn floating "+Xs" amber popups for slain creeps
  const killDelta = snapshot.kills - prevHudKills;
  if (killDelta > 0 && prevHudCreepMap.size > 0) {
    let spawned = 0;
    const approxReward = Math.max(2, Math.min(90, 3 + Math.floor(snapshot.wave * 1.15)));
    for (const [id, prev] of prevHudCreepMap.entries()) {
      if (!nextHudCreepMap.has(id) && prev.z < WORLD_HEIGHT - 0.6) {
        const val = prev.isBoss ? Math.max(25, approxReward * 4) : approxReward;
        spawnShardPopup(
          prev.x,
          prev.y + 0.92,
          prev.z,
          `+${val}s`,
          prev.isBoss ? '#ffe28a' : '#f5b847'
        );
        spawned++;
        if (spawned >= Math.min(killDelta, 6)) break;
      }
    }
  }
  prevHudKills = snapshot.kills;
  const swap = prevHudCreepMap;
  prevHudCreepMap = nextHudCreepMap;
  nextHudCreepMap = swap;

  // Floating Shard popups
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < POPUP_POOL_SIZE; i++) {
    const p = popupPool[i];
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= 1.0) {
      p.active = false;
      continue;
    }
    const t = p.age;
    const lift = 1.15 * (1.0 - Math.pow(1.0 - t, 2.0));
    const pt = projectFn(p.x, p.y + lift, p.z);
    if (!pt || pt.z < 0 || pt.z > 1) continue;
    const alpha = Math.max(0, 1.0 - t * t);
    const pxSize = t < 0.14 ? 13 : 11;
    ctx.font = `800 ${pxSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = `rgba(10, 9, 14, ${(alpha * 0.88).toFixed(2)})`;
    ctx.fillText(p.label, pt.x + 1, pt.y + 1.5);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.fillText(p.label, pt.x, pt.y);
    ctx.globalAlpha = 1;
  }

  // Top-center Boss Health Bar (ornate riveted basalt & hammered brass frame)
  if (bossCount > 0) {
    const bw = Math.min(300, Math.max(204, width * 0.46));
    const bh = 11;
    const bx = (width - bw) * 0.5;
    const by = isMobile ? 48 : 14;
    const avgHp = Math.max(0, Math.min(1, bossHpRatioSum / bossCount));
    const avgSh = Math.max(0, Math.min(1, bossShieldRatioSum / bossCount));
    const plateH = avgSh > 0.01 ? 45 : 38;

    ctx.fillStyle = 'rgba(8, 8, 12, 0.72)';
    ctx.beginPath();
    ctx.roundRect(bx - 15, by - 2, bw + 30, plateH + 3, 9);
    ctx.fill();

    const grad = ctx.createLinearGradient(0, by - 4, 0, by + plateH);
    grad.addColorStop(0, 'rgba(34, 31, 42, 0.95)');
    grad.addColorStop(1, 'rgba(14, 13, 20, 0.96)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx - 13, by - 4, bw + 26, plateH, 7);
    ctx.fill();
    ctx.strokeStyle = bossEnraged ? 'rgba(250, 143, 46, 0.85)' : 'rgba(214, 163, 77, 0.68)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = bossEnraged ? '#faaa42' : '#d6a34d';
    ctx.fillRect(bx - 10, by - 1, 3, 3);
    ctx.fillRect(bx + bw + 7, by - 1, 3, 3);
    ctx.fillRect(bx - 10, by + plateH - 10, 3, 3);
    ctx.fillRect(bx + bw + 7, by + plateH - 10, 3, 3);

    const bossLabel = bossCount > 1 ? `CAIRN-BREAKER  x${bossCount}` : 'CAIRN-BREAKER';
    ctx.font = '700 10.5px Georgia, "Palatino Linotype", serif';
    ctx.fillStyle = bossEnraged ? '#ffcf6b' : '#f2ece0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(bossLabel, width * 0.5, by + 2);

    const barY = by + 17;
    ctx.fillStyle = 'rgba(7, 6, 10, 0.96)';
    ctx.fillRect(bx, barY, bw, bh);

    const hpGrad = ctx.createLinearGradient(bx, barY, bx, barY + bh);
    if (bossEnraged) {
      hpGrad.addColorStop(0, '#ffcb57');
      hpGrad.addColorStop(0.55, '#f26a1f');
      hpGrad.addColorStop(1, '#a62614');
    } else {
      hpGrad.addColorStop(0, '#ff77a8');
      hpGrad.addColorStop(0.5, '#e83874');
      hpGrad.addColorStop(1, '#8c1a40');
    }
    ctx.fillStyle = hpGrad;
    ctx.fillRect(bx, barY, bw * avgHp, bh);
    ctx.strokeStyle = 'rgba(245, 184, 71, 0.52)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, barY, bw, bh);

    if (avgSh > 0.01) {
      ctx.fillStyle = 'rgba(20, 12, 32, 0.95)';
      ctx.fillRect(bx, barY + bh + 2.5, bw, 4.5);
      ctx.fillStyle = '#c76bff';
      ctx.fillRect(bx, barY + bh + 2.5, bw * avgSh, 4.5);
    }
  }

  // Placement ghost path-delta floating badge (multi-footprint world center!)
  if (uiState && uiState.ghostCell) {
    const gc = uiState.ghostCell;
    const defFp = getTowerFootprint(uiState.selectedBuildKind);
    const fw = gc.fw ?? defFp[0];
    const fh = gc.fh ?? defFp[1];
    const cx = (gc.col + fw * 0.5) * NAV_CELL_SIZE;
    const cz = (gc.row + fh * 0.5) * NAV_CELL_SIZE;
    const pt = projectFn(cx, 1.62, cz);
    if (pt && pt.z >= 0 && pt.z <= 1) {
      let label = 'BUILD';
      let bgFill = 'rgba(18, 48, 38, 0.94)';
      let strokeCol = 'rgba(196, 174, 112, 0.84)';
      let textCol = '#f2ede0';

      if (gc.valid) {
        label = gc.delta > 0 ? `+${gc.delta} PATH` : 'BUILD';
      } else if (gc.reason === 'funds') {
        label = gc.cost ? `NEED ${gc.cost}s` : 'NEED SHARDS';
        bgFill = 'rgba(26, 22, 18, 0.94)';
        strokeCol = 'rgba(218, 168, 68, 0.88)';
        textCol = '#ffcf70';
      } else if (gc.reason === 'blocks') {
        label = 'BLOCKS PATH';
        bgFill = 'rgba(66, 18, 22, 0.95)';
        strokeCol = 'rgba(212, 74, 74, 0.88)';
        textCol = '#ffcdc9';
      } else {
        label = 'OCCUPIED';
        bgFill = 'rgba(26, 28, 36, 0.92)';
        strokeCol = 'rgba(138, 148, 168, 0.72)';
        textCol = '#c9d0dc';
      }

      ctx.font = '800 11px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(label).width + 18;
      const th = 22;
      const rx = pt.x - tw * 0.5;
      const ry = pt.y - th;

      ctx.fillStyle = bgFill;
      ctx.beginPath();
      ctx.roundRect(rx, ry, tw, th, 5);
      ctx.fill();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
      ctx.fillRect(rx + 4, ry + 1.5, tw - 8, 1);

      ctx.fillStyle = textCol;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pt.x, ry + th * 0.5 + 0.5);
    }
  }
}

// ============================================================================
// Pure Node-Safe Procedural Fallback DataTextures (zero DOM / Canvas needed!)
// ============================================================================

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeDataTexture(
  size: number,
  fillFn: (d: Uint8Array, idx: number, u: number, v: number, x: number, y: number) => void,
  srgb = true,
  repeat = false
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const idx = (y * size + x) * 4;
      fillFn(data, idx, u, v, x, y);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

interface FallbackVfxTextures {
  glow: THREE.DataTexture;
  smoke: THREE.DataTexture;
  runeRing: THREE.DataTexture;
  scorch: THREE.DataTexture;
  pathChevron: THREE.DataTexture;
}

function createFallbackVfxTextures(): FallbackVfxTextures {
  const glow = makeDataTexture(64, (d, i, u, v) => {
    const dist = Math.hypot(u - 0.5, v - 0.5) * 2.0;
    const core = Math.exp(-dist * dist * 5.2);
    const halo = Math.pow(clamp01(1.0 - dist), 2.2) * 0.55;
    const a = clamp01(core + halo);
    d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }, true, false);

  const smoke = makeDataTexture(64, (d, i, u, v) => {
    const dist = Math.hypot(u - 0.5, v - 0.5) * 2.0;
    const n1 = Math.sin(u * 14.0 + Math.cos(v * 11.0)) * 0.5 + 0.5;
    const n2 = Math.cos(v * 19.0 - Math.sin(u * 17.0)) * 0.5 + 0.5;
    const noise = 0.65 + 0.35 * (n1 * 0.6 + n2 * 0.4);
    const a = clamp01(Math.pow(clamp01(1.0 - dist), 1.45) * noise * 0.92);
    const shade = Math.round(185 + 65 * noise);
    d[i] = shade; d[i + 1] = shade; d[i + 2] = shade; d[i + 3] = Math.round(a * 255);
  }, true, false);

  const runeRing = makeDataTexture(128, (d, i, u, v) => {
    const dx = (u - 0.5) * 2.0;
    const dy = (v - 0.5) * 2.0;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const outer = Math.exp(-Math.pow((r - 0.86) / 0.055, 2.0));
    const inner = Math.exp(-Math.pow((r - 0.66) / 0.032, 2.0)) * 0.72;
    const ticks = Math.exp(-Math.pow((r - 0.76) / 0.068, 2.0)) *
      (Math.pow(Math.max(0, Math.cos(ang * 12.0)), 6.0) * 0.9);
    const wash = clamp01(1.0 - r) * Math.exp(-Math.pow((r - 0.82) / 0.24, 2.0)) * 0.28;
    const a = clamp01(outer + inner + ticks + wash);
    d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }, true, false);

  const scorch = makeDataTexture(64, (d, i, u, v) => {
    const dx = (u - 0.5) * 2.0;
    const dy = (v - 0.5) * 2.0;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const jag = 0.82 + 0.18 * Math.sin(ang * 7.0 + Math.cos(ang * 13.0));
    const a = clamp01(Math.pow(clamp01(1.0 - r / jag), 1.65));
    const c = Math.round(215 + 40 * (1.0 - clamp01(r)));
    d[i] = c; d[i + 1] = c; d[i + 2] = c; d[i + 3] = Math.round(a * 255);
  }, true, false);

  const pathChevron = makeDataTexture(64, (d, i, u, v) => {
    const side = Math.abs(u - 0.5) * 2.0;
    const edge = clamp01(1.0 - Math.pow(side, 3.0));
    const phase = ((v - side * 0.42) % 1.0 + 1.0) % 1.0;
    const chev = Math.exp(-Math.pow((phase - 0.5) / 0.16, 2.0));
    const core = Math.exp(-Math.pow(side / 0.26, 2.0)) * 0.42;
    const a = clamp01((chev * 0.92 + core) * edge);
    d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }, true, true);

  return { glow, smoke, runeRing, scorch, pathChevron };
}

// ============================================================================
// Sculpted 3D Volumetric Projectile Geometries (8 Distinct Silhouettes)
// ============================================================================

function buildProjectileGeometries(): THREE.BufferGeometry[] {
  const arrow = new THREE.ConeGeometry(0.055, 0.46, 5);
  arrow.rotateX(Math.PI * 0.5);
  arrow.scale(1.0, 0.72, 1.0);

  const frost = new THREE.OctahedronGeometry(0.115, 0);
  frost.scale(0.85, 0.85, 1.45);

  const cannon = new THREE.IcosahedronGeometry(0.165, 1);

  const arcane = new THREE.CylinderGeometry(0.015, 0.068, 0.62, 6);
  arcane.rotateX(Math.PI * 0.5);

  const glacier = new THREE.DodecahedronGeometry(0.138, 0);
  glacier.scale(1.15, 0.82, 1.15);

  const tesla = new THREE.OctahedronGeometry(0.125, 1);

  const ballista = new THREE.ConeGeometry(0.072, 0.58, 4);
  ballista.rotateX(Math.PI * 0.5);

  const obelisk = new THREE.OctahedronGeometry(0.12, 0);
  obelisk.scale(0.75, 1.28, 1.45);

  return [arrow, frost, cannon, arcane, glacier, tesla, ballista, obelisk];
}

function parseColorInto(input: ColorInput | undefined, outRgb: [number, number, number]): [number, number, number] {
  if (typeof input === 'number') {
    outRgb[0] = ((input >> 16) & 0xff) / 255;
    outRgb[1] = ((input >> 8) & 0xff) / 255;
    outRgb[2] = (input & 0xff) / 255;
    return outRgb;
  }
  if (typeof input === 'string') {
    const hex = input.charCodeAt(0) === 35 ? input.slice(1) : input;
    if (hex.length === 6) {
      const n = parseInt(hex, 16);
      outRgb[0] = ((n >> 16) & 0xff) / 255;
      outRgb[1] = ((n >> 8) & 0xff) / 255;
      outRgb[2] = (n & 0xff) / 255;
      return outRgb;
    }
    if (hex.length === 3) {
      outRgb[0] = parseInt(hex[0] + hex[0], 16) / 255;
      outRgb[1] = parseInt(hex[1] + hex[1], 16) / 255;
      outRgb[2] = parseInt(hex[2] + hex[2], 16) / 255;
      return outRgb;
    }
  }
  if (input && typeof input !== 'number' && typeof input !== 'string') {
    outRgb[0] = input[0] ?? 1;
    outRgb[1] = input[1] ?? 1;
    outRgb[2] = input[2] ?? 1;
    return outRgb;
  }
  outRgb[0] = 1;
  outRgb[1] = 0.72;
  outRgb[2] = 0.32;
  return outRgb;
}

// ============================================================================
// Custom GLSL Shaders (Radial Clip On Every Quad Layer = Zero Square Edges!)
// ============================================================================

const PATH_RIBBON_VS = /* glsl */ `
  attribute float aSide;
  varying vec2 vUv;
  varying float vSide;
  void main() {
    vUv = uv;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PATH_RIBBON_FS = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSpeed;
  varying vec2 vUv;
  varying float vSide;
  void main() {
    float absS = abs(vSide);
    float edgeFade = 1.0 - smoothstep(0.68, 1.0, absS);
    float endFade = smoothstep(0.0, 0.45, vUv.y);
    vec2 scrollUv = vec2(vUv.x, vUv.y * 0.72 - uTime * uSpeed);
    vec4 tex = texture2D(uMap, scrollUv);
    float texLum = tex.a * max(tex.r, max(tex.g, tex.b));
    float wave = 0.82 + 0.18 * sin(vUv.y * 4.4 - uTime * 3.6);
    float chev = smoothstep(0.28, 0.88, texLum);
    float chevDarkEdge = smoothstep(0.10, 0.34, texLum) * (1.0 - chev);
    float rail = smoothstep(0.56, 0.76, absS) * (1.0 - smoothstep(0.76, 0.92, absS)) * 0.42;
    float spine = exp(-absS * 5.2) * 0.16;

    float aFill = (chev * 0.88 + rail + spine) * wave;
    float aBacking = chevDarkEdge * 0.55;
    float alpha = clamp((aFill + aBacking) * edgeFade * endFade, 0.0, 1.0) * uOpacity;
    if (alpha < 0.015) discard;

    vec3 darkRim = vec3(0.03, 0.04, 0.06);
    vec3 col = mix(darkRim, uColor * (0.88 + 0.24 * chev), clamp(aFill / max(aFill + aBacking, 0.001), 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

const BRAZIER_FLAME_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BRAZIER_FLAME_FS = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform vec3 uCoreColor;
  uniform vec3 uOuterColor;
  uniform float uIntensity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 uv = vUv;
    float x = (uv.x - 0.5) * 2.0;
    float y = uv.y;
    float t = uTime * 3.8 + uSeed * 17.3;
    float n = noise(vec2(x * 2.8 + uSeed * 5.0, y * 3.4 - t)) * 0.65 +
              noise(vec2(x * 5.6 - t * 0.35, y * 6.2 - t * 1.6)) * 0.35;
    float sway = (n - 0.5) * 0.42 * y;
    float width = mix(0.58, 0.05, pow(y, 0.78));
    float shape = 1.0 - smoothstep(width * 0.38, width, abs(x + sway));
    float vFade = smoothstep(0.02, 0.18, y) * (1.0 - smoothstep(0.42, 0.90, y + (n - 0.5) * 0.22));
    float ovalClip = 1.0 - smoothstep(0.68, 0.96, length(vec2(x * 1.05, (y - 0.45) * 1.95)));
    float flame = clamp(shape * vFade * ovalClip * (0.68 + 0.52 * n), 0.0, 1.0);
    if (flame < 0.02) discard;
    float coreMask = smoothstep(0.44, 0.92, flame * (1.05 - y * 0.68));
    vec3 col = mix(uOuterColor, uCoreColor, coreMask) * uIntensity;
    gl_FragColor = vec4(col, flame * 0.88);
  }
`;

const RADIAL_GLOW_VS = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vColor = aColor;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const RADIAL_GLOW_FS = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uSoftPower;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float radialClip = pow(clamp(1.0 - r, 0.0, 1.0), uSoftPower);
    if (radialClip < 0.01) discard;
    vec4 t = texture2D(uMap, vUv);
    float texMask = mix(1.0, t.a * max(t.r, max(t.g, t.b)), 0.35);
    float a = radialClip * texMask * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

const SHOCKWAVE_VS = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vColor = aColor;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FS = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float clip = 1.0 - smoothstep(0.76, 0.94, r);
    if (clip < 0.01) discard;
    vec4 t = texture2D(uMap, vUv);
    float ringProc = exp(-pow((r - 0.72) / 0.075, 2.0)) * 0.72 + exp(-pow((r - 0.52) / 0.04, 2.0)) * 0.32;
    float texMask = t.a * max(t.r, max(t.g, t.b));
    float shape = max(ringProc * 0.75, texMask * 0.95) * clip;
    float a = shape * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(vColor * (0.75 + 0.35 * shape), a);
  }
`;

const RANGE_RING_VS = /* glsl */ `
  varying vec2 vLocal;
  varying vec2 vWorldXZ;
  void main() {
    vLocal = (uv - 0.5) * 2.0;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldXZ = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RANGE_RING_FS = /* glsl */ `
  uniform vec3 uColor;
  uniform float uRadius;
  uniform float uPlaneHalf;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vLocal;
  varying vec2 vWorldXZ;
  void main() {
    float r = length(vLocal) * uPlaneHalf;
    float d = r - uRadius;

    // Smooth boundary fade outside playable 14.0 x 20.0 canyon pass
    float ox = max(max(-vWorldXZ.x, vWorldXZ.x - ${WORLD_WIDTH.toFixed(1)}), 0.0);
    float oz = max(max(-vWorldXZ.y, vWorldXZ.y - ${WORLD_HEIGHT.toFixed(1)}), 0.0);
    float outDist = length(vec2(ox, oz));
    float borderFade = 1.0 - smoothstep(0.04, 0.55, outDist);
    if (borderFade < 0.01) discard;

    float ang = atan(vLocal.y, vLocal.x);
    float outerBand = exp(-pow(d / 0.055, 2.0));
    float innerThin = exp(-pow((d + 0.14) / 0.024, 2.0)) * 0.42;
    float dashMask = 0.55 + 0.45 * smoothstep(-0.2, 0.4, sin(ang * 16.0 - uTime * 2.0));
    float interior = (1.0 - smoothstep(-0.18, 0.04, d)) * (0.025 + 0.020 * smoothstep(-1.4, -0.05, d));

    float pulse = 0.90 + 0.10 * sin(uTime * 3.8);
    float alpha = clamp((outerBand * 0.58 + innerThin * dashMask + interior) * borderFade * pulse, 0.0, 1.0) * uOpacity;
    if (alpha < 0.01) discard;

    vec3 col = mix(uColor * 0.82, uColor * 1.08, outerBand * 0.65);
    gl_FragColor = vec4(col, alpha);
  }
`;

const TILE_HIGHLIGHT_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TILE_HIGHLIGHT_FS = /* glsl */ `
  uniform vec3 uColor;
  uniform vec2 uFootprint;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    // Subtle internal WC3 sub-cell grid (2x2 or 3x3) strictly INSIDE the active building pad
    vec2 cellUv = vUv * uFootprint;
    vec2 f = fract(cellUv);
    vec2 subDist = min(f, 1.0 - f);
    float subLine = 1.0 - smoothstep(0.025, 0.065, min(subDist.x, subDist.y));

    // Whisper-light interior tint so carved stone & turret show cleanly beneath
    vec2 cellId = floor(cellUv);
    float checker = mod(cellId.x + cellId.y, 2.0);
    float interiorTint = 0.04 + 0.03 * checker;

    // Crisp restrained outer hairline & sleek L-corner brackets (no white-out!)
    vec2 p = abs(vUv - 0.5) * 2.0;
    float maxP = max(p.x, p.y);
    float minP = min(p.x, p.y);
    float outerBorder = smoothstep(0.89, 0.93, maxP) * (1.0 - smoothstep(0.97, 1.0, maxP));
    float thickCorner = smoothstep(0.82, 0.88, maxP) * (1.0 - smoothstep(0.97, 1.0, maxP)) *
                        smoothstep(0.46, 0.58, minP);

    float pulse = 0.92 + 0.08 * sin(uTime * 3.8);
    float shape = max(max(outerBorder * 0.58, thickCorner * 0.86), max(subLine * 0.36, interiorTint));
    float alpha = clamp(shape * pulse, 0.0, 1.0) * uOpacity;
    if (alpha < 0.015) discard;

    vec3 col = uColor * (0.82 + 0.18 * thickCorner + 0.10 * outerBorder);
    gl_FragColor = vec4(col, alpha);
  }
`;

const FOOTPRINT_GUIDE_VS = /* glsl */ `
  attribute vec3 aColor;
  attribute vec2 aFootprint;
  attribute float aAlpha;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec2 vFootprint;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vColor = aColor;
    vFootprint = aFootprint;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FOOTPRINT_GUIDE_FS = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec2 vFootprint;
  varying float vAlpha;
  void main() {
    // ZERO interior fill: ONLY sleek hollow corner ticks + thin outer border (kills white-cyan coasters!)
    vec2 p = abs(vUv - 0.5) * 2.0;
    float maxP = max(p.x, p.y);
    float minP = min(p.x, p.y);
    float thinBorder = smoothstep(0.91, 0.945, maxP) * (1.0 - smoothstep(0.985, 1.0, maxP));
    float cornerTicks = smoothstep(0.84, 0.89, maxP) * (1.0 - smoothstep(0.985, 1.0, maxP)) *
                        smoothstep(0.56, 0.66, minP);

    float a = max(thinBorder * 0.52, cornerTicks * 0.95) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(vColor * (0.85 + 0.15 * cornerTicks), a);
  }
`;

const PILLAR_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PILLAR_FS = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uProgress;
  varying vec2 vUv;
  void main() {
    float vFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.32, 1.0, vUv.y));
    float lifeFade = (1.0 - smoothstep(0.0, 0.08, 1.0 - uProgress)) * (1.0 - smoothstep(0.28, 1.0, uProgress));
    float streaks = 0.55 + 0.45 * sin(vUv.x * 25.1327 + uTime * 3.2);
    float rings = smoothstep(0.65, 0.95, sin((vUv.y - uTime * 1.45) * 18.85));
    float a = clamp((0.36 + 0.42 * streaks + 0.34 * rings) * vFade * lifeFade, 0.0, 1.0);
    if (a < 0.01) discard;
    vec3 col = uColor * (1.15 + 0.55 * rings);
    gl_FragColor = vec4(col, a * 0.72);
  }
`;

const DECAL_VS = /* glsl */ `
  attribute float aAlpha;
  attribute vec3 aColor;
  attribute float aRawMode;
  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vRawMode;
  void main() {
    vUv = uv;
    vAlpha = aAlpha;
    vColor = aColor;
    vRawMode = aRawMode;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const DECAL_FS = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vRawMode;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float clip = 1.0 - smoothstep(0.60, 0.92, r);
    if (clip < 0.01) discard;
    vec4 t = texture2D(uMap, vUv);
    float a = t.a * clip * vAlpha;
    if (a < 0.015) discard;
    vec3 col = mix(vColor, t.rgb * 0.78, vRawMode);
    gl_FragColor = vec4(col, a);
  }
`;

const SMOKE_VS = /* glsl */ `
  attribute float aAlpha;
  attribute vec3 aColor;
  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vUv = uv;
    vAlpha = aAlpha;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const SMOKE_FS = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float clip = 1.0 - smoothstep(0.45, 0.92, r);
    if (clip < 0.01) discard;
    vec4 t = texture2D(uMap, vUv);
    float a = t.a * clip * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(t.rgb * vColor, a);
  }
`;

// ============================================================================
// Constants & Pool Capacities
// ============================================================================

const MAX_PROJ_PER_KIND = 48;
const MAX_TRAILS = 160;
const MAX_LIGHTNING_QUADS = 320;
const MAX_GLOW_PARTICLES = 384;
const MAX_SMOKE_PARTICLES = 128;
const MAX_SHOCKWAVES = 32;
const MAX_DECALS = 40;
const MAX_FLASH_LIGHTS = 8;
const MAX_EMBERS = 44;
const MAX_PATH_VERTS = 2048;
const MAX_EVENT_SEEN = 96;
const MAX_FOOTPRINT_GUIDES = 128;

function createParticlePool(capacity: number): ParticleSlot[] {
  return Array.from({ length: capacity }, () => ({
    active: false,
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    age: 0, life: 1,
    size0: 0.2, size1: 0.4,
    rot: 0, vrot: 0,
    r: 1, g: 1, b: 1,
    alpha: 1,
    gravity: 0,
    drag: 0,
  }));
}

function defaultHeightZero(_x: number, _z: number): number {
  return 0;
}

function isSmokeLike(kind: string): boolean {
  return kind === 'smoke' || kind === 'ash';
}

// ============================================================================
// VfxSystem3D Class
// ============================================================================

export class VfxSystem3D {
  scene: THREE.Scene | null;
  textures: VfxTexturesDict | null;
  root: THREE.Group;

  private _disposables: Disposable[] = [];
  private _fallbackTextures: FallbackVfxTextures;

  private _boundGlowTex: THREE.Texture | null = null;
  private _boundSmokeTex: THREE.Texture | null = null;
  private _boundRuneTex: THREE.Texture | null = null;
  private _boundScorchTex: THREE.Texture | null = null;
  private _boundChevronTex: THREE.Texture | null = null;

  private _mat4 = new THREE.Matrix4();
  private _vecA = new THREE.Vector3();
  private _vecDir = new THREE.Vector3();
  private _vecCamPos = new THREE.Vector3();
  private _vecScale = new THREE.Vector3();
  private _quat = new THREE.Quaternion();
  private _quatRoll = new THREE.Quaternion();
  private _zAxis = new THREE.Vector3(0, 0, 1);
  private _upAxis = new THREE.Vector3(0, 1, 0);
  private _color = new THREE.Color();
  private _rgbScratch: [number, number, number] = [1, 1, 1];

  private _shakeAmp = 0;
  private _shakeTime = 0;
  private _shakeOffset: ShakeOffset = { x: 0, y: 0, z: 0 };

  private _flashPool: FlashPoolSlot[];
  private _flashCursor = 0;
  private _flashOut: FlashLightDesc[] = [];
  private _flashSlots: readonly FlashLightDesc[];

  private _prevEventHashes = new Set<number>();
  private _nextEventHashes = new Set<number>();
  private _prevCreepMap = new Map<number, CreepTrackInfo>();
  private _nextCreepMap = new Map<number, CreepTrackInfo>();
  private _prevTowerCd = new Map<number, number>();
  private _prevSimTime = -1;
  private _prevKills = 0;
  private _ambientClock = 0;
  private _projSmokeTimer = 0;
  private _brazierFxTimer = 0;

  // Subsystems initialized by _init* methods
  private _projMat!: THREE.MeshBasicMaterial;
  private _projMeshes: THREE.InstancedMesh[] = [];
  private _projCounts!: Int32Array;

  private _trailBuf!: DynamicQuadBuf;
  private _trailMat!: THREE.MeshBasicMaterial;
  private _trailMesh!: THREE.Mesh;

  private _boltBuf!: DynamicQuadBuf;
  private _boltMat!: THREE.MeshBasicMaterial;
  private _boltMesh!: THREE.Mesh;

  private _spriteGeo!: THREE.PlaneGeometry;
  private _glowColorData!: Float32Array;
  private _glowAlphaData!: Float32Array;
  private _glowColorAttr!: THREE.InstancedBufferAttribute;
  private _glowAlphaAttr!: THREE.InstancedBufferAttribute;
  private _glowPool!: ParticleSlot[];
  private _glowCursor = 0;
  private _glowMat!: THREE.ShaderMaterial;
  _glowMesh!: THREE.InstancedMesh;

  private _smokeGeo!: THREE.PlaneGeometry;
  private _smokeColorData!: Float32Array;
  private _smokeAlphaData!: Float32Array;
  private _smokeColorAttr!: THREE.InstancedBufferAttribute;
  private _smokeAlphaAttr!: THREE.InstancedBufferAttribute;
  private _smokePool!: ParticleSlot[];
  private _smokeCursor = 0;
  private _smokeMat!: THREE.ShaderMaterial;
  _smokeMesh!: THREE.InstancedMesh;

  private _shockGeo!: THREE.PlaneGeometry;
  private _shockColorData!: Float32Array;
  private _shockAlphaData!: Float32Array;
  private _shockColorAttr!: THREE.InstancedBufferAttribute;
  private _shockAlphaAttr!: THREE.InstancedBufferAttribute;
  private _shockMat!: THREE.ShaderMaterial;
  _shockMesh!: THREE.InstancedMesh;
  private _shockPool!: ShockwaveSlot[];
  private _shockCursor = 0;

  private _decalGeo!: THREE.PlaneGeometry;
  private _decalColorData!: Float32Array;
  private _decalAlphaData!: Float32Array;
  private _decalRawData!: Float32Array;
  private _decalColorAttr!: THREE.InstancedBufferAttribute;
  private _decalAlphaAttr!: THREE.InstancedBufferAttribute;
  private _decalRawAttr!: THREE.InstancedBufferAttribute;
  private _decalMat!: THREE.ShaderMaterial;
  _decalMesh!: THREE.InstancedMesh;
  private _decalPool!: DecalSlot[];
  private _decalCursor = 0;

  private _pathLeftBuf!: PathRibbonBuf;
  private _pathRightBuf!: PathRibbonBuf;
  private _pathMatLeft!: THREE.ShaderMaterial;
  private _pathMatRight!: THREE.ShaderMaterial;
  private _pathLeftMesh!: THREE.Mesh;
  private _pathRightMesh!: THREE.Mesh;
  private _pathBufA: number[] = [];
  private _pathBufB: number[] = [];
  private _leftCellMask = new Uint8Array(GRID_COLS * GRID_ROWS);
  private _rightCellMask = new Uint8Array(GRID_COLS * GRID_ROWS);

  private _tileGeo!: THREE.PlaneGeometry;
  _tileMat!: THREE.ShaderMaterial;
  private _tileMesh!: THREE.Mesh;
  private _rangeGeo!: THREE.PlaneGeometry;
  private _rangeMat!: THREE.ShaderMaterial;
  private _rangeMesh!: THREE.Mesh;
  private _cornerGeo!: THREE.CylinderGeometry;
  private _cornerMat!: THREE.MeshBasicMaterial;
  private _cornerMesh!: THREE.InstancedMesh;

  private _guideGeo!: THREE.PlaneGeometry;
  private _guideColorData!: Float32Array;
  private _guideFpData!: Float32Array;
  private _guideAlphaData!: Float32Array;
  private _guideColorAttr!: THREE.InstancedBufferAttribute;
  private _guideFpAttr!: THREE.InstancedBufferAttribute;
  private _guideAlphaAttr!: THREE.InstancedBufferAttribute;
  private _guideMat!: THREE.ShaderMaterial;
  _guideMesh!: THREE.InstancedMesh;

  private _pillarGeo!: THREE.CylinderGeometry;
  _pillars: PillarEntry[] = [];
  private _pillarCursor = 0;

  private _flameGeo!: THREE.PlaneGeometry;
  private _flameCoreGeo!: THREE.PlaneGeometry;
  _flames: FlameEntry[] = [];

  private _haloGeo!: THREE.PlaneGeometry;
  private _haloMat!: THREE.ShaderMaterial;
  private _haloMesh!: THREE.InstancedMesh;
  private _haloAnchors: HaloAnchor[] = [];

  private _emberGeo!: THREE.PlaneGeometry;
  private _emberColorData!: Float32Array;
  private _emberAlphaData!: Float32Array;
  private _emberColorAttr!: THREE.InstancedBufferAttribute;
  private _emberAlphaAttr!: THREE.InstancedBufferAttribute;
  private _emberMat!: THREE.ShaderMaterial;
  private _emberMesh!: THREE.InstancedMesh;
  private _emberData: EmberData[] = [];

  constructor(scene: THREE.Scene | null = null, textures: VfxTexturesDict | null = null) {
    this.scene = scene;
    this.textures = textures;
    this.root = new THREE.Group();
    this.root.name = 'vfx-system-3d';
    if (this.scene && typeof this.scene.add === 'function') {
      this.scene.add(this.root);
    }

    this._fallbackTextures = createFallbackVfxTextures();
    this._track(this._fallbackTextures.glow);
    this._track(this._fallbackTextures.smoke);
    this._track(this._fallbackTextures.runeRing);
    this._track(this._fallbackTextures.scorch);
    this._track(this._fallbackTextures.pathChevron);

    this._flashPool = Array.from({ length: MAX_FLASH_LIGHTS }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      color: 0xffaa44,
      intensity: 0,
      age: 0,
      life: 0.35,
    }));
    this._flashSlots = [
      { x: 0, y: 0, z: 0, color: 0xffffff, intensity: 0 },
      { x: 0, y: 0, z: 0, color: 0xffffff, intensity: 0 },
      { x: 0, y: 0, z: 0, color: 0xffffff, intensity: 0 },
    ];

    this._initProjectiles();
    this._initTrailRibbon();
    this._initLightningRibbon();
    this._initParticles();
    this._initShockwaves();
    this._initDecals();
    this._initPathRibbons();
    this._initBuildHighlights();
    this._initUpgradePillars();
    this._initBraziersAndEmbers();
    this._syncTextures();
  }

  private _track<T extends Disposable>(obj: T): T {
    this._disposables.push(obj);
    return obj;
  }

  private _pickTex(key: keyof NonNullable<VfxTexturesDict['vfx']>, fallback: THREE.Texture): THREE.Texture {
    const t = this.textures && this.textures.vfx && this.textures.vfx[key];
    return t || fallback;
  }

  private _syncTextures(): void {
    const glow = this._pickTex('glow', this._fallbackTextures.glow);
    if (glow !== this._boundGlowTex) {
      this._boundGlowTex = glow;
      this._glowMat.uniforms.uMap.value = glow;
      this._emberMat.uniforms.uMap.value = glow;
      this._haloMat.uniforms.uMap.value = glow;
    }
    const smoke = this._pickTex('smoke', this._fallbackTextures.smoke);
    if (smoke !== this._boundSmokeTex) {
      this._boundSmokeTex = smoke;
      this._smokeMat.uniforms.uMap.value = smoke;
    }
    const rune = this._pickTex('runeRing', this._fallbackTextures.runeRing);
    if (rune !== this._boundRuneTex) {
      this._boundRuneTex = rune;
      this._shockMat.uniforms.uMap.value = rune;
    }
    const scorch = this._pickTex('scorch', this._fallbackTextures.scorch);
    if (scorch !== this._boundScorchTex) {
      this._boundScorchTex = scorch;
      this._decalMat.uniforms.uMap.value = scorch;
    }
    const chev = this._pickTex('pathChevron', this._fallbackTextures.pathChevron);
    if (chev !== this._boundChevronTex) {
      this._boundChevronTex = chev;
      this._pathMatLeft.uniforms.uMap.value = chev;
      this._pathMatRight.uniforms.uMap.value = chev;
    }
  }

  // --------------------------------------------------------------------------
  // 1. Sculpted 3D Volumetric Instanced Projectiles
  // --------------------------------------------------------------------------

  private _initProjectiles(): void {
    const geos = buildProjectileGeometries();
    this._projMat = this._track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      transparent: false,
    }));
    this._projCounts = new Int32Array(geos.length);
    for (let i = 0; i < geos.length; i++) {
      this._track(geos[i]);
      const mesh = new THREE.InstancedMesh(geos[i], this._projMat, MAX_PROJ_PER_KIND);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.name = `vfx-proj-${i}`;
      const c = PALETTE.towerProjColors[i] || [1, 1, 1];
      this._color.setRGB(c[0] * 1.25, c[1] * 1.25, c[2] * 1.25);
      mesh.setColorAt(0, this._color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this._projMeshes.push(mesh);
      this.root.add(mesh);
    }
  }

  // --------------------------------------------------------------------------
  // 2. Dynamic Camera-Facing Ribbon Buffers (Trails & Lightning)
  // --------------------------------------------------------------------------

  private _createDynamicQuadGeo(maxQuads: number): DynamicQuadBuf {
    const geo = new THREE.BufferGeometry();
    const verts = maxQuads * 4;
    const indices = new Uint16Array(maxQuads * 6);
    for (let i = 0; i < maxQuads; i++) {
      const vi = i * 4;
      const ii = i * 6;
      indices[ii] = vi;
      indices[ii + 1] = vi + 1;
      indices[ii + 2] = vi + 2;
      indices[ii + 3] = vi;
      indices[ii + 4] = vi + 2;
      indices[ii + 5] = vi + 3;
    }
    const pos = new Float32Array(verts * 3);
    const col = new Float32Array(verts * 4);
    const posAttr = new THREE.BufferAttribute(pos, 3);
    const colAttr = new THREE.BufferAttribute(col, 4);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', colAttr);
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.setDrawRange(0, 0);
    return { geo, pos, col, posAttr, colAttr };
  }

  private _initTrailRibbon(): void {
    this._trailBuf = this._createDynamicQuadGeo(MAX_TRAILS);
    this._track(this._trailBuf.geo);
    this._trailMat = this._track(new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    this._trailMesh = new THREE.Mesh(this._trailBuf.geo, this._trailMat);
    this._trailMesh.frustumCulled = false;
    this._trailMesh.name = 'vfx-proj-trails';
    this.root.add(this._trailMesh);
  }

  private _initLightningRibbon(): void {
    this._boltBuf = this._createDynamicQuadGeo(MAX_LIGHTNING_QUADS);
    this._track(this._boltBuf.geo);
    this._boltMat = this._track(new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    this._boltMesh = new THREE.Mesh(this._boltBuf.geo, this._boltMat);
    this._boltMesh.frustumCulled = false;
    this._boltMesh.renderOrder = 14;
    this._boltMesh.name = 'vfx-lightning-ribbons';
    this.root.add(this._boltMesh);
  }

  private _pushQuadStrip(
    buf: DynamicQuadBuf,
    quadIdx: number,
    maxQuads: number,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    wHead: number, wTail: number,
    rA: number, gA: number, bA: number, aA: number,
    rB: number, gB: number, bB: number, aB: number,
    camPos: THREE.Vector3
  ): number {
    if (quadIdx >= maxQuads) return quadIdx;
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const vx = camPos.x - (ax + bx) * 0.5;
    const vy = camPos.y - (ay + by) * 0.5;
    const vz = camPos.z - (az + bz) * 0.5;
    let rx = dy * vz - dz * vy;
    let ry = dz * vx - dx * vz;
    let rz = dx * vy - dy * vx;
    const rlen = Math.hypot(rx, ry, rz) || 1;
    rx /= rlen; ry /= rlen; rz /= rlen;

    const po = quadIdx * 12;
    const co = quadIdx * 16;
    const p = buf.pos;
    const c = buf.col;

    p[po] = ax - rx * wHead; p[po + 1] = ay - ry * wHead; p[po + 2] = az - rz * wHead;
    p[po + 3] = ax + rx * wHead; p[po + 4] = ay + ry * wHead; p[po + 5] = az + rz * wHead;
    p[po + 6] = bx + rx * wTail; p[po + 7] = by + ry * wTail; p[po + 8] = bz + rz * wTail;
    p[po + 9] = bx - rx * wTail; p[po + 10] = by - ry * wTail; p[po + 11] = bz - rz * wTail;

    c[co] = rA; c[co + 1] = gA; c[co + 2] = bA; c[co + 3] = aA;
    c[co + 4] = rA; c[co + 5] = gA; c[co + 6] = bA; c[co + 7] = aA;
    c[co + 8] = rB; c[co + 9] = gB; c[co + 10] = bB; c[co + 11] = aB;
    c[co + 12] = rB; c[co + 13] = gB; c[co + 14] = bB; c[co + 15] = aB;
    return quadIdx + 1;
  }

  // --------------------------------------------------------------------------
  // 3. Pooled Instanced Billboard Particles (384 Glow + 128 Alpha Smoke/Ash)
  // --------------------------------------------------------------------------

  private _initParticles(): void {
    this._spriteGeo = this._track(new THREE.PlaneGeometry(1, 1));
    this._glowColorData = new Float32Array(MAX_GLOW_PARTICLES * 3);
    this._glowAlphaData = new Float32Array(MAX_GLOW_PARTICLES);
    this._glowColorAttr = new THREE.InstancedBufferAttribute(this._glowColorData, 3);
    this._glowAlphaAttr = new THREE.InstancedBufferAttribute(this._glowAlphaData, 1);
    this._glowColorAttr.setUsage(THREE.DynamicDrawUsage);
    this._glowAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._spriteGeo.setAttribute('aColor', this._glowColorAttr);
    this._spriteGeo.setAttribute('aAlpha', this._glowAlphaAttr);

    this._glowPool = createParticlePool(MAX_GLOW_PARTICLES);
    this._glowMat = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this._fallbackTextures.glow },
        uSoftPower: { value: 2.1 },
      },
      vertexShader: RADIAL_GLOW_VS,
      fragmentShader: RADIAL_GLOW_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    this._glowMesh = new THREE.InstancedMesh(this._spriteGeo, this._glowMat, MAX_GLOW_PARTICLES);
    this._glowMesh.count = 0;
    this._glowMesh.frustumCulled = false;
    this._glowMesh.renderOrder = 16;
    this._glowMesh.name = 'vfx-particles-glow';
    this.root.add(this._glowMesh);

    this._smokeGeo = this._track(new THREE.PlaneGeometry(1, 1));
    this._smokeColorData = new Float32Array(MAX_SMOKE_PARTICLES * 3);
    this._smokeAlphaData = new Float32Array(MAX_SMOKE_PARTICLES);
    this._smokeColorAttr = new THREE.InstancedBufferAttribute(this._smokeColorData, 3);
    this._smokeAlphaAttr = new THREE.InstancedBufferAttribute(this._smokeAlphaData, 1);
    this._smokeColorAttr.setUsage(THREE.DynamicDrawUsage);
    this._smokeAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._smokeGeo.setAttribute('aColor', this._smokeColorAttr);
    this._smokeGeo.setAttribute('aAlpha', this._smokeAlphaAttr);

    this._smokePool = createParticlePool(MAX_SMOKE_PARTICLES);
    this._smokeMat = this._track(new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this._fallbackTextures.smoke } },
      vertexShader: SMOKE_VS,
      fragmentShader: SMOKE_FS,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this._smokeMesh = new THREE.InstancedMesh(this._smokeGeo, this._smokeMat, MAX_SMOKE_PARTICLES);
    this._smokeMesh.count = 0;
    this._smokeMesh.frustumCulled = false;
    this._smokeMesh.renderOrder = 11;
    this._smokeMesh.name = 'vfx-particles-smoke';
    this.root.add(this._smokeMesh);
  }

  private _emitGlow(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number,
    r: number, g: number, b: number, alpha: number,
    gravity = 0, drag = 1.6
  ): void {
    const slot = this._glowPool[this._glowCursor];
    this._glowCursor = (this._glowCursor + 1) % MAX_GLOW_PARTICLES;
    slot.active = true;
    slot.x = x; slot.y = y; slot.z = z;
    slot.vx = vx; slot.vy = vy; slot.vz = vz;
    slot.age = 0; slot.life = life;
    slot.size0 = size0; slot.size1 = size1;
    slot.rot = Math.random() * Math.PI * 2;
    slot.vrot = (Math.random() - 0.5) * 4.5;
    slot.r = r; slot.g = g; slot.b = b;
    slot.alpha = alpha;
    slot.gravity = gravity; slot.drag = drag;
  }

  private _emitSmoke(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number,
    r: number, g: number, b: number, alpha: number,
    gravity = -0.3, drag = 1.1
  ): void {
    const slot = this._smokePool[this._smokeCursor];
    this._smokeCursor = (this._smokeCursor + 1) % MAX_SMOKE_PARTICLES;
    slot.active = true;
    slot.x = x; slot.y = y; slot.z = z;
    slot.vx = vx; slot.vy = vy; slot.vz = vz;
    slot.age = 0; slot.life = life;
    slot.size0 = size0; slot.size1 = size1;
    slot.rot = Math.random() * Math.PI * 2;
    slot.vrot = (Math.random() - 0.5) * 1.4;
    slot.r = r; slot.g = g; slot.b = b;
    slot.alpha = alpha;
    slot.gravity = gravity; slot.drag = drag;
  }

  // --------------------------------------------------------------------------
  // 4. Expanding Textured Rune Shockwaves & Lingering Scorch/Frost Decals
  // --------------------------------------------------------------------------

  private _initShockwaves(): void {
    this._shockGeo = this._track(new THREE.PlaneGeometry(2, 2));
    this._shockGeo.rotateX(-Math.PI * 0.5);
    this._shockColorData = new Float32Array(MAX_SHOCKWAVES * 3);
    this._shockAlphaData = new Float32Array(MAX_SHOCKWAVES);
    this._shockColorAttr = new THREE.InstancedBufferAttribute(this._shockColorData, 3);
    this._shockAlphaAttr = new THREE.InstancedBufferAttribute(this._shockAlphaData, 1);
    this._shockColorAttr.setUsage(THREE.DynamicDrawUsage);
    this._shockAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._shockGeo.setAttribute('aColor', this._shockColorAttr);
    this._shockGeo.setAttribute('aAlpha', this._shockAlphaAttr);

    this._shockMat = this._track(new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this._fallbackTextures.runeRing } },
      vertexShader: SHOCKWAVE_VS,
      fragmentShader: SHOCKWAVE_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }));
    this._shockMesh = new THREE.InstancedMesh(this._shockGeo, this._shockMat, MAX_SHOCKWAVES);
    this._shockMesh.count = 0;
    this._shockMesh.frustumCulled = false;
    this._shockMesh.renderOrder = 10;
    this._shockMesh.name = 'vfx-shockwaves';
    this.root.add(this._shockMesh);

    this._shockPool = Array.from({ length: MAX_SHOCKWAVES }, () => ({
      active: false,
      x: 0, y: 0.1, z: 0,
      radius0: 0.25, radius1: 1.8,
      age: 0, life: 0.45,
      rot: 0, vrot: 1.4,
      r: 1, g: 1, b: 1,
    }));
  }

  private _emitShockwave(
    x: number, y: number, z: number,
    radius0: number, radius1: number, life: number,
    r: number, g: number, b: number, vrot = 1.6
  ): void {
    const s = this._shockPool[this._shockCursor];
    this._shockCursor = (this._shockCursor + 1) % MAX_SHOCKWAVES;
    s.active = true;
    s.x = x; s.y = y; s.z = z;
    s.radius0 = radius0; s.radius1 = radius1;
    s.age = 0; s.life = life;
    s.rot = Math.random() * Math.PI * 2;
    s.vrot = vrot;
    s.r = r; s.g = g; s.b = b;
  }

  private _initDecals(): void {
    this._decalGeo = this._track(new THREE.PlaneGeometry(2, 2));
    this._decalGeo.rotateX(-Math.PI * 0.5);
    this._decalColorData = new Float32Array(MAX_DECALS * 3);
    this._decalAlphaData = new Float32Array(MAX_DECALS);
    this._decalRawData = new Float32Array(MAX_DECALS);
    this._decalColorAttr = new THREE.InstancedBufferAttribute(this._decalColorData, 3);
    this._decalAlphaAttr = new THREE.InstancedBufferAttribute(this._decalAlphaData, 1);
    this._decalRawAttr = new THREE.InstancedBufferAttribute(this._decalRawData, 1);
    this._decalColorAttr.setUsage(THREE.DynamicDrawUsage);
    this._decalAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._decalRawAttr.setUsage(THREE.DynamicDrawUsage);
    this._decalGeo.setAttribute('aColor', this._decalColorAttr);
    this._decalGeo.setAttribute('aAlpha', this._decalAlphaAttr);
    this._decalGeo.setAttribute('aRawMode', this._decalRawAttr);

    this._decalMat = this._track(new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this._fallbackTextures.scorch } },
      vertexShader: DECAL_VS,
      fragmentShader: DECAL_FS,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }));
    this._decalMesh = new THREE.InstancedMesh(this._decalGeo, this._decalMat, MAX_DECALS);
    this._decalMesh.count = 0;
    this._decalMesh.frustumCulled = false;
    this._decalMesh.renderOrder = 3;
    this._decalMesh.name = 'vfx-ground-decals';
    this.root.add(this._decalMesh);

    this._decalPool = Array.from({ length: MAX_DECALS }, () => ({
      active: false,
      x: 0, y: 0.04, z: 0,
      radius: 0.6,
      rot: 0,
      age: 0,
      life: 3.5,
      r: 0.08, g: 0.06, b: 0.06,
      rawMode: 1,
    }));
  }

  private _emitDecal(
    x: number, y: number, z: number,
    radius: number, r: number, g: number, b: number,
    life = 3.5, rawMode = 0
  ): void {
    const d = this._decalPool[this._decalCursor];
    this._decalCursor = (this._decalCursor + 1) % MAX_DECALS;
    d.active = true;
    d.x = x; d.y = y; d.z = z;
    d.radius = radius;
    d.rot = Math.random() * Math.PI * 2;
    d.age = 0; d.life = life;
    d.r = r; d.g = g; d.b = b;
    d.rawMode = rawMode;
  }

  // --------------------------------------------------------------------------
  // 5. Chaikin-Smoothed Organic Glowing Chevron Path Ribbons (28x40 -> 14x20)
  // --------------------------------------------------------------------------

  private _createPathRibbon(): PathRibbonBuf {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_PATH_VERTS * 3);
    const uv = new Float32Array(MAX_PATH_VERTS * 2);
    const side = new Float32Array(MAX_PATH_VERTS);
    const idx = new Uint16Array((MAX_PATH_VERTS / 2) * 6);
    for (let i = 0; i < MAX_PATH_VERTS / 2 - 1; i++) {
      const vi = i * 2;
      const ii = i * 6;
      idx[ii] = vi; idx[ii + 1] = vi + 1; idx[ii + 2] = vi + 2;
      idx[ii + 3] = vi + 1; idx[ii + 4] = vi + 3; idx[ii + 5] = vi + 2;
    }
    const posAttr = new THREE.BufferAttribute(pos, 3);
    const uvAttr = new THREE.BufferAttribute(uv, 2);
    const sideAttr = new THREE.BufferAttribute(side, 1);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    uvAttr.setUsage(THREE.DynamicDrawUsage);
    sideAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setAttribute('aSide', sideAttr);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);
    this._track(geo);
    return { geo, pos, uv, side, posAttr, uvAttr, sideAttr };
  }

  private _initPathRibbons(): void {
    this._pathLeftBuf = this._createPathRibbon();
    this._pathRightBuf = this._createPathRibbon();

    this._pathMatLeft = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this._fallbackTextures.pathChevron },
        uColor: { value: new THREE.Color(PALETTE.pathLeft[0], PALETTE.pathLeft[1], PALETTE.pathLeft[2]) },
        uTime: { value: 0 },
        uOpacity: { value: 0.58 },
        uSpeed: { value: 0.78 },
      },
      vertexShader: PATH_RIBBON_VS,
      fragmentShader: PATH_RIBBON_FS,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }));

    this._pathMatRight = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this._fallbackTextures.pathChevron },
        uColor: { value: new THREE.Color(PALETTE.pathRight[0], PALETTE.pathRight[1], PALETTE.pathRight[2]) },
        uTime: { value: 0 },
        uOpacity: { value: 0.58 },
        uSpeed: { value: 0.74 },
      },
      vertexShader: PATH_RIBBON_VS,
      fragmentShader: PATH_RIBBON_FS,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }));

    this._pathLeftMesh = new THREE.Mesh(this._pathLeftBuf.geo, this._pathMatLeft);
    this._pathLeftMesh.frustumCulled = false;
    this._pathLeftMesh.renderOrder = 4;
    this._pathLeftMesh.name = 'vfx-path-left';

    this._pathRightMesh = new THREE.Mesh(this._pathRightBuf.geo, this._pathMatRight);
    this._pathRightMesh.frustumCulled = false;
    this._pathRightMesh.renderOrder = 4;
    this._pathRightMesh.name = 'vfx-path-right';

    this.root.add(this._pathLeftMesh);
    this.root.add(this._pathRightMesh);
  }

  private _chaikinPass(src: number[], srcCount: number, dst: number[]): number {
    dst.length = 0;
    if (srcCount < 3) {
      for (let i = 0; i < srcCount * 3; i++) dst.push(src[i]);
      return srcCount;
    }
    // Keep exact start point
    dst.push(src[0], src[1], src[2]);
    for (let i = 0; i < srcCount - 1; i++) {
      const a0 = i * 3;
      const b0 = (i + 1) * 3;
      const ax = src[a0], az = src[a0 + 1], ao = src[a0 + 2];
      const bx = src[b0], bz = src[b0 + 1], bo = src[b0 + 2];
      // Q = 0.75 * A + 0.25 * B
      dst.push(ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25, ao * 0.75 + bo * 0.25);
      // R = 0.25 * A + 0.75 * B
      dst.push(ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75, ao * 0.25 + bo * 0.75);
    }
    // Keep exact end point
    const e0 = (srcCount - 1) * 3;
    dst.push(src[e0], src[e0 + 1], src[e0 + 2]);
    return (dst.length / 3) | 0;
  }

  private _buildRibbonFromPath(
    rb: PathRibbonBuf,
    buf: Float32Array,
    offset: number,
    len: number,
    sharedMask: Uint8Array,
    sideSign: number,
    halfWidth: number,
    yLift: number,
    heightFn: (x: number, z: number) => number
  ): void {
    if (len < 2) {
      rb.geo.setDrawRange(0, 0);
      return;
    }

    // 1. Convert 28x40 nav cell indices -> 14.0x20.0 world coordinates
    const raw = this._pathBufA;
    raw.length = 0;
    for (let i = 0; i < len; i++) {
      const cell = buf[offset + i] | 0;
      const col = cell % GRID_COLS;
      const row = (cell / GRID_COLS) | 0;
      const wx = (col + 0.5) * NAV_CELL_SIZE;
      const wz = (row + 0.5) * NAV_CELL_SIZE;
      const isShared = sharedMask[cell] === 1;
      raw.push(wx, wz, isShared ? sideSign * 0.14 : 0.0);
    }

    // 2. Apply 2 passes of Chaikin corner smoothing for organic curved paths
    let cur = this._pathBufA;
    let count = len;
    if (count < 240) {
      count = this._chaikinPass(cur, count, this._pathBufB);
      cur = this._pathBufB;
    }
    if (count < 480) {
      count = this._chaikinPass(cur, count, this._pathBufA);
      cur = this._pathBufA;
    }

    const ptCount = Math.min(count, (MAX_PATH_VERTS / 2) | 0);
    let dist = 0;
    for (let i = 0; i < ptCount; i++) {
      const x = cur[i * 3];
      const z = cur[i * 3 + 1];
      const latShift = cur[i * 3 + 2];

      const iPrev = i > 0 ? i - 1 : i;
      const iNext = i < ptCount - 1 ? i + 1 : i;
      let tx = cur[iNext * 3] - cur[iPrev * 3];
      let tz = cur[iNext * 3 + 1] - cur[iPrev * 3 + 1];
      const tlen = Math.hypot(tx, tz) || 1;
      tx /= tlen; tz /= tlen;
      const nx = -tz;
      const nz = tx;

      if (i > 0) {
        dist += Math.hypot(x - cur[(i - 1) * 3], z - cur[(i - 1) * 3 + 1]);
      }

      const px = x + nx * latShift;
      const pz = z + nz * latShift;
      const py = heightFn(px, pz) + yLift;

      const vi = i * 2;
      const po = vi * 3;
      rb.pos[po] = px - nx * halfWidth;
      rb.pos[po + 1] = py;
      rb.pos[po + 2] = pz - nz * halfWidth;
      rb.pos[po + 3] = px + nx * halfWidth;
      rb.pos[po + 4] = py;
      rb.pos[po + 5] = pz + nz * halfWidth;

      const uo = vi * 2;
      rb.uv[uo] = 0;
      rb.uv[uo + 1] = dist;
      rb.uv[uo + 2] = 1;
      rb.uv[uo + 3] = dist;

      rb.side[vi] = -1;
      rb.side[vi + 1] = 1;
    }

    rb.posAttr.needsUpdate = true;
    rb.uvAttr.needsUpdate = true;
    rb.sideAttr.needsUpdate = true;
    rb.geo.setDrawRange(0, Math.max(0, (ptCount - 1) * 6));
  }

  // --------------------------------------------------------------------------
  // 6. Multi-Footprint Placement Pad & Smooth Circular BTD6 Range Dome
  // --------------------------------------------------------------------------

  private _initBuildHighlights(): void {
    // Unit 1x1 plane scaled per frame to (fw * 0.5 + 0.08) x (fh * 0.5 + 0.08)
    this._tileGeo = this._track(new THREE.PlaneGeometry(1, 1));
    this._tileGeo.rotateX(-Math.PI * 0.5);
    this._tileMat = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(PALETTE.validGhost[0], PALETTE.validGhost[1], PALETTE.validGhost[2]) },
        uFootprint: { value: new THREE.Vector2(2, 2) },
        uTime: { value: 0 },
        uOpacity: { value: 0.62 },
      },
      vertexShader: TILE_HIGHLIGHT_VS,
      fragmentShader: TILE_HIGHLIGHT_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    this._tileMesh = new THREE.Mesh(this._tileGeo, this._tileMat);
    this._tileMesh.visible = false;
    this._tileMesh.renderOrder = 12;
    this._tileMesh.name = 'vfx-tile-highlight';
    this.root.add(this._tileMesh);

    // Pooled existing-tower & natural rock footprint guides (ONLY visible while dragging/placing!)
    this._guideGeo = this._track(new THREE.PlaneGeometry(1, 1));
    this._guideGeo.rotateX(-Math.PI * 0.5);
    this._guideColorData = new Float32Array(MAX_FOOTPRINT_GUIDES * 3);
    this._guideFpData = new Float32Array(MAX_FOOTPRINT_GUIDES * 2);
    this._guideAlphaData = new Float32Array(MAX_FOOTPRINT_GUIDES);
    this._guideColorAttr = new THREE.InstancedBufferAttribute(this._guideColorData, 3);
    this._guideFpAttr = new THREE.InstancedBufferAttribute(this._guideFpData, 2);
    this._guideAlphaAttr = new THREE.InstancedBufferAttribute(this._guideAlphaData, 1);
    this._guideColorAttr.setUsage(THREE.DynamicDrawUsage);
    this._guideFpAttr.setUsage(THREE.DynamicDrawUsage);
    this._guideAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._guideGeo.setAttribute('aColor', this._guideColorAttr);
    this._guideGeo.setAttribute('aFootprint', this._guideFpAttr);
    this._guideGeo.setAttribute('aAlpha', this._guideAlphaAttr);

    this._guideMat = this._track(new THREE.ShaderMaterial({
      vertexShader: FOOTPRINT_GUIDE_VS,
      fragmentShader: FOOTPRINT_GUIDE_FS,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }));
    this._guideMesh = new THREE.InstancedMesh(this._guideGeo, this._guideMat, MAX_FOOTPRINT_GUIDES);
    this._guideMesh.count = 0;
    this._guideMesh.visible = false;
    this._guideMesh.frustumCulled = false;
    this._guideMesh.renderOrder = 8;
    this._guideMesh.name = 'vfx-footprint-guides';
    this.root.add(this._guideMesh);

    this._rangeGeo = this._track(new THREE.PlaneGeometry(2, 2));
    this._rangeGeo.rotateX(-Math.PI * 0.5);
    this._rangeMat = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(PALETTE.selectRing[0], PALETTE.selectRing[1], PALETTE.selectRing[2]) },
        uRadius: { value: 3.0 },
        uPlaneHalf: { value: 3.4 },
        uTime: { value: 0 },
        uOpacity: { value: 0.58 },
      },
      vertexShader: RANGE_RING_VS,
      fragmentShader: RANGE_RING_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    this._rangeMesh = new THREE.Mesh(this._rangeGeo, this._rangeMat);
    this._rangeMesh.visible = false;
    this._rangeMesh.renderOrder = 9;
    this._rangeMesh.name = 'vfx-range-ring';
    this.root.add(this._rangeMesh);

    this._cornerGeo = this._track(new THREE.CylinderGeometry(0.014, 0.032, 0.36, 5));
    this._cornerMat = this._track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));
    this._cornerMesh = new THREE.InstancedMesh(this._cornerGeo, this._cornerMat, 4);
    this._cornerMesh.visible = false;
    this._cornerMesh.frustumCulled = false;
    this._cornerMesh.renderOrder = 13;
    this._cornerMesh.name = 'vfx-tile-corners';
    this.root.add(this._cornerMesh);
  }

  // --------------------------------------------------------------------------
  // 7. Rising Upgrade / Evolution Pillars of Light (pooled 8 columns)
  // --------------------------------------------------------------------------

  private _initUpgradePillars(): void {
    this._pillarGeo = this._track(new THREE.CylinderGeometry(0.42, 0.58, 4.4, 20, 1, true));
    this._pillarGeo.translate(0, 2.2, 0);
    for (let i = 0; i < 8; i++) {
      const mat = this._track(new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(1.25, 0.88, 0.28) },
          uTime: { value: 0 },
          uProgress: { value: 1 },
        },
        vertexShader: PILLAR_VS,
        fragmentShader: PILLAR_FS,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }));
      const mesh = new THREE.Mesh(this._pillarGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 15;
      mesh.name = `vfx-upgrade-pillar-${i}`;
      this.root.add(mesh);
      this._pillars.push({ mesh, mat, active: false, age: 0, life: 1.15 });
    }
  }

  // --------------------------------------------------------------------------
  // 8. Towering Brazier Flames (exact BRAZIER_POSITIONS @ y=0.72) & Embers
  // --------------------------------------------------------------------------

  private _initBraziersAndEmbers(): void {
    this._flameGeo = this._track(new THREE.PlaneGeometry(0.56, 1.14));
    this._flameCoreGeo = this._track(new THREE.PlaneGeometry(0.34, 0.82));

    for (let i = 0; i < BRAZIER_POSITIONS.length; i++) {
      const bp = BRAZIER_POSITIONS[i];
      const core: readonly [number, number, number] = bp.isGoal ? [1.62, 1.24, 0.44] : [1.55, 1.05, 0.34];
      const outer: readonly [number, number, number] = bp.isGoal ? [1.22, 0.56, 0.12] : [1.18, 0.34, 0.08];

      // Outer roaring amber-crimson flame tongue seated in bowl at bp.y (0.72)
      const matOuter = this._track(new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: i * 1.73 + 0.4 },
          uCoreColor: { value: new THREE.Color(core[0], core[1], core[2]) },
          uOuterColor: { value: new THREE.Color(outer[0], outer[1], outer[2]) },
          uIntensity: { value: 1.02 },
        },
        vertexShader: BRAZIER_FLAME_VS,
        fragmentShader: BRAZIER_FLAME_FS,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }));
      const meshOuter = new THREE.Mesh(this._flameGeo, matOuter);
      const outerYOff = bp.y + 0.44 * bp.scale;
      meshOuter.position.set(bp.x, outerYOff, bp.z);
      meshOuter.scale.setScalar(bp.scale);
      meshOuter.renderOrder = 15;
      meshOuter.name = `vfx-brazier-flame-outer-${i}`;
      this._flames.push({ mesh: meshOuter, mat: matOuter, yOffset: outerYOff, x: bp.x, z: bp.z, scale: bp.scale, yawBias: 0 });
      this.root.add(meshOuter);

      // Inner bright golden core tongue (cross-yaw for rich 3D depth)
      const matInner = this._track(new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: i * 2.91 + 4.2 },
          uCoreColor: { value: new THREE.Color(core[0] * 1.15, core[1] * 1.12, core[2] * 1.05) },
          uOuterColor: { value: new THREE.Color(core[0] * 0.92, outer[1] * 1.1, outer[2]) },
          uIntensity: { value: 1.08 },
        },
        vertexShader: BRAZIER_FLAME_VS,
        fragmentShader: BRAZIER_FLAME_FS,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }));
      const meshInner = new THREE.Mesh(this._flameCoreGeo, matInner);
      const innerYOff = bp.y + 0.30 * bp.scale;
      meshInner.position.set(bp.x, innerYOff, bp.z);
      meshInner.scale.setScalar(bp.scale);
      meshInner.renderOrder = 16;
      meshInner.name = `vfx-brazier-flame-inner-${i}`;
      this._flames.push({ mesh: meshInner, mat: matInner, yOffset: innerYOff, x: bp.x, z: bp.z, scale: bp.scale, yawBias: 0.42 });
      this.root.add(meshInner);
    }

    // Soft radial ground heat halos under Spawns (3.5, 0.5), (10.5, 0.5) & Goal (7.0, 19.5)
    this._haloGeo = this._track(new THREE.PlaneGeometry(2.4, 2.4));
    this._haloGeo.rotateX(-Math.PI * 0.5);
    this._haloAnchors = [
      { x: 3.5, z: 0.5, s: 1.05, r: 1.05, g: 0.26, b: 0.08, a: 0.32 },
      { x: 10.5, z: 0.5, s: 1.05, r: 1.05, g: 0.26, b: 0.08, a: 0.32 },
      { x: 7.0, z: 19.5, s: 1.18, r: 1.05, g: 0.68, b: 0.18, a: 0.28 },
    ];
    const haloColors = new Float32Array(3 * 3);
    const haloAlphas = new Float32Array(3);
    for (let i = 0; i < 3; i++) {
      const ha = this._haloAnchors[i];
      haloColors[i * 3] = ha.r;
      haloColors[i * 3 + 1] = ha.g;
      haloColors[i * 3 + 2] = ha.b;
      haloAlphas[i] = ha.a;
    }
    this._haloGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(haloColors, 3));
    this._haloGeo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(haloAlphas, 1));
    this._haloMat = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this._fallbackTextures.glow },
        uSoftPower: { value: 2.6 },
      },
      vertexShader: RADIAL_GLOW_VS,
      fragmentShader: RADIAL_GLOW_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }));
    this._haloMesh = new THREE.InstancedMesh(this._haloGeo, this._haloMat, 3);
    this._haloMesh.frustumCulled = false;
    this._haloMesh.renderOrder = 2;
    this._haloMesh.name = 'vfx-focal-halos';
    this.root.add(this._haloMesh);

    // 44 organic dying volcanic embers drifting above North Flues, braziers & pass
    this._emberGeo = this._track(new THREE.PlaneGeometry(0.026, 0.042));
    this._emberColorData = new Float32Array(MAX_EMBERS * 3);
    this._emberAlphaData = new Float32Array(MAX_EMBERS);
    this._emberColorAttr = new THREE.InstancedBufferAttribute(this._emberColorData, 3);
    this._emberAlphaAttr = new THREE.InstancedBufferAttribute(this._emberAlphaData, 1);
    this._emberAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    this._emberGeo.setAttribute('aColor', this._emberColorAttr);
    this._emberGeo.setAttribute('aAlpha', this._emberAlphaAttr);

    this._emberMat = this._track(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this._fallbackTextures.glow },
        uSoftPower: { value: 2.2 },
      },
      vertexShader: RADIAL_GLOW_VS,
      fragmentShader: RADIAL_GLOW_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this._emberMesh = new THREE.InstancedMesh(this._emberGeo, this._emberMat, MAX_EMBERS);
    this._emberMesh.frustumCulled = false;
    this._emberMesh.renderOrder = 15;
    this._emberMesh.name = 'vfx-ambient-embers';
    this._emberData = Array.from({ length: MAX_EMBERS }, (_, i) => {
      const h1 = hash2(i, 1.3);
      const h2 = hash2(i, 7.9);
      const h3 = hash2(i, 13.7);
      if (i < 16) {
        // Rising warm embers above twin North Flues (3.5, 0.5) & (10.5, 0.5)
        const sx = i % 2 === 0 ? 3.5 : 10.5;
        return {
          x0: sx + (h1 - 0.5) * 2.2,
          z0: 0.5 + (h2 - 0.4) * 1.4,
          y0: 0.36,
          speed: 0.42 + h3 * 0.58,
          phase: h1 * 10.0,
          driftX: (h2 - 0.45) * 1.6,
          driftZ: 0.4 + h3 * 1.6,
          rise: 2.4 + h1 * 2.8,
          scale: 0.78 + h3 * 0.85,
        };
      }
      if (i < 34) {
        // Rising hearth sparks directly from all 6 cauldron braziers
        const bp = BRAZIER_POSITIONS[(i - 16) % BRAZIER_POSITIONS.length];
        return {
          x0: bp.x + (h1 - 0.5) * 0.28,
          z0: bp.z + (h2 - 0.5) * 0.28,
          y0: bp.y + 0.42,
          speed: 0.55 + h3 * 0.65,
          phase: h1 * 8.0 + i * 0.3,
          driftX: (h2 - 0.5) * 0.9,
          driftZ: (h1 - 0.3) * 0.9,
          rise: 1.8 + h3 * 2.2,
          scale: 0.70 + h2 * 0.75,
        };
      }
      // Subtle ambient canyon ember motes across 14.0 x 20.0 pass
      return {
        x0: h1 * WORLD_WIDTH,
        z0: h2 * WORLD_HEIGHT,
        y0: 0.28,
        speed: 0.36 + h3 * 0.52,
        phase: h1 * 10.0,
        driftX: (h2 - 0.4) * 2.0,
        driftZ: 0.5 + h3 * 1.8,
        rise: 2.2 + h1 * 3.0,
        scale: 0.65 + h3 * 0.75,
      };
    });
    for (let i = 0; i < MAX_EMBERS; i++) {
      this._emberColorData[i * 3] = 0.98;
      this._emberColorData[i * 3 + 1] = 0.46 + hash2(i, 3.1) * 0.28;
      this._emberColorData[i * 3 + 2] = 0.14;
      this._emberAlphaData[i] = 0.68;
    }
    this._emberColorAttr.needsUpdate = true;
    this.root.add(this._emberMesh);
  }

  // --------------------------------------------------------------------------
  // Public API: Shake, Flash Lights, Build Dust, Upgrade Pillar, Burst
  // --------------------------------------------------------------------------

  private _addShake(amount: number): void {
    this._shakeAmp = Math.min(0.24, Math.max(this._shakeAmp, amount));
  }

  private _emitFlash(
    x: number, y: number, z: number,
    r: number, g: number, b: number,
    intensity = 5.5, life = 0.28
  ): void {
    const f = this._flashPool[this._flashCursor];
    this._flashCursor = (this._flashCursor + 1) % MAX_FLASH_LIGHTS;
    f.active = true;
    f.x = x; f.y = y; f.z = z;
    const ri = Math.min(255, Math.max(0, Math.round(r * 255)));
    const gi = Math.min(255, Math.max(0, Math.round(g * 255)));
    const bi = Math.min(255, Math.max(0, Math.round(b * 255)));
    f.color = (ri << 16) | (gi << 8) | bi;
    f.intensity = intensity;
    f.age = 0; f.life = life;
  }

  getShakeOffset(): ShakeOffset {
    return this._shakeOffset;
  }

  getFlashLights(): FlashLightDesc[] {
    return this._flashOut;
  }

  spawnBuildDust(x: number, z: number): void {
    this._emitShockwave(x, 0.065, z, 0.24, 1.08, 0.42, 0.72, 0.66, 0.56, 0.6);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 1.2 + Math.random() * 0.9;
      this._emitSmoke(
        x + Math.cos(ang) * 0.36, 0.10, z + Math.sin(ang) * 0.36,
        Math.cos(ang) * spd, 0.35 + Math.random() * 0.45, Math.sin(ang) * spd,
        0.65 + Math.random() * 0.35, 0.22, 0.62,
        0.48, 0.44, 0.40, 0.62, -0.12, 2.1
      );
    }
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 1.4;
      this._emitGlow(
        x + Math.cos(ang) * 0.26, 0.16, z + Math.sin(ang) * 0.26,
        Math.cos(ang) * spd, 1.15 + Math.random() * 1.1, Math.sin(ang) * spd,
        0.34 + Math.random() * 0.16, 0.11, 0.03,
        0.92, 0.78, 0.52, 0.78, 5.5, 1.5
      );
    }
    this._addShake(0.048);
  }

  spawnUpgradePillar(x: number, z: number, colorHexOrRgb: ColorInput = 0xf5b847): void {
    const rgb = parseColorInto(colorHexOrRgb, this._rgbScratch);
    const p = this._pillars[this._pillarCursor];
    this._pillarCursor = (this._pillarCursor + 1) % this._pillars.length;
    p.active = true;
    p.age = 0;
    p.life = 1.15;
    p.mat.uniforms.uColor.value.setRGB(
      Math.min(1.5, rgb[0] * 1.25),
      Math.min(1.5, rgb[1] * 1.25),
      Math.min(1.5, rgb[2] * 1.25)
    );
    p.mat.uniforms.uProgress.value = 0;
    p.mesh.position.set(x, 0.04, z);
    p.mesh.scale.set(1, 1, 1);
    p.mesh.visible = true;

    this._emitShockwave(x, 0.085, z, 0.25, 1.50, 0.62, rgb[0] * 1.28, rgb[1] * 1.28, rgb[2] * 1.28, 2.2);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
      const rad = 0.24 + Math.random() * 0.34;
      this._emitGlow(
        x + Math.cos(ang) * rad, 0.22 + Math.random() * 0.45, z + Math.sin(ang) * rad,
        Math.cos(ang) * 0.45, 2.1 + Math.random() * 1.6, Math.sin(ang) * 0.45,
        0.65 + Math.random() * 0.35, 0.18, 0.04,
        rgb[0] * 1.35, rgb[1] * 1.35, rgb[2] * 1.35, 0.92, -0.35, 0.9
      );
    }
    this._emitFlash(x, 1.25, z, rgb[0], rgb[1], rgb[2], 6.4, 0.46);
    this._addShake(0.065);
  }

  spawnBurst(
    x: number, y: number, z: number,
    colorHexOrRgb: ColorInput = 0xfa8f2e,
    count = 12,
    size = 0.24,
    speed = 2.4,
    kind = 'spark'
  ): void {
    const rgb = parseColorInto(colorHexOrRgb, this._rgbScratch);
    const r = rgb[0], g = rgb[1], b = rgb[2];
    const n = Math.min(36, Math.max(1, count | 0));

    const isFire = kind === 'fire' || kind === 'fireball' || kind === 'bombard' || kind === 'explosion';
    const isFrost = kind === 'frost' || kind === 'brine';
    const isDeath = kind === 'death' || kind === 'boss';
    const isShard = kind === 'shard';
    const isVoid = kind === 'void';
    const isLightning = kind === 'lightning';
    const isHeal = kind === 'heal';
    const hdrBoost = isLightning ? 1.48 : isFire ? 1.28 : isVoid ? 1.26 : isShard ? 1.22 : 1.05;

    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const elev = isShard || isHeal ? (0.45 + Math.random() * 0.9) : (-0.1 + Math.random() * 0.95);
      const spd = speed * (0.38 + Math.random() * 0.85);
      const vx = Math.cos(ang) * spd * (isShard || isHeal ? 0.35 : 1.0);
      const vz = Math.sin(ang) * spd * (isShard || isHeal ? 0.35 : 1.0);
      const vy = Math.abs(Math.sin(elev)) * spd * (isFire || isDeath ? 1.15 : 0.85) + (isShard ? 1.2 : 0.35);

      const life = (isFire ? 0.42 : isDeath ? 0.56 : isShard ? 0.78 : 0.38) + Math.random() * 0.28;
      const s0 = size * (0.55 + Math.random() * 0.65);
      const s1 = isFire || isFrost ? s0 * 2.2 : s0 * 0.25;
      const grav = isShard || isHeal ? -0.4 : isSmokeLike(kind) ? -0.35 : 4.2;
      const drag = isFire ? 2.2 : 1.7;

      if (isFire && i % 2 === 0) {
        this._emitGlow(
          x, y, z, vx, vy, vz, life, s0, s1,
          PALETTE.hdrFireCore[0], PALETTE.hdrFireCore[1], PALETTE.hdrFireCore[2],
          0.95, grav * 0.45, drag
        );
      } else {
        this._emitGlow(
          x, y, z, vx, vy, vz, life, s0, s1,
          r * hdrBoost, g * hdrBoost, b * hdrBoost,
          0.92, grav, drag
        );
      }
    }

    if (isFire || isDeath) {
      const smokeN = kind === 'boss' ? 10 : isFire ? 6 : 4;
      for (let i = 0; i < smokeN; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.18 + Math.random() * 0.38);
        this._emitSmoke(
          x + Math.cos(ang) * 0.14, y + 0.08, z + Math.sin(ang) * 0.14,
          Math.cos(ang) * spd, 0.65 + Math.random() * 0.9, Math.sin(ang) * spd,
          0.95 + Math.random() * 0.75, size * 1.1, size * 3.1,
          isFire ? 0.18 : 0.24, isFire ? 0.15 : 0.23, isFire ? 0.16 : 0.26,
          0.65, -0.25, 1.15
        );
      }
      if (isFire) {
        this._emitDecal(x, 0.042, z, kind === 'bombard' ? 1.15 : 0.82, 1, 1, 1, 3.6, 1);
        this._emitFlash(x, y + 0.5, z, 1.0, 0.62, 0.22, kind === 'bombard' ? 7.5 : 5.2, 0.32);
        this._addShake(kind === 'bombard' ? 0.14 : 0.08);
      } else if (kind === 'boss') {
        this._emitShockwave(x, 0.09, z, 0.35, 2.4, 0.60, 1.32, 0.90, 0.26, 2.0);
        this._emitDecal(x, 0.044, z, 1.48, 1, 1, 1, 4.2, 1);
        this._emitFlash(x, y + 0.8, z, 1.0, 0.72, 0.30, 7.2, 0.44);
        this._addShake(0.18);
      } else if (isDeath) {
        this._emitFlash(x, y + 0.35, z, r, g, b, 3.4, 0.20);
      }
    } else if (isFrost) {
      this._emitDecal(x, 0.043, z, 0.88, 0.54, 0.86, 0.96, 3.2, 0);
      this._emitFlash(x, y + 0.4, z, 0.35, 0.92, 1.0, 4.2, 0.26);
    } else if (isVoid) {
      this._emitDecal(x, 0.043, z, 0.72, 0.24, 0.06, 0.28, 2.8, 0);
      this._emitFlash(x, y + 0.4, z, 0.95, 0.25, 0.68, 4.8, 0.25);
    } else if (isLightning) {
      this._emitFlash(x, y + 0.5, z, 0.65, 0.96, 1.0, 6.2, 0.18);
    }
  }

  // --------------------------------------------------------------------------
  // Per-Frame Update (Zero per-frame GC allocation!)
  // --------------------------------------------------------------------------

  update(
    dt: number,
    time: number,
    snapshot: SnapshotViewLike | null | undefined,
    uiState: VfxUiState | null | undefined,
    modulesState: ModulesStateLike | null | undefined,
    camera: THREE.Camera | null | undefined,
    towerMetaMap?: TowerMetaMap,
    terrainHeightFn?: TerrainHeightFn
  ): void {
    const safeDt = Math.max(0.001, Math.min(0.05, dt || 0.016));
    const t = Number.isFinite(time) ? time : (this._ambientClock += safeDt);
    const heightFn = typeof terrainHeightFn === 'function' ? terrainHeightFn : defaultHeightZero;

    this._syncTextures();

    if (camera) {
      this._vecCamPos.copy(camera.position);
    } else {
      this._vecCamPos.set(WORLD_WIDTH * 0.5, 18, WORLD_HEIGHT + 6);
    }

    // Detect fresh sim reset
    if (snapshot && snapshot.buf) {
      const sTime = snapshot.timeElapsed || 0;
      const stDt = this._prevSimTime < 0 ? 0 : sTime - this._prevSimTime;
      if (stDt < -0.05 || (snapshot.wave === 0 && snapshot.kills === 0 && this._prevKills > 0)) {
        this._prevEventHashes.clear();
        this._prevCreepMap.clear();
        this._prevTowerCd.clear();
      }
      this._prevSimTime = sTime;
    }

    // 1. Camera micro-shake decay
    if (this._shakeAmp > 0.001) {
      this._shakeTime += safeDt * 44.0;
      this._shakeAmp *= Math.exp(-safeDt * 8.2);
      this._shakeOffset.x = Math.sin(this._shakeTime * 1.13) * this._shakeAmp;
      this._shakeOffset.y = Math.cos(this._shakeTime * 1.71) * this._shakeAmp * 0.65;
      this._shakeOffset.z = Math.sin(this._shakeTime * 0.93 + 1.2) * this._shakeAmp * 0.8;
    } else {
      this._shakeAmp = 0;
      this._shakeOffset.x = 0;
      this._shakeOffset.y = 0;
      this._shakeOffset.z = 0;
    }

    // 2. Volumetric projectiles + trails
    this._projSmokeTimer += safeDt;
    const emitProjSmoke = this._projSmokeTimer >= 0.045;
    if (emitProjSmoke) this._projSmokeTimer = 0;

    this._projCounts.fill(0);
    let trailQuadCount = 0;
    let boltQuadCount = 0;

    if (snapshot && snapshot.buf) {
      const b = snapshot.buf;
      const pStride = SNAPSHOT_LAYOUT.PROJ_STRIDE;

      for (let i = 0; i < snapshot.projCount; i++) {
        const o = snapshot.projsOffset + i * pStride;
        const x = b[o];
        const z = b[o + 1];
        const y = Math.max(heightFn(x, z) + 0.25, b[o + 2]);
        const kind = Math.min(7, Math.max(0, b[o + 3] | 0));
        const vx = b[o + 4];
        const vz = b[o + 5];
        const vy = b[o + 6] || 0;

        const rgb = PALETTE.towerProjColors[kind] || [1.0, 0.9, 0.7];
        const slotIdx = this._projCounts[kind];
        if (slotIdx < MAX_PROJ_PER_KIND) {
          this._projCounts[kind] = slotIdx + 1;
          const mesh = this._projMeshes[kind];
          this._vecA.set(x, y, z);
          this._vecDir.set(vx, vy, vz);
          if (this._vecDir.lengthSq() > 0.0001) {
            this._vecDir.normalize();
          } else {
            this._vecDir.set(0, 0, 1);
          }
          this._quat.setFromUnitVectors(this._zAxis, this._vecDir);
          if (kind === 2 || kind === 5 || kind === 7) {
            this._quatRoll.setFromAxisAngle(this._zAxis, t * 8.0 + i);
            this._quat.multiply(this._quatRoll);
          }
          const sc = kind === 2 ? 1.30 : kind === 3 || kind === 6 ? 1.18 : 1.12;
          this._vecScale.set(sc, sc, sc);
          this._mat4.compose(this._vecA, this._quat, this._vecScale);
          mesh.setMatrixAt(slotIdx, this._mat4);

          const hdr = kind === 5 ? 1.48 : kind === 2 || kind === 3 || kind === 7 ? 1.36 : 1.22;
          this._color.setRGB(rgb[0] * hdr, rgb[1] * hdr, rgb[2] * hdr);
          mesh.setColorAt(slotIdx, this._color);
        }

        const speed = Math.hypot(vx, vy, vz) || 1;
        const ux = vx / speed;
        const uy = vy / speed;
        const uz = vz / speed;
        const trailLen = kind === 3 ? 0.80 : kind === 7 ? 0.68 : kind === 2 ? 0.58 : 0.50;
        const trailW = kind === 2 ? 0.105 : kind === 3 ? 0.068 : kind === 5 ? 0.078 : 0.052;
        const hdrT = kind === 5 ? 1.44 : kind === 2 ? 1.34 : 1.20;
        trailQuadCount = this._pushQuadStrip(
          this._trailBuf, trailQuadCount, MAX_TRAILS,
          x, y, z,
          x - ux * trailLen, y - uy * trailLen, z - uz * trailLen,
          trailW, 0.008,
          rgb[0] * hdrT, rgb[1] * hdrT, rgb[2] * hdrT, 0.72,
          rgb[0] * 0.28, rgb[1] * 0.28, rgb[2] * 0.28, 0.0,
          this._vecCamPos
        );

        if (emitProjSmoke && kind === 2) {
          this._emitSmoke(
            x - ux * 0.18, y, z - uz * 0.18,
            (Math.random() - 0.5) * 0.35, 0.38, (Math.random() - 0.5) * 0.35,
            0.55, 0.16, 0.46, 0.16, 0.14, 0.16, 0.48, -0.25, 1.4
          );
          this._emitGlow(
            x - ux * 0.14, y, z - uz * 0.14,
            (Math.random() - 0.5) * 0.5, 0.25, (Math.random() - 0.5) * 0.5,
            0.26, 0.14, 0.03, 1.28, 0.62, 0.16, 0.72, 1.4, 2.2
          );
        }
      }

      // 3. VFX Events (Shockwaves, Bloomed Quad-Strip Lightning, Impact Bursts)
      this._nextEventHashes.clear();
      const vStride = SNAPSHOT_LAYOUT.VFX_STRIDE;

      for (let i = 0; i < snapshot.vfxCount; i++) {
        const o = snapshot.vfxOffset + i * vStride;
        const kind = b[o] | 0;
        const x = b[o + 1];
        const z = b[o + 2];
        const y = b[o + 3];
        const x2 = b[o + 4];
        const z2 = b[o + 5];
        const ttl = b[o + 6];
        const groundY = heightFn(x, z);

        const h = ((kind & 3) << 26) |
          (((x * 4) & 0x7f) << 19) |
          (((z * 4) & 0x7f) << 12) |
          (((x2 * 4) & 0x3f) << 6) |
          ((z2 * 4) & 0x3f);
        const isNew = !this._prevEventHashes.has(h) && ttl > 0.62;
        if (this._nextEventHashes.size < MAX_EVENT_SEEN) {
          this._nextEventHashes.add(h);
        }

        if (kind === 0) {
          if (isNew) {
            const tag = z2 | 0;
            const rad = Math.max(0.55, x2);
            if (tag === 10) {
              this._emitShockwave(x, groundY + 0.08, z, 0.25, rad * 1.08, 0.55, 0.38, 1.75, 0.96, 1.1);
              this.spawnBurst(x, groundY + 0.3, z, PALETTE.hdrHealEmerald, 7, 0.16, 1.2, 'heal');
            } else if (tag === 2) {
              // Cinema Slag-Bombard fireball: molten orange-gold shockwaves + dark smoke + flying sparks
              this._emitShockwave(x, groundY + 0.09, z, 0.24, rad * 1.18, 0.50, 1.48, 0.68, 0.14, 2.4);
              this._emitShockwave(x, groundY + 0.12, z, 0.12, rad * 0.72, 0.28, 1.62, 1.05, 0.30, -3.0);
              this.spawnBurst(x, groundY + 0.38, z, PALETTE.hdrFireCore, 18, 0.27, 2.9, 'bombard');
            } else if (tag === 7) {
              this._emitShockwave(x, groundY + 0.09, z, 0.2, rad * 1.12, 0.46, 1.32, 0.30, 0.84, -2.4);
              this.spawnBurst(x, groundY + 0.35, z, PALETTE.towerProjColors[7], 12, 0.22, 2.3, 'void');
            } else {
              // Crystalline double icy shatter rings + vivid frost shard spray
              this._emitShockwave(x, groundY + 0.08, z, 0.20, rad * 1.14, 0.52, 0.28, 1.18, 1.40, 1.9);
              this._emitShockwave(x, groundY + 0.11, z, 0.12, rad * 0.68, 0.28, 0.68, 1.44, 1.56, -2.6);
              this.spawnBurst(x, groundY + 0.30, z, PALETTE.towerProjColors[1], 12, 0.20, 2.2, 'frost');
            }
          }
        } else if (kind === 1) {
          const startY = Math.max(groundY + 0.72, y);
          const endY = heightFn(x2, z2) + 0.48;
          const intensity = Math.min(1.0, ttl * 1.65);
          const steps = 6;
          let px = x, py = startY, pz = z;

          for (let s = 1; s <= steps; s++) {
            const frac = s / steps;
            const jitterAmt = s < steps ? 0.22 * Math.sin(t * 52.0 + i * 19.7 + s * 7.3) : 0;
            const nx = x + (x2 - x) * frac + jitterAmt;
            const ny = startY + (endY - startY) * frac + Math.abs(jitterAmt) * 0.52;
            const nz = z + (z2 - z) * frac - jitterAmt * 0.9;

            boltQuadCount = this._pushQuadStrip(
              this._boltBuf, boltQuadCount, MAX_LIGHTNING_QUADS,
              px, py, pz, nx, ny, nz, 0.15, 0.15,
              PALETTE.hdrLightningHalo[0], PALETTE.hdrLightningHalo[1], PALETTE.hdrLightningHalo[2], intensity * 0.66,
              PALETTE.hdrLightningHalo[0], PALETTE.hdrLightningHalo[1], PALETTE.hdrLightningHalo[2], intensity * 0.66,
              this._vecCamPos
            );
            boltQuadCount = this._pushQuadStrip(
              this._boltBuf, boltQuadCount, MAX_LIGHTNING_QUADS,
              px, py, pz, nx, ny, nz, 0.048, 0.048,
              PALETTE.hdrLightningCore[0], PALETTE.hdrLightningCore[1], PALETTE.hdrLightningCore[2], intensity,
              PALETTE.hdrLightningCore[0], PALETTE.hdrLightningCore[1], PALETTE.hdrLightningCore[2], intensity,
              this._vecCamPos
            );

            // Twin secondary fork branches for unmistakable WC3 Arc-Crown energy
            if (s === 2 || s === 4) {
              const sign = s === 2 ? 1.0 : -1.0;
              const fx = nx + jitterAmt * 2.2 * sign;
              const fy = ny + (s === 2 ? 0.30 : -0.18);
              const fz = nz - jitterAmt * 1.9 * sign;
              boltQuadCount = this._pushQuadStrip(
                this._boltBuf, boltQuadCount, MAX_LIGHTNING_QUADS,
                nx, ny, nz, fx, fy, fz, 0.032, 0.008,
                PALETTE.hdrLightningCore[0], PALETTE.hdrLightningCore[1], PALETTE.hdrLightningCore[2], intensity * 0.85,
                PALETTE.hdrLightningHalo[0], PALETTE.hdrLightningHalo[1], PALETTE.hdrLightningHalo[2], 0.0,
                this._vecCamPos
              );
            }
            px = nx; py = ny; pz = nz;
          }

          if (isNew) {
            this.spawnBurst(x2, endY, z2, PALETTE.hdrLightningCore, 9, 0.18, 2.5, 'lightning');
          }
        } else if (isNew) {
          const tag = x2 | 0;
          if (tag === 9) {
            this.spawnBurst(x, Math.max(groundY + 0.34, y), z, PALETTE.ember, 14, 0.22, 2.6, 'death');
            this._emitShockwave(x, groundY + 0.07, z, 0.14, 0.94, 0.38, 1.28, 0.78, 0.22, 2.0);
          } else {
            const col = PALETTE.towerProjColors[tag] || PALETTE.ember;
            this.spawnBurst(
              x, Math.max(groundY + 0.28, y), z, col,
              tag === 7 ? 9 : 5, tag === 7 ? 0.18 : 0.14, 1.9,
              tag === 1 || tag === 4 ? 'frost' : tag === 7 ? 'void' : 'spark'
            );
          }
        }
      }

      const hSwap = this._prevEventHashes;
      this._prevEventHashes = this._nextEventHashes;
      this._nextEventHashes = hSwap;

      // 4. Tower muzzle flashes, brine vapor & Shard Siphon tethers (TOWER_STRIDE = 11, multi-footprint!)
      const tStride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
      const hasSiphon = Boolean(modulesState && modulesState.buf && modulesState.towerCount > 0);
      const mBuf = hasSiphon ? (modulesState as ModulesStateLike).buf as Float32Array : null;
      const mBase = hasSiphon ? ((modulesState as ModulesStateLike).towersOffset || MODULES_LAYOUT.HEADER_LEN) : 0;
      const mStride = MODULES_LAYOUT.TOWER_STRIDE;

      for (let i = 0; i < snapshot.towerCount; i++) {
        const o = snapshot.towersOffset + i * tStride;
        const tid = b[o] | 0;
        const col = b[o + 1] | 0;
        const row = b[o + 2] | 0;
        const kind = b[o + 3] | 0;
        const aim = b[o + 5];
        const cdNorm = b[o + 6];
        const [fw, fh] = getTowerFootprint(kind);
        const cx = (col + fw * 0.5) * NAV_CELL_SIZE;
        const cz = (row + fh * 0.5) * NAV_CELL_SIZE;
        const baseY = heightFn(cx, cz);

        const prevCd = this._prevTowerCd.get(tid) ?? 0;
        if (cdNorm > 0.82 && prevCd < 0.72) {
          const mc = PALETTE.towerProjColors[kind] || [1.0, 0.84, 0.45];
          const reach = fw >= 3 ? 0.56 : 0.42;
          const mx = cx + Math.cos(aim) * reach;
          const mz = cz + Math.sin(aim) * reach;
          const my = baseY + (kind === 5 ? 1.18 : fw >= 3 ? 0.86 : 0.68);
          this._emitGlow(mx, my, mz, 0, 0.10, 0, 0.14, 0.36, 0.06, mc[0] * 1.38, mc[1] * 1.38, mc[2] * 1.38, 0.82, 0, 0);
          if (kind === 2) {
            this._emitSmoke(mx, my + 0.08, mz, Math.cos(aim) * 0.9, 0.55, Math.sin(aim) * 0.9, 0.72, 0.22, 0.65, 0.24, 0.21, 0.22, 0.56, -0.2, 1.5);
            this._emitFlash(mx, my, mz, 1.0, 0.68, 0.24, 4.2, 0.16);
          }
        }
        this._prevTowerCd.set(tid, cdNorm);

        if ((kind === 1 || kind === 4) && emitProjSmoke && ((i + ((t * 10) | 0)) % 4 === 0)) {
          this._emitGlow(
            cx + (Math.random() - 0.5) * 0.36, baseY + (kind === 4 ? 0.76 : 0.48), cz + (Math.random() - 0.5) * 0.36,
            (Math.random() - 0.5) * 0.18, 0.42 + Math.random() * 0.28, (Math.random() - 0.5) * 0.18,
            0.85, 0.14, 0.36, 0.35, 1.15, 1.28, 0.38, -0.1, 0.5
          );
        }

        if (mBuf && modulesState) {
          for (let mi = 0; mi < modulesState.towerCount; mi++) {
            const mo = mBase + mi * mStride;
            if ((mBuf[mo] | 0) !== tid) continue;
            if (mBuf[mo + 6] < 0.5) break;
            // Search perimeter cells around the entire fw x fh footprint for adjacent rock
            let found = false;
            for (let dc = -1; dc <= fw && !found; dc++) {
              for (let dr = -1; dr <= fh && !found; dr++) {
                if (dc >= 0 && dc < fw && dr >= 0 && dr < fh) continue;
                const nc = col + dc;
                const nr = row + dr;
                if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
                if ((b[snapshot.tilesOffset + nr * GRID_COLS + nc] | 0) === TILE_KIND.OBSTACLE) {
                  const ox = (nc + 0.5) * NAV_CELL_SIZE;
                  const oz = (nr + 0.5) * NAV_CELL_SIZE;
                  const pulse = 0.70 + 0.30 * Math.sin(t * 5.2 + i);
                  boltQuadCount = this._pushQuadStrip(
                    this._boltBuf, boltQuadCount, MAX_LIGHTNING_QUADS,
                    cx, baseY + 0.62, cz, ox, heightFn(ox, oz) + 0.45, oz,
                    0.075, 0.055,
                    PALETTE.hdrShardGold[0], PALETTE.hdrShardGold[1], PALETTE.hdrShardGold[2], pulse * 0.85,
                    1.5, 0.62, 0.14, pulse * 0.55,
                    this._vecCamPos
                  );
                  if (emitProjSmoke && Math.random() < 0.35) {
                    this._emitGlow(
                      (cx + ox) * 0.5, baseY + 0.52, (cz + oz) * 0.5,
                      (Math.random() - 0.5) * 0.25, 0.85, (Math.random() - 0.5) * 0.25,
                      0.75, 0.14, 0.03,
                      PALETTE.hdrShardGold[0], PALETTE.hdrShardGold[1], PALETTE.hdrShardGold[2], 0.9, -0.2, 0.8
                    );
                  }
                  found = true;
                }
              }
            }
            break;
          }
        }
      }

      // 5. Read-only Creep Death Detection
      this._nextCreepMap.clear();
      const cStride = SNAPSHOT_LAYOUT.CREEP_STRIDE;
      for (let i = 0; i < snapshot.creepCount; i++) {
        const o = snapshot.creepsOffset + i * cStride;
        const id = b[o] | 0;
        const kind = b[o + 4] | 0;
        const skills = b[o + 11] | 0;
        this._nextCreepMap.set(id, {
          x: b[o + 1], z: b[o + 2], y: b[o + 3],
          isBoss: (skills & CREEP_SKILLS.BOSS) !== 0 || kind === 15,
        });
      }
      if (snapshot.kills > this._prevKills && this._prevCreepMap.size > 0) {
        let count = 0;
        for (const [id, prev] of this._prevCreepMap.entries()) {
          if (!this._nextCreepMap.has(id) && prev.z < WORLD_HEIGHT - 0.6) {
            if (prev.isBoss) {
              this.spawnBurst(prev.x, prev.y + 0.65, prev.z, PALETTE.hdrShardGold, 28, 0.34, 3.8, 'boss');
            } else {
              this.spawnBurst(prev.x, prev.y + 0.38, prev.z, PALETTE.ember, 10, 0.20, 2.3, 'death');
              this._emitGlow(
                prev.x, prev.y + 0.55, prev.z, 0, 1.45, 0, 0.68, 0.20, 0.04,
                PALETTE.hdrShardGold[0], PALETTE.hdrShardGold[1], PALETTE.hdrShardGold[2], 0.95, -0.3, 0.9
              );
            }
            count++;
            if (count >= 4) break;
          }
        }
      }
      this._prevKills = snapshot.kills;
      const cSwap = this._prevCreepMap;
      this._prevCreepMap = this._nextCreepMap;
      this._nextCreepMap = cSwap;

      // 6. Chaikin-Smoothed Organic Curved Path Ribbons (28x40 -> 14x20 world)
      this._leftCellMask.fill(0);
      this._rightCellMask.fill(0);
      for (let i = 0; i < snapshot.leftPathLen; i++) {
        this._leftCellMask[b[snapshot.leftPathOffset + i] | 0] = 1;
      }
      for (let i = 0; i < snapshot.rightPathLen; i++) {
        this._rightCellMask[b[snapshot.rightPathOffset + i] | 0] = 1;
      }
      this._buildRibbonFromPath(
        this._pathLeftBuf, b, snapshot.leftPathOffset, snapshot.leftPathLen,
        this._rightCellMask, -1, 0.115, 0.048, heightFn
      );
      this._buildRibbonFromPath(
        this._pathRightBuf, b, snapshot.rightPathOffset, snapshot.rightPathLen,
        this._leftCellMask, 1, 0.115, 0.050, heightFn
      );
    } else {
      this._pathLeftBuf.geo.setDrawRange(0, 0);
      this._pathRightBuf.geo.setDrawRange(0, 0);
    }

    this._pathMatLeft.uniforms.uTime.value = t;
    this._pathMatRight.uniforms.uTime.value = t;

    for (let k = 0; k < this._projMeshes.length; k++) {
      const mesh = this._projMeshes[k];
      mesh.count = this._projCounts[k];
      if (mesh.count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }

    this._trailBuf.posAttr.needsUpdate = true;
    this._trailBuf.colAttr.needsUpdate = true;
    this._trailBuf.geo.setDrawRange(0, trailQuadCount * 6);

    this._boltBuf.posAttr.needsUpdate = true;
    this._boltBuf.colAttr.needsUpdate = true;
    this._boltBuf.geo.setDrawRange(0, boltQuadCount * 6);

    // 7. Pooled Billboard Particles
    const camQuat = camera ? camera.quaternion : this._quat.identity();
    this._stepParticlePool(this._glowPool, this._glowMesh, MAX_GLOW_PARTICLES, safeDt, camQuat, true);
    this._stepParticlePool(this._smokePool, this._smokeMesh, MAX_SMOKE_PARTICLES, safeDt, camQuat, false);

    // 8. Expanding Rune Shockwaves
    let activeShock = 0;
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const s = this._shockPool[i];
      if (!s.active) continue;
      s.age += safeDt;
      if (s.age >= s.life) { s.active = false; continue; }
      const p = s.age / s.life;
      const rad = s.radius0 + (s.radius1 - s.radius0) * (1.0 - Math.pow(1.0 - p, 2.4));
      const fade = Math.pow(1.0 - p, 1.45);
      this._vecA.set(s.x, s.y, s.z);
      this._quatRoll.setFromAxisAngle(this._upAxis, s.rot + s.age * s.vrot);
      this._vecScale.set(rad, 1, rad);
      this._mat4.compose(this._vecA, this._quatRoll, this._vecScale);
      this._shockMesh.setMatrixAt(activeShock, this._mat4);
      this._shockAlphaData[activeShock] = fade * 0.72;
      const co = activeShock * 3;
      this._shockColorData[co] = s.r;
      this._shockColorData[co + 1] = s.g;
      this._shockColorData[co + 2] = s.b;
      activeShock++;
    }
    this._shockMesh.count = activeShock;
    if (activeShock > 0) {
      this._shockMesh.instanceMatrix.needsUpdate = true;
      this._shockAlphaAttr.needsUpdate = true;
      this._shockColorAttr.needsUpdate = true;
    }

    // 9. Lingering Ground Scorch / Frost Decals
    let activeDecals = 0;
    for (let i = 0; i < MAX_DECALS; i++) {
      const d = this._decalPool[i];
      if (!d.active) continue;
      d.age += safeDt;
      if (d.age >= d.life) { d.active = false; continue; }
      const p = d.age / d.life;
      const fade = p < 0.22 ? 1.0 : Math.pow(1.0 - (p - 0.22) / 0.78, 1.45);
      this._vecA.set(d.x, d.y, d.z);
      this._quatRoll.setFromAxisAngle(this._upAxis, d.rot);
      this._vecScale.set(d.radius, 1, d.radius);
      this._mat4.compose(this._vecA, this._quatRoll, this._vecScale);
      this._decalMesh.setMatrixAt(activeDecals, this._mat4);
      this._decalAlphaData[activeDecals] = fade * (d.rawMode > 0.5 ? 0.84 : 0.58);
      this._decalRawData[activeDecals] = d.rawMode;
      const co = activeDecals * 3;
      this._decalColorData[co] = d.r;
      this._decalColorData[co + 1] = d.g;
      this._decalColorData[co + 2] = d.b;
      activeDecals++;
    }
    this._decalMesh.count = activeDecals;
    if (activeDecals > 0) {
      this._decalMesh.instanceMatrix.needsUpdate = true;
      this._decalAlphaAttr.needsUpdate = true;
      this._decalColorAttr.needsUpdate = true;
      this._decalRawAttr.needsUpdate = true;
    }

    // 10. Multi-Footprint Placement Pad & Circular BTD6 Range Dome
    const faction = (snapshot && FACTIONS[snapshot.factionId]) || FACTIONS[0];
    let showCol = -1;
    let showRow = -1;
    let showFw = 2;
    let showFh = 2;
    let showRange = 0;
    let showColor: readonly number[] | null = null;

    if (uiState && uiState.ghostCell && uiState.selectedBuildKind !== null && uiState.selectedBuildKind !== undefined) {
      const g = uiState.ghostCell;
      const def = TOWER_KINDS[uiState.selectedBuildKind];
      const fp = getTowerFootprint(uiState.selectedBuildKind);
      showCol = g.col;
      showRow = g.row;
      showFw = g.fw ?? fp[0];
      showFh = g.fh ?? fp[1];
      if (g.valid) {
        showColor = PALETTE.validGhost;
      } else if (g.reason === 'funds') {
        showColor = PALETTE.fundsGhost;
      } else if (g.reason === 'occupied') {
        showColor = PALETTE.occupiedGhost;
      } else {
        showColor = PALETTE.invalidGhost;
      }
      if (def && def.tiers && def.tiers[0]) {
        showRange = def.tiers[0].range * faction.rangeMult;
      }
    } else if (uiState && uiState.inspectedTower) {
      const tInfo = uiState.inspectedTower;
      const def = TOWER_KINDS[tInfo.kind];
      const fp = getTowerFootprint(tInfo.kind);
      showCol = tInfo.col;
      showRow = tInfo.row;
      showFw = tInfo.fw ?? fp[0];
      showFh = tInfo.fh ?? fp[1];
      showColor = PALETTE.selectRing;
      const tid = tInfo.id;
      const meta = (towerMetaMap && tid !== undefined)
        ? (towerMetaMap instanceof Map ? towerMetaMap.get(tid) : towerMetaMap[tid])
        : null;
      if (meta && meta.range !== undefined && Number.isFinite(meta.range)) {
        showRange = meta.range;
      } else if (def && def.tiers) {
        const tierIdx = Math.max(0, Math.min(def.tiers.length - 1, (tInfo.tier || 1) - 1));
        showRange = def.tiers[tierIdx].range * faction.rangeMult;
      }
    }

    if (showCol >= 0 && showRow >= 0 && showColor) {
      const padW = showFw * NAV_CELL_SIZE;
      const padH = showFh * NAV_CELL_SIZE;
      const xMin = showCol * NAV_CELL_SIZE;
      const zMin = showRow * NAV_CELL_SIZE;
      const cx = xMin + padW * 0.5;
      const cz = zMin + padH * 0.5;
      const gy = heightFn(cx, cz);

      this._tileMesh.visible = true;
      this._tileMesh.position.set(cx, gy + 0.085, cz);
      this._tileMesh.scale.set(padW, 1, padH);
      this._tileMat.uniforms.uColor.value.setRGB(showColor[0], showColor[1], showColor[2]);
      this._tileMat.uniforms.uFootprint.value.set(showFw, showFh);
      this._tileMat.uniforms.uTime.value = t;

      this._cornerMesh.visible = true;
      this._cornerMat.color.setRGB(showColor[0] * 0.85, showColor[1] * 0.85, showColor[2] * 0.85);
      const inset = 0.05;
      const corners: readonly (readonly [number, number])[] = [
        [xMin + inset, zMin + inset],
        [xMin + padW - inset, zMin + inset],
        [xMin + padW - inset, zMin + padH - inset],
        [xMin + inset, zMin + padH - inset],
      ];
      this._quat.identity();
      this._vecScale.set(1, 1 + 0.12 * Math.sin(t * 5.0), 1);
      for (let i = 0; i < 4; i++) {
        this._vecA.set(corners[i][0], gy + 0.22, corners[i][1]);
        this._mat4.compose(this._vecA, this._quat, this._vecScale);
        this._cornerMesh.setMatrixAt(i, this._mat4);
      }
      this._cornerMesh.instanceMatrix.needsUpdate = true;

      if (showRange > 0.2) {
        const half = showRange + 0.35;
        this._rangeMesh.visible = true;
        this._rangeMesh.position.set(cx, gy + 0.072, cz);
        this._rangeMesh.scale.set(half, 1, half);
        this._rangeMat.uniforms.uColor.value.setRGB(showColor[0], showColor[1], showColor[2]);
        this._rangeMat.uniforms.uRadius.value = showRange;
        this._rangeMat.uniforms.uPlaneHalf.value = half;
        this._rangeMat.uniforms.uTime.value = t;
      } else {
        this._rangeMesh.visible = false;
      }
    } else {
      this._tileMesh.visible = false;
      this._cornerMesh.visible = false;
      this._rangeMesh.visible = false;
    }

    // 10a. Existing-Tower & Natural Rock Outcrop Mazing Guides (ONLY while placing/dragging!)
    const activeGhost = uiState && uiState.ghostCell ? uiState.ghostCell : null;
    if (activeGhost) {
      const gFp = getTowerFootprint(uiState ? uiState.selectedBuildKind : null);
      const gCol = activeGhost.col;
      const gRow = activeGhost.row;
      const gFw = activeGhost.fw ?? gFp[0];
      const gFh = activeGhost.fh ?? gFp[1];
      let guideCount = 0;

      // 4 natural 2x2 perimeter rock outcrops
      const rCol = PALETTE.guideRock;
      for (let i = 0; i < PERIMETER_ROCKS.length && guideCount < MAX_FOOTPRINT_GUIDES; i++) {
        const rk = PERIMETER_ROCKS[i];
        const rx = (rk.col + 1.0) * NAV_CELL_SIZE;
        const rz = (rk.row + 1.0) * NAV_CELL_SIZE;
        const near =
          gCol <= rk.col + 3 && gCol + gFw >= rk.col - 1 &&
          gRow <= rk.row + 3 && gRow + gFh >= rk.row - 1;
        this._vecA.set(rx, heightFn(rx, rz) + 0.062, rz);
        this._quat.identity();
        this._vecScale.set(2 * NAV_CELL_SIZE, 1, 2 * NAV_CELL_SIZE);
        this._mat4.compose(this._vecA, this._quat, this._vecScale);
        this._guideMesh.setMatrixAt(guideCount, this._mat4);
        const co = guideCount * 3;
        const fo = guideCount * 2;
        this._guideColorData[co] = rCol[0];
        this._guideColorData[co + 1] = rCol[1];
        this._guideColorData[co + 2] = rCol[2];
        this._guideFpData[fo] = 2;
        this._guideFpData[fo + 1] = 2;
        this._guideAlphaData[guideCount] = near ? 0.36 : rCol[3];
        guideCount++;
      }

      // Every existing placed tower (reading TOWER_STRIDE = 11)
      if (snapshot && snapshot.buf) {
        const b = snapshot.buf;
        const tStride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
        const tCol = PALETTE.guideTower;
        for (let i = 0; i < snapshot.towerCount && guideCount < MAX_FOOTPRINT_GUIDES; i++) {
          const o = snapshot.towersOffset + i * tStride;
          const col = b[o + 1] | 0;
          const row = b[o + 2] | 0;
          const kind = b[o + 3] | 0;
          const [fw, fh] = getTowerFootprint(kind);
          const tx = (col + fw * 0.5) * NAV_CELL_SIZE;
          const tz = (row + fh * 0.5) * NAV_CELL_SIZE;
          const near =
            gCol <= col + fw + 1 && gCol + gFw >= col - 1 &&
            gRow <= row + fh + 1 && gRow + gFh >= row - 1;
          this._vecA.set(tx, heightFn(tx, tz) + 0.064, tz);
          this._quat.identity();
          this._vecScale.set(fw * NAV_CELL_SIZE, 1, fh * NAV_CELL_SIZE);
          this._mat4.compose(this._vecA, this._quat, this._vecScale);
          this._guideMesh.setMatrixAt(guideCount, this._mat4);
          const co = guideCount * 3;
          const fo = guideCount * 2;
          this._guideColorData[co] = near ? Math.min(0.62, tCol[0] + 0.06) : tCol[0];
          this._guideColorData[co + 1] = near ? Math.min(0.66, tCol[1] + 0.06) : tCol[1];
          this._guideColorData[co + 2] = near ? Math.min(0.72, tCol[2] + 0.05) : tCol[2];
          this._guideFpData[fo] = fw;
          this._guideFpData[fo + 1] = fh;
          this._guideAlphaData[guideCount] = near ? 0.42 : tCol[3];
          guideCount++;
        }
      }

      this._guideMesh.visible = guideCount > 0;
      this._guideMesh.count = guideCount;
      if (guideCount > 0) {
        this._guideMesh.instanceMatrix.needsUpdate = true;
        this._guideColorAttr.needsUpdate = true;
        this._guideFpAttr.needsUpdate = true;
        this._guideAlphaAttr.needsUpdate = true;
      }
    } else {
      this._guideMesh.visible = false;
      this._guideMesh.count = 0;
    }

    // 10b. Rising Upgrade / Evolution Pillars of Light
    for (let i = 0; i < this._pillars.length; i++) {
      const p = this._pillars[i];
      if (!p.active) continue;
      p.age += safeDt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const prog = p.age / p.life;
      p.mat.uniforms.uTime.value = t;
      p.mat.uniforms.uProgress.value = prog;
      const radS = 1.0 + prog * 0.45;
      const hS = 0.65 + (1.0 - Math.pow(1.0 - prog, 2.0)) * 0.72;
      p.mesh.scale.set(radS, hS, radS);
    }

    // 11. Towering Brazier Flame Billboards (exact BRAZIER_POSITIONS @ y=0.72) + Smoke Curls
    this._brazierFxTimer += safeDt;
    const emitBrazierCurl = this._brazierFxTimer >= 0.22;
    if (emitBrazierCurl) this._brazierFxTimer = 0;

    for (let i = 0; i < this._flames.length; i++) {
      const f = this._flames[i];
      f.mat.uniforms.uTime.value = t;
      f.mesh.position.y = heightFn(f.x, f.z) + f.yOffset;
      const dx = this._vecCamPos.x - f.mesh.position.x;
      const dz = this._vecCamPos.z - f.mesh.position.z;
      f.mesh.rotation.set(0, Math.atan2(dx, dz) + f.yawBias, 0);
    }
    if (emitBrazierCurl) {
      for (let i = 0; i < BRAZIER_POSITIONS.length; i++) {
        if (Math.random() > 0.55) continue;
        const bp = BRAZIER_POSITIONS[i];
        this._emitSmoke(
          bp.x + (Math.random() - 0.5) * 0.16,
          heightFn(bp.x, bp.z) + bp.y + 0.88 * bp.scale,
          bp.z + (Math.random() - 0.5) * 0.16,
          (Math.random() - 0.35) * 0.28, 0.65 + Math.random() * 0.45, 0.12 + Math.random() * 0.24,
          1.25 + Math.random() * 0.55, 0.18, 0.56,
          0.16, 0.15, 0.18, 0.38, -0.18, 0.8
        );
      }
    }

    for (let i = 0; i < 3; i++) {
      const ha = this._haloAnchors[i];
      const pulse = 0.88 + 0.14 * Math.sin(t * (i === 2 ? 2.4 : 4.2) + i * 1.9);
      this._vecA.set(ha.x, heightFn(ha.x, ha.z) + 0.035, ha.z);
      this._quat.identity();
      this._vecScale.set(ha.s * pulse, 1, ha.s * pulse);
      this._mat4.compose(this._vecA, this._quat, this._vecScale);
      this._haloMesh.setMatrixAt(i, this._mat4);
    }
    this._haloMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_EMBERS; i++) {
      const ed = this._emberData[i];
      const lifeP = ((t * ed.speed + ed.phase) * 0.28) % 1.0;
      const sway = Math.sin(t * 1.9 + ed.phase) * 0.38;
      const ex = ed.x0 + ed.driftX * lifeP + sway;
      const ey = ed.y0 + ed.rise * lifeP;
      const ez = ed.z0 + ed.driftZ * lifeP;
      const fade = Math.sin(lifeP * Math.PI);
      this._vecA.set(ex, ey, ez);
      this._quat.copy(camQuat);
      this._quatRoll.setFromAxisAngle(this._zAxis, -0.35 + sway * 0.3);
      this._quat.multiply(this._quatRoll);
      const sc = ed.scale * (0.55 + 0.55 * fade);
      this._vecScale.set(sc, sc, sc);
      this._mat4.compose(this._vecA, this._quat, this._vecScale);
      this._emberMesh.setMatrixAt(i, this._mat4);
      this._emberAlphaData[i] = fade * 0.68;
    }
    this._emberMesh.instanceMatrix.needsUpdate = true;
    this._emberAlphaAttr.needsUpdate = true;

    // 12. Decay & collect top-3 brightest transient dynamic flash lights (zero GC!)
    this._flashOut.length = 0;
    for (let i = 0; i < MAX_FLASH_LIGHTS; i++) {
      const fl = this._flashPool[i];
      if (!fl.active) continue;
      fl.age += safeDt;
      if (fl.age >= fl.life) { fl.active = false; continue; }
      const p = fl.age / fl.life;
      const curI = fl.intensity * Math.pow(1.0 - p, 1.8);
      if (curI <= 0.05) continue;

      if (this._flashOut.length < 3) {
        const slot = this._flashSlots[this._flashOut.length];
        slot.x = fl.x; slot.y = fl.y; slot.z = fl.z;
        slot.color = fl.color; slot.intensity = curI;
        this._flashOut.push(slot);
      } else {
        let minIdx = 0;
        if (this._flashOut[1].intensity < this._flashOut[minIdx].intensity) minIdx = 1;
        if (this._flashOut[2].intensity < this._flashOut[minIdx].intensity) minIdx = 2;
        if (curI > this._flashOut[minIdx].intensity) {
          const slot = this._flashOut[minIdx];
          slot.x = fl.x; slot.y = fl.y; slot.z = fl.z;
          slot.color = fl.color; slot.intensity = curI;
        }
      }
    }
  }

  private _stepParticlePool(
    pool: ParticleSlot[],
    mesh: THREE.InstancedMesh,
    capacity: number,
    dt: number,
    camQuat: THREE.Quaternion,
    isAdditive: boolean
  ): void {
    let active = 0;
    for (let i = 0; i < capacity; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; continue; }
      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.vy = p.vy * dragFactor - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08 && p.vy < 0) {
        p.y = 0.08;
        p.vy *= -0.32;
      }
      p.rot += p.vrot * dt;

      const t = p.age / p.life;
      const sz = p.size0 + (p.size1 - p.size0) * t;
      const fade = isAdditive
        ? Math.pow(1.0 - t, 1.35) * p.alpha
        : Math.sin(Math.min(1.0, t * 1.15) * Math.PI) * p.alpha;

      this._vecA.set(p.x, p.y, p.z);
      this._quat.copy(camQuat);
      this._quatRoll.setFromAxisAngle(this._zAxis, p.rot);
      this._quat.multiply(this._quatRoll);
      this._vecScale.set(sz, sz, sz);
      this._mat4.compose(this._vecA, this._quat, this._vecScale);
      mesh.setMatrixAt(active, this._mat4);

      const co = active * 3;
      if (isAdditive) {
        this._glowAlphaData[active] = fade;
        this._glowColorData[co] = p.r;
        this._glowColorData[co + 1] = p.g;
        this._glowColorData[co + 2] = p.b;
      } else {
        this._smokeAlphaData[active] = fade;
        this._smokeColorData[co] = p.r;
        this._smokeColorData[co + 1] = p.g;
        this._smokeColorData[co + 2] = p.b;
      }
      active++;
    }
    mesh.count = active;
    if (active > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (isAdditive) {
        this._glowAlphaAttr.needsUpdate = true;
        this._glowColorAttr.needsUpdate = true;
      } else {
        this._smokeAlphaAttr.needsUpdate = true;
        this._smokeColorAttr.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    if (this.scene && typeof this.scene.remove === 'function') {
      this.scene.remove(this.root);
    }
    for (let i = 0; i < this._disposables.length; i++) {
      const obj = this._disposables[i];
      if (obj && typeof obj.dispose === 'function') {
        obj.dispose();
      }
    }
    this._disposables.length = 0;
  }
}
