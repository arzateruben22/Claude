// who has hands out of the owner's picture: made by tools/hands-picture/make.py (and open.py, the open push hand), not by hand
import type { OpenData, PictureData } from '../picture-hands';
// (each driver's picture is a file of its own beside their mesh, fetched with it. Vite finds the pictures here as it builds the game. A test that bundles the game's code
// without Vite has no build mode, takes no picture and needs no loader for one: until 2026-12-28 each mesh imported its own .jpg, and every such test stopped at it)
const TEX: Record<string, () => Promise<string>> = import.meta.env?.MODE ? import.meta.glob<string>('./*.jpg', { query: '?url', import: 'default' }) : {};
const tex = (n: string) => TEX[`./${n}.jpg`]?.() ?? Promise.resolve('');
const one = (id: string, mesh: () => Promise<{ default: Omit<PictureData, 'tex'> }>, open?: () => Promise<{ default: Omit<OpenData, 'tex'> }>) => () => Promise.all([mesh(), tex(id), open?.(), open ? tex(id + '-open') : '']).then(([m, t, o, ot]) => ({ default: { ...m.default, tex: t, ...(o ? { open: { ...o.default, tex: ot } } : {}) } as PictureData }));
export const PICTURE_DATA: Record<string, () => Promise<{ default: PictureData }>> = {
  'chad': one('chad', () => import('./chad'), () => import('./chad-open')),
  'luna': one('luna', () => import('./luna'), () => import('./luna-open')),
};
