// Drives the real game in headless Chromium: node scripts/playtest.mjs <url> <outDir> <script.json|inline>
// Each step: {"eval": "js, g is the game"} {"run": seconds, "until": "js condition"} {"shot": "name"}
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const [, , url, out, steps, w = '1280', h = '720'] = process.argv;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const seen = new Set();
p.on('console', (m) => { const t = m.text().slice(0, 400); if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(t) && !seen.has(t)) { seen.add(t); console.log(m.type(), t); } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message, e.stack?.slice(0, 500)));
const t0 = Date.now();
await p.goto(url + '#dev');
await p.waitForFunction(() => window.koa && document.querySelector('.title'), null, { timeout: 240000 });
console.log('loaded', Date.now() - t0, 'ms');
for (const s of JSON.parse(steps)) {
  if (s.eval) console.log('eval', JSON.stringify(await p.evaluate(`(async()=>{const g=koa;${s.eval}})()`)));
  if (s.run) await p.evaluate(`koa.drawn(${s.run}, ${s.until ? `()=>{const g=koa;return ${s.until}}` : 'undefined'})`);
  if (s.wait) await p.waitForTimeout(s.wait);
  if (s.shot) { await p.screenshot({ path: `${out}/${s.shot}.png`, timeout: 120000 }); console.log('shot', s.shot, Math.round((Date.now() - t0) / 1000)); }
}
await b.close();
