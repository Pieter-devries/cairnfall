/**
 * Adversarial Red-Team Pure-WASM Simulation Fuzz Suite (28x40 Multi-Footprint + 4-2-0).
 * Owned by @qa-sim-breaker.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { SimBridge } from '../../../src/code/engine/sim-bridge.ts';
import type { SnapshotView } from '../../../src/shared/constants.ts';
import {
  GOAL_CELL,
  GRID_COLS,
  GRID_ROWS,
  SPAWN_LEFT,
  SPAWN_RIGHT,
} from '../../../src/shared/constants.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..', '..');
const wasmPath = path.join(rootDir, 'dist', 'cairnfall_sim.wasm');

function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

function assertSnapshotInvariants(snap: SnapshotView, label: string): void {
  assert.ok(Number.isFinite(snap.gold) && snap.gold >= 0, `${label}: invalid gold ${snap.gold}`);
  assert.ok(Number.isFinite(snap.lives) && snap.lives >= 0 && snap.lives <= 100, `${label}: invalid lives ${snap.lives}`);
  assert.ok(Number.isInteger(snap.wave) && snap.wave >= 0, `${label}: invalid wave ${snap.wave}`);
  assert.ok(Number.isInteger(snap.kills) && snap.kills >= 0, `${label}: invalid kills ${snap.kills}`);
  assert.ok(snap.avgPathLen >= 0 && Number.isFinite(snap.avgPathLen), `${label}: invalid avgPathLen ${snap.avgPathLen}`);
  for (let i = 0; i < snap.buf.length; i += 1) {
    assert.ok(Number.isFinite(snap.buf[i]), `${label}: non-finite snapshot float at index ${i}: ${snap.buf[i]}`);
  }
}

function runAdversarialSequence(sim: SimBridge): SnapshotView {
  const nextRand = makePrng(0x5eedbeef);
  sim.init(0);

  // 1. Out-of-bounds, negative, spawn/goal, and invalid kind/path attacks on 28x40 grid
  const hostileCoords: ReadonlyArray<readonly [number, number, number]> = [
    [-1, -1, 0],
    [-99, 5, 0],
    [GRID_COLS, 0, 0],
    [GRID_COLS - 1, 10, 2], // 3x3 overhang past right edge
    [10, GRID_ROWS, 0],
    [10, GRID_ROWS - 1, 2], // 3x3 overhang past bottom edge
    [9999, 9999, 0],
    [SPAWN_LEFT.col, SPAWN_LEFT.row, 0],
    [SPAWN_RIGHT.col, SPAWN_RIGHT.row, 0],
    [GOAL_CELL.col, GOAL_CELL.row, 0],
    [8, 8, -1], // negative kind
    [8, 8, 99], // invalid kind
  ];
  for (const [c, r, k] of hostileCoords) {
    sim.previewPlace(c, r, k);
    sim.placeTower(c, r, k);
    sim.upgradeTower(c, r);
    sim.upgradePath(c, r, k);
    sim.sellTower(c, r);
  }

  // 2. Seeded rapid build / upgrade / crosspath / sell / wave / hostile-dt fuzzing over 1,200 ticks
  const dts = [0, 1 / 60, 1 / 60, 1 / 60, 0.25];
  for (let tick = 0; tick < 1200; tick += 1) {
    if (tick % 30 === 0) {
      sim.startWave();
    }
    const op = nextRand() % 7;
    const col = (nextRand() % (GRID_COLS + 5)) - 2; // intentionally includes OOB [-2..30]
    const row = (nextRand() % (GRID_ROWS + 5)) - 2; // intentionally includes OOB [-2..42]
    const kind = nextRand() % 23; // covers all 20 unique towers plus invalid kinds 20..22
    if (op === 0 || op === 1) {
      sim.previewPlace(col, row, kind);
      sim.placeTower(col, row, kind);
    } else if (op === 2) {
      sim.upgradeTower(col, row);
    } else if (op === 3) {
      sim.upgradePath(col, row, nextRand() % 5); // intentionally includes invalid paths 3,4
    } else if (op === 4) {
      sim.sellTower(col, row);
    }

    const dt = dts[tick % dts.length];
    sim.step(dt);

    if (tick % 120 === 0) {
      assertSnapshotInvariants(sim.getSnapshot(), `tick=${tick}`);
    }
  }

  const finalSnap = sim.getSnapshot();
  assertSnapshotInvariants(finalSnap, 'final');
  return finalSnap;
}

test('Red-Team WASM fuzz: dist/cairnfall_sim.wasm is deterministic and survives hostile 28x40 + 4-2-0 inputs', async () => {
  assert.ok(fs.existsSync(wasmPath), 'dist/cairnfall_sim.wasm must be built');
  const bytes = fs.readFileSync(wasmPath);

  const simA = new SimBridge();
  assert.equal(await simA.loadWasm(bytes), true, 'simA should load WASM cleanly');
  assert.equal(simA.runtime, 'rust-wasm');
  const finalA = runAdversarialSequence(simA);

  const simB = new SimBridge();
  assert.equal(await simB.loadWasm(bytes), true, 'simB should load WASM cleanly');
  const finalB = runAdversarialSequence(simB);

  // Determinism check across two fresh WASM instances
  assert.equal(finalA.gold, finalB.gold, 'gold determinism mismatch');
  assert.equal(finalA.lives, finalB.lives, 'lives determinism mismatch');
  assert.equal(finalA.wave, finalB.wave, 'wave determinism mismatch');
  assert.equal(finalA.kills, finalB.kills, 'kills determinism mismatch');
  assert.equal(finalA.state, finalB.state, 'state determinism mismatch');
  assert.equal(finalA.towerCount, finalB.towerCount, 'towerCount determinism mismatch');
  assert.equal(finalA.creepCount, finalB.creepCount, 'creepCount determinism mismatch');
  assert.equal(finalA.buf.length, finalB.buf.length, 'snapshot length determinism mismatch');
});
