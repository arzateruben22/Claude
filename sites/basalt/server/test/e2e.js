// Remote-mode end to end: the real site + dashboard, talking to the shim over local Postgres.
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const S = process.env.SHOTS ? process.env.SHOTS.replace(/\/?$/, '/') : null; // optional screenshot folder
const API = process.env.API || 'http://localhost:8790', SITE = process.env.SITE || 'http://localhost:8765/';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiZXhwIjo0MTAyNDQ0ODAwfQ.sig';
const sql = q => execSync('psql -At -c ' + JSON.stringify(q)).toString().trim(); // uses PG* variables
let fails = 0;
const ok = (label, cond, extra) => { if (!cond) fails++; console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); };

(async () => {
  const b = await chromium.launch();
  const errs = global.__errs = [];
  const mk = async (who) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route('**/js/store.js', async r => {
      const res = await r.fetch(); let body = await res.text();
      body = body.replace('supabaseUrl: ""', 'supabaseUrl: "' + API + '"').replace('supabaseKey: ""', 'supabaseKey: "' + ANON + '"');
      r.fulfill({ response: res, body });
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(who + ' console: ' + m.text()); });
    return p;
  };

  /* ── Client A books ── */
  const p = await mk('clientA');
  await p.goto(SITE + 'index.html', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => document.querySelectorAll('.svc input[name=svc]').length >= 3);
  ok('site loads prices from the database', (await p.textContent('.svc:has(input[value=scissor]) .svc-p')).includes('75'));
  ok('menu is the ten services, in order', (await p.$$eval('.svc input[name=svc]', e => e.map(x => x.value))).join() === 'cut,cutbeard,full,scissor,kids,lineup,early,unitconsult,unitinstall,unitreapply');
  ok('free consult reads Free', (await p.textContent('.svc:has(input[value=unitconsult]) .svc-p')).trim() === 'Free');
  ok('add-ons hidden until a service is picked', await p.isHidden('[data-addons]'));
  await p.click('.svc:has(input[value="lineup"])'); await p.waitForTimeout(200);
  const beardAdds = await p.$$eval('[data-addon-list] input', e => e.map(x => x.value).join());
  ok('line-up shows only add-ons that fit it', beardAdds === 'enh,brows', beardAdds);
  await p.click('.svc:has(input[value="unitinstall"])'); await p.waitForTimeout(200);
  ok('hair system install has no add-ons', await p.$eval('[data-addons]', e => e.hidden));
  ok('client sees no bookings, only busy ranges', await p.evaluate(() => Basalt.load().bookings.length === 0 && Array.isArray(Basalt.load().busy)));
  await p.click('.svc:has(input[value="cut"])'); await p.waitForTimeout(200);
  const cutAdds = await p.$$eval('[data-addon-list] input', e => e.map(x => x.value).join());
  ok('haircut shows its own add-ons', cutAdds === 'towel,wash,design,enh,brows', cutAdds);
  await p.click('.addon:has(input[value="design"])'); await p.click('.addon:has(input[value="brows"])'); await p.click('[data-next]'); await p.waitForTimeout(500);
  await p.click('.time >> nth=2'); await p.waitForTimeout(200);
  await p.click('[data-next]'); await p.waitForTimeout(500);
  await p.fill('input[name=name]', 'Ruben Arzate'); await p.fill('input[name=phone]', '7145550199');
  await p.click('[data-next]');
  await p.waitForFunction(() => /\S/.test(document.querySelector('[data-done-code]').textContent), null, { timeout: 8000 });
  const code = (await p.textContent('[data-done-code]')).trim();
  const row = sql(`select day||'|'||start_min||'|'||mins||'|'||total||'|'||array_to_string(addons,',') from bookings where code='${code}' and status='booked'`);
  ok('booking stored with server-computed price/length', /\|45\|78\|design,brows$/.test(row), row);
  if (S) await p.screenshot({ path: S + 'r-done.png' });

  /* ── Move it ── */
  await p.click('.policy [data-open-manage]'); await p.fill('[data-manage-find] input[name=code]', code.toLowerCase()); await p.fill('[data-manage-find] input[name=phone]', '(714) 555-0199');
  await p.click('[data-manage-find] button[type=submit]');
  await p.waitForFunction(() => /\S/.test((document.querySelector('[data-manage-what]') || {}).textContent || ''), null, { timeout: 5000 });
  await p.click('[data-move]'); await p.waitForTimeout(900);
  await p.click('.time >> nth=0'); await p.click('[data-next]'); await p.waitForTimeout(300);
  await p.click('[data-next]'); await p.waitForTimeout(1500);
  const after = sql(`select string_agg(status||'@'||start_min, ',' order by created_at) from bookings where phone='7145550199'`);
  ok('move keeps the code, old row cancelled, new row booked', (await p.textContent('[data-done-code]')).trim() === code && /^cancelled@\d+,booked@\d+$/.test(after), after);
  const [day, start] = sql(`select day||' '||start_min from bookings where code='${code}' and status='booked'`).split(' ');

  /* ── Client B on another phone ── */
  const p2 = await mk('clientB');
  await p2.goto(SITE + 'index.html', { waitUntil: 'networkidle' });
  await p2.waitForFunction(() => window.Basalt && Basalt.load && (() => { try { return Basalt.load().services.length > 0; } catch (e) { return false; } })());
  const offered = await p2.evaluate(([d, s]) => Basalt.slots(d, 45).indexOf(+s) > -1, [day, start]);
  ok('other phone is not offered the taken slot', !offered);
  const steal = await p2.evaluate(([d, s]) => Basalt.book({ serviceId: 'cut', addons: [], date: d, start: +s, name: 'Al Bundy', phone: '7145550123', email: '', notes: '' }).then(() => 'booked', e => e.message), [day, start]);
  ok('booking the taken slot directly is refused', /taken/i.test(steal), steal);
  const odd = await p2.evaluate(() => { let dd, tt; for (let i = 3; i < 15 && tt == null; i++) { dd = Basalt.isoDate(Basalt.addDays(new Date(), i)); tt = Basalt.slots(dd, 25)[0]; } return Basalt.book({ serviceId: 'lineup', addons: ['design', 'enh'], date: dd, start: tt, name: 'Al Bundy', phone: '7145550124', email: '', notes: '' }).then(b => b.addons.join() + '|' + b.total, e => e.message); });
  ok('server drops an add-on that does not fit the service', odd === 'enh|35', odd);
  const early = await p2.evaluate(() => {
    let sat, wk; for (let i = 2; i < 14; i++) { const d = Basalt.addDays(new Date(), i); if (d.getDay() === 6 && !sat) sat = Basalt.isoDate(d); if (d.getDay() === 3 && !wk) wk = Basalt.isoDate(d); }
    const bk = (d, t, ph) => Basalt.book({ serviceId: 'early', addons: ['towel'], date: d, start: t, name: 'Early Riser', phone: ph, email: '', notes: '' }).then(b => b.start + '|' + b.total, e => e.message);
    return Promise.all([bk(sat, 360, '7145550131'), bk(wk, 360, '7145550132'), bk(sat, 480, '7145550133'), Basalt.slots(sat, 40, null, 'early').join()]);
  });
  ok('early bird books Saturday 6 AM at its own price', early[0] === '360|110', early[0]);
  ok('early bird refused on a weekday', /offered that day/.test(early[1]), early[1]);
  ok('early bird refused inside regular hours', /on the book/.test(early[2]), early[2]);
  ok('early bird slots stay before the doors open', early[3] && early[3].split(',').every(t => +t >= 360 && +t + 40 <= 480), early[3]);
  const rest = await p2.evaluate(() => fetch('http://localhost:8790/rest/v1/bookings?select=*', { headers: { apikey: 'x', authorization: 'Bearer ' + Basalt.CONFIG.supabaseKey } }).then(r => r.json()));
  ok('anonymous REST read of bookings returns nothing', Array.isArray(rest) && rest.length === 0, rest);

  /* ── A finished visit, so punches + a review exist ── */
  sql(`insert into bookings (code,service_id,day,start_min,mins,total,name,phone,status) values ('QQQQ2','cut',(now() at time zone 'America/Los_Angeles')::date-7,600,45,55,'Dana Okafor','7145550111','done'),('QQQQ3','cut',(now() at time zone 'America/Los_Angeles')::date-35,600,45,55,'Dana Okafor','7145550111','done')`);
  const card = await p2.evaluate(() => Basalt.punches('714-555-0111'));
  ok('punch card counts finished visits from the database', card.done === 2 && card.every === 8, card);
  const rv = await p2.evaluate(() => Basalt.submitReview('qqqq2', '714 555 0111', 5, 'Best fade I have had in years. On time, no rush.').then(() => 'ok', e => e.message));
  ok('review accepted for a finished visit', rv === 'ok', rv);
  const rv2 = await p2.evaluate(() => Basalt.submitReview('QQQQ2', '7145550111', 4, 'Second try at a review here.').then(() => 'ok', e => e.message));
  ok('second review refused', rv2 !== 'ok', rv2);

  /* ── Barber signs in ── */
  const d = await mk('dash');
  await d.goto(SITE + 'dashboard.html', { waitUntil: 'networkidle' });
  ok('gate asks for email, not a PIN', !!(await d.$('[data-gate-form] input[name=email]')) && !(await d.$('[data-gate-form] input[name=pin]')));
  await d.fill('[data-gate-form] input[name=email]', 'stranger@example.com'); await d.click('[data-gate-form] button[type=submit]'); await d.waitForTimeout(800);
  ok('link "sent" message', /Sent/.test(await d.textContent('.gate-hint')));
  let box = await (await fetch(API + '/_outbox')).json();
  await d.goto('about:blank'); await d.goto(box[box.length - 1].link, { waitUntil: 'networkidle' }); await d.waitForTimeout(1200);
  const strangerMsg = await d.textContent('[data-gate-err]');
  ok('a stranger who signs in is kept out', /isn't the barber/.test(strangerMsg) && await d.isHidden('[data-app]'), strangerMsg);
  if (S) await d.screenshot({ path: S + 'r-stranger.png' });
  await d.click('.gate-box button:has-text("Sign out")'); await d.waitForTimeout(1200);
  await d.fill('[data-gate-form] input[name=email]', 'Teo@Example.com'); await d.click('[data-gate-form] button[type=submit]'); await d.waitForTimeout(800);
  box = await (await fetch(API + '/_outbox')).json();
  await d.goto('about:blank'); await d.goto(box[box.length - 1].link, { waitUntil: 'networkidle' });
  await d.waitForSelector('[data-app]:not([hidden])', { timeout: 8000 });
  ok('barber gets in from the emailed link', true);
  ok('hash with the token is cleared from the address bar', !/access_token/.test(d.url()), d.url());
  ok('sample/erase buttons and PIN field hidden', await d.isHidden('[data-reset]') && await d.isHidden('[data-clear-sample]') && await d.isHidden('[data-rules-form] [name=pin]'));
  if (S) await d.screenshot({ path: S + 'r-today.png', fullPage: true });
  await d.click('[data-tab=week]'); await d.waitForTimeout(400);
  ok('schedule shows the client booking', await d.$$eval('.tl-who b', e => e.some(x => x.textContent.includes('Ruben'))));
  if (S) await d.screenshot({ path: S + 'r-week.png' });

  /* ── Barber adds a walk-in booking ── */
  await d.click('[data-add-open]'); await d.waitForTimeout(200);
  await d.fill('[data-add-form] input[name=name]', 'Marco Ruiz'); await d.fill('[data-add-form] input[name=phone]', '9495550142');
  await d.selectOption('[data-add-form] [name=date]', { index: 0 }).catch(() => {});
  const optCount = await d.$$eval('[data-add-time] option', o => o.filter(x => x.value).length);
  if (!optCount) { await d.fill('[data-add-form] input[name=date]', day); await d.dispatchEvent('[data-add-form] input[name=date]', 'change'); }
  await d.click('[data-add-form] button[type=submit]'); await d.waitForTimeout(1200);
  ok('dashboard booking stored', sql(`select count(*) from bookings where phone='9495550142' and status='booked'`) === '1', await d.textContent('[data-err=add]'));

  /* ── Reviews: approve ── */
  await d.click('[data-tab=reviews]'); await d.waitForTimeout(400);
  ok('pending review badge', (await d.textContent('[data-pending]')).trim() === '1');
  await d.click('.rev.is-pending [data-rv=live]'); await d.waitForTimeout(800);
  ok('review approved in database', sql(`select status from reviews where body like 'Best fade%'`) === 'live');

  /* ── Prices, hours, time off ── */
  await d.click('[data-tab=settings]'); await d.waitForTimeout(300);
  await d.fill('.s-row[data-id=scissor] [data-k=price]', '65'); await d.click('[data-svc-form] button[type=submit]'); await d.waitForTimeout(900);
  ok('price saved to database', sql(`select price from services where id='scissor'`) === '65');
  ok('add-on pairings survive a price save', sql(`select array_to_string(fits, ',') from services where id='towel'`) === 'cut,cutbeard,scissor,early');
  ok('early bird window and tag survive a save', sql(`select tag||'|'||win_open||'|'||win_close||'|'||array_to_string(only_dow, ',') from services where id='early'`) === 'Sat · 6 AM|360|480|6');
  await d.click('.s-row[data-id=condition] [data-rm-svc]'); await d.click('[data-svc-form] button[type=submit]'); await d.waitForTimeout(900);
  ok('removed service is hidden, not deleted', sql(`select active from services where id='condition'`) === 'f');
  await d.fill('[data-rules-form] [name=cancelHours]', '12'); await d.click('[data-rules-form] button[type=submit]'); await d.waitForTimeout(800);
  ok('rules saved', sql(`select cancel_hours from settings`) === '12');
  await d.click('[data-tab=hours]'); await d.waitForTimeout(300);
  const tmr = await d.evaluate(skip => { for (let i = 2; i < 12; i++) { const x = Basalt.isoDate(Basalt.addDays(new Date(), i)); if (x !== skip && Basalt.hoursFor(x)) return x; } }, day);
  await d.fill('[data-block-form] input[name=date]', tmr); await d.click('[data-block-form] button[type=submit]'); await d.waitForTimeout(900);
  ok('time off saved', sql(`select count(*) from blocks where day='${tmr}'`) === '1');
  await d.check('.h-row[data-d="1"] [data-open]').catch(() => {});
  await d.fill('.h-row[data-d="1"] [data-to]', '20:00'); await d.click('[data-hours-form] button[type=submit]'); await d.waitForTimeout(900);
  ok('hours saved', sql(`select close_min from hours where dow=1`) === '1200', sql(`select dow||':'||open_min||'-'||close_min from hours order by dow`));
  await d.click('[data-tab=clients]'); await d.waitForTimeout(300);
  await d.click('.client[data-phone="7145550111"] summary'); await d.fill('.client[data-phone="7145550111"] [data-note]', 'Number 2 on sides, no product.');
  await d.click('[data-c-search]'); await d.waitForTimeout(900);
  ok('client note saved', sql(`select note from client_notes where phone='7145550111'`) === 'Number 2 on sides, no product.');

  /* ── Cancel from the dashboard ── */
  await d.click('[data-tab=week]'); await d.waitForTimeout(400);
  const item = d.locator('.tl-item', { hasText: 'Ruben' }).locator('[data-act=cancel]');
  await item.click(); await item.click(); await d.waitForTimeout(900);
  ok('cancel from dashboard hits the database', sql(`select status from bookings where code='${code}' order by created_at desc limit 1`) === 'cancelled');

  /* ── Site reflects it all ── */
  await p2.reload({ waitUntil: 'networkidle' }); await p2.waitForTimeout(800);
  ok('site shows the new price', (await p2.textContent('.svc:has(input[value=scissor]) .svc-p')).includes('65'));
  await p2.click('.svc:has(input[value="cutbeard"])'); await p2.waitForTimeout(200);
  ok('removed add-on gone from site', !(await p2.$('[data-addon-list] input[value=condition]')));
  ok('blocked day has no slots', await p2.evaluate(x => Basalt.slots(x, 45).length === 0, tmr));
  ok('cancelled slot is open again', await p2.evaluate(([dd, s]) => Basalt.slots(dd, 45).indexOf(+s) > -1, [day, start]));
  ok('approved review is on the wall', await p2.$$eval('[data-wall-list] *, .rwall *', e => e.some(x => /Best fade I have had/.test(x.textContent))));
  ok('reviewer name is shortened', sql(`select name from reviews where body like 'Best fade%'`) === 'Dana O.');

  /* ── Sign out ── */
  await d.click('[data-lock]'); await d.waitForTimeout(1500);
  ok('signing out returns to the gate', await d.isVisible('[data-gate-form] input[name=email]') && await d.isHidden('[data-app]'));

  const bad = (await (await fetch(API + '/_log')).json()).filter(l => / -> [45]\d\d/.test(l));
  console.log('\nshim 4xx/5xx (expected: the refused review, stranger is_barber is fine):\n  ' + bad.join('\n  '));
  console.log('\npage errors:', JSON.stringify(errs));
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await b.close();
})().catch(e => { console.error(String(e).slice(0, 300)); console.log("errs so far:", JSON.stringify(global.__errs)); process.exit(1); });
