export type QualityPreset = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export type ResolvedQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface QualityProfile {
  tier: ResolvedQuality;
  label: string;
  dprCap: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  reflectorScale: number; // 0 = disabled, 0.5 = half res, 0.75 = sharp, 1.0 = full
  postProcessing: boolean;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomThreshold: number;
  chunkRadius: number; // meters around camera/car for active exterior chunks
  farDetailVisible: boolean;
  envIntensity: number;
  sharpness: number; // Contrast-Adaptive Sharpening amount (0 = off, 0.25-0.42 = crisp Ultra HD)
  volumetricEnabled: boolean;
  particlesEnabled: boolean;
}

const QUALITY_STORAGE_KEY = 'ptl_auction_quality_v1';

export const QUALITY_PRESET_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

export const QUALITY_PROFILES: Record<ResolvedQuality, QualityProfile> = {
  low: {
    tier: 'low',
    label: 'Low',
    dprCap: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: false,
    reflectorScale: 0,
    postProcessing: false,
    bloomEnabled: false,
    bloomStrength: 0,
    bloomThreshold: 1.0,
    chunkRadius: 95,
    farDetailVisible: false,
    envIntensity: 0.95,
    sharpness: 0,
    volumetricEnabled: false,
    particlesEnabled: false,
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    dprCap: 1.0,
    shadowMapSize: 512,
    shadowsEnabled: false,
    reflectorScale: 0,
    postProcessing: false,
    bloomEnabled: false,
    bloomStrength: 0,
    bloomThreshold: 0.92,
    chunkRadius: 135,
    farDetailVisible: true,
    envIntensity: 1.08,
    sharpness: 0,
    volumetricEnabled: true,
    particlesEnabled: false,
  },
  high: {
    tier: 'high',
    label: 'High',
    dprCap: 1.5,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    reflectorScale: 0.5,
    postProcessing: true,
    bloomEnabled: true,
    bloomStrength: 0.26,
    bloomThreshold: 0.84,
    chunkRadius: 195,
    farDetailVisible: true,
    envIntensity: 1.22,
    sharpness: 0.18,
    volumetricEnabled: true,
    particlesEnabled: true,
  },
  ultra: {
    tier: 'ultra',
    label: 'Ultra',
    dprCap: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    reflectorScale: 0.72,
    postProcessing: true,
    bloomEnabled: true,
    bloomStrength: 0.34,
    bloomThreshold: 0.8,
    chunkRadius: 260,
    farDetailVisible: true,
    envIntensity: 1.32,
    sharpness: 0.24,
    volumetricEnabled: true,
    particlesEnabled: true,
  },
};

export function loadQualityPreset(): QualityPreset {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (
      raw === 'auto' ||
      raw === 'low' ||
      raw === 'medium' ||
      raw === 'high' ||
      raw === 'ultra'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveQualityPreset(preset: QualityPreset) {
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, preset);
  } catch {
    // ignore storage errors
  }
}

export function resolveQualityProfile(
  preset: QualityPreset,
  isSoftwareGl: boolean,
): QualityProfile {
  if (isSoftwareGl) {
    // Keep full geometry & PBR materials on software WebGL, disable costly multi-pass FX
    return {
      ...QUALITY_PROFILES.low,
      tier: preset === 'auto' ? 'medium' : preset,
      label: preset === 'auto' ? 'Auto' : QUALITY_PROFILES[preset].label,
      shadowsEnabled: false,
      reflectorScale: 0,
      postProcessing: false,
      bloomEnabled: false,
      farDetailVisible: true,
      chunkRadius: 220,
      envIntensity: 1.25,
      sharpness: 0,
      volumetricEnabled: true,
      particlesEnabled: true,
    };
  }

  if (preset !== 'auto') {
    return QUALITY_PROFILES[preset];
  }

  const isCompactMobile =
    window.innerWidth < 768 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (isCompactMobile) {
    return QUALITY_PROFILES.medium;
  }
  return QUALITY_PROFILES.high;
}
