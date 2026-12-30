import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { generate, raycast, cellKey, GROUND, SIZE } from '../js/terrain.js';
import { question } from '../js/questions.js';

const D = '2026-03-02';

test('the same child always gets the same world, with a flat empty meadow', () => {
  const a = generate('kid-1');
  assert.deepEqual([...a.blocks], [...generate('kid-1').blocks]);
  assert.notDeepEqual([...a.blocks], [...generate('kid-2').blocks]);
  for (let x = SIZE / 2 - 6; x <= SIZE / 2 + 6; x++) {
    for (let z = SIZE / 2 - 6; z <= SIZE / 2 + 6; z++) {
      assert.ok(a.blocks.has(cellKey(x, GROUND - 1, z)));
      assert.ok(!a.blocks.has(cellKey(x, GROUND, z)));
    }
  }
});

test('ray casting returns the block hit and the free cell before it', () => {
  const filled = (x, y, z) => x === 3 && y === 0 && z === 0;
  assert.deepEqual(raycast(filled, [0.5, 0.5, 0.5], [1, 0, 0]), { hit: [3, 0, 0], prev: [2, 0, 0] });
  assert.equal(raycast(filled, [0.5, 0.5, 0.5], [0, 1, 0]), null);
});

test('building uses inventory and picking up returns it', () => {
  const k = L.createKid('Ana', D);
  assert.equal(L.setVoxel(k, 24, GROUND, 20, 'grass').ok, true);
  assert.equal(k.blocks.grass, 3);
  assert.equal(L.setVoxel(k, 24, GROUND, 20, null).ok, true);
  assert.equal(k.blocks.grass, 4);
  assert.equal(L.setVoxel(k, -1, 0, 0, 'grass').ok, false);
});

test('a build from the flat world is moved into the 3D world', () => {
  const world = Array(96).fill(null);
  world[84] = 'brick';
  const k = L.restoreState({ version: 1, kids: [{ world }] }, D).kids[0];
  assert.deepEqual(k.build, { [cellKey(18, GROUND, 18)]: 'brick' });
});

test('missions are read aloud as questions', () => {
  const ask = (title, lang = 'es', extra = {}) => question({ title, ...extra }, lang);
  assert.equal(ask('Tender mi cama'), '¿Ya tendiste tu cama?');
  assert.equal(ask('Limpiar u ordenar algo'), '¿Ya limpiaste u ordenaste algo?');
  assert.equal(ask('Lavarme los dientes'), '¿Ya te lavaste los dientes?');
  assert.equal(ask('Leer un libro'), '¿Ya leíste un libro?');
  assert.equal(ask('Ayudar en casa'), '¿Ya ayudaste en casa?');
  assert.equal(ask('Ordenar mi caja de juguetes'), '¿Ya ordenaste tu caja de juguetes?');
  assert.equal(ask('Hacer mi tarea'), '¿Ya hiciste tu tarea?');
  assert.equal(ask('Tarea de mate'), '¿Ya cumpliste la misión «Tarea de mate»?');
  assert.equal(ask('Tender mi cama', 'es', { ask: '¿Quedó linda tu cama?' }), '¿Quedó linda tu cama?');
  assert.equal(ask('Make my bed', 'en'), 'Did you make your bed?');
});
