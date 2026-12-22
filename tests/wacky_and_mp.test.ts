/**
 * Live pure-WASM tests for Wacky T3 Branches, Chimera Fusions, Anomalies, Brutal mode,
 * 4-2-0 crosspathing, and Multiplayer MatchSim (mp_*) via SimBridge.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { SimBridge } from '../src/code/engine/sim-bridge.ts';
import {
  AI_STYLES,
  ANOMALIES_CATALOG,
  BRANCHES_CATALOG,
  CHIMERAS_CATALOG,
  MERCS_CATALOG,
  MODULE_FLAGS,
  MODULES_CATALOG,
  MODULES_LAYOUT,
  ROSTER_LAYOUT,
  SNAPSHOT_LAYOUT,
  parseRosterView,
} from '../src/shared/constants.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wasmPath = path.join(rootDir, 'dist', 'cairnfall_sim.wasm');

test('Phase 2 wacky & multiplayer catalogs are complete with zero em/en-dashes', () => {
  assert.equal(MODULES_CATALOG.length, 14);
  assert.equal(MODULES_LAYOUT.TOWER_STRIDE, 11);
  assert.equal(SNAPSHOT_LAYOUT.TOWER_STRIDE, 11);
  assert.equal(MODULE_FLAGS.ALL, 0x3fff);
  assert.equal(Object.keys(BRANCHES_CATALOG).length, 20);
  assert.equal(CHIMERAS_CATALOG.length, 6);
  assert.equal(ANOMALIES_CATALOG.length, 8);
  assert.equal(MERCS_CATALOG.length, 7);
  assert.equal(AI_STYLES.length, 4);

  const json = JSON.stringify({ BRANCHES_CATALOG, CHIMERAS_CATALOG, ANOMALIES_CATALOG, MERCS_CATALOG, AI_STYLES });
  assert.ok(!json.includes('\u2014') && !json.includes('\u2013'), 'catalogs must not contain em/en-dashes');
});

test('Live WASM upgradePath, upgradeBranch, typed previewPlace, and all mp_* exports work end-to-end', async () => {
  assert.ok(fs.existsSync(wasmPath), 'dist/cairnfall_sim.wasm must be built');
  const sim = new SimBridge();
  const ok = await sim.loadWasm(fs.readFileSync(wasmPath));
  assert.equal(ok, true);

  // 1. Single-player 28x40 placement, 4-2-0 crosspath lock, and typed preview codes
  sim.init(0); // Drowned Oath (95s starting Shards, exclusive towers [13, 1, 8, 9, 4])
  sim.setModuleFlags(MODULE_FLAGS.BRANCHES | MODULE_FLAGS.CHIMERAS | MODULE_FLAGS.ANOMALIES);
  assert.equal(sim.getSnapshot().gold, 95);
  assert.ok(sim.placeTower(8, 12, 13) > 0); // 2x2 Harpoon Rail (25s) -> 70s left
  assert.ok(sim.placeTower(10, 12, 1) > 0); // 2x2 Brinewell (35s) -> 35s left

  // Upgrade Harpoon Rail path 0 -> T1 (30s) -> 5s left
  assert.equal(sim.upgradePath(8, 12, 0), true);
  assert.equal(sim.getSnapshot().gold, 5);

  // Typed preview code at 5s must report insufficient funds ('funds'), NOT 'blocks'
  const fundsPreview = sim.previewPlace(14, 12, 13);
  assert.equal(fundsPreview.valid, false);
  assert.equal(fundsPreview.reason, 'funds');
  assert.equal(fundsPreview.cost, 25);

  // Occupied cell preview must report 'occupied'
  const occPreview = sim.previewPlace(8, 12, 13);
  assert.equal(occPreview.valid, false);
  assert.equal(occPreview.reason, 'occupied');

  // Not enough Shards for further upgrades / branches yet -> clean rejection
  assert.equal(sim.upgradeBranch(10, 12, 1), false);
  assert.equal(sim.upgradeBranch(8, 12, 1), false);

  // 2. Multiplayer MatchSim round-trip via SimBridge
  const mpOk = sim.mpInit(
    [
      { factionId: 0, isAi: false, aiStyle: 0 },
      { factionId: 1, isAi: true, aiStyle: 3 }, // Brutal AI
    ],
    MODULE_FLAGS.ALL,
  );
  assert.equal(mpOk, true);

  // Place 2x2 Harpoon Rail (25s), upgrade path 0 (30s), start waves, send Ash-Hound Pack (25s -> +3 income)
  assert.ok(sim.mpPlaceTower(0, 8, 12, 13) > 0);
  assert.equal(sim.mpUpgradePath(0, 8, 12, 0), true);
  assert.equal(sim.mpStartWave(0), true);
  assert.equal(sim.mpStartWave(1), true);
  assert.equal(sim.mpSendMerc(0, 1, 0), true);

  for (let i = 0; i < 60; i++) sim.mpStep(1 / 60);

  const roster = sim.mpGetRoster();
  assert.equal(roster.playerCount, 2);
  assert.equal(roster.winnerId, -1);
  assert.equal(roster.buf.length, ROSTER_LAYOUT.HEADER_LEN + 2 * ROSTER_LAYOUT.PLAYER_STRIDE);
  assert.equal(roster.players[0].income, 3);
  assert.equal(roster.players[0].mercsSent, 1);

  const reparsed = parseRosterView(roster.buf);
  assert.equal(reparsed.playerCount, 2);

  // Switch camera view between P0 and P1
  sim.mpSetViewPlayer(0);
  const p0Snap = sim.mpGetSnapshot();
  assert.equal(p0Snap.factionId, 0);
  assert.equal(sim.mpGetModulesState().buf.length, MODULES_LAYOUT.HEADER_LEN + MODULES_LAYOUT.TOWER_STRIDE);
  // Check packed tower pathA === 1
  const tOff = p0Snap.towersOffset;
  assert.equal(p0Snap.buf[tOff + 8], 1);
  assert.equal(p0Snap.buf[tOff + 9], 0);
  assert.equal(p0Snap.buf[tOff + 10], 0);

  sim.mpSetViewPlayer(1);
  assert.equal(sim.mpGetSnapshot().factionId, 1);
});
