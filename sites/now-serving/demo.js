/* For the demo only. The counter is worth seeing while it is open, and on a bad day.

     ?at=12:04               the shop's clock, on its next open day. ?at=2026-12-22T12:04 for one day. ?at=now goes back
     ?show=paused            online orders are paused        ?show=full      every pickup time left today is taken
     ?show=rolls             the rolls are gone             ?show=sold      one sandwich and the cannoli are gone
     ?show=down              the counter does not answer    ?show=quiet     nobody is in the line
     ?show=hundred           the line is past a hundred     ?show=moves     the line moves on every six seconds

   The hour is kept for this tab, so the order and owner pages opened from here tell the same time.
   A shop with demo: false is left alone, and a live site does not load this file. */
(function () {
  "use strict";
  if (!window.Core || !window.SHOP || !window.SHOP.demo) return;

  const KEY = "now-serving:at", MINUTE = 60000;
  const asked = new URLSearchParams(location.search);
  const show = asked.get("show");
  const init = window.Core.init;
  let at = asked.get("at");
  try {
    if (at === "now") sessionStorage.removeItem(KEY);
    else if (at) sessionStorage.setItem(KEY, JSON.stringify([at, Date.now()]));
  } catch (e) { /* no storage: the hour holds for this page only */ }

  /* How far the demo's clock is from the real one. It keeps ticking from where it was set. */
  function shift(shop) {
    let since = Date.now();
    try { const kept = JSON.parse(sessionStorage.getItem(KEY)); if (kept) { at = kept[0]; since = kept[1]; } } catch (e) { /* as above */ }
    const E = window.CoreEngine, m = /^(?:(\d{4}-\d\d-\d\d)T)?(\d\d):(\d\d)$/.exec(at || "");
    if (!m) return 0;
    const config = E.normalize(shop);
    let day = m[1] || E.time.today(config.tz, since);
    for (let i = 0; !m[1] && i < 14 && !E.hoursOn(config, day).length; i += 1) day = E.time.addDays(day, 1);
    return E.time.toMs(day, m[2] * 60 + +m[3], config.tz) - since;
  }

  window.Core.init = function (shop, options) {
    const by = shift(shop);
    const core = init(shop, by ? Object.assign({ now: function () { return Date.now() + by; } }, options) : options);
    window.DEMO = { at: by ? at : null, show: show };
    return show ? dressed(core) : core;
  };

  /* The same core, with one answer changed on its way to the page. Nothing is written anywhere. */
  function dressed(core) {
    const change = function (name, fn) { return { value: async function (args) { return fn(await core[name](args), args); } }; };
    const down = { ok: false, error: { code: "server", message: "Something went wrong on our side. Please try again.", field: null } };
    const until = core.time.now() + 36 * MINUTE;
    const slots = function (r) { return (r.slots || (r.error && r.error.slots) || []).filter(function (s) { return s.date !== core.time.today(); }); };
    const refuse = function (code, more) { return { ok: false, error: Object.assign({ code: code, message: "", field: "pickup" }, more) }; };
    let moved = 0;

    function line(l) {
      if (show === "quiet") return Object.assign({}, l, { serving: null, ahead: 0 });
      if (show === "hundred") return Object.assign({}, l, { serving: 146, next: 152 });
      if (show === "moves") return Object.assign({}, l, { serving: l.serving + moved, next: l.next + moved });
      return l;
    }
    const over = {
      line: change("line", line),
      catalog: change("catalog", function (r) {
        if (show === "down") return down;
        if (!r.ok) return r;
        const stock = Object.assign({}, r.stock), rolls = r.shop.items.filter(function (i) { return i.pool === "rolls"; });
        const gone = show === "rolls" ? rolls.map(function (i) { return i.id; }) : show === "sold" ? ["cs-02", "sw-01"] : [];
        gone.forEach(function (id) { stock[id] = Object.assign({}, stock[id], { soldOut: true, left: 0 }); });
        return Object.assign({}, r, { stock: stock, line: line(r.line) });
      }),
      pickup: change("pickup", function (r) {
        if (show === "down") return down;
        if (show === "paused") return refuse("paused", { until: until });
        if (show === "full") return refuse("slot_taken", { slots: slots(r) });
        return r;
      }),
      on: { value: function (name, fn) {
        if (show === "moves" && name === "line") setInterval(function () { moved += 1; fn({ name: "line", elsewhere: true }); }, 6000);
        return core.on(name, fn);
      } }
    };
    return Object.create(core, over);
  }
})();
