import * as THREE from 'three';
import type { BuildingCategory } from '../../shared/types.ts';
import { CATEGORY_STYLES, type ThemePalette } from './themes.ts';

export interface BuildingTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const facadeCache = new Map<string, BuildingTextureSet>();
let glowSpriteTexture: THREE.CanvasTexture | null = null;

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getFacadeTextures(
  category: BuildingCategory,
  variant: number,
  isLightTheme: boolean,
): BuildingTextureSet {
  const key = `${category}-${variant}-${isLightTheme ? 'L' : 'D'}`;
  const cached = facadeCache.get(key);
  if (cached) return cached;

  const style = CATEGORY_STYLES[category];
  const width = 256;
  const height = 512;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = width;
  diffCanvas.height = height;
  const ctx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const ectx = emCanvas.getContext('2d')!;

  // Base architectural shell
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (isLightTheme) {
    grad.addColorStop(0, '#eef4fa');
    grad.addColorStop(1, '#cad7e6');
  } else {
    grad.addColorStop(0, style.baseHex);
    grad.addColorStop(1, '#070c17');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, width, height);

  const rand = seededRandom((variant + 1) * 9973 + category.length * 131);

  if (category === 'storage') {
    // Monolithic server-vault horizontal rack bands + vertical data bus
    const rows = 28;
    const rowH = height / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.fillStyle = isLightTheme ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(10, y + 2, width - 20, rowH - 5);

      // Rack indicator LEDs
      const lit = rand() > 0.25;
      if (lit) {
        const barW = 24 + rand() * (width - 96);
        const col = rand() > 0.35 ? style.accentHex : style.windowGlow;
        ctx.fillStyle = col;
        ctx.fillRect(22, y + rowH * 0.36, barW, 4);

        ectx.fillStyle = col;
        ectx.fillRect(22, y + rowH * 0.36, barW, 4);
      }

      // Status dot on right
      if (rand() > 0.4) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(width - 26, y + rowH * 0.34, 6, 5);
        ectx.fillStyle = '#38bdf8';
        ectx.fillRect(width - 26, y + rowH * 0.34, 6, 5);
      }
    }

    // Crisp vertical corner conduit strips
    ctx.fillStyle = style.accentHex;
    ctx.fillRect(4, 0, 5, height);
    ctx.fillRect(width - 9, 0, 5, height);
    ectx.fillStyle = style.accentHex;
    ectx.fillRect(4, 0, 5, height);
    ectx.fillRect(width - 9, 0, 5, height);
  } else {
    // Sleek cyber-architectural skyscraper window facade
    const cols = 6 + (variant % 3);
    const rows = 22;
    const padX = 14;
    const padY = 14;
    const cellW = (width - padX * 2) / cols;
    const cellH = (height - padY * 2) / rows;

    // Subtle vertical mullions
    ctx.fillStyle = isLightTheme ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.045)';
    for (let c = 0; c <= cols; c++) {
      ctx.fillRect(padX + c * cellW - 1, 0, 2, height);
    }

    for (let r = 0; r < rows; r++) {
      const floorActive = rand() > 0.14;
      for (let c = 0; c < cols; c++) {
        const x = padX + c * cellW + 4;
        const y = padY + r * cellH + 4;
        const w = cellW - 8;
        const h = cellH - 8;

        const p = rand();
        if (floorActive && p > 0.44) {
          const bright = p > 0.78;
          const color = bright ? '#ffffff' : style.windowGlow;
          ctx.fillStyle = isLightTheme ? style.accentHex : color;
          ctx.fillRect(x, y, w, h);

          ectx.fillStyle = bright ? style.windowGlow : style.accentHex;
          ectx.globalAlpha = bright ? 0.95 : 0.55;
          ectx.fillRect(x, y, w, h);
          ectx.globalAlpha = 1;
        } else {
          ctx.fillStyle = isLightTheme ? '#9bb2c9' : style.windowDim;
          ctx.fillRect(x, y, w, h);
        }
      }

      // Horizontal floor slab accent every 6 floors
      if (r > 0 && r % 6 === 0) {
        const ly = padY + r * cellH - 2;
        ctx.fillStyle = style.accentHex;
        ctx.fillRect(8, ly, width - 16, 3);
        ectx.fillStyle = style.accentHex;
        ectx.fillRect(8, ly, width - 16, 3);
      }
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 8;

  const set = { map, emissiveMap };
  facadeCache.set(key, set);
  return set;
}

export function createGroundTexture(theme: ThemePalette): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;

  ctx.fillStyle = theme.isLight ? '#e4edf6' : '#080e1d';
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Subtle architectural tile grid
  const step = 32;
  ctx.strokeStyle = theme.gridLine;
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // District subtle zone pads: Left = Network Core (Cyan), Right = Storage Skyline (Amber)
  ctx.fillStyle = theme.isLight ? 'rgba(2, 132, 199, 0.06)' : 'rgba(34, 211, 238, 0.05)';
  ctx.fillRect(48, 64, 520, 896);

  ctx.fillStyle = theme.isLight ? 'rgba(217, 119, 6, 0.07)' : 'rgba(245, 158, 11, 0.055)';
  ctx.fillRect(600, 64, 376, 896);

  // Major glowing avenues
  const drawAvenue = (x1: number, y1: number, x2: number, y2: number, color: string, width = 14) => {
    ctx.strokeStyle = theme.isLight ? '#c2d3e5' : '#0f1b33';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Glowing centerline
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 14]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!theme.isLight) {
      ectx.strokeStyle = color;
      ectx.lineWidth = 2.2;
      ectx.setLineDash([12, 14]);
      ectx.beginPath();
      ectx.moveTo(x1, y1);
      ectx.lineTo(x2, y2);
      ectx.stroke();
      ectx.setLineDash([]);
    }
  };

  // Central Boulevard separating Network Core & Storage Skyline
  drawAvenue(584, 32, 584, 992, theme.roadGlow, 22);
  // Horizontal cross-avenues
  drawAvenue(32, 260, 992, 260, theme.roadGlow, 14);
  drawAvenue(32, 512, 992, 512, theme.roadGlow, 16);
  drawAvenue(32, 764, 992, 764, theme.roadGlow, 14);
  // Vertical local streets
  drawAvenue(210, 32, 210, 992, '#38bdf8', 12);
  drawAvenue(396, 32, 396, 992, '#38bdf8', 12);
  drawAvenue(788, 32, 788, 992, '#f59e0b', 12);

  // Outer perimeter neon border
  ctx.strokeStyle = theme.roadGlow;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, size - 40, size - 40);
  if (!theme.isLight) {
    ectx.strokeStyle = theme.roadGlow;
    ectx.lineWidth = 4;
    ectx.strokeRect(20, 20, size - 40, size - 40);
  }

  // Intersection circuit nodes
  const xs = [210, 396, 584, 788];
  const ys = [260, 512, 764];
  for (const x of xs) {
    for (const y of ys) {
      ctx.fillStyle = x > 600 ? '#f59e0b' : theme.roadGlow;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      if (!theme.isLight) {
        ectx.fillStyle = x > 600 ? '#f59e0b' : theme.roadGlow;
        ectx.beginPath();
        ectx.arc(x, y, 5, 0, Math.PI * 2);
        ectx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 16;

  return { map, emissiveMap };
}

export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (glowSpriteTexture) return glowSpriteTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  glowSpriteTexture = new THREE.CanvasTexture(canvas);
  return glowSpriteTexture;
}
