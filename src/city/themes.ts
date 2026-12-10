import type { BuildingCategory, CityTheme } from '../../shared/types.ts';

export interface ThemePalette {
  id: CityTheme;
  label: string;
  background: number;
  fogColor: number;
  fogDensity: number;
  ambientColor: number;
  ambientIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyLightColor: number;
  keyLightIntensity: number;
  rimLightColor: number;
  rimLightIntensity: number;
  islandTop: number;
  islandSide: number;
  roadGlow: string;
  gridLine: string;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  isLight: boolean;
}

export const CITY_THEMES: Record<CityTheme, ThemePalette> = {
  'cyber-night': {
    id: 'cyber-night',
    label: 'Gece Siber',
    background: 0x050814,
    fogColor: 0x050814,
    fogDensity: 0.0085,
    ambientColor: 0x1e2c4a,
    ambientIntensity: 0.9,
    hemiSky: 0x4cc9f0,
    hemiGround: 0x0b1021,
    hemiIntensity: 0.65,
    keyLightColor: 0xcce8ff,
    keyLightIntensity: 1.9,
    rimLightColor: 0x9b5de5,
    rimLightIntensity: 1.25,
    islandTop: 0x0a1020,
    islandSide: 0x0f182e,
    roadGlow: '#22d3ee',
    gridLine: 'rgba(56, 189, 248, 0.16)',
    bloomStrength: 0.52,
    bloomRadius: 0.45,
    bloomThreshold: 0.44,
    isLight: false,
  },
  'synth-dusk': {
    id: 'synth-dusk',
    label: 'Gün Batımı',
    background: 0x130b24,
    fogColor: 0x190e2e,
    fogDensity: 0.008,
    ambientColor: 0x3b1f4c,
    ambientIntensity: 1.0,
    hemiSky: 0xff8fab,
    hemiGround: 0x1c1033,
    hemiIntensity: 0.75,
    keyLightColor: 0xffb703,
    keyLightIntensity: 1.9,
    rimLightColor: 0xf72585,
    rimLightIntensity: 1.25,
    islandTop: 0x160f29,
    islandSide: 0x22153d,
    roadGlow: '#fb7185',
    gridLine: 'rgba(251, 113, 133, 0.18)',
    bloomStrength: 0.54,
    bloomRadius: 0.48,
    bloomThreshold: 0.45,
    isLight: false,
  },
  'arctic-minimal': {
    id: 'arctic-minimal',
    label: 'Buzul Minimal',
    background: 0xdbe7f3,
    fogColor: 0xdbe7f3,
    fogDensity: 0.006,
    ambientColor: 0xffffff,
    ambientIntensity: 1.25,
    hemiSky: 0xffffff,
    hemiGround: 0x9db4cc,
    hemiIntensity: 0.95,
    keyLightColor: 0xfff8ee,
    keyLightIntensity: 2.0,
    rimLightColor: 0x38bdf8,
    rimLightIntensity: 0.75,
    islandTop: 0xe9f0f7,
    islandSide: 0xc2d2e3,
    roadGlow: '#0284c7',
    gridLine: 'rgba(15, 23, 42, 0.1)',
    bloomStrength: 0.24,
    bloomRadius: 0.35,
    bloomThreshold: 0.68,
    isLight: true,
  },
};

export interface CategoryStyle {
  label: string;
  accentHex: string;
  accentNum: number;
  baseHex: string;
  windowGlow: string;
  windowDim: string;
}

export const CATEGORY_STYLES: Record<BuildingCategory, CategoryStyle> = {
  browser: {
    label: 'Tarayıcı & Web',
    accentHex: '#22d3ee',
    accentNum: 0x22d3ee,
    baseHex: '#0f1c30',
    windowGlow: '#67e8f9',
    windowDim: '#16304d',
  },
  dev: {
    label: 'Geliştirme',
    accentHex: '#34d399',
    accentNum: 0x34d399,
    baseHex: '#0e2226',
    windowGlow: '#6ee7b7',
    windowDim: '#133a35',
  },
  media: {
    label: 'Medya & İletişim',
    accentHex: '#c084fc',
    accentNum: 0xc084fc,
    baseHex: '#1b1430',
    windowGlow: '#e879f9',
    windowDim: '#312052',
  },
  system: {
    label: 'Sistem Çekirdeği',
    accentHex: '#fbbf24',
    accentNum: 0xfbbf24,
    baseHex: '#1d1b26',
    windowGlow: '#fde68a',
    windowDim: '#362e24',
  },
  security: {
    label: 'Güvenlik & VPN',
    accentHex: '#60a5fa',
    accentNum: 0x60a5fa,
    baseHex: '#101d35',
    windowGlow: '#93c5fd',
    windowDim: '#1d3254',
  },
  unknown: {
    label: 'Diğer / Harici',
    accentHex: '#fb7185',
    accentNum: 0xfb7185,
    baseHex: '#241422',
    windowGlow: '#fda4af',
    windowDim: '#421d2d',
  },
  storage: {
    label: 'Depolama Kulesi',
    accentHex: '#f59e0b',
    accentNum: 0xf59e0b,
    baseHex: '#131926',
    windowGlow: '#38bdf8',
    windowDim: '#1f2b3d',
  },
};
