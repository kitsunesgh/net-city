import * as THREE from 'three';
import type { BuildingCategory } from '../../shared/types.ts';
import { CATEGORY_STYLES, type ThemePalette } from './themes.ts';

export interface FacadeTextures {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const facadeCache = new Map<string, FacadeTextures>();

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
  isNight: boolean,
): FacadeTextures {
  const key = `${category}-${variant}-${isNight ? 'N' : 'D'}`;
  const cached = facadeCache.get(key);
  if (cached) return cached;

  const style = CATEGORY_STYLES[category];
  const width = 256;
  const height = 512;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = width;
  emCanvas.height = height;
  const ectx = emCanvas.getContext('2d')!;

  const rand = seededRandom((variant + 3) * 7919 + category.length * 97);

  // Realistic concrete / stone / brick facade wall
  const baseWall = isNight ? style.wallNightHex : style.wallHex;
  ctx.fillStyle = baseWall;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural vertical plaster/panel shading
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(255,255,255,0.08)');
  shade.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, width, height);

  if (category === 'storage') {
    // Clean warehouse / archive tower: corrugated architectural ribs + small clerestory windows
    const floors = 14;
    const fh = height / floors;
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      ctx.fillStyle = isNight ? 'rgba(0,0,0,0.22)' : 'rgba(60,45,30,0.10)';
      ctx.fillRect(0, y, width, 4);

      // Subtle architectural ribbon window
      ctx.fillStyle = isNight ? '#3c342b' : '#78848f';
      ctx.fillRect(20, y + fh * 0.34, width - 40, fh * 0.24);
      if (isNight && rand() > 0.55) {
        ectx.fillStyle = '#d4a65a';
        ectx.fillRect(24, y + fh * 0.38, width - 48, fh * 0.16);
      }
    }
    // Vertical stone pilasters on edges
    ctx.fillStyle = isNight ? '#4f4842' : '#c4b7a6';
    ctx.fillRect(0, 0, 14, height);
    ctx.fillRect(width - 14, 0, 14, height);
  } else if (category === 'lan-device') {
    // Residential apartment / house facade with warm windows & shutters
    const cols = 4;
    const rows = 8;
    const padX = 22;
    const padY = 26;
    const cw = (width - padX * 2) / cols;
    const ch = (height - padY * 2) / rows;

    // Subtle horizontal brick/plaster lines
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.lineWidth = 1;
    for (let y = 16; y < height; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = padX + c * cw + 7;
        const y = padY + r * ch + 9;
        const w = cw - 14;
        const h = ch - 18;
        const lit = isNight && rand() > 0.48;

        // Window frame
        ctx.fillStyle = isNight ? '#262b33' : '#ffffff';
        ctx.fillRect(x - 2, y - 2, w + 4, h + 4);

        // Glass pane
        ctx.fillStyle = lit ? style.windowNightHex : isNight ? '#253140' : style.windowDayHex;
        ctx.fillRect(x, y, w, h);

        if (lit) {
          ectx.fillStyle = '#d9b26a';
          ectx.fillRect(x, y, w, h);
        }
      }
    }
  } else {
    // Modern realistic office / civic building facade (subtle glass + stone spandrels)
    const cols = 5 + (variant % 3);
    const rows = 18;
    const padX = 16;
    const padY = 16;
    const cw = (width - padX * 2) / cols;
    const ch = (height - padY * 2) / rows;

    // Horizontal concrete floor slabs
    ctx.fillStyle = isNight ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.07)';
    for (let r = 0; r < rows; r++) {
      ctx.fillRect(0, padY + r * ch - 2, width, 4);
    }

    for (let r = 0; r < rows; r++) {
      const floorLit = rand() > 0.28;
      for (let c = 0; c < cols; c++) {
        const x = padX + c * cw + 4;
        const y = padY + r * ch + 4;
        const w = cw - 8;
        const h = ch - 9;

        const isLit = isNight && floorLit && rand() > 0.42;

        if (isLit) {
          ctx.fillStyle = style.windowNightHex;
          ctx.fillRect(x, y, w, h);
          ectx.fillStyle = '#cfad6b';
          ectx.fillRect(x, y, w, h);
        } else {
          // Daytime realistic reflective architectural glass with subtle sky gradient
          const glassGrad = ctx.createLinearGradient(x, y, x, y + h);
          if (isNight) {
            glassGrad.addColorStop(0, '#222d3d');
            glassGrad.addColorStop(1, '#1a2330');
          } else {
            glassGrad.addColorStop(0, style.windowDayHex);
            glassGrad.addColorStop(1, '#3b5670');
          }
          ctx.fillStyle = glassGrad;
          ctx.fillRect(x, y, w, h);
        }
      }
    }

    // Subtle colored architectural frieze band near top (helps identify category without neon!)
    ctx.fillStyle = style.accentHex;
    ctx.fillRect(0, 6, width, 8);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 8;

  const set = { map, emissiveMap };
  facadeCache.set(key, set);
  return set;
}

export function createCityGroundTexture(theme: ThemePalette): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 1. Lush park grass base
  ctx.fillStyle = theme.grassHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic grass variation patches
  ctx.fillStyle = theme.isNight ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 18; i++) {
    ctx.fillRect((i * 113) % size, (i * 197) % size, 70, 52);
  }

  // 2. Concrete city blocks (sidewalk plazas under the 3 neighborhoods)
  const drawBlock = (x: number, y: number, w: number, h: number, tint?: string) => {
    ctx.fillStyle = tint || theme.sidewalkHex;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = theme.isNight ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  // Top-left: Apps District (Business Downtown)
  drawBlock(44, 48, 534, 430);
  // Bottom-left: LAN Devices District (Neighborhood + Modem Plaza)
  drawBlock(44, 540, 534, 436);
  // Right bank: Storage District (Warehouses across the canal)
  drawBlock(696, 48, 284, 928);

  // Central green park strips & plaza circle around the Modem roundabout
  ctx.fillStyle = theme.grassHex;
  ctx.beginPath();
  ctx.roundRect(70, 566, 120, 96, 12);
  ctx.fill();

  // 3. Scenic Blue Canal separating City & Storage Warehouses
  ctx.fillStyle = theme.sidewalkHex;
  ctx.fillRect(606, 0, 74, size); // stone embankments
  ctx.fillStyle = theme.waterHex;
  ctx.fillRect(616, 0, 54, size);
  // Gentle water ripple highlights
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  for (let y = 30; y < size; y += 54) {
    ctx.beginPath();
    ctx.moveTo(626, y);
    ctx.lineTo(646, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(640, y + 22);
    ctx.lineTo(660, y + 22);
    ctx.stroke();
  }

  // 4. Realistic Asphalt Roads + Lane Dashes + Zebra Crosswalks
  const drawRoad = (x1: number, y1: number, x2: number, y2: number, width: number) => {
    // Curb edge
    ctx.strokeStyle = theme.sidewalkHex;
    ctx.lineWidth = width + 8;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Asphalt surface
    ctx.strokeStyle = theme.roadHex;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Subtle painted lane centerline
    ctx.strokeStyle = theme.isNight ? 'rgba(241, 213, 130, 0.55)' : 'rgba(255, 245, 200, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // Main horizontal boulevard (with bridge crossing the canal!)
  drawRoad(18, 510, 1006, 510, 34);
  // Upper & lower cross streets (with bridges)
  drawRoad(18, 260, 1006, 260, 22);
  drawRoad(18, 764, 1006, 764, 22);
  // Vertical avenues
  drawRoad(226, 18, 226, 1006, 22);
  drawRoad(412, 18, 412, 1006, 24);
  drawRoad(838, 18, 838, 1006, 22);

  // Roundabout plaza at the Modem/Router hub (x=412, y=510)
  ctx.fillStyle = theme.roadHex;
  ctx.beginPath();
  ctx.arc(412, 510, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = theme.sidewalkHex;
  ctx.beginPath();
  ctx.arc(412, 510, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = theme.grassHex;
  ctx.beginPath();
  ctx.arc(412, 510, 20, 0, Math.PI * 2);
  ctx.fill();

  // Crisp white zebra crosswalks at key intersections
  const drawCrosswalk = (cx: number, cy: number, vertical: boolean) => {
    ctx.fillStyle = theme.isNight ? 'rgba(226,232,240,0.45)' : 'rgba(255,255,255,0.75)';
    for (let i = -2; i <= 2; i++) {
      if (vertical) {
        ctx.fillRect(cx - 10, cy + i * 6 - 1.5, 20, 3);
      } else {
        ctx.fillRect(cx + i * 6 - 1.5, cy - 10, 3, 20);
      }
    }
  };
  drawCrosswalk(226, 486, false);
  drawCrosswalk(226, 534, false);
  drawCrosswalk(838, 486, false);
  drawCrosswalk(838, 534, false);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

export function createLabelSprite(
  title: string,
  subtitle: string | undefined,
  accentHex: string,
  isNight: boolean,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = subtitle ? 92 : 64;
  const ctx = canvas.getContext('2d')!;

  const pad = 8;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;

  // Clean crisp pill background (no neon glow!)
  ctx.fillStyle = isNight ? 'rgba(17, 24, 39, 0.88)' : 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = isNight ? 'rgba(148, 163, 184, 0.35)' : 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // Left color category indicator pill
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(pad + 10, pad + 12, 8, h - 24, 4);
  ctx.fill();

  // Title text
  ctx.fillStyle = isNight ? '#f8fafc' : '#0f172a';
  ctx.font = '700 24px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const maxTitle = title.length > 22 ? `${title.slice(0, 20)}…` : title;
  ctx.fillText(maxTitle, pad + 28, subtitle ? pad + 27 : canvas.height / 2 + 1);

  if (subtitle) {
    ctx.fillStyle = isNight ? '#94a3b8' : '#475569';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    const maxSub = subtitle.length > 28 ? `${subtitle.slice(0, 26)}…` : subtitle;
    ctx.fillText(maxSub, pad + 28, pad + 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(subtitle ? 2.75 : 2.4, subtitle ? 0.66 : 0.44, 1);
  sprite.renderOrder = 10;
  return sprite;
}
