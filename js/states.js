/* Preview only: shows the page as it looks on another day, without waiting for one. Nothing here runs once the shop
   is public, and the file can then be deleted.

     ?show=cash       the shop takes no cards: a menu to read, and no online orders
     ?show=out        lengua and horchata have run out
     ?show=full       every pickup time left today is taken
     ?show=paused     the shop has stopped online orders for a while
     ?show=error      the time can not be checked

   Two at once: ?show=out,full. Each has its own storage on the device, so a real test order is never mixed in.
   The time of day belongs to the core, and every page and the owner's page then agree on it:
     ?demoTime=12:05  open      ?demoTime=07:00  before opening      ?demoTime=20:58  too late for today
     ?demoTime=now    back to the real time                          ?outcomes  choose what the bank says to a card */
window.SHOWN = (function () {
  "use strict";

  const shop = window.SHOP;
  const names = (new URLSearchParams(location.search).get("show") || "").split(",").filter(function (name) { return /^[a-z]+$/.test(name); });
  if (!shop || shop.preview !== true || !names.length) return {};

  const E = window.CoreEngine;
  const has = function (name) { return names.includes(name); };
  const shown = { query: "?show=" + names.join(",") };
  shop.id = shop.id + "-" + names.join("-");

  if (has("cash")) {
    shop.cashOnly = true;
    shop.sample.order = null;
  }
  if (has("out")) shop.items.forEach(function (item) { if (item.meat === "Lengua" || item.id === "horchata") item.stock = 0; });
  if (has("full")) shown.pickup = answer(function (core) {
    const orders = [];
    const day = core.time.today();
    for (let minute = 0; minute < 24 * 60; minute += core.shop.order.slotMinutes) {
      for (let i = 0; i < core.shop.order.perSlot; i += 1) orders.push({ pickup_at: core.time.toMs(day, minute), status: "ready", number: 1 });
    }
    return { orders: orders };
  });
  if (has("paused")) shown.pickup = answer(function (core) { return { live_queue: { paused: true, until: core.time.now() + 25 * 60000 } }; });
  if (has("error")) shown.pickup = function () { return Promise.resolve({ ok: false, error: { code: "server", message: "", field: null } }); };
  return shown;

  /* The engine's own answer, to a kitchen that looks like this. */
  function answer(state) {
    return function (core, asked) {
      const got = E.pickup(core.shop, asked.lines, state(core), core.time.now(), asked.wanted);
      return Promise.resolve(got.ok ? got : { ok: false, error: got });
    };
  }
})();
