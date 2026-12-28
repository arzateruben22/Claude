// node clips/glass-chat.mjs: Diamond Boulevard in the evening, from your own eyes: you walk up to a group, join them, pick an answer in the
// glass chat box, hear theirs, then ask a question and get the answer.
import { open, footUp, record, wallet } from '../lib.mjs';
import { quickDraft, noDraw } from './people-cam.mjs';
export const seconds = 19.5, ASK = 'What should I order?';
export async function stage(page, dice = 6) {
  await page.evaluate(() => { const o = window.__onfoot; o.hint(false); o.view('first'); o.go(-5098.5, -8362); o.look(180, -6); });
// (the passport's stamps come up and go, and the guest who comes over to say something about your clothes is answered and gone, before the picture starts)
  await noDraw(page, true);
  console.log('visit', await page.evaluate(async () => {
    const up = () => document.getElementById('talkPanel').classList.contains('on'), o = window.__onfoot; let seen = 0, quiet = 0;
    for (let i = 0; i < 900 && quiet < (seen ? 90 : 250); i++) { await window.__tick(100); if (up()) { seen++; quiet = 0; o.reply(0); } else quiet++; }
    return { seen, quiet };
  }));
  await noDraw(page, false);
  await page.evaluate((dice) => { const o = window.__onfoot; o.go(-5097.3, -8370.4); o.look(192, -6); window.__reseed(dice); }, dice);
  st = { at: 0 };
}
const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
let st = { at: 0 };
const mark = (n, f) => { st.at = f; st[n] = f; console.log(n, (f / 60).toFixed(2)); };
export async function step(page, f) {
  await quickDraft(page, f);
  if (f === 0) await page.keyboard.down('KeyW');
  await page.evaluate(([k, p]) => { const o = window.__onfoot, q = o.pos(), y = (Math.atan2(-5098.5 - q.x, -8376 - q.z) * 180 / Math.PI + 360) % 360; o.look(192 + (y - 192) * k, p); }, [smooth((f - 30) / 60), -6 - 12 * smooth((f - 90) / 100)]);      // look down a little, so their faces stand above the glass
  const s = await page.evaluate(() => { const o = window.__onfoot, t = o.talk(); return { z: o.pos().z, acts: o.actions(), stage: t?.stage, n: t?.n, up: document.getElementById('talkPanel').classList.contains('on'), who: t?.caption?.who }; });
  if (!st.join && s.z < -8373.1 && s.acts.includes('Join')) { await page.keyboard.up('KeyW'); await page.evaluate(() => window.__onfoot.press('Join')); mark('join', f); }
  else if (st.join && !st.asked1 && s.up) mark('asked1', f);
  else if (st.asked1 && !st.pick && f > st.asked1 + 125) { await page.evaluate(() => window.__onfoot.reply(0)); mark('pick', f); }
  else if (st.pick && !st.asked2 && s.n === 1 && s.up) mark('asked2', f);
  // the second line: when the answer on offer is itself a question it is picked ("Not yet. Is it good?"); else we type one of our own
  else if (st.asked2 && st.own == null && f > st.asked2 + 100) { st.own = !(await page.evaluate(() => { const o = window.__onfoot, q = /\?$/.test(o.talk().replies[0]); if (q) o.reply(0); return q; })); mark(st.own ? 'own words' : 'question picked', f); }
  else if (st.own && !st.type) { await page.evaluate(() => document.getElementById('replyType').click()); mark('type', f); }
  else if (st.type && !st.send && f > st.type + 15) {
    const n = Math.floor((f - st.type - 15) / 4);      // a letter every 4 frames
    if (n <= ASK.length) await page.evaluate((t) => { const i = document.getElementById('chatInput'); if (i.value !== t) { i.value = t; i.dispatchEvent(new Event('input', { bubbles: true })); } }, ASK.slice(0, n));
    else if (n > ASK.length + 5) { await page.evaluate(() => document.getElementById('chatSend').click()); mark('send', f); }
  }
}
if (process.argv[1]?.endsWith('/glass-chat.mjs')) {
  const { browser, page, errors } = await open(undefined, { query: '?venue=lot57', seed: 7, seconds: 40, car: 'rossini-scarlatta', settings: { owner: false, time: 'sunset', density: 'light' }, store: await wallet() });
  await footUp(page); await page.evaluate(() => window.__det()); await stage(page); await page.keyboard.down('KeyW');
  await record(page, { name: 'glass-chat', seconds, warm: 20, step });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
