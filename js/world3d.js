// The 3D world: terrain, the child's build, mission crystals, pets, sky, and first-person play.
import * as THREE from '../vendor/three.min.js';
import { buildAtlas, faceTile } from './textures.js';
import { iconUri } from './art.js';
import { SIZE, HEIGHT, GROUND, WATER, cellKey, inBounds, generate, raycast } from './terrain.js';

const EYE = 1.62;
const HALF = 0.28;
const SPAWN = [SIZE / 2 + 0.5, GROUND, SIZE / 2 + 7.5];
// n = face normal, u/v = texture axes (u × v = n), face = texture group, shade = fixed light.
const SIDES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], face: 1, shade: 0.8 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], face: 1, shade: 0.8 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], face: 1, shade: 0.9 },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], face: 1, shade: 0.7 },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], face: 0, shade: 1 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], face: 2, shade: 0.55 },
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const seeThrough = (b) => b === undefined || b === 'glass' || b === 'leaf' || b === 'blossom';
const SKINS = [[0x4a8fe0, 0x2d5ea8], [0xe0463c, 0xffd43b], [0x5aa83c, 0x8d5bd6], [0x8d5bd6, 0x6fe3e8], [0xf08a24, 0x4a8fe0], [0xf27ab0, 0x5aa83c]];

// ---- little box models (pets and hero) ----
function box(w, h, d, color, x, y, z) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const shades = [0.8, 0.8, 1, 0.55, 0.9, 0.7];
  const colors = [];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) colors.push(shades[f], shades[f], shades[f]);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, vertexColors: true }));
  mesh.position.set(x, y, z);
  mesh.userData.base = color;
  return mesh;
}

function model(parts) {
  const g = new THREE.Group();
  for (const p of parts) g.add(box(...p));
  return g;
}

const eyes = (y, z, gap = 0.12) => [[0.06, 0.07, 0.02, 0x1d1b26, -gap, y, z], [0.06, 0.07, 0.02, 0x1d1b26, gap, y, z]];
const legs = (color, h, gap, depth) => [-1, 1].flatMap((a) => [-1, 1].map((b) => [0.1, h, 0.1, color, a * gap, h / 2, b * depth]));
const PETS = {
  chick: () => model([[0.4, 0.36, 0.44, 0xffd43b, 0, 0.3, 0], [0.3, 0.28, 0.28, 0xffe36e, 0, 0.6, 0.18], [0.12, 0.08, 0.12, 0xf08a24, 0, 0.56, 0.37], ...eyes(0.65, 0.33, 0.08), [0.08, 0.14, 0.08, 0xf08a24, -0.1, 0.07, 0], [0.08, 0.14, 0.08, 0xf08a24, 0.1, 0.07, 0]]),
  cat: () => model([[0.36, 0.3, 0.6, 0x9aa0ad, 0, 0.36, -0.05], [0.4, 0.34, 0.3, 0xa8aebb, 0, 0.6, 0.32], [0.1, 0.12, 0.08, 0xf27ab0, -0.13, 0.82, 0.32], [0.1, 0.12, 0.08, 0xf27ab0, 0.13, 0.82, 0.32], ...eyes(0.64, 0.48), [0.08, 0.4, 0.08, 0x8a909d, 0, 0.6, -0.38], ...legs(0x8a909d, 0.22, 0.12, 0.22)]),
  frog: () => model([[0.6, 0.28, 0.5, 0x5cc44a, 0, 0.24, 0], [0.16, 0.16, 0.16, 0xffffff, -0.18, 0.46, 0.14], [0.16, 0.16, 0.16, 0xffffff, 0.18, 0.46, 0.14], ...eyes(0.47, 0.23, 0.18), [0.4, 0.04, 0.02, 0x2f7022, 0, 0.2, 0.26], ...legs(0x3f9e3a, 0.12, 0.28, 0.2)]),
  fox: () => model([[0.36, 0.32, 0.64, 0xf08a24, 0, 0.42, -0.04], [0.4, 0.34, 0.3, 0xf59a3a, 0, 0.68, 0.34], [0.18, 0.14, 0.14, 0xffffff, 0, 0.6, 0.54], [0.11, 0.16, 0.08, 0x5e3b20, -0.14, 0.92, 0.32], [0.11, 0.16, 0.08, 0x5e3b20, 0.14, 0.92, 0.32], ...eyes(0.74, 0.5), [0.2, 0.2, 0.36, 0xf08a24, 0, 0.52, -0.52], [0.21, 0.21, 0.14, 0xffffff, 0, 0.52, -0.74], ...legs(0x5e3b20, 0.28, 0.12, 0.24)]),
  dragon: () => model([[0.5, 0.46, 0.7, 0x8d5bd6, 0, 0.55, 0], [0.42, 0.36, 0.4, 0x9d6de4, 0, 0.92, 0.42], [0.3, 0.3, 0.02, 0xffd43b, 0, 0.5, 0.36], ...eyes(0.98, 0.63), [0.08, 0.18, 0.08, 0xffd43b, -0.13, 1.17, 0.36], [0.08, 0.18, 0.08, 0xffd43b, 0.13, 1.17, 0.36], [0.55, 0.06, 0.4, 0x5e38a0, -0.5, 0.82, -0.05], [0.55, 0.06, 0.4, 0x5e38a0, 0.5, 0.82, -0.05], [0.18, 0.16, 0.45, 0x7d4bc6, 0, 0.45, -0.55], ...legs(0x5e38a0, 0.32, 0.18, 0.22)]),
};

function hero(skin, crown) {
  const [shirt, hat] = SKINS[skin] || SKINS[0];
  const parts = [
    [0.22, 0.6, 0.24, 0x4a3a6a, -0.13, 0.3, 0], [0.22, 0.6, 0.24, 0x4a3a6a, 0.13, 0.3, 0],
    [0.54, 0.62, 0.3, shirt, 0, 0.91, 0], [0.15, 0.56, 0.18, shirt, -0.36, 0.93, 0], [0.15, 0.56, 0.18, shirt, 0.36, 0.93, 0],
    [0.5, 0.46, 0.46, 0xf2c195, 0, 1.46, 0], ...eyes(1.48, 0.24, 0.11), [0.56, 0.18, 0.52, hat, 0, 1.74, 0], [0.56, 0.08, 0.2, hat, 0, 1.66, 0.32],
  ];
  if (crown) for (const x of [-0.18, 0, 0.18]) parts.push([0.1, 0.18, 0.1, 0xffd43b, x, 1.9, 0]);
  return model(parts);
}

export function createWorld(canvas, controls, handlers) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 220);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const atlas = buildAtlas();
  const texture = new THREE.CanvasTexture(atlas.canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  const solidMat = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, alphaTest: 0.5 });
  const waterMat = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false });

  let terrain = null;
  let kid = null;
  let mode = 'ambient';
  let brush = 'grass';
  let beacons = [];
  let pets = [];
  let avatar = null;
  let terrainMesh = null;
  let waterMesh = null;
  let buildMesh = null;
  let held = null;
  let plantsGroup = null;

  const built = () => kid?.build ?? {};
  const blockAt = (x, y, z) => built()[cellKey(x, y, z)] ?? terrain.blocks.get(cellKey(x, y, z));
  const solid = (x, y, z) => blockAt(x, y, z) !== undefined;

  // ---- meshing with per-vertex ambient occlusion ----
  function mesh(cells, material, visible) {
    const pos = [];
    const uvs = [];
    const col = [];
    const index = [];
    for (const [key, block] of cells) {
      const p = key.split(',').map(Number);
      for (const side of SIDES) {
        const q = [p[0] + side.n[0], p[1] + side.n[1], p[2] + side.n[2]];
        if (!visible(block, q)) continue;
        const t = atlas.uv[faceTile(block, side.face)];
        const ao = [];
        const start = pos.length / 3;
        for (const [su, sv] of CORNERS) {
          for (let i = 0; i < 3; i++) pos.push(p[i] + 0.5 + 0.5 * (side.n[i] + su * side.u[i] + sv * side.v[i]));
          uvs.push(su < 0 ? t.u0 : t.u1, sv < 0 ? t.v0 : t.v1);
          const occ = (a, b) => (seeThrough(blockAt(q[0] + a * side.u[0] + b * side.v[0], q[1] + a * side.u[1] + b * side.v[1], q[2] + a * side.u[2] + b * side.v[2])) ? 0 : 1);
          const s1 = occ(su, 0);
          const s2 = occ(0, sv);
          const level = s1 && s2 ? 0 : 3 - s1 - s2 - occ(su, sv);
          ao.push(level);
          const light = side.shade * [0.5, 0.67, 0.83, 1][level];
          col.push(light, light, light);
        }
        // Flip the split diagonal so the shading stays smooth.
        const order = ao[0] + ao[2] >= ao[1] + ao[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
        index.push(...order.map((i) => start + i));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(index);
    return new THREE.Mesh(geo, material);
  }

  function drop(object) {
    if (!object) return;
    scene.remove(object);
    object.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== solidMat && o.material !== waterMat) o.material.dispose(); });
  }

  const exposed = (block, q) => {
    if (q[1] < 0) return false;
    const n = blockAt(...q);
    return seeThrough(n) && !(n === block && block === 'glass');
  };

  function rebuild() {
    drop(terrainMesh);
    drop(buildMesh);
    terrainMesh = mesh([...terrain.blocks].filter(([k]) => !built()[k]), solidMat, exposed);
    buildMesh = mesh(Object.entries(built()), solidMat, exposed);
    scene.add(terrainMesh, buildMesh);
    paintSky();
  }

  function buildScenery() {
    drop(waterMesh);
    drop(plantsGroup);
    const water = [];
    for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) if (!terrain.blocks.has(cellKey(x, WATER - 1, z))) water.push([cellKey(x, WATER - 1, z), 'water']);
    waterMesh = mesh(water, waterMat, (b, q) => q[1] === WATER);
    waterMesh.position.y = -0.15;
    plantsGroup = new THREE.Group();
    for (const p of terrain.plants) {
      const color = { tuft: 0x4fae3c, flowerRed: 0xff5a4d, flowerYellow: 0xffd93b }[p.kind];
      const plant = p.kind === 'tuft'
        ? model([[0.08, 0.35, 0.08, color, -0.12, 0.17, 0], [0.08, 0.5, 0.08, color, 0.05, 0.25, 0.08], [0.08, 0.28, 0.08, color, 0.14, 0.14, -0.1]])
        : model([[0.07, 0.34, 0.07, 0x3f9e3a, 0, 0.17, 0], [0.24, 0.18, 0.24, color, 0, 0.42, 0]]);
      plant.position.set(p.x + 0.5, p.y, p.z + 0.5);
      plantsGroup.add(plant);
    }
    scene.add(waterMesh, plantsGroup);
  }

  // ---- sky, sun, clouds ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(160, 16, 12), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(SIZE / 2, 0, SIZE / 2);
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: 0xfff3a0, fog: false }));
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(5 + ((i + j) % 3) * 2, 1.4, 3 + (j % 2) * 3), cloudMat);
      part.position.set(j * 3.2 - 5, (j % 2) * 0.4, ((i * j) % 3) - 1);
      cloud.add(part);
    }
    cloud.position.set((i * 37) % 120 - 36, 27 + (i % 4) * 2, (i * 53) % 120 - 36);
    clouds.add(cloud);
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 260 }, (_, i) => {
    const a = i * 2.39996;
    const h = 0.12 + ((i * 0.618034) % 1) * 0.86;
    const r = Math.sqrt(1 - h * h);
    return new THREE.Vector3(SIZE / 2 + Math.cos(a) * r * 150, h * 150, SIZE / 2 + Math.sin(a) * r * 150);
  })), new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }));
  scene.add(sky, sun, clouds, stars);

  let hourNow = null;
  function paintSky(force) {
    const hour = new Date().getHours();
    if (hour === hourNow && !force) { tint(); return; }
    hourNow = hour;
    const phase = hour >= 7 && hour < 17 ? 'day' : hour >= 5 && hour < 19 ? 'dusk' : 'night';
    const [top, horizon, light] = { day: [0x3f8ff0, 0xbfe6ff, 0xffffff], dusk: [0x4b4f9e, 0xffb27a, 0xffd9bd], night: [0x0b1035, 0x2b3a70, 0x8c9bd6] }[phase];
    const posAttr = sky.geometry.attributes.position;
    const colors = [];
    const a = new THREE.Color(horizon);
    const b = new THREE.Color(top);
    for (let i = 0; i < posAttr.count; i++) {
      const c = a.clone().lerp(b, Math.min(1, Math.max(0, posAttr.getY(i) / 90)));
      colors.push(c.r, c.g, c.b);
    }
    sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    scene.fog = new THREE.Fog(horizon, 30, 85);
    stars.visible = phase === 'night';
    sun.material.color.set(phase === 'night' ? 0xe8ecff : 0xfff3a0);
    sun.position.set(SIZE / 2 + 40, phase === 'dusk' ? 30 : 75, SIZE / 2 - 110);
    sun.lookAt(SIZE / 2, 10, SIZE / 2);
    cloudMat.color.set(light);
    scene.userData.light = new THREE.Color(light);
    tint();
  }
  function tint() {
    const light = scene.userData.light;
    if (!light) return;
    solidMat.color.copy(light);
    waterMat.color.copy(light);
    scene.traverse((o) => { if (o.userData.base !== undefined) o.material.color.set(o.userData.base).multiply(light); });
  }

  const icons = new Map();
  function iconTexture(name) {
    if (!icons.has(name)) {
      const image = new Image(128, 128);
      const t = new THREE.Texture(image);
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      image.onload = () => { t.needsUpdate = true; };
      image.src = iconUri(name);
      icons.set(name, t);
    }
    return icons.get(name);
  }

  // ---- mission crystals: one per daily mission, in an arc in front of the start point ----
  function buildBeacons(list) {
    for (const b of beacons) drop(b.group);
    beacons = list.slice(0, 8).map((m, i, all) => {
      const angle = (i - (all.length - 1) / 2) * 0.42;
      const x = SIZE / 2 + 0.5 + Math.sin(angle) * 6;
      const z = SIZE / 2 + 7.5 - Math.cos(angle) * 6;
      const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(m.icon), fog: false }));
      badge.scale.set(0.6, 0.6, 1);
      const color = { todo: 0xc8ccd8, wait: 0xffc21f, done: 0x4dff88 }[m.state];
      const group = new THREE.Group();
      group.add(box(0.9, 0.3, 0.9, 0x6d7385, 0, 0.15, 0), box(0.5, 0.5, 0.5, 0x8f95a5, 0, 0.55, 0));
      const gem = box(0.46, 0.46, 0.46, color, 0, 1.45, 0);
      gem.rotation.set(0.6, 0.7, 0);
      badge.position.y = 2.15;
      group.add(gem, badge);
      if (m.state !== 'todo') {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 20, 0.22), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
        beam.position.y = 11;
        group.add(beam);
      }
      group.position.set(x, GROUND, z);
      scene.add(group);
      return { ...m, group, gem, x, z };
    });
  }

  function buildCompanions(k) {
    for (const p of pets) drop(p.group);
    pets = k.pets.map((id, i) => {
      const group = PETS[id]();
      const home = [SIZE / 2 + 0.5 + Math.cos(i * 1.7) * 3, SIZE / 2 + 3.5 + Math.sin(i * 1.7) * 3];
      group.position.set(home[0], GROUND, home[1]);
      scene.add(group);
      return { group, home, phase: i * 2.1 };
    });
    drop(avatar);
    avatar = hero(k.skin, k.gear.includes('crown'));
    avatar.position.set(SIZE / 2 + 0.5, GROUND, SIZE / 2 + 3.5);
    scene.add(avatar);
  }

  function setHeld() {
    if (held) { camera.remove(held); held.geometry.dispose(); held = null; }
    if (!brush) {
      held = box(0.07, 0.42, 0.07, 0x8a5a33, 0, 0, 0);
      held.add(box(0.34, 0.08, 0.08, 0x45e0e8, 0, 0.2, 0));
    } else {
      const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
      const uv = geo.attributes.uv;
      const colors = [];
      [1, 1, 0, 2, 1, 1].forEach((face, f) => {
        const t = atlas.uv[faceTile(brush, face)];
        for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) ? t.u1 : t.u0, uv.getY(i) ? t.v1 : t.v0);
        for (let i = 0; i < 4; i++) { const s = [0.8, 0.8, 1, 0.55, 0.9, 0.7][f]; colors.push(s, s, s); }
      });
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      held = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, alphaTest: 0.5 }));
    }
    held.position.set(Math.min(0.34, 0.36 * camera.aspect), -0.2, -0.7);
    held.rotation.set(0.35, -0.6, brush ? 0 : -0.5);
    held.visible = mode === 'play';
    camera.add(held);
  }

  // ---- first person ----
  const player = { pos: [...SPAWN], vy: 0, yaw: 0, pitch: -0.12, keys: new Set() };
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
    const forward = (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0);
    const strafe = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0);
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

  function tap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
    const o = ray.ray.origin.toArray();
    const d = ray.ray.direction.toArray();
    const found = raycast((x, y, z) => inBounds(x, y, z) && solid(x, y, z), o, d, 9);
    const crystal = ray.intersectObjects(beacons.map((b) => b.group), true)[0];
    if (crystal && (!found || crystal.distance < Math.hypot(...found.hit.map((c, i) => c + 0.5 - o[i])))) {
      const b = beacons.find((x) => x.group === crystal.object.parent || x.group === crystal.object);
      if (b) handlers.onMission(b.id);
      return;
    }
    if (!found) return;
    if (!brush) {
      const [x, y, z] = found.hit;
      if (built()[cellKey(x, y, z)]) handlers.onBlock(x, y, z, null);
      else handlers.onFixed();
      return;
    }
    if (!found.prev) return;
    const [x, y, z] = found.prev;
    if (!inBounds(x, y, z) || solid(x, y, z)) return;
    const p = player.pos;
    const insideMe = x + 1 > p[0] - HALF && x < p[0] + HALF && z + 1 > p[2] - HALF && z < p[2] + HALF && y + 1 > p[1] && y < p[1] + 1.75;
    if (!insideMe) handlers.onBlock(x, y, z, brush);
  }

  // ---- input ----
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    player.yaw += dx * 0.005;
    player.pitch = Math.max(-1.4, Math.min(1.4, player.pitch + dy * 0.004));
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved < 10) tap(e.clientX, e.clientY);
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  for (const b of controls.querySelectorAll('[data-move]')) {
    const name = b.dataset.move;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); player.keys.add(name); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(end, () => player.keys.delete(name));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump' };
  window.addEventListener('keydown', (e) => { if (mode === 'play' && KEYS[e.code]) { e.preventDefault(); player.keys.add(KEYS[e.code]); } });
  window.addEventListener('keyup', (e) => player.keys.delete(KEYS[e.code]));
  window.addEventListener('blur', () => player.keys.clear());

  // ---- loop ----
  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  let last = performance.now();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  function frame(now) {
    requestAnimationFrame(frame);
    // Behind the menus the scene runs slower, to save battery.
    if (!kid || document.hidden || now - last < (mode === 'play' ? 0 : 45)) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = still.matches ? 0 : now / 1000;
    if (mode === 'play') {
      walk(dt);
      camera.position.set(player.pos[0], player.pos[1] + EYE, player.pos[2]);
      camera.rotation.set(player.pitch, player.yaw, 0);
    } else {
      const a = Math.sin(t * 0.07) * 0.7;
      const c = SIZE / 2 + 0.5;
      camera.position.set(c + Math.sin(a) * 11, GROUND + 4.5, c + Math.cos(a) * 11);
      camera.lookAt(c, GROUND + 3.2, c - 2);
    }
    for (const b of beacons) { b.gem.rotation.y = 0.7 + t; b.gem.position.y = 1.45 + Math.sin(t * 2 + b.x) * 0.1; }
    for (const p of pets) {
      const a = t * 0.35 + p.phase;
      p.group.position.set(p.home[0] + Math.cos(a) * 1.4, GROUND + Math.abs(Math.sin(t * 3 + p.phase)) * 0.12, p.home[1] + Math.sin(a) * 1.4);
      p.group.rotation.y = -a;
    }
    clouds.position.x = (t * 0.6) % 60;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  let signature = {};
  return {
    // Called after every state change; rebuilds only what changed.
    update(next, { missions, play, selected }) {
      const sig = { kid: next.id, build: JSON.stringify(next.build), missions: JSON.stringify(missions), pets: JSON.stringify([next.pets, next.skin, next.gear.includes('crown')]), brush: selected };
      const newKid = sig.kid !== signature.kid;
      kid = next;
      if (newKid) { terrain = generate(next.id); buildScenery(); reset(); }
      if (newKid || sig.build !== signature.build) rebuild();
      if (newKid || sig.missions !== signature.missions) buildBeacons(missions);
      if (newKid || sig.pets !== signature.pets) buildCompanions(next);
      brush = selected;
      if (newKid || sig.brush !== signature.brush) setHeld();
      signature = sig;
      const wanted = play ? 'play' : 'ambient';
      if (wanted !== mode) { mode = wanted; player.keys.clear(); drag = null; if (play) reset(); }
      controls.hidden = !play;
      if (held) held.visible = play;
      avatar.visible = !play;
      paintSky();
      tint();
    },
    home: () => reset(),
    // Screen position of a world point; used by the automated test to tap real blocks.
    project(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
    },
    position: () => [...player.pos],
  };
}
