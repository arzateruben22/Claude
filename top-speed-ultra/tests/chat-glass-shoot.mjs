// The chat boxes in Liquid Glass G1, in the game (owner, 2026-12-21: "Let's do G1 for the chat boxes"): every state, day and
// night, upright and sideways, into control/ui/chat-glass-2026-12-21/in-game/. The scenes, the hours and the people are the
// study's own (its tools/capture*.cjs), so each picture has its twin in ../shots/ to lay beside it; `beside-*.jpg` are those
// pairs, the study's on the left. tests/chat-glass.mjs has the numbers.
//   npm run build && npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/chat-glass-shoot.mjs [dist] [parts of names, separated by commas]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { phone, openVenue, promptLot, promptBar, type, untype, openDrive, settle, SHAPES } from './chat-glass-lib.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(process.argv[2] ?? join(ROOT, 'dist')), only = (process.argv[3] ?? '').split(',').filter(Boolean);
const STUDY = join(ROOT, 'control/ui/chat-glass-2026-12-21/shots'), OUT = join(ROOT, 'control/ui/chat-glass-2026-12-21/in-game');
mkdirSync(OUT, { recursive: true });
const want = (...names) => !only.length || names.some((n) => only.some((o) => n.includes(o)));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/** a picture (the text cursor shown), and beside its twin from the study when there is one */
async function shoot(page, name, twin) {
  if (!want(name)) return;
  await settle(page);
  const jpg = await page.screenshot({ type: 'jpeg', quality: 88, caret: 'initial' });
  writeFileSync(join(OUT, name + '.jpg'), jpg);
  const t = twin && join(STUDY, twin + '.jpg');
  if (t && existsSync(t)) {
    const lab = await page.context().newPage();
    const [a, b] = [readFileSync(t), jpg].map((d) => 'data:image/jpeg;base64,' + d.toString('base64'));
    const url = await lab.evaluate(async ({ a, b }) => {
      const load = async (s) => { const i = new Image(); i.src = s; await i.decode(); return i; }, [A, B] = [await load(a), await load(b)], tall = A.height > A.width;
      const c = document.createElement('canvas'), gap = 24; c.width = tall ? A.width * 2 + gap : A.width; c.height = tall ? A.height : A.height * 2 + gap;
      const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(A, 0, 0); if (tall) g.drawImage(B, A.width + gap, 0); else g.drawImage(B, 0, A.height + gap);
      return c.toDataURL('image/jpeg', 0.84);
    }, { a, b });
    await lab.close();
    writeFileSync(join(OUT, 'beside-' + name + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  }
  log('  ' + name + (t ? '  (beside ' + twin + ')' : ''));
}
const step = (page, n = 2) => page.evaluate((n) => window.__onfoot.stepFrames(n, 1 / 30), n);

async function venue(v, when, s) {
  const tag = v === 'vv' ? 'vv' : 'lot', at = `${tag}-${when}`, hour = when === 'night' ? 21 : 12;
  if (!want(...['talk', 'typing', 'bubbles', 'solid', 'caption', 'third'].map((k) => `${at}-${k}-${s}`))) return;
  const ph = await phone(s);
  try {
    log(at, s);
    const page = await openVenue(ph, dist, v, { hour });
    if (v === 'lot57') {
      const r = await promptLot(page); log('  ', JSON.stringify(r).slice(0, 160));
      await shoot(page, `${at}-talk-${s}`, `g1-${at}-talk-${s}-hud`);
      if (when === 'bright' || s === 'p') { await page.evaluate(() => { document.documentElement.classList.add('no-glass'); }); await step(page, 1); await shoot(page, `${at}-solid-${s}`, `g1-${at}-talk-${s}-fallback`); await page.evaluate(() => document.documentElement.classList.remove('no-glass')); }
      await type(page, s, 'Door dings are the worst'); await shoot(page, `${at}-typing-${s}`, `g1-${at}-typing-${s}`); await untype(page);
      // your answer taken: the talk goes on in the caption, nothing waiting on you
      await page.evaluate(() => { const o = window.__onfoot; o.reply(0); for (let i = 0; i < 12 && !(document.getElementById('caption').classList.contains('on') && !document.getElementById('talkPanel').classList.contains('on') && !/^You/.test(document.getElementById('caption').textContent)); i++) o.stepFrames(10, 1 / 30); });
      await shoot(page, `${at}-caption-${s}`);
    } else {
      const r = await promptBar(page, { outdoor: when === 'bright' }); log('  ', JSON.stringify({ who: r.who, line: r.line, speech: r.speech, tried: r.tried }).slice(0, 700));
      await shoot(page, `${at}-talk-${s}`, `g1-${at}-talk-${s}-hud`);
      await type(page, s, when === 'bright' ? 'Thanks! Who is playing?' : 'Offside is offside'); await shoot(page, `${at}-typing-${s}`, `g1-${at}-typing-${s}`); await untype(page);
      // the talk around you: the speaker's line and people farther off (upright two of them, sideways one and a word of yours, as
      // in the study); the first of them the rules let show, since one right behind the speaker waits off
      if (want(`${at}-bubbles-${s}`)) {
        const b = await page.evaluate(({ id, line, seen, s }) => {
          const o = window.__onfoot, far = seen.filter((m) => m.d > 3), lines = ["That's a yellow all day. All day!", "Hey! Pull up a spot, there's room."];
          document.getElementById('talkClose').click(); o.stepFrames(2, 1 / 30);
          o.speechHold(false); o.stepFrames(1, 1 / 30); o.speechHold(true);
          let best = [], tried = 0;
          for (const a of far) for (const c of s === 'p' ? far : [null]) {
            if (a === c || best.length > 2) continue;
            tried++; o.guestSay(id, line, true); o.guestSay(a.id, lines[0]); if (c) o.guestSay(c.id, lines[1]); else if (tried === 1) o.say('Offside is offside');
            o.stepFrames(1, 1 / 30); best = o.speech().shown;
          }
          return { tried, best };
        }, { id: r.id, line: r.line, seen: r.seen, s });
        log('  ', JSON.stringify(b).slice(0, 600));
        await shoot(page, `${at}-bubbles-${s}`, `g1-${at}-bubbles-${s}`);
      }
    }
    if (ph.errors.length) log('ERRORS', ph.errors);
  } finally { await ph.close(); }
}
async function third(s) {
  if (!want(`vv-night-third-${s}`)) return;
  const ph = await phone(s);
  try { const page = await openVenue(ph, dist, 'vv', { hour: 21 }); const r = await promptBar(page, { view: 'third' }); log('third', s, JSON.stringify(r).slice(0, 500)); await shoot(page, `vv-night-third-${s}`); } finally { await ph.close(); }
}

async function drive(when, s) {
  const at = when === 'night' ? 'drive-night' : 'drive-day';
  if (!want(`${at}-chat-${s}`, `${at}-folded-${s}`, `${at}-nearby-${s}`)) return;
  const ph = await phone(s);
  try {
    log(at, s);
    // (the study's day is the Retro look a new player gets, its night the Low world)
    const page = await openDrive(ph, dist, { settings: when === 'night' ? { time: 'night', style: 'standard' } : { time: 'day', style: 'retro' } });
    await shoot(page, `${at}-chat-${s}`, when === 'night' ? `g1-drive-drivechat-${s}-hud` : `g1-drive-day-drivechat-${s}-hud`);
    await page.evaluate(() => document.querySelector('.pc-btn.people').click()); await page.waitForTimeout(700); await shoot(page, `${at}-nearby-${s}`);
    await page.evaluate(() => document.querySelector('.pc-btn.hide').click()); await page.waitForTimeout(700); await shoot(page, `${at}-folded-${s}`);
    if (ph.errors.length) log('ERRORS', ph.errors);
  } finally { await ph.close(); }
}

/** Chad's Fan Club: the button waiting, the emote running (its ring, the photo count, the fans' lines), the ring coming back */
async function fans(v, when, s) {
  const at = `${v === 'vv' ? 'vv' : 'lot'}-${when}`;
  if (!want(`${at}-fans-idle-${s}`, `${at}-fans-run-${s}`, `${at}-fans-cool-${s}`)) return;
  const ph = await phone(s);
  try {
    log(at, 'fans', s);
    const page = await openVenue(ph, dist, v, { hour: when === 'night' ? 21 : 16, params: '&char=chad&pack=test' });
    // (by day at 4 PM: at noon nobody at Diamond Boulevard is there to be a fan, and he has his solo ending)
    await page.evaluate(() => { const o = window.__onfoot; o.stepFrames(30, 1 / 30); o.view('third'); o.fanStage(); o.stepFrames(3, 1 / 30); });
    await shoot(page, `${at}-fans-idle-${s}`);
    const n = await page.evaluate(() => { const o = window.__onfoot; o.fanPress(); let best = 0; for (let i = 0; i < 60; i++) { o.stepFrames(6, 1 / 30); const f = o.fans(); best = Math.max(best, f.bubbles.length); if (f.photos >= 2 && f.bubbles.length >= 2) break; } return { bubbles: o.fans().bubbles, best, photos: o.fans().photos }; });
    log('  ', JSON.stringify(n));
    await shoot(page, `${at}-fans-run-${s}`);
    await page.evaluate(() => { const o = window.__onfoot; o.fanPress(); for (let i = 0; i < 40 && o.fans().phase !== 'cool'; i++) o.stepFrames(30, 1 / 30); o.stepFrames(300, 1 / 30); });
    await shoot(page, `${at}-fans-cool-${s}`);
  } finally { await ph.close(); }
}

for (const s of Object.keys(SHAPES)) for (const when of ['night', 'bright']) for (const v of ['lot57', 'vv']) await venue(v, when, s);
for (const s of Object.keys(SHAPES)) await third(s);
for (const s of Object.keys(SHAPES)) for (const when of ['day', 'night']) await drive(when, s);
await fans('lot57', 'bright', 'p'); await fans('vv', 'night', 'l'); await fans('vv', 'night', 'p');
log('done');
