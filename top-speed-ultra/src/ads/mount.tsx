// The iPhone app's ad layer in its own React root (src/main.tsx imports this lazily, only when IOS_APP), so the game's
// App is untouched and a web build carries none of it.
import { createRoot } from 'react-dom/client';
import AdLayer from './AdLayer';
// (the styles as text, put in by hand: a CSS import in a lazy chunk makes Vite fetch a separate .css file, which a page
// opened from disk, or the app's single page, can't load)
import css from './ads.css?inline';

export function mountAds() {
  const st = document.createElement('style');
  st.id = 'ads-css'; st.textContent = css; document.head.append(st);
  const el = document.createElement('div');
  el.id = 'ads-root';
  document.body.append(el);
  createRoot(el).render(<AdLayer />);
}
