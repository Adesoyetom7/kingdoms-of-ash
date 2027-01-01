import react from '@vitejs/plugin-react';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** `npm run build:single` folds everything into one HTML file that opens with a double click. */
function inlineEverything(): Plugin {
  return {
    name: 'koa-inline', enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset') return;
      let out = String(html.source).replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n?/g, '');
      for (const [name, f] of Object.entries(bundle)) {
        if (f.type === 'chunk') {
          out = out.replace(new RegExp(`<script[^>]*src="[^"]*${f.fileName}"[^>]*></script>`), '')
            .replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script></body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          out = out.replace(new RegExp(`<link[^>]*href="[^"]*${f.fileName}"[^>]*>`), () => `<style>${f.source}</style>`);
          delete bundle[name];
        }
      }
      html.source = out;
    },
  };
}

/**
 * Serves the folder reference-audio beside this file while developing, and only then. It holds music that may not be passed on,
 * so git ignores it and no build ever looks at it. See docs/AUDIO.md.
 */
function referenceAudio(): Plugin {
  const dir = new URL('./reference-audio/', import.meta.url), names = () => (existsSync(dir) ? readdirSync(dir).filter((f) => /^[a-z-]+\.mp3$/.test(f)) : []);
  return {
    name: 'koa-reference-audio', apply: 'serve',
    configureServer(s) {
      s.middlewares.use('/reference-audio', (req, res) => {
        const f = (req.url ?? '').slice(1).split('?')[0]; if (f === 'list.json') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(names().map((n) => n.slice(0, -4)))); return; }
        if (!names().includes(f)) { res.statusCode = 404; res.end(); return; }
        const at = new URL(f, dir), size = statSync(at).size, m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? ''), a = m ? +m[1] : 0, b = m?.[2] ? +m[2] : size - 1;
        res.writeHead(m ? 206 : 200, { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-length': b - a + 1, ...(m ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) }); createReadStream(at, { start: a, end: b }).pipe(res);
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), referenceAudio(), ...(mode === 'single' ? [inlineEverything()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 6000, target: 'es2022', modulePreload: false, ...(mode === 'single' ? { assetsInlineLimit: 1e7, rollupOptions: { output: { inlineDynamicImports: true } } } : {}) },
}));
