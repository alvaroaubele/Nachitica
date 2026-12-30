// Shared start-up for the browser tests. BASE_URL points them at a deployed copy; SHOTS=dir saves pictures.
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.js';
import * as L from '../js/logic.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
export { devices };
export const PIN = '2468';
const pad = (n) => String(n).padStart(2, '0');
// A time zone where it is about midday now, so pictures show daylight and midnight never falls inside a run.
const offset = ((new Date().getUTCHours() - 11 + 36) % 24) - 12;
export const midday = { timezoneId: `Etc/GMT${offset >= 0 ? '+' : ''}${offset}` };
export const localDay = (days = 0) => {
  const d = new Date(Date.now() - offset * 3_600_000 + days * 86_400_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export async function open(refuse) {
  const live = process.env.BASE_URL;
  const server = live ? null : await serve(0, refuse);
  const proxy = live && process.env.HTTPS_PROXY;
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(proxy ? { proxy: { server: proxy } } : {}) });
  return { browser, url: live || `http://localhost:${server.address().port}/`, close: async () => { await browser.close(); server?.close(); } };
}

export function family(change = () => {}) {
  const kid = L.createKid('Nachi', localDay(), true, 'es');
  const state = { ...L.createState(), lang: 'es', pin: PIN, kids: [kid], activeKid: kid.id };
  change(kid, state);
  return state;
}

export async function newPage(browser, options = {}, state = null) {
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, ...midday, ...options });
  await context.addInitScript((seed) => {
    window.spoken = [];
    window.speechSynthesis.speak = (u) => window.spoken.push(u.text);
    if (seed && !localStorage.getItem('nachitica.v1')) localStorage.setItem('nachitica.v1', JSON.stringify(seed));
  }, state);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  return page;
}

export const enterPin = async (page, pin = PIN) => { for (const n of pin) await page.click(`.keypad [data-a="key"][data-id="${n}"]`); };
