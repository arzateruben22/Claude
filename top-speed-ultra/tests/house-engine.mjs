// The free path through the SHIPPED code: tests/house-sim.mjs's "regular, free" player (5 days a week, 45 active miles a
// day over three check-ins, 70 s a day above 150 mph, a venue on 60 % of days, a Heat 4 run on half of them) played
// through HouseBook itself, not through the simulator's model of it. Progress's own pay (cash per mile, goals, the
// all-three bonus, the streak, the weekly challenge, the marketer job) is modelled as the simulator models it, from
// data.json; everything the house does (crates, the bench, pity, cards, levels, rooms, gates, the Counter, the Workbench,
// chosen copies with earned gems, the Season Road, lived-in weeks) is HouseBook's.
//
// The player's choices are the simulator's: open every ready crate at each check-in; chosen copies with earned gems
// (cheapest per Style to a card's next level; one Legendary a day); Spare Parts at the Workbench from HL3; build the next
// level when every gate is met; rooms cheapest first with the level's cash kept back; card levels by Style per cash;
// Mara's Counter with cash beyond the level's reserve plus a 5,000 float, and not once the copies already allow the next
// level's Style.
//
//   import { runEngine } from './house-engine.mjs'; runEngine(H, { seed, weeks, cashPerMile })   (H: src/game/house/index.ts)
// tests/house.mjs engine.freePath runs three seeds and checks Landmark lands inside the spec's window.

export function runEngine(H, { seed = 1, weeks = 70, cashPerMile, player = 'regular' } = {}) {
  const D = H.HOUSE_DATA, RAR = ['C', 'R', 'E', 'L'];
  const P = {
    casual: { days: [1, 3, 6], miles: 20, checkins: [720, 1200], driveShare: [0.3, 0.7], fastSecs: 30, venueP: 0.35, venueMin: 15, heat4P: 0.25 },
    regular: { days: [0, 1, 3, 4, 5], miles: 45, checkins: [480, 780, 1260], driveShare: [0, 0.33, 0.67], fastSecs: 70, venueP: 0.6, venueMin: 15, heat4P: 0.5 },
    dedicated: { days: [0, 1, 2, 3, 4, 5, 6], miles: 80, checkins: [420, 660, 900, 1140, 1380], driveShare: [0, 0.25, 0.25, 0.25, 0.25], fastSecs: 150, venueP: 0.9, venueMin: 20, heat4P: 0.8 },
  }[player];
  const cpm = cashPerMile ?? D.assumptions.cashPerMile.mid, R = H.rng(seed);
  const clock = { t: 0 }, adds = [];
  const w = { c: 0, cash() { return this.c; }, add(x) { adds.push(x); this.c += x; } };
  const hb = new H.HouseBook(null, w, () => clock.t, () => 'adult', () => 'USA', { live: H.ALL_LIVE, seed: 1000 + seed });
  let gemsIn = 0, opened = 0;
  hb.on((e) => { if (e.type === 'gems' && e.delta > 0) gemsIn += e.delta; if (e.type === 'opened') opened++; if (e.type === 'maraBox') opened += e.draws.length; });
  hb.baseline({ miles: 0, points: 0, rungs: {}, heat4: false });

  const at = (day, min) => new Date(2027, 0, 4 + day, 0, min).getTime();          // Monday 4 Jan 2027, local
  const pay = (n) => { w.c += n; earned += n; };
  let earned = 0, miles = 0, rp = 0, waitMiles = 0, landmark = null, masterwork = null;
  const venueMin = { lot57: 0, stoppage: 0 }, rung = { lot57: 0, stoppage: 0 };
  let member = false, streak = { count: 0, last: -9, saverWeek: -1 }, wk = null;
  const s = () => hb.s;
  const reserveFor = () => {
    const n = s().hl + 1; if (n > 10) return 0;
    const g = hb.gates(n);
    return Object.entries(g).every(([k, v]) => v || k === 'cash' || k === 'rooms') ? D.levels[n - 1].cash : 0;
  };
  const roomNeed = () => { let m = 0; for (const r of D.rooms) { const nx = H.nextRoomTier(s(), r.id); if (nx && (!m || nx.cash < m)) m = nx.cash; } return m; };
  const copyStyle = () => Object.entries(s().cards).reduce((a, [id, st]) => a + D.styleBase[H.cardDef(id).r] * H.levelOf(H.cardDef(id).r, st.copies), 0);

  // chosen copies: the found, open card cheapest per Style to its next level (the simulator's chosenBuys)
  function chosen(useParts) {
    if (useParts && s().hl < 3) return;
    const tried = new Set();
    for (;;) {
      let best = null;
      for (const [id, st] of Object.entries(s().cards)) {
        if (tried.has(id)) continue;
        const c = H.cardDef(id), lv = H.levelOf(c.r, st.copies);
        if (lv >= 5 || (s().pending[id] ?? 0) + st.copies >= H.maxCopies(c.r)) continue;
        const need = 1 + D.levelCopies[c.r].slice(0, lv).reduce((a, b) => a + b, 0) - st.copies;
        const score = need * D.directGems[c.r] / D.styleBase[c.r];
        if (!best || score < best.score) best = { id, c, score };
      }
      if (!best) return;
      const price = D.directGems[best.c.r];
      if (useParts) { if (s().parts < price) return; if (!hb.workbench(best.id)) tried.add(best.id); continue; }
      if (hb.gems.earned < price) return;
      if (!hb.chooseCopy(best.id)) tried.add(best.id);                               // e.g. the day's Legendary is bought
    }
  }
  function builds() {
    for (let k = 0; k < 2; k++) {
      if (s().hl < 10) hb.build({ kind: 'hl' });
      const reserve = reserveFor();
      let best = null;
      for (const r of D.rooms) { const nx = H.nextRoomTier(s(), r.id); if (nx && w.c >= nx.cash + reserve && (!best || nx.cash < best.cash)) best = { id: r.id, cash: nx.cash }; }
      if (best) hb.build({ kind: 'room', room: best.id });
    }
  }
  function levels() {
    const n = s().hl + 1, target = n <= 10 ? D.levels[n - 1].style : Infinity;
    for (;;) {
      const keep = s().hl >= 10 ? 0 : hb.style() < target ? 0 : reserveFor() + roomNeed() + 2000;
      let best = null;
      for (const [id, st] of Object.entries(s().cards)) {
        const c = H.cardDef(id);
        if (st.lvl === 0 || st.lvl === 5 || H.levelOf(c.r, st.copies) <= st.lvl) continue;
        const cost = D.levelCash[c.r][st.lvl - 1];
        if (w.c < cost + keep) continue;
        const ratio = D.styleBase[c.r] / cost;
        if (!best || ratio > best.ratio) best = { id, ratio };
      }
      if (!best || !hb.levelUp(best.id)) return;
    }
  }
  function counter() {
    if (s().hl < 10 && copyStyle() >= D.levels[s().hl].style) return;               // D.levels[hl] is level hl + 1
    const keep = reserveFor() + 5000;
    for (const o of hb.counterOffers()) {
      if (o.bought || (s().cards[o.card]?.copies ?? 0) + (s().pending[o.card] ?? 0) >= H.maxCopies(o.rarity)) continue;
      if (w.c >= o.cash + keep) hb.buyOffer(o.id);
    }
  }
  const roadPoints = (n) => { rp += n; hb.roadPoints(rp); };

  for (let day = 0; day < weeks * 7; day++) {
    const week = Math.floor(day / 7), wd = day % 7;
    if (wd === 0) wk = { kind: D.progress.weekly[week % 3], miles: 0, fast: 0, venue: 0, done: false };
    if (!P.days.includes(wd)) continue;
    const dg = D.progress.goals.drive[(day * 31 + 7) % 3], fg = D.progress.goals.fast[(day * 17 + 3) % 3], vCash = D.progress.goals.venue[(day * 13 + 1) % 3];
    const venueToday = R() < P.venueP, heat4Today = R() < P.heat4P;
    P.checkins.forEach((m, k) => {
      clock.t = at(day, m);
      const last = k === P.checkins.length - 1, mi = P.miles * P.driveShare[k];
      if (mi > 0) {
        miles += mi; wk.miles += mi; pay(mi * cpm);
        const had = hb.hasKey, idx0 = s().drive.idx, pend0 = s().drive.pending;
        hb.syncMiles(miles);
        // miles past one crate's worth while the bench and porch were full (they still paid their cash and points)
        if (had) waitMiles += Math.max(0, pend0 + mi - s().drive.pending - D.milesPerDriveCrate * (s().drive.idx - idx0));
        roadPoints(mi * D.progress.roadPointsPerMile);
        if (heat4Today && last) hb.chase(4);
      }
      if (last) {
        let goals = [];
        if (P.miles >= dg[0]) { goals.push('miles'); pay(dg[1]); }
        if (P.fastSecs >= fg[0]) { goals.push('fast'); pay(fg[1]); }
        wk.fast += P.fastSecs;
        if (venueToday) {
          // the simulator's venueVisit: Diamond Boulevard first, Vega & Vinnie's once a member (1,200, from rung 1)
          if (rung.stoppage >= 1 && !member && w.c >= D.progress.vvMembership + reserveFor() + 1000) { w.c -= D.progress.vvMembership; member = true; }
          const canVV = member || rung.stoppage === 0;
          const where = rung.lot57 === 0 ? 'lot57' : canVV && (rung.stoppage === 0 || venueMin.stoppage <= venueMin.lot57) ? 'stoppage' : 'lot57';
          venueMin[where] += P.venueMin; wk.venue += P.venueMin;
          roadPoints(Math.min(D.progress.venuePoints.perDay, P.venueMin * D.progress.venuePoints.perMinute));
          if (where === 'stoppage' && member) pay(Math.min(D.progress.marketer.perDay, P.venueMin * D.progress.marketer.perMinute));
          let r = 1; if (venueMin[where] >= D.venue.regularMin) r = 2; if (venueMin[where] >= D.venue.legendMin) r = 3;
          if (r > rung[where]) { rung[where] = r; hb.rung(where, r); }
          goals.push('venue'); pay(vCash);
        }
        for (const g of goals) { hb.goal(g); roadPoints(D.progress.goalPoints); }
        if (goals.length === 3) { pay(D.progress.goals.allThree); hb.allThree(); }
        if (goals.length) {
          const gap = day - streak.last, wkn = Math.floor(day / 7);
          if (gap === 1) streak.count++; else if (gap === 2 && streak.saverWeek !== wkn) { streak.count++; streak.saverWeek = wkn; } else if (gap !== 0) streak.count = 1;
          streak.last = day;
          if (streak.count > 1) pay(D.progress.goals.streakPerDay * Math.min(streak.count, D.progress.goals.streakMax));
        }
        const v = wk.kind.kind === 'miles' ? wk.miles : wk.kind.kind === 'fast' ? wk.fast : wk.venue;
        if (!wk.done && v >= wk.kind.target) { wk.done = true; pay(wk.kind.cash); roadPoints(wk.kind.rp); hb.weekly(); }
      }
      // at home
      hb.checkin();
      for (let c = s().slots.find((x) => x.state === 'ready'); c; c = s().slots.find((x) => x.state === 'ready')) hb.open(c.uid);
      chosen(false); chosen(true);
      builds(); levels(); builds(); counter();
      if (landmark == null && s().hl === 10) landmark = week + 1;
      if (masterwork == null && s().plaques.includes('masterwork')) masterwork = week + 1;
    });
    if (landmark != null && masterwork != null) break;
  }
  const played = Math.max(1, Math.ceil((clock.t - at(0, 0)) / (7 * 864e5)));
  return { landmark, masterwork, cashWeek: earned / played, gems: gemsIn, opened, waitMiles, cashWrites: adds, hl: s().hl, style: hb.style(), lived: Object.values(s().weeks).filter((x) => x.lived).length, gates: hb.gates(10) };
}
