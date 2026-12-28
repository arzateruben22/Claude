// Home with the moving neon street, four cars picked one after another, then the three modes.
import { open, menuUp, record, tap } from '../lib.mjs';
import { player, kit, play, glide } from './menu-kit.mjs';
const seconds = 16;
const { browser, page, errors } = await open(undefined, { seed: 5, seconds: seconds + 3, settings: { owner: false }, store: await player({ vehicles: ['rossini-gt', 'rossini-brio', 'vela-e', 'rossini-corsa'] }) });
await menuUp(page); await kit(page);
const car = (id) => (p) => tap(p, `.mp-car[data-car="${id}"]`);
await record(page, { name: 'menu', seconds, warm: 60, warmStep: (p) => p.evaluate(() => window.__street()), step: play([
  [2.2, car('rossini-brio')], [3.6, glide('.mp-cars', { dx: 240 }, 700)], [4.5, car('vela-e')], [6.0, glide('.mp-cars', { dx: 240 }, 700)], [6.9, car('rossini-corsa')],
  [9.2, glide('.sheet-scroll', { dy: 95 }, 900)], [10.6, (p) => tap(p, '.mode-cell[data-tile]:not([data-tile="free"]) .mode')], [13.4, (p) => tap(p, '.mode-cell[data-tile="free"] .mode')],
]) });
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
