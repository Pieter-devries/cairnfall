/**
 * Three.js WebGL2 PBR Renderer (Sprint 5: Gridless 14x20, Multi-Footprint, Ink Outlines,
 * BTD6 3-Path Capstone Visuals, Zero GL Errors) + Node-Safe Canvas2D Fallback.
 * Owned by @art-camera. Guarantees ZERO game-state mutation.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import {
  ALL_MODEL_KEYS,
  CREEP_MODELS,
  CREEP_SKILLS,
  FACTIONS,
  GOAL_CELL,
  GRID_COLS,
  GRID_ROWS,
  MODULES_LAYOUT,
  SNAPSHOT_LAYOUT,
  SPAWN_LEFT,
  SPAWN_RIGHT,
  TILE_KIND,
  TOWER_KINDS,
} from '../shared/constants.ts';
import {
  BRAZIER_POSITIONS,
  buildBorderCairnTransforms,
  buildCanyonDiorama,
  NAV_UNIT,
  terrainHeightAt,
  WORLD_H,
  WORLD_W,
  type CanyonDiorama,
  type PbrTextureBundle,
} from './background/terrain3d.ts';
import {
  buildEvolutionAttachmentsThree,
  buildFallbackModelLibraryThree,
  buildOutlineGeometry,
  loadAllGlbModelsThree,
  type ThreeModelEntry,
} from './models/glb-loader.ts';
import { loadPbrTextures } from './models/textures.ts';
import {
  drawHudOverlay,
  VfxSystem3D,
  type GhostCellState,
  type InspectedTowerState,
  type TowerMetaEntry,
  type VfxUiState,
} from './vfx/vfx3d.ts';

const SPAWN_L_X = (SPAWN_LEFT.col + 1) * NAV_UNIT;
const SPAWN_L_Z = (SPAWN_LEFT.row + 1) * NAV_UNIT;
const SPAWN_R_X = (SPAWN_RIGHT.col + 1) * NAV_UNIT;
const SPAWN_R_Z = (SPAWN_RIGHT.row + 1) * NAV_UNIT;
const GOAL_X = (GOAL_CELL.col + 1) * NAV_UNIT;
const GOAL_Z = (GOAL_CELL.row + 1) * NAV_UNIT;

export interface ModelLibraryEntry {
  geometry: THREE.BufferGeometry;
  baseGeometry?: THREE.BufferGeometry | null;
  turretGeometry?: THREE.BufferGeometry | null;
  outlineGeometry?: THREE.BufferGeometry | null;
  splitY?: number | null;
}

export interface EvolutionAttachments {
  tier2Collar: THREE.BufferGeometry;
  tier3Crown: THREE.BufferGeometry;
  branchSpire: THREE.BufferGeometry;
  chimeraHalo: THREE.BufferGeometry;
  pathACapstone?: THREE.BufferGeometry;
  pathBCapstone?: THREE.BufferGeometry;
  pathCCapstone?: THREE.BufferGeometry;
}

export interface CameraState {
  targetX: number;
  targetZ: number;
  distance: number;
  yaw: number;
  pitch: number;
}

export type { GhostCellState, InspectedTowerState };

export interface RenderUiState extends VfxUiState {
  selectedBuildKind: number | null;
  ghostCell: GhostCellState | null;
  inspectedTower: InspectedTowerState | null;
}

export interface SimSnapshotLike {
  buf: Float32Array;
  gold: number;
  lives: number;
  tilesOffset: number;
  towersOffset: number;
  towerCount: number;
  creepsOffset: number;
  creepCount: number;
  projsOffset: number;
  projCount: number;
  vfxOffset: number;
  vfxCount: number;
  leftPathOffset: number;
  leftPathLen: number;
  rightPathOffset: number;
  rightPathLen: number;
  timeElapsed: number;
  wave: number;
  kills: number;
  factionId: number;
}

export interface ModulesStateLike {
  buf: Float32Array;
  towersOffset?: number;
  towerCount: number;
}

interface TowerMeta extends TowerMetaEntry {
  rank: number;
  isSiphon: boolean;
  branch: number;
  chimera: number;
  anomaly: number;
}

interface TowerNode {
  group: THREE.Group;
  baseMesh: THREE.Mesh;
  baseOutline: THREE.Mesh;
  turretGroup: THREE.Group;
  turretMesh: THREE.Mesh;
  turretOutline: THREE.Mesh;
  collar: THREE.Mesh;
  crown: THREE.Mesh;
  spire: THREE.Mesh;
  halo: THREE.Mesh;
  capA: THREE.Mesh | null;
  capB: THREE.Mesh | null;
  capC: THREE.Mesh | null;
  modelKey: string;
  hasSplit: boolean;
  smoothYaw: number;
  spawnAge: number;
  dustFired: boolean;
  prevPathSum: number;
  prevChimera: number;
}

interface CreepNode {
  group: THREE.Group;
  mesh: THREE.Mesh;
  outline: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  outlineMat: THREE.ShaderMaterial;
  animUniform: { value: THREE.Vector4 };
  flashUniform: { value: number };
  flashTimer: number;
}

interface TowerFootprintInfo {
  model: string;
  footprint?: readonly [number, number];
  accent: string;
  tiers: ReadonlyArray<{ range: number }>;
}

// --- Compact 4x4 Column-Major Matrix Math (Node-safe fallback & exact ray-plane picking) ---
function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye: readonly [number, number, number], target: readonly [number, number, number], up: readonly [number, number, number]): Float32Array {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function mat4Invert(m: Float32Array): Float32Array | null {
  const inv = new Float32Array(16);
  inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
  inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
  inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
  inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
  inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
  inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
  inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
  inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
  inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
  inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
  inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
  inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
  inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];

  let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (Math.abs(det) < 1e-8) return null;
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}

function getTowerFootprint(kind: number): readonly [number, number] {
  const def = TOWER_KINDS[kind] as TowerFootprintInfo | undefined;
  if (def?.footprint && def.footprint.length === 2) return def.footprint;
  return kind === 2 || kind === 4 || kind === 8 || kind === 15 || kind === 19 ? [3, 3] : [2, 2];
}

interface PaintedTexturePair {
  albedo: THREE.Texture;
  emissive: THREE.Texture | null;
}

function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 abyss = vec3(0.045, 0.052, 0.082);
        vec3 horizon = vec3(0.14, 0.17, 0.27);
        vec3 zenith = vec3(0.06, 0.08, 0.14);
        vec3 col = mix(abyss, horizon, smoothstep(0.32, 0.52, h));
        col = mix(col, zenith, smoothstep(0.52, 0.92, h));

        vec2 cp = d.xz / max(0.22, abs(d.y) + 0.20) * 1.4 + vec2(uTime * 0.008, 0.0);
        float cl = noise(cp) * 0.65 + noise(cp * 2.4 + vec2(3.1, -uTime * 0.005)) * 0.35;
        col = mix(col, vec3(0.20, 0.24, 0.36), smoothstep(0.42, 0.80, cl) * smoothstep(0.48, 0.85, h) * 0.45);

        vec3 moonDir = normalize(vec3(-0.38, 0.56, -0.74));
        float mDot = max(dot(d, moonDir), 0.0001);
        col += vec3(0.58, 0.68, 0.84) * (pow(mDot, 16.0) * 0.46 + pow(mDot, 180.0) * 0.95);

        vec3 northDir = normalize(vec3(0.0, 0.08, -1.0));
        float nDot = max(dot(d, northDir), 0.0001);
        float pulse = 0.90 + 0.10 * sin(uTime * 1.9);
        col += vec3(0.54, 0.12, 0.14) * pow(nDot, 6.0) * 0.30 * pulse;
        col += vec3(0.82, 0.28, 0.10) * pow(nDot, 14.0) * 0.16 * pulse;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

const BLIZZARD_SURFACE_FS_SNIPPET = `
  vec3 nW = normalize(vWNormal);
  // Silky Fresnel rim highlight (ZERO fwidth TV-static sparkle noise!)
  float ndv = clamp(dot(normalize(vVNormal), normalize(vViewPosition)), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 3.2) * smoothstep(-0.2, 0.65, nW.y);
  // Gentle upward top-light / cavity AO grounding
  float topAo = mix(0.88, 1.08, smoothstep(-0.45, 0.72, nW.y));
  diffuseColor.rgb *= topAo;
  // Gunmetal blue-slate toe lift so ultra-dark iron/obsidian/chitin never crushes to #020206 black!
  float darkLift = smoothstep(0.18, 0.02, dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));
  diffuseColor.rgb += vec3(0.068, 0.078, 0.105) * darkLift;
  // Subtle cool moonlit sky bounce on shadowed undersides
  diffuseColor.rgb += vec3(0.028, 0.034, 0.048) * (1.0 - smoothstep(-0.15, 0.6, nW.y));
  // Smooth Blizzard steel/brass/limestone Fresnel sheen (buttery, speckle-free!)
  float metalHint = clamp(vScultaMat.x, 0.0, 1.0);
  diffuseColor.rgb += mix(vec3(0.08, 0.10, 0.14), vec3(0.16, 0.15, 0.12), metalHint) * rim * 0.55;
`;

function createScultaPbrMaterial(textures: PbrTextureBundle): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.metalStone?.map ?? null,
    normalMap: textures.metalStone?.normalMap ?? null,
    roughnessMap: textures.metalStone?.roughnessMap ?? null,
    normalScale: new THREE.Vector2(0.36, 0.36),
    metalness: 1.0,
    roughness: 1.0,
    envMapIntensity: 1.22,
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aMat;
        attribute vec3 aEmissive;
        varying vec2 vScultaMat;
        varying vec3 vScultaEmissive;
        varying vec3 vWNormal;
        varying vec3 vVNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vScultaMat = aMat;
        vScultaEmissive = aEmissive;
        vWNormal = normalize(mat3(modelMatrix) * objectNormal);
        vVNormal = normalize(normalMatrix * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vScultaMat;
        varying vec3 vScultaEmissive;
        varying vec3 vWNormal;
        varying vec3 vVNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {${BLIZZARD_SURFACE_FS_SNIPPET}}`
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = clamp(vScultaMat.x * 0.92, 0.0, 0.90);`)
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = clamp(vScultaMat.y, 0.38, 1.0);
        #ifdef USE_ROUGHNESSMAP
          vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
          roughnessFactor = clamp(roughnessFactor * mix(0.90, 1.12, texelRoughness.g), 0.38, 1.0);
        #endif`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vScultaEmissive;`
      );
  };
  mat.customProgramCacheKey = () => 'cairnfall-sculta-pbr-v6';
  return mat;
}

const CREEP_ANIM_GLSL = `
  float cPhase = uCreepAnim.x;
  float cFly = uCreepAnim.z;
  float cStagger = uCreepAnim.w;
  if (cFly > 0.5) {
    float wingMask = smoothstep(0.14, 0.48, abs(transformed.x));
    float flap = sin(cPhase * 1.45);
    transformed.y += flap * 0.24 * wingMask;
    transformed.z -= abs(flap) * 0.08 * wingMask;
  } else {
    float legMask = smoothstep(0.38, 0.06, transformed.y);
    float legSide = transformed.x >= 0.0 ? 1.0 : -1.0;
    transformed.z += sin(cPhase) * 0.095 * legMask * legSide;
    float upperMask = smoothstep(0.34, 0.72, transformed.y);
    float twist = sin(cPhase) * 0.14 * upperMask;
    float ct = cos(twist);
    float st = sin(twist);
    vec2 rxz = vec2(transformed.x * ct - transformed.z * st, transformed.x * st + transformed.z * ct);
    transformed.x = rxz.x;
    transformed.z = rxz.y + abs(sin(cPhase)) * 0.045 * upperMask;
  }
  transformed.z -= cStagger * 0.15 * smoothstep(0.10, 0.85, transformed.y);
`;

function createPaintedUnitMaterial(pair: PaintedTexturePair): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: false,
    map: pair.albedo,
    emissive: pair.emissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: pair.emissive ?? null,
    emissiveIntensity: pair.emissive ? 1.35 : 0.0,
    metalness: 1.0,
    roughness: 1.0,
    envMapIntensity: 1.22,
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aMat;
        attribute vec3 aEmissive;
        varying vec2 vScultaMat;
        varying vec3 vScultaEmissive;
        varying vec3 vWNormal;
        varying vec3 vVNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vScultaMat = aMat;
        vScultaEmissive = aEmissive;
        vWNormal = normalize(mat3(modelMatrix) * objectNormal);
        vVNormal = normalize(normalMatrix * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vScultaMat;
        varying vec3 vScultaEmissive;
        varying vec3 vWNormal;
        varying vec3 vVNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {${BLIZZARD_SURFACE_FS_SNIPPET}}`
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = clamp(vScultaMat.x * 0.88, 0.0, 0.86);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vScultaMat.y, 0.38, 1.0);`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vScultaEmissive * 0.35;`
      );
  };
  mat.customProgramCacheKey = () => 'cairnfall-painted-unit-v1';
  return mat;
}

function createCreepMaterialPair(
  textures: PbrTextureBundle,
  paintedPair: PaintedTexturePair | null = null,
): {
  mat: THREE.MeshStandardMaterial;
  outlineMat: THREE.ShaderMaterial;
  animUniform: { value: THREE.Vector4 };
  flashUniform: { value: number };
} {
  const animUniform = { value: new THREE.Vector4(0, 1, 0, 0) };
  const flashUniform = { value: 0 };

  const creepTex = textures.organicChitin ?? textures.metalStone;
  const mat = paintedPair
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: false,
        map: paintedPair.albedo,
        emissive: paintedPair.emissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
        emissiveMap: paintedPair.emissive ?? null,
        emissiveIntensity: paintedPair.emissive ? 1.45 : 0.0,
        metalness: 1.0,
        roughness: 1.0,
        envMapIntensity: 1.22,
      })
    : new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: creepTex?.map ?? null,
        normalMap: creepTex?.normalMap ?? null,
        roughnessMap: creepTex?.roughnessMap ?? null,
        normalScale: new THREE.Vector2(0.32, 0.32),
        metalness: 1.0,
        roughness: 1.0,
        envMapIntensity: 1.22,
      });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCreepAnim = animUniform;
    shader.uniforms.uHitFlash = flashUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uCreepAnim;
        attribute vec2 aMat;
        attribute vec3 aEmissive;
        varying vec2 vScultaMat;
        varying vec3 vScultaEmissive;
        varying vec3 vWNormal;
        varying vec3 vVNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vScultaMat = aMat;
        vScultaEmissive = aEmissive;
        vWNormal = normalize(mat3(modelMatrix) * objectNormal);
        vVNormal = normalize(normalMatrix * objectNormal);
        {${CREEP_ANIM_GLSL}}`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uHitFlash;
        varying vec2 vScultaMat;
        varying vec3 vScultaEmissive;
        varying vec3 vWNormal;
        varying vec3 vVNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {${BLIZZARD_SURFACE_FS_SNIPPET}}`
      )
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = clamp(vScultaMat.x * 0.90, 0.0, 0.88);`)
      .replace(
        '#include <roughnessmap_fragment>',
        paintedPair
          ? `float roughnessFactor = clamp(vScultaMat.y, 0.38, 1.0);`
          : `float roughnessFactor = clamp(vScultaMat.y, 0.38, 1.0);
        #ifdef USE_ROUGHNESSMAP
          vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
          roughnessFactor = clamp(roughnessFactor * mix(0.90, 1.12, texelRoughness.g), 0.38, 1.0);
        #endif`
      )
      .replace(
        '#include <emissivemap_fragment>',
        paintedPair
          ? `#include <emissivemap_fragment>
        totalEmissiveRadiance += vScultaEmissive * 0.35 + vec3(1.10, 0.96, 0.82) * uHitFlash;`
          : `#include <emissivemap_fragment>
        totalEmissiveRadiance += vScultaEmissive + vec3(1.10, 0.96, 0.82) * uHitFlash;`
      );
  };
  mat.customProgramCacheKey = () => (paintedPair ? 'cairnfall-painted-creep-v1' : 'cairnfall-creep-anim-v5');

  // Animated dark-ink inverted-hull outline staying tightly glued to moving limbs & wings!
  const outlineMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uCreepAnim: animUniform },
    vertexShader: `
      uniform vec4 uCreepAnim;
      void main() {
        vec3 transformed = position;
        {${CREEP_ANIM_GLSL}}
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: `
      void main() {
        gl_FragColor = vec4(0.047, 0.055, 0.078, 1.0);
      }
    `,
  });

  return { mat, outlineMat, animUniform, flashUniform };
}

export class CairnfallRenderer {
  glCanvas: HTMLCanvasElement;
  hudCanvas: HTMLCanvasElement;
  hudCtx: CanvasRenderingContext2D;
  gl: WebGL2RenderingContext | null;
  mode: 'three-pbr' | 'canvas2d-fallback';
  camera: CameraState;
  viewProj: Float32Array;
  invViewProj: Float32Array;
  camPos: [number, number, number];
  width: number;
  height: number;
  models: Map<string, ModelLibraryEntry>;
  modelStats: { count: number; totalTriangles: number };
  loadProgress: { loaded: number; total: number; failed: number };
  hasCustomZoom: boolean;

  private threeRenderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera3d: THREE.PerspectiveCamera | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private textures: PbrTextureBundle = {};
  private diorama: CanyonDiorama | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private brazierLights: THREE.PointLight[] = [];
  private capstoneLights: THREE.PointLight[] = [];
  private cairnLight: THREE.PointLight | null = null;
  private flashLights: THREE.PointLight[] = [];
  private modelMat: THREE.MeshStandardMaterial | null = null;
  private outlineMat: THREE.MeshBasicMaterial | null = null;
  private ghostMatValid: THREE.MeshStandardMaterial | null = null;
  private ghostMatFunds: THREE.MeshStandardMaterial | null = null;
  private ghostMatInvalid: THREE.MeshStandardMaterial | null = null;
  private evolutions: EvolutionAttachments | null = null;
  private propsGroup: THREE.Group | null = null;
  private towersGroup: THREE.Group | null = null;
  private creepsGroup: THREE.Group | null = null;
  private cairnMeshes: THREE.Mesh[] = [];
  private flueMeshL: THREE.Mesh | null = null;
  private flueMeshR: THREE.Mesh | null = null;
  private cairnGoalMesh: THREE.Mesh | null = null;
  private ghostMesh: THREE.Mesh | null = null;
  private vfx: VfxSystem3D | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private composerFailed = false;
  private glErrorChecked = false;

  private towerPool = new Map<number, TowerNode>();
  private creepPool = new Map<number, CreepNode>();
  private obstaclePool = new Map<number, THREE.Mesh>();
  private unitTextureCache = new Map<string, PaintedTexturePair>();
  private unitMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
  private unitTextureLoading = new Set<string>();
  private splitOutlineCache = new Map<string, { base: THREE.BufferGeometry; turret: THREE.BufferGeometry }>();
  private creepPrevHp = new Map<number, number>();
  private creepPrevPos = new Map<number, { x: number; y: number; z: number; kind: number; isBoss: boolean }>();
  private towerMetaScratch = new Map<number, TowerMeta>();
  private lastFrameTime = -1;
  private lastKills = 0;

  constructor(glCanvas: HTMLCanvasElement, hudCanvas: HTMLCanvasElement) {
    this.glCanvas = glCanvas;
    this.hudCanvas = hudCanvas;
    this.hudCtx = hudCanvas.getContext('2d') as CanvasRenderingContext2D;
    this.gl = glCanvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
    this.mode = this.gl ? 'three-pbr' : 'canvas2d-fallback';

    this.camera = {
      targetX: WORLD_W * 0.5,
      targetZ: WORLD_H * 0.5 + 1.2,
      distance: 25.0,
      yaw: 0.0,
      pitch: 0.82,
    };
    this.viewProj = new Float32Array(16);
    this.invViewProj = new Float32Array(16);
    this.camPos = [WORLD_W * 0.5, 18, WORLD_H * 0.5 + 12];
    this.width = 1;
    this.height = 1;

    this.models = new Map();
    this.modelStats = { count: 0, totalTriangles: 0 };
    this.loadProgress = { loaded: 0, total: ALL_MODEL_KEYS.length, failed: 0 };
    this.hasCustomZoom = false;

    if (this.gl) {
      this.initThree();
    }
  }

  private getSplitOutlines(key: string, entry: ModelLibraryEntry): { base: THREE.BufferGeometry; turret: THREE.BufferGeometry } | null {
    if (!entry.baseGeometry || !entry.turretGeometry) return null;
    const cached = this.splitOutlineCache.get(key);
    if (cached && cached.base.userData.srcUuid === entry.baseGeometry.uuid) return cached;
    if (cached) {
      cached.base.dispose();
      cached.turret.dispose();
    }
    const base = buildOutlineGeometry(entry.baseGeometry, 0.017);
    const turret = buildOutlineGeometry(entry.turretGeometry, 0.017);
    if (!base || !turret) {
      base?.dispose();
      turret?.dispose();
      return null;
    }
    base.userData.srcUuid = entry.baseGeometry.uuid;
    turret.userData.srcUuid = entry.turretGeometry.uuid;
    const pair = { base, turret };
    this.splitOutlineCache.set(key, pair);
    return pair;
  }

  private initThree(): void {
    const gl = this.gl!;
    const isMobile = typeof window !== 'undefined' && (window.innerWidth || 1024) < 720;
    const checkGl = (label: string): void => {
      if (!gl.getError) return;
      const err = gl.getError();
      if (err !== 0) {
        console.warn(`[CairnfallRenderer] GL error ${err} at stage: ${label}`);
      }
    };

    this.threeRenderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      context: gl,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.threeRenderer.toneMappingExposure = 0.98;
    this.threeRenderer.shadowMap.enabled = true;
    this.threeRenderer.shadowMap.type = THREE.PCFShadowMap;
    this.threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    checkGl('renderer-init');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0f18);
    this.scene.fog = new THREE.FogExp2(0x0c0f18, 0.007);

    this.camera3d = new THREE.PerspectiveCamera(46, 1, 0.5, 200);

    // 1. Procedural twilight sky dome + isolated PMREMGenerator environment IBL
    this.skyMat = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 16), this.skyMat);
    skyDome.name = 'SkyDome';
    this.scene.add(skyDome);

    try {
      const pmrem = new THREE.PMREMGenerator(this.threeRenderer);
      const envScene = new THREE.Scene();
      const envGeo = new THREE.SphereGeometry(20, 16, 12);
      const envMat = createSkyDomeMaterial();
      envScene.add(new THREE.Mesh(envGeo, envMat));
      this.envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envRT.texture;
      envGeo.dispose();
      envMat.dispose();
      pmrem.dispose();
    } catch (_err) {
      // Non-fatal on headless/minimal WebGL contexts
    }
    checkGl('pmrem-ibl');

    // 2. Stylized PBR & VFX textures
    this.textures = loadPbrTextures('assets/textures', {
      anisotropy: Math.min(8, this.threeRenderer.capabilities.getMaxAnisotropy() || 1),
    }) as PbrTextureBundle;

    // 3. Calm, gridless 14x20 highland canyon diorama
    this.diorama = buildCanyonDiorama(this.textures);
    this.scene.add(this.diorama.group);

    // 4. Balanced high-contrast lighting rig for calm ground + vivid ink-outlined units
    this.hemiLight = new THREE.HemisphereLight(0x7a96c4, 0x2c242c, 0.88);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xe6f0ff, 2.15);
    this.keyLight.position.set(17.5, 24.0, 20.5);
    this.keyLight.target.position.set(WORLD_W * 0.5, 0, WORLD_H * 0.5);
    this.keyLight.castShadow = true;
    const shadowSize = isMobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 62;
    this.keyLight.shadow.camera.left = -12;
    this.keyLight.shadow.camera.right = 12;
    this.keyLight.shadow.camera.top = 15;
    this.keyLight.shadow.camera.bottom = -15;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.035;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x85ceff, 1.15);
    this.rimLight.position.set(-10.0, 10.5, -12.0);
    this.scene.add(this.rimLight);

    this.brazierLights = BRAZIER_POSITIONS.map(([bx, bz]) => {
      const pl = new THREE.PointLight(0xff8b28, 2.6, 6.2, 1.6);
      pl.position.set(bx, terrainHeightAt(bx, bz) + 1.05, bz);
      this.scene!.add(pl);
      return pl;
    });

    this.cairnLight = new THREE.PointLight(0xffa638, 3.2, 8.2, 1.45);
    this.cairnLight.position.set(GOAL_X, 1.65, GOAL_Z - 0.1);
    this.scene.add(this.cairnLight);

    this.flashLights = [
      new THREE.PointLight(0xffb347, 0, 7.5, 1.6),
      new THREE.PointLight(0x4df0ea, 0, 7.5, 1.6),
      new THREE.PointLight(0xe84282, 0, 7.5, 1.6),
    ];
    for (const fl of this.flashLights) this.scene.add(fl);

    // 3 dynamic accent lights illuminating the highland stone beneath T4/Chimera fortresses
    this.capstoneLights = [
      new THREE.PointLight(0xff9a3c, 0, 5.8, 1.5),
      new THREE.PointLight(0x3ef0d8, 0, 5.8, 1.5),
      new THREE.PointLight(0xb886ff, 0, 5.8, 1.5),
    ];
    for (const cl of this.capstoneLights) this.scene.add(cl);

    // 5. Shared PBR, refined charcoal BackSide outline & restrained translucent ghosts
    this.modelMat = createScultaPbrMaterial(this.textures);
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0x12151e, side: THREE.BackSide });
    this.ghostMatValid = new THREE.MeshStandardMaterial({
      color: 0x389c70, emissive: 0x164a34, emissiveIntensity: 0.24, transparent: true, opacity: 0.32, roughness: 0.50,
    });
    this.ghostMatFunds = new THREE.MeshStandardMaterial({
      color: 0xb08a3a, emissive: 0x5c4416, emissiveIntensity: 0.22, transparent: true, opacity: 0.30, roughness: 0.50,
    });
    this.ghostMatInvalid = new THREE.MeshStandardMaterial({
      color: 0xa83848, emissive: 0x5a1822, emissiveIntensity: 0.24, transparent: true, opacity: 0.32, roughness: 0.50,
    });

    // 6. Synchronous fallback silhouettes (0ms -> visible from frame 1!)
    const fallback = buildFallbackModelLibraryThree() as { library: Map<string, ModelLibraryEntry>; totalTriangles: number };
    this.models = fallback.library;
    this.modelStats = { count: 0, totalTriangles: fallback.totalTriangles };
    this.evolutions = buildEvolutionAttachmentsThree() as EvolutionAttachments;

    this.propsGroup = new THREE.Group();
    this.towersGroup = new THREE.Group();
    this.creepsGroup = new THREE.Group();
    this.scene.add(this.propsGroup);
    this.scene.add(this.towersGroup);
    this.scene.add(this.creepsGroup);

    this.cairnMeshes = [];
    const cairnGeo = this.models.get('prop_frost_pine')?.geometry;
    if (cairnGeo) {
      for (const c of buildBorderCairnTransforms()) {
        const m = new THREE.Mesh(cairnGeo, this.modelMat);
        m.position.set(c.x, c.y, c.z);
        m.scale.setScalar(c.scale);
        m.rotation.y = c.yaw;
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData.modelKey = 'prop_frost_pine';
        this.propsGroup.add(m);
        this.cairnMeshes.push(m);
      }
    }

    const flueGeo = this.models.get('prop_spawn_rift')?.geometry;
    if (flueGeo) {
      this.flueMeshL = new THREE.Mesh(flueGeo, this.modelMat);
      this.flueMeshL.position.set(SPAWN_L_X, terrainHeightAt(SPAWN_L_X, SPAWN_L_Z) + 0.08, SPAWN_L_Z);
      this.flueMeshL.scale.setScalar(1.08);
      this.flueMeshL.castShadow = true;
      this.flueMeshL.receiveShadow = true;
      this.flueMeshL.userData.modelKey = 'prop_spawn_rift';
      this.propsGroup.add(this.flueMeshL);

      this.flueMeshR = new THREE.Mesh(flueGeo, this.modelMat);
      this.flueMeshR.position.set(SPAWN_R_X, terrainHeightAt(SPAWN_R_X, SPAWN_R_Z) + 0.08, SPAWN_R_Z);
      this.flueMeshR.scale.setScalar(1.08);
      this.flueMeshR.castShadow = true;
      this.flueMeshR.receiveShadow = true;
      this.flueMeshR.userData.modelKey = 'prop_spawn_rift';
      this.propsGroup.add(this.flueMeshR);
    }

    const goalGeo = this.models.get('prop_ice_sanctum')?.geometry;
    if (goalGeo) {
      this.cairnGoalMesh = new THREE.Mesh(goalGeo, this.modelMat);
      this.cairnGoalMesh.position.set(GOAL_X, terrainHeightAt(GOAL_X, GOAL_Z) + 0.08, GOAL_Z);
      this.cairnGoalMesh.scale.setScalar(1.18);
      this.cairnGoalMesh.castShadow = true;
      this.cairnGoalMesh.receiveShadow = true;
      this.cairnGoalMesh.userData.modelKey = 'prop_ice_sanctum';
      this.propsGroup.add(this.cairnGoalMesh);
    }

    const arrowGeo = this.models.get('tower_arrow')?.geometry;
    if (arrowGeo) {
      this.ghostMesh = new THREE.Mesh(arrowGeo, this.ghostMatValid);
      this.ghostMesh.visible = false;
      this.ghostMesh.castShadow = false;
      this.scene.add(this.ghostMesh);
    }

    // 7. Volumetric VFX System
    try {
      this.vfx = new VfxSystem3D(this.scene, this.textures);
    } catch (err) {
      console.warn('[CairnfallRenderer] VfxSystem3D init skipped:', err instanceof Error ? err.message : err);
      this.vfx = null;
    }

    // 8. HDR Post-Processing Composer (restrained moody bloom, safe integer render target sizes!)
    try {
      const initW = Math.max(64, this.glCanvas.width || 256);
      const initH = Math.max(64, this.glCanvas.height || 256);
      this.composer = new EffectComposer(this.threeRenderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera3d));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.22, 0.34, 1.32);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch (err) {
      console.warn('[CairnfallRenderer] EffectComposer fallback to direct render:', err instanceof Error ? err.message : err);
      this.composer = null;
      this.composerFailed = true;
    }
    checkGl('composer-init');
  }

  private getModelMaterial(key: string): THREE.MeshStandardMaterial {
    return this.unitMaterialCache.get(key) ?? this.modelMat!;
  }

  private async tryLoadUnitTexture(url: string, anisotropy: number): Promise<THREE.Texture | null> {
    if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') return null;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      const bmp = await createImageBitmap(blob, { imageOrientation: 'none' });
      const tex = new THREE.Texture(bmp);
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = anisotropy;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      return tex;
    } catch {
      return null;
    }
  }

  private ensureUnitTexture(key: string): void {
    if (!this.gl || !this.threeRenderer || this.unitTextureCache.has(key) || this.unitTextureLoading.has(key)) return;
    this.unitTextureLoading.add(key);
    const anisotropy = Math.min(8, this.threeRenderer.capabilities.getMaxAnisotropy() || 1);
    const base = `assets/textures/units/${key}`;
    void Promise.all([
      this.tryLoadUnitTexture(`${base}_albedo.png`, anisotropy),
      this.tryLoadUnitTexture(`${base}_emissive.png`, anisotropy),
    ]).then(([albedo, emissive]) => {
      if (!albedo) {
        emissive?.dispose();
        return;
      }
      const pair: PaintedTexturePair = { albedo, emissive };
      this.unitTextureCache.set(key, pair);
      if (!key.startsWith('creep_')) {
        const mat = createPaintedUnitMaterial(pair);
        this.unitMaterialCache.set(key, mat);
        const applyMat = (m: THREE.Mesh | null): void => {
          if (m && m.userData?.modelKey === key) m.material = mat;
        };
        for (const m of this.cairnMeshes) applyMat(m);
        applyMat(this.flueMeshL);
        applyMat(this.flueMeshR);
        applyMat(this.cairnGoalMesh);
        for (const m of this.obstaclePool.values()) applyMat(m);
        for (const node of this.towerPool.values()) {
          if (node.modelKey === key) {
            node.baseMesh.material = mat;
            node.turretMesh.material = mat;
          }
        }
      } else {
        for (const node of this.creepPool.values()) {
          if (node.mesh.userData?.modelKey !== key) continue;
          const prevMat = node.mat;
          const prevOut = node.outlineMat;
          const next = createCreepMaterialPair(this.textures, pair);
          node.mat = next.mat;
          node.outlineMat = next.outlineMat;
          node.animUniform = next.animUniform;
          node.flashUniform = next.flashUniform;
          node.mesh.material = next.mat;
          node.outline.material = next.outlineMat;
          prevMat.dispose();
          prevOut.dispose();
        }
      }
    });
  }

  swapModelGeometry(key: string, entry: ModelLibraryEntry): void {
    this.models.set(key, entry);
    this.ensureUnitTexture(key);
    const apply = (mesh: THREE.Mesh | null): void => {
      if (mesh && mesh.userData?.modelKey === key && mesh.geometry !== entry.geometry) {
        mesh.geometry = entry.geometry;
      }
    };
    for (const m of this.cairnMeshes) apply(m);
    apply(this.flueMeshL);
    apply(this.flueMeshR);
    apply(this.cairnGoalMesh);
    for (const m of this.obstaclePool.values()) apply(m);

    for (const node of this.towerPool.values()) {
      if (node.modelKey !== key) continue;
      const hasSplit = Boolean(entry.baseGeometry && entry.turretGeometry);
      const splitOut = hasSplit ? this.getSplitOutlines(key, entry) : null;
      if (hasSplit && entry.baseGeometry && entry.turretGeometry) {
        node.baseMesh.geometry = entry.baseGeometry;
        node.turretMesh.geometry = entry.turretGeometry;
        node.turretMesh.visible = true;
        node.baseMesh.rotation.y = 0;
        node.baseOutline.rotation.y = 0;
        if (splitOut) {
          node.baseOutline.geometry = splitOut.base;
          node.baseOutline.visible = true;
          node.turretOutline.geometry = splitOut.turret;
          node.turretOutline.visible = true;
        }
        node.hasSplit = true;
      } else {
        node.baseMesh.geometry = entry.geometry;
        node.turretMesh.visible = false;
        node.turretOutline.visible = false;
        if (entry.outlineGeometry) {
          node.baseOutline.geometry = entry.outlineGeometry;
          node.baseOutline.visible = true;
        }
        node.hasSplit = false;
      }
    }

    for (const node of this.creepPool.values()) {
      apply(node.mesh);
      if (node.mesh.userData?.modelKey === key && entry.outlineGeometry) {
        node.outline.geometry = entry.outlineGeometry;
        node.outline.visible = true;
      }
    }
  }

  async loadModels(): Promise<void> {
    if (!this.gl) return;
    this.loadProgress = { loaded: 0, total: ALL_MODEL_KEYS.length, failed: 0 };
    const loaded = await loadAllGlbModelsThree('assets/models', {
      concurrency: 4,
      maxRetries: 3,
      onProgress: (done: number, total: number) => {
        this.loadProgress.loaded = done;
        this.loadProgress.total = total;
      },
      onModelLoaded: (key: string, entry: ThreeModelEntry) => {
        this.swapModelGeometry(key, entry);
      },
    });
    this.loadProgress.loaded = loaded.count;
    this.loadProgress.failed = loaded.failed.length;
    this.modelStats = { count: loaded.count, totalTriangles: loaded.totalTriangles };
  }

  resize(width: number, height: number, dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2)): void {
    const dprSafe = Math.max(1, Number.isFinite(dpr) ? dpr : 1);
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    const bufW = Math.max(2, Math.round(this.width * dprSafe));
    const bufH = Math.max(2, Math.round(this.height * dprSafe));
    this.glCanvas.width = bufW;
    this.glCanvas.height = bufH;
    this.hudCanvas.width = bufW;
    this.hudCanvas.height = bufH;
    this.hudCtx.setTransform(dprSafe, 0, 0, dprSafe, 0, 0);

    if (this.threeRenderer && this.camera3d) {
      this.threeRenderer.setPixelRatio(1);
      this.threeRenderer.setSize(bufW, bufH, false);
      this.camera3d.aspect = this.width / Math.max(1, this.height);
      this.camera3d.updateProjectionMatrix();
      if (this.composer && !this.composerFailed) {
        this.composer.setPixelRatio(1);
        this.composer.setSize(bufW, bufH);
      }
    }

    if (!this.hasCustomZoom) {
      this.fitDefaultCamera();
    }
  }

  fitDefaultCamera(): void {
    const aspect = this.width / Math.max(1, this.height);
    const isPortrait = aspect < 0.85;
    // Tighter zoomed-in heroic RTS framing (maximum viewport fill with zero clipping!)
    const pitch = isPortrait ? 1.00 : 0.96;
    const fov = (46 * Math.PI) / 180;
    const tanHalfY = Math.tan(fov * 0.5);

    const halfX = isPortrait ? 0.0 : 0.25;
    const zMin = isPortrait ? -0.10 : -0.25;
    const zMax = isPortrait ? WORLD_H + 0.10 : WORLD_H + 0.25;
    const padX = isPortrait ? 0.008 : 0.015;
    const padY = isPortrait ? 0.015 : 0.022;
    const targetX = WORLD_W * 0.5;
    const boundsPts: ReadonlyArray<readonly [number, number, number]> = [
      [-halfX, -0.05, zMax], [WORLD_W + halfX, -0.05, zMax],
      [-halfX, 0.0, zMin], [WORLD_W + halfX, 0.0, zMin],
      [0, 0.04, WORLD_H], [WORLD_W, 0.04, WORLD_H],
      [0, 0.04, 0], [WORLD_W, 0.04, 0],
      [SPAWN_L_X, 1.35, SPAWN_L_Z],
      [SPAWN_R_X, 1.35, SPAWN_R_Z],
      [GOAL_X, 1.65, GOAL_Z],
    ];

    const projectBound = (wx: number, wy: number, wz: number, tZ: number, dist: number): { ndcX: number; ndcY: number } | null => {
      const camY = dist * Math.sin(pitch);
      const camZ = tZ + dist * Math.cos(pitch);
      const len = Math.hypot(camY, camZ - tZ) || 1;
      const zy = camY / len;
      const zz = (camZ - tZ) / len;
      const dx = wx - targetX;
      const dy = wy - camY;
      const dz = wz - camZ;
      const vy = zz * dy - zy * dz;
      const depth = -(zy * dy + zz * dz);
      if (depth <= 0.5) return null;
      return { ndcX: dx / (depth * tanHalfY * aspect), ndcY: vy / (depth * tanHalfY) };
    };

    const solveDistFor = (tZ: number): number => {
      let lo = 12.0;
      let hi = 46.0;
      const limitX = 1 - padX * 2;
      const limitY = 1 - padY * 2;
      for (let b = 0; b < 24; b++) {
        const mid = (lo + hi) * 0.5;
        let fits = true;
        for (let i = 0; i < boundsPts.length; i++) {
          const [bx, by, bz] = boundsPts[i];
          const p = projectBound(bx, by, bz, tZ, mid);
          if (!p || Math.abs(p.ndcX) > limitX || Math.abs(p.ndcY) > limitY) {
            fits = false;
            break;
          }
        }
        if (fits) hi = mid;
        else lo = mid;
      }
      return hi;
    };

    let targetZ = isPortrait ? WORLD_H * 0.54 : WORLD_H * 0.55;
    let dist = isPortrait ? 29.5 : 20.5;
    for (let iter = 0; iter < 8; iter++) {
      dist = solveDistFor(targetZ);
      let minNdcY = 1e9;
      let maxNdcY = -1e9;
      for (let i = 0; i < boundsPts.length; i++) {
        const [bx, by, bz] = boundsPts[i];
        const p = projectBound(bx, by, bz, targetZ, dist);
        if (p) {
          if (p.ndcY < minNdcY) minNdcY = p.ndcY;
          if (p.ndcY > maxNdcY) maxNdcY = p.ndcY;
        }
      }
      const centerErr = -(minNdcY + maxNdcY) * 0.5;
      targetZ = Math.max(9.4, Math.min(isPortrait ? 10.6 : 12.6, targetZ + centerErr * 4.5));
    }
    dist = solveDistFor(targetZ);

    this.camera.targetX = targetX;
    this.camera.targetZ = targetZ;
    this.camera.pitch = pitch;
    this.camera.distance = Math.max(16.0, Math.min(44.0, dist));
  }

  resetCamera(): void {
    this.camera.targetX = WORLD_W * 0.5;
    this.camera.targetZ = WORLD_H * 0.5 + 0.9;
    this.camera.yaw = 0.0;
    this.camera.pitch = 0.96;
    this.hasCustomZoom = false;
    this.fitDefaultCamera();
  }

  panCamera(dxPx: number, dyPx: number): void {
    const scale = this.camera.distance * 0.0018;
    const c = Math.cos(this.camera.yaw);
    const s = Math.sin(this.camera.yaw);
    const wx = -dxPx * scale;
    const wz = -dyPx * scale;
    this.camera.targetX = Math.max(1.5, Math.min(WORLD_W - 1.5, this.camera.targetX + wx * c + wz * s));
    this.camera.targetZ = Math.max(1.5, Math.min(WORLD_H - 1.5, this.camera.targetZ - wx * s + wz * c));
  }

  zoomCamera(factor: number): void {
    this.hasCustomZoom = true;
    this.camera.distance = Math.max(10.5, Math.min(54.0, this.camera.distance * factor));
  }

  orbitCamera(deltaYaw: number, deltaPitch = 0): void {
    this.camera.yaw += deltaYaw;
    this.camera.pitch = Math.max(0.55, Math.min(1.38, this.camera.pitch + deltaPitch));
  }

  updateCameraMatrices(): void {
    const aspect = this.width / Math.max(1, this.height);
    const { targetX, targetZ, distance, yaw, pitch } = this.camera;
    const horiz = distance * Math.cos(pitch);
    this.camPos = [
      targetX + Math.sin(yaw) * horiz,
      distance * Math.sin(pitch),
      targetZ + Math.cos(yaw) * horiz,
    ];
    const proj = mat4Perspective((46 * Math.PI) / 180, aspect, 0.5, 200);
    const view = mat4LookAt(this.camPos, [targetX, 0, targetZ], [0, 1, 0]);
    this.viewProj = mat4Mul(proj, view);
    this.invViewProj = mat4Invert(this.viewProj) || new Float32Array(16);

    if (this.camera3d) {
      this.camera3d.position.set(this.camPos[0], this.camPos[1], this.camPos[2]);
      this.camera3d.lookAt(targetX, 0, targetZ);
      this.camera3d.updateMatrixWorld();
    }
  }

  get2DFallbackLayout(): { tile: number; ox: number; oy: number } {
    const tile = Math.max(6, Math.min((this.width - 24) / GRID_COLS, (this.height - 24) / GRID_ROWS));
    const ox = (this.width - tile * GRID_COLS) * 0.5;
    const oy = (this.height - tile * GRID_ROWS) * 0.5;
    return { tile, ox, oy };
  }

  screenToGrid(clientX: number, clientY: number, fw = 2, fh = 2): { col: number; row: number } | null {
    const rect = this.glCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    if (!this.gl) {
      const { tile, ox, oy } = this.get2DFallbackLayout();
      const rawCol = (clientX - rect.left - ox) / tile;
      const rawRow = (clientY - rect.top - oy) / tile;
      if (rawCol < -0.5 || rawCol > GRID_COLS + 0.5 || rawRow < -0.5 || rawRow > GRID_ROWS + 0.5) return null;
      return {
        col: Math.max(0, Math.min(GRID_COLS - fw, Math.round(rawCol - fw * 0.5))),
        row: Math.max(0, Math.min(GRID_ROWS - fh, Math.round(rawRow - fh * 0.5))),
      };
    }

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const unproject = (z: number): [number, number, number] => {
      const m = this.invViewProj;
      const x = m[0] * ndcX + m[4] * ndcY + m[8] * z + m[12];
      const y = m[1] * ndcX + m[5] * ndcY + m[9] * z + m[13];
      const zz = m[2] * ndcX + m[6] * ndcY + m[10] * z + m[14];
      const w = m[3] * ndcX + m[7] * ndcY + m[11] * z + m[15] || 1;
      return [x / w, y / w, zz / w];
    };

    const nearPt = unproject(-1);
    const farPt = unproject(1);
    const dy = farPt[1] - nearPt[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = -nearPt[1] / dy;
    if (t < 0) return null;

    const wx = nearPt[0] + (farPt[0] - nearPt[0]) * t;
    const wz = nearPt[2] + (farPt[2] - nearPt[2]) * t;
    if (wx < -0.5 || wx > WORLD_W + 0.5 || wz < -0.5 || wz > WORLD_H + 0.5) return null;
    return {
      col: Math.max(0, Math.min(GRID_COLS - fw, Math.round(wx / NAV_UNIT - fw * 0.5))),
      row: Math.max(0, Math.min(GRID_ROWS - fh, Math.round(wz / NAV_UNIT - fh * 0.5))),
    };
  }

  projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number; z: number } | null {
    const m = this.viewProj;
    const x = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
    const y = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
    const z = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const w = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    if (w <= 0.001) return null;
    return {
      x: ((x / w) * 0.5 + 0.5) * this.width,
      y: (0.5 - (y / w) * 0.5) * this.height,
      z: (z / w) * 0.5 + 0.5,
    };
  }

  private syncThreeObstacles(snapshot: SimSnapshotLike): void {
    if (!this.propsGroup || !this.modelMat) return;
    const b = snapshot.buf;
    const rockGeo = this.models.get('prop_glacier_rock')?.geometry;
    if (!rockGeo) return;

    const seen = new Set<number>();
    const consumed = new Uint8Array(GRID_COLS * GRID_ROWS);
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const i = r * GRID_COLS + c;
        if (consumed[i] || (b[snapshot.tilesOffset + i] | 0) !== TILE_KIND.OBSTACLE) continue;
        // Group 2x2 obstacle outcrops into one chunky sculpted boulder!
        const is2x2 = c + 1 < GRID_COLS && r + 1 < GRID_ROWS
          && (b[snapshot.tilesOffset + i + 1] | 0) === TILE_KIND.OBSTACLE
          && (b[snapshot.tilesOffset + i + GRID_COLS] | 0) === TILE_KIND.OBSTACLE
          && (b[snapshot.tilesOffset + i + GRID_COLS + 1] | 0) === TILE_KIND.OBSTACLE;
        if (is2x2) {
          consumed[i] = 1;
          consumed[i + 1] = 1;
          consumed[i + GRID_COLS] = 1;
          consumed[i + GRID_COLS + 1] = 1;
        }
        seen.add(i);
        if (!this.obstaclePool.has(i)) {
          const cx = (c + (is2x2 ? 1.0 : 0.5)) * NAV_UNIT;
          const cz = (r + (is2x2 ? 1.0 : 0.5)) * NAV_UNIT;
          const m = new THREE.Mesh(rockGeo, this.modelMat);
          m.position.set(cx, terrainHeightAt(cx, cz), cz);
          m.scale.setScalar(is2x2 ? 1.18 : 0.56);
          m.rotation.y = (i * 0.7) % (Math.PI * 2);
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData.modelKey = 'prop_glacier_rock';
          this.propsGroup.add(m);
          this.obstaclePool.set(i, m);
        }
      }
    }
    for (const [idx, m] of this.obstaclePool.entries()) {
      if (!seen.has(idx)) {
        this.propsGroup.remove(m);
        this.obstaclePool.delete(idx);
      }
    }
  }

  private syncThreeTowers(snapshot: SimSnapshotLike, modulesState: ModulesStateLike | null, dt: number, time: number): void {
    if (!this.towersGroup || !this.modelMat || !this.outlineMat || !this.evolutions) return;
    const b = snapshot.buf;
    const tStride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
    this.towerMetaScratch.clear();

    if (modulesState && modulesState.buf && modulesState.towerCount > 0) {
      const mBase = modulesState.towersOffset ?? MODULES_LAYOUT.HEADER_LEN;
      const mStride = MODULES_LAYOUT.TOWER_STRIDE;
      for (let mi = 0; mi < modulesState.towerCount; mi++) {
        const mo = mBase + mi * mStride;
        const tid = modulesState.buf[mo] | 0;
        this.towerMetaScratch.set(tid, {
          rank: modulesState.buf[mo + 2] | 0,
          isSiphon: modulesState.buf[mo + 6] > 0.5,
          branch: mStride >= 9 ? (modulesState.buf[mo + 8] | 0) : 0,
          chimera: mStride >= 10 ? (modulesState.buf[mo + 9] | 0) : 0,
          anomaly: mStride >= 11 ? (modulesState.buf[mo + 10] | 0) : 0,
        });
      }
    }

    const activeIds = new Set<number>();
    const topCapstones: Array<{ score: number; x: number; y: number; z: number; color: number }> = [];
    for (let i = 0; i < snapshot.towerCount; i++) {
      const o = snapshot.towersOffset + i * tStride;
      const id = b[o] | 0;
      const col = b[o + 1];
      const row = b[o + 2];
      const kind = b[o + 3] | 0;
      const visualTier = b[o + 4] | 0;
      const aim = b[o + 5];
      const cdNorm = b[o + 6];
      const pathA = tStride >= 11 ? (b[o + 8] | 0) : 0;
      const pathB = tStride >= 11 ? (b[o + 9] | 0) : 0;
      const pathC = tStride >= 11 ? (b[o + 10] | 0) : 0;
      const def = TOWER_KINDS[kind] || TOWER_KINDS[0];
      const [fw, fh] = getTowerFootprint(kind);
      const meta: TowerMeta = this.towerMetaScratch.get(id) ?? { rank: 0, isSiphon: false, branch: 0, chimera: 0, anomaly: 0 };
      activeIds.add(id);

      const cx = (col + fw * 0.5) * NAV_UNIT;
      const cz = (row + fh * 0.5) * NAV_UNIT;
      const pathSum = pathA + pathB + pathC;

      let node = this.towerPool.get(id);
      if (!node) {
        const group = new THREE.Group();
        const entry = this.models.get(def.model);
        this.ensureUnitTexture(def.model);
        const towerMat = this.getModelMaterial(def.model);
        const hasSplit = Boolean(entry?.baseGeometry && entry?.turretGeometry);
        const splitOut = hasSplit && entry ? this.getSplitOutlines(def.model, entry) : null;

        const baseMesh = new THREE.Mesh(hasSplit ? entry!.baseGeometry! : entry!.geometry, towerMat);
        baseMesh.castShadow = true;
        baseMesh.receiveShadow = true;
        baseMesh.userData.modelKey = def.model;
        group.add(baseMesh);

        const baseOutline = new THREE.Mesh(
          splitOut ? splitOut.base : (entry?.outlineGeometry ?? entry!.geometry),
          this.outlineMat
        );
        baseOutline.castShadow = false;
        baseOutline.receiveShadow = false;
        baseOutline.visible = Boolean(splitOut || entry?.outlineGeometry);
        group.add(baseOutline);

        const turretGroup = new THREE.Group();
        const turretMesh = new THREE.Mesh(hasSplit ? entry!.turretGeometry! : entry!.geometry, towerMat);
        turretMesh.castShadow = true;
        turretMesh.receiveShadow = true;
        turretMesh.visible = hasSplit;
        turretMesh.userData.modelKey = def.model;
        turretGroup.add(turretMesh);

        const turretOutline = new THREE.Mesh(
          splitOut ? splitOut.turret : entry!.geometry,
          this.outlineMat
        );
        turretOutline.castShadow = false;
        turretOutline.receiveShadow = false;
        turretOutline.visible = Boolean(hasSplit && splitOut);
        turretGroup.add(turretOutline);
        group.add(turretGroup);

        const collar = new THREE.Mesh(this.evolutions.tier2Collar, this.modelMat);
        collar.visible = false;
        group.add(collar);

        const crown = new THREE.Mesh(this.evolutions.tier3Crown, this.modelMat);
        crown.visible = false;
        group.add(crown);

        const spire = new THREE.Mesh(this.evolutions.branchSpire, this.modelMat);
        spire.visible = false;
        group.add(spire);

        const halo = new THREE.Mesh(this.evolutions.chimeraHalo, this.modelMat);
        halo.visible = false;
        group.add(halo);

        const capA = this.evolutions.pathACapstone ? new THREE.Mesh(this.evolutions.pathACapstone, this.modelMat) : null;
        if (capA) { capA.visible = false; group.add(capA); }
        const capB = this.evolutions.pathBCapstone ? new THREE.Mesh(this.evolutions.pathBCapstone, this.modelMat) : null;
        if (capB) { capB.visible = false; group.add(capB); }
        const capC = this.evolutions.pathCCapstone ? new THREE.Mesh(this.evolutions.pathCCapstone, this.modelMat) : null;
        if (capC) { capC.visible = false; group.add(capC); }

        this.towersGroup.add(group);
        node = {
          group, baseMesh, baseOutline, turretGroup, turretMesh, turretOutline,
          collar, crown, spire, halo, capA, capB, capC,
          modelKey: def.model, hasSplit, smoothYaw: aim,
          spawnAge: 0, dustFired: false, prevPathSum: pathSum, prevChimera: meta.chimera,
        };
        this.towerPool.set(id, node);
      }

      const chimeraVal = meta.chimera ?? 0;
      if (pathSum > node.prevPathSum || chimeraVal > node.prevChimera) {
        const pillarCol = chimeraVal > node.prevChimera
          ? 0xc76bff
          : pathA >= pathB && pathA >= pathC ? 0xf59e38 : pathB >= pathC ? 0x4df0ea : 0xb87aff;
        this.vfx?.spawnUpgradePillar?.(cx, cz, pillarCol);
      }
      node.prevPathSum = pathSum;
      node.prevChimera = chimeraVal;

      // 0.28s build-slam drop-in + squash/bounce + stone dust burst
      node.spawnAge = Math.min(0.42, node.spawnAge + dt);
      let dropY = 0;
      let squashY = 1.0;
      let squashXZ = 1.0;
      if (node.spawnAge < 0.28) {
        const u = node.spawnAge / 0.28;
        dropY = (1 - u * u) * 2.2;
      } else {
        if (!node.dustFired) {
          node.dustFired = true;
          this.vfx?.spawnBuildDust?.(cx, cz);
        }
        const sU = (node.spawnAge - 0.28) / 0.14;
        const bounce = Math.sin(sU * Math.PI) * (1 - sU);
        squashY = 1.0 - bounce * 0.14;
        squashXZ = 1.0 + bounce * 0.08;
      }

      const baseY = terrainHeightAt(cx, cz);
      const isSiege = fw >= 3 || fh >= 3;
      const scale = (isSiege ? 1.82 : 1.32) + Math.max(0, visualTier - 1) * (isSiege ? 0.09 : 0.08) + ((meta.chimera ?? 0) > 0 ? (isSiege ? 0.12 : 0.10) : 0);

      let dYaw = aim - node.smoothYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      node.smoothYaw += dYaw * 0.35;

      const kick = Math.pow(Math.max(0, Math.min(1, cdNorm)), 3) * 0.11;
      const isMagic = kind === 4 || kind === 5 || kind === 7 || (meta.chimera ?? 0) > 0;
      const magicBob = isMagic ? Math.sin(time * 3.4 + id * 1.1) * 0.032 : 0;

      node.group.position.set(cx, baseY + dropY, cz);
      node.group.scale.set(scale * squashXZ, scale * squashY, scale * squashXZ);

      if (node.hasSplit) {
        node.baseMesh.rotation.y = 0;
        node.baseOutline.rotation.y = 0;
        node.turretGroup.position.set(-Math.cos(node.smoothYaw) * kick, magicBob, -Math.sin(node.smoothYaw) * kick);
        node.turretGroup.rotation.y = -node.smoothYaw + (kind === 5 ? Math.sin(time * 2.2 + id) * 0.05 : 0);
      } else {
        node.baseMesh.position.set(-Math.cos(node.smoothYaw) * kick, magicBob, -Math.sin(node.smoothYaw) * kick);
        node.baseMesh.rotation.y = -node.smoothYaw;
        node.baseOutline.position.copy(node.baseMesh.position);
        node.baseOutline.rotation.y = node.baseMesh.rotation.y;
      }

      node.collar.visible = visualTier >= 2;
      node.crown.visible = visualTier >= 3;
      node.crown.rotation.y = time * 0.72 + id;
      node.spire.visible = (meta.branch ?? 0) > 0 && pathA < 3 && pathB < 3 && pathC < 3;
      node.spire.rotation.y = -node.smoothYaw;
      const chimera = meta.chimera ?? 0;
      node.halo.visible = chimera > 0;
      if (chimera > 0) {
        node.halo.rotation.y = -time * 1.45 + id;
        node.halo.rotation.z = Math.sin(time * 2.1 + id) * 0.18;
      }
      if (node.capA) { node.capA.visible = pathA >= 3; node.capA.rotation.y = -time * 0.55 + id; }
      if (node.capB) { node.capB.visible = pathB >= 3; node.capB.rotation.y = time * 1.15 + id; }
      if (node.capC) { node.capC.visible = pathC >= 3; node.capC.rotation.y = time * 0.48 + id; }

      if (visualTier >= 4 || (meta.chimera ?? 0) > 0) {
        const score = ((meta.chimera ?? 0) > 0 ? 100 : 0) + visualTier * 10 + pathSum;
        const color = (meta.chimera ?? 0) > 0
          ? 0xffbe42
          : pathA >= pathB && pathA >= pathC
            ? 0xff9a3c
            : pathB >= pathC
              ? 0x3ef0d8
              : 0xb886ff;
        topCapstones.push({ score, x: cx, y: baseY + 1.55, z: cz, color });
      }
    }

    // Bind up to 3 dynamic accent PointLights to the highest-tier T4/Chimera fortresses
    if (this.capstoneLights.length > 0) {
      topCapstones.sort((a, b) => b.score - a.score);
      for (let i = 0; i < this.capstoneLights.length; i++) {
        const cl = this.capstoneLights[i];
        const tc = topCapstones[i];
        if (tc) {
          cl.position.set(tc.x, tc.y, tc.z);
          cl.color.setHex(tc.color);
          cl.intensity = 2.25 + Math.sin(time * 2.9 + i * 1.8) * 0.25;
        } else {
          cl.intensity = 0;
        }
      }
    }

    for (const [id, node] of this.towerPool.entries()) {
      if (!activeIds.has(id)) {
        this.towersGroup.remove(node.group);
        this.towerPool.delete(id);
      }
    }
  }

  private syncThreeCreeps(snapshot: SimSnapshotLike, dt: number, time: number): void {
    if (!this.creepsGroup) return;
    const b = snapshot.buf;
    const cStride = SNAPSHOT_LAYOUT.CREEP_STRIDE;
    const activeIds = new Set<number>();

    for (let i = 0; i < snapshot.creepCount; i++) {
      const o = snapshot.creepsOffset + i * cStride;
      const id = b[o] | 0;
      const x = b[o + 1];
      const z = b[o + 2];
      const y = b[o + 3];
      const kind = b[o + 4] | 0;
      const hpRatio = b[o + 5];
      const heading = b[o + 7];
      const isFlying = b[o + 8] > 0.5;
      const scale = (b[o + 10] || 0.92) * 1.22;
      const skills = b[o + 11] | 0;
      const isBoss = (skills & CREEP_SKILLS.BOSS) !== 0;
      const modelKey = CREEP_MODELS[kind] || CREEP_MODELS[0];
      activeIds.add(id);

      let node = this.creepPool.get(id);
      if (!node) {
        const group = new THREE.Group();
        const entry = this.models.get(modelKey);
        this.ensureUnitTexture(modelKey);
        const geo = entry!.geometry;
        const pair = createCreepMaterialPair(this.textures, this.unitTextureCache.get(modelKey) ?? null);
        const mesh = new THREE.Mesh(geo, pair.mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.modelKey = modelKey;
        group.add(mesh);

        const outline = new THREE.Mesh(entry?.outlineGeometry ?? geo, pair.outlineMat);
        outline.castShadow = false;
        outline.receiveShadow = false;
        outline.visible = Boolean(entry?.outlineGeometry);
        group.add(outline);

        this.creepsGroup.add(group);
        node = {
          group, mesh, outline,
          mat: pair.mat, outlineMat: pair.outlineMat,
          animUniform: pair.animUniform, flashUniform: pair.flashUniform, flashTimer: 0,
        };
        this.creepPool.set(id, node);
      }

      const prevHp = this.creepPrevHp.get(id);
      if (prevHp !== undefined && hpRatio < prevHp - 0.005) {
        node.flashTimer = 0.14;
      }
      this.creepPrevHp.set(id, hpRatio);
      this.creepPrevPos.set(id, { x, y, z, kind, isBoss });

      let stagger = 0;
      if (node.flashTimer > 0) {
        node.flashTimer = Math.max(0, node.flashTimer - dt);
        stagger = node.flashTimer / 0.14;
      }

      const groundY = terrainHeightAt(x, z);
      const speed = isBoss ? 4.8 : 7.4;
      const phase = time * speed + id * 0.7;

      node.animUniform.value.set(phase, speed, isFlying ? 1.0 : 0.0, stagger);
      node.flashUniform.value = stagger * 1.15;

      let bobY = 0;
      let roll = 0;
      let pitch = 0;
      if (isFlying) {
        bobY = Math.sin(time * 4.8 + id) * 0.095;
        roll = Math.sin(time * 3.8 + id) * 0.22;
      } else if (isBoss) {
        bobY = Math.abs(Math.sin(phase)) * 0.065;
        roll = Math.sin(phase) * 0.055;
        pitch = Math.cos(phase) * 0.045;
      } else {
        bobY = Math.abs(Math.sin(phase)) * 0.05;
        roll = Math.sin(phase) * 0.09;
        pitch = Math.sin(phase * 2.0) * 0.04;
      }

      node.group.position.set(x, groundY + y + bobY, z);
      node.group.rotation.set(pitch, -heading, roll);
      node.group.scale.setScalar(scale);
    }

    const killDelta = snapshot.kills - this.lastKills;
    let spawned = 0;
    for (const [id, node] of this.creepPool.entries()) {
      if (!activeIds.has(id)) {
        const last = this.creepPrevPos.get(id);
        if (killDelta > 0 && last && last.z < WORLD_H - 0.8 && this.vfx?.spawnBurst && spawned < 6) {
          const burstColor = last.isBoss ? 0xf5b847 : last.kind >= 12 ? 0xe84282 : 0xf28d38;
          this.vfx.spawnBurst(last.x, last.y + 0.45, last.z, burstColor, last.isBoss ? 28 : 12, last.isBoss ? 0.55 : 0.30, last.isBoss ? 4.2 : 2.6, 'death');
          spawned++;
        }
        this.creepsGroup.remove(node.group);
        node.mat.dispose();
        node.outlineMat.dispose();
        this.creepPool.delete(id);
        this.creepPrevHp.delete(id);
        this.creepPrevPos.delete(id);
      }
    }
    this.lastKills = snapshot.kills;
  }

  render(snapshot: SimSnapshotLike, uiState: RenderUiState, modulesState: ModulesStateLike | null = null): void {
    this.updateCameraMatrices();

    if (!this.gl || !this.threeRenderer || !this.scene || !this.camera3d) {
      this.renderCanvas2DFallback(snapshot, uiState);
      return;
    }

    const t = snapshot.timeElapsed || 0;
    const rawDt = this.lastFrameTime < 0 ? 1 / 60 : t - this.lastFrameTime;
    const dt = Math.max(0.0, Math.min(0.05, rawDt));
    this.lastFrameTime = t;

    if (rawDt < -0.05 || (snapshot.wave === 0 && snapshot.kills === 0 && this.lastKills > 0)) {
      this.creepPrevHp.clear();
      this.creepPrevPos.clear();
      this.lastKills = snapshot.kills;
    }

    if (this.skyMat) this.skyMat.uniforms.uTime.value = t;
    if (this.diorama) this.diorama.update(t);
    for (let i = 0; i < this.brazierLights.length; i++) {
      this.brazierLights[i].intensity = 2.45 + Math.sin(t * 4.8 + i * 1.7) * 0.38 + Math.sin(t * 10.3 + i) * 0.16;
    }
    if (this.cairnLight) this.cairnLight.intensity = 3.1 + Math.sin(t * 2.4 + 0.6) * 0.32;

    this.syncThreeObstacles(snapshot);
    this.syncThreeTowers(snapshot, modulesState, dt, t);
    this.syncThreeCreeps(snapshot, dt, t);

    // Defense-in-depth: never render placement ghost or OCCUPIED badge while inspecting a built tower
    const effectiveUiState: RenderUiState = uiState.inspectedTower
      ? { ...uiState, ghostCell: null }
      : uiState;

    // Multi-footprint placement ghost blueprint
    if (this.ghostMesh) {
      if (effectiveUiState.ghostCell && effectiveUiState.selectedBuildKind !== null) {
        const def = TOWER_KINDS[effectiveUiState.selectedBuildKind];
        const g = effectiveUiState.ghostCell;
        const [fw, fh] = g.fw && g.fh ? [g.fw, g.fh] : getTowerFootprint(effectiveUiState.selectedBuildKind);
        const gGeo = def ? this.models.get(def.model)?.geometry : null;
        if (gGeo) {
          const cx = (g.col + fw * 0.5) * NAV_UNIT;
          const cz = (g.row + fh * 0.5) * NAV_UNIT;
          this.ghostMesh.geometry = gGeo;
          this.ghostMesh.material = g.valid
            ? this.ghostMatValid!
            : g.reason === 'funds'
              ? this.ghostMatFunds!
              : this.ghostMatInvalid!;
          this.ghostMesh.position.set(cx, terrainHeightAt(cx, cz) + 0.04, cz);
          this.ghostMesh.scale.setScalar(fw >= 3 || fh >= 3 ? 1.82 : 1.32);
          this.ghostMesh.visible = true;
        }
      } else {
        this.ghostMesh.visible = false;
      }
    }

    if (this.vfx?.update) {
      this.vfx.update(dt, t, snapshot, effectiveUiState, modulesState, this.camera3d, this.towerMetaScratch, terrainHeightAt);
      const flashes = this.vfx.getFlashLights ? this.vfx.getFlashLights() : [];
      for (let i = 0; i < this.flashLights.length; i++) {
        const fl = this.flashLights[i];
        const desc = flashes[i];
        if (desc && desc.intensity > 0.01) {
          fl.position.set(desc.x, desc.y, desc.z);
          fl.color.set(desc.color ?? 0xffb347);
          fl.intensity = desc.intensity;
        } else {
          fl.intensity = 0;
        }
      }
      const shake = this.vfx.getShakeOffset ? this.vfx.getShakeOffset() : null;
      if (shake) {
        this.camera3d.position.x += shake.x || 0;
        this.camera3d.position.y += shake.y || 0;
        this.camera3d.position.z += shake.z || 0;
      }
    }

    if (this.composer && !this.composerFailed) {
      try {
        this.composer.render();
      } catch (err) {
        console.warn('[CairnfallRenderer] Composer render failed, using direct render:', err instanceof Error ? err.message : err);
        this.composerFailed = true;
        this.threeRenderer.render(this.scene, this.camera3d);
      }
    } else {
      this.threeRenderer.render(this.scene, this.camera3d);
    }

    if (!this.glErrorChecked && this.gl.getError) {
      this.glErrorChecked = true;
      const err = this.gl.getError();
      if (err !== 0) {
        console.warn(`[CairnfallRenderer] Post-render GL error ${err}`);
      }
    }

    drawHudOverlay(
      this.hudCtx,
      this.width,
      this.height,
      snapshot,
      (x: number, y: number, z: number) => this.projectToScreen(x, y, z),
      effectiveUiState
    );
  }

  renderCanvas2DFallback(snapshot: SimSnapshotLike, uiState: RenderUiState): void {
    const ctx = this.hudCtx;
    const b = snapshot.buf;
    const { tile, ox, oy } = this.get2DFallbackLayout();

    ctx.fillStyle = '#0e0d13';
    ctx.fillRect(0, 0, this.width, this.height);

    // Calm gridless highland ground
    ctx.fillStyle = '#7e7c76';
    ctx.fillRect(ox, oy, GRID_COLS * tile, GRID_ROWS * tile);

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const tv = b[snapshot.tilesOffset + r * GRID_COLS + c] | 0;
        if (tv === TILE_KIND.SPAWN) {
          ctx.fillStyle = '#a62e1e';
          ctx.fillRect(ox + c * tile, oy + r * tile, tile, tile);
        } else if (tv === TILE_KIND.GOAL) {
          ctx.fillStyle = '#f5942e';
          ctx.fillRect(ox + c * tile, oy + r * tile, tile, tile);
        } else if (tv === TILE_KIND.OBSTACLE) {
          ctx.fillStyle = '#25242b';
          ctx.fillRect(ox + c * tile, oy + r * tile, tile, tile);
        }
      }
    }

    const drawPath2D = (offset: number, len: number, color: string, oxShift: number): void => {
      if (len < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, tile * 0.16);
      ctx.beginPath();
      for (let i = 0; i < len; i++) {
        const idx = b[offset + i] | 0;
        const px = ox + ((idx % GRID_COLS) + 0.5) * tile + oxShift;
        const py = oy + (((idx / GRID_COLS) | 0) + 0.5) * tile;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    drawPath2D(snapshot.leftPathOffset, snapshot.leftPathLen, 'rgba(77, 240, 234, 0.85)', -tile * 0.14);
    drawPath2D(snapshot.rightPathOffset, snapshot.rightPathLen, 'rgba(245, 179, 76, 0.85)', tile * 0.14);

    const tStride = SNAPSHOT_LAYOUT.TOWER_STRIDE;
    for (let i = 0; i < snapshot.towerCount; i++) {
      const o = snapshot.towersOffset + i * tStride;
      const col = b[o + 1];
      const row = b[o + 2];
      const kind = b[o + 3] | 0;
      const tier = b[o + 4] | 0;
      const aim = b[o + 5];
      const def = (TOWER_KINDS[kind] || TOWER_KINDS[0]) as TowerFootprintInfo;
      const [fw, fh] = getTowerFootprint(kind);
      const cx = ox + (col + fw * 0.5) * tile;
      const cy = oy + (row + fh * 0.5) * tile;
      ctx.fillStyle = '#1f1d24';
      ctx.fillRect(ox + col * tile + 1, oy + row * tile + 1, fw * tile - 2, fh * tile - 2);
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.arc(cx, cy, tile * (0.42 * fw * 0.65 + (tier - 1) * 0.06), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ece5d8';
      ctx.lineWidth = Math.max(2, tile * 0.14);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(aim) * tile * fw * 0.35, cy + Math.sin(aim) * tile * fh * 0.35);
      ctx.stroke();
    }

    const cStride = SNAPSHOT_LAYOUT.CREEP_STRIDE;
    for (let i = 0; i < snapshot.creepCount; i++) {
      const o = snapshot.creepsOffset + i * cStride;
      const cx = ox + (b[o + 1] / NAV_UNIT) * tile;
      const cy = oy + (b[o + 2] / NAV_UNIT) * tile;
      const kind = b[o + 4] | 0;
      const hpRatio = b[o + 5];
      const slow = b[o + 6];
      const isFlying = b[o + 8] > 0.5;
      const shieldNorm = b[o + 9];
      const scale = b[o + 10] || 0.9;
      const skills = b[o + 11] | 0;
      const isBoss = (skills & CREEP_SKILLS.BOSS) !== 0 || kind === 15;
      const enraged = (skills & CREEP_SKILLS.ENRAGED_ACTIVE) !== 0;
      const rad = tile * (0.48 * scale);
      ctx.fillStyle = enraged ? '#f28d38' : slow > 0.05 ? '#4df0ea' : isBoss ? '#f5b847' : kind >= 12 ? '#e84282' : isFlying ? '#8cecf5' : '#3b7a57';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      if (hpRatio < 0.995 || shieldNorm > 0.01 || isBoss) {
        const bw = tile * (isBoss ? 1.9 : 1.2);
        ctx.fillStyle = 'rgba(14,13,18,0.88)';
        ctx.fillRect(cx - bw * 0.5, cy - rad - 6, bw, 4);
        ctx.fillStyle = hpRatio > 0.45 ? '#45d993' : '#e84282';
        ctx.fillRect(cx - bw * 0.5, cy - rad - 6, bw * hpRatio, 4);
      }
    }

    const faction = FACTIONS[snapshot.factionId] || FACTIONS[0];
    if (uiState.ghostCell) {
      const g = uiState.ghostCell;
      const def = uiState.selectedBuildKind !== null ? (TOWER_KINDS[uiState.selectedBuildKind] as TowerFootprintInfo | undefined) : undefined;
      const [fw, fh] = g.fw && g.fh ? [g.fw, g.fh] : getTowerFootprint(uiState.selectedBuildKind ?? 0);
      ctx.strokeStyle = g.valid ? '#38eb8f' : g.reason === 'funds' ? '#f5b847' : '#fa4257';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(ox + g.col * tile, oy + g.row * tile, fw * tile, fh * tile);
      if (def) {
        ctx.beginPath();
        ctx.arc(ox + (g.col + fw * 0.5) * tile, oy + (g.row + fh * 0.5) * tile, (def.tiers[0].range * faction.rangeMult / NAV_UNIT) * tile, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (uiState.inspectedTower) {
      const t = uiState.inspectedTower;
      const def = TOWER_KINDS[t.kind] as TowerFootprintInfo;
      const [fw, fh] = t.fw && t.fh ? [t.fw, t.fh] : getTowerFootprint(t.kind);
      ctx.strokeStyle = '#f5b847';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + t.col * tile, oy + t.row * tile, fw * tile, fh * tile);
      ctx.beginPath();
      ctx.arc(ox + (t.col + fw * 0.5) * tile, oy + (t.row + fh * 0.5) * tile, (def.tiers[Math.min(def.tiers.length - 1, Math.max(0, (t.tier ?? 1) - 1))].range * faction.rangeMult / NAV_UNIT) * tile, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
