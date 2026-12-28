// Rewards: a free case, its exact odds, opening it, the prize. The prize is the game's own draw at those odds: nothing here picks it.
import { open, menuUp, record, tap } from '../lib.mjs';
import { player, kit, play, glide } from './menu-kit.mjs';
const seconds = 18;
const { browser, page, errors } = await open(undefined, { seed: 5, seconds: seconds + 3, settings: { owner: false }, store: await player({ cases: 1 }) });
await menuUp(page); await kit(page); await tap(page, '.nx-t [data-tab="rewards"]'); await page.waitForTimeout(2500);
await page.addStyleTag({ content: '.ur-mode{visibility:hidden}' });   // (this build's "Test mode" line under the title)
await record(page, { name: 'prize-case', seconds, warm: 40, step: play([
  [1.3, (p) => tap(p, '.ur nav button:nth-child(3)')], [3.2, (p) => tap(p, '.ur-open')], [4.4, glide('.ur-scroll', { top: 480 }, 3600)], [8.6, glide('.ur-scroll', { top: 1e5 }, 1500)],
  [10.7, (p) => tap(p, '[data-confirm]')], [12.3, glide('.ur-scroll', { top: 1e5 }, 900)], [14.7, (p) => tap(p, '.ur-reveal > button', 1)], [13.6, (p) => p.evaluate(() => document.querySelector('.ur-reveal')?.innerText.replace(/\s+/g, ' '))],
]) });
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
