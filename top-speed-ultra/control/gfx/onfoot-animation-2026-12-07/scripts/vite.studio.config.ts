// Builds the motion studio (scripts/studio) from the checked-out source into a folder given by STUDIO_OUT:
//   STUDIO_OUT=/path/to/out npx vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
import { defineConfig } from 'vite';
const here = decodeURIComponent(new URL('./studio/', import.meta.url).pathname);
export default defineConfig({
  root: here, base: './',
  build: { outDir: process.env.STUDIO_OUT, emptyOutDir: true, target: 'es2020', assetsInlineLimit: 100000000, chunkSizeWarningLimit: 9000 },
});
