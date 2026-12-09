// Vite's ?raw imports (a file's text as a string): the venues' pages, read by src/game/onfoot.ts
declare module '*?raw' { const text: string; export default text; }
declare module '*?inline' { const text: string; export default text; }   // (src/ads/mount.tsx: the ad layer's CSS as text)
