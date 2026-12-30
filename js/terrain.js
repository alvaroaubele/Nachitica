// Pure voxel-world maths: deterministic terrain and ray casting. No DOM, no 3D library.
export const SIZE = 48;
export const HEIGHT = 24;
export const GROUND = 6; // first air cell above the central meadow
export const WATER = 4; // water surface
const CENTER = SIZE / 2;

export const cellKey = (x, y, z) => `${x},${y},${z}`;
export const inBounds = (x, y, z) => x >= 0 && x < SIZE && y >= 0 && y < HEIGHT && z >= 0 && z < SIZE;

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function random(seed, x, z) {
  let h = Math.imul(x * 374761393 + z * 668265263 + seed, 1274126177);
  h ^= h >>> 15;
  return (Math.imul(h, 2246822519) >>> 0) / 2 ** 32;
}

// Value noise with smooth interpolation.
function noise(seed, x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const fx = s(x - xi);
  const fz = s(z - zi);
  const a = random(seed, xi, zi) + (random(seed, xi + 1, zi) - random(seed, xi, zi)) * fx;
  const b = random(seed, xi, zi + 1) + (random(seed, xi + 1, zi + 1) - random(seed, xi, zi + 1)) * fx;
  return a + (b - a) * fz;
}

// Number of solid cells in a column.
export function columnHeight(seed, x, z) {
  const dist = Math.hypot(x - CENTER, z - CENTER);
  const hills = noise(seed, x / 9, z / 9) * 9 + noise(seed + 7, x / 4, z / 4) * 2.5;
  const rim = Math.max(0, dist - 17) * 1.1; // mountains close the horizon
  const wild = 1.5 + hills + rim;
  const flat = Math.min(1, Math.max(0, (dist - 9) / 6)); // blend from the flat meadow
  return Math.max(2, Math.min(HEIGHT - 6, Math.round(GROUND + (wild - GROUND) * flat)));
}

export function generate(seedText) {
  const seed = hashSeed(seedText);
  const blocks = new Map();
  const plants = [];
  const set = (x, y, z, b) => inBounds(x, y, z) && blocks.set(cellKey(x, y, z), b);
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE; z++) {
      const h = columnHeight(seed, x, z);
      const beach = h <= WATER + 1;
      for (let y = 0; y < h; y++) {
        const top = y === h - 1;
        let block = y < h - 3 ? 'stone' : beach ? 'sand' : 'dirt';
        if (top && !beach) block = h > 14 ? 'snow' : h > 12 ? 'stone' : 'grass';
        set(x, y, z, block);
      }
    }
  }
  for (let x = 2; x < SIZE - 2; x++) {
    for (let z = 2; z < SIZE - 2; z++) {
      const h = columnHeight(seed, x, z);
      if (blocks.get(cellKey(x, h - 1, z)) !== 'grass') continue;
      const dist = Math.hypot(x - CENTER, z - CENTER);
      const roll = random(seed + 99, x, z);
      if (dist > 11 && roll < 0.035) {
        const trunk = 3 + Math.floor(random(seed + 5, x, z) * 2);
        const crown = random(seed + 11, x, z) < 0.3 ? 'blossom' : 'leaf';
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            for (let dy = -1; dy <= 1; dy++) {
              if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) * 2 > 3) continue;
              if (!blocks.has(cellKey(x + dx, h + trunk + dy - 1, z + dz))) set(x + dx, h + trunk + dy - 1, z + dz, crown);
            }
          }
        }
        for (let y = 0; y < trunk; y++) set(x, h + y, z, 'wood');
      } else if (dist > 6 && roll > 0.93) {
        plants.push({ x, y: h, z, kind: roll > 0.975 ? (roll > 0.988 ? 'flowerRed' : 'flowerYellow') : 'tuft' });
      }
    }
  }
  return { seed, blocks, plants };
}

// Voxel traversal: the first filled cell along a ray, and the empty cell just before it.
export function raycast(filled, origin, dir, max = 8) {
  const cell = origin.map(Math.floor);
  const step = dir.map((d) => (d > 0 ? 1 : -1));
  const delta = dir.map((d) => (d === 0 ? Infinity : Math.abs(1 / d)));
  const next = origin.map((o, i) => delta[i] * (dir[i] > 0 ? cell[i] + 1 - o : o - cell[i]));
  let prev = null;
  let t = 0;
  while (t <= max) {
    if (filled(...cell)) return { hit: [...cell], prev };
    prev = [...cell];
    const axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    t = next[axis];
    next[axis] += delta[axis];
    cell[axis] += step[axis];
  }
  return null;
}
