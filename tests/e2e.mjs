// Drives the real app in Chromium. Screenshots go to $SHOTS if set.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.js';

const { chromium } = createRequire(import.meta.url)('playwright');
// BASE_URL points the same checks at a deployed copy.
let refusing = false;
const server = process.env.BASE_URL ? null : await serve(0, () => refusing);
const url = process.env.BASE_URL || `http://localhost:${server.address().port}/`;
const proxy = process.env.BASE_URL && process.env.HTTPS_PROXY;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(proxy ? { proxy: { server: proxy } } : {}) });
// A time zone where it is currently about midday, so screenshots show the day sky.
const offset = ((new Date().getUTCHours() - 11 + 36) % 24) - 12;
const context = await browser.newContext({ viewport: { width: 414, height: 896 }, deviceScaleFactor: 2, timezoneId: `Etc/GMT${offset >= 0 ? '+' : ''}${offset}` });
await context.addInitScript(() => {
  window.spoken = [];
  window.speechSynthesis.speak = (u) => window.spoken.push(u.text);
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
const shot = (name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const tab = (id) => page.click(`.tabs [data-id="${id}"]`);
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('nachitica.v1')));
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
let levelUps = 0;
await page.addLocatorHandler(page.locator('.modal', { hasText: '¡Genial!' }), async () => {
  if (!levelUps++) await shot('4-levelup');
  await page.click('.modal .btn');
});

await page.goto(url);
await page.fill('[data-form="setup"] [name="name"]', '<b>Nachi</b>');
await page.fill('[data-form="setup"] [name="pin"]', '2468');
await shot('1-setup');
await page.click('text=Empezar la aventura');
await page.waitForFunction(() => window.nachiticaWorld);
assert.equal(await page.textContent('.who strong'), '<b>Nachi</b>', 'names are escaped');

// pending approval pays nothing
await page.click('[aria-label="Cumplir: Lavarme los dientes"]');
await page.click('[aria-label="Cumplir: Tender mi cama"]');
assert.equal((await saved()).kids[0].coins, 0);
await shot('2-quests');

// wrong PIN stays locked, right PIN approves
await tab('parent');
await page.click('text=Escribir PIN');
await page.fill('.modal [name="pin"]', '0000');
await page.click('.modal .btn.good');
assert.equal(await page.locator('text=Aprobar todo').count(), 0);
await page.fill('.modal [name="pin"]', '2468');
await page.click('.modal .btn.good');
await shot('3-approve');
await page.click('text=Aprobar todo');
assert.equal((await saved()).kids[0].coins, 10);
assert.equal((await saved()).kids[0].soles, 2, 'S/ 1 per mission');
await page.click('text=Pagar');
assert.equal((await saved()).kids[0].soles, 0);

// add a quest; turn approval off
await page.fill('[data-form="task"] [name="title"]', 'Dar de comer al pez');
await page.selectOption('[data-form="task"] [name="effort"]', '3');
await page.click('text=Agregar misión');
assert.ok((await saved()).kids[0].tasks.some((t) => t.title === 'Dar de comer al pez' && t.effort === 3));
await page.click('text=Aprobación de adultos: SÍ');
assert.equal(await overflow(), 0, 'no horizontal scroll in parent view');

// leaving the tab locks it again
await tab('quests');
await tab('parent');
assert.equal(await page.locator('text=Escribir PIN').count(), 1);
await tab('quests');
await page.click('[aria-label="Cumplir: Dar de comer al pez"]');
await page.click('[aria-label="Cumplir: Ordenar mi caja de juguetes"]');
for (let i = 0; i < 3; i++) await page.click('[aria-label="Cumplir: Ayudar en casa"]');
await page.click('[aria-label="Cumplir: Leer un libro"]');
assert.ok((await saved()).kids[0].coins > 40);
await tab('quests');
assert.equal(levelUps > 0, true, 'level-up popup shown');

// the question is what gets read aloud
await page.click('[aria-label="Leer en voz alta: ¿Ya ayudaste en casa?"]');
assert.equal((await page.evaluate(() => window.spoken)).at(-1), '¿Ya ayudaste en casa?');

// the 3D world: place a block by tapping the ground, pick it up again, walk
await tab('world');
await page.waitForFunction(() => window.nachiticaWorld);
await page.waitForTimeout(4000); // let the reward popups leave
await shot('5-world');
const before = (await saved()).kids[0];
await page.click('.hotbar [data-id="dirt"]');
const spot = await page.evaluate(() => window.nachiticaWorld.project(25.5, 6, 27.5));
await page.mouse.click(spot.x, spot.y);
const placed = (await saved()).kids[0];
assert.equal(Object.keys(placed.build).length, Object.keys(before.build).length + 1, 'block placed in 3D');
assert.equal(placed.blocks.dirt, before.blocks.dirt - 1);
await page.click('.hotbar [data-id=""]');
await page.waitForTimeout(200);
const [key] = Object.keys(placed.build);
const [bx, by, bz] = key.split(',').map(Number);
const top = await page.evaluate(([x, y, z]) => window.nachiticaWorld.project(x + 0.5, y + 1, z + 0.5), [bx, by, bz]);
await page.mouse.click(top.x, top.y);
assert.equal(Object.keys((await saved()).kids[0].build).length, 0, 'block picked up');
const start = await page.evaluate(() => window.nachiticaWorld.position());
await page.keyboard.down('KeyW');
await page.waitForTimeout(700);
await page.keyboard.up('KeyW');
assert.ok((await page.evaluate(() => window.nachiticaWorld.position()))[2] < start[2] - 0.5, 'player walked');
await shot('8-walking');
assert.equal(await overflow(), 0, 'no horizontal scroll in world view');
await page.click('[aria-label="Salir del mundo"]');

await tab('shop');
await page.locator('.card', { hasText: 'Elegir la cena' }).locator('button').click();
assert.equal((await saved()).kids[0].tickets.length, 1);
await shot('6-shop');
await tab('hero');
await shot('7-hero');

// persists across reload, then works offline
await page.reload();
assert.equal(await page.textContent('.who strong'), '<b>Nachi</b>');
await page.evaluate(() => navigator.serviceWorker.ready);
await context.setOffline(true);
await page.reload();
assert.equal(await page.locator('.hud').count(), 1, 'loads offline');
await context.setOffline(false);

// the server refuses everything: the saved copy still opens
if (server) {
  refusing = true;
  await page.reload();
  assert.equal(await page.locator('.hud').count(), 1, 'loads from cache when the server says 403');
  refusing = false;
  errors.length = 0;
}

// midnight: missed dailies cost hearts
await page.clock.install({ time: new Date(Date.now() + 2 * 86_400_000) });
await page.reload();
const after = (await saved()).kids[0];
assert.ok(after.hp < 10, `hearts lost after skipping a day (hp=${after.hp})`);

// language switch
await tab('parent');
await page.click('text=Escribir PIN');
await page.fill('.modal [name="pin"]', '2468');
await page.click('.modal .btn.good');
await page.click('text=Idioma: Español');
assert.match(await page.textContent('.tabs'), /Missions/);
await page.click('text=Language: English');

// narrow phone
await page.setViewportSize({ width: 320, height: 640 });
for (const id of ['quests', 'world', 'shop', 'hero']) {
  await tab(id);
  assert.equal(await overflow(), 0, `no overflow at 320px: ${id}`);
  if (id === 'world') { await shot('9-narrow-world'); await page.click('[aria-label="Salir del mundo"]'); }
}

assert.deepEqual(errors, []);
await browser.close();
server?.close();
console.log('e2e: all checks passed');
