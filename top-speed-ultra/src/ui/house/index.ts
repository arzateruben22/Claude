// The walking host disables the driving styles while a venue is visible, so the
// print book supplies its own small sheet for the lifetime of the dialog.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { HouseBook, RoomId } from '../../game/house';
import { HouseScreens } from './HouseScreens';
import style from './house.css?inline';

export function mountStudio(
  host: HTMLElement, book: HouseBook, close: () => void, initialRoom: RoomId = 'studio', retro = false,
): () => void {
  const node = document.createElement('div');
  node.className = 'house-ov';
  node.dataset.studio = retro ? 'retro' : 'standard';
  const css = document.createElement('style');
  css.textContent = style;
  host.append(css, node);
  const root = createRoot(node);
  root.render(createElement(HouseScreens, { book, initialRoom, onClose: close }));
  return () => {
    root.unmount();
    node.remove();
    css.remove();
  };
}
