// Original 16×16 block textures painted on a canvas from seeded noise.
export const TILE = 16;
const PAD = 8;
const CELL = TILE + PAD * 2;
const COLS = 8;

export const TILES = ['grassTop', 'grassSide', 'dirt', 'stone', 'sand', 'snow', 'snowSide', 'woodTop', 'woodSide', 'leaf', 'blossom', 'brick', 'glass', 'iron', 'gold', 'diamond', 'water'];
export const FACES = {
  grass: ['grassTop', 'grassSide', 'dirt'], snow: ['snow', 'snowSide', 'dirt'], wood: ['woodTop', 'woodSide', 'woodTop'],
};
export const faceTile = (block, face) => FACES[block]?.[face] ?? block; // face: 0 top, 1 side, 2 bottom

function paint(ctx, name, x0, y0) {
  let seed = [...name].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381);
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const dot = (x, y, color) => { ctx.fillStyle = color; ctx.fillRect(x0 + x, y0 + y, 1, 1); };
  const speckle = (colors) => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) dot(x, y, colors[Math.floor(rnd() * colors.length)]);
  };
  const dirt = ['#b4604a', '#c06b52', '#a45544', '#ba654e'];
  const grass = ['#35b89a', '#40c4a4', '#2fac90', '#3bbe9f', '#55d1ad'];
  const stone = ['#a89cc0', '#b3a8ca', '#9d90b5'];
  const ore = (color, light) => {
    speckle(stone);
    for (let i = 0; i < 7; i++) {
      const x = 1 + Math.floor(rnd() * 12);
      const y = 1 + Math.floor(rnd() * 12);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]]) dot(x + dx, y + dy, color);
      dot(x, y, light);
    }
  };
  const fringe = (colors) => {
    speckle(dirt);
    for (let x = 0; x < TILE; x++) {
      const depth = 3 + Math.floor(rnd() * 3);
      for (let y = 0; y < depth; y++) dot(x, y, colors[Math.floor(rnd() * colors.length)]);
    }
  };
  const painters = {
    grassTop: () => speckle(grass),
    grassSide: () => fringe(grass),
    dirt: () => speckle(dirt),
    stone: () => { speckle(stone); for (let i = 0; i < 9; i++) { const x = Math.floor(rnd() * 12); const y = Math.floor(rnd() * 15); for (let d = 0; d < 4; d++) dot(x + d, y, '#9184aa'); } },
    sand: () => speckle(['#f2dc9b', '#ead28c', '#f7e4ab', '#e6cd84']),
    snow: () => speckle(['#ffffff', '#f1f7ff', '#e6f0fc']),
    snowSide: () => fringe(['#ffffff', '#eef5ff']),
    woodTop: () => { for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const r = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5))); dot(x, y, r === 7 ? '#6b4426' : r % 2 ? '#b98a52' : '#d5a86c'); } },
    woodSide: () => { for (let x = 0; x < TILE; x++) { const c = ['#7d5230', '#6b4426', '#8c5e38'][Math.floor(rnd() * 3)]; for (let y = 0; y < TILE; y++) dot(x, y, rnd() < 0.12 ? '#5a3820' : c); } },
    leaf: () => { speckle(['#1f8f7d', '#27a08c', '#197c6d', '#31b09b']); for (let i = 0; i < 26; i++) ctx.clearRect(x0 + Math.floor(rnd() * TILE), y0 + Math.floor(rnd() * TILE), 1, 1); },
    blossom: () => { speckle(['#f48fc0', '#ffa8d0', '#e879ae', '#ffc2de']); for (let i = 0; i < 26; i++) ctx.clearRect(x0 + Math.floor(rnd() * TILE), y0 + Math.floor(rnd() * TILE), 1, 1); },
    brick: () => { speckle(['#c4573f', '#b84d37', '#cf6248']); for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (y % 4 === 3 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 7) dot(x, y, '#ecdcc8'); },
    glass: () => { for (let i = 0; i < TILE; i++) { dot(i, 0, '#e8fbff'); dot(i, 15, '#bfe6f2'); dot(0, i, '#e8fbff'); dot(15, i, '#bfe6f2'); } for (let i = 0; i < 5; i++) { dot(3 + i, 8 - i, '#ffffff'); dot(8 + i, 12 - i, '#ffffff'); } },
    iron: () => ore('#f0c7a8', '#fff0e2'),
    gold: () => ore('#ffcc2e', '#fff3a6'),
    diamond: () => ore('#45e0e8', '#d9ffff'),
    water: () => { speckle(['#3f8fe0', '#469ae8', '#3a86d6']); for (let i = 0; i < 6; i++) { const x = Math.floor(rnd() * 11); const y = Math.floor(rnd() * 16); for (let d = 0; d < 5; d++) dot(x + d, y, '#6fb6f5'); } },
  };
  painters[name]();
}

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = COLS * CELL;
  const ctx = canvas.getContext('2d');
  const uv = {};
  TILES.forEach((name, i) => {
    const x = (i % COLS) * CELL + PAD;
    const y = Math.floor(i / COLS) * CELL + PAD;
    paint(ctx, name, x, y);
    // Extrude the edges into the padding so neighbouring tiles never bleed in.
    ctx.drawImage(canvas, x, y, 1, TILE, x - PAD, y, PAD, TILE);
    ctx.drawImage(canvas, x + TILE - 1, y, 1, TILE, x + TILE, y, PAD, TILE);
    ctx.drawImage(canvas, x - PAD, y, CELL, 1, x - PAD, y - PAD, CELL, PAD);
    ctx.drawImage(canvas, x - PAD, y + TILE - 1, CELL, 1, x - PAD, y + TILE, CELL, PAD);
    uv[name] = { u0: x / canvas.width, u1: (x + TILE) / canvas.width, v0: 1 - (y + TILE) / canvas.height, v1: 1 - y / canvas.height };
  });
  return { canvas, uv };
}
