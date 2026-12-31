import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { QualityProfile } from '../game/quality';
import type { TimeOfDay } from './pbrTextures';

/**
 * Custom Soft Cinematic Photorealistic Color Grade + Adaptive Clarity Sharpening +
 * Subtle Edge Depth-of-Field Bokeh Softening + Gentle Vignette.
 * Keeps center focal subject (car, auctioneer, LED boards) razor sharp while
 * giving outer edges soft anamorphic lens falloff.
 */
export const DarkLuxuryColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.18 },
    uDofAmount: { value: 0.35 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.08 },
    uVibrance: { value: 0.14 },
    uVignette: { value: 0.25 },
    uChroma: { value: 0.00035 },
    uShadowTint: { value: new THREE.Color('#13223d') },
    uHighlightTint: { value: new THREE.Color('#fff0d1') },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    uniform float uDofAmount;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVibrance;
    uniform float uVignette;
    uniform float uChroma;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec2 centerVec = vUv - 0.5;
      float dist = length(centerVec);
      float distSq = dot(centerVec, centerVec);
      vec2 texelStep = 1.0 / max(uResolution, vec2(1.0));

      // Subtle edge-only chromatic dispersion (skipped when disabled)
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;
      if (uChroma > 0.00001) {
        vec2 chromaOff = centerVec * uChroma * distSq * 4.0;
        col.r = texture2D(tDiffuse, vUv - chromaOff).r;
        col.b = texture2D(tDiffuse, vUv + chromaOff).b;
      }

      // Fast 4-tap radial Depth-of-Field lens softening outside focal center
      float dofMask = uDofAmount > 0.01 ? smoothstep(0.34, 0.74, dist) * uDofAmount : 0.0;
      if (dofMask > 0.01) {
        vec2 o = texelStep * (1.4 + dofMask * 2.4);
        vec3 dofBlur = (
          texture2D(tDiffuse, vUv + vec2(o.x, o.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(-o.x, o.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(o.x, -o.y)).rgb +
          texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb
        ) * 0.25;
        col = mix(col, dofBlur, dofMask * 0.62);
      }

      // Contrast-Adaptive Sharpening focused on sharp center subject
      float sharpAmt = uSharpness * (1.0 - dofMask * 0.85);
      if (sharpAmt > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texelStep.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texelStep.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texelStep.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texelStep.x, 0.0)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;
        vec3 detail = col - blur;
        float adaptive = sharpAmt / (1.0 + length(detail) * 3.8);
        col = max(vec3(0.0), col + detail * adaptive);
      }

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // Split-toning: soft cool atmospheric shadows + creamy warm champagne highlights
      vec3 splitShadow = mix(vec3(1.0), uShadowTint * 1.9 + 0.48, (1.0 - smoothstep(0.0, 0.46, luma)) * 0.16);
      vec3 splitHigh = mix(vec3(1.0), uHighlightTint * 0.98 + 0.12, smoothstep(0.54, 1.0, luma) * 0.18);
      col *= splitShadow * splitHigh;

      // Natural filmic contrast roll-off
      col = max(vec3(0.0), (col - 0.17) * uContrast + 0.17);

      // Gentle vibrance boost preserving skin/gold accuracy
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float vibAmt = uVibrance * (1.0 - clamp(maxC - minC, 0.0, 1.0));
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, uSaturation + vibAmt);

      // Soft cinema vignette
      float vig = 1.0 - distSq * uVignette * 2.05;
      col *= clamp(vig, 0.58, 1.0);

      gl_FragColor = vec4(max(vec3(0.0), col), texel.a);
    }
  `,
};

export interface PostPipeline {
  render: () => void;
  setSize: (width: number, height: number) => void;
  applyQuality: (profile: QualityProfile) => void;
  dispose: () => void;
}

export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  initialProfile: QualityProfile,
): PostPipeline {
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const pr = renderer.getPixelRatio();
  const w = Math.max(1, size.x);
  const h = Math.max(1, size.y);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, w * 0.35), Math.max(1, h * 0.35)),
    initialProfile.bloomStrength,
    0.66,
    initialProfile.bloomThreshold,
  );
  bloomPass.enabled = initialProfile.bloomEnabled;
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(DarkLuxuryColorGradeShader);
  gradePass.uniforms.uResolution.value.set(w * pr, h * pr);
  gradePass.uniforms.uSharpness.value = initialProfile.sharpness;
  gradePass.uniforms.uDofAmount.value =
    initialProfile.tier === 'ultra' ? 0.42 : initialProfile.tier === 'high' ? 0.28 : 0.0;
  gradePass.uniforms.uChroma.value =
    initialProfile.tier === 'ultra' ? 0.00035 : 0;
  composer.addPass(gradePass);

  composer.addPass(new OutputPass());

  let useComposer = initialProfile.postProcessing;

  return {
    render: () => {
      if (useComposer) composer.render();
      else renderer.render(scene, camera);
    },
    setSize: (width: number, height: number) => {
      const sw = Math.max(1, width);
      const sh = Math.max(1, height);
      const curPr = renderer.getPixelRatio();
      composer.setSize(sw, sh);
      bloomPass.resolution.set(Math.max(1, sw * 0.35), Math.max(1, sh * 0.35));
      gradePass.uniforms.uResolution.value.set(sw * curPr, sh * curPr);
    },
    applyQuality: (profile: QualityProfile) => {
      useComposer = profile.postProcessing;
      bloomPass.enabled = profile.bloomEnabled;
      bloomPass.strength = profile.bloomStrength;
      bloomPass.threshold = profile.bloomThreshold;
      gradePass.uniforms.uSharpness.value = profile.sharpness;
      gradePass.uniforms.uDofAmount.value =
        profile.tier === 'ultra' ? 0.42 : profile.tier === 'high' ? 0.28 : 0.0;
      gradePass.uniforms.uVignette.value = profile.tier === 'ultra' ? 0.28 : 0.24;
      gradePass.uniforms.uChroma.value =
        profile.tier === 'ultra' ? 0.00035 : 0;
    },
    dispose: () => {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}

/**
 * Multi-layer GLSL splat mapping preserving full PBR shadows, fog, and HDRI IBL.
 */
export function applySplatMapping(
  material: THREE.MeshStandardMaterial,
  opts: {
    splatMap: THREE.Texture;
    colorLayerB: string;
    colorLayerC: string;
    roughLayerB: number;
    roughLayerC: number;
    worldScale: number;
  },
) {
  material.customProgramCacheKey = () =>
    `splat_${opts.colorLayerB}_${opts.colorLayerC}_${opts.worldScale}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatMap = { value: opts.splatMap };
    shader.uniforms.uLayerBColor = { value: new THREE.Color(opts.colorLayerB) };
    shader.uniforms.uLayerCColor = { value: new THREE.Color(opts.colorLayerC) };
    shader.uniforms.uLayerBRough = { value: opts.roughLayerB };
    shader.uniforms.uLayerCRough = { value: opts.roughLayerC };
    shader.uniforms.uSplatScale = { value: opts.worldScale };

    shader.vertexShader =
      `varying vec3 vSplatWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vSplatWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );

    shader.fragmentShader =
      `
      uniform sampler2D uSplatMap;
      uniform vec3 uLayerBColor;
      uniform vec3 uLayerCColor;
      uniform float uLayerBRough;
      uniform float uLayerCRough;
      uniform float uSplatScale;
      varying vec3 vSplatWorldPos;
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          vec4 splatW = texture2D(uSplatMap, vSplatWorldPos.xz * uSplatScale);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLayerBColor, splatW.r * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLayerCColor, splatW.g * 0.42);
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          vec4 splatRW = texture2D(uSplatMap, vSplatWorldPos.xz * uSplatScale);
          roughnessFactor = mix(roughnessFactor, uLayerBRough, splatRW.r * 0.72);
          roughnessFactor = mix(roughnessFactor, uLayerCRough, splatRW.g * 0.45);
          roughnessFactor = clamp(roughnessFactor + (splatRW.b - 0.5) * 0.08, 0.04, 1.0);
          `,
        );
  };
}

/**
 * Adds animated raindrop concentric ripple rings and slick puddle darkening directly
 * into a road MeshStandardMaterial via onBeforeCompile (toggleable via uRain).
 */
export function applyWetRainRipples(
  material: THREE.MeshStandardMaterial,
  splatMap: THREE.Texture,
): { uTime: { value: number }; uRain: { value: number } } {
  const uTime = { value: 0 };
  const uRain = { value: 0 };
  material.customProgramCacheKey = () => 'wet_road_splat_rain_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatMap = { value: splatMap };
    shader.uniforms.uTime = uTime;
    shader.uniforms.uRain = uRain;
    shader.uniforms.uLayerBColor = { value: new THREE.Color('#090f1d') };
    shader.uniforms.uLayerCColor = { value: new THREE.Color('#232833') };

    shader.vertexShader =
      `varying vec3 vRoadWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      );

    shader.fragmentShader =
      `
      uniform sampler2D uSplatMap;
      uniform float uTime;
      uniform float uRain;
      uniform vec3 uLayerBColor;
      uniform vec3 uLayerCColor;
      varying vec3 vRoadWorldPos;

      float rippleCell(vec2 p, float t) {
        vec2 cell = floor(p);
        vec2 f = fract(p) - 0.5;
        float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
        float phase = fract(t * 0.9 + h * 6.2831);
        float d = length(f);
        float ring = smoothstep(phase * 0.45 - 0.05, phase * 0.45, d) *
                     (1.0 - smoothstep(phase * 0.45, phase * 0.45 + 0.05, d));
        return ring * (1.0 - phase);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          vec4 spW = texture2D(uSplatMap, vRoadWorldPos.xz * 0.045);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLayerBColor, spW.r * (0.55 + uRain * 0.25));
          diffuseColor.rgb = mix(diffuseColor.rgb, uLayerCColor, spW.g * (0.4 * (1.0 - uRain * 0.5)));
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          vec4 spR = texture2D(uSplatMap, vRoadWorldPos.xz * 0.045);
          float rip = uRain > 0.01 ? (rippleCell(vRoadWorldPos.xz * 1.15, uTime) + rippleCell(vRoadWorldPos.xz * 1.75 + 4.3, uTime * 1.18)) : 0.0;
          float baseWet = mix(roughnessFactor, 0.05, spR.r * (0.72 + uRain * 0.25));
          baseWet = mix(baseWet, 0.14, uRain * 0.55);
          roughnessFactor = clamp(baseWet - rip * uRain * 0.14, 0.03, 1.0);
          `,
        );
  };
  return { uTime, uRain };
}

export interface SkyPalette {
  zenith: string;
  mid: string;
  horizon: string;
  sunColor: string;
  sunDir: [number, number, number];
  starAlpha: number;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
}

export const SKY_PALETTES: Record<TimeOfDay, SkyPalette> = {
  sunrise: {
    zenith: '#1d4478',
    mid: '#6a89b8',
    horizon: '#f5b07d',
    sunColor: '#fff1cc',
    sunDir: [0.62, 0.22, -0.75],
    starAlpha: 0.0,
    fogColor: '#9e8b8e',
    fogDensity: 0.0046,
    hemiSky: '#a8c6f0',
    hemiGround: '#3d302d',
    hemiIntensity: 1.15,
    keyColor: '#ffe0b5',
    keyIntensity: 2.0,
    rimColor: '#9cc4ff',
    rimIntensity: 0.85,
  },
  golden: {
    zenith: '#112a54',
    mid: '#35548a',
    horizon: '#e89554',
    sunColor: '#ffe4b0',
    sunDir: [0.58, 0.16, -0.8],
    starAlpha: 0.05,
    fogColor: '#363b52',
    fogDensity: 0.005,
    hemiSky: '#91b4e8',
    hemiGround: '#2f2424',
    hemiIntensity: 1.05,
    keyColor: '#ffd49e',
    keyIntensity: 1.9,
    rimColor: '#7eb2ff',
    rimIntensity: 0.88,
  },
  dusk: {
    zenith: '#071127',
    mid: '#192f59',
    horizon: '#b86442',
    sunColor: '#ffc999',
    sunDir: [0.52, 0.08, -0.85],
    starAlpha: 0.55,
    fogColor: '#161e34',
    fogDensity: 0.0058,
    hemiSky: '#789cd4',
    hemiGround: '#201920',
    hemiIntensity: 0.85,
    keyColor: '#ffc38a',
    keyIntensity: 1.45,
    rimColor: '#6da5f5',
    rimIntensity: 0.8,
  },
  night: {
    zenith: '#03060f',
    mid: '#0b1429',
    horizon: '#1e2c4d',
    sunColor: '#cfe0ff',
    sunDir: [-0.45, 0.38, -0.8],
    starAlpha: 1.0,
    fogColor: '#0b1224',
    fogDensity: 0.0064,
    hemiSky: '#4e6fa8',
    hemiGround: '#11131c',
    hemiIntensity: 0.68,
    keyColor: '#b7d0ff',
    keyIntensity: 1.1,
    rimColor: '#6fa0ff',
    rimIntensity: 0.72,
  },
};

/**
 * Dynamic Rayleigh/Mie Atmospheric Sky Dome supporting Sunrise, Golden Hour,
 * Dusk, and Starry Night with layered animated volumetric clouds.
 */
export function createAtmosphericSkyDome(
  radius = 290,
  initialMode: TimeOfDay = 'golden',
): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setMode: (mode: TimeOfDay) => void;
  dispose: () => void;
} {
  const pal = SKY_PALETTES[initialMode];
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(...pal.sunDir).normalize() },
      uZenithColor: { value: new THREE.Color(pal.zenith) },
      uMidColor: { value: new THREE.Color(pal.mid) },
      uHorizonColor: { value: new THREE.Color(pal.horizon) },
      uSunColor: { value: new THREE.Color(pal.sunColor) },
      uStarAlpha: { value: pal.starAlpha },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uStarAlpha;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = rot * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);

        // Rayleigh multi-band atmospheric scattering gradient
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(-0.02, 0.24, h));
        sky = mix(sky, uZenithColor, smoothstep(0.18, 0.72, h));

        // Twinkling starfield at Dusk / Night
        if (uStarAlpha > 0.01 && dir.y > 0.05) {
          vec2 starUv = floor(dir.xz / max(dir.y + 0.12, 0.12) * 140.0);
          float s = hash(starUv);
          if (s > 0.9965) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.6 + s * 80.0);
            sky += vec3(0.92, 0.95, 1.0) * twinkle * uStarAlpha * smoothstep(0.05, 0.35, dir.y) * 1.15;
          }
        }

        // Mie solar/lunar scatter halo & soft disc
        float sunAmt = max(0.0, dot(dir, uSunDir));
        sky += uSunColor * pow(sunAmt, 5.0) * 0.32;
        sky += uSunColor * pow(sunAmt, 36.0) * 0.72;
        sky += vec3(1.0, 0.97, 0.9) * smoothstep(0.996, 0.9992, sunAmt) * 1.8;

        // Multi-layer volumetric drifting fBM clouds with warm rim illumination
        if (dir.y > 0.015) {
          vec2 cUv = dir.xz / (dir.y + 0.16) * 1.1 + vec2(uTime * 0.012, uTime * 0.004);
          float c1 = fbm(cUv * 1.55);
          float c2 = fbm(cUv * 3.1 - vec2(uTime * 0.008, 0.0));
          float cloudDensity = mix(c1, c2, 0.32);
          float cloudMask = smoothstep(0.45, 0.78, cloudDensity) * smoothstep(0.015, 0.16, dir.y);
          float rimGlow = pow(sunAmt, 2.5) * 0.72 + 0.22;
          vec3 cloudShadow = mix(uZenithColor, uMidColor, 0.55) * 1.15;
          vec3 cloudLit = mix(uHorizonColor * 1.15, uSunColor * 1.15, pow(sunAmt, 1.8));
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.42, 0.82, cloudDensity) * rimGlow);
          sky = mix(sky, cloudCol, cloudMask * 0.76);
        }

        sky *= mix(0.28, 1.0, smoothstep(-0.14, 0.02, dir.y));
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  const setMode = (mode: TimeOfDay) => {
    const p = SKY_PALETTES[mode];
    material.uniforms.uSunDir.value.set(...p.sunDir).normalize();
    material.uniforms.uZenithColor.value.set(p.zenith);
    material.uniforms.uMidColor.value.set(p.mid);
    material.uniforms.uHorizonColor.value.set(p.horizon);
    material.uniforms.uSunColor.value.set(p.sunColor);
    material.uniforms.uStarAlpha.value = p.starAlpha;
  };

  return {
    mesh,
    material,
    setMode,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

/**
 * Photorealistic Reflecting Pool / Fountain Water ShaderMaterial
 * with dual scrolling capillary ripples, Fresnel sky/sun reflection,
 * deep teal-obsidian absorption, and edge shimmer.
 */
export function createRealisticWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.58, 0.16, -0.8).normalize() },
      uSunColor: { value: new THREE.Color('#ffe4b0') },
      uSkyColor: { value: new THREE.Color('#5a86bd') },
      uDeepColor: { value: new THREE.Color('#071f2c') },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.9 + uTime * 1.4) * cos(p.y * 0.8 + uTime * 1.1) * 0.025;
        float w2 = sin(p.x * 1.9 - uTime * 1.9 + p.y * 1.3) * 0.012;
        p.z += w1 + w2;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float wave(vec2 p) {
        return sin(p.x * 2.4 + uTime * 1.6) * 0.5 +
               cos(p.y * 2.9 - uTime * 1.35) * 0.5 +
               sin((p.x + p.y) * 4.2 + uTime * 2.1) * 0.25;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float eps = 0.06;
        float h0 = wave(wp);
        float hx = wave(wp + vec2(eps, 0.0));
        float hz = wave(wp + vec2(0.0, eps));
        vec3 N = normalize(vec3((h0 - hx) * 1.4, 1.0, (h0 - hz) * 1.4));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(V + normalize(uSunDir));

        // Physical Fresnel reflectivity
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);
        fresnel = clamp(0.14 + fresnel * 0.84, 0.0, 1.0);

        // Specular sun glitter & soft sky bounce
        float spec = pow(max(0.0, dot(N, H)), 140.0) * 1.85;
        vec3 col = mix(uDeepColor, uSkyColor * 0.72, fresnel) + uSunColor * spec;

        // Subtle turquoise underwater fountain glow along center strip
        float centerGlow = exp(-pow((vUv.x - 0.5) * 3.4, 2.0)) * 0.22;
        col += vec3(0.08, 0.42, 0.56) * centerGlow;

        // Crisp subtle edge water-meniscus foam highlight
        float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0;
        col += vec3(0.75, 0.86, 0.96) * smoothstep(0.92, 0.99, edge) * 0.24;

        gl_FragColor = vec4(col, 0.9);
      }
    `,
  });
}

/**
 * Diagonal wind-driven Rain Streak Weather System (lightweight single draw call).
 */
export function createRainSystem(count = 420): {
  lines: THREE.LineSegments;
  update: (dt: number) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
} {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 6);
  const speeds = new Float32Array(count);

  const resetDrop = (i: number, randomY: boolean) => {
    const x = (Math.random() - 0.5) * 58 + 4;
    const y = randomY ? Math.random() * 24 : 20 + Math.random() * 6;
    const z = (Math.random() - 0.5) * 90 + 4;
    const i6 = i * 6;
    positions[i6] = x;
    positions[i6 + 1] = y;
    positions[i6 + 2] = z;
    positions[i6 + 3] = x - 0.14;
    positions[i6 + 4] = y - 1.15;
    positions[i6 + 5] = z;
    speeds[i] = 18 + Math.random() * 10;
  };
  for (let i = 0; i < count; i++) resetDrop(i, true);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.LineBasicMaterial({
    color: '#c8defa',
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;

  const update = (dt: number) => {
    if (!lines.visible) return;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const i6 = i * 6;
      const dy = speeds[i] * dt;
      const dx = -dy * 0.12;
      arr[i6] += dx;
      arr[i6 + 1] -= dy;
      arr[i6 + 3] += dx;
      arr[i6 + 4] -= dy;
      if (arr[i6 + 1] < -0.5) resetDrop(i, false);
    }
    attr.needsUpdate = true;
  };

  return {
    lines,
    update,
    setVisible: (v: boolean) => {
      lines.visible = v;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Softly feathered Fresnel volumetric light shaft ShaderMaterial.
 */
export function createVolumetricBeamMaterial(
  colorHex: string,
  opacity = 0.12,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        vec3 viewDir = normalize(-vViewPos);
        float fresnel = pow(abs(dot(viewDir, vNormalView)), 2.25);
        float vertical = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.84, vUv.y) * (0.2 + 0.8 * vUv.y);
        float streak = 0.88 + 0.12 * sin(vUv.x * 37.699 + uTime * 0.35) * sin(vUv.y * 10.0 - uTime * 0.55);
        float alpha = fresnel * vertical * streak * uOpacity;
        gl_FragColor = vec4(uColor * (0.95 + vUv.y * 0.25), alpha);
      }
    `,
  });
}

/**
 * Illuminated drifting bokeh dust motes / golden embers rendered as soft circular sprites.
 */
export function createAtmosphericParticles(opts: {
  count: number;
  spreadX: number;
  spreadY: number;
  spreadZ: number;
  center: [number, number, number];
  color: string;
  size: number;
}): {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  dispose: () => void;
} {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(opts.count * 3);
  const seeds = new Float32Array(opts.count * 3);
  for (let i = 0; i < opts.count; i++) {
    const i3 = i * 3;
    positions[i3] = opts.center[0] + (Math.random() - 0.5) * opts.spreadX;
    positions[i3 + 1] = opts.center[1] + Math.random() * opts.spreadY;
    positions[i3 + 2] = opts.center[2] + (Math.random() - 0.5) * opts.spreadZ;
    seeds[i3] = Math.random() * Math.PI * 2;
    seeds[i3 + 1] = 0.4 + Math.random() * 0.9;
    seeds[i3 + 2] = 0.5 + Math.random() * 1.1;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(opts.color) },
      uSize: { value: opts.size },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vTwinkle;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.35 * aSeed.y + aSeed.x) * 0.65;
        p.y += sin(uTime * 0.28 * aSeed.y + aSeed.x * 1.7) * 0.45;
        p.z += cos(uTime * 0.31 * aSeed.y + aSeed.x * 0.8) * 0.55;
        vTwinkle = 0.45 + 0.55 * sin(uTime * 1.6 * aSeed.z + aSeed.x * 3.1);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uSize * (160.0 / max(-mvPos.z, 1.0)) * (0.65 + 0.35 * aSeed.z), 1.5, 16.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vTwinkle;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float soft = pow(1.0 - d * 2.0, 2.2);
        gl_FragColor = vec4(uColor, soft * vTwinkle * 0.62);
      }
    `,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;

  return {
    points,
    material,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}
