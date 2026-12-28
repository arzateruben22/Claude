// who has hands out of the owner's picture: made by tools/hands-picture/make.py, not by hand
import type { PictureData } from '../picture-hands';
export const PICTURE_DATA: Record<string, () => Promise<{ default: PictureData }>> = {
  'chad': () => import('./chad'),
};
