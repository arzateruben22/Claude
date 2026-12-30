/* The owner console for a trade that drives: the day in the order of the road, the next stop on top, and a word for a
   day that rains out. Closing the day itself is in book.js. */

(function (root) {
  "use strict";

  const Console = root.CoreConsole;

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  /* "Tuesday, January 5" */
  function longDay(date) {
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
  }

  function kindOf(at, row) {
    return (list(at.shop.resources).find(function (one) { return one.id === row.resourceId; }) || {}).kind || "staff";
  }

  function streetWords(address) {
    return address ? [[address.line1, address.line2].filter(Boolean).join(", "), address.city].filter(Boolean) : [];
  }

  /* The phone's own map, with the address in it. No key, no map of ours. */
  function mapLink(address) {
    return address && address.line1 ? "https://maps.google.com/?q=" + encodeURIComponent([address.line1, address.city, address.region, address.postal].filter(Boolean).join(", ")) : null;
  }

  function carWords(car) {
    return car ? [[car.color, car.make, car.model].filter(Boolean).join(" "), car.plate].filter(Boolean).join(", ") : "";
  }

  function sizeOf(at, row) {
    return list(row.lines).map(function (line) { return list(line.variants).map(function (one) { return one.name; }).filter(Boolean).join(", "); }).filter(Boolean).join(", ");
  }

  function whatWords(at, row) {
    const size = sizeOf(at, row);
    return list(row.services).join(", ") + (size ? ", " + (/^[A-Z][a-z]/.test(size) ? size.charAt(0).toLowerCase() + size.slice(1) : size) : "");
  }

  function toldOf(got) {
    return list(got.messages).filter(function (message) { return message.status !== "dropped" && message.template === "booking_on_the_way"; }).length ? ["on_the_way"] : [];
  }

  /* Whose road: the van chosen on Today, otherwise all of them in one list. */
  function stopsOf(at, day) {
    const vans = list(at.shop.resources).filter(function (one) { return one.kind === "van"; });
    const van = vans.some(function (one) { return one.id === at.prefs.person; }) ? at.prefs.person : null;
    const rows = list(day.bookings).filter(function (row) { return kindOf(at, row) === "van" && (!van || row.resourceId === van); });
    return { vans: vans, van: van, rows: rows, others: list(day.bookings).filter(function (row) { return kindOf(at, row) !== "van"; }) };
  }

  function nextOf(rows) {
    return rows.find(function (row) { return row.status === "arrived"; }) || rows.find(function (row) { return row.status === "confirmed"; }) || null;
  }

  async function load(at) {
    const day = await at.ask("today", {});
    if (!day.ok) return day;
    const next = nextOf(stopsOf(at, day).rows);
    let told = [];
    if (next && next.status === "confirmed") {
      const got = await at.ask("booking.get", { id: next.id });
      if (got.ok) told = toldOf(got);
    }
    return { ok: true, day: day, next: next ? next.id : null, told: told };
  }

  function status(at, row, to, said, back) {
    return async function () {
      const got = await at.ask("booking.status", { id: row.id, status: to });
      if (got.ok) at.said(said, { word: "Undo", do: async function () {
        // Finished goes back to checked in, which is one step before.
        const first = await at.ask("booking.status", { id: row.id, status: back });
        return first.ok && to === "done" ? at.ask("booking.status", { id: row.id, status: "arrived" }) : first;
      } });
      return got;
    };
  }

  /* One question and the tap answers it: nobody types in a van. */
  async function onMyWay(at, row) {
    const who = at.first(row.name) || "They";
    const minutes = await at.minutes({ head: "How long?", say: who + " gets a message with the minutes.", minutes: [10, 15, 20, 30, 45] });
    if (!minutes) return;
    const got = await at.ask("booking.say", { id: row.id, what: "on_the_way", minutes: minutes });
    if (!got.ok) { at.said(got.error.message, { alert: true }); return; }
    at.said(who + " gets " + (got.message && got.message.channel === "sms" ? "a text" : "an email") + " in 20 seconds: about " + minutes + " minutes.");
    at.again(true);
  }

  function slabOf(at, row, told) {
    const now = Console.step(at.shop, row, { told: told, money: function (cents) { return at.exact(cents); } });
    if (!now) return null;
    const who = at.first(row.name) || "The walk-in";
    const spec = { say: now.say, doing: now.doing };
    if (now.step === "way") {
      spec.open = function () { return onMyWay(at, row); };
      // Without an email or a number there is nobody to tell, so the next thing is being there.
      if (!row.canTell) { spec.say = "I’m here"; spec.open = null; spec.doing = "Checking in"; spec.do = status(at, row, "arrived", "You are at " + who + "’s.", "confirmed"); }
    } else if (now.step === "arrive") spec.do = status(at, row, "arrived", "You are at " + who + "’s.", "confirmed");
    else if (now.step === "pay") spec.go = ["checkout", row.id];
    else if (now.step === "finish") spec.do = status(at, row, "done", who + " is finished.", "confirmed");
    else spec.go = ["visit", row.id];
    const map = mapLink(row.address);
    if (map) spec.beside = { say: "Directions", href: map };
    return spec;
  }

  function draw(at, data) {
    const ui = at.ui;
    const day = data.day;
    const road = stopsOf(at, day);
    const next = road.rows.find(function (row) { return row.id === data.next; }) || nextOf(road.rows);
    const travel = (at.shop.booking && at.shop.booking.travelMinutes) || 0;
    const rain = at.isOwner ? { say: "Rain day", key: "rain", go: ["rain"] } : null;
    const body = [];
    body.push(ui.el("div.k-bar.k-bar--road", ui.el("h1.k-day", { tabindex: "-1" }, longDay(at.today())), rain ? ui.word(rain) : null));
    body.push(ui.slabSpot());
    if (list(day.alerts).length) body.push(ui.rows([{ key: "needs", alert: true, name: at.plural(day.alerts.length, "thing") + (day.alerts.length === 1 ? " needs you" : " need you"), right: "Show", go: ["needs"] }]));
    if (road.vans.length > 1 && road.vans.length < 9) {
      const pick = function (id) { return function () { at.setPref("person", id); at.again(true); at.redraw(); }; };
      body.push(ui.el("div.k-wordrow", { role: "group", "aria-label": "Which van" }, [{ say: "All vans", key: "van-all", on: !road.van, open: pick("all") }].concat(road.vans.map(function (one) { return { say: one.name, key: "van-" + one.id, on: road.van === one.id, open: pick(one.id) }; })).map(ui.word)));
    }

    const wait = next && Math.round((next.start - at.now()) / 60000);
    if (next && !at.wide) {
      const place = streetWords(next.address);
      const told = data.told.includes("on_the_way");
      body.push(ui.el("section.k-now",
        ui.el("p.k-person__when", next.status === "arrived" ? "Here since " + at.label(next.arrivedAt || next.start, "time") : told ? "On the way. Due at " + at.label(next.start, "time") : (wait < 0 ? "Was due at " : "Next at ") + at.label(next.start, "time") + (travel ? ". About " + travel + " min away" : "")),
        ui.el("h2.k-name", next.name || "Walk-in"),
        place.length ? ui.el("p.k-stop__place", place.map(function (line, i) { return [i ? ui.el("br") : null, line]; })) : ui.soft("There is no address for this one."),
        next.address && next.address.note ? ui.p(next.address.note) : null,
        ui.el("p", [carWords(next.vehicle), whatWords(at, next)].filter(Boolean).join(". ")),
        list(next.notes).filter(function (one) { return one.kind !== "health"; }).slice(0, 3).map(function (one) { return ui.p(one.text); }),
        next.note ? ui.p(next.note) : null,
        list(next.missingForms).length ? ui.el("p.is-strong", "A form is not filled in yet.") : null,
        next.dueCents ? ui.el("p.k-due", at.exact(next.dueCents) + " due") : null));
    } else if (!next) {
      body.push(ui.p(road.rows.length ? "That was the last stop." : "No stops today."));
      if (day.next) body.push(ui.soft("Next is " + (day.next.name || "a visit") + ", " + at.label(day.next.start, "day") + ", " + at.label(day.next.start, "time") + "."));
    }

    if (road.rows.length) {
      const rows = [];
      let number = 0;
      let before = null;
      road.rows.forEach(function (row) {
        const isOff = row.status === "no_show";
        number += 1;
        const place = streetWords(row.address);
        const here = { arrived: "You are here", done: "Done", no_show: "Nobody was there", pending: "Booking right now" }[row.status];
        if (before && travel && (road.van || road.vans.length < 2) && !isOff) rows.push(ui.el("li.k-road__drive", "About " + travel + " min"));
        const item = ui.row({
          key: "stop-" + row.id, class: [(row.status === "done" || isOff) && "is-over", next && next.id === row.id && "is-next"].filter(Boolean).join(" "), soft: row.status === "done" || isOff,
          left: at.label(row.start, "time"), name: place.length ? place.join(", ") : row.name || "Walk-in", note: [place.length ? row.name || "Walk-in" : null, [whatWords(at, row), road.vans.length > 1 && !road.van ? row.resourceName : null].filter(Boolean).join(". "), here].filter(Boolean),
          right: row.status !== "done" && row.dueCents ? at.money(row.dueCents) : null, go: ["visit", row.id]
        });
        item.insertBefore(ui.el("span.k-road__ring", { "aria-hidden": "true" }, String(number)), item.firstChild);
        rows.push(item);
        before = row;
      });
      body.push(ui.head(at.plural(road.rows.length, "stop") + " today", { plain: !!next && !at.wide }), ui.rows(rows, { class: "k-road" }));
    }
    if (road.others.length) {
      body.push(ui.head("In the shop"), ui.rows(road.others.map(function (row) {
        const car = row.vehicle && (row.vehicle.model || row.vehicle.make) ? carWords(row.vehicle) : null;
        const isStart = at.core.time.parts(row.start).date === at.today();
        return { key: "shop-" + row.id, left: isStart ? at.label(row.start, "time") : at.core.time.parts(row.end).date === at.today() ? at.label(row.end, "time") : "All day", name: car || row.name || "Walk-in", note: [car ? row.name || "Walk-in" : null, list(row.services).join(", ") + (row.resourceName ? ". " + row.resourceName : ""), row.mode === "days" ? (isStart ? "Drops off" : at.core.time.parts(row.end).date === at.today() ? "Picks up" : null) : null].filter(Boolean), soft: row.status === "done", go: ["visit", row.id] };
      })));
    }
    const slab = next ? slabOf(at, Object.assign({ canTell: !!(next.phone || next.email || next.clientId) }, next), data.told) : null;
    return { title: "Stops", body: body, slab: slab || { say: "Add a booking", go: ["book"], other: [{ say: "Calendar", go: ["calendar"] }, { say: "Who’s waiting", go: ["waits"] }] } };
  }

  Console.add({ screens: {
    stops: {
      place: "list", title: "Stops", getting: "the stops", clock: true, load: load, draw: draw,
      beside: function (at, data) { const next = nextOf(stopsOf(at, data.day).rows); return next ? { name: "visit", id: next.id } : null; }
    },
    /* Its own address, so that the word can stand on Shop as well. It only fills in the day and the van. */
    rain: {
      place: "main", under: "any", who: "owner", title: "Rain day",
      draw: function (at) {
        const vans = list(at.shop.resources).filter(function (one) { return one.kind === "van"; });
        Promise.resolve().then(function () { at.go("close-day", at.today(), { replace: true, hand: { resourceId: vans.length === 1 ? vans[0].id : null, reason: "Rain" } }); });
        return { title: "Rain day", body: [at.ui.el("h1", { tabindex: "-1" }, "Rain day")] };
      }
    }
  } });
})(typeof globalThis !== "undefined" ? globalThis : this);
