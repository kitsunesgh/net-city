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
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  plinthSide: number;
  plinthSoil: number;
  grassHex: string;
  roadHex: string;
  sidewalkHex: string;
  waterHex: string;
  isNight: boolean;
}

export const CITY_THEMES: Record<CityTheme, ThemePalette> = {
  daylight: {
    id: 'daylight',
    label: 'Gündüz',
    background: 0xdce7f0,
    fogColor: 0xdce7f0,
    fogDensity: 0.0055,
    ambientColor: 0xf4f7fb,
    ambientIntensity: 0.72,
    hemiSky: 0xd9ecff,
    hemiGround: 0x8fa382,
    hemiIntensity: 0.85,
    sunColor: 0xfff6e5,
    sunIntensity: 2.15,
    sunPos: [28, 42, 22],
    fillColor: 0xb7d4f2,
    fillIntensity: 0.55,
    plinthSide: 0xd1cdc4,
    plinthSoil: 0x8f7e6d,
    grassHex: '#8eb37d',
    roadHex: '#4b535e',
    sidewalkHex: '#d8d5ce',
    waterHex: '#5fa4c7',
    isNight: false,
  },
  'golden-hour': {
    id: 'golden-hour',
    label: 'Akşamüstü',
    background: 0xe6cfb8,
    fogColor: 0xe6cfb8,
    fogDensity: 0.006,
    ambientColor: 0xf5d6bc,
    ambientIntensity: 0.62,
    hemiSky: 0xffd1a4,
    hemiGround: 0x6f685f,
    hemiIntensity: 0.72,
    sunColor: 0xffb870,
    sunIntensity: 2.35,
    sunPos: [36, 22, 16],
    fillColor: 0x8ea6d1,
    fillIntensity: 0.55,
    plinthSide: 0xc2b5a6,
    plinthSoil: 0x7c6857,
    grassHex: '#829c68',
    roadHex: '#43464f',
    sidewalkHex: '#cfc4b6',
    waterHex: '#5989a8',
    isNight: false,
  },
  evening: {
    id: 'evening',
    label: 'Gece',
    background: 0x161d29,
    fogColor: 0x161d29,
    fogDensity: 0.007,
    ambientColor: 0x3b4a66,
    ambientIntensity: 0.75,
    hemiSky: 0x4b6285,
    hemiGround: 0x1c222b,
    hemiIntensity: 0.55,
    sunColor: 0xc7d9f2,
    sunIntensity: 1.25,
    sunPos: [24, 34, 18],
    fillColor: 0x5c7296,
    fillIntensity: 0.45,
    plinthSide: 0x2c3442,
    plinthSoil: 0x222833,
    grassHex: '#2f4534',
    roadHex: '#262c36',
    sidewalkHex: '#4a525e',
    waterHex: '#26445c',
    isNight: true,
  },
};

export interface CategoryStyle {
  label: string;
  accentHex: string;
  accentNum: number;
  wallHex: string;
  wallNightHex: string;
  roofHex: string;
  windowDayHex: string;
  windowNightHex: string;
}

export const CATEGORY_STYLES: Record<BuildingCategory, CategoryStyle> = {
  browser: {
    label: 'Tarayıcı',
    accentHex: '#2563eb',
    accentNum: 0x2563eb,
    wallHex: '#d5dde6',
    wallNightHex: '#334155',
    roofHex: '#526478',
    windowDayHex: '#5c8ab5',
    windowNightHex: '#f5d487',
  },
  dev: {
    label: 'Geliştirme',
    accentHex: '#0d9488',
    accentNum: 0x0d9488,
    wallHex: '#d6deda',
    wallNightHex: '#2c3d3f',
    roofHex: '#48605c',
    windowDayHex: '#528b85',
    windowNightHex: '#ebd494',
  },
  media: {
    label: 'Oyun & Medya',
    accentHex: '#7c3aed',
    accentNum: 0x7c3aed,
    wallHex: '#dcd6e2',
    wallNightHex: '#3b354a',
    roofHex: '#635675',
    windowDayHex: '#766b99',
    windowNightHex: '#f7d694',
  },
  system: {
    label: 'Sistem',
    accentHex: '#64748b',
    accentNum: 0x64748b,
    wallHex: '#d9d6cf',
    wallNightHex: '#383d47',
    roofHex: '#646a73',
    windowDayHex: '#6a7a8a',
    windowNightHex: '#e6c88a',
  },
  security: {
    label: 'Güvenlik / VPN',
    accentHex: '#0284c7',
    accentNum: 0x0284c7,
    wallHex: '#cbd5e1',
    wallNightHex: '#2d3b4e',
    roofHex: '#3b5169',
    windowDayHex: '#4d7aa3',
    windowNightHex: '#f2d99b',
  },
  other: {
    label: 'Diğer Uygulama',
    accentHex: '#d97706',
    accentNum: 0xd97706,
    wallHex: '#dfd5c8',
    wallNightHex: '#453b34',
    roofHex: '#7c6554',
    windowDayHex: '#6f8191',
    windowNightHex: '#f4cf82',
  },
  router: {
    label: 'Modem / Ağ Geçidi',
    accentHex: '#dc2626',
    accentNum: 0xdc2626,
    wallHex: '#e6e2da',
    wallNightHex: '#3f4552',
    roofHex: '#b94a3e',
    windowDayHex: '#4a6478',
    windowNightHex: '#f7db94',
  },
  'lan-device': {
    label: 'Yerel Ağ Cihazı',
    accentHex: '#16a34a',
    accentNum: 0x16a34a,
    wallHex: '#ece5d8',
    wallNightHex: '#423f3c',
    roofHex: '#b45c43',
    windowDayHex: '#5a788f',
    windowNightHex: '#f7d88b',
  },
  storage: {
    label: 'Disk Klasörü',
    accentHex: '#b45309',
    accentNum: 0xb45309,
    wallHex: '#d9cfc2',
    wallNightHex: '#3d3833',
    roofHex: '#8c6244',
    windowDayHex: '#7c7369',
    windowNightHex: '#e6bf7a',
  },
};
