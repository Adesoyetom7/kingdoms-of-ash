// Usage: node scripts/shot.mjs <out.png> <url> [width] [height] [waitTitle]
import { chromium } from 'playwright-core';
const [, , out, url, w = 1600, h = 600, title = 'ready'] = process.argv;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|404/.test(m.text()) && console.log(m.type(), m.text().slice(0, 600)));
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(url);
await p.waitForFunction((t) => document.title === t, title, { timeout: 90000 }).catch(() => console.log('timeout waiting for title'));
await p.screenshot({ path: out });
await b.close();
