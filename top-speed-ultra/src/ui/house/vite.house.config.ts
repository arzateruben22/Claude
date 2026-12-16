// The house's slice 3 screens, previewed with fixture data (preview/): a standalone page, NOT part of the game's
// build (the game's vite.config.ts and App.tsx don't know it). From the game folder:
//   npx vite --config src/ui/house/vite.house.config.ts              dev server (port 5759; the sports bar's is 5758)
//   npx vite build --config src/ui/house/vite.house.config.ts        dist/house-ui/index.html, one file
// It writes its own folder, so the game's build and the venues' builds don't empty it (or it them).
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const here = decodeURIComponent(new URL('./preview', import.meta.url).pathname);
const out = decodeURIComponent(new URL('../../../dist/house-ui/', import.meta.url).pathname);
const game = decodeURIComponent(new URL('../../../', import.meta.url).pathname);

/** the bundled script folded into the page (like src/onfoot/vite.sportsbar.config.ts), so it opens from disk */
function singleFile(): Plugin {
  return {
    name: 'house-ui-single-file',
    enforce: 'post',
    generateBundle(_o, bundle) {
      const html = Object.values(bundle).find((b) => b.type === 'asset' && b.fileName.endsWith('.html'));
      if (!html || html.type !== 'asset') return;
      let src = String(html.source);
      for (const [name, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'chunk') {
          const tag = new RegExp(`<script[^>]*src="[^"]*${chunk.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>`);
          const code = chunk.code.replace(/<\/script/gi, '<\\/script');
          src = src.replace(tag, () => `<script type="module">${code}</script>`);
          delete bundle[name];
        } else if (chunk.fileName.endsWith('.css')) {
          const tag = new RegExp(`<link[^>]*href="[^"]*${chunk.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`);
          src = src.replace(tag, () => `<style>${String(chunk.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = src;
    },
  };
}

export default defineConfig({
  root: here,
  base: './',
  plugins: [react(), singleFile()],
  build: {
    outDir: out,
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true, manualChunks: undefined } },
  },
  server: { host: '127.0.0.1', port: 5759, fs: { allow: [game] } },
});
