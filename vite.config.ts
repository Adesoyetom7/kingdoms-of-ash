import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** `npm run build:single` folds everything into one HTML file that opens with a double click. */
function inlineEverything(): Plugin {
  return {
    name: 'koa-inline', enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset') return;
      let out = String(html.source);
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

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'single' ? [inlineEverything()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 6000, target: 'es2022', modulePreload: false, ...(mode === 'single' ? { assetsInlineLimit: 1e7, rollupOptions: { output: { inlineDynamicImports: true } } } : {}) },
}));
