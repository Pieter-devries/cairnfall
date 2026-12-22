import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { bakeMergedModelBuffers, parseGlbArrayBuffer } from '../src/art/models/glb-loader.ts';
import { CairnfallRenderer } from '../src/art/renderer.ts';
import { SimBridge } from '../src/code/engine/sim-bridge.ts';
import { GameUIController } from '../src/code/ui/controller.ts';
import {
  ALL_MODEL_KEYS,
  CELL_COUNT,
  GOAL_CELL,
  GRID_COLS,
  GRID_ROWS,
  NAV_CELL_SIZE,
  PATH_UPGRADES,
  PERIMETER_ROCKS,
  SNAPSHOT_LAYOUT,
  SNAPSHOT_MAX_LEN,
  SPAWN_LEFT,
  SPAWN_RIGHT,
  TOWER_KINDS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  canUpgradePath,
  getFactionTowers,
  visualTierFromPaths,
} from '../src/shared/constants.ts';
import { createDevServer } from '../scripts/dev-server.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wasmPath = path.join(rootDir, 'dist', 'cairnfall_sim.wasm');

async function loadWasmSim(factionId = 0): Promise<SimBridge> {
  assert.ok(fs.existsSync(wasmPath), 'dist/cairnfall_sim.wasm must be built');
  const sim = new SimBridge();
  const ok = await sim.loadWasm(fs.readFileSync(wasmPath));
  assert.equal(ok, true, 'dist/cairnfall_sim.wasm must load cleanly');
  sim.init(factionId);
  return sim;
}

test('Sprint 5 28x40 grid, stride-11 snapshot, and 240-upgrade 4-2-0 contracts match', () => {
  assert.equal(GRID_COLS, 28);
  assert.equal(GRID_ROWS, 40);
  assert.equal(CELL_COUNT, 1120);
  assert.equal(NAV_CELL_SIZE, 0.5);
  assert.equal(WORLD_WIDTH, 14.0);
  assert.equal(WORLD_HEIGHT, 20.0);
  assert.equal(SNAPSHOT_LAYOUT.TOWER_STRIDE, 11);
  assert.equal(SNAPSHOT_MAX_LEN, 12288);
  assert.equal(TOWER_KINDS.length, 20);
  assert.equal(PATH_UPGRADES.length, 20);
  assert.equal(ALL_MODEL_KEYS.length, 40);
  for (let k = 0; k < 20; k++) {
    assert.equal(PATH_UPGRADES[k].length, 3);
    for (let p = 0; p < 3; p++) {
      assert.equal(PATH_UPGRADES[k][p].length, 4);
    }
  }
  assert.deepEqual(TOWER_KINDS[0].footprint, [2, 2]);
  assert.deepEqual(TOWER_KINDS[2].footprint, [3, 3]);
  assert.deepEqual(TOWER_KINDS[4].footprint, [3, 3]);
  assert.deepEqual(TOWER_KINDS[8].footprint, [3, 3]);
  assert.deepEqual(TOWER_KINDS[15].footprint, [3, 3]);
  assert.deepEqual(TOWER_KINDS[19].footprint, [3, 3]);
});

test('Four Orders expose 20 unique exclusive towers with ZERO overlap', () => {
  const seen = new Set<number>();
  const seenModels = new Set<string>();
  for (let factionId = 0; factionId < 4; factionId++) {
    const roster = getFactionTowers(factionId);
    assert.equal(roster.length, 5, `Order ${factionId} must have exactly 5 towers`);
    for (const t of roster) {
      assert.equal(t.factionId, factionId, `tower ${t.id} (${t.name}) must belong exclusively to Order ${factionId}`);
      assert.equal(seen.has(t.id), false, `duplicate tower id ${t.id} across Orders`);
      assert.equal(seenModels.has(t.model), false, `duplicate model key ${t.model} across Orders`);
      seen.add(t.id);
      seenModels.add(t.model);
    }
  }
  assert.equal(seen.size, 20);
  assert.equal(seenModels.size, 20);
});

test('BTD6 4-2-0 crosspath rules enforce max 2 paths, primary T4, secondary T2', () => {
  // Fresh tower can upgrade any path
  assert.equal(canUpgradePath([0, 0, 0], 0), true);
  assert.equal(canUpgradePath([0, 0, 0], 1), true);
  assert.equal(canUpgradePath([0, 0, 0], 2), true);

  // Two paths invested locks the 3rd
  assert.equal(canUpgradePath([1, 1, 0], 2), false);
  assert.equal(canUpgradePath([1, 1, 0], 0), true);
  assert.equal(canUpgradePath([1, 1, 0], 1), true);

  // Primary can reach T4, secondary caps at T2
  assert.equal(canUpgradePath([2, 2, 0], 0), true);
  assert.equal(canUpgradePath([2, 2, 0], 1), true);
  assert.equal(canUpgradePath([3, 2, 0], 0), true);
  assert.equal(canUpgradePath([3, 2, 0], 1), false);
  assert.equal(canUpgradePath([4, 2, 0], 0), false);
  assert.equal(canUpgradePath([4, 2, 0], 1), false);
  assert.equal(canUpgradePath([4, 2, 0], 2), false);

  // Invalid path index
  assert.equal(canUpgradePath([0, 0, 0], -1), false);
  assert.equal(canUpgradePath([0, 0, 0], 3), false);

  assert.equal(visualTierFromPaths([0, 0, 0]), 1);
  assert.equal(visualTierFromPaths([1, 1, 0]), 2);
  assert.equal(visualTierFromPaths([3, 2, 0]), 4);
  assert.equal(visualTierFromPaths([4, 2, 0]), 5);
});

test('All 40 Forma/Sculta GLB models parse cleanly with valid geometry & normals', () => {
  const modelsDir = path.join(rootDir, 'assets', 'models');
  let totalTris = 0;

  for (const key of ALL_MODEL_KEYS) {
    const filePath = path.join(modelsDir, `${key}.glb`);
    assert.ok(fs.existsSync(filePath), `Missing GLB file: ${key}.glb`);
    const buf = fs.readFileSync(filePath);
    const parsed = parseGlbArrayBuffer(buf);
    assert.ok(parsed.primitives.length >= 2, `${key}.glb should have multi-part Sculta geometry`);

    const baked = bakeMergedModelBuffers(parsed);
    assert.ok(baked.vertexCount >= 24, `${key}.glb has too few vertices`);
    assert.ok(baked.triangleCount >= 12, `${key}.glb has too few triangles`);
    totalTris += baked.triangleCount;

    // Verify every index is in-bounds, normals are unit vectors, and triangle winding matches outward normals (CCW)
    const stride = baked.stride || 11;
    assert.ok(stride === 11 || stride === 14, `${key}.glb unexpected vertex stride ${stride}`);
    assert.equal(
      baked.vertexData.length,
      baked.vertexCount * stride,
      `${key}.glb vertexData length mismatch for stride ${stride}`,
    );
    let dotSum = 0;
    for (let i = 0; i < baked.indexData.length; i += 3) {
      const i0 = baked.indexData[i];
      const i1 = baked.indexData[i + 1];
      const i2 = baked.indexData[i + 2];
      assert.ok(i0 < baked.vertexCount && i1 < baked.vertexCount && i2 < baked.vertexCount, `${key}.glb index out of bounds`);

      const o0: number = i0 * stride;
      const o1: number = i1 * stride;
      const o2: number = i2 * stride;
      const ux: number = baked.vertexData[o1] - baked.vertexData[o0];
      const uy: number = baked.vertexData[o1 + 1] - baked.vertexData[o0 + 1];
      const uz: number = baked.vertexData[o1 + 2] - baked.vertexData[o0 + 2];
      const vx: number = baked.vertexData[o2] - baked.vertexData[o0];
      const vy: number = baked.vertexData[o2 + 1] - baked.vertexData[o0 + 1];
      const vz: number = baked.vertexData[o2 + 2] - baked.vertexData[o0 + 2];
      const cx: number = uy * vz - uz * vy;
      const cy: number = uz * vx - ux * vz;
      const cz: number = ux * vy - uy * vx;
      const area2: number = Math.hypot(cx, cy, cz);
      assert.ok(area2 > 1e-7, `${key}.glb triangle ${i / 3} is degenerate (area2=${area2})`);
      const nx: number = baked.vertexData[o0 + 3] + baked.vertexData[o1 + 3] + baked.vertexData[o2 + 3];
      const ny: number = baked.vertexData[o0 + 4] + baked.vertexData[o1 + 4] + baked.vertexData[o2 + 4];
      const nz: number = baked.vertexData[o0 + 5] + baked.vertexData[o1 + 5] + baked.vertexData[o2 + 5];
      const nlen: number = Math.hypot(nx, ny, nz);
      const cosDot: number = nlen > 1e-6 ? (cx * nx + cy * ny + cz * nz) / (area2 * nlen) : 0;
      assert.ok(cosDot > -0.15, `${key}.glb triangle ${i / 3} has inverted winding (cosDot=${cosDot.toFixed(3)})`);
      dotSum += cosDot;
    }
    const meanDot = dotSum / baked.triangleCount;
    assert.ok(meanDot > 0.70, `${key}.glb mean winding alignment too low (${meanDot.toFixed(3)})`);
    for (let v = 0; v < baked.vertexCount; v++) {
      const o = v * stride;
      const nx = baked.vertexData[o + 3];
      const ny = baked.vertexData[o + 4];
      const nz = baked.vertexData[o + 5];
      const len = Math.hypot(nx, ny, nz);
      assert.ok(Math.abs(len - 1.0) < 0.05, `${key}.glb non-unit normal (${len})`);
    }
  }

  assert.ok(totalTris > 5000, `Expected >5000 total triangles across 28 models, got ${totalTris}`);
});

test('GLB parser rejects malformed binary input', () => {
  assert.throws(() => parseGlbArrayBuffer(new Uint8Array([1, 2, 3, 4])), /too short/);
  const badMagic = new Uint8Array(32);
  assert.throws(() => parseGlbArrayBuffer(badMagic), /Invalid GLB magic/);
});

test('Pure WASM SimBridge enforces 28x40 multi-footprint bounds, diagonal corner-seal anti-blocking, and typed preview codes', async () => {
  const sim = await loadWasmSim(0); // Drowned Oath (95s starting Shards, exclusive [13, 1, 8, 9, 4])
  assert.equal(sim.getSnapshot().gold, 95);

  // Spawns, goal, perimeter rocks, and OOB overhangs are rejected as 'occupied'
  assert.equal(sim.previewPlace(SPAWN_LEFT.col, SPAWN_LEFT.row, 13).reason, 'occupied');
  assert.equal(sim.previewPlace(SPAWN_RIGHT.col, SPAWN_RIGHT.row, 13).reason, 'occupied');
  assert.equal(sim.previewPlace(GOAL_CELL.col, GOAL_CELL.row, 13).reason, 'occupied');
  assert.equal(sim.previewPlace(PERIMETER_ROCKS[0].col, PERIMETER_ROCKS[0].row, 13).reason, 'occupied');
  assert.equal(sim.previewPlace(-1, 5, 13).reason, 'occupied');
  assert.equal(sim.previewPlace(GRID_COLS - 1, 10, 13).reason, 'occupied'); // 2x2 overhang
  assert.equal(sim.previewPlace(GRID_COLS - 2, 10, 8).reason, 'occupied'); // 3x3 overhang (Depth-Mortar)
  assert.equal(sim.placeTower(SPAWN_LEFT.col, SPAWN_LEFT.row, 13), 0);

  // 3x3 Depth-Mortar (50s) placement works cleanly and blocks partial overlap
  const mortarPreview = sim.previewPlace(12, 14, 8);
  assert.equal(mortarPreview.valid, true);
  assert.equal(mortarPreview.reason, 'ok');
  assert.equal(mortarPreview.cost, 50);
  assert.ok(sim.placeTower(12, 14, 8) > 0);
  assert.equal(sim.previewPlace(14, 15, 13).reason, 'occupied'); // overlaps bottom-right of 3x3

  // Now 45s left -> cannot afford another 50s Depth-Mortar -> 'funds'
  const fundsPreview = sim.previewPlace(2, 14, 8);
  assert.equal(fundsPreview.valid, false);
  assert.equal(fundsPreview.reason, 'funds');
  assert.equal(fundsPreview.cost, 50);

  // Diagonal corner-seal anti-blocking around 2x2 SPAWN_LEFT ([6..8, 0..2]) with 3 Harpoon Rails (75s <= 95s)
  sim.init(0);
  assert.ok(sim.placeTower(4, 0, 13) > 0); // left flank [4..6, 0..2] (25s)
  assert.ok(sim.placeTower(8, 0, 13) > 0); // right flank [8..10, 0..2] (25s)
  const sealPreview = sim.previewPlace(6, 2, 13); // bottom seal [6..8, 2..4] (25s, affordable with 45s left!)
  assert.equal(sealPreview.valid, false, 'sealing spawn via strict no-corner-cutting must be rejected');
  assert.equal(sealPreview.reason, 'blocks');
  assert.equal(sim.placeTower(6, 2, 13), 0);
});

test('Pure WASM SimBridge enforces 4-2-0 crosspathing, salvage refund, and stride-11 snapshot binary contract', async () => {
  const sim = await loadWasmSim(2); // Briar-Graft (85% salvage refund, Thorn-Scorpion kind 6)
  assert.equal(sim.placeTower(8, 12, 4), 0); // Cannot build Drowned Oath Tide-Cauldron
  assert.ok(sim.placeTower(8, 12, 6) > 0); // Thorn-Scorpion (65s) -> 30s left
  assert.equal(sim.sellTower(8, 12), Math.round(65 * 0.85)); // 55s
  assert.equal(sim.sellTower(8, 12), 0); // already sold

  // Fresh Drowned Oath run verifying binary snapshot contract + live combat + crosspath lock
  sim.init(0);
  assert.ok(sim.placeTower(8, 12, 13) > 0); // Harpoon Rail (25s) -> 70s
  assert.equal(sim.upgradePath(8, 12, 0), true); // Path 0 T1 (30s) -> 40s
  assert.equal(sim.upgradePath(8, 12, 1), true); // Path 1 T1 (30s) -> 10s
  assert.equal(sim.startWave(), true);

  for (let i = 0; i < 60 * 60; i++) {
    sim.step(1 / 60);
    if (sim.getSnapshot().state === 0) break; // Prep after W1 clear
  }

  const snap = sim.getSnapshot();
  const expectedLen =
    SNAPSHOT_LAYOUT.HEADER_LEN +
    CELL_COUNT +
    snap.leftPathLen +
    snap.rightPathLen +
    snap.towerCount * SNAPSHOT_LAYOUT.TOWER_STRIDE +
    snap.creepCount * SNAPSHOT_LAYOUT.CREEP_STRIDE +
    snap.projCount * SNAPSHOT_LAYOUT.PROJ_STRIDE +
    snap.vfxCount * SNAPSHOT_LAYOUT.VFX_STRIDE;
  assert.equal(snap.buf.length, expectedLen);
  assert.equal(snap.towerCount, 1);

  // Verify stride-11 tower record carries [pathA=1, pathB=1, pathC=0]
  const tOff = snap.towersOffset;
  assert.equal(snap.buf[tOff + 8], 1);
  assert.equal(snap.buf[tOff + 9], 1);
  assert.equal(snap.buf[tOff + 10], 0);

  // Confirm 3rd path is rejected even if player has earned enough Shards for Path 2 T1 (28s)
  if (snap.gold >= 28) {
    assert.equal(sim.upgradePath(8, 12, 2), false, '3rd crosspath must stay locked when 2 paths invested');
  }
});

test('Dev server serves index.html and binary GLB models with model/gltf-binary MIME type', async () => {
  const server = createDevServer(rootDir);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const htmlResp = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(htmlResp.status, 200);
    assert.match(htmlResp.headers.get('content-type') || '', /text\/html/);

    const glbResp = await fetch(`http://127.0.0.1:${port}/assets/models/tower_tesla.glb`);
    assert.equal(glbResp.status, 200);
    assert.equal(glbResp.headers.get('content-type'), 'model/gltf-binary');
    const glbBytes = new Uint8Array(await glbResp.arrayBuffer());
    const parsed = parseGlbArrayBuffer(glbBytes);
    assert.ok(parsed.primitives.length >= 5);

    // Malformed percent-encoding returns 400 (does not crash server)
    const badResp = await fetch(`http://127.0.0.1:${port}/%E0%A4%A`);
    assert.equal(badResp.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('GLB loader applies glTF scene-graph node transforms, UNSIGNED_BYTE indices, and unaligned views', () => {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const idx = new Uint8Array([0, 1, 2, 0]); // 4-byte padded
  const bin = new Uint8Array(pos.byteLength + idx.byteLength);
  bin.set(new Uint8Array(pos.buffer), 0);
  bin.set(idx, pos.byteLength);

  const gltf = {
    asset: { version: '2.0', generator: 'sculta-3d-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { translation: [10, 0, 0], children: [1] },
      { mesh: 0, translation: [0, 2, 0], scale: [2, 2, 2] },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5121, count: 3, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.byteLength },
      { buffer: 0, byteOffset: pos.byteLength, byteLength: 3 },
    ],
    buffers: [{ byteLength: bin.byteLength }],
  };

  let jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  if (jsonPad) {
    const padded = new Uint8Array(jsonBytes.byteLength + jsonPad);
    padded.set(jsonBytes);
    padded.fill(0x20, jsonBytes.byteLength);
    jsonBytes = padded;
  }

  const totalLen = 12 + 8 + jsonBytes.byteLength + 8 + bin.byteLength;
  const backing = new Uint8Array(totalLen + 1);
  const glb = backing.subarray(1);
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true);
  glb.set(jsonBytes, 20);
  const binHdr = 20 + jsonBytes.byteLength;
  dv.setUint32(binHdr, bin.byteLength, true);
  dv.setUint32(binHdr + 4, 0x004e4942, true);
  glb.set(bin, binHdr + 8);

  const parsed = parseGlbArrayBuffer(glb);
  assert.equal(parsed.primitives.length, 1);
  const p = parsed.primitives[0].positions;
  assert.ok(Math.abs(p[0] - 10) < 1e-5 && Math.abs(p[1] - 2) < 1e-5 && Math.abs(p[2] - 0) < 1e-5);
  assert.ok(Math.abs(p[3] - 12) < 1e-5 && Math.abs(p[4] - 2) < 1e-5 && Math.abs(p[5] - 0) < 1e-5);
});

test('Renderer panCamera tracks drag direction at all yaw angles, preserves zoom on resize, and picks accurately in 2D fallback', async () => {
  const noop = (): void => {};
  const mockCtx2d = {
    setTransform: noop, clearRect: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, arc: noop, stroke: noop,
    fill: noop, roundRect: noop, fillText: noop, measureText: () => ({ width: 20 }),
  };
  const mockCanvas = {
    width: 800,
    height: 600,
    getContext: (type: string) => (type === '2d' ? mockCtx2d : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  } as unknown as HTMLCanvasElement;

  const r = new CairnfallRenderer(mockCanvas, mockCanvas);
  r.resize(800, 600, 1);

  // 1. Pan direction must align with screen drag across arbitrary orbit yaw angles
  for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -1.2]) {
    r.resetCamera();
    r.camera.yaw = yaw;
    r.updateCameraMatrices();
    const beforeR = r.projectToScreen(7.0, 0, 10.0)!;
    r.panCamera(50, 0);
    r.updateCameraMatrices();
    const afterR = r.projectToScreen(7.0, 0, 10.0)!;
    assert.ok(afterR.x - beforeR.x > 20, `yaw=${yaw}: drag right must move scene +X (got ${afterR.x - beforeR.x})`);
    assert.ok(Math.abs(afterR.y - beforeR.y) < 5, `yaw=${yaw}: drag right should not drift Y (got ${afterR.y - beforeR.y})`);

    r.resetCamera();
    r.camera.yaw = yaw;
    r.updateCameraMatrices();
    const beforeD = r.projectToScreen(7.0, 0, 10.0)!;
    r.panCamera(0, 50);
    r.updateCameraMatrices();
    const afterD = r.projectToScreen(7.0, 0, 10.0)!;
    assert.ok(afterD.y - beforeD.y > 20, `yaw=${yaw}: drag down must move scene +Y (got ${afterD.y - beforeD.y})`);
    assert.ok(Math.abs(afterD.x - beforeD.x) < 5, `yaw=${yaw}: drag down should not drift X (got ${afterD.x - beforeD.x})`);
  }

  // 2. resize() preserves user's custom zoom level
  r.resetCamera();
  r.zoomCamera(0.75);
  const zoomedDist = r.camera.distance;
  r.resize(800, 560, 1);
  assert.equal(r.camera.distance, zoomedDist);

  // 3. Canvas2D fallback screenToGrid hits every 2x2 anchor center accurately & renders live snapshot without throwing
  const { tile, ox, oy } = r.get2DFallbackLayout();
  for (let row = 0; row <= GRID_ROWS - 2; row += 2) {
    for (let col = 0; col <= GRID_COLS - 2; col += 2) {
      const hit = r.screenToGrid(ox + (col + 1.0) * tile, oy + (row + 1.0) * tile, 2, 2);
      assert.deepEqual(hit, { col, row });
    }
  }
  const sim = await loadWasmSim(1);
  sim.placeTower(8, 12, 5);
  sim.startWave();
  sim.step(1 / 60);
  r.render(sim.getSnapshot(), {
    selectedBuildKind: 0,
    ghostCell: { col: 12, row: 14, valid: true, delta: 2, reason: 'ok', cost: 25, fw: 2, fh: 2 },
    inspectedTower: null,
  });
});

test('GameUIController touch gestures: slow drag does not build, pinch-to-single does not jump camera, ±pi orbit wraps', async () => {
  interface MockElement {
    hidden: boolean;
    disabled: boolean;
    textContent: string;
    className: string;
    innerHTML: string;
    dataset: Record<string, string>;
    style: { setProperty: () => void };
    classList: {
      toggle: (k: string, v?: boolean) => void;
      contains: (k: string) => boolean;
    };
    children: MockElement[];
    appendChild: (c: MockElement) => void;
    querySelectorAll: () => MockElement[];
    setPointerCapture: () => void;
    addEventListener: (ev: string, fn: (e: Record<string, unknown>) => void) => void;
    dispatch: (ev: string, payload: Record<string, unknown>) => void;
  }

  const makeEl = (): MockElement => {
    const listeners = new Map<string, Array<(e: Record<string, unknown>) => void>>();
    const classes = new Set<string>();
    return {
      hidden: false,
      disabled: false,
      textContent: '',
      className: '',
      innerHTML: '',
      dataset: {},
      style: { setProperty() {} },
      classList: {
        toggle(k: string, v?: boolean) {
          if (v) classes.add(k);
          else classes.delete(k);
        },
        contains(k: string) {
          return classes.has(k);
        },
      },
      children: [],
      appendChild(c: MockElement) {
        this.children.push(c);
      },
      querySelectorAll() {
        return this.children;
      },
      setPointerCapture() {},
      addEventListener(ev: string, fn: (e: Record<string, unknown>) => void) {
        let list = listeners.get(ev);
        if (!list) {
          list = [];
          listeners.set(ev, list);
        }
        list.push(fn);
      },
      dispatch(ev: string, payload: Record<string, unknown>) {
        for (const fn of listeners.get(ev) ?? []) fn({ preventDefault() {}, ...payload });
      },
    };
  };

  const elements = new Map<string, MockElement>();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  (globalThis as unknown as { document: unknown }).document = {
    getElementById(id: string) {
      let el = elements.get(id);
      if (!el) {
        el = makeEl();
        elements.set(id, el);
      }
      return el;
    },
    createElement() {
      return makeEl();
    },
  };
  (globalThis as unknown as { window: unknown }).window = { addEventListener() {} };

  try {
    const sim = await loadWasmSim(0);
    const pans: Array<[number, number]> = [];
    const orbits: number[] = [];
    const zooms: number[] = [];
    const fakeRenderer = {
      modelStats: { count: 28, totalTriangles: 6000 },
      resetCamera() {},
      panCamera(dx: number, dy: number) { pans.push([dx, dy]); },
      orbitCamera(dyaw: number) { orbits.push(dyaw); },
      zoomCamera(f: number) { zooms.push(f); },
      screenToGrid() { return { col: 10, row: 12 }; },
    };

    const ui = new GameUIController(sim, fakeRenderer as unknown as CairnfallRenderer, { onSpeedChange() {} });
    const stack = elements.get('canvas-stack')!;

    // 1. Slow drag (2px per event over 15 events = 30px total) MUST NOT lock a placement ghost
    stack.dispatch('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' });
    for (let i = 1; i <= 15; i++) {
      stack.dispatch('pointermove', { pointerId: 1, clientX: 100 + i * 2, clientY: 100, pointerType: 'touch' });
    }
    stack.dispatch('pointerup', { pointerId: 1, clientX: 130, clientY: 100, button: 0, pointerType: 'touch' });
    assert.equal(ui.ghostCell, null, 'slow drag must NOT lock a placement ghost or build a tower');
    assert.ok(pans.length > 0, 'slow drag must pan the camera');

    // 2. Two-finger orbit across ±pi seam wraps smoothly and lifting 1 finger does NOT jump camera
    pans.length = 0;
    orbits.length = 0;
    stack.dispatch('pointerdown', { pointerId: 1, clientX: 200, clientY: 200, button: 0, pointerType: 'touch' });
    stack.dispatch('pointerdown', { pointerId: 2, clientX: 100, clientY: 210, button: 0, pointerType: 'touch' });
    stack.dispatch('pointermove', { pointerId: 2, clientX: 100, clientY: 190, pointerType: 'touch' });
    assert.equal(orbits.length, 1, 'orbit across ±pi seam must not skip frame');
    assert.ok(Math.abs(orbits[0]) < 0.3, `wrapped orbit delta should be small, got ${orbits[0]}`);

    stack.dispatch('pointermove', { pointerId: 2, clientX: 400, clientY: 450, pointerType: 'touch' });
    stack.dispatch('pointerup', { pointerId: 1, clientX: 200, clientY: 200, button: 0, pointerType: 'touch' });
    stack.dispatch('pointermove', { pointerId: 2, clientX: 402, clientY: 451, pointerType: 'touch' });
    assert.equal(pans.length, 1);
    assert.ok(Math.hypot(pans[0][0], pans[0][1]) < 5, `pan jumped after lifting pinch finger: ${JSON.stringify(pans[0])}`);
    stack.dispatch('pointerup', { pointerId: 2, clientX: 402, clientY: 451, button: 0, pointerType: 'touch' });
    assert.equal(ui.ghostCell, null, 'finishing a two-finger gesture must not trigger tap placement');
  } finally {
    (globalThis as unknown as { document: unknown }).document = prevDoc;
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});

test('Phase 1 regression: overlay controls bypass #canvas-stack setPointerCapture and .path-card invokes upgradePath', async () => {
  interface MockElement {
    hidden: boolean;
    disabled: boolean;
    textContent: string;
    className: string;
    innerHTML: string;
    dataset: Record<string, string>;
    style: { setProperty: () => void };
    classList: {
      toggle: (k: string, v?: boolean) => void;
      contains: (k: string) => boolean;
      add: (k: string) => void;
      remove: (k: string) => void;
    };
    children: MockElement[];
    appendChild: (c: MockElement) => void;
    querySelector: (sel: string) => MockElement | null;
    querySelectorAll: () => MockElement[];
    setPointerCapture: (id: number) => void;
    addEventListener: (ev: string, fn: (e: Record<string, unknown>) => void) => void;
    dispatch: (ev: string, payload: Record<string, unknown>) => void;
  }

  let capturedIds: number[] = [];
  const makeEl = (): MockElement => {
    const listeners = new Map<string, Array<(e: Record<string, unknown>) => void>>();
    const classes = new Set<string>();
    return {
      hidden: false,
      disabled: false,
      textContent: '',
      className: '',
      innerHTML: '',
      dataset: {},
      style: { setProperty() {} },
      classList: {
        toggle(k: string, v?: boolean) {
          if (v) classes.add(k);
          else classes.delete(k);
        },
        contains(k: string) {
          return classes.has(k);
        },
        add(k: string) {
          classes.add(k);
        },
        remove(k: string) {
          classes.delete(k);
        },
      },
      children: [],
      appendChild(c: MockElement) {
        this.children.push(c);
      },
      querySelector() {
        return null;
      },
      querySelectorAll() {
        return this.children;
      },
      setPointerCapture(id: number) {
        capturedIds.push(id);
      },
      addEventListener(ev: string, fn: (e: Record<string, unknown>) => void) {
        let list = listeners.get(ev);
        if (!list) {
          list = [];
          listeners.set(ev, list);
        }
        list.push(fn);
      },
      dispatch(ev: string, payload: Record<string, unknown>) {
        for (const fn of listeners.get(ev) ?? []) fn({ preventDefault() {}, stopPropagation() {}, ...payload });
      },
    };
  };

  const elements = new Map<string, MockElement>();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  (globalThis as unknown as { document: unknown }).document = {
    getElementById(id: string) {
      let el = elements.get(id);
      if (!el) {
        el = makeEl();
        elements.set(id, el);
      }
      return el;
    },
    createElement() {
      return makeEl();
    },
  };
  (globalThis as unknown as { window: unknown }).window = { addEventListener() {} };

  try {
    const sim = await loadWasmSim(2); // Briar-Graft (Crowbow = 0, 25s)
    const upgradeCalls: Array<[number, number, number]> = [];
    const origUpgradePath = sim.upgradePath.bind(sim);
    sim.upgradePath = (col: number, row: number, pathIdx: number): boolean => {
      upgradeCalls.push([col, row, pathIdx]);
      return origUpgradePath(col, row, pathIdx);
    };

    const fakeRenderer = {
      modelStats: { count: 40, totalTriangles: 8000 },
      resetCamera() {},
      panCamera() {},
      orbitCamera() {},
      zoomCamera() {},
      screenToGrid() { return { col: 8, row: 12 }; },
    };

    const ui = new GameUIController(sim, fakeRenderer as unknown as CairnfallRenderer, { onSpeedChange() {} });
    const stack = elements.get('canvas-stack')!;

    // 1. Place a Crowbow and inspect it so .path-card buttons are mounted inside #insp-paths
    const towerId = sim.placeTower(8, 12, 0);
    assert.ok(towerId > 0);
    ui.inspectedPos = { col: 8, row: 12 };
    ui.inspectedTower = { id: towerId, col: 8, row: 12, kind: 0, tier: 1, investedGold: 25, pathA: 0, pathB: 0, pathC: 0 };
    ui.syncHud(sim.getSnapshot());

    // 2. Pointer events targeting each floating overlay MUST NOT trigger setPointerCapture or handleCellTap
    let taps = 0;
    const origTap = ui.handleCellTap.bind(ui);
    ui.handleCellTap = (...args: Parameters<GameUIController['handleCellTap']>) => {
      taps += 1;
      return origTap(...args);
    };
    capturedIds = [];
    for (const sel of ['#tower-inspector', '#confirm-bar', '#wave-toast']) {
      const target = { closest: (q: string) => (q.includes(sel) ? {} : null) };
      stack.dispatch('pointerdown', { pointerId: 7, clientX: 50, clientY: 50, button: 0, pointerType: 'touch', target });
      stack.dispatch('pointermove', { pointerId: 7, clientX: 50, clientY: 50, pointerType: 'touch', target });
      stack.dispatch('pointerup', { pointerId: 7, clientX: 50, clientY: 50, button: 0, pointerType: 'touch', target });
    }
    assert.equal(capturedIds.length, 0, 'overlay pointer events must never call setPointerCapture');
    assert.equal(taps, 0, 'overlay pointer events must never trigger handleCellTap');

    // 3. Clicking mounted .path-card button invokes sim.upgradePath(8, 12, 0) and updates #insp-abc
    const pathCard0 = ui.pathCardRefs[0]?.btn as unknown as MockElement | undefined;
    assert.ok(pathCard0, 'expected path-card 0 mounted inside #insp-paths');
    pathCard0.dispatch('click', {});
    assert.deepEqual(upgradeCalls, [[8, 12, 0]], 'clicking path-card 0 must invoke sim.upgradePath(8, 12, 0)');
    assert.equal(elements.get('insp-abc')?.textContent, '1-0-0', 'inspector A-B-C badge must update immediately');
  } finally {
    (globalThis as unknown as { document: unknown }).document = prevDoc;
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});
