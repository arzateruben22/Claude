// The Garage: the row of cars with their badges, the Tempesta chosen, two colours tried on it, then the Founder Edition's page.
import { open, menuUp, record, tap } from '../lib.mjs';
import { player, kit, play, glide } from './menu-kit.mjs';
const seconds = 20;
const { browser, page, errors } = await open(undefined, { seed: 5, seconds: seconds + 3, settings: { owner: false }, store: await player({ vehicles: ['rossini-gt', 'rossini-brio', 'vela-e', 'rossini-corsa'], founder: true }) });
await menuUp(page); await kit(page); await tap(page, '.nx-t [data-tab="garage"]'); await page.waitForTimeout(5000);
const INFO = '.gcell.centred .car-info', card = (id) => (p) => tap(p, `[data-tab-car="${id}"]`), colour = (id) => (p) => tap(p, `.gx-chip[data-colour="${id}"]`);
console.log(await page.evaluate(() => [...document.querySelectorAll('[data-tab-car]')].map((e) => e.dataset.tabCar).join()));
await record(page, { name: 'garage', seconds, warm: 60, step: play([
  [1.3, card('vela-e')], [2.6, card('rossini-corsa')], [4.3, (p) => tap(p, '.centred .drive-car')], [5.6, (p) => tap(p, 'text=^Paint & Wheels$')],
  [7.4, (p) => tap(p, '.gx-chip', 11)], [9.4, (p) => tap(p, '.gx-chip', 14)],
  [11.4, (p) => tap(p, 'text=^Cars$')], [11.8, card('oc-hyper')], [12.7, (p) => tap(p, 'text=^Replay reveal')], [16.0, glide(INFO, { dy: 330 }, 1300)],
  [12.3, (p) => p.evaluate(() => [...document.querySelectorAll('.centred, .centred *')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => `${e.className} ${e.scrollHeight}/${e.clientHeight}`).join())],
]) });
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
