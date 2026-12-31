import * as THREE from 'three';
import { PerlinNoise } from './noise';

export type TimeOfDay = 'sunrise' | 'golden' | 'dusk' | 'night';

export interface PBRTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  dispose: () => void;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Converts a scalar heightfield (0..1) into a tangent-space normal map via Sobel gradients.
 */
function buildNormalFromHeight(
  height: Float32Array,
  size: number,
  strength: number,
): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const i = (y * size + x) * 4;
      out[i] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      out[i + 1] = clampByte((-dy * invLen * 0.5 + 0.5) * 255);
      out[i + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

function finalizeDataTexture(
  data: Uint8Array,
  size: number,
  renderer: THREE.WebGLRenderer,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a true procedural HDR equirectangular environment map using FloatType
 * high-dynamic-range radiance data processed through PMREMGenerator (zero 404s).
 */
export function createProceduralHDRI(
  renderer: THREE.WebGLRenderer,
  variant: 'duskCity' | 'auctionHall' | TimeOfDay,
): THREE.Texture {
  const width = 256;
  const height = 128;
  const data = new Float32Array(width * height * 4);
  const noise = new PerlinNoise(variant === 'auctionHall' ? 709 : 401);

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const theta = (1 - v) * Math.PI;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const phi = u * Math.PI * 2;
      const dx = sinTheta * Math.cos(phi);
      const dy = cosTheta;
      const dz = sinTheta * Math.sin(phi);

      let r = 0.04;
      let g = 0.05;
      let b = 0.08;

      if (variant === 'auctionHall') {
        // Lumen-inspired soft luxury indoor Auction Hall HDRI
        r = 0.055;
        g = 0.068;
        b = 0.108;

        // Wide overhead diffused champagne softbox ring
        const ringBand = Math.exp(-Math.pow((dy - 0.62) * 10, 2));
        r += ringBand * 5.8;
        g += ringBand * 4.8;
        b += ringBand * 3.1;

        // Warm stage hero key light panel
        const stageDot = Math.max(0, dx * 0.12 + dy * 0.72 + dz * -0.68);
        const stageSpec = Math.pow(stageDot, 20);
        r += stageSpec * 7.8;
        g += stageSpec * 6.4;
        b += stageSpec * 4.2;

        // Cool soft daylight-blue side bounce panels
        const sideDot = Math.abs(dx) * Math.max(0, 1 - Math.abs(dy - 0.25) * 3.0);
        r += sideDot * 0.55;
        g += sideDot * 0.92;
        b += sideDot * 1.85;

        // Architectural perimeter cove uplights
        const cove = Math.exp(-Math.pow((dy - 0.05) * 13, 2));
        const coveNoise = 0.68 + 0.32 * noise.noise2D(u * 16, 2.3);
        r += cove * coveNoise * 1.9;
        g += cove * coveNoise * 1.4;
        b += cove * coveNoise * 0.76;
      } else {
        const up = Math.max(0, dy);
        const mode: TimeOfDay = variant === 'duskCity' ? 'golden' : variant;
        const p =
          mode === 'sunrise'
            ? { hr: 0.75, hg: 0.45, hb: 0.34, zr: 0.16, zg: 0.3, zb: 0.58, sunX: 0.62, sunY: 0.22, sunZ: -0.75, sr: 12.0, sg: 9.0, sb: 5.5 }
            : mode === 'golden'
              ? { hr: 0.85, hg: 0.46, hb: 0.22, zr: 0.08, zg: 0.18, zb: 0.42, sunX: 0.58, sunY: 0.16, sunZ: -0.8, sr: 14.0, sg: 9.6, sb: 4.8 }
              : mode === 'dusk'
                ? { hr: 0.42, hg: 0.22, hb: 0.28, zr: 0.03, zg: 0.06, zb: 0.18, sunX: 0.52, sunY: 0.08, sunZ: -0.85, sr: 7.5, sg: 4.2, sb: 2.8 }
                : { hr: 0.06, hg: 0.1, hb: 0.22, zr: 0.015, zg: 0.025, zb: 0.065, sunX: -0.45, sunY: 0.38, sunZ: -0.8, sr: 3.4, sg: 4.1, sb: 5.6 };

        r = THREE.MathUtils.lerp(p.hr, p.zr, Math.pow(up, 0.5));
        g = THREE.MathUtils.lerp(p.hg, p.zg, Math.pow(up, 0.46));
        b = THREE.MathUtils.lerp(p.hb, p.zb, Math.pow(up, 0.42));

        // Soft drifting clouds catching warm/cool sky bounce
        const cloud = noise.fbm2D(u * 8, v * 5, 3);
        if (dy > 0.03) {
          const cMask = Math.max(0, cloud - 0.46) * 1.9 * Math.min(1, dy * 3.5);
          r += cMask * p.hr * 0.85;
          g += cMask * p.hg * 0.85;
          b += cMask * p.hb * 0.85;
        }

        // Solar / Lunar specular disc
        const sunDirDot = dx * p.sunX + dy * p.sunY + dz * p.sunZ;
        if (sunDirDot > 0) {
          const glow = Math.pow(sunDirDot, 10);
          const disc = Math.pow(sunDirDot, 160);
          r += glow * (p.sr * 0.24) + disc * p.sr;
          g += glow * (p.sg * 0.24) + disc * p.sg;
          b += glow * (p.sb * 0.24) + disc * p.sb;
        }

        // Horizon city glow ring
        const horizonBand = Math.exp(-Math.pow((dy - 0.02) * 14, 2));
        const citySpark = Math.max(0, noise.noise2D(u * 38, 1.7) - 0.6) * 2.5;
        r += horizonBand * (0.42 + citySpark * 1.8);
        g += horizonBand * (0.31 + citySpark * 1.3);
        b += horizonBand * (0.28 + citySpark * 0.95);

        if (dy < 0) {
          const gFactor = Math.min(1, -dy * 2.2);
          r *= 1 - gFactor * 0.72;
          g *= 1 - gFactor * 0.72;
          b *= 1 - gFactor * 0.66;
        }
      }

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }

  const hdrTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
  hdrTex.magFilter = THREE.LinearFilter;
  hdrTex.minFilter = THREE.LinearFilter;
  hdrTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envMap = pmrem.fromEquirectangular(hdrTex).texture;
  hdrTex.dispose();
  pmrem.dispose();
  return envMap;
}

/** Veined dark obsidian marble with fine champagne-gold mineral veins (512px micro-detail) */
export function createMarblePBR(
  renderer: THREE.WebGLRenderer,
  repeatX = 3,
  repeatY = 3,
): PBRTextureSet {
  const size = 512;
  const noise = new PerlinNoise(112);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const warp = noise.fbm2D(u * 5, v * 5, 4);
      const veinField = Math.abs(Math.sin((u * 4 + v * 3 + warp * 2.8) * Math.PI));
      const goldVein = Math.pow(Math.max(0, 1 - veinField * 5.2), 2.8);
      const softVein = Math.pow(Math.max(0, 1 - veinField * 2.4), 1.6);

      // Subtle marble slab grid joints
      const tx = (u * 4) % 1;
      const ty = (v * 4) % 1;
      const seam = tx < 0.015 || ty < 0.015 ? 1 : 0;

      const hVal = seam ? 0.15 : 0.6 + softVein * 0.2 - goldVein * 0.1;
      height[idx] = hVal;

      const baseR = 16 + softVein * 14 + goldVein * 165;
      const baseG = 21 + softVein * 16 + goldVein * 132;
      const baseB = 34 + softVein * 22 + goldVein * 68;

      albedo[p4] = clampByte(seam ? 8 : baseR);
      albedo[p4 + 1] = clampByte(seam ? 10 : baseG);
      albedo[p4 + 2] = clampByte(seam ? 15 : baseB);
      albedo[p4 + 3] = 255;

      // Roughness: polished obsidian low roughness (0.14), veins slightly rougher, seams matte
      const rVal = seam ? 210 : clampByte((0.14 + warp * 0.12 + goldVein * 0.18) * 255);
      rough[p4] = rVal;
      rough[p4 + 1] = rVal;
      rough[p4 + 2] = rVal;
      rough[p4 + 3] = 255;

      const aoVal = seam ? 120 : clampByte((0.88 + warp * 0.12) * 255);
      ao[p4] = aoVal;
      ao[p4 + 1] = aoVal;
      ao[p4 + 2] = aoVal;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 1.8);
  const map = finalizeDataTexture(albedo, size, renderer, true, repeatX, repeatY);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, repeatX, repeatY);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, repeatX, repeatY);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Rich dark walnut acoustic wood ribs PBR set */
export function createWoodPBR(
  renderer: THREE.WebGLRenderer,
  repeatX = 1,
  repeatY = 2,
): PBRTextureSet {
  const size = 512;
  const noise = new PerlinNoise(303);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const grain = Math.sin((u * 26 + noise.fbm2D(u * 4, v * 12, 3) * 2.5) * Math.PI) * 0.5 + 0.5;
      const slatGroove = (u * 10) % 1 < 0.08 ? 1 : 0;

      height[idx] = slatGroove ? 0.15 : 0.45 + grain * 0.4;

      albedo[p4] = clampByte(slatGroove ? 18 : 42 + grain * 36);
      albedo[p4 + 1] = clampByte(slatGroove ? 11 : 24 + grain * 21);
      albedo[p4 + 2] = clampByte(slatGroove ? 8 : 16 + grain * 13);
      albedo[p4 + 3] = 255;

      const rVal = slatGroove ? 225 : clampByte((0.42 + (1 - grain) * 0.24) * 255);
      rough[p4] = rVal;
      rough[p4 + 1] = rVal;
      rough[p4 + 2] = rVal;
      rough[p4 + 3] = 255;

      const aoVal = slatGroove ? 110 : 235;
      ao[p4] = aoVal;
      ao[p4 + 1] = aoVal;
      ao[p4 + 2] = aoVal;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.5);
  const map = finalizeDataTexture(albedo, size, renderer, true, repeatX, repeatY);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, repeatX, repeatY);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, repeatX, repeatY);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Wet city asphalt road with lane markings, aggregate bump, and Perlin puddle roughness */
export function createAsphaltPBR(
  renderer: THREE.WebGLRenderer,
  repeatX = 1,
  repeatY = 3,
): PBRTextureSet {
  const size = 512;
  const noise = new PerlinNoise(515);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const grit = noise.noise2D(u * 48, v * 48);
      const puddleNoise = noise.fbm2D(u * 5.5, v * 5.5, 4);
      const puddle = THREE.MathUtils.smoothstep(puddleNoise, 0.52, 0.66);

      // Painted edge lines & amber double center dash
      const isEdgeLine = u > 0.045 && u < 0.065 || u > 0.935 && u < 0.955;
      const dashOn = (v * 4) % 1 < 0.55;
      const isCenterAmber = dashOn && ((u > 0.478 && u < 0.492) || (u > 0.508 && u < 0.522));

      height[idx] = THREE.MathUtils.lerp(0.35 + grit * 0.45, 0.52, puddle);

      let r = 20 + grit * 14;
      let g = 23 + grit * 15;
      let b = 29 + grit * 17;
      // Wet puddles darken albedo slightly
      r *= 1 - puddle * 0.38;
      g *= 1 - puddle * 0.36;
      b *= 1 - puddle * 0.3;

      if (isEdgeLine) {
        r = 212;
        g = 218;
        b = 228;
      } else if (isCenterAmber) {
        r = 218;
        g = 174;
        b = 58;
      }

      albedo[p4] = clampByte(r);
      albedo[p4 + 1] = clampByte(g);
      albedo[p4 + 2] = clampByte(b);
      albedo[p4 + 3] = 255;

      // Puddles are mirror-slick (0.08 roughness), dry asphalt is coarse (0.72)
      const rVal = clampByte(THREE.MathUtils.lerp(0.72 + grit * 0.14, 0.07, puddle) * 255);
      rough[p4] = rVal;
      rough[p4 + 1] = rVal;
      rough[p4 + 2] = rVal;
      rough[p4 + 3] = 255;

      const edgeWear = Math.abs(u - 0.5) * 2;
      const aoVal = clampByte((0.92 - edgeWear * 0.18 + grit * 0.06) * 255);
      ao[p4] = aoVal;
      ao[p4 + 1] = aoVal;
      ao[p4 + 2] = aoVal;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.2);
  const map = finalizeDataTexture(albedo, size, renderer, true, repeatX, repeatY);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, repeatX, repeatY);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, repeatX, repeatY);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Woven plush dark navy luxury carpet PBR set */
export function createCarpetPBR(
  renderer: THREE.WebGLRenderer,
  repeatX = 12,
  repeatY = 12,
): PBRTextureSet {
  const size = 128;
  const noise = new PerlinNoise(888);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p4 = idx * 4;
      const weave = ((x + y) % 4 < 2 ? 0.65 : 0.35) * 0.6 + noise.noise2D(x * 0.18, y * 0.18) * 0.4;
      height[idx] = weave;

      albedo[p4] = clampByte(11 + weave * 10);
      albedo[p4 + 1] = clampByte(16 + weave * 14);
      albedo[p4 + 2] = clampByte(30 + weave * 18);
      albedo[p4 + 3] = 255;

      const rv = clampByte((0.84 + weave * 0.12) * 255);
      rough[p4] = rv;
      rough[p4 + 1] = rv;
      rough[p4 + 2] = rv;
      rough[p4 + 3] = 255;

      const av = clampByte((0.72 + weave * 0.28) * 255);
      ao[p4] = av;
      ao[p4 + 1] = av;
      ao[p4 + 2] = av;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 1.5);
  const map = finalizeDataTexture(albedo, size, renderer, true, repeatX, repeatY);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, repeatX, repeatY);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, repeatX, repeatY);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Anisotropic brushed champagne brass PBR maps */
export function createBrushedBrassPBR(renderer: THREE.WebGLRenderer): PBRTextureSet {
  const size = 256;
  const noise = new PerlinNoise(444);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const streakBase = noise.noise2D(0.5, y * 0.32);
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p4 = idx * 4;
      const brush = streakBase * 0.72 + noise.noise2D(x * 0.08, y * 0.45) * 0.28;
      height[idx] = brush;

      albedo[p4] = clampByte(198 + brush * 34);
      albedo[p4 + 1] = clampByte(162 + brush * 28);
      albedo[p4 + 2] = clampByte(56 + brush * 22);
      albedo[p4 + 3] = 255;

      const rv = clampByte((0.18 + brush * 0.16) * 255);
      rough[p4] = rv;
      rough[p4 + 1] = rv;
      rough[p4 + 2] = rv;
      rough[p4 + 3] = 255;

      ao[p4] = 240;
      ao[p4 + 1] = 240;
      ao[p4 + 2] = 240;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 1.1);
  const map = finalizeDataTexture(albedo, size, renderer, true, 1, 1);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, 1, 1);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, 1, 1);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, 1, 1);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Procedural RGB splat mask driven by Perlin fBM for GLSL multi-layer blending */
export function createSplatMaskTexture(
  renderer: THREE.WebGLRenderer,
  seed: number,
  size = 256,
): THREE.DataTexture {
  const noise = new PerlinNoise(seed);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = noise.fbm2D(u * 4.5, v * 4.5, 4);
      const n2 = noise.ridged2D(u * 6.0 + 3.1, v * 6.0 + 1.7, 3);
      const idx = (y * size + x) * 4;
      data[idx] = clampByte(THREE.MathUtils.smoothstep(n1, 0.38, 0.65) * 255); // Layer B weight
      data[idx + 1] = clampByte(THREE.MathUtils.smoothstep(n2, 0.42, 0.72) * 255); // Layer C weight
      data[idx + 2] = clampByte(noise.noise2D(u * 12, v * 12) * 255); // Micro roughness modulator
      data[idx + 3] = 255;
    }
  }
  return finalizeDataTexture(data, size, renderer, false, 1, 1);
}

/** Soft elliptical contact shadow texture to ground vehicles firmly on wet asphalt */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);
  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(1.0, 2.05);
  const grad = ctx.createRadialGradient(0, 0, 22, 0, 0, 118);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Realistic mowed stadium grass turf PBR set with stripes, blade grain, dew sheen & AO */
export function createTurfPBR(
  renderer: THREE.WebGLRenderer,
  repeatX = 4,
  repeatY = 4,
): PBRTextureSet {
  const size = 512;
  const noise = new PerlinNoise(617);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  const stripes = 8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const stripe = Math.floor(u * stripes) % 2 === 0;
      const blade = noise.noise2D(u * 96, v * 96);
      const clump = noise.fbm2D(u * 10, v * 10, 3);
      const h = blade * 0.55 + clump * 0.45;
      height[idx] = h;

      const stripeMul = stripe ? 1.0 : 1.18;
      const r = (22 + clump * 16 + blade * 10) * stripeMul;
      const g = (84 + clump * 28 + blade * 22) * stripeMul;
      const b = (28 + clump * 12 + blade * 8) * stripeMul;

      albedo[p4] = clampByte(r);
      albedo[p4 + 1] = clampByte(g);
      albedo[p4 + 2] = clampByte(b);
      albedo[p4 + 3] = 255;

      // Dew patches make grass catch specular floodlight sheen at grazing angles
      const dew = THREE.MathUtils.smoothstep(clump, 0.52, 0.78);
      const rv = clampByte(THREE.MathUtils.lerp(0.82 - blade * 0.08, 0.46, dew) * 255);
      rough[p4] = rv;
      rough[p4 + 1] = rv;
      rough[p4 + 2] = rv;
      rough[p4 + 3] = 255;

      const av = clampByte((0.72 + h * 0.28) * 255);
      ao[p4] = av;
      ao[p4 + 1] = av;
      ao[p4 + 2] = av;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.4);
  const map = finalizeDataTexture(albedo, size, renderer, true, repeatX, repeatY);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, repeatX, repeatY);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, repeatX, repeatY);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Rolled dry clay cricket pitch PBR with crease wear patches, micro-cracks & footmarks */
export function createPitchClayPBR(renderer: THREE.WebGLRenderer): PBRTextureSet {
  const size = 512;
  const noise = new PerlinNoise(919);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const fine = noise.noise2D(u * 64, v * 64);
      const patch = noise.fbm2D(u * 6, v * 12, 4);
      const cracks = Math.pow(Math.max(0, 1 - Math.abs(noise.ridged2D(u * 9, v * 14, 3) - 0.5) * 9), 2);
      const edgeGrass = THREE.MathUtils.smoothstep(Math.abs(u - 0.5) * 2, 0.78, 1.0);
      // Good-length wear patches near both ends
      const wearDistA = Math.hypot((u - 0.5) * 1.4, (v - 0.16) * 3.0);
      const wearDistB = Math.hypot((u - 0.5) * 1.4, (v - 0.84) * 3.0);
      const wear = Math.max(
        Math.max(0, 1 - wearDistA * 2.4),
        Math.max(0, 1 - wearDistB * 2.4),
      );

      height[idx] = 0.55 + fine * 0.25 - cracks * 0.35 - wear * 0.18;

      let r = 186 + (patch - 0.5) * 38 + fine * 14 - wear * 32 - cracks * 42;
      let g = 158 + (patch - 0.5) * 34 + fine * 12 - wear * 30 - cracks * 38;
      let b = 114 + (patch - 0.5) * 26 + fine * 8 - wear * 24 - cracks * 30;

      // Subtle grass blend right on pitch borders
      r = THREE.MathUtils.lerp(r, 56, edgeGrass * 0.55);
      g = THREE.MathUtils.lerp(g, 118, edgeGrass * 0.55);
      b = THREE.MathUtils.lerp(b, 48, edgeGrass * 0.55);

      albedo[p4] = clampByte(r);
      albedo[p4 + 1] = clampByte(g);
      albedo[p4 + 2] = clampByte(b);
      albedo[p4 + 3] = 255;

      const rv = clampByte((0.86 + cracks * 0.12 - wear * 0.08) * 255);
      rough[p4] = rv;
      rough[p4 + 1] = rv;
      rough[p4 + 2] = rv;
      rough[p4 + 3] = 255;

      const av = clampByte((0.92 - cracks * 0.38 - wear * 0.16) * 255);
      ao[p4] = av;
      ao[p4 + 1] = av;
      ao[p4 + 2] = av;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 2.8);
  const map = finalizeDataTexture(albedo, size, renderer, true, 1, 1);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, 1, 1);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, 1, 1);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, 1, 1);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

/** Ribbed architectural stadium concrete tier PBR set with seat rows & aisles */
export function createConcreteBowlPBR(
  renderer: THREE.WebGLRenderer,
  repeatX = 12,
  repeatY = 1,
): PBRTextureSet {
  const size = 256;
  const noise = new PerlinNoise(331);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const row = (v * 10) % 1;
      const stepShadow = row < 0.22 ? 0 : 1;
      const isAisle = Math.abs(u - 0.5) < 0.06;
      const grit = noise.noise2D(u * 36, v * 36);

      height[idx] = stepShadow ? 0.68 + grit * 0.14 : 0.22;

      const base = isAisle ? 32 : stepShadow ? 26 : 12;
      albedo[p4] = clampByte(base + grit * 10 + (isAisle ? 6 : 0));
      albedo[p4 + 1] = clampByte(base + 5 + grit * 10 + (isAisle ? 6 : 0));
      albedo[p4 + 2] = clampByte(base + 14 + grit * 12 + (isAisle ? 4 : 0));
      albedo[p4 + 3] = 255;

      const rv = clampByte((0.78 + grit * 0.16) * 255);
      rough[p4] = rv;
      rough[p4 + 1] = rv;
      rough[p4 + 2] = rv;
      rough[p4 + 3] = 255;

      const av = clampByte((stepShadow ? 0.9 : 0.42) * 255);
      ao[p4] = av;
      ao[p4 + 1] = av;
      ao[p4 + 2] = av;
      ao[p4 + 3] = 255;
    }
  }

  const normalData = buildNormalFromHeight(height, size, 3.0);
  const map = finalizeDataTexture(albedo, size, renderer, true, repeatX, repeatY);
  const normalMap = finalizeDataTexture(normalData, size, renderer, false, repeatX, repeatY);
  const roughnessMap = finalizeDataTexture(rough, size, renderer, false, repeatX, repeatY);
  const aoMap = finalizeDataTexture(ao, size, renderer, false, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}
