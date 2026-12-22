/**
 * Resilient binary glTF 2.0 (.glb) parser, raw WebGL2 VAO uploader,
 * and Three.js PBR streaming loader with triplanar UVs, inverted-hull outlines,
 * 0ms fallback silhouettes, base/turret splits, and evolution attachments.
 * Owned by @art-models.
 */

import * as THREE from 'three';
import { ALL_MODEL_KEYS } from '../../shared/constants.ts';

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

export const VERTEX_STRIDE = 14; // pos(3), norm(3), rgb(3), metal(1), rough(1), emissive(3)

type TypedArray = Float32Array | Uint32Array | Uint16Array | Uint8Array;

interface GltfAccessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}

interface GltfBufferView {
  byteOffset?: number;
  byteStride?: number;
}

interface GltfMaterial {
  pbrMetallicRoughness?: {
    baseColorFactor?: [number, number, number, number];
    metallicFactor?: number;
    roughnessFactor?: number;
  };
  emissiveFactor?: [number, number, number];
  extensions?: {
    KHR_materials_emissive_strength?: {
      emissiveStrength?: number;
    };
  };
}

interface GltfPrimitive {
  attributes: {
    POSITION: number;
    NORMAL?: number;
    COLOR_0?: number;
    TEXCOORD_0?: number;
    [name: string]: number | undefined;
  };
  indices?: number;
  material?: number;
}

interface GltfMesh {
  primitives?: GltfPrimitive[];
}

interface GltfNode {
  matrix?: number[];
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  scale?: [number, number, number];
  mesh?: number;
  children?: number[];
}

interface GltfScene {
  nodes?: number[];
}

interface GltfJson {
  asset?: { generator?: string };
  accessors: GltfAccessor[];
  bufferViews: GltfBufferView[];
  materials?: GltfMaterial[];
  meshes?: GltfMesh[];
  nodes?: GltfNode[];
  scenes?: GltfScene[];
  scene?: number;
}

export interface ParsedGlbPrimitive {
  positions: Float32Array;
  normals: Float32Array;
  vertexColors: Float32Array | null;
  texcoords: Float32Array | null;
  indices: Uint32Array;
  color: readonly [number, number, number, number];
  metallic: number;
  roughness: number;
  emissive: [number, number, number];
}

export interface ParsedGlb {
  generator: string;
  primitives: ParsedGlbPrimitive[];
}

export interface BakedModelBuffers {
  vertexData: Float32Array;
  indexData: Uint32Array;
  vertexCount: number;
  indexCount: number;
  triangleCount: number;
  stride: number;
}

export interface RawWebGlModelEntry {
  key: string;
  vao: WebGLVertexArrayObject | null;
  indexCount: number;
  triangleCount: number;
}

export interface RawWebGlModelLoadResult {
  library: Map<string, RawWebGlModelEntry>;
  count: number;
  totalTriangles: number;
}

export interface ModelBounds {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  center: [number, number, number];
}

export interface BuiltThreeModelGeometry {
  geometry: THREE.BufferGeometry;
  outlineGeometry: THREE.BufferGeometry | null;
  triangleCount: number;
  bounds: ModelBounds;
  baseGeometry?: THREE.BufferGeometry | null;
  turretGeometry?: THREE.BufferGeometry | null;
  splitY?: number | null;
}

export interface ThreeModelEntry extends BuiltThreeModelGeometry {
  key: string;
  isFallback: boolean;
}

export interface LoadThreeModelsCallbacks {
  onProgress?: ((loaded: number, total: number) => void) | null;
  onModelLoaded?: ((key: string, entry: ThreeModelEntry) => void) | null;
  concurrency?: number;
  maxRetries?: number;
}

export interface LoadThreeModelsResult {
  library: Map<string, ThreeModelEntry>;
  count: number;
  failed: Array<{ key: string; error: string }>;
  totalTriangles: number;
}

export interface FallbackModelLibraryResult {
  library: Map<string, ThreeModelEntry>;
  count: number;
  totalTriangles: number;
}

export interface EvolutionAttachments {
  tier2Collar: THREE.BufferGeometry;
  tier3Crown: THREE.BufferGeometry;
  branchSpire: THREE.BufferGeometry;
  chimeraHalo: THREE.BufferGeometry;
  pathACapstone: THREE.BufferGeometry;
  pathBCapstone: THREE.BufferGeometry;
  pathCCapstone: THREE.BufferGeometry;
}

interface PartSpec {
  type: 'box' | 'cyl' | 'cone' | 'sphere' | 'octa' | 'torus';
  sx?: number;
  sy?: number;
  sz?: number;
  s?: number;
  r?: number;
  rt?: number;
  rb?: number;
  h?: number;
  R?: number;
  segs?: number;
  rings?: number;
  detail?: number;
  tubularSegs?: number;
  radialSegs?: number;
  scale?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  pos?: readonly [number, number, number];
  color?: readonly [number, number, number];
  emissive?: readonly [number, number, number];
  metallic?: number;
  roughness?: number;
}

/**
 * Parses a glTF 2.0 binary `.glb` ArrayBuffer into CPU-side primitives
 * (`positions`, `normals`, `vertexColors`, `indices`, `color`, `metallic`, `roughness`, `emissive`).
 * 100% pure TS — runnable and unit-testable in Node without WebGL.
 */
export function parseGlbArrayBuffer(arrayBuffer: ArrayBufferLike | Uint8Array): ParsedGlb {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 20) {
    throw new Error('GLB buffer too short');
  }
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLen = view.getUint32(8, true);
  if (magic !== GLB_MAGIC) throw new Error(`Invalid GLB magic: 0x${magic.toString(16)}`);
  if (version !== 2) throw new Error(`Unsupported GLB version: ${version}`);
  if (totalLen > bytes.byteLength) throw new Error('Truncated GLB payload');

  let offset = 12;
  let gltfJson: GltfJson | null = null;
  let binChunk: Uint8Array | null = null;

  while (offset + 8 <= totalLen) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkLen;
    if (chunkEnd > totalLen) throw new Error('GLB chunk extends past EOF');

    if (chunkType === CHUNK_JSON) {
      const jsonText = new TextDecoder('utf-8').decode(bytes.subarray(chunkStart, chunkEnd));
      gltfJson = JSON.parse(jsonText) as GltfJson;
    } else if (chunkType === CHUNK_BIN) {
      binChunk = bytes.subarray(chunkStart, chunkEnd);
    }
    offset = chunkEnd;
  }

  if (!gltfJson || !binChunk) {
    throw new Error('GLB missing JSON or BIN chunk');
  }

  const json = gltfJson;
  const bin = binChunk;

  const readAccessor = (accIndex: number): TypedArray => {
    const acc = json.accessors[accIndex];
    const bv = json.bufferViews[acc.bufferView];
    const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const comps = acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC4' ? 4 : 1;
    const elemCount = acc.count * comps;
    const compSize =
      acc.componentType === 5126 || acc.componentType === 5125
        ? 4
        : acc.componentType === 5123
          ? 2
          : acc.componentType === 5121
            ? 1
            : 0;
    if (!compSize) {
      throw new Error(`Unsupported accessor componentType: ${acc.componentType}`);
    }

    const stride = bv.byteStride || comps * compSize;
    const absOffset = bin.byteOffset + byteOffset;

    if (stride === comps * compSize) {
      const byteLen = elemCount * compSize;
      const aligned = absOffset % compSize === 0;
      const buf = aligned ? bin.buffer : bin.slice(byteOffset, byteOffset + byteLen).buffer;
      const off = aligned ? absOffset : 0;
      if (acc.componentType === 5126) return new Float32Array(buf, off, elemCount);
      if (acc.componentType === 5125) return new Uint32Array(buf, off, elemCount);
      if (acc.componentType === 5123) return new Uint16Array(buf, off, elemCount);
      return new Uint8Array(buf, off, elemCount);
    }

    const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const out: TypedArray =
      acc.componentType === 5126
        ? new Float32Array(elemCount)
        : acc.componentType === 5125
          ? new Uint32Array(elemCount)
          : acc.componentType === 5123
            ? new Uint16Array(elemCount)
            : new Uint8Array(elemCount);
    for (let i = 0; i < acc.count; i++) {
      const rowOff = byteOffset + i * stride;
      for (let c = 0; c < comps; c++) {
        const o = rowOff + c * compSize;
        const dst = i * comps + c;
        if (acc.componentType === 5126) out[dst] = dv.getFloat32(o, true);
        else if (acc.componentType === 5125) out[dst] = dv.getUint32(o, true);
        else if (acc.componentType === 5123) out[dst] = dv.getUint16(o, true);
        else out[dst] = dv.getUint8(o);
      }
    }
    return out;
  };

  const primitives: ParsedGlbPrimitive[] = [];

  const pushMeshPrimitives = (mesh: GltfMesh, worldMat: Float32Array): void => {
    const isIdentity = isIdentityMat4(worldMat);
    const det3 = isIdentity ? 1 : mat4Det3(worldMat);
    const normMat = isIdentity ? null : mat3InverseTranspose(worldMat);

    for (const prim of mesh.primitives || []) {
      const rawPositions = readAccessor(prim.attributes.POSITION) as Float32Array;
      const rawNormals =
        prim.attributes.NORMAL !== undefined
          ? (readAccessor(prim.attributes.NORMAL) as Float32Array)
          : computeFlatNormals(rawPositions);

      let positions: Float32Array = rawPositions;
      let normals: Float32Array = rawNormals;
      if (!isIdentity && normMat) {
        positions = new Float32Array(rawPositions.length);
        normals = new Float32Array(rawNormals.length);
        for (let i = 0; i < rawPositions.length; i += 3) {
          const x = rawPositions[i];
          const y = rawPositions[i + 1];
          const z = rawPositions[i + 2];
          positions[i] = worldMat[0] * x + worldMat[4] * y + worldMat[8] * z + worldMat[12];
          positions[i + 1] = worldMat[1] * x + worldMat[5] * y + worldMat[9] * z + worldMat[13];
          positions[i + 2] = worldMat[2] * x + worldMat[6] * y + worldMat[10] * z + worldMat[14];

          const nx = rawNormals[i];
          const ny = rawNormals[i + 1];
          const nz = rawNormals[i + 2];
          const tnx = normMat[0] * nx + normMat[3] * ny + normMat[6] * nz;
          const tny = normMat[1] * nx + normMat[4] * ny + normMat[7] * nz;
          const tnz = normMat[2] * nx + normMat[5] * ny + normMat[8] * nz;
          const nlen = Math.hypot(tnx, tny, tnz) || 1;
          normals[i] = tnx / nlen;
          normals[i + 1] = tny / nlen;
          normals[i + 2] = tnz / nlen;
        }
      }

      let indices: Uint32Array;
      if (prim.indices !== undefined) {
        const rawIdx = readAccessor(prim.indices);
        indices = rawIdx instanceof Uint32Array ? new Uint32Array(rawIdx) : Uint32Array.from(rawIdx);
      } else {
        const vcount = positions.length / 3;
        indices = new Uint32Array(vcount);
        for (let i = 0; i < vcount; i++) indices[i] = i;
      }

      if (det3 < 0) {
        for (let i = 0; i < indices.length; i += 3) {
          const tmp = indices[i + 1];
          indices[i + 1] = indices[i + 2];
          indices[i + 2] = tmp;
        }
      }

      const mat = prim.material !== undefined ? json.materials?.[prim.material] : undefined;
      const pbr = mat?.pbrMetallicRoughness || {};
      const color: readonly [number, number, number, number] = pbr.baseColorFactor || [0.8, 0.85, 0.9, 1.0];
      const metallic = pbr.metallicFactor ?? 0.15;
      const roughness = pbr.roughnessFactor ?? 0.55;
      const rawEmissive = mat?.emissiveFactor || [0, 0, 0];
      const emStrength = Math.min(
        3.0,
        Math.max(0.0, mat?.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1.0),
      );
      const emissive: [number, number, number] = [
        (rawEmissive[0] || 0) * emStrength,
        (rawEmissive[1] || 0) * emStrength,
        (rawEmissive[2] || 0) * emStrength,
      ];

      let vertexColors: Float32Array | null = null;
      if (prim.attributes.COLOR_0 !== undefined) {
        const acc = json.accessors[prim.attributes.COLOR_0];
        const rawCol = readAccessor(prim.attributes.COLOR_0);
        const comps = acc.type === 'VEC4' ? 4 : 3;
        const scale =
          acc.componentType === 5121
            ? 1 / 255
            : acc.componentType === 5123
              ? 1 / 65535
              : 1;
        const vCount = positions.length / 3;
        vertexColors = new Float32Array(vCount * 3);
        for (let i = 0; i < vCount; i++) {
          vertexColors[i * 3] = rawCol[i * comps] * scale;
          vertexColors[i * 3 + 1] = rawCol[i * comps + 1] * scale;
          vertexColors[i * 3 + 2] = rawCol[i * comps + 2] * scale;
        }
      }

      let texcoords: Float32Array | null = null;
      if (prim.attributes.TEXCOORD_0 !== undefined) {
        const acc = json.accessors[prim.attributes.TEXCOORD_0];
        const rawUv = readAccessor(prim.attributes.TEXCOORD_0);
        const scale =
          acc.componentType === 5121
            ? 1 / 255
            : acc.componentType === 5123
              ? 1 / 65535
              : 1;
        const vCount = positions.length / 3;
        texcoords = new Float32Array(vCount * 2);
        for (let i = 0; i < vCount; i++) {
          texcoords[i * 2] = rawUv[i * 2] * scale;
          texcoords[i * 2 + 1] = rawUv[i * 2 + 1] * scale;
        }
      }

      primitives.push({
        positions,
        normals,
        vertexColors,
        texcoords,
        indices,
        color,
        metallic,
        roughness,
        emissive,
      });
    }
  };

  const meshes = json.meshes || [];
  const nodes = json.nodes || [];
  const scenes = json.scenes || [];

  if (nodes.length > 0) {
    const activeScene = scenes[json.scene ?? 0];
    const rootIndices = activeScene?.nodes?.length
      ? activeScene.nodes
      : nodes.map((_, idx) => idx);

    const visitNode = (nodeIdx: number, parentMat: Float32Array): void => {
      const node = nodes[nodeIdx];
      if (!node) return;
      const localMat = nodeToMat4(node);
      const worldMat = mulMat4(parentMat, localMat);
      if (node.mesh !== undefined && meshes[node.mesh]) {
        pushMeshPrimitives(meshes[node.mesh], worldMat);
      }
      if (node.children) {
        for (const childIdx of node.children) {
          visitNode(childIdx, worldMat);
        }
      }
    };

    const identity = identityMat4();
    for (const rootIdx of rootIndices) {
      visitNode(rootIdx, identity);
    }
  } else {
    const identity = identityMat4();
    for (const mesh of meshes) {
      pushMeshPrimitives(mesh, identity);
    }
  }

  return {
    generator: json.asset?.generator || 'unknown',
    primitives,
  };
}

function identityMat4(): Float32Array {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function isIdentityMat4(m: Float32Array): boolean {
  return (
    m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 0 &&
    m[4] === 0 && m[5] === 1 && m[6] === 0 && m[7] === 0 &&
    m[8] === 0 && m[9] === 0 && m[10] === 1 && m[11] === 0 &&
    m[12] === 0 && m[13] === 0 && m[14] === 0 && m[15] === 1
  );
}

function mulMat4(a: Float32Array, b: Float32Array): Float32Array {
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

function nodeToMat4(node: GltfNode): Float32Array {
  if (node.matrix && node.matrix.length === 16) {
    return Float32Array.from(node.matrix);
  }
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  const [x, y, z, w] = r;
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  const [sx, sy, sz] = s;
  return new Float32Array([
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    t[0], t[1], t[2], 1,
  ]);
}

function mat4Det3(m: Float32Array): number {
  return (
    m[0] * (m[5] * m[10] - m[9] * m[6]) -
    m[4] * (m[1] * m[10] - m[9] * m[2]) +
    m[8] * (m[1] * m[6] - m[5] * m[2])
  );
}

function mat3InverseTranspose(m: Float32Array): Float32Array {
  const a00 = m[0], a01 = m[4], a02 = m[8];
  const a10 = m[1], a11 = m[5], a12 = m[9];
  const a20 = m[2], a21 = m[6], a22 = m[10];
  const c00 = a11 * a22 - a12 * a21;
  const c01 = -(a10 * a22 - a12 * a20);
  const c02 = a10 * a21 - a11 * a20;
  const c10 = -(a01 * a22 - a02 * a21);
  const c11 = a00 * a22 - a02 * a20;
  const c12 = -(a00 * a21 - a01 * a20);
  const c20 = a01 * a12 - a02 * a11;
  const c21 = -(a00 * a12 - a02 * a10);
  const c22 = a00 * a11 - a01 * a10;
  const det = a00 * c00 + a01 * c01 + a02 * c02;
  if (Math.abs(det) < 1e-8) {
    return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }
  const inv = 1 / det;
  return new Float32Array([
    c00 * inv, c10 * inv, c20 * inv,
    c01 * inv, c11 * inv, c21 * inv,
    c02 * inv, c12 * inv, c22 * inv,
  ]);
}

function computeFlatNormals(positions: Float32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    for (let k = 0; k < 9; k += 3) {
      normals[i + k] = nx;
      normals[i + k + 1] = ny;
      normals[i + k + 2] = nz;
    }
  }
  return normals;
}

/**
 * Merges multi-primitive glTF meshes into a single interleaved GPU mesh (VERTEX_STRIDE = 14):
 *   pos(3) + normal(3) + color(3) + metallicRoughness(2) + emissive(3)
 * Multiplies COLOR_0 when present; otherwise auto-bakes a WC3 height + underside AO gradient.
 * Renders every Sculta model in ONE instanced WebGL2 draw call.
 */
export function bakeMergedModelBuffers(parsedGlb: ParsedGlb): BakedModelBuffers {
  let totalVerts = 0;
  let totalIndices = 0;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of parsedGlb.primitives) {
    const vCount = p.positions.length / 3;
    totalVerts += vCount;
    totalIndices += p.indices.length;
    for (let v = 0; v < vCount; v++) {
      const y = p.positions[v * 3 + 1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const spanY = Math.max(0.001, maxY - minY);

  const vertexData = new Float32Array(totalVerts * VERTEX_STRIDE);
  const indexData = new Uint32Array(totalIndices);

  let vCursor = 0;
  let iCursor = 0;
  for (const p of parsedGlb.primitives) {
    const vCount = p.positions.length / 3;
    const [r, g, b] = p.color;
    const [er, eg, eb] = p.emissive || [0, 0, 0];
    const vc = p.vertexColors;
    for (let v = 0; v < vCount; v++) {
      const o = (vCursor + v) * VERTEX_STRIDE;
      const px = p.positions[v * 3];
      const py = p.positions[v * 3 + 1];
      const pz = p.positions[v * 3 + 2];
      const nx = p.normals[v * 3];
      const ny = p.normals[v * 3 + 1];
      const nz = p.normals[v * 3 + 2];

      let cr: number;
      let cg: number;
      let cb: number;
      if (vc) {
        cr = r * vc[v * 3];
        cg = g * vc[v * 3 + 1];
        cb = b * vc[v * 3 + 2];
      } else {
        const hNorm = (py - minY) / spanY;
        const ao = Math.min(1.06, Math.max(0.74, 0.74 + hNorm * 0.24 + (ny * 0.5 + 0.5) * 0.08));
        cr = r * ao;
        cg = g * ao;
        cb = b * ao;
      }

      vertexData[o] = px;
      vertexData[o + 1] = py;
      vertexData[o + 2] = pz;
      vertexData[o + 3] = nx;
      vertexData[o + 4] = ny;
      vertexData[o + 5] = nz;
      vertexData[o + 6] = cr;
      vertexData[o + 7] = cg;
      vertexData[o + 8] = cb;
      vertexData[o + 9] = p.metallic;
      vertexData[o + 10] = p.roughness;
      vertexData[o + 11] = er;
      vertexData[o + 12] = eg;
      vertexData[o + 13] = eb;
    }
    for (let i = 0; i < p.indices.length; i++) {
      indexData[iCursor + i] = p.indices[i] + vCursor;
    }
    vCursor += vCount;
    iCursor += p.indices.length;
  }

  return {
    vertexData,
    indexData,
    vertexCount: totalVerts,
    indexCount: totalIndices,
    triangleCount: totalIndices / 3,
    stride: VERTEX_STRIDE,
  };
}

/**
 * Fetches and uploads all 28 Sculta `.glb` models into raw WebGL2 VAOs.
 * Preserved for legacy WebGL2 path & unit-test compatibility.
 */
export async function loadAllGlbModels(
  gl: WebGL2RenderingContext,
  instanceVbo: WebGLBuffer | null,
  basePath = 'assets/models',
): Promise<RawWebGlModelLoadResult> {
  const library = new Map<string, RawWebGlModelEntry>();
  let totalTriangles = 0;

  await Promise.all(
    ALL_MODEL_KEYS.map(async (key: string) => {
      const resp = await fetch(`${basePath}/${key}.glb`);
      if (!resp.ok) throw new Error(`Failed to fetch ${key}.glb (${resp.status})`);
      const ab = await resp.arrayBuffer();
      const parsed = parseGlbArrayBuffer(ab);
      const baked = bakeMergedModelBuffers(parsed);
      totalTriangles += baked.triangleCount;

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, baked.vertexData, gl.STATIC_DRAW);

      const stride = VERTEX_STRIDE * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 9 * 4);
      gl.enableVertexAttribArray(7);
      gl.vertexAttribPointer(7, 3, gl.FLOAT, false, stride, 11 * 4);

      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, baked.indexData, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
      const iStride = 12 * 4;
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, iStride, 0);
      gl.vertexAttribDivisor(4, 1);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 4, gl.FLOAT, false, iStride, 16);
      gl.vertexAttribDivisor(5, 1);
      gl.enableVertexAttribArray(6);
      gl.vertexAttribPointer(6, 4, gl.FLOAT, false, iStride, 32);
      gl.vertexAttribDivisor(6, 1);

      gl.bindVertexArray(null);

      library.set(key, {
        key,
        vao,
        indexCount: baked.indexCount,
        triangleCount: baked.triangleCount,
      });
    }),
  );

  return { library, count: library.size, totalTriangles };
}

// ============================================================================
// Three.js PBR Pipeline: Triplanar UVs, Outlines, Resilient Streaming & Evolutions
// ============================================================================

const TRIPLANAR_UV_SCALE = 1.6;
const HDR_EMISSIVE_BOOST = 1.90;

// Tuned stationary-plinth / rotating-turret split planes (local Y, meters) per tower key.
// Keeps stone foundations planted while weapons, barrels, astrolabes, and crowns track targets.
const TOWER_SPLIT_Y: Readonly<Record<string, number>> = Object.freeze({
  tower_arrow: 0.74,
  tower_frost: 0.36,
  tower_cannon: 0.19,
  tower_arcane: 0.56,
  tower_glacier: 0.18,
  tower_tesla: 1.18,
  tower_ballista: 0.18,
  tower_obelisk: 0.31,
  tower_depth_mortar: 0.22,
  tower_siphon_spire: 0.42,
  tower_spark_repeater: 0.36,
  tower_static_pylon: 0.36,
  tower_fulminator: 0.34,
  tower_harpoon: 0.36,
  tower_spore_censer: 0.38,
  tower_root_catapult: 0.24,
  tower_needle_bough: 0.42,
  tower_splinter_prism: 0.38,
  tower_rime_lens: 0.36,
  tower_basalt_lobber: 0.24,
});

/**
 * Applies a heroic BTD6/WotLK stylized top-lit contrast curve & saturation lift
 * so dark metals/stone stay crisp and non-grey hues pop cleanly off calm highland ground.
 */
function applyStylizedColorLift(
  r: number,
  g: number,
  b: number,
  hNorm: number,
  ny: number,
): [number, number, number] {
  const topLight = 0.78 + hNorm * 0.36 + (ny * 0.5 + 0.5) * 0.12;
  let cr = r * topLight;
  let cg = g * topLight;
  let cb = b * topLight;
  const lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
  const chroma = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);
  const satBoost = chroma > 0.035 ? 1.28 : 1.0;
  cr = lum + (cr - lum) * satBoost;
  cg = lum + (cg - lum) * satBoost;
  cb = lum + (cb - lum) * satBoost;
  return [
    Math.min(1.38, Math.max(0.0, cr)),
    Math.min(1.38, Math.max(0.0, cg)),
    Math.min(1.38, Math.max(0.0, cb)),
  ];
}

/**
 * Builds a seamless inverted-hull ink-outline BufferGeometry (`THREE.BackSide`).
 * Averages normals per quantized vertex position so sharp box/bevel corners
 * NEVER crack apart when extruded along their smooth normals.
 */
export function buildOutlineGeometry(
  sourceGeo: THREE.BufferGeometry | null | undefined,
  thickness = 0.028,
): THREE.BufferGeometry | null {
  const posAttr = sourceGeo?.getAttribute('position');
  const normAttr = sourceGeo?.getAttribute('normal');
  const idxAttr = sourceGeo?.getIndex();
  if (!posAttr || !normAttr) return null;

  const vCount = posAttr.count;
  const acc = new Map<string, [number, number, number]>();
  const keys = new Array<string>(vCount);

  for (let i = 0; i < vCount; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const key = `${Math.round(px * 10000)},${Math.round(py * 10000)},${Math.round(pz * 10000)}`;
    keys[i] = key;
    let sum = acc.get(key);
    if (!sum) {
      sum = [0, 0, 0];
      acc.set(key, sum);
    }
    sum[0] += normAttr.getX(i);
    sum[1] += normAttr.getY(i);
    sum[2] += normAttr.getZ(i);
  }

  for (const sum of acc.values()) {
    const len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    sum[0] /= len;
    sum[1] /= len;
    sum[2] /= len;
  }

  const outPos = new Float32Array(vCount * 3);
  const outNorm = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const sn = acc.get(keys[i])!;
    outPos[i * 3] = posAttr.getX(i) + sn[0] * thickness;
    outPos[i * 3 + 1] = posAttr.getY(i) + sn[1] * thickness;
    outPos[i * 3 + 2] = posAttr.getZ(i) + sn[2] * thickness;
    outNorm[i * 3] = sn[0];
    outNorm[i * 3 + 1] = sn[1];
    outNorm[i * 3 + 2] = sn[2];
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  if (idxAttr) {
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idxAttr.array), 1));
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Splits a merged Three.js tower BufferGeometry by triangle centroid Y into
 * compacted `baseGeometry` (`cy < splitY`) and `turretGeometry` (`cy >= splitY`).
 * Guarantees `baseTris + turretTris === totalTris` with identical attributes.
 * Returns null if either half has fewer than 6 triangles.
 */
function splitTowerGeometryByY(
  geometry: THREE.BufferGeometry,
  splitY: number,
): { baseGeometry: THREE.BufferGeometry; turretGeometry: THREE.BufferGeometry; splitY: number } | null {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const colAttr = geometry.getAttribute('color');
  const uvAttr = geometry.getAttribute('uv');
  const matAttr = geometry.getAttribute('aMat');
  const emAttr = geometry.getAttribute('aEmissive');
  const idxAttr = geometry.getIndex();
  if (!posAttr || !normAttr || !colAttr || !uvAttr || !matAttr || !emAttr || !idxAttr) return null;

  const baseTris: number[] = [];
  const turretTris: number[] = [];
  for (let i = 0; i < idxAttr.count; i += 3) {
    const a = idxAttr.getX(i);
    const b = idxAttr.getX(i + 1);
    const c = idxAttr.getX(i + 2);
    const cy = (posAttr.getY(a) + posAttr.getY(b) + posAttr.getY(c)) / 3;
    if (cy < splitY) {
      baseTris.push(a, b, c);
    } else {
      turretTris.push(a, b, c);
    }
  }

  if (baseTris.length < 18 || turretTris.length < 18) {
    return null;
  }

  const buildSub = (triIndices: number[]): THREE.BufferGeometry => {
    const triUvAttr = geometry.getAttribute('aTriUv');
    const remap = new Map<number, number>();
    const outIdx = new Uint32Array(triIndices.length);
    const srcVerts: number[] = [];
    for (let i = 0; i < triIndices.length; i++) {
      const oldV = triIndices[i];
      let newV = remap.get(oldV);
      if (newV === undefined) {
        newV = srcVerts.length;
        remap.set(oldV, newV);
        srcVerts.push(oldV);
      }
      outIdx[i] = newV;
    }

    const vc = srcVerts.length;
    const pos = new Float32Array(vc * 3);
    const norm = new Float32Array(vc * 3);
    const col = new Float32Array(vc * 3);
    const uv = new Float32Array(vc * 2);
    const triUv = triUvAttr ? new Float32Array(vc * 2) : null;
    const mat = new Float32Array(vc * 2);
    const em = new Float32Array(vc * 3);
    for (let v = 0; v < vc; v++) {
      const ov = srcVerts[v];
      pos[v * 3] = posAttr.getX(ov);
      pos[v * 3 + 1] = posAttr.getY(ov);
      pos[v * 3 + 2] = posAttr.getZ(ov);
      norm[v * 3] = normAttr.getX(ov);
      norm[v * 3 + 1] = normAttr.getY(ov);
      norm[v * 3 + 2] = normAttr.getZ(ov);
      col[v * 3] = colAttr.getX(ov);
      col[v * 3 + 1] = colAttr.getY(ov);
      col[v * 3 + 2] = colAttr.getZ(ov);
      uv[v * 2] = uvAttr.getX(ov);
      uv[v * 2 + 1] = uvAttr.getY(ov);
      if (triUv && triUvAttr) {
        triUv[v * 2] = triUvAttr.getX(ov);
        triUv[v * 2 + 1] = triUvAttr.getY(ov);
      }
      mat[v * 2] = matAttr.getX(ov);
      mat[v * 2 + 1] = matAttr.getY(ov);
      em[v * 3] = emAttr.getX(ov);
      em[v * 3 + 1] = emAttr.getY(ov);
      em[v * 3 + 2] = emAttr.getZ(ov);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (triUv) g.setAttribute('aTriUv', new THREE.BufferAttribute(triUv, 2));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 2));
    g.setAttribute('aEmissive', new THREE.BufferAttribute(em, 3));
    g.setIndex(new THREE.BufferAttribute(outIdx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  };

  return {
    baseGeometry: buildSub(baseTris),
    turretGeometry: buildSub(turretTris),
    splitY,
  };
}

function attachTowerSplit<T extends BuiltThreeModelGeometry>(entry: T, key: string): T {
  if (!key || !key.startsWith('tower_')) return entry;
  const minY = entry.bounds?.min?.[1] ?? 0;
  const maxY = entry.bounds?.max?.[1] ?? 1;
  const spanY = Math.max(0.001, maxY - minY);
  const splitY = TOWER_SPLIT_Y[key] ?? minY + spanY * 0.40;
  const split = splitTowerGeometryByY(entry.geometry, splitY);
  if (split) {
    entry.baseGeometry = split.baseGeometry;
    entry.turretGeometry = split.turretGeometry;
    entry.splitY = split.splitY;
  } else {
    entry.baseGeometry = null;
    entry.turretGeometry = null;
    entry.splitY = splitY;
  }
  return entry;
}

/**
 * Deterministic 3x2 non-overlapping cubemap box-atlas UV mapping (flipY = false).
 * Matches `scripts/bake-unit-textures.ts` pixel-for-pixel in glTF Y-up space.
 *   0 (+X): (0,0)  1 (-X): (1,0)  2 (+Y): (2,0)
 *   3 (-Y): (0,1)  4 (+Z): (1,1)  5 (-Z): (2,1)
 */
export function computeBoxAtlasUv(
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
  bounds: ModelBounds,
): [number, number] {
  const minX = bounds.min[0];
  const minY = bounds.min[1];
  const minZ = bounds.min[2];
  const spanX = Math.max(1e-4, bounds.max[0] - minX);
  const spanY = Math.max(1e-4, bounds.max[1] - minY);
  const spanZ = Math.max(1e-4, bounds.max[2] - minZ);
  const tx = Math.max(0, Math.min(1, (px - minX) / spanX));
  const ty = Math.max(0, Math.min(1, (py - minY) / spanY));
  const tz = Math.max(0, Math.min(1, (pz - minZ) / spanZ));

  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);

  let col = 0;
  let row = 0;
  let lu = 0;
  let lv = 0;
  if (ax >= ay && ax >= az) {
    if (nx >= 0) {
      col = 0; row = 0; lu = 1 - tz; lv = 1 - ty;
    } else {
      col = 1; row = 0; lu = tz; lv = 1 - ty;
    }
  } else if (ay >= az) {
    if (ny >= 0) {
      col = 2; row = 0; lu = tx; lv = tz;
    } else {
      col = 0; row = 1; lu = tx; lv = 1 - tz;
    }
  } else {
    if (nz >= 0) {
      col = 1; row = 1; lu = tx; lv = 1 - ty;
    } else {
      col = 2; row = 1; lu = 1 - tx; lv = 1 - ty;
    }
  }

  const margin = 0.03;
  const inner = 1 - 2 * margin;
  return [
    (col + margin + lu * inner) / 3,
    (row + margin + lv * inner) / 2,
  ];
}

/**
 * Computes seam-free box-projected / triplanar UV from vertex position + dominant normal axis.
 */
function writeTriplanarUv(
  outUv: Float32Array,
  vIdx: number,
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
): void {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ay >= ax && ay >= az) {
    outUv[vIdx * 2] = px * TRIPLANAR_UV_SCALE;
    outUv[vIdx * 2 + 1] = pz * TRIPLANAR_UV_SCALE;
  } else if (ax >= az) {
    outUv[vIdx * 2] = pz * TRIPLANAR_UV_SCALE;
    outUv[vIdx * 2 + 1] = py * TRIPLANAR_UV_SCALE;
  } else {
    outUv[vIdx * 2] = px * TRIPLANAR_UV_SCALE;
    outUv[vIdx * 2 + 1] = py * TRIPLANAR_UV_SCALE;
  }
}

/**
 * Converts a parsed GLB object into a single merged `THREE.BufferGeometry` carrying:
 *   `position` (3), `normal` (3), `color` (3), `uv` (2 box-atlas), `aTriUv` (2 triplanar),
 *   `aMat` (2), `aEmissive` (3), `index`.
 */
export function buildThreeGeometryFromParsedGlb(
  parsedGlb: ParsedGlb,
  emissiveBoost = HDR_EMISSIVE_BOOST,
  key = '',
): BuiltThreeModelGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const p of parsedGlb.primitives) {
    const vCount = p.positions.length / 3;
    totalVerts += vCount;
    totalIndices += p.indices.length;
    for (let v = 0; v < vCount; v++) {
      const x = p.positions[v * 3];
      const y = p.positions[v * 3 + 1];
      const z = p.positions[v * 3 + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }
  const spanY = Math.max(0.001, maxY - minY);
  const bounds: ModelBounds = {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [maxX - minX, maxY - minY, maxZ - minZ],
    center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5],
  };

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const triUvs = new Float32Array(totalVerts * 2);
  const aMat = new Float32Array(totalVerts * 2);
  const aEmissive = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vCursor = 0;
  let iCursor = 0;
  for (const p of parsedGlb.primitives) {
    const vCount = p.positions.length / 3;
    const [r, g, b] = p.color;
    const [er, eg, eb] = p.emissive || [0, 0, 0];
    const hasEm = er > 0.005 || eg > 0.005 || eb > 0.005;
    const vc = p.vertexColors;

    for (let v = 0; v < vCount; v++) {
      const dstV = vCursor + v;
      const px = p.positions[v * 3];
      const py = p.positions[v * 3 + 1];
      const pz = p.positions[v * 3 + 2];
      const nx = p.normals[v * 3];
      const ny = p.normals[v * 3 + 1];
      const nz = p.normals[v * 3 + 2];

      positions[dstV * 3] = px;
      positions[dstV * 3 + 1] = py;
      positions[dstV * 3 + 2] = pz;
      normals[dstV * 3] = nx;
      normals[dstV * 3 + 1] = ny;
      normals[dstV * 3 + 2] = nz;

      const hNorm = (py - minY) / spanY;
      let cr: number;
      let cg: number;
      let cb: number;
      if (vc) {
        [cr, cg, cb] = applyStylizedColorLift(
          r * vc[v * 3],
          g * vc[v * 3 + 1],
          b * vc[v * 3 + 2],
          hNorm,
          ny,
        );
      } else {
        const ao = Math.min(1.06, Math.max(0.74, 0.74 + hNorm * 0.24 + (ny * 0.5 + 0.5) * 0.08));
        [cr, cg, cb] = applyStylizedColorLift(r * ao, g * ao, b * ao, hNorm, ny);
      }
      colors[dstV * 3] = cr;
      colors[dstV * 3 + 1] = cg;
      colors[dstV * 3 + 2] = cb;

      const [bu, bv] = computeBoxAtlasUv(px, py, pz, nx, ny, nz, bounds);
      uvs[dstV * 2] = bu;
      uvs[dstV * 2 + 1] = bv;
      writeTriplanarUv(triUvs, dstV, px, py, pz, nx, ny, nz);

      aMat[dstV * 2] = p.metallic;
      aMat[dstV * 2 + 1] = p.roughness;

      if (hasEm) {
        aEmissive[dstV * 3] = er * emissiveBoost;
        aEmissive[dstV * 3 + 1] = eg * emissiveBoost;
        aEmissive[dstV * 3 + 2] = eb * emissiveBoost;
      }
    }

    for (let i = 0; i < p.indices.length; i++) {
      indices[iCursor + i] = p.indices[i] + vCursor;
    }
    vCursor += vCount;
    iCursor += p.indices.length;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aTriUv', new THREE.BufferAttribute(triUvs, 2));
  geometry.setAttribute('aMat', new THREE.BufferAttribute(aMat, 2));
  geometry.setAttribute('aEmissive', new THREE.BufferAttribute(aEmissive, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const out: BuiltThreeModelGeometry = {
    geometry,
    outlineGeometry: buildOutlineGeometry(geometry, 0.026),
    triangleCount: totalIndices / 3,
    bounds,
  };
  return attachTowerSplit(out, key);
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchGlbWithRetry(url: string, maxRetries = 3): Promise<ArrayBuffer> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
      return await resp.arrayBuffer();
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        const backoff = 220 * (2 ** attempt) + Math.floor(Math.random() * 90);
        await sleepMs(backoff);
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Failed to fetch ${url}`);
}

/**
 * Resilient streaming Three.js GLB loader:
 * - Bounded concurrency = 4 (prevents saturating 5G/Tailscale mobile links)
 * - 3 automatic retries with exponential backoff per file
 * - Uses Promise.allSettled — NEVER discards loaded models if one fetch fails!
 * - Calls callbacks.onModelLoaded(key, entry) & callbacks.onProgress(loaded, total) progressively.
 */
export async function loadAllGlbModelsThree(
  basePath = 'assets/models',
  callbacks: LoadThreeModelsCallbacks = {},
): Promise<LoadThreeModelsResult> {
  const { onProgress = null, onModelLoaded = null, concurrency = 4, maxRetries = 3 } = callbacks;
  const library = new Map<string, ThreeModelEntry>();
  const failed: Array<{ key: string; error: string }> = [];
  const total = ALL_MODEL_KEYS.length;
  let loadedCount = 0;
  let totalTriangles = 0;
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < total) {
      const idx = cursor++;
      const key = ALL_MODEL_KEYS[idx];
      try {
        const ab = await fetchGlbWithRetry(`${basePath}/${key}.glb`, maxRetries);
        const parsed = parseGlbArrayBuffer(ab);
        const built = buildThreeGeometryFromParsedGlb(parsed, HDR_EMISSIVE_BOOST, key);
        const entry: ThreeModelEntry = {
          key,
          geometry: built.geometry,
          outlineGeometry: built.outlineGeometry ?? buildOutlineGeometry(built.geometry, 0.026),
          triangleCount: built.triangleCount,
          bounds: built.bounds,
          isFallback: false,
        };
        if (key.startsWith('tower_')) {
          entry.baseGeometry = built.baseGeometry ?? null;
          entry.turretGeometry = built.turretGeometry ?? null;
          entry.splitY = built.splitY ?? null;
        }
        library.set(key, entry);
        totalTriangles += built.triangleCount;
        loadedCount += 1;
        if (onModelLoaded) onModelLoaded(key, entry);
      } catch (err) {
        failed.push({ key, error: err instanceof Error ? err.message : String(err) });
      } finally {
        if (onProgress) onProgress(loadedCount, total);
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.allSettled(workers);

  return {
    library,
    count: library.size,
    failed,
    totalTriangles,
  };
}

// --- Pure-TS Multi-Part Procedural Geometry Merger for 0ms Fallbacks & Evolutions ---

interface BuiltPartRecord {
  g: THREE.BufferGeometry;
  posAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  normAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  idxAttr: THREE.BufferAttribute | null;
  vCount: number;
  iCount: number;
  spec: PartSpec;
}

function mergeThreePartSpecs(parts: PartSpec[]): Omit<BuiltThreeModelGeometry, 'outlineGeometry'> {
  let totalVerts = 0;
  let totalIndices = 0;
  const builtParts: BuiltPartRecord[] = [];

  for (const spec of parts) {
    let g: THREE.BufferGeometry;
    switch (spec.type) {
      case 'cyl':
        g = new THREE.CylinderGeometry(
          spec.rt ?? spec.r ?? 0.25,
          spec.rb ?? spec.r ?? 0.25,
          spec.h ?? 0.5,
          spec.segs ?? 10,
        );
        break;
      case 'cone':
        g = new THREE.ConeGeometry(spec.r ?? 0.25, spec.h ?? 0.5, spec.segs ?? 8);
        break;
      case 'sphere':
        g = new THREE.SphereGeometry(spec.r ?? 0.25, spec.segs ?? 10, spec.rings ?? 7);
        break;
      case 'octa':
        g = new THREE.OctahedronGeometry(spec.r ?? 0.25, spec.detail ?? 0);
        break;
      case 'torus':
        g = new THREE.TorusGeometry(
          spec.R ?? 0.3,
          spec.r ?? 0.04,
          spec.tubularSegs ?? 8,
          spec.radialSegs ?? 16,
        );
        break;
      case 'box':
      default:
        g = new THREE.BoxGeometry(spec.sx ?? spec.s ?? 0.4, spec.sy ?? spec.s ?? 0.4, spec.sz ?? spec.s ?? 0.4);
        break;
    }

    if (spec.scale) {
      g.scale(spec.scale[0], spec.scale[1], spec.scale[2]);
    }
    if (spec.rot) {
      const m = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(spec.rot[0] || 0, spec.rot[1] || 0, spec.rot[2] || 0, 'XYZ'),
      );
      g.applyMatrix4(m);
    }
    if (spec.pos) {
      g.translate(spec.pos[0], spec.pos[1], spec.pos[2]);
    }

    const posAttr = g.getAttribute('position');
    const normAttr = g.getAttribute('normal');
    const idxAttr = g.getIndex();
    const vCount = posAttr.count;
    const iCount = idxAttr ? idxAttr.count : vCount;
    builtParts.push({ g, posAttr, normAttr, idxAttr, vCount, iCount, spec });
    totalVerts += vCount;
    totalIndices += iCount;
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const bp of builtParts) {
    const arr = bp.posAttr.array;
    for (let v = 0; v < bp.vCount; v++) {
      const x = arr[v * 3];
      const y = arr[v * 3 + 1];
      const z = arr[v * 3 + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }
  const spanY = Math.max(0.001, maxY - minY);

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const aMat = new Float32Array(totalVerts * 2);
  const aEmissive = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  let vCursor = 0;
  let iCursor = 0;
  for (const bp of builtParts) {
    const { spec, posAttr, normAttr, idxAttr, vCount, iCount } = bp;
    const col: readonly [number, number, number] = spec.color || [0.55, 0.52, 0.50];
    const em: readonly [number, number, number] = spec.emissive || [0, 0, 0];
    const met = spec.metallic ?? 0.25;
    const rough = spec.roughness ?? 0.65;

    for (let v = 0; v < vCount; v++) {
      const dv = vCursor + v;
      const px = posAttr.getX(v);
      const py = posAttr.getY(v);
      const pz = posAttr.getZ(v);
      const nx = normAttr.getX(v);
      const ny = normAttr.getY(v);
      const nz = normAttr.getZ(v);

      positions[dv * 3] = px;
      positions[dv * 3 + 1] = py;
      positions[dv * 3 + 2] = pz;
      normals[dv * 3] = nx;
      normals[dv * 3 + 1] = ny;
      normals[dv * 3 + 2] = nz;

      const hNorm = (py - minY) / spanY;
      const ao = Math.min(1.06, Math.max(0.74, 0.74 + hNorm * 0.24 + (ny * 0.5 + 0.5) * 0.08));
      colors[dv * 3] = col[0] * ao;
      colors[dv * 3 + 1] = col[1] * ao;
      colors[dv * 3 + 2] = col[2] * ao;

      writeTriplanarUv(uvs, dv, px, py, pz, nx, ny, nz);

      aMat[dv * 2] = met;
      aMat[dv * 2 + 1] = rough;
      aEmissive[dv * 3] = em[0];
      aEmissive[dv * 3 + 1] = em[1];
      aEmissive[dv * 3 + 2] = em[2];
    }

    if (idxAttr) {
      for (let i = 0; i < iCount; i++) indices[iCursor + i] = idxAttr.getX(i) + vCursor;
    } else {
      for (let i = 0; i < vCount; i++) indices[iCursor + i] = vCursor + i;
    }
    vCursor += vCount;
    iCursor += iCount;
    bp.g.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aMat', new THREE.BufferAttribute(aMat, 2));
  geometry.setAttribute('aEmissive', new THREE.BufferAttribute(aEmissive, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    triangleCount: totalIndices / 3,
    bounds: {
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
      size: [maxX - minX, maxY - minY, maxZ - minZ],
      center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5],
    },
  };
}

const STONE: readonly [number, number, number] = [0.46, 0.44, 0.41];
const BASALT: readonly [number, number, number] = [0.24, 0.23, 0.28];
const IRON: readonly [number, number, number] = [0.28, 0.26, 0.27];
const BRASS: readonly [number, number, number] = [0.78, 0.60, 0.26];
const WOOD: readonly [number, number, number] = [0.36, 0.25, 0.18];
const VERDIGRIS: readonly [number, number, number] = [0.28, 0.48, 0.42];
const COPPER: readonly [number, number, number] = [0.72, 0.44, 0.26];
const GLASS: readonly [number, number, number] = [0.16, 0.15, 0.24];
const BONE: readonly [number, number, number] = [0.76, 0.72, 0.62];

interface FallbackCreepConfig {
  s: number;
  body: readonly [number, number, number];
  em: readonly [number, number, number];
  head: readonly [number, number, number];
  tall: number;
  shield?: boolean;
  floatY?: number;
}

const FALLBACK_CREEP_CFG: Readonly<Record<string, FallbackCreepConfig>> = Object.freeze({
  creep_scout: { s: 0.78, body: [0.38, 0.30, 0.24], em: [0.9, 0.52, 0.16], head: BONE, tall: 0.74 },
  creep_brute: { s: 0.98, body: [0.36, 0.32, 0.30], em: [1.0, 0.52, 0.14], head: IRON, tall: 0.92 },
  creep_shieldbearer: { s: 0.96, body: IRON, em: [1.1, 0.46, 0.14], head: BRASS, tall: 0.94, shield: true },
  creep_troll: { s: 1.04, body: [0.24, 0.32, 0.25], em: [0.18, 1.25, 0.46], head: [0.30, 0.36, 0.28], tall: 0.96 },
  creep_shaman: { s: 0.94, body: [0.34, 0.20, 0.24], em: [0.20, 1.35, 0.52], head: BONE, tall: 1.04 },
  creep_berserker: { s: 0.98, body: [0.46, 0.30, 0.20], em: [1.45, 0.48, 0.12], head: BONE, tall: 0.96 },
  creep_golem: { s: 1.18, body: [0.34, 0.32, 0.31], em: [1.45, 0.84, 0.18], head: BASALT, tall: 1.06 },
  creep_lich: { s: 1.08, body: GLASS, em: [1.45, 0.24, 0.82], head: BONE, tall: 1.24, floatY: 0.16 },
  creep_dreadnought: { s: 1.26, body: [0.26, 0.24, 0.28], em: [1.55, 0.56, 0.14], head: BRASS, tall: 1.18 },
});

function fallbackPartsForKey(key: string): PartSpec[] {
  switch (key) {
    case 'tower_arrow':
      return [
        { type: 'cyl', rt: 0.36, rb: 0.42, h: 0.24, segs: 8, pos: [0, 0.12, 0], color: STONE, roughness: 0.84 },
        { type: 'box', sx: 0.44, sy: 0.50, sz: 0.44, pos: [0, 0.48, 0], color: WOOD, roughness: 0.80 },
        { type: 'box', sx: 0.56, sy: 0.16, sz: 0.56, pos: [0, 0.78, 0], color: IRON, metallic: 0.82, roughness: 0.34 },
        { type: 'box', sx: 0.58, sy: 0.08, sz: 0.12, pos: [0.08, 0.96, 0], color: WOOD, roughness: 0.78 },
        { type: 'box', sx: 0.08, sy: 0.07, sz: 0.72, pos: [0.20, 0.98, 0], color: [0.56, 0.54, 0.52], metallic: 0.86, roughness: 0.26 },
        { type: 'cone', r: 0.055, h: 0.24, segs: 6, pos: [0.42, 1.02, 0], rot: [0, 0, -Math.PI * 0.5], color: [1.0, 0.72, 0.24], emissive: [1.4, 0.85, 0.22] },
      ];
    case 'tower_frost':
      return [
        { type: 'cyl', rt: 0.40, rb: 0.44, h: 0.40, segs: 12, pos: [0, 0.20, 0], color: STONE, roughness: 0.82 },
        { type: 'torus', R: 0.41, r: 0.028, pos: [0, 0.34, 0], rot: [Math.PI * 0.5, 0, 0], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'cyl', rt: 0.30, rb: 0.30, h: 0.12, segs: 12, pos: [0, 0.39, 0], color: [0.24, 0.90, 0.92], roughness: 0.08, emissive: [0.24, 1.25, 1.45] },
        { type: 'box', sx: 0.14, sy: 0.24, sz: 0.14, pos: [0.34, 0.46, 0], color: BRASS, metallic: 0.86, roughness: 0.24 },
      ];
    case 'tower_cannon':
      return [
        { type: 'cyl', rt: 0.40, rb: 0.44, h: 0.16, segs: 8, pos: [0, 0.08, 0], color: STONE, roughness: 0.84 },
        { type: 'box', sx: 0.52, sy: 0.26, sz: 0.46, pos: [0, 0.28, 0], color: WOOD, roughness: 0.80 },
        { type: 'cyl', rt: 0.19, rb: 0.22, h: 0.66, segs: 12, pos: [0.06, 0.54, 0], rot: [0, 0, -0.92], color: IRON, metallic: 0.86, roughness: 0.28 },
        { type: 'cyl', rt: 0.14, rb: 0.14, h: 0.06, segs: 10, pos: [0.32, 0.75, 0], rot: [0, 0, -0.92], color: [1.0, 0.54, 0.14], emissive: [1.7, 0.72, 0.16] },
      ];
    case 'tower_arcane':
      return [
        { type: 'cyl', rt: 0.28, rb: 0.40, h: 0.54, segs: 6, pos: [0, 0.27, 0], color: BASALT, roughness: 0.76 },
        { type: 'torus', R: 0.28, r: 0.025, pos: [0, 0.86, 0], rot: [0.45, 0.2, 0], color: BRASS, metallic: 0.88, roughness: 0.22 },
        { type: 'octa', r: 0.22, scale: [0.85, 1.55, 0.85], pos: [0, 1.00, 0], color: [0.84, 0.52, 1.0], roughness: 0.10, emissive: [1.15, 0.48, 1.65] },
      ];
    case 'tower_glacier':
      return [
        { type: 'cyl', rt: 0.44, rb: 0.46, h: 0.56, segs: 12, pos: [0, 0.28, 0], color: IRON, metallic: 0.80, roughness: 0.34 },
        { type: 'torus', R: 0.45, r: 0.032, pos: [0, 0.50, 0], rot: [Math.PI * 0.5, 0, 0], color: VERDIGRIS, metallic: 0.74, roughness: 0.36 },
        { type: 'cyl', rt: 0.35, rb: 0.35, h: 0.10, segs: 12, pos: [0, 0.56, 0], color: [0.24, 0.94, 0.96], roughness: 0.06, emissive: [0.30, 1.40, 1.60] },
        { type: 'box', sx: 0.10, sy: 0.44, sz: 0.10, pos: [0.36, 0.36, 0.24], color: VERDIGRIS, metallic: 0.72, roughness: 0.38 },
        { type: 'box', sx: 0.10, sy: 0.44, sz: 0.10, pos: [-0.36, 0.36, -0.24], color: VERDIGRIS, metallic: 0.72, roughness: 0.38 },
      ];
    case 'tower_tesla':
      return [
        { type: 'cyl', rt: 0.34, rb: 0.44, h: 0.24, segs: 8, pos: [0, 0.12, 0], color: BASALT, roughness: 0.76 },
        { type: 'cyl', rt: 0.08, rb: 0.18, h: 1.06, segs: 8, pos: [0, 0.72, 0], color: VERDIGRIS, metallic: 0.72, roughness: 0.34 },
        { type: 'torus', R: 0.24, r: 0.03, pos: [0, 0.56, 0], rot: [Math.PI * 0.5, 0, 0], color: COPPER, metallic: 0.86, roughness: 0.24 },
        { type: 'torus', R: 0.19, r: 0.03, pos: [0, 0.90, 0], rot: [Math.PI * 0.5, 0, 0], color: COPPER, metallic: 0.86, roughness: 0.24 },
        { type: 'sphere', r: 0.14, pos: [0, 1.42, 0], color: [0.68, 0.98, 1.0], roughness: 0.06, emissive: [0.65, 1.55, 1.85] },
      ];
    case 'tower_ballista':
      return [
        { type: 'cyl', rt: 0.38, rb: 0.44, h: 0.20, segs: 8, pos: [0, 0.10, 0], color: BASALT, roughness: 0.80 },
        { type: 'box', sx: 0.36, sy: 0.42, sz: 0.34, pos: [-0.04, 0.38, 0], color: WOOD, roughness: 0.80 },
        { type: 'box', sx: 0.78, sy: 0.10, sz: 0.16, pos: [0.06, 0.64, 0], rot: [0, 0, 0.22], color: WOOD, roughness: 0.78 },
        { type: 'box', sx: 0.11, sy: 0.08, sz: 0.88, pos: [0.16, 0.68, 0], color: IRON, metallic: 0.80, roughness: 0.32 },
        { type: 'cone', r: 0.085, h: 0.32, segs: 6, pos: [0.50, 0.78, 0], rot: [0, 0, -1.35], color: [0.18, 0.92, 0.42], emissive: [0.22, 1.50, 0.62] },
      ];
    case 'tower_obelisk':
      return [
        { type: 'cyl', rt: 0.34, rb: 0.44, h: 0.24, segs: 8, pos: [0, 0.12, 0], color: BASALT, roughness: 0.76 },
        { type: 'cyl', rt: 0.20, rb: 0.24, h: 0.42, segs: 4, pos: [0, 0.50, 0], rot: [0, Math.PI * 0.25, 0], color: GLASS, metallic: 0.58, roughness: 0.12 },
        { type: 'octa', r: 0.16, pos: [0, 0.88, 0], color: [0.96, 0.26, 0.62], emissive: [1.55, 0.30, 0.96] },
        { type: 'cone', r: 0.20, h: 0.66, segs: 4, pos: [0, 1.32, 0], rot: [0, Math.PI * 0.25, 0], color: GLASS, metallic: 0.58, roughness: 0.10 },
      ];
    // --- 12 New Phase-2 Faction-Exclusive Towers (40/40 ALL_MODEL_KEYS coverage!) ---
    case 'tower_harpoon':
      return [
        { type: 'cyl', rt: 0.36, rb: 0.42, h: 0.28, segs: 8, pos: [0, 0.14, 0], color: STONE, roughness: 0.84 },
        { type: 'box', sx: 0.44, sy: 0.18, sz: 0.38, pos: [0, 0.42, 0], color: VERDIGRIS, metallic: 0.72, roughness: 0.36 },
        { type: 'box', sx: 0.10, sy: 0.08, sz: 0.78, pos: [0.16, 0.58, 0], color: BRASS, metallic: 0.86, roughness: 0.26 },
        { type: 'cyl', rt: 0.04, rb: 0.04, h: 0.74, segs: 6, pos: [0.18, 0.60, 0], rot: [0, 0, -Math.PI * 0.5], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'cone', r: 0.08, h: 0.24, segs: 4, pos: [0.58, 0.60, 0], rot: [0, 0, -Math.PI * 0.5], color: [0.30, 0.92, 0.95], emissive: [0.24, 1.25, 1.45] },
      ];
    case 'tower_depth_mortar':
      return [
        { type: 'cyl', rt: 0.44, rb: 0.48, h: 0.20, segs: 10, pos: [0, 0.10, 0], color: STONE, roughness: 0.84 },
        { type: 'cyl', rt: 0.34, rb: 0.40, h: 0.34, segs: 10, pos: [0, 0.36, 0], color: VERDIGRIS, metallic: 0.76, roughness: 0.36 },
        { type: 'cyl', rt: 0.24, rb: 0.28, h: 0.48, segs: 12, pos: [0.08, 0.60, 0], rot: [0, 0, -0.78], color: BRASS, metallic: 0.84, roughness: 0.28 },
        { type: 'torus', R: 0.24, r: 0.04, pos: [0.24, 0.76, 0], rot: [0, Math.PI * 0.5, -0.78], color: IRON, metallic: 0.86, roughness: 0.32 },
        { type: 'sphere', r: 0.14, pos: [0.24, 0.76, 0], color: [0.28, 0.92, 0.96], emissive: [0.22, 1.35, 1.55] },
      ];
    case 'tower_siphon_spire':
      return [
        { type: 'cyl', rt: 0.30, rb: 0.40, h: 0.34, segs: 8, pos: [0, 0.17, 0], color: STONE, roughness: 0.82 },
        { type: 'cyl', rt: 0.16, rb: 0.24, h: 0.92, segs: 8, pos: [0, 0.78, 0], color: STONE, roughness: 0.78 },
        { type: 'cyl', rt: 0.045, rb: 0.045, h: 0.72, segs: 6, pos: [0, 0.72, 0.22], color: COPPER, metallic: 0.84, roughness: 0.26 },
        { type: 'cyl', rt: 0.045, rb: 0.045, h: 0.72, segs: 6, pos: [0, 0.72, -0.22], color: COPPER, metallic: 0.84, roughness: 0.26 },
        { type: 'octa', r: 0.18, pos: [0.12, 1.28, 0], color: [0.26, 0.94, 0.98], emissive: [0.28, 1.45, 1.70] },
      ];
    case 'tower_spark_repeater':
      return [
        { type: 'cyl', rt: 0.32, rb: 0.42, h: 0.24, segs: 6, pos: [0, 0.12, 0], color: IRON, metallic: 0.82, roughness: 0.36 },
        { type: 'box', sx: 0.34, sy: 0.24, sz: 0.34, pos: [0, 0.44, 0], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'cyl', rt: 0.055, rb: 0.065, h: 0.56, segs: 8, pos: [0.24, 0.50, 0.10], rot: [0, 0, -Math.PI * 0.5], color: COPPER, metallic: 0.88, roughness: 0.22 },
        { type: 'cyl', rt: 0.055, rb: 0.065, h: 0.56, segs: 8, pos: [0.24, 0.50, -0.10], rot: [0, 0, -Math.PI * 0.5], color: COPPER, metallic: 0.88, roughness: 0.22 },
        { type: 'cyl', rt: 0.11, rb: 0.11, h: 0.32, segs: 8, pos: [-0.22, 0.62, 0], color: [0.46, 0.96, 1.0], emissive: [0.42, 1.45, 1.75] },
      ];
    case 'tower_static_pylon':
      return [
        { type: 'cyl', rt: 0.34, rb: 0.44, h: 0.22, segs: 6, pos: [0, 0.11, 0], color: BASALT, roughness: 0.80 },
        { type: 'cyl', rt: 0.14, rb: 0.22, h: 0.82, segs: 8, pos: [0, 0.62, 0], color: IRON, metallic: 0.84, roughness: 0.34 },
        { type: 'torus', R: 0.28, r: 0.032, pos: [0, 0.72, 0], rot: [Math.PI * 0.5, 0, 0], color: [0.44, 0.94, 1.0], emissive: [0.48, 1.45, 1.75] },
        { type: 'torus', R: 0.22, r: 0.028, pos: [0, 1.04, 0], rot: [Math.PI * 0.5, 0, 0], color: COPPER, metallic: 0.86, roughness: 0.24 },
        { type: 'sphere', r: 0.12, pos: [0, 1.18, 0], color: [0.76, 0.98, 1.0], emissive: [0.65, 1.55, 1.85] },
      ];
    case 'tower_fulminator':
      return [
        { type: 'cyl', rt: 0.36, rb: 0.44, h: 0.24, segs: 8, pos: [0, 0.12, 0], color: IRON, metallic: 0.84, roughness: 0.36 },
        { type: 'box', sx: 0.42, sy: 0.28, sz: 0.36, pos: [-0.04, 0.44, 0], color: BASALT, roughness: 0.78 },
        { type: 'box', sx: 0.86, sy: 0.08, sz: 0.07, pos: [0.22, 0.64, 0.10], rot: [0, 0, 0.18], color: IRON, metallic: 0.86, roughness: 0.28 },
        { type: 'box', sx: 0.86, sy: 0.08, sz: 0.07, pos: [0.22, 0.64, -0.10], rot: [0, 0, 0.18], color: IRON, metallic: 0.86, roughness: 0.28 },
        { type: 'box', sx: 0.74, sy: 0.05, sz: 0.08, pos: [0.22, 0.64, 0], rot: [0, 0, 0.18], color: [1.0, 0.74, 0.24], emissive: [1.55, 1.05, 0.28] },
      ];
    case 'tower_spore_censer':
      return [
        { type: 'cyl', rt: 0.34, rb: 0.42, h: 0.22, segs: 7, pos: [0, 0.11, 0], color: BASALT, roughness: 0.84 },
        { type: 'cyl', rt: 0.07, rb: 0.12, h: 0.96, segs: 6, pos: [-0.18, 0.64, 0], rot: [0, 0, -0.16], color: WOOD, roughness: 0.84 },
        { type: 'box', sx: 0.48, sy: 0.08, sz: 0.10, pos: [0.06, 1.06, 0], color: WOOD, roughness: 0.82 },
        { type: 'sphere', r: 0.22, pos: [0.24, 0.72, 0], color: [0.36, 0.82, 0.34], emissive: [0.46, 1.35, 0.32] },
        { type: 'torus', R: 0.23, r: 0.025, pos: [0.24, 0.72, 0], rot: [Math.PI * 0.5, 0, 0], color: BRASS, metallic: 0.82, roughness: 0.28 },
      ];
    case 'tower_root_catapult':
      return [
        { type: 'cyl', rt: 0.42, rb: 0.48, h: 0.18, segs: 8, pos: [0, 0.09, 0], color: BASALT, roughness: 0.84 },
        { type: 'box', sx: 0.68, sy: 0.24, sz: 0.54, pos: [0, 0.28, 0], color: WOOD, roughness: 0.82 },
        { type: 'box', sx: 0.12, sy: 0.38, sz: 0.10, pos: [0.10, 0.54, 0.24], color: WOOD, roughness: 0.82 },
        { type: 'box', sx: 0.12, sy: 0.38, sz: 0.10, pos: [0.10, 0.54, -0.24], color: WOOD, roughness: 0.82 },
        { type: 'box', sx: 0.76, sy: 0.08, sz: 0.12, pos: [-0.08, 0.68, 0], rot: [0, 0, 0.46], color: WOOD, roughness: 0.80 },
        { type: 'sphere', r: 0.16, pos: [-0.32, 0.88, 0], color: [0.36, 0.76, 0.26], emissive: [0.44, 1.15, 0.26] },
      ];
    case 'tower_needle_bough':
      return [
        { type: 'cyl', rt: 0.24, rb: 0.38, h: 0.54, segs: 7, pos: [0, 0.27, 0], color: WOOD, roughness: 0.84 },
        { type: 'cyl', rt: 0.10, rb: 0.18, h: 0.62, segs: 6, pos: [0.06, 0.78, 0.18], rot: [0.28, 0, -0.18], color: WOOD, roughness: 0.82 },
        { type: 'cyl', rt: 0.10, rb: 0.18, h: 0.62, segs: 6, pos: [0.06, 0.78, -0.18], rot: [-0.28, 0, -0.18], color: WOOD, roughness: 0.82 },
        { type: 'cone', r: 0.08, h: 0.42, segs: 5, pos: [0.28, 1.04, 0], rot: [0, 0, -1.25], color: BONE, roughness: 0.64 },
        { type: 'torus', R: 0.22, r: 0.03, pos: [0, 0.64, 0], rot: [Math.PI * 0.5, 0, 0], color: [0.22, 0.86, 0.36], emissive: [0.22, 1.10, 0.34] },
      ];
    case 'tower_splinter_prism':
      return [
        { type: 'cyl', rt: 0.32, rb: 0.42, h: 0.22, segs: 6, pos: [0, 0.11, 0], color: BASALT, roughness: 0.78 },
        { type: 'torus', R: 0.30, r: 0.028, pos: [0, 0.74, 0], rot: [0.42, 0.22, 0], color: BRASS, metallic: 0.90, roughness: 0.20 },
        { type: 'octa', r: 0.18, scale: [0.7, 2.2, 0.7], pos: [0, 0.82, 0], rot: [0, 0, -0.28], color: GLASS, metallic: 0.62, roughness: 0.14 },
        { type: 'octa', r: 0.11, pos: [0.12, 0.94, 0], color: [0.98, 0.28, 0.66], emissive: [1.55, 0.32, 1.02] },
      ];
    case 'tower_rime_lens':
      return [
        { type: 'cyl', rt: 0.34, rb: 0.42, h: 0.24, segs: 8, pos: [0, 0.12, 0], color: GLASS, metallic: 0.54, roughness: 0.22 },
        { type: 'cyl', rt: 0.38, rb: 0.22, h: 0.24, segs: 10, pos: [0, 0.48, 0], color: BASALT, roughness: 0.74 },
        { type: 'torus', R: 0.30, r: 0.026, pos: [0, 0.76, 0], rot: [0, Math.PI * 0.5, 0], color: BRASS, metallic: 0.90, roughness: 0.20 },
        { type: 'sphere', r: 0.18, scale: [0.55, 1.0, 1.0], pos: [0.06, 0.78, 0], color: [0.76, 0.62, 1.0], emissive: [0.95, 0.68, 1.65] },
      ];
    case 'tower_basalt_lobber':
      return [
        { type: 'cyl', rt: 0.42, rb: 0.48, h: 0.20, segs: 6, pos: [0, 0.10, 0], color: BASALT, roughness: 0.80 },
        { type: 'cone', r: 0.14, h: 0.72, segs: 5, pos: [0.34, 0.50, 0], rot: [0, 0, -0.26], color: GLASS, metallic: 0.58, roughness: 0.22 },
        { type: 'cone', r: 0.14, h: 0.72, segs: 5, pos: [-0.18, 0.50, 0.30], rot: [0.22, 0, 0.14], color: GLASS, metallic: 0.58, roughness: 0.22 },
        { type: 'cone', r: 0.14, h: 0.72, segs: 5, pos: [-0.18, 0.50, -0.30], rot: [-0.22, 0, 0.14], color: GLASS, metallic: 0.58, roughness: 0.22 },
        { type: 'sphere', r: 0.22, pos: [0, 0.88, 0], color: [1.0, 0.44, 0.28], emissive: [1.65, 0.52, 0.24] },
      ];
    case 'prop_spawn_rift':
      return [
        { type: 'box', sx: 0.96, sy: 0.14, sz: 0.58, pos: [0, 0.07, 0], color: BASALT, roughness: 0.84 },
        { type: 'cone', r: 0.24, h: 1.42, segs: 6, pos: [-0.34, 0.74, 0], rot: [0, 0, -0.14], color: BASALT, roughness: 0.80 },
        { type: 'cone', r: 0.24, h: 1.42, segs: 6, pos: [0.34, 0.74, 0], rot: [0, 0, 0.14], color: BASALT, roughness: 0.80 },
        { type: 'box', sx: 0.84, sy: 0.16, sz: 0.24, pos: [0, 1.06, 0], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'box', sx: 0.32, sy: 0.96, sz: 0.12, pos: [0, 0.56, 0], color: [0.98, 0.42, 0.14], emissive: [1.65, 0.48, 0.18] },
      ];
    case 'prop_ice_sanctum':
      return [
        { type: 'cyl', rt: 0.44, rb: 0.52, h: 0.28, segs: 8, pos: [0, 0.14, 0], color: BASALT, roughness: 0.78 },
        { type: 'box', sx: 0.64, sy: 0.42, sz: 0.64, pos: [0, 0.46, 0], color: BASALT, roughness: 0.76 },
        { type: 'box', sx: 0.18, sy: 0.82, sz: 0.18, pos: [-0.32, 0.48, -0.32], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'box', sx: 0.18, sy: 0.82, sz: 0.18, pos: [0.32, 0.48, -0.32], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'box', sx: 0.18, sy: 0.82, sz: 0.18, pos: [-0.32, 0.48, 0.32], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'box', sx: 0.18, sy: 0.82, sz: 0.18, pos: [0.32, 0.48, 0.32], color: IRON, metallic: 0.84, roughness: 0.32 },
        { type: 'torus', R: 0.34, r: 0.024, pos: [0, 1.22, 0], rot: [0.42, 0, -0.32], color: BRASS, metallic: 0.88, roughness: 0.22 },
        { type: 'octa', r: 0.24, scale: [0.85, 1.6, 0.85], pos: [0, 1.26, 0], color: [1.0, 0.74, 0.24], emissive: [1.75, 1.05, 0.28] },
      ];
    case 'prop_frost_pine':
      return [
        { type: 'cyl', rt: 0.30, rb: 0.36, h: 0.28, segs: 7, pos: [0, 0.14, 0], color: STONE, roughness: 0.86 },
        { type: 'cyl', rt: 0.22, rb: 0.28, h: 0.26, segs: 7, pos: [0.01, 0.38, 0], color: [0.58, 0.56, 0.52], roughness: 0.84 },
        { type: 'torus', R: 0.22, r: 0.024, pos: [0, 0.50, 0], rot: [Math.PI * 0.5, 0, 0], color: BRASS, metallic: 0.86, roughness: 0.24 },
        { type: 'cyl', rt: 0.14, rb: 0.21, h: 0.30, segs: 6, pos: [-0.01, 0.66, 0], color: STONE, roughness: 0.86 },
        { type: 'cone', r: 0.13, h: 0.24, segs: 5, pos: [0.01, 0.92, 0], color: [0.62, 0.60, 0.55], roughness: 0.84 },
      ];
    case 'prop_glacier_rock':
      return [
        { type: 'cyl', rt: 0.38, rb: 0.44, h: 0.14, segs: 7, pos: [0, 0.07, 0], color: BASALT, roughness: 0.84 },
        { type: 'cyl', rt: 0.16, rb: 0.25, h: 0.72, segs: 6, pos: [-0.08, 0.42, 0.04], rot: [0.1, 0, 0.12], color: [0.30, 0.29, 0.35], roughness: 0.78 },
        { type: 'cyl', rt: 0.12, rb: 0.20, h: 0.52, segs: 6, pos: [0.18, 0.32, -0.08], rot: [-0.14, 0, -0.18], color: [0.36, 0.34, 0.40], roughness: 0.76 },
        { type: 'box', sx: 0.08, sy: 0.44, sz: 0.08, pos: [0.06, 0.32, -0.10], color: [1.0, 0.50, 0.14], emissive: [1.55, 0.58, 0.14] },
      ];
    case 'creep_wolf':
      return [
        { type: 'box', sx: 0.50, sy: 0.20, sz: 0.22, pos: [0, 0.26, 0], color: [0.28, 0.23, 0.21], roughness: 0.84 },
        { type: 'box', sx: 0.10, sy: 0.24, sz: 0.08, pos: [0.16, 0.12, 0.09], color: [0.22, 0.18, 0.17], roughness: 0.86 },
        { type: 'box', sx: 0.10, sy: 0.24, sz: 0.08, pos: [0.16, 0.12, -0.09], color: [0.22, 0.18, 0.17], roughness: 0.86 },
        { type: 'box', sx: 0.10, sy: 0.24, sz: 0.08, pos: [-0.18, 0.12, 0.09], color: [0.22, 0.18, 0.17], roughness: 0.86 },
        { type: 'box', sx: 0.10, sy: 0.24, sz: 0.08, pos: [-0.18, 0.12, -0.09], color: [0.22, 0.18, 0.17], roughness: 0.86 },
        { type: 'cone', r: 0.11, h: 0.26, segs: 6, pos: [0.34, 0.34, 0], rot: [0, 0, -Math.PI * 0.5], color: [0.32, 0.26, 0.23], roughness: 0.80 },
        { type: 'sphere', r: 0.032, pos: [0.30, 0.40, 0.06], color: [1.0, 0.62, 0.16], emissive: [1.4, 0.72, 0.16] },
        { type: 'sphere', r: 0.032, pos: [0.30, 0.40, -0.06], color: [1.0, 0.62, 0.16], emissive: [1.4, 0.72, 0.16] },
      ];
    case 'creep_beetle':
    case 'creep_broodmother': {
      const isMatron = key === 'creep_broodmother';
      const s = isMatron ? 1.38 : 0.96;
      return [
        { type: 'sphere', r: 0.24 * s, scale: [1.22, 0.68, 0.96], pos: [-0.05 * s, 0.22 * s, 0], color: isMatron ? [0.24, 0.19, 0.20] : [0.26, 0.22, 0.22], metallic: 0.56, roughness: 0.38 },
        { type: 'sphere', r: 0.14 * s, pos: [-0.24 * s, 0.24 * s, 0], color: isMatron ? [0.95, 0.38, 0.14] : [0.98, 0.52, 0.16], emissive: isMatron ? [1.55, 0.50, 0.14] : [1.40, 0.58, 0.14] },
        { type: 'box', sx: 0.08 * s, sy: 0.06 * s, sz: 0.56 * s, pos: [0.06 * s, 0.11 * s, 0], color: IRON, metallic: 0.72, roughness: 0.38 },
        { type: 'box', sx: 0.08 * s, sy: 0.06 * s, sz: 0.56 * s, pos: [-0.14 * s, 0.11 * s, 0], color: IRON, metallic: 0.72, roughness: 0.38 },
      ];
    }
    case 'creep_hawk':
    case 'creep_wyvern':
    case 'creep_seraph': {
      const isSeraph = key === 'creep_seraph';
      const isWyvern = key === 'creep_wyvern';
      const wingCol: readonly [number, number, number] = isSeraph
        ? GLASS
        : isWyvern
          ? [0.46, 0.26, 0.20]
          : [0.30, 0.27, 0.30];
      const glowCol: readonly [number, number, number] = isSeraph ? [0.96, 0.24, 0.62] : [0.95, 0.46, 0.16];
      const glowEm: readonly [number, number, number] = isSeraph ? [1.65, 0.28, 0.96] : [1.45, 0.56, 0.14];
      const span = isSeraph ? 1.56 : isWyvern ? 1.44 : 1.18;
      return [
        { type: 'cone', r: 0.15, h: 0.62, segs: 6, pos: [0.04, 0.32, 0], rot: [0, 0, -Math.PI * 0.5], color: isSeraph ? GLASS : [0.24, 0.22, 0.26], metallic: 0.50, roughness: 0.32 },
        { type: 'box', sx: 0.28, sy: 0.045, sz: span, pos: [0.02, 0.36, 0], color: wingCol, metallic: 0.36, roughness: 0.34 },
        { type: 'box', sx: 0.10, sy: 0.052, sz: span * 1.04, pos: [0.14, 0.37, 0], color: glowCol, emissive: glowEm },
        { type: 'sphere', r: 0.12, pos: [0.10, 0.34, 0], color: glowCol, emissive: glowEm },
      ];
    }
    case 'creep_overlord':
      return [
        { type: 'box', sx: 0.52, sy: 0.30, sz: 0.72, pos: [0, 0.15, 0], color: IRON, metallic: 0.82, roughness: 0.32 },
        { type: 'cyl', rt: 0.46, rb: 0.42, h: 0.78, segs: 8, pos: [0, 0.68, 0], color: BASALT, metallic: 0.58, roughness: 0.38 },
        { type: 'octa', r: 0.22, pos: [0.34, 0.72, 0], color: [0.98, 0.28, 0.56], emissive: [1.85, 0.34, 0.92] },
        { type: 'cone', r: 0.24, h: 0.62, segs: 6, pos: [0, 1.18, 0.52], rot: [0.42, 0, 0], color: IRON, metallic: 0.84, roughness: 0.30 },
        { type: 'cone', r: 0.24, h: 0.62, segs: 6, pos: [0, 1.18, -0.52], rot: [-0.42, 0, 0], color: IRON, metallic: 0.84, roughness: 0.30 },
        { type: 'cone', r: 0.26, h: 0.34, segs: 6, pos: [0.06, 1.44, 0], color: BRASS, metallic: 0.90, roughness: 0.18 },
        { type: 'torus', R: 0.38, r: 0.032, pos: [-0.20, 1.44, 0], rot: [0, Math.PI * 0.5, 0], color: BRASS, metallic: 0.90, roughness: 0.18, emissive: [1.20, 0.78, 0.20] },
      ];
    default: {
      const cfg: FallbackCreepConfig = FALLBACK_CREEP_CFG[key] || {
        s: 0.9,
        body: STONE,
        em: [1.0, 0.5, 0.15],
        head: BONE,
        tall: 0.9,
      };
      const fy = cfg.floatY || 0;
      const parts: PartSpec[] = [
        { type: 'cyl', rt: 0.22 * cfg.s, rb: 0.28 * cfg.s, h: cfg.tall * 0.68, segs: 8, pos: [0, fy + cfg.tall * 0.34, 0], color: cfg.body, metallic: 0.38, roughness: 0.56 },
        { type: 'sphere', r: 0.16 * cfg.s, pos: [0.04, fy + cfg.tall * 0.78, 0], color: cfg.head, roughness: 0.52 },
        {
          type: 'octa',
          r: 0.11 * cfg.s,
          pos: [0.22 * cfg.s, fy + cfg.tall * 0.52, 0],
          color: [Math.min(1, cfg.em[0]), Math.min(1, cfg.em[1]), Math.min(1, cfg.em[2])],
          emissive: cfg.em,
        },
      ];
      if (cfg.shield) {
        parts.push({ type: 'box', sx: 0.10, sy: 0.62, sz: 0.50, pos: [0.28, 0.36, 0], color: IRON, metallic: 0.84, roughness: 0.30 });
      }
      return parts;
    }
  }
}

/**
 * Synchronously (0ms) creates recognizable multi-part Three.js geometries for all 28 `ALL_MODEL_KEYS`
 * so towers and enemies render immediately on slow 5G while GLBs stream in.
 */
export function buildFallbackModelLibraryThree(): FallbackModelLibraryResult {
  const library = new Map<string, ThreeModelEntry>();
  let totalTriangles = 0;

  for (const key of ALL_MODEL_KEYS) {
    const built = mergeThreePartSpecs(fallbackPartsForKey(key));
    const entry: ThreeModelEntry = {
      key,
      geometry: built.geometry,
      outlineGeometry: buildOutlineGeometry(built.geometry, 0.026),
      triangleCount: built.triangleCount,
      bounds: built.bounds,
      isFallback: true,
    };
    attachTowerSplit(entry, key);
    library.set(key, entry);
    totalTriangles += built.triangleCount;
  }

  return {
    library,
    count: library.size,
    totalTriangles,
  };
}

/**
 * Reusable geometric visual-evolution & vertical crosspath capstone attachments:
 *   - `tier2Collar`, `tier3Crown`, `branchSpire`, `chimeraHalo`
 *   - `pathACapstone`, `pathBCapstone`, `pathCCapstone`
 */
export function buildEvolutionAttachmentsThree(): EvolutionAttachments {
  const tier2Collar = mergeThreePartSpecs([
    { type: 'torus', R: 0.43, r: 0.032, tubularSegs: 8, radialSegs: 16, pos: [0, 0.14, 0], rot: [Math.PI * 0.5, 0, 0], color: BRASS, metallic: 0.88, roughness: 0.24 },
    { type: 'box', sx: 0.08, sy: 0.09, sz: 0.08, pos: [0.44, 0.14, 0], color: BRASS, metallic: 0.90, roughness: 0.20, emissive: [0.65, 0.42, 0.10] },
    { type: 'box', sx: 0.08, sy: 0.09, sz: 0.08, pos: [-0.44, 0.14, 0], color: BRASS, metallic: 0.90, roughness: 0.20, emissive: [0.65, 0.42, 0.10] },
    { type: 'box', sx: 0.08, sy: 0.09, sz: 0.08, pos: [0, 0.14, 0.44], color: BRASS, metallic: 0.90, roughness: 0.20, emissive: [0.65, 0.42, 0.10] },
    { type: 'box', sx: 0.08, sy: 0.09, sz: 0.08, pos: [0, 0.14, -0.44], color: BRASS, metallic: 0.90, roughness: 0.20, emissive: [0.65, 0.42, 0.10] },
  ]).geometry;

  const tier3Crown = mergeThreePartSpecs([
    { type: 'torus', R: 0.40, r: 0.026, tubularSegs: 8, radialSegs: 20, pos: [0, 0.22, 0], rot: [Math.PI * 0.5, 0, 0], color: [0.96, 0.76, 0.28], metallic: 0.92, roughness: 0.16, emissive: [1.15, 0.76, 0.18] },
    { type: 'cone', r: 0.055, h: 0.20, segs: 5, pos: [0.40, 0.30, 0], color: [1.0, 0.80, 0.32], metallic: 0.90, roughness: 0.16, emissive: [1.25, 0.82, 0.20] },
    { type: 'cone', r: 0.055, h: 0.20, segs: 5, pos: [-0.40, 0.30, 0], color: [1.0, 0.80, 0.32], metallic: 0.90, roughness: 0.16, emissive: [1.25, 0.82, 0.20] },
    { type: 'cone', r: 0.055, h: 0.20, segs: 5, pos: [0, 0.30, 0.40], color: [1.0, 0.80, 0.32], metallic: 0.90, roughness: 0.16, emissive: [1.25, 0.82, 0.20] },
    { type: 'cone', r: 0.055, h: 0.20, segs: 5, pos: [0, 0.30, -0.40], color: [1.0, 0.80, 0.32], metallic: 0.90, roughness: 0.16, emissive: [1.25, 0.82, 0.20] },
  ]).geometry;

  const branchSpire = mergeThreePartSpecs([
    { type: 'octa', r: 0.11, scale: [0.65, 2.2, 0.65], pos: [0, 1.05, 0.36], rot: [0.35, 0, 0], color: [0.38, 0.95, 0.98], metallic: 0.24, roughness: 0.10, emissive: [0.42, 1.50, 1.65] },
    { type: 'octa', r: 0.11, scale: [0.65, 2.2, 0.65], pos: [0, 1.05, -0.36], rot: [-0.35, 0, 0], color: [0.38, 0.95, 0.98], metallic: 0.24, roughness: 0.10, emissive: [0.42, 1.50, 1.65] },
  ]).geometry;

  const chimeraHalo = mergeThreePartSpecs([
    { type: 'torus', R: 0.56, r: 0.028, tubularSegs: 8, radialSegs: 24, pos: [0, 1.28, 0], rot: [0.42, 0, 0.22], color: [1.0, 0.68, 0.24], metallic: 0.88, roughness: 0.18, emissive: [1.55, 0.82, 0.22] },
    { type: 'torus', R: 0.44, r: 0.020, tubularSegs: 8, radialSegs: 20, pos: [0, 1.28, 0], rot: [-0.52, 0.35, -0.18], color: [0.98, 0.28, 0.62], metallic: 0.50, roughness: 0.14, emissive: [1.60, 0.28, 0.96] },
    { type: 'octa', r: 0.095, scale: [0.75, 1.65, 0.75], pos: [0.56, 1.32, 0], color: [0.98, 0.72, 0.28], emissive: [1.75, 0.96, 0.28] },
    { type: 'octa', r: 0.095, scale: [0.75, 1.65, 0.75], pos: [-0.56, 1.32, 0], color: [0.98, 0.28, 0.64], emissive: [1.65, 0.30, 0.98] },
    { type: 'octa', r: 0.095, scale: [0.75, 1.65, 0.75], pos: [0, 1.32, 0.56], color: [0.34, 0.96, 0.98], emissive: [0.36, 1.55, 1.75] },
    { type: 'octa', r: 0.095, scale: [0.75, 1.65, 0.75], pos: [0, 1.32, -0.56], color: [0.34, 0.96, 0.98], emissive: [0.36, 1.55, 1.75] },
  ]).geometry;

  const pathACapstone = mergeThreePartSpecs([
    { type: 'torus', R: 0.44, r: 0.036, tubularSegs: 8, radialSegs: 18, pos: [0, 0.24, 0], rot: [Math.PI * 0.5, 0, 0], color: IRON, metallic: 0.86, roughness: 0.26 },
    { type: 'cone', r: 0.075, h: 0.30, segs: 5, pos: [0.44, 0.34, 0], rot: [0, 0, -0.22], color: [1.0, 0.62, 0.16], metallic: 0.86, roughness: 0.18, emissive: [1.55, 0.68, 0.14] },
    { type: 'cone', r: 0.068, h: 0.25, segs: 5, pos: [0.22, 0.32, 0.38], rot: [0.22, 0, -0.10], color: [0.96, 0.72, 0.24], metallic: 0.90, roughness: 0.18, emissive: [1.20, 0.65, 0.16] },
    { type: 'cone', r: 0.068, h: 0.25, segs: 5, pos: [-0.22, 0.32, 0.38], rot: [0.22, 0, 0.10], color: [0.96, 0.72, 0.24], metallic: 0.90, roughness: 0.18, emissive: [1.20, 0.65, 0.16] },
    { type: 'cone', r: 0.072, h: 0.28, segs: 5, pos: [-0.44, 0.33, 0], rot: [0, 0, 0.22], color: [1.0, 0.62, 0.16], metallic: 0.86, roughness: 0.18, emissive: [1.45, 0.62, 0.14] },
    { type: 'cone', r: 0.068, h: 0.25, segs: 5, pos: [-0.22, 0.32, -0.38], rot: [-0.22, 0, 0.10], color: [0.96, 0.72, 0.24], metallic: 0.90, roughness: 0.18, emissive: [1.20, 0.65, 0.16] },
    { type: 'cone', r: 0.068, h: 0.25, segs: 5, pos: [0.22, 0.32, -0.38], rot: [-0.22, 0, -0.10], color: [0.96, 0.72, 0.24], metallic: 0.90, roughness: 0.18, emissive: [1.20, 0.65, 0.16] },
  ]).geometry;

  const pathBCapstone = mergeThreePartSpecs([
    { type: 'torus', R: 0.52, r: 0.022, tubularSegs: 8, radialSegs: 24, pos: [0, 0.92, 0], rot: [0.32, 0.18, -0.24], color: [0.24, 0.92, 0.98], metallic: 0.40, roughness: 0.16, emissive: [0.30, 1.35, 1.65] },
    { type: 'octa', r: 0.125, scale: [0.75, 1.75, 0.42], pos: [0.52, 0.96, 0.08], rot: [0, 0.4, 0.18], color: [0.32, 0.96, 1.0], metallic: 0.22, roughness: 0.08, emissive: [0.38, 1.65, 1.85] },
    { type: 'octa', r: 0.125, scale: [0.75, 1.75, 0.42], pos: [-0.52, 0.88, -0.08], rot: [0, -0.4, -0.18], color: [0.22, 0.94, 0.52], metallic: 0.22, roughness: 0.08, emissive: [0.26, 1.60, 0.68] },
  ]).geometry;

  const pathCCapstone = mergeThreePartSpecs([
    { type: 'cyl', rt: 0.028, rb: 0.068, h: 0.58, segs: 8, pos: [0, 1.44, 0], color: BRASS, metallic: 0.90, roughness: 0.18 },
    { type: 'torus', R: 0.16, r: 0.022, tubularSegs: 8, radialSegs: 16, pos: [0, 1.24, 0], rot: [Math.PI * 0.5, 0, 0], color: [0.92, 0.72, 0.26], metallic: 0.90, roughness: 0.18 },
    { type: 'torus', R: 0.11, r: 0.018, tubularSegs: 8, radialSegs: 16, pos: [0, 1.46, 0], rot: [Math.PI * 0.5, 0, 0], color: [0.92, 0.72, 0.26], metallic: 0.90, roughness: 0.18 },
    { type: 'octa', r: 0.11, scale: [0.75, 1.9, 0.75], pos: [0, 1.78, 0], color: [0.92, 0.52, 1.0], metallic: 0.18, roughness: 0.08, emissive: [1.45, 0.55, 1.85] },
  ]).geometry;

  return {
    tier2Collar,
    tier3Crown,
    branchSpire,
    chimeraHalo,
    pathACapstone,
    pathBCapstone,
    pathCCapstone,
  };
}
