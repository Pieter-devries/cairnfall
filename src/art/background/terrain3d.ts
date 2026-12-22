/**
 * 3D Cairnfall Northern Rim Gridless Highland Canyon Diorama (Three.js PBR, strict TypeScript).
 * - Calm, BTD6-readable 14.0 x 20.0 world arena (28 x 40 fine nav cells @ NAV_CELL_SIZE = 0.5)
 * - ZERO checkerboard squares, ZERO grid lines, ZERO mortar seams, ZERO circular puddle discs
 * - Continuous sculpted heightfield canyon with 4-layer splatmap MeshStandardMaterial
 * - Rim-lit hexagonal columnar basalt clusters, broken Fifth-Dynasty viaduct arches,
 *   perimeter frost/snow drifts, animated molten magma chasm, 6 hollowed iron braziers
 *   at exact BRAZIER_POSITIONS synced with VfxSystem3D!
 * Owned by @art-camera.
 */

import * as THREE from 'three';
import {
  GOAL_CELL,
  GRID_COLS,
  GRID_ROWS,
  SPAWN_LEFT,
  SPAWN_RIGHT,
} from '../../shared/constants.ts';
import { PALETTE } from '../palette.ts';

export const TERRAIN_VERTEX_STRIDE = 14;
export const NAV_UNIT = 0.5;
export const WORLD_W = GRID_COLS * NAV_UNIT; // 14.0
export const WORLD_H = GRID_ROWS * NAV_UNIT; // 20.0

// Exact world centers for 2x2 spawns & goal
const SPAWN_L_X = (SPAWN_LEFT.col + 1) * NAV_UNIT;  // 3.5
const SPAWN_L_Z = (SPAWN_LEFT.row + 1) * NAV_UNIT;  // 0.5
const SPAWN_R_X = (SPAWN_RIGHT.col + 1) * NAV_UNIT; // 10.5
const SPAWN_R_Z = (SPAWN_RIGHT.row + 1) * NAV_UNIT; // 0.5
const GOAL_X = (GOAL_CELL.col + 1) * NAV_UNIT;      // 7.0
const GOAL_Z = (GOAL_CELL.row + 1) * NAV_UNIT;      // 19.5

/** Shared brazier world positions synced strictly with @art-vfx (vfx3d.ts). */
export const BRAZIER_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [2.05, 0.55],
  [4.95, 0.55],
  [9.05, 0.55],
  [11.95, 0.55],
  [5.45, 19.45],
  [8.55, 19.45],
];

export interface TextureSlot {
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  emissiveMap?: THREE.Texture | null;
}

export interface PbrTextureBundle {
  flagstone?: TextureSlot;
  basalt?: TextureSlot;
  ashSnow?: TextureSlot;
  magma?: TextureSlot;
  metalStone?: TextureSlot;
  organicChitin?: TextureSlot;
  vfx?: Record<string, THREE.Texture | undefined>;
}

export interface CanyonDiorama {
  group: THREE.Group;
  terrainHeightAt: (x: number, z: number) => number;
  update: (time: number) => void;
  dispose: () => void;
}

export interface CairnTransform {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
}

export interface SnapshotPathLike {
  buf: Float32Array;
  leftPathOffset: number;
  leftPathLen: number;
  rightPathOffset: number;
  rightPathLen: number;
}

// Pre-allocated scratch buffers for zero-GC path ribbon helper
const sharedLeftMask = new Uint8Array(GRID_COLS * GRID_ROWS);
const sharedRightMask = new Uint8Array(GRID_COLS * GRID_ROWS);

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, y * freq) * amp;
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Pure deterministic canyon heightfield query (world units x in [0, 14], z in [0, 20]).
 * Playable highland plateau sits smoothly near y = 0.0 so multi-footprint towers ground
 * solidly while outer canyon flanks rise into sharp terraced columnar basalt cliffs.
 */
export function terrainHeightAt(x: number, z: number): number {
  const padX = Math.max(0 - x, x - WORLD_W, 0);
  const padZ = Math.max(0 - z, z - WORLD_H, 0);
  const rimDist = Math.hypot(padX, padZ);

  // Subtle organic wear inside the playable highland pass (<= 0.012m)
  if (rimDist <= 0.42) {
    const nWear = (fbm2D(x * 0.42 + 3.1, z * 0.42 + 1.7, 3) - 0.5) * 0.018;
    const edgeDrop = smoothstep(0.10, 0.42, rimDist) * -0.025;
    return nWear + edgeDrop;
  }

  const apronT = smoothstep(0.42, 1.95, rimDist);
  const ridgeNoise = fbm2D(x * 0.16 + 7.3, z * 0.16 - 4.1, 4);
  const cragRaw = Math.abs(fbm2D(x * 0.36 - 2.1, z * 0.36 + 6.7, 3) - 0.5) * 2.0;
  const cragNoise = Math.pow(Math.max(0.0, cragRaw), 0.78);

  // Northern volcanic gorge framing the twin North Flues at x = 3.5 / 10.5
  let northH = 0;
  if (z < -0.55) {
    const northDist = -0.55 - z;
    const rawNorth = smoothstep(0.65, 7.6, northDist) * (5.2 + ridgeNoise * 7.6 + cragNoise * 3.6);
    const northStepped = (Math.floor(rawNorth * 0.66) / 0.66) * 0.48 + rawNorth * 0.52;
    const notchCenter = Math.exp(-Math.pow((x - WORLD_W * 0.5) / 2.6, 2));
    const riftL = Math.exp(-Math.pow((x - SPAWN_L_X) / 1.15, 2));
    const riftR = Math.exp(-Math.pow((x - SPAWN_R_X) / 1.15, 2));
    const carve = Math.min(0.88, notchCenter * 0.72 + (riftL + riftR) * 0.62 * smoothstep(0.8, 3.4, northDist));
    northH = northStepped * (1.0 - carve) - carve * 1.75 * smoothstep(1.2, 5.2, northDist);
  }

  // West & East asymmetric terraced canyon walls
  let flankH = 0;
  const sideDist = Math.max(-0.55 - x, x - (WORLD_W + 0.55), 0);
  if (sideDist > 0) {
    const asym = x < WORLD_W * 0.5 ? 0.94 : 1.09;
    const southTaper = 1.0 - smoothstep(14.5, 24.5, z) * 0.78;
    const rawRise = smoothstep(0.85, 8.2, sideDist) * (4.4 + ridgeNoise * 7.0 + cragNoise * 3.2) * asym * southTaper;
    flankH = (Math.floor(rawRise * 0.66) / 0.66) * 0.58 + rawRise * 0.42;
  }

  // Gentle stepped dark basalt skirt past The Keystone Cairn (no steep striped wall!)
  let southDrop = 0;
  if (z > WORLD_H + 0.55) {
    const sDist = z - (WORLD_H + 0.55);
    const rawDrop = smoothstep(0.0, 5.4, sDist) * (1.55 + fbm2D(x * 0.20, z * 0.20, 3) * 0.55);
    southDrop = -((Math.floor(rawDrop * 1.4) / 1.4) * 0.42 + rawDrop * 0.58);
    if (sideDist > 2.4) {
      southDrop += smoothstep(2.4, 8.0, sideDist) * 1.1;
    }
  }

  const apronDrop = -0.16 * apronT;
  const combined = Math.max(northH, flankH);
  return apronDrop + (combined > 0 ? combined : 0) + southDrop;
}

/**
 * Computes normalized 4-layer splatmap weights:
 *   R: calm gridless highland stone/ash-earth
 *   G: stratified dark volcanic basalt cliff rock
 *   B: wind-swept Caldera frost & pale ash drifts
 *   A: recessed molten magma fissures in outer gorge & chasm
 */
function computeSplatWeights(x: number, y: number, z: number, ny: number): [number, number, number, number] {
  const padX = Math.max(0 - x, x - WORLD_W, 0);
  const padZ = Math.max(0 - z, z - WORLD_H, 0);
  const rimDist = Math.hypot(padX, padZ);
  const n = fbm2D(x * 0.30 + 1.4, z * 0.30 - 2.7, 3);

  let wGround = 1.0 - smoothstep(0.45, 2.05, rimDist);
  const slope = 1.0 - Math.max(0, Math.min(1, ny));
  const wBasalt = smoothstep(0.32, 1.75, rimDist) * 0.85 + smoothstep(0.18, 0.55, slope) * 0.92;

  const flatTop = smoothstep(0.55, 0.90, ny);
  const outerRim = smoothstep(1.0, 3.6, rimDist);
  let wAsh = flatTop * outerRim * (0.45 + smoothstep(0.38, 0.78, n) * 0.55)
    + smoothstep(2.4, 6.6, y) * flatTop * 0.55;
  if (rimDist < 0.9) {
    const cornerDrift = Math.max(0, Math.hypot(x - WORLD_W * 0.5, z - WORLD_H * 0.5) - 8.6) / 3.8;
    wAsh += cornerDrift * smoothstep(0.46, 0.76, n) * 0.22;
  }

  const dRiftL = Math.hypot((x - SPAWN_L_X) * 1.05, (z + 2.8) * 0.48);
  const dRiftR = Math.hypot((x - SPAWN_R_X) * 1.05, (z + 2.8) * 0.48);
  const dChasm = Math.hypot((x - WORLD_W * 0.5) * 0.78, (z + 7.2) * 0.32);
  let wMagma = Math.max(
    (1.0 - smoothstep(0.28, 1.75, dRiftL)) * smoothstep(-0.35, -1.25, z),
    (1.0 - smoothstep(0.28, 1.75, dRiftR)) * smoothstep(-0.35, -1.25, z),
    (1.0 - smoothstep(0.45, 2.6, dChasm)) * smoothstep(-3.0, -5.5, z) * 0.85
  );
  if (y < -1.55 && z > WORLD_H + 1.8) {
    wMagma = Math.max(wMagma, smoothstep(0.64, 0.82, n) * 0.55);
  }
  wMagma *= (1.0 - wGround * 0.97);

  const sum = wGround + wBasalt + wAsh + wMagma || 1.0;
  return [wGround / sum, wBasalt / sum, wAsh / sum, wMagma / sum];
}

function makeFallbackTexture(r: number, g: number, b: number, isData = false): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the calm, gridless 14.0 x 20.0 sculpted heightfield canyon with 4-layer splatmap PBR.
 */
function buildSculptedCanyonMesh(textures: PbrTextureBundle, uniformTime: { value: number }): THREE.Mesh {
  const segX = 119;
  const segZ = 159;
  const minX = -20.0;
  const maxX = WORLD_W + 20.0;
  const minZ = -18.0;
  const maxZ = WORLD_H + 16.0;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  const geom = new THREE.BufferGeometry();
  const vertCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const splats = new Float32Array(vertCount * 4);
  const indices = new Uint32Array(segX * segZ * 6);

  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * depth;
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * width;
      const y = terrainHeightAt(x, z);
      const idx = iz * (segX + 1) + ix;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = x * 0.25;
      uvs[idx * 2 + 1] = z * 0.25;
    }
  }

  let ii = 0;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeVertexNormals();

  const normAttr = geom.getAttribute('normal');
  for (let i = 0; i < vertCount; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const ny = normAttr.getY(i);
    const [wR, wG, wB, wA] = computeSplatWeights(x, y, z, ny);
    splats[i * 4] = wR;
    splats[i * 4 + 1] = wG;
    splats[i * 4 + 2] = wB;
    splats[i * 4 + 3] = wA;

    // Calm, organic highland palette (NO checkerboard, NO grid lines!)
    let cr = 0.96;
    let cg = 0.96;
    let cb = 0.98;
    if (x >= -0.3 && x <= WORLD_W + 0.3 && z >= -0.3 && z <= WORLD_H + 0.3) {
      const macro = fbm2D(x * 0.24 + 5.2, z * 0.24 - 1.9, 3);
      const tone = 0.90 + macro * 0.16;
      cr = tone * 1.00;
      cg = tone * 0.98;
      cb = tone * 0.95;

      // Subtle warm packed-earth caravan spine down center pass (x ≈ 7.0)
      const distMid = Math.abs(x - WORLD_W * 0.5);
      if (z > 1.2 && z < WORLD_H - 1.2 && distMid < 2.8) {
        const w = (1.0 - distMid / 2.8) * 0.22;
        cr = cr * (1 - w) + 0.92 * w;
        cg = cg * (1 - w) + 0.85 * w;
        cb = cb * (1 - w) + 0.72 * w;
      }

      // Soft soot rim strictly around North Flues & warm ash around Keystone Cairn
      const dL = Math.hypot(x - SPAWN_L_X, z - SPAWN_L_Z);
      const dR = Math.hypot(x - SPAWN_R_X, z - SPAWN_R_Z);
      const dG = Math.hypot(x - GOAL_X, z - GOAL_Z);
      const scorch = Math.max(0, 1 - Math.min(dL, dR) / 1.9) * 0.28;
      const goalWarm = Math.max(0, 1 - dG / 1.8) * 0.16;
      cr *= 1 - scorch * 0.42 - goalWarm * 0.08;
      cg *= 1 - scorch * 0.62 - goalWarm * 0.16;
      cb *= 1 - scorch * 0.68 - goalWarm * 0.28;
    } else {
      const cool = 0.94 + smoothstep(-2.0, 6.5, y) * 0.20;
      cr = cool * 0.92;
      cg = cool * 0.98;
      cb = cool * 1.12;
    }
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aSplat', new THREE.BufferAttribute(splats, 4));

  const flagMap = textures.flagstone?.map ?? makeFallbackTexture(152, 148, 142);
  const flagNorm = textures.flagstone?.normalMap ?? makeFallbackTexture(128, 128, 255, true);
  const flagRough = textures.flagstone?.roughnessMap ?? makeFallbackTexture(192, 192, 192, true);
  const basaltMap = textures.basalt?.map ?? makeFallbackTexture(48, 50, 62);
  const basaltNorm = textures.basalt?.normalMap ?? makeFallbackTexture(128, 128, 255, true);
  const ashMap = textures.ashSnow?.map ?? makeFallbackTexture(156, 164, 178);
  const ashNorm = textures.ashSnow?.normalMap ?? makeFallbackTexture(128, 128, 255, true);
  const magmaMap = textures.magma?.map ?? makeFallbackTexture(32, 20, 18);
  const magmaEm = textures.magma?.emissiveMap ?? makeFallbackTexture(220, 72, 26);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: flagMap,
    normalMap: flagNorm,
    roughnessMap: flagRough,
    roughness: 0.82,
    metalness: 0.06,
    vertexColors: true,
    normalScale: new THREE.Vector2(0.72, 0.72),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniformTime;
    shader.uniforms.uBasaltMap = { value: basaltMap };
    shader.uniforms.uBasaltNorm = { value: basaltNorm };
    shader.uniforms.uAshMap = { value: ashMap };
    shader.uniforms.uAshNorm = { value: ashNorm };
    shader.uniforms.uMagmaMap = { value: magmaMap };
    shader.uniforms.uMagmaEm = { value: magmaEm };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aSplat;
        varying vec4 vSplat;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vSplat = aSplat;
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform sampler2D uBasaltMap;
        uniform sampler2D uBasaltNorm;
        uniform sampler2D uAshMap;
        uniform sampler2D uAshNorm;
        uniform sampler2D uMagmaMap;
        uniform sampler2D uMagmaEm;
        varying vec4 vSplat;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        '#include <map_fragment>',
        `vec4 sW = max(vSplat, vec4(0.0));
        float sSum = max(sW.x + sW.y + sW.z + sW.w, 0.0001);
        sW /= sSum;

        // Calm, gridless dual-scale organic stone & ash-earth sampling (BTD6 figure-ground clarity!)
        vec2 uvGroundA = vTerrainWorldPos.xz * 0.16;
        vec2 uvGroundB = vTerrainWorldPos.xz * 0.065 + vec2(3.7, 1.9);
        float macroBlend = sin(vTerrainWorldPos.x * 0.28 + cos(vTerrainWorldPos.z * 0.22) * 1.6) * 0.5 + 0.5;

        // Sharp pseudo-triplanar basalt cliffs (suppress y-striped waves on southern skirt!)
        float slopeBlend = clamp(1.0 - max(vTerrainWorldNormal.y, 0.0), 0.0, 1.0);
        float southMask = smoothstep(${(WORLD_H + 0.05).toFixed(2)}, ${(WORLD_H + 1.35).toFixed(2)}, vTerrainWorldPos.z);
        vec2 uvCliffTop = vTerrainWorldPos.xz * 0.85;
        vec2 uvCliffSide = vec2(vTerrainWorldPos.x + vTerrainWorldPos.z, vTerrainWorldPos.y * 1.18) * 0.82;
        vec2 uvCliffSouth = vTerrainWorldPos.xz * 0.42;
        vec2 uvAsh = vTerrainWorldPos.xz * 0.52;
        vec2 uvMag = vTerrainWorldPos.xz * 0.45 + vec2(sin(uTime * 0.08) * 0.03, uTime * 0.015);

        vec3 rawGround = mix(texture2D(map, uvGroundA).rgb, texture2D(map, uvGroundB).rgb, 0.42);
        vec3 cGround = rawGround * mix(vec3(0.66, 0.65, 0.64), vec3(0.80, 0.77, 0.73), macroBlend);

        // Soft ambient border shadow framing the playable plateau subtly (zero grid lines!)
        float ePadX = min(vTerrainWorldPos.x, ${WORLD_W.toFixed(1)} - vTerrainWorldPos.x);
        float ePadZ = min(vTerrainWorldPos.z, ${WORLD_H.toFixed(1)} - vTerrainWorldPos.z);
        float innerEdge = smoothstep(0.0, 1.25, min(ePadX, ePadZ));
        cGround *= mix(0.84, 1.0, innerEdge);

        vec3 cBasaltFlank = mix(
          texture2D(uBasaltMap, uvCliffTop).rgb,
          texture2D(uBasaltMap, uvCliffSide).rgb,
          smoothstep(0.22, 0.68, slopeBlend)
        ) * vec3(0.76, 0.79, 0.88);
        // Smooth dark isotropic basalt skirt for southern edge above mobile dock
        vec3 cBasaltSouth = mix(
          vec3(0.11, 0.125, 0.165),
          texture2D(uBasaltMap, uvCliffSouth).rgb * vec3(0.32, 0.36, 0.46),
          0.35
        );
        vec3 cBasalt = mix(cBasaltFlank, cBasaltSouth, southMask);

        vec3 cAsh = texture2D(uAshMap, uvAsh).rgb * vec3(0.66, 0.70, 0.78);
        vec3 cMag = texture2D(uMagmaMap, uvMag).rgb * vec3(0.90, 0.76, 0.72);

        vec3 outCol = cGround * sW.x + cBasalt * sW.y + cAsh * sW.z + cMag * sW.w;
        // Fade far south skirt seamlessly into twilight chasm dark slate
        float southAbyssFade = smoothstep(${(WORLD_H + 1.4).toFixed(1)}, ${(WORLD_H + 5.2).toFixed(1)}, vTerrainWorldPos.z);
        outCol = mix(outCol, vec3(0.048, 0.056, 0.086), southAbyssFade);
        diffuseColor.rgb *= outCol;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(roughnessFactor * 0.96, 0.88, clamp(vSplat.y * 0.8 + vSplat.z, 0.0, 1.0)), 0.46, 0.96);
        roughnessFactor = mix(roughnessFactor, 0.40, clamp(vSplat.w * 1.2, 0.0, 1.0));`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#ifdef USE_NORMALMAP_OBJECTSPACE
          normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
          #ifdef FLIP_SIDED
            normal = - normal;
          #endif
          #ifdef DOUBLE_SIDED
            normal = normal * faceDirection;
          #endif
          normal = normalize( normalMatrix * normal );
        #elif defined( USE_NORMALMAP_TANGENTSPACE )
          vec4 nsW = max(vSplat, vec4(0.0));
          float nsSum = max(nsW.x + nsW.y + nsW.z + nsW.w, 0.0001);
          nsW /= nsSum;
          float nSlope = clamp(1.0 - max(vTerrainWorldNormal.y, 0.0), 0.0, 1.0);
          float nSouth = smoothstep(${(WORLD_H + 0.05).toFixed(2)}, ${(WORLD_H + 1.35).toFixed(2)}, vTerrainWorldPos.z);
          vec2 nUvGround = vTerrainWorldPos.xz * 0.16;
          vec2 nUvCliffSide = mix(vTerrainWorldPos.xz * 0.85, vec2(vTerrainWorldPos.x + vTerrainWorldPos.z, vTerrainWorldPos.y * 1.18) * 0.82, step(0.42, nSlope));
          vec2 nUvCliff = mix(nUvCliffSide, vTerrainWorldPos.xz * 0.42, nSouth);
          vec2 nUvAsh = vTerrainWorldPos.xz * 0.52;
          vec3 mapNGround = texture2D( normalMap, nUvGround ).xyz * 2.0 - 1.0;
          vec3 mapNBas = texture2D( uBasaltNorm, nUvCliff ).xyz * 2.0 - 1.0;
          vec3 mapNAsh = texture2D( uAshNorm, nUvAsh ).xyz * 2.0 - 1.0;
          mapNGround.xy *= normalScale;
          mapNBas.xy *= mix(vec2(2.2, 2.2), vec2(0.55, 0.55), nSouth);
          mapNAsh.xy *= vec2(1.05, 1.05);
          vec3 mapN = normalize(mapNGround * (nsW.x + nsW.w * 0.4) + mapNBas * nsW.y + mapNAsh * nsW.z + vec3(0.0, 0.0, 0.001));
          normal = normalize( tbn * mapN );
        #elif defined( USE_BUMPMAP )
          normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
        #endif`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (vSplat.w > 0.02) {
          vec2 uvME = vTerrainWorldPos.xz * 0.45 + vec2(sin(uTime * 0.14) * 0.03, uTime * 0.02);
          vec3 emSample = texture2D(uMagmaEm, uvME).rgb;
          float mPulse = 0.88 + 0.12 * sin(uTime * 2.1 + vTerrainWorldPos.x * 0.6);
          // Restrained smoldering rift glow (no loud Voronoi wallpaper!)
          float riftMask = 1.0 - smoothstep(0.0, -3.5, vTerrainWorldPos.z) * 0.45;
          totalEmissiveRadiance += emSample * vec3(0.95, 0.42, 0.18) * vSplat.w * 0.72 * mPulse * riftMask;
        }`
      );
  };
  mat.customProgramCacheKey = () => 'cairnfall-splatmap-highland-v4';

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'CanyonHeightfield';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Animated molten magma river flowing deep inside the flanking & north volcanic chasms.
 */
function buildAnimatedMagmaRiver(uniformTime: { value: number }): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(80, 68, 1, 1);
  geo.rotateX(-Math.PI * 0.5);

  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: uniformTime },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += vnoise(p) * a;
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = vWorldPos.xz * 0.22;
        vec2 flow = vec2(sin(uTime * 0.14 + uv.y * 0.9) * 0.25, -uTime * 0.16);
        float warp = fbm(uv + flow * 0.5);
        float n = fbm(uv * 1.45 + flow + vec2(warp * 1.35, -warp * 0.9));
        float crack = smoothstep(0.42, 0.66, abs(n - 0.5) * 2.2);
        float vein = 1.0 - crack;
        float fineCrack = smoothstep(0.76, 0.94, fbm(uv * 3.1 - flow * 0.8));

        vec3 crust = vec3(0.030, 0.025, 0.035);
        vec3 redHot = vec3(0.42, 0.09, 0.03);
        vec3 amberHot = vec3(0.72, 0.26, 0.05);
        vec3 coreHot = vec3(0.92, 0.48, 0.12);

        float pulse = 0.90 + 0.10 * sin(uTime * 2.0 + vWorldPos.x * 0.45 + vWorldPos.z * 0.35);
        // Sparser, thinner cinematic magma veins instead of wide orange web wallpaper
        vec3 col = mix(crust, redHot, smoothstep(0.72, 0.90, vein));
        col = mix(col, amberHot, smoothstep(0.84, 0.96, vein) * pulse);
        col = mix(col, coreHot, smoothstep(0.92, 0.99, vein) * fineCrack * 0.55 * pulse);

        // Soft twilight fade deep into north chasm (eliminates loud portrait top band!)
        float northFade = 1.0 - smoothstep(-1.5, -9.0, vWorldPos.z) * 0.72;
        float edgeX = 1.0 - smoothstep(19.0, 34.0, abs(vWorldPos.x - ${ (WORLD_W * 0.5).toFixed(1) }));
        float edgeZ = 1.0 - smoothstep(18.0, 29.0, abs(vWorldPos.z - ${ (WORLD_H * 0.5).toFixed(1) }));
        col *= mix(0.22, 1.0, edgeX * edgeZ) * northFade;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AnimatedMagmaRiver';
  mesh.position.set(WORLD_W * 0.5, -2.65, WORLD_H * 0.5);
  return mesh;
}

function buildColumnarBasaltClusters(colMat: THREE.Material, capMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ColumnarBasaltClusters';
  const hexGeo = new THREE.CylinderGeometry(0.94, 1.04, 1.0, 6);
  const capGeo = new THREE.CylinderGeometry(0.86, 0.94, 0.12, 6);

  const anchors: ReadonlyArray<readonly [number, number, number]> = [
    [-3.6, -3.5, 5.2], [-2.2, -4.6, 4.1], [16.2, -3.6, 5.4], [17.4, -4.5, 4.2],
    [-3.9, 2.8, 3.8], [-4.3, 7.2, 3.1], [-4.1, 11.8, 2.8],
    [17.8, 3.2, 3.9], [18.2, 7.8, 3.2], [18.0, 12.6, 2.9],
    [5.8, -4.2, 4.0], [8.2, -4.3, 4.2],
  ];

  for (let i = 0; i < anchors.length; i++) {
    const [ax, az, baseH] = anchors[i];
    for (let j = 0; j < 3; j++) {
      const ang = (j * 2.15 + i * 0.9) % (Math.PI * 2);
      const rad = j === 0 ? 0 : 0.78 + hash2D(i, j + 11) * 0.36;
      const cx = ax + Math.cos(ang) * rad;
      const cz = az + Math.sin(ang) * rad;
      const r = (j === 0 ? 0.68 : 0.46) + hash2D(i + 3, j) * 0.20;
      const h = baseH * (j === 0 ? 1.0 : 0.58 + hash2D(i, j + 4) * 0.34);
      const by = terrainHeightAt(cx, cz) - 1.1;

      const col = new THREE.Mesh(hexGeo, colMat);
      col.position.set(cx, by + h * 0.5, cz);
      col.scale.set(r, h, r);
      col.rotation.y = hash2D(i, j + 9) * Math.PI;
      col.castShadow = true;
      col.receiveShadow = true;
      g.add(col);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(cx, by + h + 0.02, cz);
      cap.scale.set(r, 1.0, r);
      cap.rotation.y = col.rotation.y;
      cap.receiveShadow = true;
      g.add(cap);
    }
  }
  return g;
}

function buildPerimeterSnowDrifts(snowMat: THREE.Material, darkRockMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'PerimeterSnowDrifts';
  const moundGeo = new THREE.SphereGeometry(1.0, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const cragGeo = new THREE.DodecahedronGeometry(1.0, 0);
  // Subtle low flank frost drifts (never pale blue oval balls!)
  const flankDrifts: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-2.05, 1.8, 0.95, 0.11, 1.55],
    [-2.15, 13.8, 1.05, 0.13, 1.75],
    [16.05, 2.8, 1.02, 0.12, 1.65],
    [16.15, 15.2, 0.92, 0.11, 1.45],
  ];
  for (let i = 0; i < flankDrifts.length; i++) {
    const [dx, dz, sx, sy, sz] = flankDrifts[i];
    const m = new THREE.Mesh(moundGeo, snowMat);
    m.position.set(dx, terrainHeightAt(dx, dz) - 0.02, dz);
    m.scale.set(sx, sy, sz);
    m.rotation.y = hash2D(i, 19) * Math.PI;
    m.receiveShadow = true;
    g.add(m);
  }
  // Rough dark basalt rock ledges framing north gorge (replaces smooth pale-blue ovals!)
  const northRocks: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.55, -1.75, 1.25, 0.34, 0.85],
    [13.45, -1.75, 1.25, 0.34, 0.85],
    [7.00, -2.05, 1.55, 0.38, 0.95],
  ];
  for (let i = 0; i < northRocks.length; i++) {
    const [dx, dz, sx, sy, sz] = northRocks[i];
    const m = new THREE.Mesh(cragGeo, darkRockMat);
    m.position.set(dx, terrainHeightAt(dx, dz) + 0.08, dz);
    m.scale.set(sx, sy, sz);
    m.rotation.set(0.12, hash2D(i, 31) * Math.PI, (i - 1) * 0.14);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/**
 * Overlapping stepped dark basalt ridge silhouettes spanning the north chasm behind the
 * twin North Flues, breaking up the repeating Voronoi lava wall into dramatic shadowed rifts.
 */
function buildNorthChasmSilhouettes(cliffMat: THREE.Material, stoneMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'NorthChasmSilhouettes';
  const slabGeo = new THREE.CylinderGeometry(0.72, 1.18, 1.0, 6);
  const blockGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
  // Placed right across z in [-2.6..-5.2] with narrow rift slots near x=3.5 / x=10.5
  const ridges: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [-0.9, -3.1, 1.65, 3.8, 1.25, 0.12],
    [1.6, -4.1, 1.15, 2.9, 1.10, -0.08],
    [5.2, -3.5, 1.50, 3.4, 1.25, 0.09],
    [7.0, -4.4, 1.75, 4.2, 1.35, -0.05],
    [8.8, -3.6, 1.45, 3.2, 1.20, -0.10],
    [12.4, -4.0, 1.20, 3.0, 1.15, 0.08],
    [14.9, -3.2, 1.70, 3.9, 1.28, -0.11],
  ];
  for (let i = 0; i < ridges.length; i++) {
    const [x, z, rx, h, rz, tilt] = ridges[i];
    const by = terrainHeightAt(x, z) - 1.35;
    const m = new THREE.Mesh(slabGeo, i % 2 === 0 ? cliffMat : stoneMat);
    m.position.set(x, by + h * 0.5, z);
    m.scale.set(rx, h, rz);
    m.rotation.set(0.06, hash2D(i, 41) * Math.PI, tilt);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);

    const step = new THREE.Mesh(blockGeo, stoneMat);
    step.position.set(x + (i % 2 === 0 ? 0.55 : -0.55), by + h * 0.36, z + 0.45);
    step.scale.set(rx * 0.9, h * 0.52, rz * 0.65);
    step.rotation.set(0.08, (hash2D(i, 53) - 0.5) * 0.6, -tilt * 0.7);
    step.receiveShadow = true;
    g.add(step);
  }
  return g;
}

/**
 * 14 restrained, non-grid procedural ground decals across the smooth central slate pass
 * (hairline stone cracks, weathered ash drifts, faint North Flue/Keystone scorch halos, grit).
 * Strictly radial-masked & low contrast (alpha 0.14..0.30) so unit silhouettes pop 100%!
 */
function buildCourtyardDecals(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CourtyardDecals';
  const quadGeo = new THREE.PlaneGeometry(1, 1);
  quadGeo.rotateX(-Math.PI * 0.5);

  const specs: ReadonlyArray<{ x: number; z: number; sx: number; sz: number; rot: number; kind: number; alpha: number; col: THREE.Color }> = [
    // 3 faint warm scorch halos beneath North Flues & Keystone Cairn
    { x: SPAWN_L_X, z: SPAWN_L_Z + 0.15, sx: 2.8, sz: 2.6, rot: 0.4, kind: 0, alpha: 0.28, col: new THREE.Color(0x1f1410) },
    { x: SPAWN_R_X, z: SPAWN_R_Z + 0.15, sx: 2.8, sz: 2.6, rot: 2.1, kind: 0, alpha: 0.28, col: new THREE.Color(0x1f1410) },
    { x: GOAL_X, z: GOAL_Z - 0.15, sx: 3.1, sz: 2.8, rot: 1.2, kind: 0, alpha: 0.22, col: new THREE.Color(0x281e12) },
    // 4 subtle hairline stone-crack decals
    { x: 4.2, z: 6.4, sx: 2.3, sz: 1.9, rot: 0.7, kind: 1, alpha: 0.24, col: new THREE.Color(0x1c1e24) },
    { x: 9.6, z: 8.2, sx: 2.5, sz: 2.0, rot: 2.3, kind: 1, alpha: 0.22, col: new THREE.Color(0x1c1e24) },
    { x: 5.6, z: 12.6, sx: 2.4, sz: 2.1, rot: 4.1, kind: 1, alpha: 0.25, col: new THREE.Color(0x1c1e24) },
    { x: 8.8, z: 15.1, sx: 2.2, sz: 1.8, rot: 1.6, kind: 1, alpha: 0.20, col: new THREE.Color(0x1c1e24) },
    // 4 wind-swept ash/caravan dust drifts curving spawn -> goal
    { x: 3.8, z: 3.6, sx: 3.2, sz: 2.4, rot: 1.1, kind: 2, alpha: 0.18, col: new THREE.Color(0x5a564f) },
    { x: 10.1, z: 4.1, sx: 3.1, sz: 2.3, rot: 2.6, kind: 2, alpha: 0.18, col: new THREE.Color(0x5a564f) },
    { x: 6.9, z: 9.8, sx: 3.6, sz: 2.8, rot: 0.3, kind: 2, alpha: 0.16, col: new THREE.Color(0x5e584e) },
    { x: 6.8, z: 16.4, sx: 3.3, sz: 2.6, rot: 3.8, kind: 2, alpha: 0.16, col: new THREE.Color(0x5a544c) },
    // 3 weathered grit / dark basalt pebble-fleck patches
    { x: 2.4, z: 11.4, sx: 2.5, sz: 2.2, rot: 0.9, kind: 3, alpha: 0.22, col: new THREE.Color(0x282b32) },
    { x: 11.5, z: 12.2, sx: 2.6, sz: 2.2, rot: 2.8, kind: 3, alpha: 0.20, col: new THREE.Color(0x282b32) },
    { x: 5.1, z: 5.2, sx: 2.3, sz: 2.0, rot: 5.0, kind: 3, alpha: 0.18, col: new THREE.Color(0x2a2d34) },
  ];

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uColor: { value: s.col },
        uAlpha: { value: s.alpha },
        uKind: { value: s.kind },
        uSeed: { value: i * 1.73 + 0.5 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uAlpha;
        uniform float uKind;
        uniform float uSeed;
        varying vec2 vUv;

        float h21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float vn(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
            mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        void main() {
          vec2 p = vUv - 0.5;
          float d = length(p) * 2.0;
          float radial = smoothstep(1.0, 0.35, d);
          if (radial <= 0.001) discard;

          vec2 np = (p + vec2(uSeed, -uSeed * 0.6)) * 5.2;
          float n1 = vn(np);
          float n2 = vn(np * 2.4 + vec2(3.1, 1.7));
          float mask = 0.0;

          if (uKind < 0.5) {
            // Scorch halo
            mask = smoothstep(0.95, 0.15, d + (n1 - 0.5) * 0.32) * (0.65 + n2 * 0.35);
          } else if (uKind < 1.5) {
            // Hairline irregular rock cracks
            float w = vn(np * 1.4) - 0.5;
            float crackA = 1.0 - smoothstep(0.0, 0.055, abs(n1 - 0.5 + w * 0.18));
            float crackB = 1.0 - smoothstep(0.0, 0.045, abs(n2 - 0.5));
            mask = max(crackA, crackB * 0.65) * radial;
          } else if (uKind < 2.5) {
            // Soft wind-swept ash/dust drift
            mask = smoothstep(0.32, 0.78, n1 * 0.7 + n2 * 0.3) * radial;
          } else {
            // Sparse dark pebble/grit flecks
            float grit = vn(np * 4.5);
            mask = smoothstep(0.70, 0.86, grit) * radial;
          }

          float a = clamp(mask * uAlpha, 0.0, 0.45);
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    const m = new THREE.Mesh(quadGeo, mat);
    m.position.set(s.x, terrainHeightAt(s.x, s.z) + 0.008, s.z);
    m.scale.set(s.sx, 1, s.sz);
    m.rotation.y = s.rot;
    m.renderOrder = 1;
    g.add(m);
  }
  return g;
}

/** Tiny perimeter rubble pebbles strictly outside gameplay bounds (ZERO puddles on playable floor!). */
function buildRimRubble(stoneMat: THREE.Material, rubbleMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'PerimeterRimRubble';
  const rockGeo = new THREE.DodecahedronGeometry(0.12, 0);
  const spots: ReadonlyArray<readonly [number, number]> = [
    [-0.55, 2.6], [-0.48, 8.8], [-0.62, 14.6], [-0.42, 18.2],
    [14.52, 2.4], [14.45, 7.6], [14.58, 13.8], [14.40, 17.8],
    [1.1, -0.58], [6.2, -0.62], [7.8, -0.60], [12.8, -0.56],
    [2.6, 20.52], [11.2, 20.55],
  ];
  for (let i = 0; i < spots.length; i++) {
    const [sx, sz] = spots[i];
    for (let k = 0; k < 3; k++) {
      const rx = sx + (hash2D(i, k * 3 + 1) - 0.5) * 0.52;
      const rz = sz + (hash2D(i, k * 3 + 2) - 0.5) * 0.52;
      const p = new THREE.Mesh(rockGeo, k === 0 ? stoneMat : rubbleMat);
      const sc = 0.65 + hash2D(i + 5, k) * 0.85;
      p.position.set(rx, terrainHeightAt(rx, rz) + 0.03 * sc, rz);
      p.scale.set(sc * 1.15, sc * 0.55, sc * 0.92);
      p.rotation.set(hash2D(i, k) * 0.5, hash2D(k, i) * Math.PI, hash2D(i, k + 7) * 0.4);
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);
    }
  }
  return g;
}

function buildViaductArch(stoneMat: THREE.Material, ironMat: THREE.Material, x: number, y: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const pierGeo = new THREE.BoxGeometry(1.18, 4.9, 1.42);
  const plinthGeo = new THREE.BoxGeometry(1.55, 0.95, 1.78);
  const bandGeo = new THREE.BoxGeometry(1.30, 0.18, 1.52);

  const pL = new THREE.Mesh(pierGeo, stoneMat);
  pL.position.set(-2.2, 1.9, 0);
  pL.castShadow = true;
  pL.receiveShadow = true;
  g.add(pL);

  const bL = new THREE.Mesh(plinthGeo, stoneMat);
  bL.position.set(-2.2, 0.1, 0);
  g.add(bL);

  const bandL = new THREE.Mesh(bandGeo, ironMat);
  bandL.position.set(-2.2, 2.9, 0);
  g.add(bandL);

  const pR = new THREE.Mesh(new THREE.BoxGeometry(1.14, 3.4, 1.36), stoneMat);
  pR.position.set(2.2, 1.15, 0);
  pR.rotation.z = -0.06;
  pR.castShadow = true;
  pR.receiveShadow = true;
  g.add(pR);

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.44, 6, 14, Math.PI * 0.72),
    stoneMat
  );
  arch.position.set(-0.05, 3.2, 0);
  arch.rotation.z = 0.42;
  arch.castShadow = true;
  arch.receiveShadow = true;
  g.add(arch);

  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.82, 1.02), stoneMat);
  keystone.position.set(-0.08, 5.38, 0);
  keystone.castShadow = true;
  g.add(keystone);

  const ironCap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.10), ironMat);
  ironCap.position.set(-0.08, 5.82, 0);
  g.add(ironCap);

  return g;
}

function buildLandmarkPlinth(
  ironMat: THREE.Material,
  brassMat: THREE.Material,
  slateMat: THREE.Material,
  runeColorHex: number,
  x: number,
  z: number,
  radius = 0.88
): { group: THREE.Group; runeMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.position.set(x, terrainHeightAt(x, z), z);

  const outer = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.90, radius, 0.08, 8), ironMat);
  outer.rotation.y = Math.PI / 8;
  outer.position.y = 0.036;
  outer.castShadow = true;
  outer.receiveShadow = true;
  g.add(outer);

  const innerSlate = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.76, radius * 0.79, 0.026, 8), slateMat);
  innerSlate.rotation.y = Math.PI / 8;
  innerSlate.position.y = 0.072;
  innerSlate.receiveShadow = true;
  g.add(innerSlate);

  const brassRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.82, 0.028, 6, 8), brassMat);
  brassRing.rotation.x = Math.PI * 0.5;
  brassRing.rotation.z = Math.PI / 8;
  brassRing.position.y = 0.076;
  g.add(brassRing);

  const runeMat = new THREE.MeshStandardMaterial({
    color: runeColorHex,
    emissive: new THREE.Color(runeColorHex),
    emissiveIntensity: 1.48,
    roughness: 0.34,
    metalness: 0.1,
  });
  const runeRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.62, 0.02, 6, 24), runeMat);
  runeRing.rotation.x = Math.PI * 0.5;
  runeRing.position.y = 0.086;
  runeRing.name = 'landmarkRuneRing';
  g.add(runeRing);

  return { group: g, runeMat };
}

/**
 * Hollowed iron cauldron brazier whose bowl center sits at y = 0.72 to match @art-vfx flames.
 */
function buildIronBrazier(
  ironMat: THREE.Material,
  brassMat: THREE.Material,
  emberMat: THREE.Material,
  coalDarkMat: THREE.Material,
  x: number,
  z: number
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, terrainHeightAt(x, z), z);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.27, 0.24, 6), ironMat);
  plinth.position.y = 0.12;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 0.34, 6), ironMat);
  stem.position.y = 0.37;
  stem.castShadow = true;
  g.add(stem);

  // Flared iron cauldron profile ending with rim at y = 0.78 (coal bed centered at y = 0.70..0.72)
  const lathePts = [
    new THREE.Vector2(0.00, 0.52),
    new THREE.Vector2(0.13, 0.53),
    new THREE.Vector2(0.24, 0.60),
    new THREE.Vector2(0.29, 0.71),
    new THREE.Vector2(0.30, 0.78),
    new THREE.Vector2(0.23, 0.79),
    new THREE.Vector2(0.21, 0.72),
    new THREE.Vector2(0.16, 0.61),
    new THREE.Vector2(0.00, 0.59),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 10), ironMat);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.024, 6, 12), brassMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.y = 0.75;
  g.add(collar);

  const ashBed = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.05, 8), coalDarkMat);
  ashBed.position.y = 0.65;
  g.add(ashBed);

  const coalGeo = new THREE.DodecahedronGeometry(0.068, 0);
  const coalGroup = new THREE.Group();
  coalGroup.name = 'brazierEmber';
  coalGroup.position.y = 0.695;
  const offsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.0, 0.02, 0.0, 1.15],
    [0.08, 0.0, 0.045, 0.85],
    [-0.075, 0.005, 0.06, 0.82],
    [0.025, 0.0, -0.08, 0.78],
    [-0.065, 0.01, -0.055, 0.72],
  ];
  for (const [ox, oy, oz, sc] of offsets) {
    const c = new THREE.Mesh(coalGeo, emberMat);
    c.position.set(ox, oy, oz);
    c.scale.set(sc, sc * 0.58, sc * 0.92);
    coalGroup.add(c);
  }
  g.add(coalGroup);

  return g;
}

/**
 * Builds organic, asymmetric natural rocky gorge walls framing both flanks of the 14x20 pass.
 * Replaces artificial straight black retaining fences with multi-tiered basalt cliff escarpments,
 * frost-dusted talus boulders, jutting slate ledges, subtle alpine curb stones, and fallen
 * Fifth-Dynasty stone pillars / broken arch ribs for environmental storytelling.
 */
function buildNaturalGorgeWalls(
  cliffMat: THREE.Material,
  stoneMat: THREE.Material,
  snowMat: THREE.Material,
  rubbleMat: THREE.Material,
  mossStoneMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'NaturalGorgeWalls';

  const boulderGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const ledgeGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
  const buttressGeo = new THREE.CylinderGeometry(0.76, 1.08, 1.0, 6);
  const curbGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const driftGeo = new THREE.SphereGeometry(1.0, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const pillarDrumGeo = new THREE.CylinderGeometry(0.32, 0.35, 1.25, 8);
  const brokenRibGeo = new THREE.TorusGeometry(1.15, 0.22, 6, 10, Math.PI * 0.58);

  for (const side of [-1, 1]) {
    const edgeX = side < 0 ? 0 : WORLD_W;

    // 1. Multi-tiered basalt cliff escarpments & buttresses hugging x in [-3.0..-0.5] / [14.5..17.0]
    let z = -1.2;
    let idx = 0;
    while (z <= WORLD_H + 0.6) {
      const sSeed = side < 0 ? 11 : 47;
      const n1 = hash2D(idx + sSeed, 3.1);
      const n2 = hash2D(idx + sSeed, 7.7);
      const n3 = hash2D(idx + sSeed, 13.3);
      const bx = edgeX + side * (1.28 + n1 * 1.48);
      const bz = z + (n2 - 0.5) * 0.72;
      const h = 1.45 + n3 * 2.45 * (1.0 - smoothstep(14.5, 22.0, bz) * 0.42);
      const rx = 0.78 + n2 * 0.68;
      const rz = 0.95 + n1 * 0.85;
      const by = terrainHeightAt(bx, bz) - 0.55;

      const buttress = new THREE.Mesh(buttressGeo, idx % 3 === 0 ? stoneMat : cliffMat);
      buttress.position.set(bx, by + h * 0.5, bz);
      buttress.scale.set(rx, h, rz);
      buttress.rotation.set((n1 - 0.5) * 0.14, n2 * Math.PI, -side * (0.08 + n3 * 0.10));
      buttress.castShadow = true;
      buttress.receiveShadow = true;
      g.add(buttress);

      // Frost-dusted flat cap or jutting slate ledge shelf
      if (n3 > 0.36) {
        const ledge = new THREE.Mesh(ledgeGeo, idx % 2 === 0 ? cliffMat : mossStoneMat);
        const lx = bx - side * (0.42 + n1 * 0.25);
        const ly = by + h * (0.48 + n2 * 0.28);
        ledge.position.set(lx, ly, bz + (n3 - 0.5) * 0.35);
        ledge.scale.set(0.95 + n1 * 0.55, 0.28 + n2 * 0.22, 1.2 + n3 * 0.75);
        ledge.rotation.set((n2 - 0.5) * 0.18, (n1 - 0.5) * 0.5, -side * 0.12);
        ledge.castShadow = true;
        ledge.receiveShadow = true;
        g.add(ledge);

        if (n1 > 0.45) {
          const cap = new THREE.Mesh(driftGeo, snowMat);
          cap.position.set(lx, ly + 0.11, ledge.position.z);
          cap.scale.set(0.46 + n2 * 0.22, 0.065 + n3 * 0.035, 0.56 + n1 * 0.28);
          cap.rotation.y = n3 * Math.PI;
          cap.receiveShadow = true;
          g.add(cap);
        }
      }

      // Talus boulder tucked cleanly against the outer skirt (never crossing into [0..14])
      const tx = edgeX + side * (0.64 + n2 * 0.46);
      const ty = terrainHeightAt(tx, bz);
      const tr = 0.28 + n1 * 0.30;
      const talus = new THREE.Mesh(boulderGeo, n3 > 0.55 ? rubbleMat : cliffMat);
      talus.position.set(tx, ty + tr * 0.34, bz + (n1 - 0.5) * 0.55);
      talus.scale.set(tr * 1.18, tr * 0.72, tr * 1.05);
      talus.rotation.set(n2 * 1.2, n3 * Math.PI, n1 * 0.9);
      talus.castShadow = true;
      talus.receiveShadow = true;
      g.add(talus);

      z += 1.95 + n2 * 0.75;
      idx++;
    }

    // 2. Subtle organic alpine curb stones & gravel scatter marking the walkable edge (NOT a fence!)
    for (let cz = 0.3; cz <= WORLD_H - 0.3; cz += 0.92) {
      const sSeed = side < 0 ? 71 : 103;
      const skip = hash2D(cz * 3.1, sSeed);
      if (skip < 0.22) continue;
      const ox = edgeX + side * (0.14 + hash2D(cz, sSeed + 5) * 0.26);
      const sc = 0.52 + hash2D(cz + 2, sSeed) * 0.78;
      const stone = new THREE.Mesh(curbGeo, skip > 0.65 ? stoneMat : rubbleMat);
      stone.position.set(ox, terrainHeightAt(ox, cz) + 0.03 * sc, cz + (skip - 0.5) * 0.32);
      stone.scale.set(sc * 1.15, sc * 0.38, sc * (1.25 + skip * 0.8));
      stone.rotation.set((skip - 0.5) * 0.22, hash2D(sSeed, cz) * Math.PI, (skip - 0.5) * 0.2);
      stone.castShadow = true;
      stone.receiveShadow = true;
      g.add(stone);
    }

    // 3. Soft low frost drifts nestled along rocky coves
    for (let fz = 2.0; fz <= WORLD_H - 2.0; fz += 5.4) {
      const sSeed = side < 0 ? 131 : 173;
      const fx = edgeX + side * (0.58 + hash2D(fz, sSeed) * 0.38);
      const drift = new THREE.Mesh(driftGeo, snowMat);
      drift.position.set(fx, terrainHeightAt(fx, fz) - 0.02, fz);
      drift.scale.set(0.45 + hash2D(sSeed, fz) * 0.28, 0.14, 1.05 + hash2D(fz + 3, sSeed) * 0.65);
      drift.rotation.y = (hash2D(fz, sSeed + 9) - 0.5) * 0.4;
      drift.receiveShadow = true;
      g.add(drift);
    }
  }

  // 4. Environmental storytelling: fallen mossy Fifth-Dynasty pillars & buried broken arch ribs
  const pillarSpots: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-1.85, 4.4, 0.18, 0.42, 1.48],
    [-1.95, 15.6, -0.22, -0.58, 1.54],
    [WORLD_W + 1.92, 6.2, 0.16, 0.66, 1.44],
    [WORLD_W + 1.82, 16.4, -0.18, -0.35, 1.52],
  ];
  for (const [px, pz, rx, ry, rz] of pillarSpots) {
    const drum = new THREE.Mesh(pillarDrumGeo, mossStoneMat);
    drum.position.set(px, terrainHeightAt(px, pz) + 0.18, pz);
    drum.rotation.set(rx, ry, rz);
    drum.castShadow = true;
    drum.receiveShadow = true;
    g.add(drum);
  }

  const ribSpots: ReadonlyArray<readonly [number, number, number, number]> = [
    [-2.45, 9.8, Math.PI * 0.44, -0.32],
    [WORLD_W + 2.48, 10.6, -Math.PI * 0.42, 0.34],
  ];
  for (const [rx, rz, rotY, tilt] of ribSpots) {
    const rib = new THREE.Mesh(brokenRibGeo, stoneMat);
    rib.position.set(rx, terrainHeightAt(rx, rz) + 0.35, rz);
    rib.rotation.set(0.18, rotY, tilt);
    rib.castShadow = true;
    rib.receiveShadow = true;
    g.add(rib);
  }

  return g;
}

function buildCliffSpires(cliffMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const spireSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-5.4, -5.8, 2.5, 8.2, 0.22],
    [-1.4, -6.2, 2.0, 7.2, 0.14],
    [1.8, -6.4, 1.6, 7.8, 0.10],
    [5.0, -6.8, 1.6, 8.2, -0.14],
    [9.0, -6.8, 1.6, 8.0, 0.14],
    [12.4, -6.3, 1.7, 7.6, -0.10],
    [15.6, -6.0, 2.2, 7.4, -0.16],
    [19.2, -6.4, 2.8, 8.6, -0.24],
    [-7.6, 2.4, 2.9, 6.8, 0.20],
    [-8.4, 10.6, 3.1, 5.6, 0.18],
    [21.6, 3.0, 3.0, 7.2, -0.22],
    [22.4, 11.4, 3.2, 5.8, -0.18],
  ];
  const baseGeo = new THREE.ConeGeometry(1.0, 1.0, 6, 2);
  for (let i = 0; i < spireSpecs.length; i++) {
    const [x, z, r, h, lean] = spireSpecs[i];
    const m = new THREE.Mesh(baseGeo, cliffMat);
    const by = terrainHeightAt(x, z) - 1.6;
    m.position.set(x, by + h * 0.5, z);
    m.scale.set(r, h, r * (0.85 + hash2D(i, 7) * 0.35));
    m.rotation.set((hash2D(i, 2) - 0.5) * 0.15, hash2D(i, 4) * Math.PI, lean);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

interface MistSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  col: number;
  op: number;
  speed: number;
  ph: number;
}

function buildCanyonMistPlanes(textures: PbrTextureBundle): {
  group: THREE.Group;
  planes: Array<{ mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; spec: MistSpec }>;
} {
  const mistTex = textures.vfx?.smoke ?? makeFallbackTexture(180, 196, 220);
  const g = new THREE.Group();
  const planes: Array<{ mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; spec: MistSpec }> = [];
  const specs: MistSpec[] = [
    { x: SPAWN_L_X, y: 1.5, z: -3.2, sx: 6.8, sy: 3.8, col: 0x26344d, op: 0.22, speed: 0.14, ph: 0.0 },
    { x: SPAWN_R_X, y: 1.5, z: -3.2, sx: 6.8, sy: 3.8, col: 0x26344d, op: 0.22, speed: 0.12, ph: 1.8 },
    { x: WORLD_W * 0.5, y: 2.1, z: -4.6, sx: 17.5, sy: 6.5, col: 0x243148, op: 0.26, speed: 0.09, ph: 0.7 },
    { x: WORLD_W * 0.5, y: 2.8, z: -7.8, sx: 19.0, sy: 7.2, col: 0x1d273c, op: 0.24, speed: 0.08, ph: 2.1 },
    { x: -10.2, y: 1.6, z: 3.2, sx: 7.5, sy: 4.2, col: 0x222d44, op: 0.14, speed: 0.08, ph: 2.5 },
    { x: 24.2, y: 1.6, z: 4.0, sx: 7.5, sy: 4.2, col: 0x222d44, op: 0.14, speed: 0.07, ph: 3.9 },
  ];
  const quad = new THREE.PlaneGeometry(1, 1);
  for (const s of specs) {
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: s.col,
      transparent: true,
      opacity: s.op,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(quad, mat);
    m.position.set(s.x, s.y, s.z);
    m.scale.set(s.sx, s.sy, 1);
    m.rotation.x = -0.35;
    g.add(m);
    planes.push({ mesh: m, spec: s });
  }
  return { group: g, planes };
}

export function buildCanyonDiorama(textures: PbrTextureBundle = {}): CanyonDiorama {
  const group = new THREE.Group();
  group.name = 'CairnfallCanyonDiorama';

  const uniformTime = { value: 0 };
  group.add(buildSculptedCanyonMesh(textures, uniformTime));

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6e7890,
    map: textures.basalt?.map ?? null,
    normalMap: textures.basalt?.normalMap ?? null,
    normalScale: new THREE.Vector2(1.45, 1.45),
    emissive: new THREE.Color(0x101726),
    emissiveIntensity: 0.42,
    roughness: 0.80,
    metalness: 0.12,
  });
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x5c6882,
    map: textures.basalt?.map ?? null,
    normalMap: textures.basalt?.normalMap ?? null,
    normalScale: new THREE.Vector2(1.65, 1.65),
    emissive: new THREE.Color(0x101726),
    emissiveIntensity: 0.48,
    roughness: 0.84,
    metalness: 0.08,
  });
  const mossStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5a6866,
    map: textures.basalt?.map ?? null,
    normalMap: textures.basalt?.normalMap ?? null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.88,
    metalness: 0.06,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0x5b6778,
    map: textures.ashSnow?.map ?? null,
    normalMap: textures.ashSnow?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.96,
    metalness: 0.02,
  });
  const rubbleMat = new THREE.MeshStandardMaterial({
    color: 0x454956,
    roughness: 0.88,
    metalness: 0.10,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e2028,
    roughness: 0.76,
    metalness: 0.24,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x35323b,
    roughness: 0.40,
    metalness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc2984c,
    roughness: 0.28,
    metalness: 0.90,
  });
  const coalDarkMat = new THREE.MeshStandardMaterial({
    color: 0x141010,
    roughness: 0.96,
    metalness: 0.02,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xe65816,
    emissive: new THREE.Color(0xf05212),
    emissiveIntensity: 1.65,
    roughness: 0.34,
    metalness: 0.0,
  });

  group.add(buildAnimatedMagmaRiver(uniformTime));
  group.add(buildCourtyardDecals());
  group.add(buildNaturalGorgeWalls(cliffMat, stoneMat, snowMat, rubbleMat, mossStoneMat));
  group.add(buildNorthChasmSilhouettes(cliffMat, stoneMat));
  group.add(buildColumnarBasaltClusters(cliffMat, stoneMat));
  group.add(buildPerimeterSnowDrifts(snowMat, cliffMat));
  group.add(buildRimRubble(stoneMat, rubbleMat));

  // Tight dark-iron octagonal landmark plinths framing the 2x2 spawns & goal
  const landmarkRunes: THREE.MeshStandardMaterial[] = [];
  const plinthSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [SPAWN_L_X, SPAWN_L_Z, 0xe84232, 0.88],
    [SPAWN_R_X, SPAWN_R_Z, 0xe84232, 0.88],
    [GOAL_X, GOAL_Z, 0xf2a638, 0.92],
  ];
  for (const [lx, lz, col, rad] of plinthSpecs) {
    const p = buildLandmarkPlinth(ironMat, brassMat, slateMat, col, lx, lz, rad);
    group.add(p.group);
    landmarkRunes.push(p.runeMat);
  }

  group.add(buildViaductArch(stoneMat, ironMat, -5.8, -1.6, 14.2, Math.PI * 0.42));
  group.add(buildViaductArch(stoneMat, ironMat, 19.8, -1.5, 12.2, -Math.PI * 0.46));
  group.add(buildCliffSpires(cliffMat));

  const brazierEmbers: THREE.Object3D[] = [];
  for (const [bx, bz] of BRAZIER_POSITIONS) {
    const br = buildIronBrazier(ironMat, brassMat, emberMat, coalDarkMat, bx, bz);
    const emb = br.getObjectByName('brazierEmber');
    if (emb) brazierEmbers.push(emb);
    group.add(br);
  }

  const mist = buildCanyonMistPlanes(textures);
  group.add(mist.group);

  const update = (time: number): void => {
    uniformTime.value = time;
    emberMat.emissiveIntensity = 1.52 + Math.sin(time * 5.2) * 0.22 + Math.sin(time * 11.7) * 0.10;
    for (let i = 0; i < landmarkRunes.length; i++) {
      landmarkRunes[i].emissiveIntensity = 1.38 + Math.sin(time * 2.8 + i * 1.4) * 0.22;
    }
    for (let i = 0; i < brazierEmbers.length; i++) {
      const s = 0.96 + Math.sin(time * 6.4 + i * 1.9) * 0.06;
      brazierEmbers[i].scale.set(s, s, s);
    }
    for (const p of mist.planes) {
      const { mesh, spec } = p;
      mesh.position.x = spec.x + Math.sin(time * spec.speed + spec.ph) * 0.95;
      mesh.position.y = spec.y + Math.cos(time * spec.speed * 0.7 + spec.ph) * 0.22;
      mesh.material.opacity = spec.op * (0.82 + Math.sin(time * spec.speed * 1.3 + spec.ph) * 0.18);
    }
  };

  const dispose = (): void => {
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    });
  };

  return { group, terrainHeightAt, update, dispose };
}

// --- Backward-Compatible Legacy Helper Exports ---

export function buildBorderCairnTransforms(): CairnTransform[] {
  const clusters: ReadonlyArray<readonly [number, number, number]> = [
    [-1.08, -0.92, 1.18], [-0.42, -1.06, 0.72], [-1.14, 0.28, 0.84],
    [15.08, -0.95, 1.12], [14.38, -1.08, 0.68],
    [5.85, -1.08, 0.92], [8.15, -1.08, 0.82],
    [-1.12, 7.60, 1.14], [-1.05, 8.75, 0.74],
    [15.14, 5.40, 1.08], [15.02, 6.45, 0.66],
    [15.10, 15.10, 0.96],
    [-1.06, 19.65, 1.10], [-0.28, 20.85, 0.76],
    [15.08, 19.85, 1.04], [13.65, 20.92, 0.70],
  ];
  return clusters.map(([x, z, scale], i) => ({
    x,
    y: terrainHeightAt(x, z),
    z,
    scale,
    yaw: (i * 2.17 + 0.4) % (Math.PI * 2),
  }));
}

export const buildBorderPineTransforms = buildBorderCairnTransforms;

export function buildTerrainGeometry(): {
  vertexData: Float32Array;
  indexData: Uint32Array;
  indexCount: number;
  stride: number;
} {
  const v = new Float32Array(TERRAIN_VERTEX_STRIDE * 3);
  v[0] = 0; v[4] = 1; v[6] = 0.5; v[7] = 0.5; v[8] = 0.5; v[10] = 0.8;
  v[TERRAIN_VERTEX_STRIDE] = 1; v[TERRAIN_VERTEX_STRIDE + 4] = 1;
  v[TERRAIN_VERTEX_STRIDE * 2 + 2] = 1; v[TERRAIN_VERTEX_STRIDE * 2 + 4] = 1;
  return { vertexData: v, indexData: new Uint32Array([0, 1, 2]), indexCount: 3, stride: TERRAIN_VERTEX_STRIDE };
}

export function buildFissureMeshGeometry(): ReturnType<typeof buildTerrainGeometry> {
  return buildTerrainGeometry();
}

export function buildCanyonFissureLines(): number[] {
  return [];
}

export function buildPathRibbonLines(snapshot: SnapshotPathLike): number[] {
  const out: number[] = [];
  sharedLeftMask.fill(0);
  sharedRightMask.fill(0);
  for (let i = 0; i < snapshot.leftPathLen; i++) {
    const idx = snapshot.buf[snapshot.leftPathOffset + i] | 0;
    if (idx >= 0 && idx < sharedLeftMask.length) sharedLeftMask[idx] = 1;
  }
  for (let i = 0; i < snapshot.rightPathLen; i++) {
    const idx = snapshot.buf[snapshot.rightPathOffset + i] | 0;
    if (idx >= 0 && idx < sharedRightMask.length) sharedRightMask[idx] = 1;
  }
  const emitPath = (
    offset: number,
    len: number,
    otherMask: Uint8Array,
    sideSign: number,
    color: readonly number[],
    yHeight: number
  ): void => {
    const laneOffset = 0.12 * sideSign;
    for (let i = 0; i < len - 1; i++) {
      const idxA = snapshot.buf[offset + i] | 0;
      const idxB = snapshot.buf[offset + i + 1] | 0;
      const ax0 = ((idxA % GRID_COLS) + 0.5) * NAV_UNIT;
      const az0 = (((idxA / GRID_COLS) | 0) + 0.5) * NAV_UNIT;
      const bx0 = ((idxB % GRID_COLS) + 0.5) * NAV_UNIT;
      const bz0 = (((idxB / GRID_COLS) | 0) + 0.5) * NAV_UNIT;
      const dx = bx0 - ax0;
      const dz = bz0 - az0;
      const segLen = Math.hypot(dx, dz) || 1;
      const orient = dz > 0.01 || (Math.abs(dz) <= 0.01 && dx < 0) ? 1 : -1;
      const nx = (dz / segLen) * orient;
      const nz = (-dx / segLen) * orient;
      const offA = idxA >= 0 && idxA < otherMask.length && otherMask[idxA] === 1 ? laneOffset : 0;
      const offB = idxB >= 0 && idxB < otherMask.length && otherMask[idxB] === 1 ? laneOffset : 0;
      out.push(
        ax0 + nx * offA, yHeight, az0 + nz * offA, color[0], color[1], color[2], color[3],
        bx0 + nx * offB, yHeight, bz0 + nz * offB, color[0], color[1], color[2], color[3]
      );
    }
  };
  emitPath(snapshot.leftPathOffset, snapshot.leftPathLen, sharedRightMask, -1, PALETTE.pathLeft, 0.08);
  emitPath(snapshot.rightPathOffset, snapshot.rightPathLen, sharedLeftMask, 1, PALETTE.pathRight, 0.085);
  return out;
}
