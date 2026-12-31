// node tests/cops-robbers-thumbs.mjs 375x667 day retro play plain
// First and second round controlled by touch, one tap between. 'plain' holds Splash,
// 'play' also nudges toward cash using only the words visible to the driver.
// For manual play omit play/plain. Type a duration, signed steering (-1..1)
// and button: 3 .25 splash, 1 0 brake, 2 0 gas, 2 0 none, again, quit.
import { createInterface } from 'node:readline';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
const [size='375x667', time='day', style='retro', ...modes] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const out = process.env.OUT || 'tests/out/round26/' + [size, time, style].join('-');
mkdirSync(out, { recursive: true });
const { ctx, page, errors } = await open({
  game: path.resolve(process.env.GAME_HTML || 'dist/top-speed-ultra.html'), dpr: 1,
  landscape: width > height, init: () => { window.__copsOpen = true; window.__allStreets = true; },
  settings: { v: 9, graphicsCheck:'done', owner:true, quality: style === 'ultra' ? 'ultra' : 'low', style: style === 'ultra' ? 'standard' : style, time },
});
await page.setViewportSize({ width, height });
const cdp = await ctx.newCDPSession(page);
let contacts = [], round = 0, frame = 0;
const send = async (type, points=[]) => {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  contacts = points;
};
const centre = async (selector,id) => {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error('Control unavailable: ' + selector);
  return { x: b.x+b.width*.5, y: b.y+b.height*.5, id };
};
let pad, action, key;
async function touch(steer, button) {
  if (key !== button || !contacts.length) {
    if (contacts.length) await send('touchEnd');
    key = button;
    const points = [pad];
    if (button !== 'none') points.push(action[button]);
    await send('touchStart',points);
  }
  const moved = { ...pad, x: pad.x + 70*Math.max(-1, Math.min(steer, 1)) };
  if (contacts[0].x !== moved.x) await send('touchMove',[moved, ...contacts.slice(1)]);
}
async function begin() {
  if (contacts.length) await send('touchEnd');
  await page.locator(round ? '[data-tag-again]' : '.tag-cell > [role="radio"]').tap();
  await page.waitForSelector('.tag-splash');
  await page.evaluate(() => { const g = window.__game; cancelAnimationFrame(g.raf); g.raf=0; });
  round++; frame=0;
  pad = await centre('.touch-steer',1);
  action = { splash: await centre('.tag-splash',2), gas: await centre('.pedal.gas',2), brake: await centre('.pedal.brake',2) };
  await advance(0,true);
}
async function advance(seconds, picture) {
  // The same mobile input update and fixed physics steps run between rendered pictures.
  // No position, score, mode state, or controls are written by this script.
  const result = await page.evaluate(async ([seconds,picture]) => {
    const g = window.__game;
    for (let i=0; i<Math.round(seconds*20)-(picture ? 1 : 0) && !g.tag?.result; i++) {
      g.actions(); g.input.town = !!g.city;
      g.input.update(.05,Math.abs(g.phys.vx)); g.fastForward(.05-1e-6);
    }
    if (picture || g.tag?.result) {
      const now=performance.now(); g.last=now-50; g.lastDrawn=0;
      g.frame(now); cancelAnimationFrame(g.raf); g.raf=0;
    }
    g.sendHud();
    await new Promise(requestAnimationFrame);
    const s=g.tagState();
    return { t:s?.t.toFixed(1), role:s?.role, swaps:s?.swaps, score:[s?.you,s?.rival], splashes:s?.splash.onIt,
      prompt:document.querySelector('.tag-line-ws,.tag-moment')?.innerText || '', end:document.querySelector('.tag-result')?.innerText };
  },[seconds,picture]);
  if (picture || result.end) {
    const name = out+'/'+round+'-'+String(frame++).padStart(3,'0')+'.jpg';
    await page.screenshot({path:name, quality:92});
    console.log(name, JSON.stringify(result));
  }
  return result;
}
try {
  if (!modes.length) {
    const lines = createInterface({ input:process.stdin });
    await begin();
    for await (const line of lines) {
      const [secs,steer=0,button='splash']=line.trim().split(/\s+/);
      if (secs==='quit') break;
      if (secs==='again') { await begin(); continue; }
      if (!Number.isFinite(+secs) || !Number.isFinite(+steer)) continue;
      await touch(+steer,button); await advance(Math.max(.05,Math.min(+secs,105)),true);
    }
  }
  for (const mode of modes) {
    await begin();
    let steer=0;
    const interval=Number(process.env.CAPTURE || 2), sample=Math.min(.5,interval);
    for (let i=1;i<=Math.ceil(108/sample);i++) {
      await touch(mode==='play'? steer : 0,'splash');
      const s=await advance(sample, i%Math.round(interval/sample)===0);
      if (s.end) break;
      steer = /steer left/i.test(s.prompt)? -.32 : /steer right/i.test(s.prompt)? .32 : 0;
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally { await close(); }
