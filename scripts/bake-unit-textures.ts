/**
 * Pure-TypeScript per-model 512x512 albedo + emissive atlas baker for Cairnfall.
 * Owned by @art-director. Zero external npm dependencies (uses node:zlib only).
 *
 * - Matches `computeBoxAtlasUv()` in `src/art/models/glb-loader.ts` pixel-for-pixel
 *   (3x2 cubemap atlas, flipY=false, glTF Y-up space, margin=0.03 per cell).
 * - Projects REAL hand-painted Critter Crucible sprites onto all 16 creeps.
 * - Paints WC3-grade Order-themed architectural atlases onto all 20 towers & 4 props.
 *
 * Usage:
 *   node scripts/bake-unit-textures.ts [--size 512] [--only key1,key2]
 *   node scripts/bake-unit-textures.ts --sprites-dir /path/to/characters
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseGlbArrayBuffer } from '../src/art/models/glb-loader.ts';
import type { ParsedGlb } from '../src/art/models/glb-loader.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MODELS_DIR = path.join(ROOT_DIR, 'assets', 'models');
const OUT_DIR = path.join(ROOT_DIR, 'assets', 'textures', 'units');
const DEFAULT_SPRITES_DIR = process.env.CAIRNFALL_SPRITES_DIR || path.resolve(ROOT_DIR, '../critter_crucible/public/assets/images/characters');

const ATLAS_COLS = 3;
const ATLAS_ROWS = 2;
const TILE_MARGIN = 0.03;
const TILE_INNER = 1.0 - TILE_MARGIN * 2.0; // 0.94

interface SpriteSpec {
  readonly file: string;
  readonly flipX?: boolean;
  readonly frontFull?: boolean; // portrait shows front chest/face directly -> map full width onto +X tile
  readonly emissiveBias?: 'cyan' | 'fire' | 'electric' | 'violet' | 'mixed';
  readonly shadowGamma?: number;
  readonly gainRgb?: readonly [number, number, number];
  readonly emissiveShift?: readonly [number, number, number];
}

const CREEP_SPRITE_MAP: Readonly<Record<string, SpriteSpec>> = Object.freeze({
  creep_scout: { file: 'critter_vespernewt_sprite.png', flipX: true, emissiveBias: 'cyan', shadowGamma: 0.80 },
  creep_wolf: { file: 'critter_tallowvulp_sprite.png', emissiveBias: 'fire', shadowGamma: 0.76, gainRgb: [1.08, 1.02, 0.90] },
  creep_beetle: { file: 'critter_thornweaver_sprite.png', emissiveBias: 'fire', shadowGamma: 0.70, gainRgb: [0.98, 1.08, 0.92] },
  creep_brute: { file: 'critter_furnax_sprite.png', emissiveBias: 'fire', shadowGamma: 0.74, gainRgb: [1.06, 1.00, 0.94], emissiveShift: [1.18, 1.06, 0.88] },
  creep_hawk: { file: 'critter_cindrel_sprite.png', emissiveBias: 'fire', shadowGamma: 0.74, gainRgb: [1.08, 1.02, 0.92] },
  creep_shieldbearer: { file: 'critter_brakkar_sprite.png', frontFull: true, emissiveBias: 'cyan', shadowGamma: 0.72, gainRgb: [1.06, 1.04, 1.00] },
  creep_troll: { file: 'critter_osteophyte_sprite.png', emissiveBias: 'fire', shadowGamma: 0.66, gainRgb: [1.12, 1.09, 0.98] },
  creep_shaman: { file: 'critter_mycelis_sprite.png', frontFull: true, emissiveBias: 'mixed', shadowGamma: 0.78 },
  creep_berserker: { file: 'critter_arcwinder_sprite.png', emissiveBias: 'electric', shadowGamma: 0.74, emissiveShift: [1.12, 1.24, 1.28] },
  creep_broodmother: { file: 'elite_siphon_broodmother.png', emissiveBias: 'cyan', shadowGamma: 0.78 },
  creep_wyvern: { file: 'critter_vaporwing_sprite.png', emissiveBias: 'fire', shadowGamma: 0.74, emissiveShift: [1.20, 1.08, 0.85] },
  creep_golem: { file: 'critter_gargolith_sprite.png', frontFull: true, emissiveBias: 'cyan', shadowGamma: 0.74, gainRgb: [1.08, 1.04, 0.94] },
  creep_lich: { file: 'critter_lodegast_sprite.png', frontFull: true, emissiveBias: 'violet', shadowGamma: 0.76, emissiveShift: [0.68, 1.06, 1.38] },
  creep_seraph: { file: 'critter_fulgoray_sprite.png', emissiveBias: 'electric', shadowGamma: 0.74, emissiveShift: [1.18, 1.12, 0.90] },
  creep_dreadnought: { file: 'critter_calciner_sprite.png', emissiveBias: 'fire', shadowGamma: 0.66, gainRgb: [1.28, 1.18, 1.06], emissiveShift: [1.25, 1.08, 0.82] },
  creep_overlord: { file: 'boss_archon_sprite.png', frontFull: true, emissiveBias: 'mixed', shadowGamma: 0.74, gainRgb: [1.06, 1.04, 1.00], emissiveShift: [1.18, 1.14, 1.06] },
});

type OrderTheme = 'drowned' | 'arc' | 'briar' | 'glass' | 'prop';

const TOWER_ORDER_MAP: Readonly<Record<string, OrderTheme>> = Object.freeze({
  // Order 0: Drowned Oath (Brine)
  tower_frost: 'drowned',
  tower_glacier: 'drowned',
  tower_harpoon: 'drowned',
  tower_depth_mortar: 'drowned',
  tower_siphon_spire: 'drowned',
  // Order 1: Arc-Saints (Surge)
  tower_cannon: 'arc',
  tower_tesla: 'arc',
  tower_spark_repeater: 'arc',
  tower_static_pylon: 'arc',
  tower_fulminator: 'arc',
  // Order 2: Briar-Graft (Briar)
  tower_arrow: 'briar',
  tower_ballista: 'briar',
  tower_spore_censer: 'briar',
  tower_root_catapult: 'briar',
  tower_needle_bough: 'briar',
  // Order 3: Black-Glass (Glass)
  tower_arcane: 'glass',
  tower_obelisk: 'glass',
  tower_splinter_prism: 'glass',
  tower_rime_lens: 'glass',
  tower_basalt_lobber: 'glass',
  // Landmarks / Props
  prop_frost_pine: 'prop',
  prop_glacier_rock: 'prop',
  prop_ice_sanctum: 'prop',
  prop_spawn_rift: 'prop',
});

interface DecodedImage {
  width: number;
  height: number;
  rgba: Uint8Array;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  avgRgb: [number, number, number];
}

interface Bounds3 {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  spanX: number; spanY: number; spanZ: number;
}

// ============================================================================
// Pure-TS PNG Codec (node:zlib only, supports filters 0..4, 8-bit RGB/RGBA/Gray/Indexed)
// ============================================================================
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePngRgb(width: number, height: number, rgb: Uint8Array): Buffer {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const dst = y * (stride + 1);
    raw[dst] = 0;
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), dst + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(filePath: string): { width: number; height: number; rgba: Uint8Array } {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    throw new Error(`Invalid PNG header: ${filePath}`);
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatParts: Buffer[] = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + len;
    if (end > buf.length) break;
    if (type === 'IHDR') {
      width = buf.readUInt32BE(start);
      height = buf.readUInt32BE(start + 4);
      bitDepth = buf[start + 8];
      colorType = buf[start + 9];
      interlace = buf[start + 12];
    } else if (type === 'PLTE') {
      palette = buf.subarray(start, end);
    } else if (type === 'tRNS') {
      trns = buf.subarray(start, end);
    } else if (type === 'IDAT') {
      idatParts.push(buf.subarray(start, end));
    } else if (type === 'IEND') {
      break;
    }
    offset = end + 4;
  }

  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (depth=${bitDepth}, interlace=${interlace}) in ${filePath}`);
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const recon = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const srcRow = y * (stride + 1) + 1;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const r = raw[srcRow + x];
      const a = x >= bpp ? recon[dstRow + x - bpp] : 0;
      const b = y > 0 ? recon[prevRow + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[prevRow + x - bpp] : 0;
      let val = r;
      if (f === 1) val = (r + a) & 0xff;
      else if (f === 2) val = (r + b) & 0xff;
      else if (f === 3) val = (r + ((a + b) >> 1)) & 0xff;
      else if (f === 4) val = (r + paethPredictor(a, b, c)) & 0xff;
      recon[dstRow + x] = val;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    if (colorType === 6) {
      rgba[o] = recon[o];
      rgba[o + 1] = recon[o + 1];
      rgba[o + 2] = recon[o + 2];
      rgba[o + 3] = recon[o + 3];
    } else if (colorType === 2) {
      rgba[o] = recon[i * 3];
      rgba[o + 1] = recon[i * 3 + 1];
      rgba[o + 2] = recon[i * 3 + 2];
      rgba[o + 3] = 255;
    } else if (colorType === 4) {
      const g = recon[i * 2];
      rgba[o] = g; rgba[o + 1] = g; rgba[o + 2] = g; rgba[o + 3] = recon[i * 2 + 1];
    } else if (colorType === 0) {
      const g = recon[i];
      rgba[o] = g; rgba[o + 1] = g; rgba[o + 2] = g; rgba[o + 3] = 255;
    } else if (colorType === 3 && palette) {
      const idx = recon[i];
      rgba[o] = palette[idx * 3] ?? 0;
      rgba[o + 1] = palette[idx * 3 + 1] ?? 0;
      rgba[o + 2] = palette[idx * 3 + 2] ?? 0;
      rgba[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }
  return { width, height, rgba };
}

function loadAndPrepareSprite(filePath: string): DecodedImage {
  const { width, height, rgba } = decodePng(filePath);
  // Check whether image actually carries transparency; if opaque white corners, strip exterior white.
  const hasTransparency =
    rgba[3] < 240 ||
    rgba[(width - 1) * 4 + 3] < 240 ||
    rgba[((height - 1) * width) * 4 + 3] < 240 ||
    rgba[(width * height - 1) * 4 + 3] < 240;

  if (!hasTransparency) {
    // Flood-fill near-white background starting from corners
    const visited = new Uint8Array(width * height);
    const stack: number[] = [0, width - 1, (height - 1) * width, width * height - 1];
    while (stack.length > 0) {
      const p = stack.pop()!;
      if (visited[p]) continue;
      visited[p] = 1;
      const o = p * 4;
      const lum = (rgba[o] + rgba[o + 1] + rgba[o + 2]) / 3;
      const sat = Math.max(rgba[o], rgba[o + 1], rgba[o + 2]) - Math.min(rgba[o], rgba[o + 1], rgba[o + 2]);
      if (lum > 236 && sat < 24) {
        rgba[o + 3] = 0;
        const x = p % width;
        const y = (p - x) / width;
        if (x > 0) stack.push(p - 1);
        if (x < width - 1) stack.push(p + 1);
        if (y > 0) stack.push(p - width);
        if (y < height - 1) stack.push(p + width);
      }
    }
  }

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (rgba[o + 3] > 96) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        sumR += rgba[o];
        sumG += rgba[o + 1];
        sumB += rgba[o + 2];
        count++;
      }
    }
  }
  if (count === 0) {
    minX = 0; minY = 0; maxX = width - 1; maxY = height - 1;
    sumR = 128; sumG = 128; sumB = 128; count = 1;
  }

  // Downsample working sprite to 256x256 cropped to opaque bbox for fast dilation & projection
  const dstSize = 256;
  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);
  const cropped = new Uint8Array(dstSize * dstSize * 4);
  for (let y = 0; y < dstSize; y++) {
    const sy = Math.min(height - 1, minY + Math.floor((y / (dstSize - 1)) * (ch - 1)));
    for (let x = 0; x < dstSize; x++) {
      const sx = Math.min(width - 1, minX + Math.floor((x / (dstSize - 1)) * (cw - 1)));
      const so = (sy * width + sx) * 4;
      const doff = (y * dstSize + x) * 4;
      cropped[doff] = rgba[so];
      cropped[doff + 1] = rgba[so + 1];
      cropped[doff + 2] = rgba[so + 2];
      cropped[doff + 3] = rgba[so + 3];
    }
  }

  // 8-pass nearest-opaque color bleed (eliminates white/black fringe halos completely!)
  const filled = new Uint8Array(cropped);
  const valid = new Uint8Array(dstSize * dstSize);
  for (let i = 0; i < dstSize * dstSize; i++) {
    if (cropped[i * 4 + 3] > 140) valid[i] = 1;
  }
  for (let pass = 0; pass < 10; pass++) {
    const nextValid = new Uint8Array(valid);
    for (let y = 0; y < dstSize; y++) {
      for (let x = 0; x < dstSize; x++) {
        const idx = y * dstSize + x;
        if (valid[idx]) continue;
        let ar = 0, ag = 0, ab = 0, cnt = 0;
        for (let oy = -1; oy <= 1; oy++) {
          const ny = y + oy;
          if (ny < 0 || ny >= dstSize) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            if (nx < 0 || nx >= dstSize) continue;
            const nIdx = ny * dstSize + nx;
            if (valid[nIdx]) {
              const no = nIdx * 4;
              ar += filled[no];
              ag += filled[no + 1];
              ab += filled[no + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          const o = idx * 4;
          filled[o] = Math.round(ar / cnt);
          filled[o + 1] = Math.round(ag / cnt);
          filled[o + 2] = Math.round(ab / cnt);
          filled[o + 3] = 255;
          nextValid[idx] = 1;
        }
      }
    }
    valid.set(nextValid);
  }

  // Fill any far-away remaining transparent texels with weighted sprite average
  const avgRgb: [number, number, number] = [
    Math.round(sumR / count),
    Math.round(sumG / count),
    Math.round(sumB / count),
  ];
  for (let i = 0; i < dstSize * dstSize; i++) {
    if (!valid[i]) {
      const o = i * 4;
      filled[o] = avgRgb[0];
      filled[o + 1] = avgRgb[1];
      filled[o + 2] = avgRgb[2];
      filled[o + 3] = 0; // mark original background alpha=0 so we know when to blend softly
    } else if (cropped[i * 4 + 3] <= 140) {
      filled[i * 4 + 3] = 128; // edge-bled
    }
  }

  return {
    width: dstSize,
    height: dstSize,
    rgba: filled,
    bbox: { minX: 0, minY: 0, maxX: dstSize - 1, maxY: dstSize - 1 },
    avgRgb,
  };
}

// ============================================================================
// Exact Shared 3x2 Box-Atlas UV Contract (matches @art-camera #201 pixel-for-pixel)
// ============================================================================
function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x0 + 1, y0, seed);
  const n01 = hash2(x0, y0 + 1, seed);
  const n11 = hash2(x0 + 1, y0 + 1, seed);
  return lerp(lerp(n00, n10, sx), lerp(n01, n11, sx), sy);
}

function fbm3(x: number, y: number, z: number, seed: number): number {
  const a = valueNoise2(x + z * 0.71, y + z * 0.43, seed);
  const b = valueNoise2((x - z * 0.57) * 2.1, (y + x * 0.39) * 2.1, seed + 17);
  const c = valueNoise2((z + y * 0.81) * 4.3, (x - y * 0.47) * 4.3, seed + 41);
  return a * 0.55 + b * 0.30 + c * 0.15;
}

function computeModelBounds(glb: ParsedGlb): Bounds3 {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const p of glb.primitives) {
    const pos = p.positions;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }
  return {
    minX, minY, minZ, maxX, maxY, maxZ,
    spanX: Math.max(1e-4, maxX - minX),
    spanY: Math.max(1e-4, maxY - minY),
    spanZ: Math.max(1e-4, maxZ - minZ),
  };
}

function getBoxTile(nx: number, ny: number, nz: number): number {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ax >= ay && ax >= az) return nx >= 0 ? 0 : 1;
  if (ay >= az) return ny >= 0 ? 2 : 3;
  return nz >= 0 ? 4 : 5;
}

function boxAtlasUvForTile(
  tile: number,
  px: number,
  py: number,
  pz: number,
  bounds: Bounds3,
): { u: number; v: number; col: number; row: number; lu: number; lv: number } {
  const tx = clamp01((px - bounds.minX) / bounds.spanX);
  const ty = clamp01((py - bounds.minY) / bounds.spanY);
  const tz = clamp01((pz - bounds.minZ) / bounds.spanZ);
  let col = 0;
  let row = 0;
  let lu = 0;
  let lv = 0;
  if (tile === 0) { col = 0; row = 0; lu = 1 - tz; lv = 1 - ty; }      // +X front
  else if (tile === 1) { col = 1; row = 0; lu = tz; lv = 1 - ty; }     // -X back
  else if (tile === 2) { col = 2; row = 0; lu = tx; lv = tz; }         // +Y top
  else if (tile === 3) { col = 0; row = 1; lu = tx; lv = 1 - tz; }     // -Y bottom
  else if (tile === 4) { col = 1; row = 1; lu = tx; lv = 1 - ty; }     // +Z right side
  else { col = 2; row = 1; lu = 1 - tx; lv = 1 - ty; }                 // -Z left side
  const u = (col + TILE_MARGIN + lu * TILE_INNER) / ATLAS_COLS;
  const v = (row + TILE_MARGIN + lv * TILE_INNER) / ATLAS_ROWS;
  return { u, v, col, row, lu, lv };
}

function tileDepthValue(tile: number, px: number, py: number, pz: number): number {
  if (tile === 0) return px;
  if (tile === 1) return -px;
  if (tile === 2) return py;
  if (tile === 3) return -py;
  if (tile === 4) return pz;
  return -pz;
}

function sampleSprite(img: DecodedImage, u: number, v: number): [number, number, number, number] {
  const x = clamp01(u) * (img.width - 1);
  const y = clamp01(v) * (img.height - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(img.width - 1, x0 + 1);
  const y1 = Math.min(img.height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const i00 = (y0 * img.width + x0) * 4;
  const i10 = (y0 * img.width + x1) * 4;
  const i01 = (y1 * img.width + x0) * 4;
  const i11 = (y1 * img.width + x1) * 4;
  const d = img.rgba;
  const r = lerp(lerp(d[i00], d[i10], fx), lerp(d[i01], d[i11], fx), fy);
  const g = lerp(lerp(d[i00 + 1], d[i10 + 1], fx), lerp(d[i01 + 1], d[i11 + 1], fx), fy);
  const b = lerp(lerp(d[i00 + 2], d[i10 + 2], fx), lerp(d[i01 + 2], d[i11 + 2], fx), fy);
  const a = lerp(lerp(d[i00 + 3], d[i10 + 3], fx), lerp(d[i01 + 3], d[i11 + 3], fx), fy);
  return [r, g, b, a];
}

function extractSpriteEmissive(
  r: number,
  g: number,
  b: number,
  bias: SpriteSpec['emissiveBias'],
): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const maxC = Math.max(rf, gf, bf);
  const minC = Math.min(rf, gf, bf);
  const sat = maxC > 0.01 ? (maxC - minC) / maxC : 0;
  const lum = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;

  // Reject pale neutral whites/bones and muted greys
  if (sat < 0.42 || lum < 0.44) return [0, 0, 0];

  let match = false;
  const isCyan = gf > rf + 0.14 && bf > rf + 0.14;
  const isFire = rf > bf + 0.28 && gf > bf + 0.08 && rf > 0.65;
  const isElectric = (rf > 0.62 && gf > 0.58 && bf < 0.42) || (isCyan && bf > 0.72);
  const isViolet = bf > gf + 0.16 && rf > gf + 0.04;

  if (bias === 'cyan') match = isCyan;
  else if (bias === 'fire') match = isFire;
  else if (bias === 'electric') match = isElectric;
  else if (bias === 'violet') match = isViolet || isCyan;
  else match = isCyan || isFire || isElectric || isViolet;

  if (!match) return [0, 0, 0];
  const strength = smoothstep(0.46, 0.88, maxC) * smoothstep(0.42, 0.84, sat) * 0.92;
  return [r * strength, g * strength, b * strength];
}

function liftChannel(v: number, gamma: number, floorAdd = 0): number {
  const n = clamp01(v / 255);
  return clamp((Math.pow(n, gamma) + floorAdd) * 255, 0, 255);
}

// ============================================================================
// Architectural Painterly Shaders for 20 Faction Towers & 4 Props
// ============================================================================
function paintArchitectureTexel(
  theme: OrderTheme,
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
  ty: number,
  baseRgb: [number, number, number],
  metallic: number,
  roughness: number,
  emRgb: [number, number, number],
): { alb: [number, number, number]; em: [number, number, number] } {
  let [r, g, b] = baseRgb;
  let [er, eg, eb] = emRgb;

  const macro = fbm3(px * 3.8, py * 3.8, pz * 3.8, 101);
  const micro = fbm3(px * 13.0, py * 13.0, pz * 13.0, 223);
  const streak = valueNoise2((px + pz) * 7.0, py * 2.5, 317);
  const bevel = 0.90 + (ny * 0.5 + 0.5) * 0.18 + ty * 0.08;
  const isMetal = metallic > 0.45;
  const isEmissive = er > 8 || eg > 8 || eb > 8;

  // WC3-style shadow lift so dark timber/iron/basalt NEVER crush near #0a0c12
  if (!isEmissive) {
    if (theme === 'briar') {
      // Lift warm weathered oak (#6e5238), moss-bark, and bone accents
      r = liftChannel(r, 0.68, 0.09);
      g = liftChannel(g, 0.68, 0.08);
      b = liftChannel(b, 0.72, 0.05);
    } else if (theme === 'arc') {
      // Lift brushed gunmetal iron & warm copper coils
      r = liftChannel(r, 0.70, 0.08);
      g = liftChannel(g, 0.71, 0.075);
      b = liftChannel(b, 0.72, 0.075);
    } else if (theme === 'drowned') {
      // Lift weathered limestone & verdigris bronze
      r = liftChannel(r, 0.72, 0.07);
      g = liftChannel(g, 0.71, 0.08);
      b = liftChannel(b, 0.70, 0.085);
    } else if (theme === 'glass') {
      // Crisp graphite obsidian (still dark, never flat black void)
      r = liftChannel(r, 0.74, 0.055);
      g = liftChannel(g, 0.74, 0.055);
      b = liftChannel(b, 0.72, 0.07);
    } else {
      // Landmarks/props: readable angular basalt slate
      r = liftChannel(r, 0.74, 0.06);
      g = liftChannel(g, 0.74, 0.06);
      b = liftChannel(b, 0.72, 0.07);
    }
  }

  if (theme === 'drowned') {
    // Weathered limestone ashlar + verdigris bronze rivets + turquoise pressurized channels
    if (isMetal) {
      const verd = smoothstep(0.56, 0.86, macro);
      r = lerp(r, 72, verd * 0.45);
      g = lerp(g, 146, verd * 0.48);
      b = lerp(b, 136, verd * 0.46);
      const spec = 0.88 + micro * 0.24;
      r *= spec; g *= spec; b *= spec;
    } else if (!isEmissive) {
      // Limestone coursing lines + sea-damp gradient near base
      const course = Math.abs(((py * 6.5) % 1) - 0.5);
      const joint = smoothstep(0.46, 0.495, course);
      const vJoint = smoothstep(0.47, 0.498, Math.abs((((px + pz) * 3.2 + Math.floor(py * 6.5) * 0.5) % 1) - 0.5));
      const mortar = Math.max(joint, vJoint) * 0.58;
      const damp = (1 - smoothstep(0.0, 0.32, ty)) * 0.25;
      const stoneMod = 0.88 + macro * 0.22 + (micro - 0.5) * 0.12;
      r = lerp(r * stoneMod, 58, mortar) * (1 - damp * 0.35);
      g = lerp(g * stoneMod, 68, mortar) * (1 - damp * 0.20);
      b = lerp(b * stoneMod, 72, mortar) * (1 - damp * 0.10);
    }
    if (isEmissive) {
      const pulse = 0.86 + macro * 0.28;
      er = Math.min(255, Math.max(er, 42) * pulse);
      eg = Math.min(255, Math.max(eg, 210) * pulse);
      eb = Math.min(255, Math.max(eb, 224) * pulse);
    }
  } else if (theme === 'arc') {
    // Riveted dark cast-iron plates + warm copper coils + soot darkening
    if (isMetal) {
      const brush = 0.86 + (valueNoise2((px + pz) * 20, py * 6, 409) - 0.5) * 0.26;
      const plate = smoothstep(0.46, 0.495, Math.max(Math.abs(((py * 5.0) % 1) - 0.5), Math.abs((((px + pz) * 4.5) % 1) - 0.5)));
      const rivet = smoothstep(0.14, 0.06, Math.hypot(((px + pz) * 9 % 1) - 0.5, ((py * 9) % 1) - 0.5)) * (1 - plate);
      r = r * brush * (1 - plate * 0.38) + rivet * 28;
      g = g * brush * (1 - plate * 0.38) + rivet * 26;
      b = b * brush * (1 - plate * 0.38) + rivet * 24;
    } else if (!isEmissive) {
      const soot = (1 - smoothstep(0.1, 0.65, ty)) * 0.22 + (1 - streak) * 0.14;
      const mod = 0.86 + macro * 0.24 + (micro - 0.5) * 0.10;
      r *= mod * (1 - soot * 0.45);
      g *= mod * (1 - soot * 0.45);
      b *= mod * (1 - soot * 0.38);
    }
    if (isEmissive) {
      const arcGlow = 0.88 + micro * 0.26;
      er = Math.min(255, er * arcGlow);
      eg = Math.min(255, eg * arcGlow);
      eb = Math.min(255, eb * arcGlow);
    }
  } else if (theme === 'briar') {
    // Fibrous warm weathered ironwood grain + bone bevels + bright mossy emerald crevice tint
    if (!isEmissive) {
      const grain = valueNoise2((px + pz) * 4.5, py * 18.0, 521);
      const fiber = 0.88 + grain * 0.28 + (micro - 0.5) * 0.12;
      const moss = smoothstep(0.56, 0.84, fbm3(px * 5.0, py * 5.0, pz * 5.0, 613)) * smoothstep(-0.2, 0.6, -ny + (1 - ty) * 0.5);
      // Warm oak tint lift so timber reads richly in twilight lighting
      r = lerp(r * fiber * 1.12, 74, moss * 0.42);
      g = lerp(g * fiber * 1.05, 146, moss * 0.46);
      b = lerp(b * fiber * 0.96, 82, moss * 0.40);
      if (isMetal) {
        r += 22 * (micro - 0.25);
        g += 18 * (micro - 0.25);
        b += 12 * (micro - 0.25);
      }
    } else {
      const pulse = 0.92 + macro * 0.24;
      er = Math.min(255, er * pulse * 1.15);
      eg = Math.min(255, eg * pulse * 1.22);
      eb = Math.min(255, eb * pulse * 1.05);
    }
  } else if (theme === 'glass') {
    // Faceted obsidian bevel highlights + antique gold rune trim + magenta-violet glow
    if (!isEmissive) {
      const facet = 0.84 + Math.abs(Math.sin((px * 9 + pz * 7 + py * 5) * 1.6)) * 0.24;
      const edgeDot = smoothstep(0.88, 0.96, fbm3(px * 7, py * 7, pz * 7, 709));
      const goldTrim = isMetal ? 1.0 : edgeDot * smoothstep(0.25, 0.7, Math.abs(ny)) * 0.35;
      r = lerp(r * facet + (micro - 0.5) * 10, 198, goldTrim * 0.42);
      g = lerp(g * facet + (micro - 0.5) * 10, 160, goldTrim * 0.40);
      b = lerp(b * facet + (micro - 0.5) * 12, 82, goldTrim * 0.32);
    } else {
      const pulse = 0.86 + macro * 0.30;
      er = Math.min(255, er * pulse);
      eg = Math.min(255, eg * pulse);
      eb = Math.min(255, eb * pulse);
    }
  } else {
    // Props: carved angular basalt strata + lichen flecks + warm flue/keystone glow
    if (!isEmissive) {
      const strata = Math.abs(Math.sin(py * 14.0 + macro * 4.2));
      const crack = smoothstep(0.82, 0.95, fbm3(px * 8.5, py * 8.5, pz * 8.5, 811));
      const lichen = smoothstep(0.62, 0.88, fbm3(px * 5.2, py * 5.2, pz * 5.2, 907)) * smoothstep(0.2, 0.9, ny);
      const stoneMod = 0.82 + strata * 0.24 + (micro - 0.5) * 0.14;
      r = lerp(r * stoneMod, 28, crack * 0.48);
      g = lerp(g * stoneMod, 28, crack * 0.48);
      b = lerp(b * stoneMod, 34, crack * 0.44);
      r = lerp(r, 94, lichen * 0.34);
      g = lerp(g, 114, lichen * 0.38);
      b = lerp(b, 86, lichen * 0.32);
    }
  }

  // Soft roughness micro-variation + gentle upward top-light bias
  const rLift = bevel * (0.94 + (1 - roughness) * 0.08);
  return {
    alb: [clamp(r * rLift, 0, 255), clamp(g * rLift, 0, 255), clamp(b * rLift, 0, 255)],
    em: [clamp(er, 0, 255), clamp(eg, 0, 255), clamp(eb, 0, 255)],
  };
}

// ============================================================================
// Atlas Rasterizer + 4px Per-Tile Dilation Bleed
// ============================================================================
function dilateAtlasPerTile(rgb: Uint8Array, filled: Uint8Array, size: number, passes = 4): void {
  const tileW = size / ATLAS_COLS;
  const tileH = size / ATLAS_ROWS;
  for (let p = 0; p < passes; p++) {
    const nextFilled = new Uint8Array(filled);
    const nextRgb = new Uint8Array(rgb);
    for (let y = 0; y < size; y++) {
      const ty = Math.min(ATLAS_ROWS - 1, Math.floor(y / tileH));
      const yMin = Math.floor(ty * tileH);
      const yMax = Math.min(size - 1, Math.floor((ty + 1) * tileH) - 1);
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        if (filled[idx]) continue;
        const tx = Math.min(ATLAS_COLS - 1, Math.floor(x / tileW));
        const xMin = Math.floor(tx * tileW);
        const xMax = Math.min(size - 1, Math.floor((tx + 1) * tileW) - 1);
        let ar = 0, ag = 0, ab = 0, cnt = 0;
        for (let oy = -1; oy <= 1; oy++) {
          const ny = y + oy;
          if (ny < yMin || ny > yMax) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            if (nx < xMin || nx > xMax) continue;
            const nIdx = ny * size + nx;
            if (filled[nIdx]) {
              ar += rgb[nIdx * 3];
              ag += rgb[nIdx * 3 + 1];
              ab += rgb[nIdx * 3 + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          nextRgb[idx * 3] = Math.round(ar / cnt);
          nextRgb[idx * 3 + 1] = Math.round(ag / cnt);
          nextRgb[idx * 3 + 2] = Math.round(ab / cnt);
          nextFilled[idx] = 1;
        }
      }
    }
    filled.set(nextFilled);
    rgb.set(nextRgb);
  }
}

function bakeSingleModel(
  key: string,
  glb: ParsedGlb,
  size: number,
  spritesDir: string,
): { albedoBytes: number; emissiveBytes: number; mode: string } {
  const bounds = computeModelBounds(glb);
  const albedo = new Uint8Array(size * size * 3);
  const emissive = new Uint8Array(size * size * 3);
  const zbuf = new Float32Array(size * size);
  zbuf.fill(-1e9);
  const filledAlb = new Uint8Array(size * size);
  const filledEm = new Uint8Array(size * size);

  const spriteSpec = CREEP_SPRITE_MAP[key];
  let sprite: DecodedImage | null = null;
  let mode = 'arch';
  if (spriteSpec) {
    const spPath = path.join(spritesDir, spriteSpec.file);
    if (fs.existsSync(spPath)) {
      sprite = loadAndPrepareSprite(spPath);
      mode = 'sprite';
    }
  }
  const theme: OrderTheme = TOWER_ORDER_MAP[key] ?? 'prop';

  // Compute tile-weighted fallback fill color (prevents uncovered seam texels turning black)
  let avgR = sprite ? sprite.avgRgb[0] : 84;
  let avgG = sprite ? sprite.avgRgb[1] : 84;
  let avgB = sprite ? sprite.avgRgb[2] : 90;
  if (!sprite) {
    let sr = 0, sg = 0, sb = 0, sc = 0;
    for (const p of glb.primitives) {
      sr += p.color[0] * 255;
      sg += p.color[1] * 255;
      sb += p.color[2] * 255;
      sc++;
    }
    if (sc > 0) {
      avgR = Math.round(sr / sc);
      avgG = Math.round(sg / sc);
      avgB = Math.round(sb / sc);
    }
  }

  // Rasterize every GLB triangle into its dominant 3x2 box-atlas cell
  for (const p of glb.primitives) {
    const pos = p.positions;
    const norm = p.normals;
    const vc = p.vertexColors;
    const idx = p.indices;
    const baseR = p.color[0] * 255;
    const baseG = p.color[1] * 255;
    const baseB = p.color[2] * 255;
    const emR = p.emissive[0] * 255;
    const emG = p.emissive[1] * 255;
    const emB = p.emissive[2] * 255;

    for (let i = 0; i < idx.length; i += 3) {
      const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2];
      const x0 = pos[i0 * 3], y0 = pos[i0 * 3 + 1], z0 = pos[i0 * 3 + 2];
      const x1 = pos[i1 * 3], y1 = pos[i1 * 3 + 1], z1 = pos[i1 * 3 + 2];
      const x2 = pos[i2 * 3], y2 = pos[i2 * 3 + 1], z2 = pos[i2 * 3 + 2];
      const n0x = norm[i0 * 3], n0y = norm[i0 * 3 + 1], n0z = norm[i0 * 3 + 2];
      const n1x = norm[i1 * 3], n1y = norm[i1 * 3 + 1], n1z = norm[i1 * 3 + 2];
      const n2x = norm[i2 * 3], n2y = norm[i2 * 3 + 1], n2z = norm[i2 * 3 + 2];

      const fnx = (n0x + n1x + n2x) / 3;
      const fny = (n0y + n1y + n2y) / 3;
      const fnz = (n0z + n1z + n2z) / 3;
      const tile = getBoxTile(fnx, fny, fnz);

      const u0 = boxAtlasUvForTile(tile, x0, y0, z0, bounds);
      const u1 = boxAtlasUvForTile(tile, x1, y1, z1, bounds);
      const u2 = boxAtlasUvForTile(tile, x2, y2, z2, bounds);

      const sx0 = u0.u * (size - 1);
      const sy0 = u0.v * (size - 1);
      const sx1 = u1.u * (size - 1);
      const sy1 = u1.v * (size - 1);
      const sx2 = u2.u * (size - 1);
      const sy2 = u2.v * (size - 1);

      const area = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
      if (Math.abs(area) < 1e-4) continue;
      const invArea = 1 / area;

      const bbMinX = Math.max(0, Math.floor(Math.min(sx0, sx1, sx2)));
      const bbMaxX = Math.min(size - 1, Math.ceil(Math.max(sx0, sx1, sx2)));
      const bbMinY = Math.max(0, Math.floor(Math.min(sy0, sy1, sy2)));
      const bbMaxY = Math.min(size - 1, Math.ceil(Math.max(sy0, sy1, sy2)));

      for (let py = bbMinY; py <= bbMaxY; py++) {
        const cy = py + 0.5;
        for (let px = bbMinX; px <= bbMaxX; px++) {
          const cx = px + 0.5;
          const w0 = ((sx1 - cx) * (sy2 - cy) - (sx2 - cx) * (sy1 - cy)) * invArea;
          const w1 = ((sx2 - cx) * (sy0 - cy) - (sx0 - cx) * (sy2 - cy)) * invArea;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;

          const wx = w0 * x0 + w1 * x1 + w2 * x2;
          const wy = w0 * y0 + w1 * y1 + w2 * y2;
          const wz = w0 * z0 + w1 * z1 + w2 * z2;
          const depth = tileDepthValue(tile, wx, wy, wz);
          const pIdx = py * size + px;
          if (depth < zbuf[pIdx]) continue;
          zbuf[pIdx] = depth;

          const nx = w0 * n0x + w1 * n1x + w2 * n2x;
          const ny = w0 * n0y + w1 * n1y + w2 * n2y;
          const nz = w0 * n0z + w1 * n1z + w2 * n2z;
          const nlen = Math.hypot(nx, ny, nz) || 1;
          const nnx = nx / nlen, nny = ny / nlen, nnz = nz / nlen;

          let vr = baseR, vg = baseG, vb = baseB;
          if (vc) {
            vr *= w0 * vc[i0 * 3] + w1 * vc[i1 * 3] + w2 * vc[i2 * 3];
            vg *= w0 * vc[i0 * 3 + 1] + w1 * vc[i1 * 3 + 1] + w2 * vc[i2 * 3 + 1];
            vb *= w0 * vc[i0 * 3 + 2] + w1 * vc[i1 * 3 + 2] + w2 * vc[i2 * 3 + 2];
          }
          const ty = clamp01((wy - bounds.minY) / bounds.spanY);
          const tx = clamp01((wx - bounds.minX) / bounds.spanX);
          const tz = clamp01((wz - bounds.minZ) / bounds.spanZ);

          if (sprite && spriteSpec) {
            // Direct projection from REAL Critter Crucible painted sprite!
            let su = tx;
            let sv = 1 - ty;
            let weight = 0.88;
            if (tile === 4 || tile === 5) {
              // Exact side profiles
              su = spriteSpec.flipX ? 1 - tx : tx;
              sv = 1 - ty;
              weight = 0.90;
            } else if (tile === 0) {
              // Front face: full-width projection for front/3-4 humanoids & monsters;
              // mirrored head/chest slice for side-profile beasts.
              if (spriteSpec.frontFull) {
                su = spriteSpec.flipX ? tz : 1 - tz;
                weight = 0.92;
              } else {
                const sym = Math.abs(tz - 0.5) * 2;
                const rawU = 0.94 - sym * 0.26;
                su = spriteSpec.flipX ? 1 - rawU : rawU;
                weight = 0.84;
              }
              sv = 1 - ty;
            } else if (tile === 1) {
              // Back face: rear flank/tail slice
              if (spriteSpec.frontFull) {
                su = spriteSpec.flipX ? 1 - tz : tz;
                weight = 0.72;
              } else {
                const sym = Math.abs(tz - 0.5) * 2;
                const rawU = 0.14 + sym * 0.22;
                su = spriteSpec.flipX ? 1 - rawU : rawU;
                weight = 0.78;
              }
              sv = 1 - ty;
            } else if (tile === 2) {
              // Top dorsal ridge / carapace / flame crest
              su = spriteSpec.flipX ? 1 - tx : tx;
              sv = 0.10 + tz * 0.36;
              weight = 0.80;
            } else {
              // Underside
              su = spriteSpec.flipX ? 1 - tx : tx;
              sv = 0.62 + tz * 0.26;
              weight = 0.65;
            }

            const [sr, sg, sb, sa] = sampleSprite(sprite, su, sv);
            const effW = sa > 180 ? weight : sa > 80 ? weight * 0.55 : weight * 0.28;
            const shade = clamp(0.86 + (nny * 0.5 + 0.5) * 0.18 + (tile === 3 ? -0.10 : 0), 0.68, 1.12);
            const sGamma = spriteSpec.shadowGamma ?? 0.76;
            const [gR, gG, gB] = spriteSpec.gainRgb ?? [1, 1, 1];
            const ar = liftChannel(lerp(vr, sr, effW) * shade, sGamma, 0.03) * gR;
            const ag = liftChannel(lerp(vg, sg, effW) * shade, sGamma, 0.03) * gG;
            const ab = liftChannel(lerp(vb, sb, effW) * shade, sGamma, 0.03) * gB;

            const spEm = sa > 150 ? extractSpriteEmissive(sr, sg, sb, spriteSpec.emissiveBias) : [0, 0, 0];
            const [eR, eG, eB] = spriteSpec.emissiveShift ?? [1.10, 1.10, 1.10];
            albedo[pIdx * 3] = clamp(Math.round(ar), 0, 255);
            albedo[pIdx * 3 + 1] = clamp(Math.round(ag), 0, 255);
            albedo[pIdx * 3 + 2] = clamp(Math.round(ab), 0, 255);
            emissive[pIdx * 3] = clamp(Math.round(Math.max(emR, spEm[0]) * eR), 0, 255);
            emissive[pIdx * 3 + 1] = clamp(Math.round(Math.max(emG, spEm[1]) * eG), 0, 255);
            emissive[pIdx * 3 + 2] = clamp(Math.round(Math.max(emB, spEm[2]) * eB), 0, 255);
          } else {
            const painted = paintArchitectureTexel(
              theme, wx, wy, wz, nnx, nny, nnz, ty,
              [vr, vg, vb], p.metallic, p.roughness, [emR, emG, emB],
            );
            albedo[pIdx * 3] = Math.round(painted.alb[0]);
            albedo[pIdx * 3 + 1] = Math.round(painted.alb[1]);
            albedo[pIdx * 3 + 2] = Math.round(painted.alb[2]);
            emissive[pIdx * 3] = Math.round(painted.em[0]);
            emissive[pIdx * 3 + 1] = Math.round(painted.em[1]);
            emissive[pIdx * 3 + 2] = Math.round(painted.em[2]);
          }
          filledAlb[pIdx] = 1;
          filledEm[pIdx] = 1;
        }
      }
    }
  }

  // 4-pixel bleed dilation per tile so mipmaps never pull black edge seams
  dilateAtlasPerTile(albedo, filledAlb, size, 4);
  dilateAtlasPerTile(emissive, filledEm, size, 3);

  // Fill any untouched outer tile gutter texels cleanly with model average color
  for (let i = 0; i < size * size; i++) {
    if (!filledAlb[i]) {
      albedo[i * 3] = avgR;
      albedo[i * 3 + 1] = avgG;
      albedo[i * 3 + 2] = avgB;
    }
  }

  const albPng = encodePngRgb(size, size, albedo);
  const emPng = encodePngRgb(size, size, emissive);
  fs.writeFileSync(path.join(OUT_DIR, `${key}_albedo.png`), albPng);
  fs.writeFileSync(path.join(OUT_DIR, `${key}_emissive.png`), emPng);
  return { albedoBytes: albPng.length, emissiveBytes: emPng.length, mode };
}

function parseArgs(): { size: number; only: Set<string> | null; spritesDir: string } {
  const args = process.argv.slice(2);
  let size = 512;
  let only: Set<string> | null = null;
  let spritesDir = DEFAULT_SPRITES_DIR;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--size' && args[i + 1]) {
      size = Math.max(128, Math.min(1024, Number(args[++i]) | 0));
    } else if (args[i] === '--only' && args[i + 1]) {
      only = new Set(args[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (args[i] === '--sprites-dir' && args[i + 1]) {
      spritesDir = args[++i];
    }
  }
  return { size, only, spritesDir };
}

function main(): void {
  const { size, only, spritesDir } = parseArgs();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const glbFiles = fs
    .readdirSync(MODELS_DIR)
    .filter((f) => f.endsWith('.glb'))
    .sort()
    .map((f) => f.replace(/\.glb$/, ''))
    .filter((k) => !only || only.has(k));

  let totalBytes = 0;
  let spriteCount = 0;
  let archCount = 0;

  for (const key of glbFiles) {
    const glbBytes = fs.readFileSync(path.join(MODELS_DIR, `${key}.glb`));
    const parsed = parseGlbArrayBuffer(glbBytes);
    const res = bakeSingleModel(key, parsed, size, spritesDir);
    totalBytes += res.albedoBytes + res.emissiveBytes;
    if (res.mode === 'sprite') spriteCount++;
    else archCount++;
    console.log(
      `  baked ${key.padEnd(22)} [${res.mode.padEnd(6)}] alb=${(res.albedoBytes / 1024).toFixed(1).padStart(6)} KB  em=${(res.emissiveBytes / 1024).toFixed(1).padStart(5)} KB`,
    );
  }

  console.log(
    `\nBaked ${glbFiles.length} models (${spriteCount} sprite-projected, ${archCount} painted arch) -> ${glbFiles.length * 2} PNGs in ${path.relative(ROOT_DIR, OUT_DIR)} (${(totalBytes / 1024).toFixed(1)} KB total).`,
  );
}

main();
