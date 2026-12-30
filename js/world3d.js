// The 3D world: a valley of clay blocks, the child's build, mission crystals, companions, sky and first-person play.
import * as THREE from '../vendor/three.min.js';
import { buildAtlas, faceTile } from './textures.js';
import { badgeUri, SKINS } from './art.js';
import { SIZE, HEIGHT, GROUND, WATER, cellKey, inBounds, generate, raycast } from './terrain.js';

const EYE = 1.62;
const HALF = 0.28;
const MID = SIZE / 2 + 0.5;
const SPAWN = [MID, GROUND, SIZE / 2 + 7.5];
const CHUNK = 16;
// n = face normal, u/v = in-plane axes (n × u = v), face = texture group.
const SIDES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], face: 1 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], face: 1 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], face: 1 },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], face: 1 },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], face: 0 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], face: 2 },
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const NAMES = [null, 'grass', 'dirt', 'stone', 'sand', 'snow', 'wood', 'leaf', 'blossom', 'brick', 'glass', 'iron', 'gold', 'diamond'];
const ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const GLASS = ID.glass;
const cellIndex = (x, y, z) => (y * SIZE + z) * SIZE + x;
const PHASES = {
  day: { top: '#4FB0E6', horizon: '#FFEBCB', sun: '#FFF1D6', sunPower: 2.5, sky: '#DDEBFF', ground: '#8C74B8', fill: 1.75, cloud: '#FFFFFF' },
  dusk: { top: '#6A5AA8', horizon: '#FFAE7A', sun: '#FFC48A', sunPower: 2.4, sky: '#E9C9E8', ground: '#7A5BA0', fill: 1.6, cloud: '#FFD9C2' },
  night: { top: '#26306B', horizon: '#7F86C9', sun: '#C9D2FF', sunPower: 1.5, sky: '#A9B4F0', ground: '#5B55A0', fill: 1.75, cloud: '#A8AEDD' },
};

// ---- clay shapes: rounded parts merged into one mesh each ----
function rounded(w, h, d, radius = Math.min(w, h, d) * 0.3) {
  const geo = new THREE.BoxGeometry(w, h, d, 5, 5, 5);
  const a = geo.attributes.position;
  const normal = geo.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  for (let i = 0; i < a.count; i++) {
    const inner = [];
    const out = [];
    [a.getX(i), a.getY(i), a.getZ(i)].forEach((value, k) => {
      const flat = half[k] - radius;
      const at = [-1, -0.5, 0, 0, 0.5, 1][Math.round((value / half[k] + 1) * 2.5)];
      const side = value < 0 ? -1 : 1;
      inner.push(side * flat);
      out.push(Math.abs(at) * side);
    });
    // Points on the cube surface are pushed onto the rounded corner around the inner box.
    const length = Math.hypot(...out) || 1;
    const dir = out.map((v) => v / length);
    a.setXYZ(i, ...inner.map((v, k) => v + dir[k] * radius));
    normal.setXYZ(i, ...dir);
  }
  return geo;
}
const box = (w, h, d, color, x, y, z, radius) => ({ geo: rounded(w, h, d, radius), color, at: [x, y, z] });
const ball = (radius, color, x, y, z, sx = 1, sy = 1, sz = 1) => ({ geo: new THREE.SphereGeometry(radius, 14, 10).scale(sx, sy, sz), color, at: [x, y, z] });
const cone = (top, bottom, h, color, x, y, z, turn = 0) => ({ geo: new THREE.CylinderGeometry(top, bottom, h, 20).rotateZ(turn), color, at: [x, y, z] });
const slab = (w, h, d, color, x, y, z) => ({ geo: new THREE.BoxGeometry(w, h, d), color, at: [x, y, z] });

const clayMat = new THREE.MeshLambertMaterial({ vertexColors: true });
// Characters are a little brighter, so their faces read even with the sun behind them.
const faceMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(1.55, 1.5, 1.45) });
function sculpt(parts, material = clayMat) {
  const pos = [];
  const normals = [];
  const colors = [];
  const index = [];
  for (const { geo, color, at } of parts) {
    const start = pos.length / 3;
    const tint = new THREE.Color(color);
    const { position, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      pos.push(position.getX(i) + at[0], position.getY(i) + at[1], position.getZ(i) + at[2]);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors.push(tint.r, tint.g, tint.b);
    }
    for (let i = 0; i < geo.index.count; i++) index.push(start + geo.index.getX(i));
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(index);
  return new THREE.Mesh(merged, material);
}

const INK = '#2B2145';
const eyes = (y, z, gap, size = 0.045) => [-gap, gap].flatMap((x) => [ball(size, INK, x, y, z), ball(size * 0.35, '#FFFFFF', x - size * 0.3, y + size * 0.4, z + size * 0.8)]);
const cheeks = (y, z, gap) => [-gap, gap].map((x) => ball(0.05, '#F29BB8', x, y, z, 1, 0.8, 0.4));
const feet = (color, gap, depth) => [-1, 1].flatMap((a) => [-1, 1].map((b) => box(0.14, 0.16, 0.16, color, a * gap, 0.08, b * depth, 0.06)));
const PETS = {
  chick: () => [box(0.56, 0.54, 0.52, '#FFD166', 0, 0.4, 0, 0.22), ball(0.12, '#F2B63C', -0.3, 0.38, 0, 0.5, 1.1, 1), ball(0.12, '#F2B63C', 0.3, 0.38, 0, 0.5, 1.1, 1), { geo: new THREE.CylinderGeometry(0, 0.08, 0.14, 12).rotateX(1.57), color: '#E8854A', at: [0, 0.42, 0.32] }, ball(0.05, '#F2B63C', 0, 0.71, 0, 0.8, 1.6, 0.8), ...eyes(0.5, 0.245, 0.13), ...cheeks(0.41, 0.24, 0.2), box(0.12, 0.12, 0.18, '#E8854A', -0.12, 0.06, 0.03, 0.05), box(0.12, 0.12, 0.18, '#E8854A', 0.12, 0.06, 0.03, 0.05)],
  cat: () => [box(0.42, 0.36, 0.62, '#A39BC9', 0, 0.32, -0.16, 0.16), box(0.56, 0.46, 0.44, '#A39BC9', 0, 0.62, 0.22, 0.18), cone(0.01, 0.1, 0.18, '#8E86B5', -0.18, 0.89, 0.2), cone(0.01, 0.1, 0.18, '#8E86B5', 0.18, 0.89, 0.2), ...eyes(0.65, 0.43, 0.13), ...cheeks(0.55, 0.41, 0.19), ball(0.03, '#F29BB8', 0, 0.58, 0.45), box(0.1, 0.46, 0.1, '#8E86B5', 0, 0.6, -0.48, 0.05), ...feet('#8E86B5', 0.13, 0.2)],
  frog: () => [box(0.7, 0.42, 0.6, '#7FD06B', 0, 0.28, 0, 0.2), ball(0.15, '#6CBF5B', -0.2, 0.52, 0.14), ball(0.15, '#6CBF5B', 0.2, 0.52, 0.14), ball(0.2, '#CBEFB6', 0, 0.2, 0.2, 1.2, 0.8, 0.6), ...eyes(0.55, 0.27, 0.2, 0.055), ...cheeks(0.36, 0.28, 0.24), ...feet('#6CBF5B', 0.27, 0.18)],
  fox: () => [box(0.42, 0.38, 0.66, '#EE8648', 0, 0.36, -0.16, 0.16), box(0.56, 0.46, 0.44, '#EE8648', 0, 0.68, 0.22, 0.18), ball(0.2, '#FFF3E2', 0, 0.58, 0.32, 1.1, 0.7, 0.75), ball(0.04, INK, 0, 0.62, 0.48), cone(0.01, 0.1, 0.22, '#C9562F', -0.19, 0.97, 0.2), cone(0.01, 0.1, 0.22, '#C9562F', 0.19, 0.97, 0.2), ...eyes(0.74, 0.43, 0.14), ball(0.17, '#EE8648', 0, 0.5, -0.56, 0.9, 0.9, 1.5), ball(0.12, '#FFF3E2', 0, 0.54, -0.78), ...feet('#8A4A2C', 0.13, 0.2)],
  dragon: () => [box(0.56, 0.52, 0.7, '#9A78DD', 0, 0.44, -0.1, 0.22), box(0.6, 0.48, 0.48, '#9A78DD', 0, 0.9, 0.24, 0.2), ball(0.2, '#C4ADF0', 0, 0.8, 0.4, 1.1, 0.7, 0.6), ball(0.22, '#C4ADF0', 0, 0.42, 0.14, 1, 1, 0.7), cone(0.01, 0.07, 0.2, '#FFC94D', -0.16, 1.2, 0.2), cone(0.01, 0.07, 0.2, '#FFC94D', 0.16, 1.2, 0.2), ...eyes(0.97, 0.46, 0.15, 0.055), box(0.5, 0.08, 0.36, '#7ADABC', -0.44, 0.74, -0.14, 0.035), box(0.5, 0.08, 0.36, '#7ADABC', 0.44, 0.74, -0.14, 0.035), ball(0.13, '#9A78DD', 0, 0.3, -0.54, 0.9, 0.9, 2), ...feet('#7C5BC2', 0.18, 0.2)],
};
function heroParts(skin, crown) {
  const [main, band, hat] = SKINS[skin] || SKINS[0];
  return [
    box(0.2, 0.3, 0.24, '#5B4F86', -0.13, 0.15, 0, 0.08), box(0.2, 0.3, 0.24, '#5B4F86', 0.13, 0.15, 0, 0.08),
    cone(0.2, 0.46, 0.62, main, 0, 0.58, 0), cone(0.43, 0.475, 0.09, band, 0, 0.36, 0), cone(0.31, 0.345, 0.06, band, 0, 0.6, 0),
    box(0.62, 0.54, 0.54, '#E9B083', 0, 1.1, 0, 0.22), ...eyes(1.1, 0.265, 0.13, 0.05), ...cheeks(1, 0.25, 0.2),
    ...(crown ? [cone(0.3, 0.28, 0.16, '#FFC94D', 0, 1.42, 0), ...[0, 1, 2, 3, 4].map((i) => cone(0.01, 0.07, 0.18, '#FFC94D', Math.sin(i * 1.257) * 0.23, 1.57, Math.cos(i * 1.257) * 0.23))]
      : [ball(0.36, hat, 0, 1.24, -0.02, 1, 0.85, 0.95), cone(0.365, 0.37, 0.09, band, 0, 1.27, -0.02), ball(0.08, band, 0, 1.57, -0.02), box(0.12, 0.34, 0.24, hat, -0.34, 1.08, 0, 0.06), box(0.12, 0.34, 0.24, hat, 0.34, 1.08, 0, 0.06)]),
  ];
}

// Soft cube edges without extra triangles: the shader bends the light near each edge.
// aEdge: 1 = open corner, 0 = inner corner, in between = seam with a neighbour on the same plane.
function clayBlocks(options) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...options });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFace; attribute vec4 aEdge; attribute vec3 aAxis;\nvarying vec2 vFace; varying vec4 vEdge; varying vec3 vAxisU; varying vec3 vAxisV;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = aFace; vEdge = aEdge; vAxisU = normalMatrix * aAxis; vAxisV = normalMatrix * cross(normal, aAxis);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFace; varying vec4 vEdge; varying vec3 vAxisU; varying vec3 vAxisV;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 edgeKind = vec2(vFace.x > 0.0 ? vEdge.x : vEdge.y, vFace.y > 0.0 ? vEdge.z : vEdge.w);
        vec2 grain = fwidth(vFace);
        float near = 1.0 - smoothstep(0.12, 0.6, max(grain.x, grain.y));
        vec2 rim = (1.0 - smoothstep(vec2(0.0), vec2(0.2) + grain, 1.0 - abs(vFace))) * near;
        vec2 bend = rim * edgeKind;
        vec2 open = step(0.9, edgeKind) * rim;
        vec2 seam = bend * (1.0 - step(0.9, edgeKind));
        diffuseColor.rgb *= 1.0 + 0.1 * max(open.x, open.y) - 0.26 * max(seam.x, seam.y);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(normal + normalize(vAxisU) * sign(vFace.x) * bend.x * 0.85 + normalize(vAxisV) * sign(vFace.y) * bend.y * 0.85);`);
  };
  return material;
}

export function createWorld(canvas, controls, handlers) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  // Quality steps down by itself on slow devices: shadows first, then resolution.
  // ?quality=high or ?quality=low pins the level; tests use it.
  const fixedQuality = new URLSearchParams(location.search).get('quality');
  let quality = fixedQuality === 'low' ? 0 : 2;
  const ratio = () => Math.min(window.devicePixelRatio || 1, [1, 1.25, 1.5][quality]);
  renderer.setPixelRatio(ratio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 260);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const atlas = buildAtlas();
  const texture = new THREE.CanvasTexture(atlas.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const blockMat = clayBlocks({ map: texture });
  const glassMat = clayBlocks({ map: texture, transparent: true, opacity: 0.55, depthWrite: false });
  const plainMat = new THREE.MeshLambertMaterial({ map: texture });
  const shared = new Set([blockMat, glassMat, plainMat, clayMat, faceMat]);

  const hemi = new THREE.HemisphereLight();
  const sunLight = new THREE.DirectionalLight();
  sunLight.position.set(MID - 34, 58, MID + 26);
  sunLight.target.position.set(MID, 4, MID);
  sunLight.castShadow = quality > 0;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 10, far: 130 });
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.05;
  scene.add(hemi, sunLight, sunLight.target);

  let terrain = null;
  let kid = null;
  let mode = 'ambient';
  let brush = 'grass';
  let beacons = [];
  let pets = [];
  let avatar = null;
  let held = null;
  let plants = null;
  const chunks = new Map();
  const grid = new Uint8Array(SIZE * SIZE * HEIGHT); // block id per cell
  const mine = new Uint8Array(SIZE * SIZE * HEIGHT); // 1 = placed by the child

  const idAt = (x, y, z) => (inBounds(x, y, z) ? grid[cellIndex(x, y, z)] : 0);
  const solid = (x, y, z) => idAt(x, y, z) !== 0;
  const opaque = (x, y, z) => { const b = idAt(x, y, z); return b !== 0 && b !== GLASS; };

  function setCell(key, block, own) {
    const i = cellIndex(...key.split(',').map(Number));
    grid[i] = block ? ID[block] : 0;
    mine[i] = own ? 1 : 0;
  }

  // The hills show broad woven bands of clay and ochre, like terraces.
  function tileFor(name, own, y, face) {
    if (own) return faceTile(name, face);
    if (name === 'dirt') return y % 2 ? 'clay' : 'dirtBand';
    if (name === 'stone') return y % 2 ? 'stone' : 'stoneBand';
    return faceTile(name, face);
  }

  // One mesh per 16 × 16 column of the map, so an edit only rebuilds its own corner.
  function meshChunk(cx, cz, glass) {
    const out = { pos: [], normal: [], uv: [], color: [], face: [], edge: [], axis: [], index: [] };
    for (let y = 0; y < HEIGHT; y++) for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      const i = cellIndex(x, y, z);
      const id = grid[i];
      if (!id || (id === GLASS) !== glass) continue;
      const own = mine[i];
      const vary = 1 + (((x * 73 + y * 179 + z * 283) % 13) / 13 - 0.5) * 0.05 + (own ? 0 : (y - GROUND) * 0.006);
      for (const { n, u, v, face } of SIDES) {
        const q = [x + n[0], y + n[1], z + n[2]];
        if (q[1] < 0 || opaque(...q) || (glass && idAt(...q) === GLASS)) continue;
        const t = atlas.uv[tileFor(NAMES[id], own, y, face)];
        const start = out.pos.length / 3;
        const edge = [[u, 1], [u, -1], [v, 1], [v, -1]].map(([a, s]) => {
          if (opaque(q[0] + a[0] * s, q[1] + a[1] * s, q[2] + a[2] * s)) return 0;
          const beside = [x + a[0] * s, y + a[1] * s, z + a[2] * s];
          if (!opaque(...beside)) return 1;
          return own || mine[cellIndex(...beside)] ? 0.6 : 0.3;
        });
        const ao = [];
        for (const [su, sv] of CORNERS) {
          for (let k = 0; k < 3; k++) out.pos.push([x, y, z][k] + 0.5 + 0.5 * (n[k] + su * u[k] + sv * v[k]));
          const occ = (a, b) => (opaque(q[0] + a * u[0] + b * v[0], q[1] + a * u[1] + b * v[1], q[2] + a * u[2] + b * v[2]) ? 1 : 0);
          const s1 = occ(su, 0);
          const s2 = occ(0, sv);
          const level = s1 && s2 ? 0 : 3 - s1 - s2 - occ(su, sv);
          ao.push(level);
          const dark = [0.42, 0.27, 0.13, 0][level];
          out.color.push(vary * (1 - dark), vary * (1 - dark * 1.12), vary * (1 - dark * 0.72)); // shade leans to plum, never black
          out.normal.push(...n);
          out.axis.push(...u);
          out.face.push(su, sv);
          out.edge.push(...edge);
          out.uv.push(su < 0 ? t.u0 : t.u1, sv < 0 ? t.v0 : t.v1);
        }
        // Flip the split diagonal so the shading stays smooth.
        out.index.push(...(ao[0] + ao[2] >= ao[1] + ao[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0]).map((k) => start + k));
      }
    }
    if (!out.index.length) return null;
    const geo = new THREE.BufferGeometry();
    const put = (name, data, size) => geo.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    put('position', out.pos, 3); put('normal', out.normal, 3); put('uv', out.uv, 2); put('color', out.color, 3);
    put('aFace', out.face, 2); put('aEdge', out.edge, 4); put('aAxis', out.axis, 3);
    geo.setIndex(out.index);
    const m = new THREE.Mesh(geo, glass ? glassMat : blockMat);
    m.castShadow = !glass;
    m.receiveShadow = true;
    return m;
  }

  function drop(object) {
    if (!object) return;
    object.removeFromParent();
    object.traverse((o) => { if (!o.isSprite) o.geometry?.dispose(); if (o.material && !shared.has(o.material)) o.material.dispose(); });
  }

  function rebuildChunk(key) {
    const [cx, cz] = key.split(',').map(Number);
    if (cx < 0 || cz < 0 || cx >= SIZE / CHUNK || cz >= SIZE / CHUNK) return;
    chunks.get(key)?.forEach(drop);
    const meshes = [meshChunk(cx, cz, false), meshChunk(cx, cz, true)].filter(Boolean);
    if (meshes.length) scene.add(...meshes);
    chunks.set(key, meshes);
    renderer.shadowMap.needsUpdate = true;
  }

  function loadTerrain() {
    grid.fill(0);
    mine.fill(0);
    for (const [key, block] of terrain.blocks) setCell(key, block, false);
    for (const [key, block] of Object.entries(kid.build)) setCell(key, block, true);
    for (let cx = 0; cx < SIZE / CHUNK; cx++) for (let cz = 0; cz < SIZE / CHUNK; cz++) rebuildChunk(`${cx},${cz}`);
    drop(plants);
    const parts = [];
    for (const f of terrain.plants) {
      const x = f.x + 0.5;
      const z = f.z + 0.5;
      if (f.kind === 'tuft') parts.push(cone(0.01, 0.07, 0.34, '#3E967A', x - 0.12, f.y + 0.17, z, 0.2), cone(0.01, 0.08, 0.5, '#4DAA8B', x + 0.04, f.y + 0.25, z + 0.06), cone(0.01, 0.07, 0.3, '#3E967A', x + 0.16, f.y + 0.15, z - 0.06, -0.25));
      else parts.push(cone(0.025, 0.035, 0.36, '#3E967A', x, f.y + 0.18, z), ball(0.15, f.kind === 'flowerRed' ? '#F2766B' : '#C9A6F2', x, f.y + 0.4, z, 1, 0.6, 1), ball(0.07, '#FFE08A', x, f.y + 0.49, z, 1, 0.6, 1));
    }
    plants = parts.length ? sculpt(parts) : null;
    if (plants) { plants.receiveShadow = true; scene.add(plants); }
  }

  // Applies only what changed since the last update. Returns the changed cells.
  function applyBuild(before, after) {
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]);
    const dirty = new Set();
    for (const key of changed) {
      setCell(key, after[key] ?? terrain.blocks.get(key), Boolean(after[key]));
      const [x, , z] = key.split(',').map(Number);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) dirty.add(`${Math.floor((x + dx) / CHUNK)},${Math.floor((z + dz) / CHUNK)}`);
    }
    dirty.forEach(rebuildChunk);
    return changed;
  }

  // ---- water: one sheet with slow light bands ----
  const waterClock = { value: 0 };
  const waterMat = new THREE.MeshLambertMaterial({ color: '#4FB3D9', transparent: true, opacity: 0.82, depthWrite: false });
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterClock;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xy;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot; uniform float uTime;').replace('#include <color_fragment>', `#include <color_fragment>
      float wave = sin(vSpot.x * 1.7 + sin(vSpot.y * 1.1 + uTime * 0.6) * 1.4 + uTime * 0.5) * sin(vSpot.y * 1.3 - uTime * 0.4);
      diffuseColor.rgb += smoothstep(0.55, 0.95, wave) * 0.22;`);
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(SIZE / 2, WATER - 0.22, SIZE / 2);
  water.receiveShadow = true;
  scene.add(water);

  // ---- sky ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(MID, 0, MID);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ fog: false }));
  sun.position.copy(sunLight.position).sub(sunLight.target.position).setLength(165).add(sunLight.target.position);
  sun.lookAt(sunLight.target.position);
  const cloudMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, fog: false });
  const cloudParts = [];
  for (let i = 0; i < 14; i++) {
    const at = [(i * 41) % 150 - 50, 32 + (i % 4) * 3, (i * 67) % 150 - 50];
    for (let j = 0; j < 4; j++) cloudParts.push(ball(2.6 + ((i + j) % 3) * 0.7, '#fff', at[0] + j * 3 - 4.5, at[1] + (j % 2) * 0.5, at[2] + ((i * j) % 3) - 1, 1.3, 0.5, 1));
  }
  const clouds = sculpt(cloudParts, cloudMat);
  const stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 220 }, (_, i) => {
    const h = 0.16 + Math.abs((Math.sin(i * 91.7) * 43758.5) % 1) * 0.8;
    const a = Math.abs((Math.sin(i * 12.9) * 24634.6) % 1) * Math.PI * 2;
    const flat = Math.sqrt(1 - h * h);
    return new THREE.Vector3(MID + Math.cos(a) * flat * 170, h * 170, MID + Math.sin(a) * flat * 170);
  })), new THREE.PointsMaterial({ color: '#FFF3E2', size: 2.5, sizeAttenuation: false, fog: false }));
  scene.add(sky, sun, clouds, stars);

  let phaseNow = null;
  function paintSky() {
    const hour = new Date().getHours();
    const name = hour >= 7 && hour < 17 ? 'day' : hour >= 5 && hour < 19 ? 'dusk' : 'night';
    if (name === phaseNow) return;
    phaseNow = name;
    const look = PHASES[name];
    const heights = sky.geometry.attributes.position;
    const low = new THREE.Color(look.horizon);
    const high = new THREE.Color(look.top);
    const colors = [];
    for (let i = 0; i < heights.count; i++) {
      const mix = low.clone().lerp(high, Math.min(1, Math.max(0, heights.getY(i) / 95)) ** 0.7);
      colors.push(mix.r, mix.g, mix.b);
    }
    sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    scene.fog = new THREE.Fog(low, 34, 105);
    stars.visible = name === 'night';
    sun.material.color.set(name === 'night' ? '#F4F0FF' : name === 'dusk' ? '#FFD08A' : '#FFF6D8');
    cloudMat.color.set(look.cloud);
    hemi.color.set(look.sky);
    hemi.groundColor.set(look.ground);
    hemi.intensity = look.fill;
    sunLight.color.set(look.sun);
    sunLight.intensity = look.sunPower;
    renderer.shadowMap.needsUpdate = true;
  }

  // ---- shared soft shapes ----
  const softSpot = (() => {
    const cnv = document.createElement('canvas');
    cnv.width = cnv.height = 64;
    const ctx = cnv.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(43,33,69,.5)');
    g.addColorStop(1, 'rgba(43,33,69,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cnv);
  })();
  const glow = (() => {
    const cnv = document.createElement('canvas');
    cnv.width = 4;
    cnv.height = 64;
    const ctx = cnv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,.75)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 64);
    return new THREE.CanvasTexture(cnv);
  })();
  function spot(size) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: softSpot, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.02;
    return m;
  }
  const badges = new Map();
  function badgeTexture(icon, state) {
    const key = `${icon}|${state}`;
    if (!badges.has(key)) {
      const image = new Image(192, 192);
      const t = new THREE.Texture(image);
      t.colorSpace = THREE.SRGBColorSpace;
      image.onload = () => { t.needsUpdate = true; };
      image.src = badgeUri(icon, state);
      badges.set(key, t);
    }
    return badges.get(key);
  }

  // ---- mission crystals: one per daily mission, in an arc in front of the start point ----
  function buildBeacons(list) {
    for (const b of beacons) drop(b.group);
    beacons = list.slice(0, 8).map((m, i, all) => {
      const angle = (i - (all.length - 1) / 2) * 0.42;
      const x = MID + Math.sin(angle) * 6;
      const z = SIZE / 2 + 7.5 - Math.cos(angle) * 6;
      const color = { todo: '#CDBBF0', wait: '#FFB733', done: '#3FD0A0' }[m.state];
      const group = new THREE.Group();
      const base = sculpt([cone(0.5, 0.58, 0.2, '#D9795D', 0, 0.1, 0), cone(0.38, 0.44, 0.16, '#F3D9A0', 0, 0.27, 0), cone(0.26, 0.32, 0.14, '#D9795D', 0, 0.41, 0)]);
      base.castShadow = base.receiveShadow = true;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.3).scale(1, 1.35, 1), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.38, flatShading: true }));
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: badgeTexture(m.icon, m.state), fog: false }));
      badge.scale.set(0.72, 0.72, 1);
      badge.position.y = 1.95;
      const touch = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 1.5));
      touch.position.y = 1.3;
      touch.visible = false;
      group.add(base, gem, badge, touch);
      if (m.state !== 'todo') {
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color, map: glow, transparent: true, opacity: m.state === 'done' ? 0.65 : 0.35, depthWrite: false, fog: false, side: THREE.DoubleSide }));
        beam.position.y = 3.9;
        group.add(beam);
      }
      group.position.set(x, GROUND, z);
      scene.add(group);
      return { ...m, group, gem, touch, x };
    });
    renderer.shadowMap.needsUpdate = true;
  }

  function buildCompanions(k) {
    for (const p of pets) drop(p.group);
    pets = k.pets.map((id, i) => {
      const group = new THREE.Group();
      group.add(sculpt(PETS[id](), faceMat), spot(1.1));
      const home = [MID + Math.cos(i * 1.7 + 0.6) * 2.6, SIZE / 2 + 3.5 + Math.sin(i * 1.7 + 0.6) * 2.6];
      group.position.set(home[0], GROUND, home[1]);
      scene.add(group);
      return { group, home, phase: i * 2.1 };
    });
    drop(avatar);
    avatar = new THREE.Group();
    avatar.add(sculpt(heroParts(k.skin, k.gear.includes('crown')), faceMat), spot(1.5));
    avatar.position.set(MID, GROUND, SIZE / 2 + 3.5);
    scene.add(avatar);
  }

  function setHeld() {
    drop(held);
    if (brush) {
      const geo = rounded(0.13, 0.13, 0.13, 0.018);
      const uv = geo.attributes.uv;
      [1, 1, 0, 2, 1, 1].forEach((face, f) => {
        const t = atlas.uv[faceTile(brush, face)];
        for (let i = f * 36; i < f * 36 + 36; i++) uv.setXY(i, t.u0 + uv.getX(i) * (t.u1 - t.u0), t.v0 + uv.getY(i) * (t.v1 - t.v0));
      });
      held = new THREE.Mesh(geo, plainMat);
    } else {
      held = sculpt([cone(0.014, 0.016, 0.26, '#A9714B', 0, 0, 0), box(0.17, 0.1, 0.1, '#7C5BC2', 0, 0.15, 0, 0.035), box(0.05, 0.108, 0.108, '#A98BE6', 0.05, 0.15, 0, 0.025)]);
    }
    held.rotation.set(0.35, -0.6, brush ? 0 : -0.35);
    held.visible = mode === 'play';
    placeHeld();
    camera.add(held);
  }
  const placeHeld = () => held?.position.set(Math.min(0.36, 0.36 * camera.aspect), camera.aspect < 0.8 ? -0.12 : -0.25, -0.7);

  // ---- placement feedback ----
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), new THREE.LineBasicMaterial({ color: '#FFF8EC', transparent: true, opacity: 0.95 }));
  outline.visible = false;
  const settle = new THREE.Mesh(rounded(1, 1, 1, 0.12), new THREE.MeshBasicMaterial({ color: '#FFF8EC', transparent: true, depthWrite: false }));
  settle.visible = false;
  const crumbs = Array.from({ length: 6 }, () => new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshLambertMaterial()));
  for (const m of crumbs) { m.visible = false; scene.add(m); }
  scene.add(outline, settle);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let puff = null;
  function burst(key, color) {
    if (still.matches) return;
    const at = key.split(',').map((v) => Number(v) + 0.5);
    settle.position.set(...at);
    crumbs.forEach((m, i) => { m.material.color.set(color); m.position.set(at[0], at[1] - 0.3, at[2]); m.userData.v = [Math.cos(i * 1.05) * 1.7, 2 + (i % 3) * 0.5, Math.sin(i * 1.05) * 1.7]; });
    puff = 0;
  }
  function animatePuff(dt) {
    if (puff === null) return;
    puff += dt;
    const k = Math.min(1, puff / 0.18);
    settle.visible = k < 1;
    settle.scale.setScalar(1.16 - 0.14 * k);
    settle.material.opacity = 0.6 * (1 - k);
    for (const m of crumbs) {
      m.visible = puff < 0.45;
      m.userData.v[1] -= 9 * dt;
      m.position.x += m.userData.v[0] * dt;
      m.position.y += m.userData.v[1] * dt;
      m.position.z += m.userData.v[2] * dt;
      m.scale.setScalar(Math.max(0.01, 1 - puff / 0.45));
    }
    if (puff > 0.45) puff = null;
  }

  // ---- first person ----
  const player = { pos: [...SPAWN], vy: 0, yaw: 0, pitch: -0.12, keys: new Set() };
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  const collides = (x, y, z) => {
    for (let cx = Math.floor(x - HALF); cx <= Math.floor(x + HALF); cx++) {
      for (let cy = Math.floor(y); cy <= Math.floor(y + 1.7); cy++) {
        for (let cz = Math.floor(z - HALF); cz <= Math.floor(z + HALF); cz++) if (solid(cx, cy, cz)) return true;
      }
    }
    return false;
  };

  function walk(dt) {
    const k = player.keys;
    const forward = Math.max(-1, Math.min(1, (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0) - stick.y));
    const strafe = Math.max(-1, Math.min(1, (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0) + stick.x));
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const move = [(-sin * forward + cos * strafe) * 4.2 * dt, (-cos * forward - sin * strafe) * 4.2 * dt];
    const p = player.pos;
    const grounded = collides(p[0], p[1] - 0.05, p[2]);
    for (const [axis, amount] of [[0, move[0]], [2, move[1]]]) {
      if (!amount) continue;
      const next = [...p];
      next[axis] = Math.min(SIZE - 0.5, Math.max(0.5, next[axis] + amount));
      if (!collides(...next)) p[axis] = next[axis];
      else if (grounded && !collides(next[0], next[1] + 1.02, next[2])) { p[axis] = next[axis]; p[1] += 1.02; } // step up
    }
    if (k.has('jump') && grounded) player.vy = 7.2;
    player.vy = Math.max(-18, player.vy - 20 * dt);
    const y = p[1] + player.vy * dt;
    if (!collides(p[0], y, p[2])) p[1] = y;
    else { if (player.vy < 0) p[1] = Math.floor(y) + 1; player.vy = 0; }
    if (p[1] < 0) reset();
  }

  function reset() {
    player.pos = [...SPAWN];
    player.vy = 0;
    player.yaw = 0;
    player.pitch = -0.12;
    // Never spawn inside something the child built there.
    while (terrain && collides(...player.pos) && player.pos[1] < HEIGHT) player.pos[1] += 1;
  }

  // What a tap at this point of the screen would do.
  function aim(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
    const o = ray.ray.origin.toArray();
    const found = raycast((x, y, z) => inBounds(x, y, z) && solid(x, y, z), o, ray.ray.direction.toArray(), 9);
    const crystal = ray.intersectObjects(beacons.map((b) => b.touch), false)[0];
    if (crystal && (!found || crystal.distance < Math.hypot(...found.hit.map((c, i) => c + 0.5 - o[i])))) return { mission: beacons.find((b) => b.touch === crystal.object).id };
    if (!found) return null;
    if (!brush) return { cell: found.hit, take: true, allowed: Boolean(mine[cellIndex(...found.hit)]) };
    if (!found.prev || !inBounds(...found.prev) || solid(...found.prev)) return null;
    const [x, y, z] = found.prev;
    const p = player.pos;
    const insideMe = x + 1 > p[0] - HALF && x < p[0] + HALF && z + 1 > p[2] - HALF && z < p[2] + HALF && y + 1 > p[1] && y < p[1] + 1.75;
    return insideMe ? null : { cell: found.prev, allowed: true };
  }
  function showOutline(x, y) {
    const target = mode === 'play' && x !== null ? aim(x, y) : null;
    outline.visible = Boolean(target?.cell && target.allowed);
    if (outline.visible) outline.position.set(...target.cell.map((v) => v + 0.5));
  }
  function tap(x, y) {
    const target = aim(x, y);
    if (!target) return;
    if (target.mission) handlers.onMission(target.mission);
    else if (!target.allowed) handlers.onFixed();
    else handlers.onBlock(...target.cell, target.take ? null : brush);
  }

  // ---- input: a thumb-stick appears under the left thumb, the rest of the screen looks around ----
  const ring = controls.querySelector('.stick');
  const knob = ring.firstElementChild;
  const REACH = 52;
  let drag = null;
  function moveStick(e) {
    let dx = e.clientX - stick.ox;
    let dy = e.clientY - stick.oy;
    const length = Math.hypot(dx, dy);
    if (length > REACH) { dx *= REACH / length; dy *= REACH / length; }
    const live = length < 8 ? 0 : 1;
    stick.x = (dx / REACH) * live;
    stick.y = (dy / REACH) * live;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function releaseStick() {
    Object.assign(stick, { id: null, x: 0, y: 0 });
    ring.classList.remove('live');
    ring.style.transform = '';
    knob.style.transform = '';
  }
  const isTap = (g, e) => Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 12 && e.timeStamp - g.time < 350;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'play') return;
    canvas.setPointerCapture(e.pointerId);
    const start = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, time: e.timeStamp };
    if (e.pointerType !== 'mouse' && stick.id === null && e.clientX < window.innerWidth * 0.4 && e.clientY > window.innerHeight * 0.45) {
      Object.assign(stick, start, { ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      const r = ring.getBoundingClientRect();
      ring.classList.add('live');
      ring.style.transform = `translate(${e.clientX - r.x - r.width / 2}px, ${e.clientY - r.y - r.height / 2}px)`;
    } else if (!drag) {
      drag = start;
      showOutline(e.clientX, e.clientY);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.id) { moveStick(e); handlers.onHint?.('walk'); return; }
    if (!drag) { if (e.pointerType === 'mouse') showOutline(e.clientX, e.clientY); return; }
    if (e.pointerId !== drag.id) return;
    player.yaw += (e.clientX - drag.x) * 0.005;
    player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch + (e.clientY - drag.y) * 0.004));
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) >= 12) { outline.visible = false; handlers.onHint?.('look'); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId === stick.id) {
      const quick = isTap(stick, e);
      releaseStick();
      if (quick) tap(e.clientX, e.clientY);
    } else if (drag && e.pointerId === drag.id) {
      const quick = isTap(drag, e);
      drag = null;
      outline.visible = false;
      if (quick) tap(e.clientX, e.clientY);
    }
  });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === stick.id) releaseStick(); else { drag = null; outline.visible = false; } });
  canvas.addEventListener('pointerleave', () => { if (!drag) outline.visible = false; });
  const jump = controls.querySelector('[data-move="jump"]');
  jump.addEventListener('pointerdown', (e) => { e.preventDefault(); jump.setPointerCapture(e.pointerId); player.keys.add('jump'); });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) jump.addEventListener(end, () => player.keys.delete('jump'));
  jump.addEventListener('contextmenu', (e) => e.preventDefault());

  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump' };
  window.addEventListener('keydown', (e) => {
    if (mode !== 'play' || document.querySelector('dialog[open]')) return;
    const onButton = e.target instanceof Element && e.target.closest('button, input, select, a');
    if (e.code === 'Enter' && !onButton) { const r = canvas.getBoundingClientRect(); tap(r.x + r.width / 2, r.y + r.height / 2); return; }
    if (!KEYS[e.code] || (onButton && e.code === 'Space')) return;
    e.preventDefault();
    player.keys.add(KEYS[e.code]);
    handlers.onHint?.('walk');
  });
  window.addEventListener('keyup', (e) => player.keys.delete(KEYS[e.code]));
  window.addEventListener('blur', () => { player.keys.clear(); releaseStick(); drag = null; });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; });

  // ---- loop ----
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(ratio());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = mode === 'play' ? 68 : camera.aspect > 2.4 ? 30 : 48;
    camera.updateProjectionMatrix();
    placeHeld();
  }
  new ResizeObserver(resize).observe(canvas);

  const slow = { time: 0, frames: 0 };
  function watchSpeed(gap) {
    if (fixedQuality || quality === 0 || gap > 250) return;
    slow.time += gap;
    if (++slow.frames < 90) return;
    const average = slow.time / slow.frames;
    Object.assign(slow, { time: 0, frames: 0 });
    if (average < 26 || drag || stick.id !== null) return; // never change mid-gesture
    quality--;
    sunLight.castShadow = false;
    resize();
  }

  const goal = { pos: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const glide = { time: 1, pos: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const rig = new THREE.PerspectiveCamera();
  rig.rotation.order = 'YXZ';
  let last = performance.now();
  let paused = false;
  function frame(now) {
    requestAnimationFrame(frame);
    // Behind the menus the scene runs slower, to save battery.
    if (!kid || paused || document.hidden || now - last < (mode === 'play' ? 0 : 60)) return;
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000);
    last = now;
    const t = still.matches ? 0 : now / 1000;
    if (mode === 'play') {
      watchSpeed(gap);
      walk(dt);
      rig.position.set(player.pos[0], player.pos[1] + EYE, player.pos[2]);
      rig.rotation.set(player.pitch, player.yaw, 0);
    } else {
      const a = Math.sin(t * 0.08) * 0.5;
      const wide = camera.aspect > 2.4;
      rig.position.set(MID + Math.sin(a) * 8, GROUND + (wide ? 1.7 : 2.6), SIZE / 2 + 3.5 + Math.cos(a) * (wide ? 6.5 : 8));
      rig.lookAt(MID, GROUND + (wide ? 1 : 1.6), SIZE / 2 + 3.5);
    }
    goal.pos.copy(rig.position);
    goal.turn.copy(rig.quaternion);
    glide.time = Math.min(1, glide.time + dt / 0.9);
    const k = glide.time * glide.time * (3 - 2 * glide.time);
    camera.position.lerpVectors(glide.pos, goal.pos, k);
    camera.quaternion.slerpQuaternions(glide.turn, goal.turn, k);
    if (held) held.visible = mode === 'play' && glide.time > 0.85;
    for (const b of beacons) { b.gem.rotation.y = t * 0.8 + b.x; b.gem.position.y = 1.05 + Math.sin(t * 1.8 + b.x) * 0.06; }
    for (const p of pets) {
      const a = t * 0.35 + p.phase;
      p.group.position.set(p.home[0] + Math.cos(a) * 0.9, GROUND, p.home[1] + Math.sin(a) * 0.9);
      p.group.children[0].position.y = Math.abs(Math.sin(t * 4 + p.phase)) * 0.1;
      p.group.rotation.y = -a;
    }
    if (avatar?.visible) { avatar.children[0].scale.y = 1 + Math.sin(t * 2.2) * 0.015; avatar.rotation.y = Math.sin(t * 0.08) * 0.5; }
    clouds.position.x = Math.sin(t * 0.01) * 20;
    waterClock.value = t;
    animatePuff(dt);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  let signature = {};
  let lastBuild = {};
  return {
    // Called after every state change; rebuilds only what changed.
    update(next, { missions, play, selected, asleep = false }) {
      const sig = { kid: next.id, missions: JSON.stringify(missions), pets: JSON.stringify([next.pets, next.skin, next.gear.includes('crown')]), brush: selected };
      const newKid = sig.kid !== signature.kid;
      kid = next;
      if (newKid) { terrain = generate(next.id); loadTerrain(); reset(); } else {
        const changed = applyBuild(lastBuild, next.build);
        if (play && changed.length === 1) burst(changed[0], next.build[changed[0]] ? '#F3D9A0' : '#D9795D');
      }
      lastBuild = { ...next.build };
      if (newKid || sig.missions !== signature.missions) buildBeacons(missions);
      if (newKid || sig.pets !== signature.pets) buildCompanions(next);
      brush = selected;
      if (newKid || sig.brush !== signature.brush) setHeld();
      signature = sig;
      paused = asleep;
      const wanted = play ? 'play' : 'ambient';
      if (wanted !== mode) {
        mode = wanted;
        player.keys.clear();
        releaseStick();
        drag = null;
        outline.visible = false;
        glide.pos.copy(camera.position);
        glide.turn.copy(camera.quaternion);
        glide.time = still.matches || !play ? 1 : 0;
        if (play) reset();
      }
      resize();
      controls.hidden = !play;
      avatar.visible = !play;
      paintSky();
    },
    home: () => reset(),
    // Screen position of a world point; used by the automated test to tap real blocks.
    project(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
    },
    position: () => [...player.pos],
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, quality }),
  };
}
