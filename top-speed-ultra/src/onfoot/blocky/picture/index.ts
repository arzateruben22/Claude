// who has hands out of the owner's picture: made by tools/hands-picture/make.py, not by hand
import type { PictureData } from '../picture-hands';
// (each driver's picture is a file of its own beside their mesh, fetched with it. Vite finds the pictures here as it builds the game. A test that bundles the game's code
// without Vite has no build mode, takes no picture and needs no loader for one: until 2026-12-28 each mesh imported its own .jpg, and every such test stopped at it)
const TEX: Record<string, () => Promise<string>> = import.meta.env?.MODE ? import.meta.glob<string>('./*.jpg', { query: '?url', import: 'default' }) : {};
const one = (id: string, mesh: () => Promise<{ default: Omit<PictureData, 'tex'> }>) => () => Promise.all([mesh(), TEX[`./${id}.jpg`]?.() ?? Promise.resolve('')]).then(([m, tex]) => ({ default: { ...m.default, tex } as PictureData }));
export const PICTURE_DATA: Record<string, () => Promise<{ default: PictureData }>> = {
  'chad': one('chad', () => import('./chad')),
  'danny-tran': one('danny-tran', () => import('./danny-tran')),
  'driver-f': one('driver-f', () => import('./driver-f')),
  'driver-m': one('driver-m', () => import('./driver-m')),
  'jas-cruz': one('jas-cruz', () => import('./jas-cruz')),
  'kate-morgan': one('kate-morgan', () => import('./kate-morgan')),
  'leila-farahani': one('leila-farahani', () => import('./leila-farahani')),
  'luna': one('luna', () => import('./luna')),
  'marcus-bell': one('marcus-bell', () => import('./marcus-bell')),
  'mateo-reyes': one('mateo-reyes', () => import('./mateo-reyes')),
};
