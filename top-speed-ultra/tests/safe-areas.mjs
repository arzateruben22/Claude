// The iPhone's safe areas in a test browser (PROJECT_OC_APP_STORE.md A3). Playwright can't draw a notch, the Dynamic
// Island or the home bar, but Chromium can be told what env(safe-area-inset-*) is (the DevTools protocol's
// Emulation.setSafeAreaInsetsOverride), so the game's own CSS is tested as it is, with no hook in the game.
// Used by the regression suite's phone group and by tests/app-build.mjs.
//
//   IPHONE_INSETS   the current iPhones' insets in CSS px: upright 59 at the top (the Dynamic Island) and 34 at the
//                   bottom (the home bar); sideways 59 on both sides and 21 at the bottom
//   setInsets(page, insets)     emulate them (null: back to none)
//   insetOffenders(page, insets) every visible control and every element with text of its own whose visible part
//                   reaches into an inset band: [] when nothing does
export const IPHONE_INSETS = {
  portrait: { top: 59, right: 0, bottom: 34, left: 0 },
  landscape: { top: 0, right: 59, bottom: 21, left: 59 },
};
// the sizes the checks use (CSS px): the 6.9" iPhone (16/17 Pro Max) and the 6.1" (16/17), upright and sideways
export const IPHONE_SIZES = {
  portrait: [[440, 956], [393, 852]],
  landscape: [[956, 440], [852, 393]],
};

const sessions = new WeakMap();
export async function setInsets(page, insets) {
  let s = sessions.get(page);
  if (!s) { s = await page.context().newCDPSession(page); sessions.set(page, s); }
  await s.send('Emulation.setSafeAreaInsetsOverride', { insets: insets ?? { top: 0, right: 0, bottom: 0, left: 0 } });
}

// in the page: what reaches into the bands. A control (a button, a link, a field, anything with a role a finger can
// use) or a piece of text, visible (not display:none, hidden or transparent), cut to what its scrolling ancestors and
// the window show (not counted: a line that a scroll the player can still make brings clear). Full-bleed pictures, the 3D view and panel backgrounds may (and should) run under the bands.
export function insetOffenders(page, insets) {
  return page.evaluate((band) => {
    const W = innerWidth, H = innerHeight;
    const CONTROL = 'button, a[href], input, select, textarea, summary, [role="button"], [role="radio"], [role="tab"], [role="switch"], [role="slider"], [role="checkbox"], [role="link"]';
    const els = new Set(document.querySelectorAll(CONTROL));
    for (const e of document.querySelectorAll('#root *')) {
      if (e.closest('svg') && e.tagName !== 'text') continue;
      for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { els.add(e); break; }
    }
    const bad = [];
    for (const e of els) {
      if (e.closest('[aria-hidden="true"]') && !e.matches(CONTROL)) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      let op = 1, gone = false;
      for (let a = e; a && a.nodeType === 1; a = a.parentElement) {
        const c = getComputedStyle(a);
        if (c.display === 'none' || c.visibility === 'hidden' || c.contentVisibility === 'hidden') { gone = true; break; }
        op *= Number(c.opacity);
      }
      if (gone || op < 0.05) continue;
      let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom, more = { down: false, up: false };
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const c = getComputedStyle(a);
        if (c.overflowX === 'visible' && c.overflowY === 'visible' && c.clipPath === 'none') continue;
        const b = a.getBoundingClientRect();
        // a list the player can still scroll: what passes under a band mid-scroll comes clear at the scroll's end, as
        // in any iPhone scroll view (the panel's own padding keeps its last line clear: that part is still checked)
        if (/auto|scroll/.test(c.overflowY) && a.scrollHeight > a.clientHeight + 1) {
          if (a.scrollTop + a.clientHeight < a.scrollHeight - 1) more.down = true;
          if (a.scrollTop > 1) more.up = true;
        }
        if (c.overflowX !== 'visible') { x0 = Math.max(x0, b.left); x1 = Math.min(x1, b.right); }
        if (c.overflowY !== 'visible') { y0 = Math.max(y0, b.top); y1 = Math.min(y1, b.bottom); }
      }
      x0 = Math.max(x0, 0); y0 = Math.max(y0, 0); x1 = Math.min(x1, W); y1 = Math.min(y1, H);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      const into = [];
      if (band.top && y0 < band.top - 0.5 && !more.up) into.push(`top ${Math.round(band.top - y0)}`);
      if (band.bottom && y1 > H - band.bottom + 0.5 && !more.down) into.push(`bottom ${Math.round(y1 - (H - band.bottom))}`);
      if (band.left && x0 < band.left - 0.5) into.push(`left ${Math.round(band.left - x0)}`);
      if (band.right && x1 > W - band.right + 0.5) into.push(`right ${Math.round(x1 - (W - band.right))}`);
      if (!into.length) continue;
      const name = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 28);
      const cls = typeof e.className === 'string' ? e.className.split(' ').filter(Boolean).slice(0, 2).join('.') : '';
      bad.push(`${e.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${name}" ${into.join(', ')} px`);
    }
    return [...new Set(bad)];
  }, insets);
}
