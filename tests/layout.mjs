// Every screen at phone, tablet and desktop sizes: nothing overflows, overlaps or falls off screen.
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const SIZES = {
  'phone-small': { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true },
  'phone': devices['iPhone 13'],
  'phone-landscape': devices['iPhone 13 landscape'],
  'phone-small-landscape': { viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true },
  'android': devices['Pixel 7'],
  'ipad': devices['iPad (gen 7)'],
  'ipad-landscape': devices['iPad (gen 7) landscape'],
  'laptop': { viewport: { width: 1366, height: 768 } },
  'desktop': { viewport: { width: 1920, height: 1080 } },
};
const server = process.env.BASE_URL ? null : await serve(0);
const url = process.env.BASE_URL || `http://localhost:${server.address().port}/`;
const proxy = process.env.BASE_URL && process.env.HTTPS_PROXY;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(proxy ? { proxy: { server: proxy } } : {}) });
const problems = [];

// Controls that must be fully on screen and tappable (not covered by something else).
const audit = (playing) => {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push(`horizontal scroll ${document.documentElement.scrollWidth - innerWidth}px`);
  const selector = playing ? '.playbar .btn, .dock .slot, .controls button' : '.tabs .btn';
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue; // hidden on this device on purpose
    const name = el.getAttribute('aria-label') || el.textContent.trim();
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`off screen: ${name}`);
    else {
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!el.contains(hit)) out.push(`covered: ${name}`);
    }
  }
  const box = (el) => el.getBoundingClientRect();
  const overlap = (a, b) => a.width && b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  if (playing) {
    for (const c of document.querySelectorAll('.controls button')) {
      if ([...document.querySelectorAll('.dock .slot, .playbar .btn, .hud')].some((o) => overlap(box(c), box(o)))) out.push(`overlaps the block bar or display: ${c.getAttribute('aria-label')}`);
    }
    // How much of the screen is left to see and touch the world.
    let free = 0;
    let total = 0;
    for (let x = 4; x < innerWidth; x += 12) for (let y = 4; y < innerHeight; y += 12) { total++; if (document.elementFromPoint(x, y)?.id === 'world') free++; }
    const share = Math.round((100 * free) / total);
    if (share < 45) out.push(`only ${share}% of the screen shows the world`);
  }
  const first = document.querySelector('main .quest .check');
  if (first && box(first).bottom > box(document.querySelector('.tabs')).top) out.push('no mission is visible without scrolling');
  return out;
};

for (const [size, device] of Object.entries(SIZES)) {
  const context = await browser.newContext({ ...device, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${size}: ${e.message}`));
  const note = async (screen, playing = false) => {
    await page.waitForTimeout(screen === 'world' ? 1200 : 200);
    for (const p of await page.evaluate(audit, playing)) problems.push(`${size} / ${screen}: ${p}`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${size}-${screen}.png` });
  };
  await page.goto(url);
  await note('setup').catch(() => {});
  await page.fill('[data-form="setup"] [name="name"]', 'Nachi');
  await page.fill('[data-form="setup"] [name="pin"]', '2468');
  await page.click('text=Empezar la aventura');
  await page.waitForFunction(() => window.nachiticaWorld);
  for (const id of ['quests', 'shop', 'hero', 'parent']) {
    await page.click(`.tabs [data-id="${id}"]`);
    await note(id);
  }
  await page.click('text=Escribir PIN');
  await page.fill('.modal [name="pin"]', '2468');
  await page.click('.modal .btn.good');
  await note('parent-open');
  await page.click('.tabs [data-id="world"]');
  await note('world', true);
  await context.close();
}
await browser.close();
server?.close();
console.log(problems.length ? problems.join('\n') : `layout: ${Object.keys(SIZES).length} sizes clean`);
process.exitCode = problems.length ? 1 : 0;
