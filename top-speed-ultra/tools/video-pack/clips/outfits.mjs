// The Driver page: Kate, Chad and Luna one after another, then three outfits of rising rarity tried on Luna.
import { open, menuUp, record, tap } from '../lib.mjs';
import { player, kit, play, glide } from './menu-kit.mjs';
const seconds = 15, store = await player({ owned: ['luna', 'coastline_tee', 'nightwave_bomber', 'prism_street_set', 'santa_ana_set', 'aurora_shift_set', 'high_tide_set'] });
store['ocu.store.owned'] = { 'player-one': { at: Date.now(), items: ['cast-pack-duo-characters', 'cast-pack-duo-scarlatta'].map((entitlement) => ({ entitlement, sku: 'cast-pack-duo', granted_at: '2026-12-22T00:00:00Z' })) } };
const { browser, page, errors } = await open(undefined, { seed: 5, seconds: seconds + 3, settings: { owner: false, character: 'kate-morgan' }, store });
await menuUp(page); await kit(page); await tap(page, '.nx-t [data-tab="driver"]'); await page.waitForTimeout(3000);
const who = (n) => (p) => p.evaluate((n) => { const b = [...document.querySelectorAll('.cast-card')].find((e) => e.innerText.trim().startsWith(n)); b?.click(); return b?.innerText.split('\n')[0] ?? 'nobody'; }, n);
// (each figure made once beforehand, so none pops in late)
for (const n of ['Chad', 'Luna', 'Kate']) { await who(n)(page); await page.waitForTimeout(2500); }
await page.evaluate(() => { document.querySelector('.sheet-scroll').scrollTop = 112; });
const wear = (id) => (p) => tap(p, `.wr-sets [data-look="${id}"]`);
await record(page, { name: 'outfits', seconds, warm: 60, step: play([
  [2.0, who('Chad')], [4.0, who('Luna')], [6.0, (p) => tap(p, '#wardrobe-open')], [6.3, glide('.sheet-scroll', { dy: 105 }, 600)],
  [7.4, wear('nightwave_bomber')], [9.4, wear('prism_street_set')], [11.5, wear('high_tide_set')],
]) });
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
