/* Only for the demo: makes the sample week as full as shop.js says (seed.load).

     await RoundsSample.fill(core)      once core.ready() has answered. The owner's page does it by itself

   The core's own sample visits fill part of it. The rest are reservations without a name, written into the same
   storage on this device, so the board, the count and "that session is full" all come from one place. A day is
   filled once: a place that comes free by a canceled booking stays free. */
(function (root) {
  "use strict";

  const KIND = "sample";
  const AHEAD = 14;

  /* A number from 0 to 1 that is always the same for the same words. */
  function share(words) {
    let hash = 2166136261;
    for (const letter of words) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
  }

  function dayLoad(shop, date) {
    const dow = new Date(date + "T12:00:00Z").getUTCDay();
    return shop.seed.load.session[dow === 0 || dow === 6 ? "weekend" : "weekday"];
  }

  async function fill(core) {
    if (core.mode !== "demo" || !root.CoreStoreLocal) return;
    const service = core.shop.services.find((one) => one.id === "session"), seats = service.capacity;
    const store = root.CoreStoreLocal.open(core.shop.id, { now: core.time.now });
    const done = new Set((await store.find("reservations", { kind: KIND })).map((row) => core.time.parts(row.start_at).date));
    for (let i = 0; i < AHEAD; i += 1) {
      const date = core.time.addDays(core.time.today(), i);
      if (done.has(date)) continue;
      const day = await core.slots({ lines: [{ id: service.id, qty: 1 }], date, all: true });
      if (!day.ok || !day.slots.length) continue;
      const load = dayLoad(root.SHOP, date), slots = day.slots;
      const rows = slots.map((slot, at) => {
        const full = load[load.length - slots.length + at];          // of today only the later sessions are listed
        const wanted = Math.max(0, Math.min(seats, Math.round(seats * full * (0.75 + 0.5 * share(date + slot.label)))));
        return { resource_id: slot.resourceId, start_at: slot.start, end_at: slot.end, units: wanted - (seats - slot.left), capacity: seats, exclusive: false, kind: KIND, note: "Sample places", active: true };
      }).filter((row) => row.units > 0);
      if (rows.length) await store.reserve(rows).catch(() => {});
    }
  }

  root.RoundsSample = { fill };

  // Opened first, the owner's day has to be as full as the public board.
  if (root.document && document.getElementById("console") && root.Core) {
    const core = root.Core.init(root.SHOP);
    core.ready().then(() => fill(core)).catch(() => {});
  }
})(window);
