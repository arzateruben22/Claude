/* Preview only: shows the page as it looks on another day, without waiting for one. Nothing here runs once the shop
   is public, and the file can then be deleted.

     index.html?show=cash       the shop takes no cards: a menu to read, and no online orders
     index.html?show=open       five past twelve, open
     index.html?show=closed     seven in the morning, before opening
     index.html?show=late       two minutes before closing, too late for today
     index.html?show=out        lengua and horchata have run out
     index.html?show=full       every pickup time left today is taken
     index.html?show=paused     the shop has stopped online orders for a while
     index.html?show=error      the time can not be checked

   Two at once: ?show=open,out. Each has its own storage on the device, so a real test order is never mixed in. */
window.SHOWN = (function () {
  "use strict";

  const shop = window.SHOP;
  const names = (new URLSearchParams(location.search).get("show") || "").split(",").filter(function (name) { return /^[a-z]+$/.test(name); });
  if (!shop || shop.preview !== true || !names.length) return {};

  const E = window.CoreEngine;
  const has = function (name) { return names.includes(name); };
  const shown = { init: {} };
  shop.id = shop.id + "-" + names.join("-");

  const clock = has("closed") ? 7 * 60 : has("late") ? null : has("open") || has("full") || has("paused") ? 12 * 60 + 5 : undefined;
  if (clock !== undefined) {
    const today = E.time.today(shop.tz, Date.now());
    const until = shop.sample.hours[E.time.parts(Date.now(), shop.tz).dow][1].split(":");
    const shift = E.time.toMs(today, clock === null ? until[0] * 60 - 2 : clock, shop.tz) - Date.now();
    shown.init.now = function () { return Date.now() + shift; };
  }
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
