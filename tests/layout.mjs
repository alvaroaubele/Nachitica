// Every screen at phone, tablet and desktop sizes: nothing overflows, overlaps, is covered or is too small to tap.
import { devices, enterPin, family, localDay, newPage, open } from './browser.mjs';
import * as L from '../js/logic.js';

const touch = { hasTouch: true, isMobile: true };
const SIZES = {
  'phone-small': { viewport: { width: 320, height: 568 }, ...touch },
  'phone': devices['iPhone 13'],
  'phone-landscape': devices['iPhone 13 landscape'],
  'phone-small-landscape': { viewport: { width: 568, height: 320 }, ...touch },
  'android': devices['Pixel 7'],
  'ipad': devices['iPad (gen 7)'],
  'ipad-landscape': devices['iPad (gen 7) landscape'],
  'laptop': { viewport: { width: 1366, height: 768 } },
  'desktop': { viewport: { width: 1920, height: 1080 } },
};
const problems = [];

const audit = (screen) => {
  const out = [];
  const box = (el) => el.getBoundingClientRect();
  const name = (el) => el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30) || el.name;
  const overlap = (a, b) => a.width && b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const spill = document.documentElement.scrollWidth - innerWidth;
  if (spill > 0) out.push(`horizontal scroll ${spill}px`);
  const dialog = document.querySelector('dialog[open]');
  const seen = [...(dialog || document).querySelectorAll('button, .btn, input, select')].filter((el) => box(el).width > 1 && !el.closest('[hidden], .unseen'));
  for (const el of seen) {
    const r = box(el);
    const min = el.type === 'checkbox' || el.type === 'radio' ? 0 : 44;
    if (r.width < min || r.height < min) out.push(`too small to tap (${Math.round(r.width)}×${Math.round(r.height)}): ${name(el)}`);
    if (r.left < -1 || r.right > innerWidth + 1) out.push(`off screen: ${name(el)}`);
    if (el.scrollWidth > el.clientWidth + 2 && el.tagName === 'BUTTON' && !el.querySelector('em')) out.push(`text does not fit: ${name(el)}`);
  }
  // These must be reachable without scrolling.
  for (const el of document.querySelectorAll(dialog ? 'dialog .btn' : screen === 'world' ? '.playbar .btn, .dock .slot, .controls button' : '.tabs .btn, .sticky .btn')) {
    const r = box(el);
    if (!r.width || (dialog && dialog.classList.contains('form-dialog'))) continue;
    if (r.top < -1 || r.bottom > innerHeight + 1) { out.push(`below the edge: ${name(el)}`); continue; }
    if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) out.push(`covered: ${name(el)}`);
  }
  if (screen === 'world') {
    const parts = [...document.querySelectorAll('.controls .stick, .controls button, .dock, .playbar .btn, .hint:not([hidden])')];
    parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { if (overlap(box(a), box(b))) out.push(`overlap: ${name(a) || a.className} / ${name(b) || b.className}`); }));
    let free = 0;
    let total = 0;
    for (let x = 4; x < innerWidth; x += 12) for (let y = 4; y < innerHeight; y += 12) { total++; if (document.elementFromPoint(x, y)?.id === 'world') free++; }
    if (free / total < 0.55) out.push(`only ${Math.round((100 * free) / total)}% of the screen shows the world`);
  }
  if (screen === 'quests') {
    const limit = box(document.querySelector('.tabs')).top;
    const whole = [...document.querySelectorAll('.quest')].filter((q) => box(q).bottom <= limit).length;
    const want = innerHeight >= 600 ? 3 : 1;
    if (whole < want) out.push(`only ${whole} of ${want} missions visible without scrolling`);
  }
  return out;
};

const seed = () => family((k) => {
  k.name = 'Maximiliano';
  k.soles = 128;
  k.coins = 70;
  L.complete(k, k.tasks[0].id, localDay(), true);
  L.complete(k, k.tasks[3].id, localDay(), true);
});

// The 3D scene is drawn in software here and does not affect positions: a few frames a second are enough.
async function slowScene(page) {
  await page.addInitScript(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 400); });
  return page;
}
const app = await open();
async function check(size) {
  const page = await slowScene(await newPage(app.browser, { ...SIZES[size], deviceScaleFactor: 1 }, seed()));
  const note = async (screen) => {
    await page.waitForTimeout(screen === 'world' ? 1300 : 450);
    for (const p of await page.evaluate(audit, screen)) problems.push(`${size} / ${screen}: ${p}`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${size}-${screen}.png` });
  };
  await page.goto(`${app.url}?quality=low`); // only positions matter here
  await page.waitForFunction(() => window.nachiticaWorld);
  for (const id of ['quests', 'shop', 'hero']) { await page.click(`.tabs [data-id="${id}"]`); await note(id); }
  await page.click('.parents');
  await note('pin');
  await enterPin(page);
  await note('adult');
  await page.click('[data-id="plan"]');
  await note('adult-plan');
  await page.click('[data-a="edit"]');
  await note('adult-form');
  await page.click('dialog [data-a="close"]');
  await page.click('[data-id="settings"]');
  await note('adult-settings');
  await page.click('[data-id="today"]');
  await page.click('[data-a="approve-all"]');
  await page.click('[data-a="handback"]');
  await note('reveal');
  await page.click('dialog .btn');
  await page.click('.tabs [data-id="world"]');
  await note('world');
  for (const e of page.errors) problems.push(`${size}: ${e}`);
  await page.context().close();
}
async function checkSetup(size) {
  const fresh = await slowScene(await newPage(app.browser, { ...SIZES[size], deviceScaleFactor: 1 }));
  await fresh.goto(`${app.url}?quality=low`);
  for (const step of ['1', '2', '3']) {
    if (step === '2') await fresh.fill('[name="name"]', 'Nachi');
    if (step !== '1') await fresh.click('.btn.go');
    for (const p of await fresh.evaluate(audit, 'setup')) problems.push(`${size} / setup ${step}: ${p}`);
  }
  await fresh.context().close();
}

// `node tests/layout.mjs phone ipad` checks only those sizes. Three pages at a time: more would starve the software renderer.
const sizes = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SIZES);
const queue = sizes.flatMap((size) => [() => check(size), () => checkSetup(size)].map((job) => () => job().catch((e) => problems.push(`${size}: ${e.message}`))));
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await queue.shift()(); }));
await app.close();
console.log(problems.length ? problems.join('\n') : `layout: ${sizes.join(', ')}: clean`);
process.exitCode = problems.length ? 1 : 0;
