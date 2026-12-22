/* What a set is: the lines the core prices, the words the page says, and a past visit turned back into a set.
   Nothing here touches the page. The front page and the client's own page both read it.

   A choice is one plain object, and everything on the front page is drawn from it:
     { length: "own" | "short" | "medium" | "long", builder: false, shape, color: "Peacock",
       nails: { "l-ring": "pearls" }, today: "nothing" | "gel" | "extensions" | "ours", fill: false, person: "linh" | null, lead: null } */
(function (root) {
  "use strict";

  const SETS = ["soft-gel", "fill", "own-gel", "own-builder"];
  const by = function (list, id) { return list.find(function (one) { return one.id === id; }); };

  function first(shop) {
    const f = shop.first;
    return { length: f.length, builder: false, shape: f.shape, color: f.color, nails: Object.assign({}, f.nails), today: f.today, fill: false, person: null, lead: null };
  }
  function colorOf(shop, name) { return shop.colors.find(function (c) { return c.name === name; }) || shop.colors[0]; }
  function finishOf(shop, name) { return by(shop.finishes, colorOf(shop, name).family); }
  function kindsOf(shop) { return by(shop.variants, "art").choices; }
  function nailsList(shop) { return by(by(shop.services, "art").questions, "nails").parts; }

  /* The choice as lines and answers, the way the core takes them. One line for each kind of art: its quantity is the number of nails. */
  function linesOf(shop, choice) {
    const length = by(shop.lengths, choice.length), finish = finishOf(shop, choice.color), today = by(shop.today.answers, choice.today);
    const fill = choice.today === "ours" && choice.fill;
    const options = finish.option ? [finish.option] : [];
    if (!fill && today && today.option) options.push(today.option);
    const main = { id: fill ? today.fill : length.id === "own" && choice.builder ? "own-builder" : length.service, qty: 1, options: options, variants: {} };
    if (!fill && length.choice) main.variants.length = length.choice;
    const lines = [main];
    kindsOf(shop).forEach(function (kind) {
      const qty = Object.keys(choice.nails).filter(function (id) { return choice.nails[id] === kind.id; }).length;
      if (qty) lines.push({ id: "art", qty: qty, options: [], variants: { art: kind.id } });
    });
    const answers = { color: choice.color, shape: choice.shape, nails: Object.assign({}, choice.nails) };
    if (fill) answers.length = choice.length;
    return { lines: lines, answers: answers };
  }

  // ---- words

  const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  function count(n) { return COUNT[n] || String(n); }

  /* 111 minutes is said as "1 hr 55 min": rounded up to five, so nobody plans too little. */
  function time(minutes) {
    const m = Math.ceil(minutes / 5) * 5, h = Math.floor(m / 60), rest = m % 60;
    return (h ? h + " hr" : "") + (h && rest ? " " : "") + (rest || !h ? rest + " min" : "");
  }
  function finger(shop, id) { return by(nailsList(shop), id).name.replace(/^(Left|Right) /, ""); }

  /* "Pearls on both ring fingers". With more than one kind: "Art on 5 nails". Empty without any. */
  function artWords(shop, nails) {
    const ids = Object.keys(nails).filter(function (id) { return nails[id]; });
    if (!ids.length) return "";
    const kinds = Array.from(new Set(ids.map(function (id) { return nails[id]; })));
    if (kinds.length > 1) return "Art on " + ids.length + " nails";
    const name = by(kindsOf(shop), kinds[0]).name;
    if (ids.length === 10) return name + " on all ten";
    if (ids.length === 1) return name + " on the " + by(nailsList(shop), ids[0]).name.toLowerCase();
    if (ids.length === 2 && ids[0].slice(2) === ids[1].slice(2)) return name + " on both " + finger(shop, ids[0]) + "s";
    return name + " on " + ids.length + " nails";
  }
  function colorWords(shop, name) {
    const c = colorOf(shop, name);
    return c.name + (c.family === "cat-eye" ? " cat eye" : c.family === "chrome" ? " chrome" : c.family === "sheer" ? ", sheer" : "");
  }
  const low = function (s) { return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };
  function artInside(shop, nails) { const w = artWords(shop, nails); return !w ? "" : ", " + (/^French/.test(w) ? w : low(w)); }

  /* The whole set in one sentence. */
  function sentence(shop, choice) {
    const shape = by(by(by(shop.services, "own-gel").questions, "shape").choices, choice.shape).name.toLowerCase(), length = by(shop.lengths, choice.length).name.toLowerCase();
    const color = colorWords(shop, choice.color);
    let start;
    if (choice.today === "ours" && choice.fill) start = choice.length === "own" ? "A fill on your own nails, " + shape + ", in " : "A fill on your " + length + " " + shape + " set, in ";
    else if (choice.length === "own") start = (choice.builder ? "Builder gel on your own nails, " : "Gel on your own nails, ") + shape + ", in ";
    else start = by(shop.lengths, choice.length).name + " " + shape + " extensions in ";
    return start + color + artInside(shop, choice.nails) + ".";
  }

  /* A visit without a set in a sentence. Lines as they are asked for, or as the core gives them back. */
  function small(shop, lines) {
    return lines.map(function (l) {
      const n = count(l.qty || 1).toLowerCase(), v = l.variants && (Array.isArray(l.variants) ? (l.variants[0] || {}).choice : Object.values(l.variants)[0]), many = l.qty > 1;
      if (l.id === "repair") return many ? "Fix " + n + " broken nails." : "Fix a broken nail.";
      if (l.id === "first-week") return many ? "Fix " + n + " that broke in their first week." : "Fix one that broke in its first week.";
      if (l.id === "take-off") return (v === "extensions" ? "Extensions or builder gel come off" : "Gel polish comes off") + ", nothing new.";
      if (l.id === "art") return "Art on " + (many ? n + " nails." : "one nail.");
      if (l.id === "soft-gel") return by(shop.lengths, v) ? by(shop.lengths, v).name + " extensions." : "Extensions.";
      return by(shop.services, l.id).name + ".";
    }).join(" ");
  }

  // ---- days and times, in the studio's own zone

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const hard = function (text) { return text.replace(/ (AM|PM)$/, "\u00a0$1"); };
  function clock(core, ms) { return hard(core.time.label(ms, "time").replace(":00", "").replace(/\s/, " ")); }
  /* "today", "tomorrow", "Sat" within the week, "Thu, Jan 14," after that. For a button, before a time. */
  function dayWord(core, ms) {
    const p = core.time.parts(ms), today = core.time.today();
    if (p.date === today) return "today";
    if (p.date === core.time.addDays(today, 1)) return "tomorrow";
    return p.date <= core.time.addDays(today, 6) ? DAYS[p.dow].slice(0, 3) : shortDay(core, ms) + ",";
  }
  function shortDay(core, ms) { const p = core.time.parts(ms); return DAYS[p.dow].slice(0, 3) + ", " + MONTHS[p.m - 1].slice(0, 3) + "\u00a0" + p.d; }
  function longDay(core, ms) { const p = core.time.parts(ms); return DAYS[p.dow] + ", " + MONTHS[p.m - 1] + "\u00a0" + p.d; }
  function date(core, ms) { const p = core.time.parts(ms); return MONTHS[p.m - 1].slice(0, 3) + "\u00a0" + p.d; }

  // ---- past visits

  /* A visit as the account gives it, as something that can be drawn. null: a visit without a set (a repair, a pedicure). */
  function setOf(shop, visit) {
    const line = visit.lines.find(function (one) { return SETS.includes(one.id); });
    if (!line) return null;
    const said = visit.answers || {};
    const wrote = function (id) { return (by(visit.visit || [], id) || {}).value; };
    const named = function (name) { return shop.colors.find(function (one) { return one.name.toLowerCase() === String(name || "").trim().toLowerCase(); }); };
    const color = named(wrote("color")) || named(said.color) || null;
    const choice = function (id) { return (by(line.variants, id) || {}).choice || null; };
    const length = line.id === "soft-gel" ? choice("length") : line.id === "fill" ? said.length || null : "own";
    const known = by(shop.lengths, length);
    const nails = {};
    visit.lines.filter(function (one) { return one.id === "art"; }).forEach(function (one) {     // never more art than was paid for
      const kind = one.variants[0].choice;
      Object.keys(said.nails || {}).filter(function (nail) { return said.nails[nail] === kind; }).slice(0, one.qty).forEach(function (nail) { nails[nail] = kind; });
    });
    return {
      service: line.id, color: color, finish: color ? color.family : null, length: length, shape: said.shape || (known ? known.shape : "almond"), nails: nails,
      wrote: wrote("color") || null, next: wrote("next") || null, cents: visit.quote.totalCents, minutes: visit.quote.minutes, photos: visit.photos || []
    };
  }

  /* The lines and answers to book it again. What came off first that day is left behind: that is asked anew.
     A fill is not booked again as a fill: it becomes a new set that looks the same, so it costs what a new set costs. */
  function againOf(shop, visit) {
    const set = setOf(shop, visit);
    const lines = visit.lines.map(function (line) {
      return { id: line.id, qty: line.qty, options: line.options.map(function (one) { return one.id; }).filter(function (id) { return !id.startsWith("off-"); }),
        variants: Object.fromEntries(line.variants.map(function (one) { return [one.id, one.choice]; })) };
    });
    const answers = Object.assign({}, visit.answers);
    if (set && set.color) answers.color = set.color.name;
    if (answers.nails) answers.nails = set ? set.nails : {};
    const fill = by(lines, "fill");
    if (fill) {
      const known = shop.lengths.find(function (one) { return one.id === set.length && one.id !== "own"; });
      fill.id = known ? "soft-gel" : "own-builder";
      fill.variants = known ? { length: known.id } : {};
      delete answers.length;
    }
    return { lines: lines, answers: answers, wasFill: !!fill };
  }

  /* The fill for the set that is on her now, or null when it is too old or was a fill already. at: when she would come. */
  function fillOf(shop, visit, at) {
    const set = setOf(shop, visit);
    const days = (at - visit.start) / 86400000;
    if (!set || !["soft-gel", "own-builder"].includes(set.service) || days > 28) return null;
    const again = againOf(shop, visit);
    const finish = by(shop.finishes, set.finish);
    return {
      lines: [{ id: "fill", qty: 1, options: finish && finish.option ? [finish.option] : [], variants: {} }].concat(again.lines.filter(function (line) { return line.id === "art"; })),
      answers: { length: set.length, color: set.color ? set.color.name : undefined, shape: set.shape, nails: set.nails }
    };
  }

  /* A past visit back on the hand. how: "again" or "fill". today: what is on her nails now. lead: "Nov 26 again:" */
  function choiceOf(shop, visit, how, today, lead) {
    const set = setOf(shop, visit);
    if (!set || !set.color) return null;
    return { length: set.length || "medium", builder: set.service === "own-builder", shape: set.shape, color: set.color.name, nails: Object.assign({}, set.nails),
      today: how === "fill" ? "ours" : today || "nothing", fill: how === "fill", person: visit.resourceId || null, lead: lead || null };
  }

  /* Only what has happened: a visit that is over. Never one that was canceled or missed. */
  function pastOf(core, visits) { return visits.filter(function (v) { return v.status === "done" || (["confirmed", "arrived"].includes(v.status) && v.end <= core.time.now()); }); }
  /* The set that is on her now: the newest one, when it is at most five weeks old and nothing came off since. visits: newest first. */
  function onNow(shop, visits, now) {
    const at = visits.findIndex(function (v) { return setOf(shop, v); });
    if (at < 0 || (now - visits[at].start) / 86400000 > 35) return null;
    return visits.slice(0, at).some(function (v) { return v.lines.some(function (l) { return l.id === "take-off"; }); }) ? null : visits[at];
  }

  /* The sample client's visits, in the shape account.me gives past visits, newest first. */
  function sampleVisits(core) {
    const now = core.time.parts(core.time.now());
    return core.shop.sampleClient.visits.map(function (one) {
      const date = core.time.addDays(now.date, -(one.weeks * 7 + ((now.dow - one.dow) % 7 + 7) % 7));
      const clock = one.time.split(":").map(Number);
      const quote = core.local.quote({ kind: "booking", lines: one.lines });
      return { id: one.id, sample: true, status: "done", start: core.time.toMs(date, clock[0] * 60 + clock[1]), resourceId: one.resourceId,
        resourceName: by(core.shop.resources, one.resourceId).name, lines: quote.lines, quote: quote, answers: one.answers, visit: one.visit, photos: [], pictures: [] };
    });
  }

  // ---- openings

  /* The time on the button, and up to two others worth a tap: later that day, and the next day with room. Same person. */
  async function timesFor(core, lines, resourceId) {
    const got = await core.next({ lines: lines, resourceId: resourceId || undefined, count: 1, scan: 30 });
    if (!got.ok || !got.slots.length) return { first: null, others: [], problem: got.ok ? { reason: got.reason, message: got.message } : got.error };
    const one = got.slots[0], who = one.resourceId;
    const both = await Promise.all([
      core.slots({ lines: lines, date: one.date, resourceId: who }),
      core.days({ lines: lines, from: core.time.addDays(one.date, 1), count: 21, resourceId: who })
    ]);
    const later = both[0].ok ? both[0].slots.find(function (slot) { return slot.start - one.start >= 2 * 3600000; }) : null;
    const open = both[1].ok ? both[1].days.find(function (day) { return day.open; }) : null;
    const next = open ? await core.slots({ lines: lines, date: open.date, resourceId: who }) : null;
    return { first: one, others: [later, next && next.ok ? next.slots[0] : null].filter(Boolean), problem: null };
  }

  // ---- kept in this tab, so that a refresh or a visit to another page does not lose the set

  const KEY = "slow-magnet:set";
  function keep(choice) { try { root.sessionStorage.setItem(KEY, JSON.stringify(choice)); } catch (e) { /* private window */ } }
  function kept(shop) {
    try {
      const c = JSON.parse(root.sessionStorage.getItem(KEY) || "null");
      const good = c && by(shop.lengths, c.length) && shop.colors.some(function (one) { return one.name === c.color; }) && by(shop.today.answers, c.today);
      return good ? Object.assign(first(shop), c) : null;
    } catch (e) { return null; }
  }

  /* What the page with her sets asks of the front page: { slot } to book the set that is kept, or { service }. Read once. */
  const NEXT = "slow-magnet:next";
  function hand(next) { try { root.sessionStorage.setItem(NEXT, JSON.stringify(next)); } catch (e) { /* private window */ } }
  function taken() { try { const n = JSON.parse(root.sessionStorage.getItem(NEXT) || "null"); root.sessionStorage.removeItem(NEXT); return n; } catch (e) { return null; } }

  root.SetOf = { small: small, pastOf: pastOf, onNow: onNow, hand: hand, taken: taken, DAYS: DAYS, MONTHS: MONTHS, clock: clock, dayWord: dayWord, shortDay: shortDay, longDay: longDay, date: date, first: first, colorOf: colorOf, finishOf: finishOf, kindsOf: kindsOf, nailsList: nailsList, linesOf: linesOf, count: count, time: time, artWords: artWords,
    colorWords: colorWords, sentence: sentence, setOf: setOf, againOf: againOf, fillOf: fillOf, choiceOf: choiceOf, sampleVisits: sampleVisits, timesFor: timesFor, keep: keep, kept: kept };
})(window);
