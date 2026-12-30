// Regenerates the PNG app icons from the in-code art: node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { iconUri } from '../js/art.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:#8fd0ff;display:grid;place-items:center;height:100vh"><img style="width:74%" src="${iconUri('cube')}">`);
  await page.screenshot({ path: `icons/icon-${size}.png` });
  await page.close();
}
await browser.close();
