// Smooth clay surfaces for the 3D blocks: flat colour plus one or two large painted shapes.
import { CLAY } from './art.js';

const TILE = 128;
const PAD = 32;
const CELL = TILE + PAD * 2;
const COLS = 5;
export const TILES = ['grass', 'dirt', 'clay', 'dirtBand', 'stone', 'stoneBand', 'sand', 'snow', 'woodTop', 'wood', 'leaf', 'blossom', 'brick', 'glass', 'iron', 'gold', 'diamond'];
export const faceTile = (block, face) => (block === 'wood' && face !== 1 ? 'woodTop' : block); // face: 0 top, 1 side, 2 bottom

const PAINT = {
  // A child's clay block carries one woven band; the hills alternate whole bands instead.
  dirt: (d, [, , , accent]) => { d.rect(0, 50, 128, 28, accent, 0.9); },
  wood: (d, [, light, dark]) => { d.rect(0, 22, 128, 24, dark, 0.55); d.rect(0, 80, 128, 24, dark, 0.55); d.rect(0, 52, 128, 10, light, 0.6); },
  woodTop: (d, [, , dark, accent]) => { d.circle(64, 64, 50, accent); d.circle(64, 64, 34, dark, 0.45); d.circle(64, 64, 20, accent); },
  leaf: (d, [, light]) => { d.circle(34, 38, 20, light, 0.5); d.circle(92, 84, 24, light, 0.5); d.circle(88, 28, 11, light, 0.35); },
  blossom: (d) => { d.circle(36, 40, 20, '#FFC3D6', 0.8); d.circle(90, 86, 23, '#FFC3D6', 0.8); d.circle(94, 30, 9, '#FFF3E2', 0.9); d.circle(34, 96, 8, '#FFF3E2', 0.9); },
  stone: (d, [, light]) => { d.round(20, 28, 54, 26, 13, light, 0.55); d.round(58, 76, 48, 22, 11, light, 0.55); },
  brick: (d, [, , , accent]) => { for (const y of [40, 82]) d.rect(0, y, 128, 7, accent); d.rect(61, 0, 7, 40, accent); d.rect(28, 47, 7, 35, accent); d.rect(94, 47, 7, 35, accent); d.rect(61, 89, 7, 39, accent); },
  iron: (d, [, , dark, accent]) => { d.circle(64, 68, 34, dark, 0.6); d.circle(64, 64, 34, accent); d.circle(53, 52, 10, '#FFE0CC'); },
  gold: (d, [, , dark, accent]) => { d.round(32, 36, 64, 64, 20, dark, 0.6); d.round(32, 32, 64, 64, 20, accent); d.round(43, 42, 20, 16, 8, '#FFF0C2'); },
  diamond: (d, [, , dark, accent]) => { d.poly([[64, 24], [106, 68], [64, 112], [22, 68]], dark, 0.7); d.poly([[64, 20], [106, 64], [64, 108], [22, 64]], accent); d.poly([[64, 20], [80, 64], [64, 108], [22, 64]], '#C9FFF8'); },
};
const BASE = { clay: CLAY.dirt[0], dirtBand: '#F0C48A', stoneBand: '#CBBEDF', woodTop: CLAY.wood[0], blossom: '#F29BB8' };

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = Math.ceil(TILES.length / COLS) * CELL;
  const ctx = canvas.getContext('2d');
  const uv = {};
  TILES.forEach((name, i) => {
    const x = (i % COLS) * CELL + PAD;
    const y = Math.floor(i / COLS) * CELL + PAD;
    const tones = CLAY[name] || CLAY[name.replace(/Top|Band/, '')] || CLAY.leaf;
    const base = BASE[name] || tones[0];
    ctx.fillStyle = base;
    ctx.fillRect(x - PAD, y - PAD, CELL, CELL); // the padding shares the base colour, so tiles never bleed
    const shape = (color, alpha, build) => { ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.beginPath(); build(); ctx.fill(); ctx.globalAlpha = 1; };
    const draw = {
      rect: (a, b, w, h, color, alpha = 1) => shape(color, alpha, () => ctx.rect(x + a - (a === 0 ? PAD : 0), y + b - (b === 0 ? PAD : 0), w + (a === 0 ? PAD : 0) + (a + w >= TILE ? PAD : 0), h + (b === 0 ? PAD : 0) + (b + h >= TILE ? PAD : 0))),
      circle: (a, b, radius, color, alpha = 1) => shape(color, alpha, () => ctx.arc(x + a, y + b, radius, 0, Math.PI * 2)),
      round: (a, b, w, h, radius, color, alpha = 1) => shape(color, alpha, () => (ctx.roundRect ? ctx.roundRect(x + a, y + b, w, h, radius) : ctx.rect(x + a, y + b, w, h))),
      poly: (points, color, alpha = 1) => shape(color, alpha, () => points.forEach(([a, b], n) => (n ? ctx.lineTo(x + a, y + b) : ctx.moveTo(x + a, y + b)))),
    };
    PAINT[name]?.(draw, tones);
    uv[name] = { u0: x / canvas.width, u1: (x + TILE) / canvas.width, v0: 1 - (y + TILE) / canvas.height, v1: 1 - y / canvas.height };
  });
  return { canvas, uv };
}
