// The chat boxes in Liquid Glass, take G1 "Clear" (owner, 2026-12-21: "Let's do G1 for the chat boxes"; the brief
// owner-refs/briefs/chat-glass-2026-12-21.md; the look src/ui/chatGlass.css). On real frames of the game, an iPhone's size at a
// true 2x, upright and sideways, with an iPhone 14's safe areas:
//   lot / vv: the talk panel, the typing box over a keyboard, the caption, day and night: every target 44 px or larger, no word
//           under 12 px, every spoken line 15 px or larger, all inside the safe areas; words 4.5:1 or better against the frame
//           behind them (icons 3:1), glass and solid; the glass's own numbers by day and dim; the two typefaces really loaded; at
//           most three blurs. At Vega & Vinnie's also the bubbles: a full room talking puts up at most three, none on another,
//           on a nearer speaker's face or on their own (in third person with the talk panel up too), no chat icon on a speaker's face, tails on the straight edge; the switch on the pause sheet, kept after a reload
//   solid:  no blur and a solid tint with the switch off, with "Increase Contrast", with "Reduce Transparency"; no motion with
//           "Reduce Motion"
//   fans:   Chad's button, ring, photo chip and the fans' bubbles: sizes, contrast, at most three blurs with everything up
//   drive:  the chat dock, its Nearby list and the folded button, day: the same, one blur, clear of the STEER pad; the switch in
//           Settings
//   time:   (only when named) the frame time with the talk panel hidden, clear and solid, at Low and at HD. Prints, checks nothing
//   npm run build && npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/chat-glass.mjs [dist] [--only=lot,vv,solid,fans,drive] [--shape=p|l]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { phone, openVenue, promptLot, promptBar, type, untype, openDrive, blurs, contrast, lowest, settle, NOTCH, KEYBOARD } from './chat-glass-lib.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), args = process.argv.slice(2);
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? join(ROOT, 'dist'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1].split(',');
const only = opt('only', 'lot,vv,solid,fans,drive'), shapes = opt('shape', 'p,l');
let pass = 0, fail = 0; const results = [];
const check = (name, ok, detail) => { (ok ? pass++ : fail++); results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };
const j = JSON.stringify;

/** the sizes of everything shown in `sel`: targets under 44 px, words under 12, lines under 15, anything out of `safe` */
const sizes = (page, sel, safe) => page.evaluate(({ sel, safe }) => {
  const bad = [], n = { targets: 0, words: 0, lines: 0 }, S = safe ?? { t: 0, r: 0, b: 0, l: 0 };
  const shown = (e) => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false; } return true; };
  for (const root of document.querySelectorAll(sel)) {
    if (!shown(root)) continue;
    const r = root.getBoundingClientRect();
    if (r.left < S.l || r.top < S.t || r.right > innerWidth - S.r || r.bottom > innerHeight - S.b) bad.push(`${root.id || root.className} outside the safe area: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    for (const e of [root, ...root.querySelectorAll('*')]) {
      if (!shown(e)) continue;
      const cs = getComputedStyle(e), b = e.getBoundingClientRect(), what = (e.id || e.className || e.tagName) + '';
      if (e.matches('button, input, a')) { n.targets++; if (b.width < 43.9 || b.height < 43.9) bad.push(`target ${what} ${b.width.toFixed(1)} x ${b.height.toFixed(1)}`); }
      if (e.tagName === 'INPUT' || [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) {
        const px = parseFloat(cs.fontSize), line = e.matches('.cg-line, #caption, .cg-field'); n.words++; if (line) n.lines++;
        if (px < 12 || (line && px < 15)) bad.push(`${what} ${px} px`);
        if (!/^"?(Inter Variable|Chakra Petch)/.test(cs.fontFamily) && !e.matches('kbd')) bad.push(`${what} is set in ${cs.fontFamily.slice(0, 30)}`);
      }
    }
  }
  return { bad, n };
}, { sel, safe });
/** (`icon`: a button with no words in it) */
async function sized(at, page, sel, safe, icon = false) { const s = await sizes(page, sel, safe); check(`${at}: targets 44 px, words 12, lines 15, inside the safe areas, in the two typefaces`, !s.bad.length && (icon ? s.n.targets : s.n.words) > 0, s.bad.length ? s.bad.slice(0, 6).join('; ') : j(s.n)); }
/** words 4.5:1, icons 3:1 */
async function read(at, page, pieces) {
  const rows = await contrast(page, pieces), low = lowest(rows), bad = rows.filter((r) => r.ratio < (r.name.startsWith('icon') ? 3 : 4.5));
  const missing = Object.keys(pieces).filter((k) => !(k in low));
  check(`${at}: words 4.5:1 or better on the real frame`, !bad.length && !missing.length, (bad.length ? 'UNDER: ' + bad.map((r) => `${r.name} "${r.text}" ${r.ratio}${r.why ? ' ' + r.why : ''}`).join('; ') + ' of ' : '') + (missing.length ? 'NOT SEEN: ' + missing + ' ' : '') + j(low));
}
const TALK = { name: '#caption .cg-name', line: '#caption', answer: '#reply0', type: '#replyType', 'icon close': '#talkClose svg' };      // (owner, 2026-12-29: smaller boxes; the two small labels are gone from the screen)
const TYPE = { name: '#chatBox .cg-name', to: '#chatTo', count: '#chatCount', typed: '#chatInput', send: '#chatSend', 'icon cancel': '#chatBox .cg-cancel svg' };
const BUBBLE = { 'bubble name': '#speech .say.on .cg-name', 'bubble line': '#speech .say.on .cg-line' };
const threeBlurs = async (at, page, exact) => { const b = await blurs(page); check(`${at}: ${exact ?? 'at most three'} blur${exact === 1 ? '' : 's'}`, exact ? b.length === exact : b.length <= 3 && b.length > 0, `${b.length}: ${b.map((x) => x.what.replace(/cg-/g, '')).join(' | ')}`); return b; };

async function talk(v, s) {
  const ph = await phone(s), safe = NOTCH[s];
  try {
    for (const hour of [12, 21]) {
      const at = `${v} ${hour === 12 ? 'noon' : 'night'} ${s === 'p' ? 'upright' : 'sideways'}`;
      const page = await openVenue(ph, dist, v === 'vv' ? 'vv' : 'lot57', { hour, insets: safe });
      const r = v === 'vv' ? await promptBar(page, { outdoor: hour === 12 }) : await promptLot(page);
      check(`${at}: someone waits on your answer`, r.up, `${r.who}: ${r.line}`);
      if (!r.up) { await page.close(); continue; }
      await settle(page);
      await sized(`${at}: talk panel`, page, '#talkPanel', safe);
      const g = await page.evaluate(() => { const p = getComputedStyle(document.getElementById('talkPanel')); return { light: document.documentElement.dataset.light ?? 'day', f: p.backdropFilter || p.webkitBackdropFilter, fonts: [document.fonts.check('600 13px "Chakra Petch"'), document.fonts.check('500 16px "Inter Variable"')], loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) }; });
      const dim = hour === 21, want = dim ? 'blur(6px) contrast(0.62) brightness(0.7) saturate(2.3)' : 'blur(6px) contrast(0.62) brightness(0.57) saturate(2.6)';
      check(`${at}: the glass is the study's, ${dim ? 'dim' : 'day'}`, g.light === (dim ? 'dim' : 'day') && g.f === want, `${g.light}, ${g.f}`);
      check(`${at}: both typefaces come from the game's own files`, g.fonts.every(Boolean) && ['Chakra Petch', 'Inter Variable'].every((f) => g.loaded.includes(f)), g.loaded.join(', '));
      await threeBlurs(`${at}: talk panel up`, page);
      await read(`${at}: talk panel`, page, TALK);
      if (v === 'vv') {
        const m = await page.evaluate(() => ({ chat: getComputedStyle(document.getElementById('chatBtn')).display, say: window.__onfoot.speech().shown }));
        check(`${at}: the chat button steps aside; only the talk's own bubble`, m.chat === 'none' && m.say.length <= 1, `${m.chat}, ${m.say.map((x) => x.name)}`);
        // (2026-12-22: from their drawn eyes; it was a point 1.6 m over the floor, 20 px under Aisha's real ones. Down to the mouth, 0.15 m under: it was 0.08 until 2026-12-28, which is only the nose on these heads)
        // (the look tips down until they are clear, 2026-12-28: read half a second later, once it has)
        if (s === 'l') { const p = await page.evaluate((id) => { window.__onfoot.stepFrames(15, 1 / 30); return ({ top: document.getElementById('talkPanel').getBoundingClientRect().top, e: window.__onfoot.headAt(id) }); }, r.id); check(`${at}: the panel is clear of the speaker's eyes and mouth`, p.e && p.top > p.e.y + Math.max(8, 0.15 * p.e.m), `eyes at ${p.e?.y}, ${p.e?.m} px a metre, the panel from ${Math.round(p.top)}`); }
      }
      // (2026-12-28) Diamond Boulevard too: a level look at whoever spoke, a second and a half, and their whole face stands over the panel
      else if (s === 'l') { const p = await page.evaluate((id) => { const o = window.__onfoot, n = o.npcs().find((m) => m.id === id), me = o.pos(); if (!n || !o.headAt) return {}; o.look(Math.atan2(n.x - me.x, n.z - me.z) * 180 / Math.PI, 0); o.stepFrames(45, 1 / 30); return { top: document.getElementById('talkPanel').getBoundingClientRect().top, e: o.headAt(id) }; }, r.id); check(`${at}: the panel is clear of the speaker's eyes and mouth`, p.e && p.top > p.e.y + Math.max(8, 0.15 * p.e.m), `eyes at ${p.e?.y}, ${p.e?.m} px a metre, the panel from ${Math.round(p.top)}`); }
      await type(page, s, 'Offside is offside'); await settle(page);
      await sized(`${at}: typing`, page, '#chatBox .cg-type', { ...safe, b: 0 });
      const t = await page.evaluate(() => ({ b: document.querySelector('#chatBox .cg-type').getBoundingClientRect().bottom, h: innerHeight, panel: getComputedStyle(document.getElementById('talkPanel')).display }));
      check(`${at}: the typing box sits just over the keyboard, the panel gone`, t.b <= t.h - KEYBOARD[s] && t.b > t.h - KEYBOARD[s] - 24 && t.panel === 'none', `ends ${Math.round(t.h - KEYBOARD[s] - t.b)} px over it`);
      if (v === 'vv') {
        const cut = await page.evaluate(() => { const T = document.querySelector('#chatBox .cg-type').getBoundingClientRect(); return [...document.querySelectorAll('#speech .say.on')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > T.top && r.top < T.bottom && r.left < T.right && r.right > T.left; }).map((e) => e.textContent); });
        check(`${at}: no bubble is cut by the typing box`, !cut.length, cut.join('; '));
      }
      await threeBlurs(`${at}: typing`, page);
      await read(`${at}: typing`, page, TYPE);
      await untype(page);
      if (v === 'vv') await room(at, page, r, safe, dim);
      else if (s === 'p' || hour === 12) {
        const up = await page.evaluate(() => { const o = window.__onfoot, cap = document.getElementById('caption'), ok = () => cap.classList.contains('on') && !document.getElementById('talkPanel').classList.contains('on'); o.reply(0); for (let i = 0; i < 12 && !ok(); i++) o.stepFrames(10, 1 / 30); return ok(); });
        await settle(page);
        if (up) { await sized(`${at}: caption`, page, '#caption', safe); await threeBlurs(`${at}: caption`, page, 1); await read(`${at}: caption`, page, { line: '#caption' }); } else check(`${at}: the caption after your answer`, false, 'it never came');
      }
      if (v === 'vv' && hour === 21 && s === 'p') await theSwitch(page);
      await page.close();
      if (v === 'vv') await behind(ph, hour, s, safe);
    }
    check(`${v} ${s}: no page errors`, !ph.errors.length, ph.errors.slice(0, 3).join(' | '));
  } finally { await ph.close(); }
}

/** third person, the talk panel up: the bubbles over you and your guest */
async function behind(ph, hour, s, safe) {
  const at = `vv ${hour === 12 ? 'noon' : 'night'} ${s === 'p' ? 'upright' : 'sideways'}, third person`;
  const page = await openVenue(ph, dist, 'vv', { hour, insets: safe }), r = await promptBar(page, { view: 'third', outdoor: hour === 12 });
  check(`${at}: someone waits on your answer`, r.up, r.who); if (!r.up) { await page.close(); return; }
  await settle(page);
  const x = await page.evaluate((id) => {
    const o = window.__onfoot, f = document.getElementById('talkPanel').getBoundingClientRect(), e = o.headAt(id), S = o.speech().shown, bad = [];
    const on = (b, m) => b.x < m.x + 0.19 * m.m && m.x - 0.19 * m.m < b.x + b.w && b.y < m.y + 0.2 * m.m && m.y - 0.17 * m.m < b.y + b.h;
    for (const b of S) { if (e && on(b, e)) bad.push(`${b.name}'s bubble on the guest's face`); if (b.y + b.h > f.top && b.x < f.right && f.left < b.x + b.w) bad.push(`${b.name}'s bubble on the panel`); }
    return { bad, face: e, up: S.map((b) => `${b.name} ${b.x},${b.y} ${b.w} x ${b.h}`), panel: Math.round(f.top) };
  }, r.id);
  check(`${at}: the panel up, no bubble on the guest's face or on the panel`, !x.bad.length && !!x.face, x.bad.length ? x.bad.join('; ') + ' ' + j(x) : j(x));
  await threeBlurs(at, page);
  await page.close();
}

/** everyone in view says something, over and over, near and far: what the layout lets show */
async function room(at, page, r, safe, dim) {
  const x = await page.evaluate(({ id, line }) => {
    const o = window.__onfoot; document.getElementById('talkClose').click(); o.stepFrames(2, 1 / 30); o.speechHold(false); o.stepFrames(1, 1 / 30); o.speechHold(true);
    const all = o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live' && !n.hidden).sort((a, b) => a.dist - b.dist), lines = ["That's a yellow all day. All day!", 'Hi!', "Hey! Pull up a spot, there's room.", 'Did you see that save? Unreal, best I have ever seen in this place, honestly.'];
    const bad = [], frames = []; let most = 0, n = 0, seen = null;
    const near = all.filter((m) => m.id !== id).slice(0, 16);
    for (let k = 0; k < near.length; k++) {
      if (k % 4 === 0) o.guestSay(id, line, true);
      for (let q = 0; q < 3; q++) o.guestSay(near[(k * 3 + q) % near.length].id, lines[(k + q) % 4]);
      // (your line once: said again within a second it brought up "One sec · you just said something", and sideways the bubbles make room for a
      // notice, 2026-12-24, so all but the first three frames tested an empty room)
      if (!k) o.say('Offside is offside');
      // (a new line in a bubble already up: its tail is right at once, not a frame late)
      for (const b of o.speech().shown) if (b.tail < 34 || b.tail > b.w - 34) bad.push(`${b.name}'s tail at ${b.tail} of ${b.w}, before the next frame`);
      o.stepFrames(1, 1 / 30); n++;
      const S = o.speech().shown;
      frames.push(S.length);
      if (S.length > most) { most = S.length; seen = S.map((b) => `${b.name} ${b.dist} m`); }
      if (S.length > 3) bad.push(`${S.length} up`);
      for (const b of S) {
        if (b.tail < 34 || b.tail > b.w - 34) bad.push(`${b.name}'s tail at ${b.tail} of ${b.w}`);
        const own = b.face; if (own && b.x < own.x + 0.19 * own.m && own.x - 0.19 * own.m < b.x + b.w && b.y < own.y + 0.2 * own.m && own.y - 0.17 * own.m < b.y + b.h) bad.push(`${b.name} on their own face`);
        for (const c of S) if (b !== c) {
          if (b.x < c.x + c.w && c.x < b.x + b.w && b.y < c.y + c.h && c.y < b.y + b.h) bad.push(`${b.name} lies on ${c.name}`);
          const f = c.face; if (f && c.dist < b.dist && b.x < f.x + 0.19 * f.m && f.x - 0.19 * f.m < b.x + b.w && b.y < f.y + 0.2 * f.m && f.y - 0.17 * f.m < b.y + b.h) bad.push(`${b.name} (${b.dist} m) on ${c.name}'s face (${c.dist} m)`);
        }
      }
    }
    // (the sizes, the glass and the words are read off the frame it stops on: one with a bubble up. Sideways, a frame where nobody has
    // room over their head is common, and the run used to end on one)
    for (let k = 0; k < 48 && !o.speech().shown.length; k++) { if (k % 4 === 0) o.guestSay(id, line, true); for (let q = 0; q < 3; q++) o.guestSay(near[(k * 3 + q) % near.length].id, lines[(k + q) % 4]); o.stepFrames(1, 1 / 30); }
    return { bad, most, n, seen, people: near.length, frames: frames.join('') };
  }, { id: r.id, line: r.line });
  check(`${at}: a talking room: at most three bubbles, none on another, on a nearer face or on their own, tails on the straight edge`, !x.bad.length && x.most >= 1, x.bad.length ? x.bad.slice(0, 5).join('; ') : `most ${x.most} at once (${x.seen}), ${x.n} frames (bubbles up in each: ${x.frames}), ${x.people} people`);
  await settle(page);
  await sized(`${at}: bubbles`, page, '#speech .say.on', safe);
  const b = await threeBlurs(`${at}: bubbles`, page);
  const want = dim ? /^blur\([45]px\) contrast\(0\.8\) brightness\(0\.64\) saturate\(1\.8\)$/ : /^blur\([45]px\) contrast\(0\.62\) brightness\(0\.57\) saturate\(2\.6\)$/;
  check(`${at}: the bubbles' glass is the study's`, b.filter((q) => /bubble/.test(q.what)).every((q) => want.test(q.f)), b[0]?.f);
  await read(`${at}: bubbles`, page, BUBBLE);
}

/** the pause sheet's own switch, at once and after a reload */
async function theSwitch(page) {
  const press = (g) => page.evaluate((g) => { document.querySelector(`#segGlass [data-g="${g}"]`).click(); return { cls: document.documentElement.classList.contains('no-glass'), saved: localStorage.getItem('tsu.clearGlass'), pressed: [...document.querySelectorAll('#segGlass button')].map((b) => b.getAttribute('aria-pressed')).join() }; }, g);
  const off = await press('off');
  await page.reload(); await page.waitForFunction(() => window.__onfoot?.ready, null, { polling: 500, timeout: 900000 });
  const kept = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('no-glass'), pressed: [...document.querySelectorAll('#segGlass button')].map((b) => b.getAttribute('aria-pressed')).join() }));
  const on = await press('on');
  check('the switch on the pause sheet: off is solid, kept after a reload; on is clear again', off.cls && off.saved === '0' && off.pressed === 'false,true' && kept.cls && kept.pressed === 'false,true' && !on.cls && on.saved === '1' && on.pressed === 'true,false', j({ off, kept, on }));
}

async function solid(s) {
  const ph = await phone(s);
  try {
    const page = await openVenue(ph, dist, 'lot57', { hour: 12 }); const r = await promptLot(page); check(`solid ${s}: someone waits on your answer`, r.up, r.who); await settle(page);
    const cdp = await page.context().newCDPSession(page), media = (features) => cdp.send('Emulation.setEmulatedMedia', { features });
    const look = async () => ({ blurs: (await blurs(page)).length, bg: await page.evaluate(() => getComputedStyle(document.getElementById('talkPanel')).backgroundImage) });
    const flat = (x) => x.blurs === 0 && x.bg.includes('rgba(18, 21, 30, 0.88)');
    const clear = await look(); check(`solid ${s}: clear to begin with`, clear.blurs === 1 && !flat(clear), j(clear));
    await page.evaluate(() => document.documentElement.classList.add('no-glass')); let x = await look(); check(`solid ${s}: the switch off: no blur, the solid tint`, flat(x), j(x));
    await settle(page); await sized(`solid ${s}: talk panel`, page, '#talkPanel'); await read(`solid ${s}: talk panel`, page, TALK);
    await page.evaluate(() => document.documentElement.classList.remove('no-glass'));
    for (const [name, value, words] of [['prefers-contrast', 'more', '"Increase Contrast"'], ['prefers-reduced-transparency', 'reduce', '"Reduce Transparency"']]) { await media([{ name, value }]); x = await look(); check(`solid ${s}: ${words}: no blur, the solid tint`, flat(x), j(x)); }
    await media([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const m = await page.evaluate(() => { const p = document.getElementById('talkPanel'); return [getComputedStyle(p).animationName, getComputedStyle(p, '::after').animationName, getComputedStyle(document.getElementById('reply0')).scale]; });
    check(`solid ${s}: "Reduce Motion": nothing moves, still glass`, m[0] === 'none' && m[1] === 'none' && (await look()).blurs === 1, m.join());
    await media([]); check(`solid ${s}: and back to clear`, (await look()).blurs === 1, '');
  } finally { await ph.close(); }
}

async function fans(s) {
  const ph = await phone(s), safe = NOTCH[s], at = `fans ${s === 'p' ? 'upright' : 'sideways'}`;
  try {
    const page = await openVenue(ph, dist, 'vv', { hour: 21, insets: safe, params: '&char=chad&pack=test' });
    await page.evaluate(() => { const o = window.__onfoot; o.stepFrames(30, 1 / 30); o.view('third'); o.fanStage(); o.stepFrames(3, 1 / 30); });
    await settle(page); await sized(`${at}: the button`, page, '#fanBtn', safe, true); await read(`${at}: the button`, page, { 'icon fan': '#fanBtn svg' });
    let most = 0, over = null; const lies = []; const ids = await page.evaluate(() => { const o = window.__onfoot; o.fanPress(); return o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live' && !n.hidden).sort((a, b) => a.dist - b.dist).slice(0, 6).map((n) => n.id); });
    for (let i = 0; i < 24; i++) {
      await page.evaluate(({ i, ids }) => { const o = window.__onfoot; if (i % 3 === 0) { o.guestSay(ids[i % ids.length], 'You two know each other?', true); o.say('One at a time!'); } o.stepFrames(8, 1 / 30); }, { i, ids });
      const b = await blurs(page); if (b.length > most) most = b.length; if (b.length > 3) over = b.map((x) => x.what);
      lies.push(...await page.evaluate(() => {
        const R = [...document.querySelectorAll('#speech .say.on, #fanSays .fanSay.on, #caption.on:not(.bubbled)')].map((e) => ({ r: e.getBoundingClientRect(), fan: e.matches('.fanSay'), t: e.textContent })), out = [];
        for (const a of R) for (const b of R) if (a !== b && a.fan && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`"${a.t}" on "${b.t}"`);
        return out;
      }));
      const f = await page.evaluate(() => { const r = window.__onfoot.fans(); return [r.bubbles.length, r.photos]; }); if (i > 8 && f[0] >= 2 && f[1] >= 1) break;
    }
    check(`${at}: the emote, the talk and the fans together: at most three blurs`, most <= 3 && most > 0 && !over, over ? over.join(' | ') : `most ${most}`);
    check(`${at}: no fan's bubble lies on another bubble or the caption`, !lies.length, lies.slice(0, 4).join('; '));
    await settle(page); await sized(`${at}: the chip and the fans' bubbles`, page, '#fanBtn, #fanChip, #fanSays .fanSay.on', safe);
    await read(`${at}: running`, page, { chip: '#fanChip', line: '#fanSays .fanSay.on .cg-line' });
    check(`${at}: no page errors`, !ph.errors.length, ph.errors.slice(0, 3).join(' | '));
  } finally { await ph.close(); }
}

async function drive(s) {
  const ph = await phone(s), at = `drive ${s === 'p' ? 'upright' : 'sideways'}`;
  try {
    const page = await openDrive(ph, dist, { settings: { time: 'day', style: 'retro' }, say: ['Night drive on the 405, anyone near?', 'Taking the 55 north', 'Who has the red Folata?'] });
    await settle(page);
    await sized(`${at}: the dock`, page, '.pc-dock');
    await threeBlurs(`${at}: the dock`, page, 1);
    const g = await page.evaluate(() => { const d = document.querySelector('.pc-dock'), r = d.getBoundingClientRect(), f = getComputedStyle(d).backdropFilter; const pad = [...document.querySelectorAll('.touch-steer')].map((e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); }).filter((q) => q[2] > q[0]); return { box: [r.left, r.top, r.right, r.bottom].map(Math.round), f, pad, lines: [...d.querySelectorAll('.cg-msg')].filter((e) => e.getClientRects().length).length, h: innerHeight }; });
    check(`${at}: the glass is the study's by day; ${s === 'p' ? 'three lines' : 'two lines'} at most`, g.f === 'blur(6px) contrast(0.62) brightness(0.57) saturate(2.6)' && g.lines <= (s === 'p' ? 3 : 2) && g.lines > 0, `${g.f}, ${g.lines} lines`);
    check(`${at}: clear of the STEER pad`, g.pad.length > 0 && g.pad.every((q) => g.box[2] <= q[0] || g.box[3] <= q[1] || g.box[0] >= q[2]), `dock ${g.box}, pad ${j(g.pad)}`);
    await read(`${at}: the dock`, page, { label: '.pc-test', name: '.pc-lines .cg-name', line: '.pc-lines .cg-line', typed: '.pc-box input', count: '.pc-left', send: '.pc-box .cg-send', buttons: '.pc-bar .cg-btn' });
    await page.evaluate(() => document.querySelector('.pc-btn.people').click()); await page.waitForTimeout(700); await settle(page);
    await sized(`${at}: the Nearby list`, page, '.pc-panel, .pc-bar'); await threeBlurs(`${at}: the Nearby list`, page, 1);
    await page.evaluate(() => document.querySelector('.pc-btn.hide').click()); await page.waitForSelector('.pc-dock.pc-folded'); await page.waitForTimeout(800);
    await sized(`${at}: folded`, page, '.pc-dock'); await read(`${at}: folded`, page, { chat: '.pc-dock .pc-btn.chat' });
    const b = await blurs(page); check(`${at}: folded: no blur`, !b.length, j(b));
    if (s === 'p') {
      // Settings, from the pause screen: the same choice, and the credit
      await page.keyboard.press('Escape'); await page.getByRole('button', { name: /^Settings/ }).first().click();
      const tab = page.getByRole('tab', { name: /^Graphics/ }); if (await tab.count()) await tab.first().click();
      const sw = page.getByRole('switch', { name: /^Clear glass/ }); await sw.waitFor({ state: 'attached', timeout: 60000 });
      const was = await sw.isChecked(); await sw.click({ force: true });
      const off = await page.evaluate(() => [document.documentElement.classList.contains('no-glass'), localStorage.getItem('tsu.clearGlass')]); const now = await sw.isChecked(); await sw.click({ force: true });
      const on = await page.evaluate(() => [document.documentElement.classList.contains('no-glass'), localStorage.getItem('tsu.clearGlass')]);
      check('the switch in Settings: on to begin with; off is solid; on is clear again', was && off[0] && off[1] === '0' && !now && !on[0] && on[1] === '1', j({ was, off, now, on }));
    }
    check(`${at}: no page errors`, !ph.errors.length, ph.errors.slice(0, 3).join(' | '));
  } finally { await ph.close(); }
}

/** the time between drawn frames with the talk panel hidden, clear and solid, in turns (so the machine's other work falls on all
 *  three alike). The scene is drawn as in play, its clock all but stopped, so every frame is the same work */
async function time() {
  for (const quality of ['low', 'hd']) for (const v of ['lot57', 'vv']) {
    const ph = await phone('p');
    try {
      const page = await openVenue(ph, dist, v, { hour: v === 'vv' ? 21 : 12, quality }); const r = v === 'vv' ? await promptBar(page) : await promptLot(page); if (!r.up) { console.log('time', v, quality, 'no talk'); continue; }
      await settle(page);
      const t = await page.evaluate(async () => {
        const o = window.__onfoot, H = document.documentElement, panel = document.getElementById('talkPanel'), speech = document.getElementById('speech'), out = { hidden: [], clear: [], solid: [] };
        const tick = () => new Promise((r) => requestAnimationFrame(r)), modes = ['hidden', 'clear', 'solid'];
        for (let round = 0; round < 10; round++) for (let m = 0; m < 3; m++) {
          const k = modes[(m + round) % 3];
          panel.style.visibility = k === 'hidden' ? 'hidden' : ''; panel.style.display = k === 'hidden' ? 'none' : ''; if (speech) speech.style.display = k === 'hidden' ? 'none' : ''; H.classList.toggle('no-glass', k === 'solid');
          await new Promise((r) => setTimeout(r, 300));
          let last = await tick();
          for (let i = 0; i < 9; i++) { o.stepFrames(1, 1e-5); const a = await tick(); if (i > 1) out[k].push(a - last); last = a; }
        }
        return out;
      });
      const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.floor(s.length * p)] * 10) / 10; };
      const row = Object.fromEntries(Object.entries(t).map(([k, a]) => [k, { median: q(a, 0.5), quarter: q(a, 0.25), n: a.length }]));
      console.log('TIME', v, quality, 'ms between frames:', j(row)); results.push({ name: `time ${v} ${quality}`, ok: true, detail: j(row) });
    } finally { await ph.close(); }
  }
}

for (const s of shapes) {
  for (const v of ['lot', 'vv']) if (only.includes(v)) await talk(v, s);
  if (only.includes('solid')) await solid(s);
  if (only.includes('fans')) await fans(s);
  if (only.includes('drive')) await drive(s);
}
if (only.includes('time')) await time();
mkdirSync(join(ROOT, 'tests/out/chat-glass'), { recursive: true });
writeFileSync(join(ROOT, 'tests/out/chat-glass', `results-${only.join('-')}-${shapes.join('')}.json`), JSON.stringify({ pass, fail, results }, null, 1));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
