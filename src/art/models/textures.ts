/**
 * Seamless stylized PBR & VFX texture loader for Cairnfall (Three.js r188).
 * Owned by @art-director.
 *
 * Synchronously provides usable placeholder textures (safe in Node/headless with
 * zero DOM dependency), then asynchronously upgrades every slot from PNGs under
 * `assets/textures/` using proper SRGB/linear color spaces, wrapping, and anisotropy.
 */
import * as THREE from 'three';

export type TextureGroupKey = 'flagstone' | 'basalt' | 'ashSnow' | 'magma' | 'metalStone' | 'organicChitin' | 'vfx';

interface TextureSpec {
  readonly group: TextureGroupKey;
  readonly slot: string;
  readonly file: string;
  readonly srgb: boolean;
  readonly wrap: 'repeat' | 'clamp';
  readonly fallback: readonly [number, number, number, number];
}

export interface TextureLoadResult {
  readonly file: string;
  readonly ok: boolean;
}

export interface PbrTextureBundle {
  flagstone: {
    map: THREE.Texture;
    normalMap: THREE.Texture;
    roughnessMap: THREE.Texture;
  };
  basalt: {
    map: THREE.Texture;
    normalMap: THREE.Texture;
  };
  ashSnow: {
    map: THREE.Texture;
    normalMap: THREE.Texture;
  };
  magma: {
    map: THREE.Texture;
    emissiveMap: THREE.Texture;
  };
  metalStone: {
    map: THREE.Texture;
    normalMap: THREE.Texture;
    roughnessMap: THREE.Texture;
  };
  organicChitin: {
    map: THREE.Texture;
    normalMap: THREE.Texture;
    roughnessMap: THREE.Texture;
  };
  vfx: {
    glow: THREE.Texture;
    smoke: THREE.Texture;
    runeRing: THREE.Texture;
    scorch: THREE.Texture;
    pathChevron: THREE.Texture;
  };
  readyPromise: Promise<TextureLoadResult[]>;
}

export interface LoadPbrTexturesOptions {
  anisotropy?: number;
}

const TEXTURE_SPECS: readonly TextureSpec[] = Object.freeze([
  { group: 'flagstone', slot: 'map', file: 'flagstone_albedo.png', srgb: true, wrap: 'repeat', fallback: [158, 152, 142, 255] },
  { group: 'flagstone', slot: 'normalMap', file: 'flagstone_normal.png', srgb: false, wrap: 'repeat', fallback: [128, 128, 255, 255] },
  { group: 'flagstone', slot: 'roughnessMap', file: 'flagstone_rough.png', srgb: false, wrap: 'repeat', fallback: [185, 185, 185, 255] },
  { group: 'basalt', slot: 'map', file: 'basalt_cliff_albedo.png', srgb: true, wrap: 'repeat', fallback: [46, 45, 58, 255] },
  { group: 'basalt', slot: 'normalMap', file: 'basalt_cliff_normal.png', srgb: false, wrap: 'repeat', fallback: [128, 128, 255, 255] },
  { group: 'ashSnow', slot: 'map', file: 'ash_snow_albedo.png', srgb: true, wrap: 'repeat', fallback: [164, 170, 180, 255] },
  { group: 'ashSnow', slot: 'normalMap', file: 'ash_snow_normal.png', srgb: false, wrap: 'repeat', fallback: [128, 128, 255, 255] },
  { group: 'magma', slot: 'map', file: 'magma_albedo.png', srgb: true, wrap: 'repeat', fallback: [32, 20, 26, 255] },
  { group: 'magma', slot: 'emissiveMap', file: 'magma_emissive.png', srgb: true, wrap: 'repeat', fallback: [0, 0, 0, 255] },
  { group: 'metalStone', slot: 'map', file: 'metal_stone_albedo.png', srgb: true, wrap: 'repeat', fallback: [224, 224, 224, 255] },
  { group: 'metalStone', slot: 'normalMap', file: 'metal_stone_normal.png', srgb: false, wrap: 'repeat', fallback: [128, 128, 255, 255] },
  { group: 'metalStone', slot: 'roughnessMap', file: 'metal_stone_rough.png', srgb: false, wrap: 'repeat', fallback: [170, 170, 170, 255] },
  { group: 'organicChitin', slot: 'map', file: 'organic_chitin_albedo.png', srgb: true, wrap: 'repeat', fallback: [224, 220, 214, 255] },
  { group: 'organicChitin', slot: 'normalMap', file: 'organic_chitin_normal.png', srgb: false, wrap: 'repeat', fallback: [128, 128, 255, 255] },
  { group: 'organicChitin', slot: 'roughnessMap', file: 'organic_chitin_rough.png', srgb: false, wrap: 'repeat', fallback: [168, 168, 168, 255] },
  { group: 'vfx', slot: 'glow', file: 'vfx_glow.png', srgb: true, wrap: 'clamp', fallback: [255, 255, 255, 255] },
  { group: 'vfx', slot: 'smoke', file: 'vfx_smoke.png', srgb: true, wrap: 'clamp', fallback: [200, 195, 190, 255] },
  { group: 'vfx', slot: 'runeRing', file: 'vfx_rune_ring.png', srgb: true, wrap: 'clamp', fallback: [255, 255, 255, 255] },
  { group: 'vfx', slot: 'scorch', file: 'vfx_decal_scorch.png', srgb: true, wrap: 'clamp', fallback: [28, 24, 24, 220] },
  { group: 'vfx', slot: 'pathChevron', file: 'vfx_path_chevron.png', srgb: true, wrap: 'repeat', fallback: [255, 255, 255, 200] },
]);

function applyTexParams<T extends THREE.Texture>(tex: T, spec: TextureSpec, anisotropy = 8): T {
  tex.colorSpace = spec.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const wrapMode = spec.wrap === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapS = wrapMode;
  tex.wrapT = wrapMode;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createPlaceholderTexture(spec: TextureSpec, anisotropy: number): THREE.Texture {
  const [r, g, b, a] = spec.fallback;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    // Use HTMLCanvasElement-backed THREE.Texture so swapping tex.image = loadedImage
    // upgrades live bound materials cleanly without DataTexture flag conflicts.
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
      ctx.fillRect(0, 0, 4, 4);
    }
    return applyTexParams(new THREE.Texture(canvas), spec, anisotropy);
  }
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
  const dt = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
  return applyTexParams(dt, spec, anisotropy);
}

/**
 * Loads all stylized PBR terrain/material maps and VFX alpha textures.
 * Safe to invoke in both browser WebGL2 and headless Node environments.
 */
export function loadPbrTextures(
  basePath = 'assets/textures',
  options: LoadPbrTexturesOptions = {},
): PbrTextureBundle {
  const anisotropy = options.anisotropy ?? 8;
  const cleanBase = basePath.replace(/\/+$/, '');

  const make = (group: TextureGroupKey, slot: string): THREE.Texture => {
    const spec = TEXTURE_SPECS.find((s) => s.group === group && s.slot === slot);
    if (!spec) {
      throw new Error(`Unknown texture spec: ${group}.${slot}`);
    }
    return createPlaceholderTexture(spec, anisotropy);
  };

  const bundle: PbrTextureBundle = {
    flagstone: {
      map: make('flagstone', 'map'),
      normalMap: make('flagstone', 'normalMap'),
      roughnessMap: make('flagstone', 'roughnessMap'),
    },
    basalt: {
      map: make('basalt', 'map'),
      normalMap: make('basalt', 'normalMap'),
    },
    ashSnow: {
      map: make('ashSnow', 'map'),
      normalMap: make('ashSnow', 'normalMap'),
    },
    magma: {
      map: make('magma', 'map'),
      emissiveMap: make('magma', 'emissiveMap'),
    },
    metalStone: {
      map: make('metalStone', 'map'),
      normalMap: make('metalStone', 'normalMap'),
      roughnessMap: make('metalStone', 'roughnessMap'),
    },
    organicChitin: {
      map: make('organicChitin', 'map'),
      normalMap: make('organicChitin', 'normalMap'),
      roughnessMap: make('organicChitin', 'roughnessMap'),
    },
    vfx: {
      glow: make('vfx', 'glow'),
      smoke: make('vfx', 'smoke'),
      runeRing: make('vfx', 'runeRing'),
      scorch: make('vfx', 'scorch'),
      pathChevron: make('vfx', 'pathChevron'),
    },
    readyPromise: Promise.resolve([]),
  };

  const canLoadDom = typeof Image !== 'undefined' && typeof document !== 'undefined';
  if (!canLoadDom) {
    return bundle;
  }

  const loader = new THREE.TextureLoader();
  const groups = bundle as unknown as Record<TextureGroupKey, Record<string, THREE.Texture>>;

  const tasks = TEXTURE_SPECS.map(
    (spec) =>
      new Promise<TextureLoadResult>((resolve) => {
        const url = `${cleanBase}/${spec.file}`;
        loader.load(
          url,
          (loaded) => {
            const target = groups[spec.group][spec.slot];
            if (target && !(target as THREE.DataTexture).isDataTexture && loaded.image) {
              target.image = loaded.image;
              applyTexParams(target, spec, anisotropy);
              loaded.dispose();
            } else {
              applyTexParams(loaded, spec, anisotropy);
              groups[spec.group][spec.slot] = loaded;
            }
            resolve({ file: spec.file, ok: true });
          },
          undefined,
          () => {
            resolve({ file: spec.file, ok: false });
          },
        );
      }),
  );

  bundle.readyPromise = Promise.all(tasks);
  return bundle;
}
