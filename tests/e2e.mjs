// Drives the real app in Chromium. Each scenario is independent: `node tests/e2e.mjs` runs them side by side,
// `node tests/e2e.mjs world` runs one.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { enterPin, family, localDay, newPage, open, PIN } from './browser.mjs';
import * as L from '../js/logic.js';

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('nachitica.v1')));
const kid = async (page) => (await saved(page)).kids[0];
const tab = (page, id) => page.click(`.tabs [data-id="${id}"]`);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const settled = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.effect.getTiming().iterations === Infinity || a.playState !== 'running'));

const scenarios = {
  // First run, the whole mission loop, and the money.
  async loop({ browser, url }) {
    const page = await newPage(browser);
    await page.goto(url);
    await page.fill('[name="name"]', '<b>Nachi</b>');
    await page.click('text=Siguiente');
    assert.match(await page.textContent('.cost'), /S\/ 21/, 'three daily missions cost at most S/ 21 a week');
    await page.click('text=Leer un libro');
    await page.click('text=Siguiente');
    await page.fill('[name="pin"]', PIN);
    await page.fill('[name="again"]', '1111');
    await page.click('text=Crear el valle');
    assert.equal(await page.locator('.toast', { hasText: 'no son iguales' }).count(), 1);
    await page.fill('[name="pin"]', PIN);
    await page.fill('[name="again"]', PIN);
    await page.click('text=Crear el valle');
    await page.click('dialog .btn.go');
    assert.equal(await page.textContent('.who strong'), '<b>Nachi</b>', 'names are escaped');
    assert.equal((await kid(page)).tasks.length, 4, 'only the picked missions');

    // Reported, not paid: the child is never told they earned it yet.
    await page.click('[aria-label="Cumplir: Lavarme los dientes"]');
    await page.click('[aria-label="Cumplir: Tender mi cama"]');
    assert.equal((await kid(page)).coins, 0);
    assert.equal(await page.textContent('.purse b'), 'S/ 0');
    assert.match(await page.textContent('.ghost'), /S\/ 2 por revisar/);
    assert.equal(await page.locator('.is-pending').count(), 2);
    await shot(page, 'quests-pending');

    // The speaker asks a question.
    await page.click('[aria-label="Escuchar: ¿Ya leíste un libro?"]');
    assert.equal((await page.evaluate(() => window.spoken)).at(-1), '¿Ya leíste un libro?');

    // Wrong PIN stays locked; the right one opens on the last digit.
    await page.click('.parents');
    await enterPin(page, '0000');
    assert.equal(await page.locator('.adult-room').count(), 0);
    await page.waitForTimeout(300);
    await enterPin(page);
    await page.waitForSelector('.adult-room');
    await shot(page, 'adult-today');

    // Approve one, change your mind, approve everything, pay, undo the payment, pay.
    await page.click('[aria-label="Aprobar: Tender mi cama"]');
    assert.equal((await kid(page)).soles, 1);
    await page.click('.toast >> text=Deshacer');
    assert.equal((await kid(page)).soles, 0, 'approval undone');
    await page.click('text=Aprobar 2 misiones');
    assert.equal((await kid(page)).soles, 2, 'S/ 1 per mission');
    await page.click('text=Pagar S/ 2');
    assert.equal((await kid(page)).soles, 0);
    await page.click('.toast >> text=Deshacer');
    assert.equal((await kid(page)).soles, 2, 'payment undone');
    await page.click('text=Pagar S/ 2');
    assert.deepEqual((await kid(page)).payments.map((p) => p.amount), [2], 'payment on record');

    // Handing back shows the child what was approved, exactly once.
    await page.click('text=Devolver a');
    await page.waitForSelector('dialog.reveal');
    await settled(page);
    assert.match(await page.textContent('dialog.reveal'), /Cumpliste 2 misiones/);
    await shot(page, 'reveal');
    await page.click('text=¡Genial!');
    await page.reload();
    await page.waitForFunction(() => window.nachiticaWorld);
    assert.equal(await page.locator('dialog[open]').count(), 0, 'the reveal is not repeated');
    return page;
  },

  // Fewest taps for a grown-up on a phone, "not yet", editing, settings, backup of typed text.
  async adult({ browser, url }) {
    const page = await newPage(browser, { viewport: { width: 390, height: 664 } }, family((k) => {
      for (const t of k.tasks.slice(0, 3)) L.complete(k, t.id, localDay(), true);
    }));
    await page.goto(url);
    let taps = 0;
    await page.exposeFunction('countTap', () => { taps++; });
    await page.evaluate(() => document.addEventListener('click', (e) => e.isTrusted && window.countTap(), true));
    await page.click('.parents');
    await enterPin(page);
    const visible = (name) => page.locator(name).evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    assert.ok(await visible('text=Aprobar 3 misiones'), 'approve-all needs no scrolling');
    await page.click('text=Aprobar 3 misiones');
    assert.ok(await visible('text=Pagar S/ 3'), 'pay needs no scrolling');
    await page.click('text=Pagar S/ 3');
    assert.equal(taps, 7, 'approve and pay in 7 taps');
    assert.equal((await kid(page)).soles, 0);

    // Leaving locks the area; "not yet" is kind and can be repeated.
    await page.click('text=Devolver a');
    await page.click('text=¡Genial!');
    await page.click('[aria-label="Cumplir: Leer un libro"]');
    await page.click('.parents');
    assert.equal(await page.locator('.adult-room').count(), 0, 'locked again');
    await page.keyboard.type(PIN);
    await page.click('[aria-label="Todavía no: Leer un libro"]');

    // Missions and prizes.
    await page.click('text=Misiones y premios');
    await page.click('text=+ Nueva misión');
    await page.fill('dialog [name="title"]', 'Dar de comer al pez');
    await page.click('text=Más opciones');
    await page.selectOption('dialog [name="effort"]', '3');
    await shot(page, 'adult-form');
    await page.click('dialog >> text=Guardar');
    assert.ok((await kid(page)).tasks.some((t) => t.title === 'Dar de comer al pez' && t.effort === 3 && t.type === 'daily'));
    await page.click('[aria-label="Editar Dar de comer al pez"]');
    await page.click('dialog .chips label:has-text("Do")');
    await page.click('dialog >> text=Guardar');
    const fish = (await kid(page)).tasks.filter((t) => t.title === 'Dar de comer al pez');
    assert.deepEqual([fish.length, fish[0].days.length], [1, 6], 'edited in place');
    await page.click('[aria-label="Editar Salida al cine"]');
    await page.fill('dialog [name="cost"]', '5');
    await page.click('dialog >> text=Guardar');
    assert.equal((await kid(page)).rewards.find((r) => r.title === 'Salida al cine').cost, 5);
    await shot(page, 'adult-plan');

    // Settings keep what is half typed.
    await page.click('text=Ajustes');
    await page.fill('[data-form="kid"] [name="name"]', 'Lu');
    await page.click('.switch >> text=Un adulto revisa');
    assert.equal(await page.inputValue('[data-form="kid"] [name="name"]'), 'Lu', 'typed text survives');
    assert.match(await page.textContent('.adult-room'), /se asigna el dinero/, 'the money risk is stated');
    await shot(page, 'adult-settings');
    await page.click('text=Devolver a');

    // Without approval the reward is immediate. The prize becomes a ticket.
    const before = await kid(page);
    await page.click('[aria-label="Cumplir: Leer un libro"]');
    assert.equal((await kid(page)).soles, before.soles + 1);
    await tab(page, 'shop');
    await page.locator('.card', { hasText: 'Salida al cine' }).locator('button').click();
    assert.equal((await kid(page)).tickets.length, 1);
    await shot(page, 'shop');
    await tab(page, 'hero');
    await page.click('[aria-label="Poncho 3"]');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Poncho 3', 'focus stays put');
    await shot(page, 'hero');
    return page;
  },

  // The 3D world: build, remove, undo, walk, jump, missions.
  async world({ browser, url }) {
    const page = await newPage(browser, { viewport: { width: 700, height: 720 } }, family((k) => { k.blocks.dirt = 6; k.blocks.brick = 6; }));
    await page.goto(`${url}?quality=high`);
    await page.waitForFunction(() => window.nachiticaWorld);
    await tab(page, 'world');
    await page.waitForTimeout(1500);
    await page.click('.dock [data-id="dirt"]');
    const point = (x, y, z) => page.evaluate((p) => window.nachiticaWorld.project(...p), [x, y, z]);
    const built = async () => Object.keys((await kid(page)).build);
    const tapGround = async (x, z) => { const p = await point(x, 6, z); await page.mouse.click(p.x, p.y); };
    await tapGround(25.5, 27.5);
    assert.equal((await built()).length, 1, 'block placed where tapped');
    assert.equal((await kid(page)).blocks.dirt, 5);
    await page.click('[aria-label="Deshacer el último bloque"]');
    assert.equal((await built()).length, 0, 'undone');
    assert.equal((await kid(page)).blocks.dirt, 6);

    await tapGround(25.5, 27.5);
    await shot(page, 'world-built');
    await page.click('[aria-label="Quitar bloques"]');
    await page.waitForTimeout(300);
    const [bx, by, bz] = (await built())[0].split(',').map(Number);
    const top = await point(bx + 0.5, by + 1, bz + 0.5);
    await page.mouse.click(top.x, top.y);
    assert.equal((await built()).length, 0, 'block picked up');

    // The drawer brings any block into the bar.
    await page.click('[aria-label="Tus bloques"]');
    await page.click('.drawer [data-id="brick"]');
    assert.equal(await page.getAttribute('.dock [data-id="brick"]', 'aria-pressed'), 'true');

    const place = () => page.evaluate(() => window.nachiticaWorld.position());
    const start = await place();
    await page.keyboard.press('Space', { delay: 150 });
    assert.equal((await kid(page)).blocks.brick, 6);
    assert.ok((await place())[1] > start[1], 'Space jumps, it does not press the last button');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyW');
    assert.ok((await place())[2] < start[2] - 0.5, 'walked');
    const { calls } = await page.evaluate(() => window.nachiticaWorld.stats());
    assert.ok(calls < 60, `light enough for a tablet (${calls} draw calls)`);
    assert.equal(await overflow(page), 0);
    await page.click('[aria-label="Salir del mundo"]');
    return page;
  },

  // Reload, offline, a refusing server, skipped days, an old save, another language, a tiny phone.
  async lasting({ browser, url, refuse }) {
    const page = await newPage(browser, {}, family((k) => { delete k.payments; k.hp = 4; k.blocks.glass = 2; L.complete(k, k.tasks[0].id, localDay(), false); for (const e of k.log) delete e.celebrated; }));
    await page.goto(url);
    const start = await kid(page);
    assert.equal(await page.locator('dialog[open]').count(), 0, 'old approvals are not announced');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.context().setOffline(true);
    await page.reload();
    assert.equal(await page.locator('.quest').count() > 2, true, 'loads offline');
    await page.context().setOffline(false);
    if (refuse) {
      refuse(true);
      await page.reload();
      assert.equal(await page.locator('.quest').count() > 2, true, 'loads from cache when the server says 403');
      refuse(false);
      page.errors.length = 0;
    }
    await page.clock.install({ time: new Date(Date.now() + 3 * 86_400_000) });
    await page.reload();
    const after = await kid(page);
    for (const key of ['coins', 'soles', 'xp', 'blocks', 'build']) assert.deepEqual(after[key], start[key], `skipping days takes nothing: ${key}`);
    assert.match(await page.textContent('.toasts'), /empezamos de nuevo/);

    await page.click('.parents');
    await enterPin(page);
    await page.click('text=Ajustes');
    await page.click('[aria-label="Idioma: Español"]');
    assert.match(await page.textContent('.segments'), /Settings/);
    await page.click('text=Hand back to');
    await page.setViewportSize({ width: 320, height: 568 });
    for (const id of ['quests', 'shop', 'hero', 'world']) { await tab(page, id); assert.equal(await overflow(page), 0, `no overflow at 320px: ${id}`); }
    return page;
  },
};

const only = process.argv[2];
if (only) {
  let refusing = false;
  const app = await open(() => refusing);
  try {
    const page = await scenarios[only]({ ...app, refuse: process.env.BASE_URL ? null : (on) => { refusing = on; } });
    assert.deepEqual(page.errors, []);
  } finally {
    await app.close();
  }
} else {
  const results = await Promise.all(Object.keys(scenarios).map((name) => new Promise((done) => {
    let text = '';
    const run = spawn(process.execPath, [fileURLToPath(import.meta.url), name]);
    run.stdout.on('data', (d) => { text += d; });
    run.stderr.on('data', (d) => { text += d; });
    run.on('close', (code) => { console.log(`${code ? 'FAIL' : 'ok  '} ${name}${code ? `\n${text}` : ''}`); done(code); });
  })));
  process.exitCode = results.some(Boolean) ? 1 : 0;
}
