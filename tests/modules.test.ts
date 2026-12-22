/**
 * Live pure-WASM test suite for all 14 pluggable Cairnfall modules.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { SimBridge } from '../src/code/engine/sim-bridge.ts';
import {
  MODULE_FLAGS,
  MODULES_CATALOG,
  MODULES_LAYOUT,
  MODIFIERS_CATALOG,
  MUTATORS_CATALOG,
  POWERS_CATALOG,
  RELICS_CATALOG,
  TARGETING_MODES,
  VETERANCY_RANKS,
  parseModulesView,
} from '../src/shared/constants.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wasmPath = path.join(rootDir, 'dist', 'cairnfall_sim.wasm');

test('Module catalogs & layouts are complete and free of em/en-dashes', () => {
  assert.equal(MODULES_LAYOUT.HEADER_LEN, 15);
  assert.equal(MODULES_LAYOUT.TOWER_STRIDE, 11);
  assert.equal(MODULE_FLAGS.ALL, 0x3fff);
  assert.equal(MODULES_CATALOG.length, 14);
  assert.equal(MODIFIERS_CATALOG.length, 8);
  assert.equal(RELICS_CATALOG.length, 12);
  assert.equal(POWERS_CATALOG.length, 3);
  assert.equal(MUTATORS_CATALOG.length, 6);
  assert.equal(TARGETING_MODES.length, 5);
  assert.equal(VETERANCY_RANKS.length, 5);

  const json = JSON.stringify({
    MODULES_CATALOG,
    MODIFIERS_CATALOG,
    RELICS_CATALOG,
    POWERS_CATALOG,
    MUTATORS_CATALOG,
    TARGETING_MODES,
    VETERANCY_RANKS,
  });
  assert.ok(!json.includes('\u2014') && !json.includes('\u2013'), 'module catalogs must not contain em/en-dashes');
});

test('Unloaded SimBridge preserves pending module flags and rejects calls without WASM', () => {
  const sim = new SimBridge();
  sim.init(0);
  sim.setModuleFlags(MODULE_FLAGS.ALL);
  assert.equal(sim.getModuleFlags(), MODULE_FLAGS.ALL);
  assert.equal(sim.runtime, 'unloaded');
  assert.throws(() => sim.placeTower(4, 10, 0), /WASM/i);
});

test('Live WASM dist/cairnfall_sim.wasm supports all 14 modular exports via SimBridge', async () => {
  assert.ok(fs.existsSync(wasmPath), 'dist/cairnfall_sim.wasm must be built');
  const sim = new SimBridge();
  const ok = await sim.loadWasm(fs.readFileSync(wasmPath));
  assert.equal(ok, true);
  assert.equal(sim.runtime, 'rust-wasm');

  // Vanilla default is MOD_NONE (rejects all module actions)
  sim.init(1); // Arc-Saints (exclusive towers [10, 11, 2, 12, 5])
  assert.equal(sim.getModuleFlags(), MODULE_FLAGS.NONE);
  assert.ok(sim.placeTower(2, 10, 10) > 0); // 2x2 Spark-Repeater adjacent to rock (0, 10)
  assert.equal(sim.setTargeting(2, 10, 2), false);
  assert.equal(sim.installModifier(2, 10, 1), false);
  assert.equal(sim.toggleSiphon(2, 10), false);

  // Reset cleanly, enable ALL 14 modules and set Ascension Heat 5 BEFORE building (lowers starting Shards 95 -> 80)
  sim.init(1);
  sim.setModuleFlags(MODULE_FLAGS.ALL);
  assert.equal(sim.getModuleFlags(), MODULE_FLAGS.ALL);
  const baseGold = sim.getSnapshot().gold;
  sim.setAscension(5);
  const heatGold = sim.getSnapshot().gold;
  assert.equal(baseGold, 95);
  assert.equal(heatGold, 80);

  // Build 2x2 Spark-Repeater (25s) adjacent to rock (0,10) -> 55s left
  assert.ok(sim.placeTower(2, 10, 10) > 0);
  assert.equal(sim.getSnapshot().gold, 55);

  // Targeting + Modifier + Siphon (55 - 20 - 18 = 17s left)
  assert.equal(sim.setTargeting(2, 10, 4), true); // Air First
  assert.equal(sim.installModifier(2, 10, 1), true); // Serrated (20s)
  assert.equal(sim.installModifier(2, 10, 3), true); // Farsight (18s)
  assert.equal(sim.installModifier(2, 10, 2), false); // 3rd socket rejected
  assert.equal(sim.toggleSiphon(2, 10), true); // Adjacent to (0,10) 2x2 rock

  // Powers blocked in Prep, allowed in WaveActive
  assert.equal(sim.castPower(0, 14, 14), false);
  assert.equal(sim.startWave(), true);
  assert.equal(sim.castPower(2, 2, 10), true); // Galvanic Overclock

  // Step briefly and validate packed modules buffer
  for (let i = 0; i < 60; i++) sim.step(1 / 60);
  const state = sim.getModulesState();
  assert.equal(state.flags, MODULE_FLAGS.ALL);
  assert.equal(state.heat, 5);
  assert.equal(state.towerCount, 1);
  assert.ok(state.formationCount >= 1); // Keystone Watch adjacent to rock
  assert.ok(state.powerCds[2] > 0);
  assert.equal(state.buf.length, MODULES_LAYOUT.HEADER_LEN + MODULES_LAYOUT.TOWER_STRIDE);

  const o = state.towersOffset;
  assert.equal(state.buf[o + 1] | 0, 4); // Air First
  assert.equal(state.buf[o + 3] | 0, 1); // Serrated
  assert.equal(state.buf[o + 4] | 0, 3); // Farsight
  assert.equal(state.buf[o + 6], 1); // Siphoning
  assert.equal(state.buf[o + 8] | 0, 0); // branch
  assert.equal(state.buf[o + 9] | 0, 0); // chimera
  assert.equal(state.buf[o + 10] | 0, 0); // anomaly

  // Verify parseModulesView direct round-trip
  const reparsed = parseModulesView(state.buf);
  assert.equal(reparsed.towerCount, 1);
  assert.equal(reparsed.heat, 5);

  // Back to NONE disables flags cleanly
  sim.setModuleFlags(MODULE_FLAGS.NONE);
  assert.equal(sim.getModuleFlags(), MODULE_FLAGS.NONE);
});
