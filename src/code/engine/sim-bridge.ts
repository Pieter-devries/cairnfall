/**
 * Unified Pure Rust/WASM Simulation Bridge.
 * Loads dist/cairnfall_sim.wasm for zero-GC linear-memory simulation in both
 * browser (via fetch) and Node (via bytes). Pure headless (no DOM globals).
 */

import {
  parseModulesView,
  parseRosterView,
  parseSnapshotView,
  TOWER_KINDS,
} from '../../shared/constants.ts';
import type {
  ModulesView,
  RosterView,
  SnapshotView,
} from '../../shared/constants.ts';

export type PreviewReason = 'ok' | 'funds' | 'blocks' | 'occupied';

export interface PreviewPlaceResult {
  valid: boolean;
  delta: number;
  reason: PreviewReason;
  cost: number;
}

export interface MatchPlayerConfig {
  factionId: number;
  isAi: boolean;
  aiStyle: number;
}

interface CairnfallWasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  sim_init: (factionId: number) => void;
  sim_step: (dt: number) => void;
  sim_start_wave: () => number;
  sim_preview_place: (col: number, row: number, kindId: number) => number;
  sim_place_tower: (col: number, row: number, kindId: number) => number;
  sim_upgrade_tower: (col: number, row: number) => number;
  sim_upgrade_path: (col: number, row: number, path: number) => number;
  sim_sell_tower: (col: number, row: number) => number;
  sim_pack_snapshot: () => number;
  sim_snapshot_ptr: () => number;
  sim_set_module_flags: (flags: number) => void;
  sim_get_module_flags: () => number;
  sim_set_targeting: (col: number, row: number, mode: number) => number;
  sim_install_modifier: (col: number, row: number, modId: number) => number;
  sim_toggle_siphon: (col: number, row: number) => number;
  sim_pick_relic: (choiceIdx: number) => number;
  sim_cast_power: (powerId: number, col: number, row: number) => number;
  sim_set_ascension: (heat: number) => void;
  sim_pack_modules_state: () => number;
  sim_modules_ptr: () => number;
  sim_upgrade_branch: (col: number, row: number, branch: number) => number;
  sim_fuse_towers: (c1: number, r1: number, c2: number, r2: number) => number;
  mp_init: (
    p0f: number, p0a: number, p0s: number,
    p1f: number, p1a: number, p1s: number,
    p2f: number, p2a: number, p2s: number,
    p3f: number, p3a: number, p3s: number,
    count: number,
    moduleFlags: number,
  ) => number;
  mp_step: (dt: number) => void;
  mp_start_wave: (playerId: number) => number;
  mp_place_tower: (playerId: number, col: number, row: number, kind: number) => number;
  mp_upgrade_tower: (playerId: number, col: number, row: number) => number;
  mp_upgrade_path: (playerId: number, col: number, row: number, path: number) => number;
  mp_upgrade_branch: (playerId: number, col: number, row: number, branch: number) => number;
  mp_fuse_towers: (playerId: number, c1: number, r1: number, c2: number, r2: number) => number;
  mp_sell_tower: (playerId: number, col: number, row: number) => number;
  mp_send_merc: (fromId: number, toId: number, mercId: number) => number;
  mp_cast_power: (playerId: number, powerId: number, col: number, row: number) => number;
  mp_set_view_player: (playerId: number) => void;
  mp_pack_snapshot: () => number;
  mp_snapshot_ptr: () => number;
  mp_pack_roster: () => number;
  mp_roster_ptr: () => number;
  mp_pack_modules_state: () => number;
  mp_modules_ptr: () => number;
}

export class SimBridge {
  runtime: 'unloaded' | 'rust-wasm';
  wasm: CairnfallWasmExports | null;
  memory: WebAssembly.Memory | null;
  pendingInitFaction: number | null;
  pendingModuleFlags: number | null;

  constructor() {
    this.runtime = 'unloaded';
    this.wasm = null;
    this.memory = null;
    this.pendingInitFaction = null;
    this.pendingModuleFlags = null;
  }

  private requireWasm(): CairnfallWasmExports {
    if (!this.wasm || !this.memory) {
      throw new Error('Cairnfall WASM kernel not loaded. Call loadWasm() first.');
    }
    return this.wasm;
  }

  /**
   * Instantiates the compiled Rust WASM simulation kernel.
   * Safe to call in both browser (via fetch URL) and Node (via BufferSource).
   */
  async loadWasm(wasmUrlOrBytes: string | ArrayBuffer | ArrayBufferView = 'dist/cairnfall_sim.wasm'): Promise<boolean> {
    try {
      let bytes: BufferSource | null = null;
      if (wasmUrlOrBytes instanceof ArrayBuffer || ArrayBuffer.isView(wasmUrlOrBytes)) {
        bytes = wasmUrlOrBytes as BufferSource;
      } else if (typeof fetch === 'function') {
        const resp = await fetch(wasmUrlOrBytes);
        if (!resp.ok) return false;
        bytes = await resp.arrayBuffer();
      }
      if (!bytes) return false;

      const { instance } = await WebAssembly.instantiate(bytes, {});
      const exports = instance.exports as CairnfallWasmExports;
      if (typeof exports.sim_init !== 'function') return false;
      this.wasm = exports;
      this.memory = exports.memory;
      this.runtime = 'rust-wasm';
      const initFaction = this.pendingInitFaction !== null ? this.pendingInitFaction : 0;
      this.wasm.sim_init(initFaction);
      if (this.pendingModuleFlags !== null) {
        this.wasm.sim_set_module_flags(this.pendingModuleFlags);
      }
      return true;
    } catch {
      this.runtime = 'unloaded';
      this.wasm = null;
      this.memory = null;
      return false;
    }
  }

  init(factionId: number): void {
    const fid = factionId | 0;
    this.pendingInitFaction = fid;
    if (this.wasm) {
      this.wasm.sim_init(fid);
    }
  }

  step(dt: number): void {
    this.requireWasm().sim_step(dt);
  }

  startWave(): boolean {
    return this.requireWasm().sim_start_wave() === 1;
  }

  previewPlace(col: number, row: number, kindId: number): PreviewPlaceResult {
    const code = this.requireWasm().sim_preview_place(col | 0, row | 0, kindId | 0);
    const cost = TOWER_KINDS[kindId]?.tiers?.[0]?.cost ?? 0;
    if (code >= 1000) return { valid: true, delta: code - 1000, reason: 'ok', cost };
    if (code === -3) return { valid: false, delta: 0, reason: 'funds', cost };
    if (code === -2) return { valid: false, delta: 0, reason: 'blocks', cost };
    return { valid: false, delta: 0, reason: 'occupied', cost };
  }

  placeTower(col: number, row: number, kindId: number): number {
    return this.requireWasm().sim_place_tower(col | 0, row | 0, kindId | 0);
  }

  upgradeTower(col: number, row: number): boolean {
    return this.requireWasm().sim_upgrade_tower(col | 0, row | 0) === 1;
  }

  upgradePath(col: number, row: number, path: number): boolean {
    return this.requireWasm().sim_upgrade_path(col >>> 0, row >>> 0, path >>> 0) === 1;
  }

  sellTower(col: number, row: number): number {
    return this.requireWasm().sim_sell_tower(col | 0, row | 0);
  }

  getSnapshot(): SnapshotView {
    const w = this.requireWasm();
    const len = w.sim_pack_snapshot() >>> 0;
    const ptr = w.sim_snapshot_ptr() >>> 0;
    const view = new Float32Array(w.memory.buffer, ptr, len);
    return parseSnapshotView(view);
  }

  setModuleFlags(flags: number): void {
    const f = flags >>> 0;
    this.pendingModuleFlags = f;
    if (this.wasm) {
      this.wasm.sim_set_module_flags(f);
    }
  }

  getModuleFlags(): number {
    if (!this.wasm) return this.pendingModuleFlags ?? 0;
    return this.wasm.sim_get_module_flags() >>> 0;
  }

  setTargeting(col: number, row: number, mode: number): boolean {
    return this.requireWasm().sim_set_targeting(col >>> 0, row >>> 0, mode >>> 0) === 1;
  }

  installModifier(col: number, row: number, modId: number): boolean {
    return this.requireWasm().sim_install_modifier(col >>> 0, row >>> 0, modId >>> 0) === 1;
  }

  toggleSiphon(col: number, row: number): boolean {
    return this.requireWasm().sim_toggle_siphon(col >>> 0, row >>> 0) === 1;
  }

  pickRelic(choiceIdx: number): boolean {
    return this.requireWasm().sim_pick_relic(choiceIdx >>> 0) === 1;
  }

  castPower(powerId: number, col: number, row: number): boolean {
    return this.requireWasm().sim_cast_power(powerId >>> 0, col | 0, row | 0) === 1;
  }

  setAscension(heat: number): void {
    this.requireWasm().sim_set_ascension(heat >>> 0);
  }

  getModulesState(): ModulesView {
    const w = this.requireWasm();
    const len = w.sim_pack_modules_state() >>> 0;
    const ptr = w.sim_modules_ptr() >>> 0;
    const view = new Float32Array(w.memory.buffer, ptr, len);
    return parseModulesView(view);
  }

  upgradeBranch(col: number, row: number, branch: number): boolean {
    return this.requireWasm().sim_upgrade_branch(col >>> 0, row >>> 0, branch >>> 0) === 1;
  }

  fuseTowers(c1: number, r1: number, c2: number, r2: number): number {
    return this.requireWasm().sim_fuse_towers(c1 >>> 0, r1 >>> 0, c2 >>> 0, r2 >>> 0) >>> 0;
  }

  // -------------------------------------------------------------------------
  // Multiplayer Parallel-Pass (Wintermaul Wars) Wrappers
  // -------------------------------------------------------------------------

  mpInit(players: readonly MatchPlayerConfig[], moduleFlags = 0): boolean {
    const w = this.requireWasm();
    const list = Array.isArray(players) ? players : [];
    const count = Math.max(2, Math.min(4, list.length));
    const p = (i: number): MatchPlayerConfig =>
      list[i] ?? { factionId: i % 4, isAi: i > 0, aiStyle: i % 4 };
    const p0 = p(0);
    const p1 = p(1);
    const p2 = p(2);
    const p3 = p(3);
    return (
      w.mp_init(
        p0.factionId | 0, p0.isAi ? 1 : 0, p0.aiStyle | 0,
        p1.factionId | 0, p1.isAi ? 1 : 0, p1.aiStyle | 0,
        p2.factionId | 0, p2.isAi ? 1 : 0, p2.aiStyle | 0,
        p3.factionId | 0, p3.isAi ? 1 : 0, p3.aiStyle | 0,
        count,
        moduleFlags >>> 0,
      ) === 1
    );
  }

  mpStep(dt: number): void {
    this.requireWasm().mp_step(dt);
  }

  mpStartWave(playerId: number): boolean {
    return this.requireWasm().mp_start_wave(playerId >>> 0) === 1;
  }

  mpPlaceTower(playerId: number, col: number, row: number, kind: number): number {
    return this.requireWasm().mp_place_tower(playerId >>> 0, col | 0, row | 0, kind >>> 0) >>> 0;
  }

  mpUpgradeTower(playerId: number, col: number, row: number): boolean {
    return this.requireWasm().mp_upgrade_tower(playerId >>> 0, col >>> 0, row >>> 0) === 1;
  }

  mpUpgradePath(playerId: number, col: number, row: number, path: number): boolean {
    return this.requireWasm().mp_upgrade_path(playerId >>> 0, col >>> 0, row >>> 0, path >>> 0) === 1;
  }

  mpUpgradeBranch(playerId: number, col: number, row: number, branch: number): boolean {
    return this.requireWasm().mp_upgrade_branch(playerId >>> 0, col >>> 0, row >>> 0, branch >>> 0) === 1;
  }

  mpFuseTowers(playerId: number, c1: number, r1: number, c2: number, r2: number): number {
    return this.requireWasm().mp_fuse_towers(playerId >>> 0, c1 >>> 0, r1 >>> 0, c2 >>> 0, r2 >>> 0) >>> 0;
  }

  mpSellTower(playerId: number, col: number, row: number): number {
    return this.requireWasm().mp_sell_tower(playerId >>> 0, col >>> 0, row >>> 0) >>> 0;
  }

  mpSendMerc(fromId: number, toId: number, mercId: number): boolean {
    return this.requireWasm().mp_send_merc(fromId >>> 0, toId >>> 0, mercId >>> 0) === 1;
  }

  mpCastPower(playerId: number, powerId: number, col: number, row: number): boolean {
    return this.requireWasm().mp_cast_power(playerId >>> 0, powerId >>> 0, col | 0, row | 0) === 1;
  }

  mpSetViewPlayer(playerId: number): void {
    this.requireWasm().mp_set_view_player(playerId >>> 0);
  }

  mpGetSnapshot(): SnapshotView {
    const w = this.requireWasm();
    const len = w.mp_pack_snapshot() >>> 0;
    const ptr = w.mp_snapshot_ptr() >>> 0;
    const view = new Float32Array(w.memory.buffer, ptr, len);
    return parseSnapshotView(view);
  }

  mpGetRoster(): RosterView {
    const w = this.requireWasm();
    const len = w.mp_pack_roster() >>> 0;
    const ptr = w.mp_roster_ptr() >>> 0;
    const view = new Float32Array(w.memory.buffer, ptr, len);
    return parseRosterView(view);
  }

  mpGetModulesState(): ModulesView {
    const w = this.requireWasm();
    const len = w.mp_pack_modules_state() >>> 0;
    const ptr = w.mp_modules_ptr() >>> 0;
    const view = new Float32Array(w.memory.buffer, ptr, len);
    return parseModulesView(view);
  }
}
