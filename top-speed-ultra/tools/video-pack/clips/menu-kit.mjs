// What the three menu clips share: a player with a few cars, the menu's music started by a touch, and two things the camera's clock doesn't
// reach on its own: smooth scrolls (made on our clock) and Home's street, an animated picture (its own frames, at its own speed).
import { wallet } from '../lib.mjs';
const { ODDS, POOL } = await import('../../../src/ultra/rules.ts');
const FOUNDER = ['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver', 'graphics-ultra'];
/** `serial`: an example number for the Founder plate (without one it reads TEST) */
export async function player({ vehicles = ['rossini-gt'], car = 'rossini-gt', founder = false, serial = 42, cases = 0, owned = [], gems = 320 } = {}) {
  const at = Date.now(), c = Array.from({ length: cases }, (_, i) => ({ id: 'clip/' + i, version: 1, cost: 0, source: 'earned', pool: POOL, odds: ODDS }));
  return { ...await wallet(owned, { cases: c, gems, earned: gems }), 'tsu.founderReveal': '1',
    ...(founder ? { 'ocu.store.owned': { 'player-one': { at, items: FOUNDER.map((entitlement) => ({ entitlement, sku: 'hypercar-founder', granted_at: '2026-12-22T00:00:00Z', serial })) } } } : {}),
    'tsu.profile': { v: 1, username: 'Driver', avatar: 0, xp: 5200, credits: 4200, timeDriven: 9000, distance: 620, topSpeed: 0, bestStreak: 0, nearMisses: 0, cleanPasses: 0, collisions: 0, interchanges: 0, runs: 12, freeways: [], vehicles, car, homes: ['orangewood'], home: 'orangewood', studioGranted: true, story: { done: [], read: [] }, achievements: [], created: at } };
}
export async function kit(page) {
  await page.evaluate(async () => {
    // whole milliseconds, as a real clock gives (lib.mjs's Date.now has fractions, which the wallet refuses), and new Date() on our clock too
    const D = Date, now = D.now; D.now = () => Math.floor(now()); window.Date = new Proxy(D, { construct: (T, a) => (a.length ? new T(...a) : new T(D.now())) });
    // smooth scrolls on our clock
    const raw = Element.prototype.scrollTo, live = new Map();
    window.__glide = (el, o, ms = 450) => { const x0 = el.scrollLeft, y0 = el.scrollTop, x1 = Math.max(0, Math.min(o.left ?? x0, el.scrollWidth - el.clientWidth)), y1 = Math.max(0, Math.min(o.top ?? y0, el.scrollHeight - el.clientHeight)), t0 = performance.now(), key = {}; live.set(el, key); el.style.scrollSnapType = 'none'; el.style.scrollBehavior = 'auto';
      const go = () => { if (live.get(el) !== key) return; const k = Math.min(1, (performance.now() - t0) / ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; raw.call(el, x0 + (x1 - x0) * e, y0 + (y1 - y0) * e); if (k < 1) requestAnimationFrame(go); else { live.delete(el); el.style.scrollSnapType = ''; el.style.scrollBehavior = ''; } }; requestAnimationFrame(go); };
    Element.prototype.scrollTo = function (a, b) { if (a && typeof a === 'object' && a.behavior === 'smooth') return window.__glide(this, a); return typeof a === 'object' ? raw.call(this, a) : raw.call(this, a, b); };
    const by = Element.prototype.scrollBy; Element.prototype.scrollBy = function (a, b) { if (a && typeof a === 'object' && a.behavior === 'smooth') return window.__glide(this, { left: this.scrollLeft + (a.left ?? 0), top: this.scrollTop + (a.top ?? 0) }); return typeof a === 'object' ? by.call(this, a) : by.call(this, a, b); };
    // Home's street: the same picture's frames, drawn when our clock says
    const S = { t0: null }; window.__street = async () => {
      const img = document.querySelector('.nx-loop[data-ready]:not(canvas)'); if (!img) return;
      if (!S.dec) { S.dec = new ImageDecoder({ type: 'image/webp', data: await (await fetch(img.src)).arrayBuffer() }); await S.dec.tracks.ready; await S.dec.completed; S.n = S.dec.tracks.selectedTrack.frameCount; S.d = (await S.dec.decode({ frameIndex: 0 })).image.duration / 1000 || 1000 / 15; }
      let c = img.parentElement.querySelector('canvas.nx-loop'); if (!c) { c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.className = img.className; c.dataset.ready = 'true'; img.after(c); img.style.visibility = 'hidden'; S.at = -1; }
      S.t0 ??= performance.now(); const i = Math.floor((performance.now() - S.t0) / S.d) % S.n; if (i === S.at) return; S.at = i;
      const f = (await S.dec.decode({ frameIndex: i })).image; c.getContext('2d').drawImage(f, 0, 0); f.close(); return [S.n, S.d];
    };
    // the first touch starts the menu's music, as it does for a player
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch' })); document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch' }));
  });
  await page.waitForTimeout(6000);   // (the music decodes)
  console.log('street', JSON.stringify(await page.evaluate(() => window.__street())), 'music', await page.evaluate(() => window.__game.audio.ready));
}
/** cues: [[second, async (page) => ...]]; each runs once, on its frame */
export const play = (cues) => async (page, f) => { await page.evaluate(() => window.__street()); for (const [s, fn] of cues) if (f === Math.round(s * 60)) { const r = await fn(page); if (r !== undefined) console.log(s, r); } };
export const glide = (sel, o, ms) => (page) => page.evaluate(([s, o, ms]) => { const e = [...document.querySelectorAll(s)].pop(); if (!e) return 'no ' + s; window.__glide(e, { left: o.dx != null ? e.scrollLeft + o.dx : o.left, top: o.dy != null ? e.scrollTop + o.dy : o.top }, ms); return `${s} ${Math.round(e.scrollTop)} of ${e.scrollHeight - e.clientHeight}`; }, [sel, o, ms]);
