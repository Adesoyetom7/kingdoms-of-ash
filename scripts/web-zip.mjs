// The website as one zip to drop into Cloudflare (Workers & Pages): npm run web -- <where to put it>. See docs/PHONE.md.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
const sh = (c, a, o = {}) => execFileSync(c, a, { stdio: 'inherit', ...o }), out = process.argv[2] ?? 'kingdoms-of-ash-web.zip';
if (!existsSync('public/models/private/ade-exile-v2.glb')) { console.error('The official models are not in public/models/private. The site would show the older bodies.'); process.exit(1); }
sh('npm', ['run', '-s', 'phone']); sh('npm', ['run', '-s', 'build']);
// Bodies and a backup that are only ever shown when the official models are missing.
for (const f of readdirSync('dist/models')) if (/^(ade\.glb|ade-cloth|soldier|brute)/.test(f)) rmSync(`dist/models/${f}`, { recursive: true }); rmSync('dist/models/private/ade-exile.glb', { force: true });
const all = readdirSync('dist', { recursive: true }).map(String).filter((f) => statSync(`dist/${f}`).isFile()), big = all.filter((f) => statSync(`dist/${f}`).size > 25 * 1024 * 1024), lent = all.filter((f) => /reference|damnation|defend-yourself|forest-of-torment|going-to-attack|heart-of-battle|become-king|enzo|inner-quest|morning-breeze|palaver/.test(f));
if (big.length || lent.length || all.length > 1000) { console.error('Not fit to upload:', { big, lent, files: all.length }); process.exit(1); }
rmSync(out, { force: true }); sh('zip', ['-qr', out.startsWith('/') ? out : `../${out}`, '.'], { cwd: 'dist' });
console.log(`${all.length} files, ${(all.reduce((n, f) => n + statSync(`dist/${f}`).size, 0) / 1e6).toFixed(1)} MB on the site, ${(statSync(out).size / 1e6).toFixed(1)} MB zip`);
