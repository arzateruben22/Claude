import { defineConfig, loadEnv } from 'vite';
import { includeStudies, studyPictures } from './src/ultra/garageBuild';
import react from '@vitejs/plugin-react';
import { trimSlice as lot57Slice } from './src/onfoot/vite.config';
import { trimSlice as barSlice } from './src/onfoot/vite.sportsbar.config';

// Relative paths so the build runs from any folder (or a file:// double-click via scripts/single-file.mjs).
// The on-foot venues (Lot 57, Stoppage Time) are dynamic imports: their own chunks, loaded only when you get out of
// the car (src/game/onfoot.ts), so the game boots as before; scripts/single-file.mjs folds every chunk into the page.
// Their map slices are trimmed at build time by the venues' own plugins, as on their standalone pages.
export default defineConfig({
  base: './',
  // the iPhone app build (npm run build:ios, src/platform.ts): a constant, so a web build folds every app branch away
  define: { __PRIVATE_GARAGE__: JSON.stringify(includeStudies(loadEnv('production',process.cwd()))),
    __IOS_APP__: JSON.stringify(String(process.env.VITE_IOS_APP ?? '').trim() === 'true'), __START_VENUE__: JSON.stringify(String(process.env.VITE_START_VENUE ?? '').trim()) },
  plugins: [studyPictures(includeStudies(loadEnv('production', process.cwd()))), react(), lot57Slice(), barSlice()],
  json: { stringify: true },      // the network data is ~2 MB: JSON.parse beats a JS object literal
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: (file) => /\/(black-crown|muse-bow)\.glb$/.test(file),
    modulePreload: false,
    rollupOptions: { output: { manualChunks: undefined } },
  },
  server: { host: '127.0.0.1' },
});
