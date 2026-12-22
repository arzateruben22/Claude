/* The owner's tools (API.md section 9, "Owner"): refunds and waived fees, prices
   and settings, the money report, the lists of payments and messages, the people
   who may sign in, and who did what.

   PRICES AND SETTINGS: how ctx.config is made

     shop.js is the shop as it was written. shops.config holds only what the
     owner changed in the console:

       { set:    { "services.cut.priceCents": 4800, "hours.2": ["10:00","19:00"] },
         add:    { services: [ { id: "beard-oil", ... } ] },
         remove: { services: [ "early" ] } }

     CoreOps.configFrom(shop, row) lays the changes over shop.js and runs the
     result through engine.normalize. row is the shops row, or null. core.js and
     http.mjs build every context with it:

       const row = await store.get("shops", shop.id);
       CoreOps.context({ config: CoreOps.configFrom(shop, row), ... });

     Nothing is stored about the rest of the shop, so a new shop.js still comes
     through for everything the owner did not touch. A stored change that no
     longer fits (the service it names is gone from shop.js) is left out rather
     than taking the site down, and admin.catalog.get lists it under `ignored`.
     Always give configFrom the shop as shop.js has it, not one that was
     normalized before: a value that is worked out from another one (the most
     places in a line, from the capacity) is then worked out again.

     After admin.catalog.save the context in hand still has the old config. The
     page builds a new one when the `shops` table changes, the server builds one
     for every request.

   MONEY: what admin.money counts

     - A sale is counted on the day the money was taken, in the shop's time zone.
       A deposit counts on the day it was paid. How much of it is for visits still
       to come is told apart, in depositsHeldCents.
     - Gift cards, packs and prepaid codes are money owed when they are sold
       (soldCents). They become sales on the day they are used, at what the
       customer paid for each use.
     - A plan is a sale on the day each bill is paid. What a member does not use
       is not owed later.
     - A refund is counted on the day it was made. It comes off the visit first,
       tax included, and off the tip last.
     - salesCents, taxCents, tipsCents, feesCents and soldCents never overlap.
       Added up they are everything that came in: money, gift cards and credits.
     - netCents = sales and fees, less the refunds of sales and fees.
       Tax is owed to the state and tips to the staff, so neither is in it.
     - Every breakdown adds up to the same totals. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  if (!Ops) throw new Error("ops-owner.js: load ops.js first");
  if (!Ops.pay || !Ops.pay.refund) throw new Error("ops-owner.js: load ops-pay.js first");

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const PAGE = 50;                 // rows in one page of a list
  const MESSAGE_PAGE = 25;         // messages are written out one by one, so fewer
  const MOST_DAYS = 400;           // the longest stretch a report covers
  const CHUNK = 2000;              // ids in one filter

  const FEE_KINDS = ["fee_late_cancel", "fee_no_show"];
  const SOLD_KINDS = ["gift", "pack", "code"];       // money owed until it is used
  const COMING = ["pending", "confirmed", "arrived"];
  const OPEN_ORDERS = ["pending", "received", "making", "ready"];

  function engine() {
    return root.CoreEngine;
  }

  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (!isObject(value)) return value;
    const out = {};
    for (const key of Object.keys(value)) {
      if (key !== "__proto__" && value[key] !== undefined) out[key] = copy(value[key]);
    }
    return out;
  }

  /* The same content, whatever order the names come in. */
  function same(a, b) {
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]));
    if (isObject(a)) {
      if (!isObject(b)) return false;
      const keys = Object.keys(a);
      return keys.length === Object.keys(b).length && keys.every((key) => own(b, key) && same(a[key], b[key]));
    }
    return a === b || (a === null && b === undefined) || (a === undefined && b === null);
  }

  function sum(list, pick) {
    return list.reduce((total, item) => total + pick(item), 0);
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many);
  }

  function show(ctx, cents) {
    return engine().money(cents, ctx.config);
  }

  /* find() for a long list of ids, in pieces that a database can take. */
  async function findIn(store, table, field, ids, more) {
    const wanted = Array.from(new Set(ids.filter(Boolean)));
    const rows = [];
    for (let i = 0; i < wanted.length; i += CHUNK) {
      const where = Object.assign({ [field]: { in: wanted.slice(i, i + CHUNK) } }, more);
      for (const row of await store.find(table, where)) rows.push(row);
    }
    return rows;
  }

  async function mapOf(store, table, ids) {
    const rows = await findIn(store, table, "id", ids);
    return new Map(rows.map((row) => [row.id, row]));
  }

  /* Dates from the caller as moments. `to` counts as a whole day. */
  function rangeOf(ctx, args, daysBack) {
    const time = engine().time;
    const tz = ctx.config.tz;
    const to = args.to || time.today(tz, ctx.now());
    const from = args.from || time.addDays(to, -(daysBack - 1));
    if (from > to) Ops.stop("bad_request", "The first day has to come before the last one.", "from");
    if (time.addDays(from, MOST_DAYS) <= to) Ops.stop("bad_request", "Pick " + MOST_DAYS + " days or fewer.", "from");
    return { from, to, start: time.toMs(from, 0, tz), end: time.toMs(time.addDays(to, 1), 0, tz) };
  }

  function pageOf(rows, page, size) {
    const at = page || 1;
    return { page: at, pages: Math.max(1, Math.ceil(rows.length / size)), total: rows.length, slice: rows.slice((at - 1) * size, at * size) };
  }

  /* ====================================================================
     Prices and settings
     ==================================================================== */

  /* ---------- what may be changed, and what its parts are called ----------

     A path walks down this tree. leaf: any value, engine.normalize judges it.
     A name that is not here is refused, because normalize keeps fields it does
     not know and a typing mistake would look saved and do nothing. */

  const leaf = { leaf: true };

  function fields(names, more) {
    const parts = {};
    for (const name of names) parts[name] = leaf;
    return { fields: Object.assign(parts, more) };
  }

  function mapped(shape, of) {
    return { map: shape, of };
  }

  function list(of, key) {
    return { list: key || "id", of };
  }

  const ID_SHAPE = /^[a-z0-9][a-z0-9-]{0,39}$/;
  const WEEKDAY = /^[0-6]$/;
  const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

  const WEEK = mapped(WEEKDAY, leaf);
  const FEE = fields(["percent", "cents", "perGuestCents"]);
  const POLICY_NAMES = ["type", "depositPercent", "depositCents", "holdCents", "holdPerGuestCents", "holdLeadHours", "cancelHours", "graceMinutes", "releaseOn", "balanceHours"];
  const POLICY = fields(POLICY_NAMES, {
    lateFee: FEE, noShow: FEE,
    under: fields(POLICY_NAMES.concat("cents"), { lateFee: FEE, noShow: FEE }),
    withCredit: fields([], { lateFee: FEE, noShow: FEE })
  });
  const ADDS = mapped(ID_SHAPE, fields(["addCents", "addMinutes", "addDays"]));
  const FORM_FIELD = fields(["label", "type", "required", "choices", "toClient", "figure"], { parts: list(fields(["name"])), marks: list(fields(["name"])) });
  const QTY = fields(["min", "max", "step", "label"]);
  const DATES = fields(["from", "until"]);
  const GROUPS = list(fields(["name", "min", "max", "options"]));

  const TREE = fields(["name", "phone", "phoneLabel", "email", "mapsUrl", "privacyUrl", "reviewUrl", "texts", "closed", "locale", "room"], {
    confirm: mapped(/^[a-z]{1,20}$/, leaf),
    address: fields(["line1", "line2", "city", "region", "postal"]),
    hours: WEEK,
    hoursOn: mapped(DATE_SHAPE, leaf),
    resources: list(fields(["kind", "name", "services", "off", "color", "plan"], {
      hours: WEEK, priceCents: mapped(ID_SHAPE, leaf), seats: fields(["min", "max"]), zoneDays: mapped(WEEKDAY, leaf)
    })),
    zones: list(fields(["name", "zips"])),
    variants: list(fields(["name"], { choices: list(fields(["name", "addCents", "addMinutes", "addDays"])) })),
    services: list(fields(["name", "group", "desc", "includes", "minutes", "priceCents", "from", "mode", "resourceKind", "resources", "options", "variants",
      "tiers", "vehicle", "address", "forms", "againDays", "hidden", "minutesByParty", "partyMin", "partyMax", "lastStart", "capacity", "schedule",
      "perDay", "leadDays", "dayPool", "times", "days", "dropOff", "pickUp", "prep"], {
      buffer: fields(["before", "after"]), groups: GROUPS, variantAdds: ADDS, qty: QTY, only: fields(["days", "from", "to", "outside"]), dates: DATES,
      questions: list(FORM_FIELD), policy: POLICY
    })),
    options: list(fields(["name", "priceCents", "minutes", "addDays", "desc", "flat", "hidden"])),
    items: list(fields(["name", "group", "desc", "priceCents", "options", "variants", "taxable", "prepMinutes", "stock", "pool", "showLeft", "bakes",
      "tiers", "days", "tags", "sell", "hidden", "prep"], { groups: GROUPS, variantAdds: ADDS, qty: QTY, dates: DATES })),
    pools: list(fields(["name", "stock", "showLeft"])),
    order: fields(["leadMinutes", "slotMinutes", "perSlot", "baseMinutes", "perItemMinutes", "perAheadMinutes", "minCents", "maxCents", "maxQty", "holdMinutes", "aheadDays",
      "firstNumber"], { hours: WEEK }),
    tax: fields(["percent", "on"]),
    tips: fields(["percents", "goesTo"]),
    booking: fields(["slotMinutes", "leadMinutes", "horizonDays", "holdMinutes", "moveHours", "moves", "travelMinutes", "contact", "maxUpcoming"]),
    policy: POLICY,
    gift: fields(["amountsCents", "minCents", "maxCents", "services", "expiresDays"], { designs: list(fields(["name"])) }),
    packs: list(fields(["name", "priceCents", "serviceId", "count", "expiresDays", "asCode"])),
    plans: list(fields(["name", "priceCents", "interval", "serviceId", "perPeriod", "perDay", "asCode", "includes"])),
    codes: list(fields(["percent", "cents", "on", "minCents", "until", "once"]), "code"),
    deals: list(fields(["name", "percent", "cents", "on", "days", "from", "to"], { bundle: fields(["group", "items", "count", "cents"]) })),
    passes: fields(["selfRefund", "prefix"]),
    queue: fields(["perItemMinutes", "sample"], { lanes: list(fields(["name"])) }),
    visitFields: list(FORM_FIELD),
    forms: list(fields(["name", "version", "sign"], { fields: list(FORM_FIELD) })),
    preferences: list(fields(["label"])),
    alerts: fields(["email", "on"]),
    console: fields(["accent", "ink", "ground", "mark"])
  });

  // What the shop is, not what it offers. API.md names the first seven. The rest would break the site's own wiring.
  const LOCKED = ["id", "demo", "preview", "demoPin", "live", "tz", "currency", "trade", "sample", "seed", "links", "index"];
  const UNSAFE = ["__proto__", "prototype", "constructor", "toString", "valueOf", "hasOwnProperty"];

  /* The key a list goes by: ids, and for discount codes the code itself. */
  function keyOf(node, entry) {
    return isObject(entry) ? entry[node.list] : undefined;
  }

  function entryIn(node, entries, key) {
    return (Array.isArray(entries) ? entries : []).find((entry) => keyOf(node, entry) === key);
  }

  function refusePath(path, why) {
    Ops.stop("bad_request", why, String(path).replace(/[^\w.-]/g, "").slice(0, 80));
  }

  /* "services.cut.priceCents" -> ["services", "cut", "priceCents"], checked name by name.
     config is the shop as it is now: an entry has to be in it. */
  function readPath(path, config) {
    const parts = String(path).split(".");
    if (parts.length > 8 || parts.some((part) => !/^[A-Za-z0-9_-]{1,60}$/.test(part) || UNSAFE.includes(part))) refusePath(path, "There is no setting by that name.");
    if (LOCKED.includes(parts[0])) refusePath(path, "\"" + parts[0] + "\" can not be changed here. It belongs in shop.js.");
    let node = TREE;
    let value = config;
    parts.forEach((part, i) => {
      const isLast = i === parts.length - 1;
      if (node.leaf) refusePath(path, "There is no setting by that name.");
      if (node.list) {
        value = entryIn(node, value, part);
        if (!value) refusePath(path, "There is nothing called " + part + " in " + parts[i - 1] + ".");
        if (isLast) refusePath(path, "Change the fields of " + part + " one by one.");
        node = node.of;
        return;
      }
      if (node.map) {
        if (!node.map.test(part)) refusePath(path, "There is no setting by that name.");
        node = node.of;
      } else {
        // The key of an entry is what bookings, orders and codes point at.
        if (part === "id" || part === "code") refusePath(path, "The id of something can not be changed. Add a new one and remove the old one.");
        const known = own(node.fields, part);
        // A field a site added for itself may be changed where it is, not made up.
        if (!known && !(i > 0 && isObject(value) && own(value, part))) refusePath(path, "There is no setting by that name.");
        node = known ? node.fields[part] : leaf;
      }
      value = isObject(value) && own(value, part) ? value[part] : undefined;
    });
    if (node.list && parts.length === 1) refusePath(path, "Add to or remove from " + parts[0] + " one at a time.");
    return parts;
  }

  /* Names inside a value that replaces a whole group of fields, for the same reason as above. */
  function checkNames(node, value, was, path) {
    if (node.leaf || value === null || value === undefined) return;
    if (node.list) {
      if (!Array.isArray(value)) return; // normalize has the words for this
      value.forEach((entry) => checkNames(node.of, entry, entryIn(node, was, keyOf(node, entry)), path, node.list));
      return;
    }
    if (!isObject(value)) return;
    for (const key of Object.keys(value)) {
      const known = node.map ? node.map.test(key) : own(node.fields, key) || key === "id" || key === "code";
      if (UNSAFE.includes(key) || (!known && !(isObject(was) && own(was, key)))) refusePath(path + "." + key, "There is no setting called " + key.replace(/[^\w-]/g, "").slice(0, 40) + ".");
      const next = node.map ? node.of : own(node.fields, key) ? node.fields[key] : leaf;
      checkNames(next, value[key], isObject(was) ? was[key] : undefined, path + "." + key);
    }
  }

  function nodeAt(parts) {
    let node = TREE;
    for (const part of parts) {
      if (node.list || node.map) node = node.of;
      else node = own(node.fields, part) ? node.fields[part] : leaf;
      if (node.leaf) return node;
    }
    return node;
  }

  /* The value at a path, or undefined. */
  function readAt(config, parts) {
    let node = TREE;
    let value = config;
    for (const part of parts) {
      if (value === null || value === undefined) return undefined;
      if (node.list) value = entryIn(node, value, part);
      else value = own(value, part) ? value[part] : undefined;
      node = nextNode(node, part);
    }
    return value;
  }

  function nextNode(node, part) {
    if (node.leaf) return leaf;
    if (node.list || node.map) return node.of;
    return own(node.fields, part) ? node.fields[part] : leaf;
  }

  /* Puts a value at a path, in place. False when the thing it belongs to is not there. */
  function writeAt(target, parts, value) {
    let node = TREE;
    let at = target;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const part = parts[i];
      let next;
      if (node.list) {
        next = entryIn(node, at, part);
        if (!next) return false;
      } else {
        next = own(at, part) ? at[part] : undefined;
        // A group of fields that shop.js left out is started here. A list is not: there would be nothing in it.
        if (next === undefined || next === null || typeof next !== "object") {
          if (nextNode(node, part).list) return false;
          next = {};
          at[part] = next;
        }
      }
      node = nextNode(node, part);
      at = next;
    }
    if (node.list) return false;
    at[parts[parts.length - 1]] = copy(value);
    return true;
  }

  /* ---------- shop.js and the changes, laid over each other ---------- */

  // The shop.js a config was made from, and the stored changes that did not fit it any more.
  const origins = new WeakMap();

  function readChanges(row) {
    const stored = row && isObject(row.config) ? row.config : {};
    return {
      set: isObject(stored.set) ? copy(stored.set) : {},
      add: isObject(stored.add) ? copy(stored.add) : {},
      remove: isObject(stored.remove) ? copy(stored.remove) : {}
    };
  }

  /* One change at a time, in the order they are laid: what is removed, what is added, what is set. */
  function stepsOf(changes) {
    const steps = [];
    for (const name of Object.keys(changes.remove)) for (const key of changes.remove[name]) steps.push({ kind: "remove", list: name, key, path: name + "." + key });
    for (const name of Object.keys(changes.add)) {
      for (const entry of changes.add[name]) steps.push({ kind: "add", list: name, entry, path: name + "." + keyOf(TREE.fields[name] || {}, entry) });
    }
    for (const path of Object.keys(changes.set)) steps.push({ kind: "set", path, value: changes.set[path] });
    return steps;
  }

  function layStep(shop, step) {
    if (step.kind === "set") return writeAt(shop, step.path.split("."), step.value);
    const node = own(TREE.fields, step.list) ? TREE.fields[step.list] : null;
    if (!node || !node.list) return false;
    const entries = Array.isArray(shop[step.list]) ? shop[step.list] : [];
    if (step.kind === "remove") {
      if (!entryIn(node, entries, step.key)) return false;
      shop[step.list] = entries.filter((entry) => keyOf(node, entry) !== step.key);
      return true;
    }
    if (entryIn(node, entries, keyOf(node, step.entry))) return false;
    shop[step.list] = entries.concat([copy(step.entry)]);
    return true;
  }

  /* shop.js without the parts normalize adds, so that a normalized shop can be laid over too. */
  function rawShop(shop) {
    const raw = copy(shop);
    delete raw.index;
    return raw;
  }

  function lay(shop, changes) {
    const raw = rawShop(shop);
    const ignored = [];
    const used = stepsOf(changes).filter((step) => {
      const fits = layStep(raw, step);
      if (!fits) ignored.push(step.path);
      return fits;
    });
    return { raw, ignored, used };
  }

  /* The shop as it is now. See the top of this file. */
  function configFrom(shop, row) {
    if (!isObject(shop)) throw new Error("CoreOps.configFrom: needs the shop from shop.js");
    const changes = readChanges(row);
    const all = lay(shop, changes);
    let config = null;
    let ignored = all.ignored;
    if (!all.used.length) {
      config = engine().normalize(shop); // a mistake in shop.js itself has to be seen
    } else {
      try {
        config = engine().normalize(all.raw);
      } catch (err) {
        // shop.js moved on and one of the changes no longer goes with it. Keep every change that still does.
        config = engine().normalize(shop);
        let raw = rawShop(shop);
        for (const step of all.used) {
          const next = copy(raw);
          layStep(next, step);
          try {
            config = engine().normalize(next);
            raw = next;
          } catch (misfit) {
            ignored = ignored.concat([step.path]);
          }
        }
      }
    }
    origins.set(config, { shop, ignored });
    return config;
  }

  /* The shop.js behind this context. A context made without configFrom has only its config to go by. */
  function shopBehind(ctx) {
    const origin = origins.get(ctx.config);
    return origin ? origin.shop : ctx.config;
  }

  /* ---------- reading ---------- */

  /* What the owner may see of the shop: everything but the way in. */
  function ownerConfig(config) {
    const out = copy(config);
    for (const name of ["index", "demoPin", "live"]) delete out[name];
    return out;
  }

  /* The settings, and for every change what shop.js said first. */
  function catalogView(shop, row, config) {
    const changes = readChanges(row);
    const first = engine().normalize(rawShop(shop));
    const origin = origins.get(config);
    const added = [];
    for (const name of Object.keys(changes.add)) for (const entry of changes.add[name]) added.push({ list: name, id: keyOf(TREE.fields[name] || {}, entry) || null });
    const removed = [];
    for (const name of Object.keys(changes.remove)) {
      for (const key of changes.remove[name]) removed.push({ list: name, id: key, first: copy(entryIn(TREE.fields[name] || {}, shop[name], key)) || null });
    }
    return {
      config: ownerConfig(config),
      changes: Object.keys(changes.set).map((path) => {
        const parts = path.split(".");
        const now = readAt(config, parts);
        const before = readAt(first, parts);
        return { path, value: now === undefined ? null : copy(now), first: before === undefined ? null : copy(before) };
      }),
      added, removed,
      ignored: origin ? origin.ignored.slice() : [],
      locked: LOCKED.filter((name) => name !== "index")
    };
  }

  async function catalogGet(ctx) {
    const row = await ctx.store.get("shops", ctx.shopId);
    const shop = shopBehind(ctx);
    return catalogView(shop, row, configFrom(shop, row));
  }

  /* ---------- saving ---------- */

  /* Everything a removal could pull out from under someone. Each check gives [how many, what they are]. */
  const USES = {
    services: async function (tx, id, coming) {
      return [
        [coming.filter((booking) => (booking.lines || []).some((line) => line.id === id)).length, "coming booking", "coming bookings"],
        [await holders(tx, { service_id: id }), "unused voucher, pack or plan", "unused vouchers, packs or plans"],
        [(await tx.find("waits", { status: { in: ["waiting", "told"] } })).filter((wait) => (wait.lines || []).some((line) => line.id === id)).length,
          "person on the waiting list", "people on the waiting list"]
      ];
    },
    options: async function (tx, id, coming, orders) {
      return [[coming.concat(orders).filter((row) => (row.lines || []).some((line) => (line.options || []).some((option) => (isObject(option) ? option.id : option) === id))).length,
        "coming booking or order", "coming bookings or orders"]];
    },
    variants: async function (tx, id, coming, orders) {
      return [[coming.concat(orders).filter((row) => (row.lines || []).some((line) => usesVariant(line.variants, id))).length, "coming booking or order", "coming bookings or orders"]];
    },
    resources: async function (tx, id, coming) {
      return [[coming.filter((booking) => booking.resource_id === id).length, "coming booking", "coming bookings"]];
    },
    zones: async function (tx, id, coming) {
      return [[coming.filter((booking) => booking.zone === id).length, "coming booking", "coming bookings"]];
    },
    items: async function (tx, id, coming, orders) {
      const codes = (await tx.find("vouchers", { status: { in: ["active", "frozen"] }, kind: "code" })).filter((row) => row.item && row.item.id === id && row.uses_left > 0);
      return [
        [orders.filter((order) => (order.lines || []).some((line) => line.id === id)).length, "open order", "open orders"],
        [codes.length, "unused prepaid code", "unused prepaid codes"]
      ];
    },
    plans: async function (tx, id) {
      const members = await tx.find("memberships", { status: { in: ["incomplete", "active", "past_due", "stopping"] } });
      return [[members.filter((row) => row.plan_id === id || row.next_plan_id === id).length, "member", "members"]];
    },
    packs: async function (tx, id) {
      const open = await tx.find("purchases", { kind: "pack", status: "pending" });
      return [[open.filter((row) => row.detail && row.detail.packId === id).length, "unfinished purchase", "unfinished purchases"]];
    },
    forms: async function (tx, id, coming, orders, config) {
      const asked = new Set(config.services.filter((service) => (service.forms || []).includes(id)).map((service) => service.id));
      return [[coming.filter((booking) => (booking.lines || []).some((line) => asked.has(line.id))).length, "coming booking", "coming bookings"]];
    }
  };

  function usesVariant(variants, id) {
    if (Array.isArray(variants)) return variants.some((variant) => variant.id === id);
    return isObject(variants) && own(variants, id);
  }

  /* People who have paid for something and not used it yet. */
  async function holders(tx, where) {
    const vouchers = await tx.find("vouchers", Object.assign({ status: { in: ["active", "frozen"] } }, where));
    const left = new Map();
    for (const row of await tx.find("credits", where)) left.set(row.client_id, (left.get(row.client_id) || 0) + row.delta);
    return vouchers.filter((row) => row.uses_left === null || row.uses_left > 0).length + Array.from(left.values()).filter((count) => count > 0).length;
  }

  async function checkUnused(tx, removals, config, now) {
    if (!removals.length) return;
    const coming = await tx.find("bookings", { status: { in: COMING }, end_at: { gt: now } });
    const orders = await tx.find("orders", { status: { in: OPEN_ORDERS } });
    for (const { list: name, key, entry } of removals) {
      if (!own(USES, name)) continue;
      const found = (await USES[name](tx, key, coming, orders, config)).filter((row) => row[0] > 0);
      if (!found.length) continue;
      const words = found.map((row) => plural(row[0], row[1], row[2])).join(" and ");
      const canHide = nodeAt([name, key]).fields && own(nodeAt([name, key]).fields, "hidden");
      Ops.stop("conflict", (entry.name || key) + " can not be removed: " + words + (sum(found, (row) => row[0]) === 1 ? " uses it." : " use it.") +
        (canHide ? " Hide it instead, and it is no longer offered." : ""), "remove." + name, { uses: sum(found, (row) => row[0]) });
    }
  }

  /* One new value. What was set before above it or below it is folded in, so no two stored paths overlap. */
  function recordSet(changes, parts, value) {
    const path = parts.join(".");
    const node = own(TREE.fields, parts[0]) ? TREE.fields[parts[0]] : leaf;
    const added = node.list ? entryIn(node, changes.add[parts[0]], parts[1]) : null;
    if (added) {
      // It is the owner's own entry: shop.js never said anything about it, so the entry itself changes.
      writeAt({ [parts[0]]: changes.add[parts[0]] }, parts, value);
      return;
    }
    const above = Object.keys(changes.set).find((known) => path.startsWith(known + "."));
    if (above) {
      const shell = {};
      const rest = parts.slice(above.split(".").length);
      let at = isObject(changes.set[above]) || Array.isArray(changes.set[above]) ? changes.set[above] : {};
      shell.value = at;
      let walk = nodeAt(above.split("."));
      rest.slice(0, -1).forEach((part) => {
        const next = walk.list ? entryIn(walk, at, part) : isObject(at[part]) ? at[part] : (at[part] = {});
        if (!next) refusePath(path, "There is nothing called " + part + " there.");
        walk = nextNode(walk, part);
        at = next;
      });
      at[rest[rest.length - 1]] = copy(value);
      changes.set[above] = shell.value;
      return;
    }
    for (const known of Object.keys(changes.set)) if (known.startsWith(path + ".")) delete changes.set[known];
    changes.set[path] = copy(value);
  }

  function listNode(name, field) {
    const node = own(TREE.fields, name) ? TREE.fields[name] : null;
    if (!node || !node.list) refusePath(field + "." + name, "There is no list called " + String(name).replace(/[^\w-]/g, "").slice(0, 40) + ".");
    return node;
  }

  function recordAdd(changes, shop, config, name, entries) {
    const node = listNode(name, "add");
    if (!Array.isArray(entries)) refusePath("add." + name, "Give a list of what to add.");
    for (const entry of entries) {
      const key = keyOf(node, entry);
      if (!isObject(entry) || typeof key !== "string" || !key || UNSAFE.includes(key)) refusePath("add." + name, "Everything that is added needs an id of its own.");
      if (node.list === "code" && !/^[A-Za-z0-9-]{2,40}$/.test(key)) refusePath("add." + name, "A discount code is letters and numbers, without spaces.");
      const gone = (changes.remove[name] || []).includes(key);
      const already = !gone && (entryIn(node, config[name], key) || entryIn(node, shop[name], key) || entryIn(node, changes.add[name], key));
      if (already) Ops.stop("conflict", "There is already one called " + key + ". Use another id.", "add." + name);
      const first = entryIn(node, shop[name], key);
      if (gone && first && same(copy(first), entry)) {
        // Exactly what shop.js says: putting it back is no change at all.
        changes.remove[name] = changes.remove[name].filter((other) => other !== key);
        continue;
      }
      checkNames(node.of, entry, sampleEntry(shop[name]), "add." + name);
      changes.add[name] = (changes.add[name] || []).concat([copy(entry)]);
    }
  }

  /* All field names the entries of a list have in shop.js: a site may have fields of its own. */
  function sampleEntry(entries) {
    return Object.assign({}, ...(Array.isArray(entries) ? entries : []));
  }

  function recordRemove(changes, shop, config, name, keys) {
    const node = listNode(name, "remove");
    if (!Array.isArray(keys)) refusePath("remove." + name, "Give a list of ids to remove.");
    return keys.map((key) => {
      const entry = typeof key === "string" ? entryIn(node, config[name], key) : null;
      if (!entry) Ops.stop("not_found", "There is nothing called " + String(key).replace(/[^\w-]/g, "").slice(0, 40) + " in " + name + ".", "remove." + name);
      changes.add[name] = (changes.add[name] || []).filter((added) => keyOf(node, added) !== key);
      for (const path of Object.keys(changes.set)) if (path.startsWith(name + "." + key + ".")) delete changes.set[path];
      if (entryIn(node, shop[name], key)) changes.remove[name] = (changes.remove[name] || []).filter((other) => other !== key).concat([key]);
      return { list: name, key, entry };
    });
  }

  /* A value set back to what shop.js says is no change, and shop.js speaks for it again. */
  function dropUnchanged(changes, shop) {
    const first = engine().normalize(rawShop(shop));
    const now = engine().normalize(lay(shop, changes).raw);
    for (const path of Object.keys(changes.set)) {
      const parts = path.split(".");
      const before = readAt(first, parts);
      if (before !== undefined && same(before, readAt(now, parts))) delete changes.set[path];
    }
    for (const part of ["add", "remove"]) {
      for (const name of Object.keys(changes[part])) if (!changes[part][name].length) delete changes[part][name];
    }
  }

  const LABELS = {
    priceCents: "price", minutes: "length in minutes", addCents: "extra price", addMinutes: "extra time", depositPercent: "deposit", depositCents: "deposit", holdCents: "hold",
    holdPerGuestCents: "hold per guest", cancelHours: "hours to cancel free", lateFee: "late fee", noShow: "missed visit fee", perGuestCents: "amount per guest", minCents: "smallest amount",
    maxCents: "largest amount", amountsCents: "amounts", cents: "amount", percent: "percent", percents: "percents", expiresDays: "days until it ends", perSlot: "orders at one time",
    leadMinutes: "notice in minutes", slotMinutes: "minutes between start times", horizonDays: "days ahead", serviceId: "service", hoursOn: "hours for one day", stock: "count"
  };
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  /* "services[2].priceCents" -> { field: "services.cut.priceCents", words: "Haircut, price" } */
  function ownPath(path, shop) {
    const parts = path.replace(/\["([^"]+)"\]/g, ".$1").replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
    const words = [];
    let node = TREE;
    let value = shop;
    parts.forEach((part, i) => {
      const entry = node.list && Array.isArray(value) ? value[Number(part)] : null;
      if (entry && keyOf(node, entry)) {
        parts[i] = String(keyOf(node, entry));
        words.splice(0, words.length, entry.name || entry.label || parts[i]);
        value = entry;
      } else {
        const inWeek = /^hours$/.test(parts[i - 1] || "") && WEEKDAY.test(part);
        if (/^\d+$/.test(part) && !inWeek) return; // a place in a list of ids or numbers says nothing
        words.push(inWeek ? "on " + WEEKDAYS[Number(part)] : LABELS[part] || part.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());
        value = isObject(value) && own(value, part) ? value[part] : undefined;
      }
      node = nextNode(node, part);
    });
    const text = words.join(", ").replace(/, on (\w+day)/, " on $1");
    return { field: parts.join("."), words: text.charAt(0).toUpperCase() + text.slice(1) };
  }

  /* "must be at least gift.minCents" -> "must be at least the smallest amount" */
  function plainTail(text) {
    return text.replace(/\b(?:\w+\.)?(\w+)\b/g, (word, name) => (own(LABELS, name) && /[A-Z]/.test(name) ? "the " + LABELS[name] : word));
  }

  /* normalize speaks of shop.js, field names and positions in a list. The owner never saw any of them. */
  function ownWords(err, shop) {
    const text = String(err.message || err).replace(/^shop\.js: /, "").replace(/ \(got [^)]*\)/, "").replace(/ in shop\.js/g, " there");
    const found = /^([A-Za-z][\w-]*(?:\[[^\]]+\]|\.[\w-]+)*)([ :].*)$/.exec(text);
    if (!found) return { message: text.charAt(0).toUpperCase() + text.slice(1) + ".", field: null };
    const path = ownPath(found[1], shop);
    return { message: path.words + ":" + plainTail(found[2].replace(/^:/, "")) + ".", field: path.field };
  }

  function buildShop(shop, changes) {
    const laid = lay(shop, changes);
    try {
      return engine().normalize(laid.raw);
    } catch (err) {
      const words = ownWords(err, laid.raw);
      return Ops.stop("bad_request", words.message, words.field);
    }
  }

  const PRICE_NAME = /(^|\.)(priceCents|tiers|addCents|percent|depositPercent|depositCents|holdCents|holdPerGuestCents|cents|perGuestCents|lateFee|noShow|policy|cancelHours|tax)(\.|$)/;
  const TIME_NAME = /^(hours|hoursOn|closed|resources\.[^.]+\.(hours|off|zoneDays))(\.|$)/;

  /* How many coming bookings the new hours no longer cover. They stay as they are: the owner decides. */
  function leftOutside(ctx, config, bookings) {
    const loose = Object.assign({}, config, { booking: Object.assign({}, config.booking, { leadMinutes: 0, horizonDays: 3660 }) });
    return bookings.filter((booking) => {
      if (booking.mode === "day" || booking.start_at <= ctx.now()) return false;
      const placed = engine().place(loose, {
        kind: "booking", lines: booking.lines, partySize: booking.party_size, zone: booking.zone, slot: { start: booking.start_at, resourceId: booking.resource_id }
      }, { reservations: [] }, ctx.now());
      const reason = placed.ok ? null : placed.error && placed.error.reason ? placed.error.reason : placed.code || (placed.error && placed.error.code);
      return ["closed", "not_that_day"].includes(reason);
    }).length;
  }

  // Old values for the audit row. A long text is named, not kept: that table can never be cleaned.
  function shortValue(value) {
    if (value === undefined) return null;
    return JSON.stringify(value).length > 1000 ? "(long)" : copy(value);
  }

  function isYesOrNo(answers) {
    return isObject(answers) && Object.values(answers).every((value) => typeof value === "boolean");
  }

  async function catalogSave(ctx, args) {
    const sets = args.set || {};
    const adds = args.add || {};
    const removes = args.remove || {};
    for (const [name, value] of [["set", sets], ["add", adds], ["remove", removes]]) if (!isObject(value)) refusePath(name, "Give the changes by name.");
    if (!Object.keys(sets).length && !Object.keys(adds).length && !Object.keys(removes).length) refusePath("set", "There is nothing to save.");
    const shop = shopBehind(ctx);
    const saved = await ctx.store.tx(async (tx) => {
      await tx.lock("catalog");
      const row = await tx.get("shops", ctx.shopId);
      const before = configFrom(shop, row);
      const changes = readChanges(row);
      const removals = [];
      for (const name of Object.keys(removes)) removals.push(...recordRemove(changes, shop, before, name, removes[name]));
      for (const name of Object.keys(adds)) recordAdd(changes, shop, before, name, adds[name]);
      const middle = lay(shop, changes).raw;
      const log = [];
      for (const path of Object.keys(sets)) {
        const parts = readPath(path, middle);
        checkNames(nodeAt(parts), sets[path], readAt(middle, parts), path);
        if (parts[0] === "confirm" && !isYesOrNo(parts.length === 1 ? sets[path] : { one: sets[path] })) refusePath(path, "Say yes or no.");
        log.push({ path, was: shortValue(readAt(before, parts)), now: shortValue(sets[path]) });
        recordSet(changes, parts, sets[path]);
      }
      await checkUnused(tx, removals, before, ctx.now());
      const config = buildShop(shop, changes);
      dropUnchanged(changes, shop);
      if (row) await tx.update("shops", ctx.shopId, { config: changes });
      else await tx.insert("shops", { id: ctx.shopId, config: changes });
      await Ops.audit(ctx, tx, "catalog.changed", null, {
        set: log,
        added: Object.keys(adds).flatMap((name) => adds[name].map((entry) => name + "." + keyOf(TREE.fields[name], entry))),
        removed: removals.map((item) => item.list + "." + item.key)
      });
      const paths = Object.keys(sets);
      const outside = paths.some((path) => TIME_NAME.test(path)) ? leftOutside(ctx, config, await tx.find("bookings", { status: { in: COMING }, start_at: { gt: ctx.now() } })) : 0;
      return { row: { config: changes }, outside, prices: paths.some((path) => PRICE_NAME.test(path)) };
    });
    const notes = [];
    if (saved.prices) notes.push("New prices and terms are for new bookings and orders. What is already booked keeps the price and the terms the customer agreed to.");
    if (saved.outside) {
      notes.push(plural(saved.outside, "coming booking is", "coming bookings are") + " outside the new hours. " +
        (saved.outside === 1 ? "It stays" : "They stay") + " as booked until you move or cancel " + (saved.outside === 1 ? "it." : "them."));
    }
    return Object.assign(catalogView(shop, saved.row, configFrom(shop, saved.row)), { message: ["Saved."].concat(notes).join(" "), outside: saved.outside });
  }

  /* ====================================================================
     Refunds and fees
     ==================================================================== */

  /* A button pressed twice must refund once, and a refunds row has no place for
     the key the page sent. So the key is kept for two days as a row in `rate`
     (the sweep clears those): window_start is when the first press came, and
     count is a number made from the arguments, negative while the refund is
     being made and positive when it is done. */
  const STUCK = 2 * MINUTE;

  async function claimRefund(ctx, args) {
    if (!args.idem) return null;
    const id = "idem:refund:" + (await ctx.hash(args.idem));
    const said = [].concat(args.stillOwed === true ? "owed" : args.stillOwed === false ? "not_owed" : [], args.byHand === true ? "by_hand" : []);
    const mark = parseInt((await ctx.hash([args.paymentId, args.amountCents || "all"].concat(said).join("|"))).slice(0, 7), 16) + 1;
    return ctx.store.tx(async (tx) => {
      await tx.lock(id);
      const row = await tx.get("rate", id);
      if (!row) {
        await tx.insert("rate", { id, window_start: ctx.now(), count: -mark });
        return { id, mark, first: true };
      }
      if (Math.abs(row.count) !== mark) Ops.stop("conflict", "This was already sent with different details. Please reload the page and start again.", "idem");
      // One that the payment service had and that came back later was made too. Only a press of its own sends the money again.
      const since = await tx.find("refunds", { payment_id: args.paymentId, created_at: { gte: row.window_start }, by_staff: { ne: null } }, { order: "created_at" });
      const made = since.find((one) => one.status !== "failed" || one.refund_ref);
      if (made) return { id, mark, first: false, refund: made };
      if (row.count < 0 && ctx.now() - row.window_start < STUCK) Ops.stop("conflict", "This refund is being made right now. Look again in a minute.");
      // The first press never got as far as a refund, so this one counts as the first.
      await tx.update("rate", id, { window_start: ctx.now(), count: -mark });
      return { id, mark, first: true };
    });
  }

  /* story: where it stands beside its status (Ops.pay.stories). returned: it was sent and came back, or never went out. */
  function refundView(row, story) {
    if (!row) return null;
    return {
      id: row.id, paymentId: row.payment_id, amountCents: row.amount_cents, status: row.status, reason: row.reason, byStaff: row.by_staff, createdAt: row.created_at,
      byHand: story.byHand, waiting: story.waiting, returned: story.cameBack
    };
  }

  function leftOf(payment) {
    return Math.max(0, payment.captured_cents - payment.refunded_cents);
  }

  const SOLD_WORDS = { gift: "gift card", pack: "pack", code: "prepaid code" };

  /* Why this payment can not be refunded, before anything is touched. */
  function checkRefundable(ctx, payment, asked) {
    if (!payment) Ops.stop("not_found", "There is no payment with that number.");
    if (payment.status === "authorized") Ops.stop("not_allowed", "This is a hold, and nothing was taken. Release the hold instead.");
    if (payment.status !== "succeeded" || payment.mode === "setup") Ops.stop("not_allowed", "Only a payment that went through can be refunded.");
    if (payment.disputed) Ops.stop("not_allowed", "The customer asked their bank to take this payment back. The bank decides, so a refund here could pay it twice.");
    const left = leftOf(payment);
    if (left <= 0) Ops.stop("not_allowed", "This payment was already refunded in full.");
    if (asked > left) Ops.stop("not_allowed", "Only " + show(ctx, left) + " of this payment is left to refund.", "amountCents");
    return left;
  }

  /* How the money goes back, in one sentence for the person who pressed the button. */
  function howItGoesBack(ctx, payment, refund, story) {
    const cash = show(ctx, refund.amount_cents);
    if (story.byHand) return cash + " is written down as given back by hand." + (CARD_MODES.includes(payment.mode) ? " Nothing was sent to the card." : "");
    if (payment.mode === "cash") return "Give " + cash + " back in cash. It is written down as given back.";
    if (payment.mode === "reader") return cash + " is written down as given back. Refund it on the card reader too, because this can not reach the reader.";
    if (payment.mode === "gift") return cash + " went back on the gift card.";
    if (payment.mode === "credit") return "The visit went back to their pack or plan.";
    return cash + " is on its way back to the card" + (payment.card_last4 ? " ending in " + payment.card_last4 : "") + ". It takes the bank 5 to 10 days.";
  }

  /* The same button once more, days later. What is true now, and not what was true then. */
  function howItEnded(ctx, refund, story, open) {
    const cash = show(ctx, refund.amount_cents);
    const isShort = story.why === "insufficient_funds";
    const what = "This refund of " + cash + (isShort ? " did not go out." : " did not arrive.");
    if (!open) return what + " The money was given back another way since.";
    return what + (isShort ? " Your Stripe balance did not cover it, so the money is still with you." : " The customer's bank sent it back, so the money is with you again.") +
      " Give it back another way, in cash or by hand, or start a new refund.";
  }

  function refundAnswer(ctx, payment, refund, story, extra) {
    const more = extra || {};
    return {
      payment: Ops.view.payment(payment, "staff"),
      refund: refundView(refund, story),
      refundedCents: refund && refund.status !== "failed" ? refund.amount_cents : 0,
      askedCents: more.asked === undefined ? refund.amount_cents : more.asked,
      leftCents: leftOf(payment),
      message: [more.why, more.message || howItGoesBack(ctx, payment, refund, story)].filter(Boolean).join(" ")
    };
  }

  /* What came off a gift card or a pack for refunds that came back, and is still off. A refund that was refused at
     once gave its value back at once, and that is written down (putValueBack). */
  async function valueGone(ctx, payment) {
    const found = (await Ops.pay.returns(ctx.store, [payment])).get(payment.id);
    if (!found) return 0;
    const notes = await findIn(ctx.store, "events", "id", found.refunds.map((one) => "value_back:" + one.refund.id));
    const back = new Map(notes.map((row) => [row.id, Number(row.type.split(":")[1]) || 0]));
    return sum(found.refunds, (one) => Math.max(0, one.cents - (back.get("value_back:" + one.refund.id) || 0)));
  }

  /* A gift card, a pack or prepaid codes: what was used can not be handed back, so the value comes off first. */
  async function takeValueBack(ctx, payment, asked) {
    if (!payment.purchase_id || !SOLD_KINDS.includes(payment.kind) || !Ops.value || !Ops.value.takeBack) return { cents: asked, why: null, taken: 0 };
    const thing = SOLD_WORDS[payment.kind];
    // For money that came back the value is off already. Taking it off again would cost the customer twice.
    const already = Math.min(asked, await valueGone(ctx, payment));
    if (already >= asked) return { cents: asked, why: null, taken: 0 };
    const taken = await ctx.store.tx(async (tx) => {
      const free = await Ops.value.takeBack(ctx, tx, { purchase_id: payment.purchase_id, cents: asked - already });
      if (!(free + already > 0)) Ops.stop("not_allowed", "Everything from this " + thing + " was used, so there is nothing to give back.");
      return free;
    });
    const cents = already + taken;
    if (cents >= asked) return { cents: asked, why: null, taken };
    return { cents, taken, why: "Part of this " + thing + " was used already, so " + show(ctx, cents) + " goes back and not " + show(ctx, asked) + "." };
  }

  async function makeRefund(ctx, args) {
    const payment = await ctx.store.get("payments", args.paymentId);
    const left = checkRefundable(ctx, payment, args.amountCents || 0);
    if (args.expectCents !== undefined && args.expectCents !== null && args.expectCents !== (args.amountCents || left)) {
      Ops.stop("conflict", "The amount changed. " + show(ctx, left) + " is left to refund now.", "expectCents", { cents: left });
    }
    const asked = args.amountCents || left;
    if (args.byHand === true && ["gift", "credit"].includes(payment.mode)) Ops.stop("not_allowed", "This was paid with a gift card or a prepaid visit, so it goes back there and not by hand.", "byHand");
    if (!args.idem) await refuseTwin(ctx, payment, asked);
    const value = await takeValueBack(ctx, payment, asked);
    let done;
    try {
      done = await Ops.pay.refund(ctx, payment.id, value.cents, args.reason || null, { stillOwed: args.stillOwed, asked: true, byHand: args.byHand === true });
    } catch (err) {
      // Refused before a refund was written down, for example because someone else refunded it in between.
      if (value.taken && err && err.coreStop) await putValueBack(ctx, payment, value.taken);
      throw err;
    }
    if (done.refund.status === "failed") {
      if (value.taken) await putValueBack(ctx, payment, value.taken, done.refund);
      Ops.stop("payment_failed", done.message);
    }
    return refundAnswer(ctx, done.payment, done.refund, done.story, { asked, why: value.why, message: done.message });
  }

  /* The payment service said no, so what was taken off the card or the pack goes back on. */
  function putValueBack(ctx, payment, cents, refund) {
    return ctx.store.tx(async (tx) => {
      await Ops.value.putBack(ctx, tx, { purchase_id: payment.purchase_id, cents });
      if (refund) await tx.insert("events", { id: "value_back:" + refund.id, type: "value_back:" + cents });
    });
  }

  /* Without a key from the page, the same amount within half a minute is taken for a second press. */
  async function refuseTwin(ctx, payment, cents) {
    const last = (await ctx.store.find("refunds", { payment_id: payment.id, amount_cents: cents, created_at: { gt: ctx.now() - MINUTE / 2 }, status: { ne: "failed" } }, { limit: 1 }))[0];
    if (last) Ops.stop("conflict", "The same amount was refunded a moment ago. Wait half a minute if you want to refund it again.");
  }

  async function sameAnswer(ctx, args, refund) {
    const payment = await ctx.store.get("payments", args.paymentId);
    const story = (await Ops.pay.stories(ctx.store, [refund])).get(refund.id);
    const found = story.cameBack ? (await Ops.pay.returns(ctx.store, [payment])).get(payment.id) : null;
    const open = !!found && found.refunds.some((one) => one.refund.id === refund.id);
    const message = story.cameBack ? howItEnded(ctx, refund, story, open) : story.waiting ? Ops.pay.SAY.waitsForBalance : null;
    return refundAnswer(ctx, payment, refund, story, { asked: args.amountCents || refund.amount_cents, message });
  }

  async function refundOp(ctx, args) {
    const claim = await claimRefund(ctx, args);
    if (claim && !claim.first) return sameAnswer(ctx, args, claim.refund);
    try {
      const answer = await makeRefund(ctx, args);
      if (claim) await ctx.store.update("rate", claim.id, { count: claim.mark });
      return answer;
    } catch (err) {
      // An expected refusal moved nothing, so the same button may try again. After anything else the row stays, and says so.
      if (claim && err && err.coreStop) await ctx.store.remove("rate", claim.id);
      throw err;
    }
  }

  /* A hold of a visit that was called off, with money that can still be taken. One that is being let go is not. */
  function isHoldAtWork(row) {
    if (row.mode !== "hold" || FEE_KINDS.includes(row.kind)) return false;
    const isFeeOnItsWay = String(row.failure_code || "").startsWith("capture_fee:");
    return row.status === "authorized" ? !row.failure_code || isFeeOnItsWay : row.status === "canceled" && isFeeOnItsWay;
  }

  /* A fee that has a payment row of its own goes through pay.waive. A fee can also be
     something the shop kept: what is left of the deposit or the hold of a booking that
     was cancelled late or missed. That is refunded. */
  async function waiveOp(ctx, args) {
    if (!args.paymentId && !args.bookingId) Ops.stop("bad_request", "Say which fee to let go.", "paymentId");
    const payment = args.paymentId ? await ctx.store.get("payments", args.paymentId) : null;
    if (args.paymentId && !payment) Ops.stop("not_found", "There is no payment with that number.");
    const bookingId = args.bookingId || payment.booking_id;
    const booking = bookingId ? await ctx.store.get("bookings", bookingId) : null;
    if (args.bookingId && !booking) Ops.stop("not_found", "There is no booking with that number.");
    if (payment && args.bookingId && payment.booking_id !== args.bookingId) Ops.stop("bad_request", "That payment is for another booking.", "paymentId");
    const over = booking && ["cancelled", "no_show"].includes(booking.status);
    if (payment && !FEE_KINDS.includes(payment.kind) && !over) Ops.stop("not_allowed", "That payment is not a fee.");
    if (!payment && !over) Ops.stop("not_allowed", "There is no fee on this booking. When you cancel it, choose to cancel without a fee.");

    const rows = !booking || (payment && FEE_KINDS.includes(payment.kind)) ? [payment] : await Ops.pay.forSubject(ctx.store, { booking_id: booking.id });
    // Before anything is touched: half of it let go and the other half charged a moment later helps nobody.
    if (rows.some((row) => FEE_KINDS.includes(row.kind) && row.status === "processing")) Ops.stop("conflict", "This fee is being charged right now. Look again in a minute.");
    let backCents = 0;
    let dropped = 0;
    for (const row of rows) {
      if (isHoldAtWork(row)) {
        // A fee is on its way out of this hold, or nobody has dealt with the hold yet. Either way it is let go of here.
        const done = row.failure_code ? await Ops.pay.waive(ctx, row.id) : { refund: null };
        if (!row.failure_code) await Ops.pay.release(ctx, row.id);
        if (done.refund && done.refund.status !== "failed") backCents += done.refund.amount_cents;
        else dropped += 1;
      } else if (FEE_KINDS.includes(row.kind)) {
        if (["failed", "canceled"].includes(row.status) && row.waived) continue;
        const before = leftOf(row);
        const done = await Ops.pay.waive(ctx, row.id);
        if (done.refund && done.refund.status !== "failed") backCents += done.refund.amount_cents;
        else if (before > 0) Ops.stop("payment_failed", "The payment service did not accept this refund. Nothing was sent back.");
        else if (!row.waived) dropped += 1;
      } else if (row.status === "succeeded" && leftOf(row) > 0) {
        const done = await Ops.pay.refund(ctx, row.id, leftOf(row), "fee_waived");
        if (done.refund.status === "failed") Ops.stop("payment_failed", done.message);
        backCents += done.refund.amount_cents;
      }
    }
    if (booking && !booking.fee_done) {
      const marked = await ctx.store.update("bookings", booking.id, { fee_done: true }, { fee_done: false });
      if (marked) dropped += 1;
    }
    const message = backCents ? show(ctx, backCents) + " is on its way back. No other fee will be charged for this visit."
      : dropped ? "The fee is let go. It will not be charged." : "This fee was already let go.";
    return {
      refundedCents: backCents, message,
      payment: payment ? Ops.view.payment(await ctx.store.get("payments", payment.id), "staff") : null,
      bookingId: booking ? booking.id : null
    };
  }

  /* ====================================================================
     Money
     ==================================================================== */

  const PARTS = ["sales", "tax", "tips", "fees", "sold"];
  const METHODS = [["card", "Card"], ["cash", "Cash"], ["reader", "Card reader"], ["gift", "Gift card"], ["credit", "Pack or prepaid"], ["hand", "Given back by hand"]];
  const CARD_MODES = ["pay", "saved", "hold"];

  function nothing() {
    return { sales: 0, tax: 0, tips: 0, fees: 0, sold: 0 };
  }

  function allOf(parts) {
    return PARTS.reduce((total, name) => total + parts[name], 0);
  }

  function minus(a, b) {
    const out = nothing();
    for (const name of PARTS) out[name] = a[name] - b[name];
    return out;
  }

  /* The share of `whole` that goes with the first `part` of `total`. Asking for growing parts and
     taking the differences never loses or gains a cent. */
  function shareOf(whole, part, total) {
    if (total <= 0) return part > 0 ? whole : 0;
    return Math.round((whole * Math.min(Math.max(part, 0), total)) / total);
  }

  /* Whole cents over weights. The parts always add up to the amount. */
  function spread(cents, weights) {
    const total = sum(weights, (weight) => weight);
    let seen = 0;
    let given = 0;
    return weights.map((weight, i) => {
      seen += weight;
      const upTo = total > 0 ? shareOf(cents, seen, total) : i === 0 ? cents : given;
      const part = upTo - given;
      given = upTo;
      return part;
    });
  }

  function extrasOf(row) {
    return sum(row.extras || [], (extra) => (extra.cents || 0) * (extra.qty || 1));
  }

  /* All the tax on a bill. Tax on what was added at the chair is a row among the extras. */
  function taxOf(row) {
    if (!row) return 0;
    return ((row.quote && row.quote.taxCents) || 0) + sum((row.extras || []).filter(isTaxRow), (extra) => extra.cents || 0);
  }

  function isTaxRow(extra) {
    return extra.kind === "tax";
  }

  /* What a booking, order or purchase costs without its tip and without what a pack or a plan covers. */
  function billOf(row) {
    const quote = (row && row.quote) || {};
    return Math.max(0, (quote.totalCents || 0) - (quote.tipCents || 0) - (quote.creditCents || 0) + (row ? extrasOf(row) : 0));
  }

  /* It did not leave from the card's account, so it does not count there either: Card has to match Stripe. */
  const isByHand = (refund) => String(refund.refund_ref || "").startsWith("by_hand:");

  function subjectKey(row) {
    return row.booking_id || row.order_id || row.purchase_id || null;
  }

  function isFeePayment(payment, subject) {
    if (FEE_KINDS.includes(payment.kind)) return true;
    // A hold is only ever taken from after a cancellation or a missed visit as the fee.
    return payment.mode === "hold" && !!subject && ["cancelled", "no_show"].includes(subject.status);
  }

  /* One amount that came in, taken apart. before: what had been paid toward the same bill until then. */
  function takeApart(cents, tipCents, kind, subject, before) {
    const parts = nothing();
    if (kind === "tip") return Object.assign(parts, { tips: cents });
    if (kind === "fee") return Object.assign(parts, { fees: cents });
    parts.tips = Math.min(tipCents || 0, cents);
    const visit = cents - parts.tips;
    const tax = taxOf(subject);
    const bill = billOf(subject);
    if (tax > 0) parts.tax = Math.min(visit, shareOf(tax, before + visit, bill) - shareOf(tax, before, bill));
    parts[SOLD_KINDS.includes(kind) ? "sold" : "sales"] = visit - parts.tax;
    return parts;
  }

  /* What a refund takes back: the visit and its tax first, the tip last. */
  function takeBackFrom(parts, before, cents) {
    const visit = allOf(parts) - parts.tips;
    const upTo = (gone) => {
      const out = nothing();
      const fromVisit = Math.min(gone, visit);
      out.tax = shareOf(parts.tax, fromVisit, visit);
      out.fees = shareOf(parts.fees, fromVisit, visit);
      out.sold = shareOf(parts.sold, fromVisit, visit);
      out.sales = fromVisit - out.tax - out.fees - out.sold;
      out.tips = gone - fromVisit;
      return out;
    };
    return minus(upTo(before + cents), upTo(before));
  }

  function groupBy(rows, key) {
    const out = new Map();
    for (const row of rows) {
      const at = key(row);
      if (at === null || at === undefined) continue;
      if (out.has(at)) out.get(at).push(row);
      else out.set(at, [row]);
    }
    return out;
  }

  /* ---------- what gift cards, packs and prepaid codes are worth, use by use ---------- */

  /* What a change of a voucher means for the books. Everything not named here (issued, a new period, taken off before
     a refund, voided, corrected) is neither a sale nor a refund. ops-extras.js lists all the reasons. */
  const USED = ["used", "redeemed"];
  // A rain check gives the same wash once more: the one that went wrong counts no longer, the next one does.
  const RETURNED = ["returned", "redeem_returned", "raincheck"];

  /* What the customer paid for a purchase, without tax and tip. */
  function priceOf(purchase) {
    const quote = (purchase && purchase.quote) || {};
    return Math.max(0, (quote.totalCents || 0) - (quote.taxCents || 0) - (quote.tipCents || 0));
  }

  /* Visits or washes that were bought together. Each is worth its share of the price, and the last cent is not lost. */
  function makeLot(price, uses) {
    return { price, count: uses, gone: 0 };
  }

  /* Takes uses off a lot (or puts them back, when negative) and says what they were worth. */
  function useLot(lot, uses) {
    const from = lot.gone;
    lot.gone = Math.min(lot.count, Math.max(0, from + uses));
    return shareOf(lot.price, lot.gone, lot.count) - shareOf(lot.price, from, lot.count);
  }

  function lotLeft(lot) {
    return { uses: lot.count - lot.gone, cents: lot.price - shareOf(lot.price, lot.gone, lot.count) };
  }

  function inOrder(rows) {
    return rows.slice().sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1));
  }

  /* The visits of every pack, in the order they were used: { uses: [{ row, cents, count }], lots: [{ lot, row }] }.
     Every row of a pack names its purchase. What a plan brings each month is left out: its bill was the sale. */
  function packUses(credits, purchases) {
    const uses = [];
    const lots = [];
    for (const rows of groupBy(credits.filter((row) => !row.membership_id), (row) => row.purchase_id || "free:" + row.client_id + ":" + row.service_id + ":" + row.expires_at).values()) {
      const purchase = purchases.get(rows[0].purchase_id);
      const lot = makeLot(purchase ? priceOf(purchase) : 0, sum(rows.filter((row) => row.reason === "pack"), (row) => row.delta));
      // Visits the owner gave away have no price. They count as owed, at nothing.
      if (!lot.count) lot.count = sum(rows.filter((row) => row.delta > 0 && !row.booking_id), (row) => row.delta);
      for (const row of inOrder(rows)) {
        if (row.reason === "pack" || (!purchase && row.delta > 0 && !row.booking_id)) continue;
        const cents = useLot(lot, -row.delta);
        if (row.booking_id && row.delta !== 0) uses.push({ row, cents, count: Math.abs(row.delta) });
      }
      lots.push({ lot, row: rows[0] });
    }
    return { uses, lots };
  }

  /* The same for one voucher that counts uses. moves: all of its rows. Gives the worth of each move by its id. */
  function voucherUses(voucher, purchase, moves) {
    const issued = sum(moves.filter((row) => row.reason === "issued"), (row) => row.delta_uses);
    const total = (purchase && purchase.quote && purchase.quote.totalCents) || 0;
    const paid = (voucher.item && voucher.item.paidCents) || 0;
    // paidCents is this voucher's part of everything that was paid, so a tip in it comes off here.
    const lot = makeLot(purchase && voucher.kind !== "pass" ? shareOf(priceOf(purchase), paid, total) : 0, issued);
    const worth = new Map();
    for (const row of inOrder(moves)) if (row.reason !== "issued" && row.delta_uses) worth.set(row.id, useLot(lot, -row.delta_uses));
    return { lot, worth };
  }

  /* ---------- the ledger ---------- */

  /* Every amount that came in or went back in a stretch of time, taken apart:
     { at, back, method, parts, subject, table, count, sample }. All of the report is added up from this list. */
  async function ledger(ctx, start, end) {
    const store = ctx.store;
    const within = { gte: start, lt: end };
    const [settled, refunds, moves] = await Promise.all([
      // A hold that was taken settled at that moment, so it is found by the same day as the rest.
      store.find("payments", { status: "succeeded", settled_at: within, mode: { in: ["pay", "saved", "hold", "cash", "reader"] } }),
      store.find("refunds", { status: { ne: "failed" }, created_at: within }),
      store.find("voucher_moves", { created_at: within })
    ]);
    const known = new Map(settled.map((row) => [row.id, row]));
    const others = await findIn(store, "payments", "id", refunds.map((row) => row.payment_id).filter((id) => !known.has(id)));
    // Value that goes back on a gift card has a move of its own, and is counted there.
    const refunded = others.filter((row) => !["gift", "credit"].includes(row.mode));
    const taken = settled.concat(refunded);

    const credits = await store.find("credits");
    const inRange = (row) => row.created_at >= start && row.created_at < end;
    const creditIds = credits.filter((row) => row.booking_id && inRange(row)).map((row) => row.booking_id);
    const [bookings, orders, purchases] = await Promise.all([
      mapOf(store, "bookings", taken.concat(moves).map((row) => row.booking_id).concat(creditIds)),
      mapOf(store, "orders", taken.concat(moves).map((row) => row.order_id)),
      mapOf(store, "purchases", taken.concat(moves, credits.filter((row) => row.delta > 0)).map((row) => row.purchase_id))
    ]);
    const subjectOf = (row) => bookings.get(row.booking_id) || orders.get(row.order_id) || purchases.get(row.purchase_id) || null;

    // Earlier refunds of the same payment are only read for the rows that need them.
    const partly = taken.filter((row) => row.refunded_cents > 0).map((row) => row.id);
    const allRefunds = groupBy(await findIn(store, "refunds", "payment_id", partly, { status: { ne: "failed" } }), (row) => row.payment_id);

    const splits = await splitPayments(ctx, taken, moves, subjectOf);
    const out = [];
    const add = (row, more) => out.push(Object.assign({ booking: bookings.get(row.booking_id) || null, order: orders.get(row.order_id) || null, purchase: purchases.get(row.purchase_id) || null }, more));
    const methodOf = (payment) => (CARD_MODES.includes(payment.mode) ? "card" : payment.mode);

    for (const payment of settled) {
      if (payment.captured_cents > 0) add(payment, { at: payment.settled_at, back: false, method: methodOf(payment), parts: splits.get(payment.id), sample: payment.sample });
    }
    const byId = new Map(taken.map((row) => [row.id, row]));
    for (const refund of refunds) {
      const payment = byId.get(refund.payment_id);
      if (!payment) continue;
      const earlier = sum((allRefunds.get(payment.id) || []).filter((row) => row.created_at < refund.created_at || (row.created_at === refund.created_at && row.id < refund.id)), (row) => row.amount_cents);
      add(payment, { at: refund.created_at, back: true, method: isByHand(refund) && CARD_MODES.includes(payment.mode) ? "hand" : methodOf(payment), parts: takeBackFrom(splits.get(payment.id), earlier, refund.amount_cents), sample: payment.sample });
    }
    await addValueUsed(ctx, { moves, credits, purchases, subjectOf, inRange, splits, add });
    return out;
  }

  /* How much of each payment is tax. When a bill is paid in one go that is plain. When it was paid in parts,
     the parts before it matter, so they are read as well. */
  async function splitPayments(ctx, payments, moves, subjectOf) {
    const store = ctx.store;
    const out = new Map();
    const partial = new Map();
    const kindOf = (payment) => (isFeePayment(payment, subjectOf(payment)) ? "fee" : payment.kind);
    for (const payment of payments) {
      const subject = subjectOf(payment);
      const tax = taxOf(subject);
      const kind = kindOf(payment);
      if (tax > 0 && kind !== "fee" && kind !== "tip" && payment.captured_cents - payment.tip_cents < billOf(subject)) partial.set(subject.id, subject);
      else out.set(payment.id, takeApart(payment.captured_cents, payment.tip_cents, kind, subject, 0));
    }
    // A gift card may have paid the tax too, or the tip.
    for (const move of moves) {
      const subject = USED.includes(move.reason) && (move.booking_id || move.order_id) ? subjectOf(move) : null;
      if (subject) partial.set(subject.id, subject);
    }
    if (!partial.size) return out;
    const ids = Array.from(partial.keys());
    const siblings = [];
    for (const key of ["booking_id", "order_id", "purchase_id"]) {
      for (const row of await findIn(store, "payments", key, ids, { status: "succeeded" })) siblings.push(row);
    }
    const uses = [];
    for (const key of ["booking_id", "order_id"]) for (const row of await findIn(store, "voucher_moves", key, ids, { reason: { in: USED } })) uses.push(row);
    const steps = siblings.filter((row) => !["gift", "credit", "setup"].includes(row.mode) && row.captured_cents > 0)
      .map((row) => ({ id: row.id, key: subjectKey(row), when: row.settled_at, cents: row.captured_cents, tip: row.tip_cents, kind: isFeePayment(row, partial.get(subjectKey(row))) ? "fee" : row.kind }))
      .concat(uses.map((row) => ({ id: row.id, key: subjectKey(row), when: row.created_at, cents: -row.delta_cents, tip: null, kind: "gift use" })));
    for (const [id, group] of groupBy(steps, (step) => step.key)) {
      const subject = partial.get(id);
      const bill = billOf(subject);
      let before = 0;
      for (const step of group.sort((a, b) => a.when - b.when || (a.id < b.id ? -1 : 1))) {
        // A gift card pays the bill first. Only what is above it can be the tip.
        const tip = step.tip === null ? Math.min(((subject.quote || {}).tipCents) || 0, Math.max(0, step.cents - Math.max(0, bill - before))) : step.tip;
        out.set(step.id, takeApart(step.cents, tip, step.kind, subject, before));
        if (step.kind !== "fee" && step.kind !== "tip") before += step.cents - Math.min(tip, step.cents);
      }
    }
    return out;
  }

  /* Gift cards, prepaid codes and packs on the day they are used: this is when they become a sale. */
  async function addValueUsed(ctx, found) {
    const { credits, purchases, subjectOf, inRange, splits, add } = found;
    const moves = found.moves.filter((row) => USED.includes(row.reason) || RETURNED.includes(row.reason));
    const touched = await mapOf(ctx.store, "vouchers", moves.map((row) => row.voucher_id));
    const loose = moves.filter((row) => row.delta_uses !== 0);
    const worth = await worthOf(ctx, loose.map((row) => touched.get(row.voucher_id)).filter(Boolean), purchases);
    for (const move of moves) {
      const voucher = touched.get(move.voucher_id) || null;
      const base = { voucher, count: Math.max(1, Math.abs(move.delta_uses)), at: move.created_at, method: "gift", sample: !!(voucher && voucher.sample) };
      const cents = Math.abs(move.delta_cents);
      if (cents) {
        const subject = subjectOf(move);
        const isSold = !!move.purchase_id && !!subject && SOLD_KINDS.includes(subject.kind);
        const parts = splits.get(move.id) || (subject && !isSold ? visitParts(cents, subject) : Object.assign(nothing(), isSold ? { sold: cents } : { sales: cents }));
        add(move, Object.assign(base, { back: RETURNED.includes(move.reason), parts }));
      } else if (worth.get(move.id)) {
        // A use with no bill: a wash that was scanned. It is worth what was paid for it.
        const value = worth.get(move.id);
        add(move, Object.assign(base, { back: value < 0, method: voucher.kind === "service" ? "gift" : "credit", parts: Object.assign(nothing(), { sales: Math.abs(value) }) }));
      }
    }
    for (const use of packUses(credits, purchases).uses) {
      if (!inRange(use.row) || !use.cents) continue;
      add(use.row, { at: use.row.created_at, back: use.cents < 0, method: "credit", parts: Object.assign(nothing(), { sales: Math.abs(use.cents) }), serviceId: use.row.service_id, count: use.count });
    }
  }

  /* What each single use of these vouchers was worth, by the id of its move. */
  async function worthOf(ctx, vouchers, purchases) {
    const out = new Map();
    if (!vouchers.length) return out;
    const history = groupBy(await findIn(ctx.store, "voucher_moves", "voucher_id", vouchers.map((row) => row.id)), (row) => row.voucher_id);
    await addMissing(ctx, purchases, vouchers);
    for (const voucher of new Set(vouchers)) {
      for (const [id, cents] of voucherUses(voucher, purchases.get(voucher.purchase_id), history.get(voucher.id) || []).worth) out.set(id, cents);
    }
    return out;
  }

  async function addMissing(ctx, purchases, rows) {
    for (const row of (await mapOf(ctx.store, "purchases", rows.map((one) => one.purchase_id).filter((id) => !purchases.has(id)))).values()) purchases.set(row.id, row);
  }

  /* An amount toward a bill, with its share of the tax. */
  function visitParts(cents, subject) {
    const tax = taxOf(subject);
    const bill = billOf(subject);
    const out = nothing();
    out.tax = tax > 0 ? Math.min(cents, shareOf(tax, cents, bill)) : 0;
    out.sales = cents - out.tax;
    return out;
  }

  /* ---------- the report ---------- */

  const TOTAL_NAMES = { sales: "salesCents", tax: "taxCents", tips: "tipsCents", fees: "feesCents", sold: "soldCents" };

  function emptyRow(first) {
    return Object.assign({}, first, { salesCents: 0, taxCents: 0, tipsCents: 0, feesCents: 0, soldCents: 0, refundsCents: 0, netCents: 0 });
  }

  /* Every row of every breakdown is filled by this one function, which is why they add up. */
  function count(row, entry) {
    const cents = allOf(entry.parts);
    if (entry.back) {
      row.refundsCents += cents;
      row.netCents -= entry.parts.sales + entry.parts.fees;
      return;
    }
    for (const name of PARTS) row[TOTAL_NAMES[name]] += entry.parts[name];
    row.netCents += entry.parts.sales + entry.parts.fees;
  }

  function nameIn(config, listName, id) {
    const found = (config[listName] || []).find((entry) => entry.id === id);
    return found ? found.name : null;
  }

  /* The day and the hour of a moment in the shop's zone. Asking the time zone for every payment is the slow part of a
     long report, so it is asked once a day. Only the two days a year with 23 or 25 hours are asked by the hour. */
  function clockOf(range, tz) {
    const time = engine().time;
    const days = [];
    for (let date = range.from; date <= range.to; date = time.addDays(date, 1)) days.push({ date, start: time.toMs(date, 0, tz) });
    days.push({ date: null, start: range.end });
    return function (ms) {
      let i = Math.min(days.length - 2, Math.max(0, Math.floor((ms - range.start) / DAY)));
      while (i > 0 && ms < days[i].start) i -= 1;
      while (i < days.length - 2 && ms >= days[i + 1].start) i += 1;
      const isPlain = days[i + 1].start - days[i].start === DAY;
      const hour = isPlain ? Math.floor((ms - days[i].start) / HOUR) : Math.floor(time.parts(ms, tz).minutes / 60);
      return { date: days[i].date, hour };
    };
  }

  /* What was sold, line by line: [{ key, id, name, kind, weight, qty }]. */
  function linesOf(config, entry) {
    const row = entry.booking || entry.order;
    if (entry.parts.sold > 0 || (entry.purchase && !row)) {
      const purchase = entry.purchase;
      if (!purchase && entry.voucher) return [voucherLine(config, entry.voucher)];
      const kind = purchase ? purchase.kind : "gift";
      const lines = (purchase && purchase.quote && purchase.quote.lines) || [];
      const first = lines[0] || {};
      return [{ id: first.id || kind, name: first.name || { gift: "Gift card", pack: "Pack", code: "Prepaid code", plan: "Plan" }[kind] || "Other", kind, weight: 1, qty: lines.length ? sum(lines, (line) => line.qty || 1) : 1 }];
    }
    if (entry.serviceId) return [{ id: entry.serviceId, name: nameIn(config, "services", entry.serviceId) || entry.serviceId, kind: "service", weight: 1, qty: entry.count }];
    if (!row) return [entry.voucher ? voucherLine(config, entry.voucher, entry.count) : { id: "other", name: "Other", kind: "other", weight: 1, qty: 1 }];
    const kind = entry.order ? "item" : "service";
    const lines = ((row.quote && row.quote.lines) || []).map((line) => ({ id: line.id, name: line.name, kind, weight: line.totalCents || 0, qty: line.qty || 1 }));
    for (const extra of (row.extras || []).filter((one) => !isTaxRow(one))) lines.push({ id: extra.item_id || "extra", name: extra.name, kind: "extra", weight: Math.max(0, (extra.cents || 0) * (extra.qty || 1)), qty: extra.qty || 1 });
    return lines.length ? lines : [{ id: "other", name: "Other", kind: "other", weight: 1, qty: 1 }];
  }

  function voucherLine(config, voucher, qty) {
    const item = voucher.item || (voucher.service_id ? { id: voucher.service_id } : null);
    if (!item) return { id: "gift-used", name: "Paid with a gift card", kind: "other", weight: 1, qty: qty || 1 };
    const isItem = !!nameIn(config, "items", item.id);
    return { id: item.id, name: nameIn(config, isItem ? "items" : "services", item.id) || item.name || item.id, kind: isItem ? "item" : "service", weight: 1, qty: qty || 1 };
  }

  /* cents = sales, fees and what was sold ahead, without tax and tip. A customer who pays in two parts bought one thing. */
  function addLines(config, table, entry, counted) {
    const row = entry.booking || entry.order || entry.purchase;
    const put = (line, cents) => {
      const key = line.kind + "|" + line.id;
      if (!table.has(key)) table.set(key, { id: line.id, name: line.name, kind: line.kind, qty: 0, cents: 0, refundsCents: 0 });
      table.get(key)[entry.back ? "refundsCents" : "cents"] += cents;
      return table.get(key);
    };
    if (entry.parts.fees > 0) put({ id: "fees", name: "Late cancellations and missed visits", kind: "fee" }, entry.parts.fees);
    const cents = entry.parts.sales + entry.parts.sold;
    if (cents <= 0) return;
    const lines = linesOf(config, entry);
    const isNew = !entry.back && (!row || !counted.has(row.id));
    if (row && !entry.back) counted.add(row.id);
    spread(cents, lines.map((line) => line.weight)).forEach((part, i) => {
      const line = put(lines[i], part);
      if (isNew) line.qty += lines[i].qty;
    });
  }

  /* What is owed to customers right now: money on gift cards, and visits that are paid for. */
  async function owedNow(ctx) {
    const store = ctx.store;
    const now = ctx.now();
    const alive = (row) => !row.expires_at || row.expires_at > now;
    const vouchers = (await store.find("vouchers", { status: "active" })).filter(alive);
    const credits = await store.find("credits");
    const purchases = await mapOf(store, "purchases", vouchers.concat(credits.filter((row) => row.delta > 0)).map((row) => row.purchase_id));
    const byService = new Map();
    const owe = (id, name, uses, cents) => {
      if (uses <= 0) return;
      const row = byService.get(id) || { id, name, count: 0, cents: 0 };
      row.count += uses;
      row.cents += cents;
      byService.set(id, row);
    };
    const counting = vouchers.filter((row) => row.uses_left > 0 && row.kind !== "pass");
    const history = groupBy(await findIn(store, "voucher_moves", "voucher_id", counting.map((row) => row.id)), (row) => row.voucher_id);
    let giftCents = sum(vouchers, (row) => row.balance_cents);
    for (const voucher of counting) {
      const left = lotLeft(voucherUses(voucher, purchases.get(voucher.purchase_id), history.get(voucher.id) || []).lot);
      const line = voucherLine(ctx.config, voucher);
      if (voucher.kind === "service") giftCents += left.cents;
      else owe(line.id, line.name, voucher.uses_left, left.cents);
    }
    for (const { lot, row } of packUses(credits, purchases).lots) {
      if (!alive(row)) continue;
      const left = lotLeft(lot);
      owe(row.service_id, nameIn(ctx.config, "services", row.service_id) || row.service_id, left.uses, left.cents);
    }
    const rows = Array.from(byService.values()).sort((a, b) => b.cents - a.cents);
    return { giftCents, credits: { count: sum(rows, (row) => row.count), cents: sum(rows, (row) => row.cents), byService: rows } };
  }

  /* Money that is here for visits that have not happened yet. */
  async function depositsHeld(ctx) {
    const coming = (await ctx.store.find("bookings", { status: { in: COMING } })).map((row) => row.id);
    const payments = await findIn(ctx.store, "payments", "booking_id", coming, { status: "succeeded", mode: { in: ["pay", "saved", "cash", "reader"] } });
    return sum(payments, leftOf);
  }

  function byDate(from, to) {
    const days = new Map();
    for (let date = from; date <= to; date = engine().time.addDays(date, 1)) days.set(date, emptyRow({ date }));
    return days;
  }

  async function moneyOp(ctx, args) {
    const range = rangeOf(ctx, args, 30);
    const entries = await ledger(ctx, range.start, range.end);
    const config = ctx.config;
    const clock = clockOf(range, config.tz);
    const total = emptyRow();
    const back = nothing();
    const days = byDate(range.from, range.to);
    const hours = Array.from({ length: 24 }, (none, hour) => emptyRow({ hour }));
    const methods = new Map(METHODS.map((pair) => [pair[0], emptyRow({ method: pair[0], name: pair[1] })]));
    const people = new Map(config.resources.map((one) => [one.id, emptyRow({ id: one.id, name: one.name, visits: 0 })]));
    const lines = new Map();
    const counted = new Set();
    const visits = new Set();
    for (const entry of entries) {
      const at = clock(entry.at);
      const id = (entry.booking && entry.booking.resource_id) || null;
      if (!people.has(id)) people.set(id, emptyRow({ id, name: id === null ? "Orders, gift cards and plans" : id, visits: 0 }));
      const person = people.get(id);
      if (!entry.back && entry.booking && !visits.has(entry.booking.id)) {
        visits.add(entry.booking.id);
        person.visits += 1;
      }
      for (const row of [total, days.get(at.date), hours[at.hour], methods.get(entry.method), person]) count(row, entry);
      if (entry.back) for (const name of PARTS) back[name] += entry.parts[name];
      addLines(config, lines, entry, counted);
    }
    const owed = await owedNow(ctx);
    return Object.assign({ from: range.from, to: range.to }, total, {
      takenCents: total.salesCents + total.taxCents + total.tipsCents + total.feesCents + total.soldCents,
      refunded: { salesCents: back.sales, taxCents: back.tax, tipsCents: back.tips, feesCents: back.fees, soldCents: back.sold },
      depositsHeldCents: await depositsHeld(ctx), giftOwedCents: owed.giftCents, creditsOwed: owed.credits,
      byDay: Array.from(days.values()), byHour: hours,
      byMethod: Array.from(methods.values()).filter((row) => row.salesCents || row.taxCents || row.tipsCents || row.feesCents || row.soldCents || row.refundsCents || row.method === "card"),
      byLine: Array.from(lines.values()).sort((a, b) => b.cents - a.cents || (a.name < b.name ? -1 : 1)),
      byResource: Array.from(people.values()).filter((row) => row.id !== null || row.salesCents || row.soldCents || row.tipsCents || row.refundsCents || row.feesCents || row.taxCents),
      sample: entries.some((entry) => entry.sample)
    });
  }

  /* What the person who is signed in made: their own calendar, and nobody else's. */
  async function mineOp(ctx, args) {
    const staff = ctx.auth.staff;
    if (staff.role === "station") Ops.stop("not_allowed", "Sign in as yourself to see your own visits and tips.");
    const range = rangeOf(ctx, args, 7);
    const resource = ctx.config.resources.find((one) => one.id === staff.resource_id) || null;
    const base = { from: range.from, to: range.to, resourceId: resource ? resource.id : null, name: resource ? resource.name : staff.name };
    if (!resource) {
      return Object.assign(emptyRow(base), { visits: 0, byDay: [], message: "Your sign-in is not linked to a calendar yet. The owner can link it under People." });
    }
    const entries = (await ledger(ctx, range.start, range.end)).filter((entry) => entry.booking && entry.booking.resource_id === resource.id);
    const clock = clockOf(range, ctx.config.tz);
    const total = emptyRow(base);
    const days = byDate(range.from, range.to);
    for (const row of days.values()) row.visits = 0;
    for (const entry of entries) for (const row of [total, days.get(clock(entry.at).date)]) count(row, entry);
    const done = await ctx.store.find("bookings", { resource_id: resource.id, status: "done", start_at: { gte: range.start, lt: range.end } });
    for (const booking of done) days.get(clock(booking.start_at).date).visits += 1;
    return Object.assign(total, { visits: done.length, byDay: Array.from(days.values()), message: null });
  }

  /* ====================================================================
     Lists: payments, messages, who did what
     ==================================================================== */

  const PAYMENT_WORDS = {
    open: "waiting for the customer", processing: "on its way", authorized: "held", succeeded: "paid", failed: "did not go through", canceled: "cancelled"
  };
  const KIND_WORDS = {
    deposit: "Deposit", hold: "Hold", card_setup: "Card saved", prepay: "Paid ahead", balance: "Rest of the visit", fee_late_cancel: "Late cancellation fee",
    fee_no_show: "Missed visit fee", tip: "Tip", order: "Order", gift: "Gift card", pack: "Pack", plan: "Plan", code: "Prepaid code"
  };

  function paymentWords(row) {
    if (row.disputed) return "disputed at the bank";
    if (row.waived) return "let go";
    if (row.refunded_cents > 0) return row.refunded_cents >= row.captured_cents ? "refunded" : "partly refunded";
    if (row.mode === "setup" && row.status === "succeeded") return "saved";
    if (row.mode === "hold" && row.status === "canceled") return "released";
    return PAYMENT_WORDS[row.status] || row.status;
  }

  /* Whose it is, in the words of the console: the name they booked under, and the number on it. */
  async function whoFor(ctx, rows) {
    const [bookings, orders, purchases, clients] = await Promise.all([
      mapOf(ctx.store, "bookings", rows.map((row) => row.booking_id)), mapOf(ctx.store, "orders", rows.map((row) => row.order_id)),
      mapOf(ctx.store, "purchases", rows.map((row) => row.purchase_id)), mapOf(ctx.store, "clients", rows.map((row) => row.client_id))
    ]);
    return function (row) {
      const booking = bookings.get(row.booking_id);
      const order = orders.get(row.order_id);
      const purchase = purchases.get(row.purchase_id);
      const subject = booking || order || purchase || null;
      const client = clients.get(row.client_id || (subject && subject.client_id));
      return {
        who: (client && client.name) || (subject && subject.contact && subject.contact.name) || null,
        ref: booking ? booking.ref : order ? "#" + order.number : null,
        about: subject ? ((subject.quote && subject.quote.lines) || subject.lines || []).map((line) => line.name).filter(Boolean).join(", ") || null : null
      };
    };
  }

  const PAYMENT_FILTERS = "open|processing|authorized|succeeded|failed|canceled|refunded|disputed";

  async function paymentsOp(ctx, args) {
    const range = rangeOf(ctx, args, 30);
    const where = { created_at: { gte: range.start, lt: range.end } };
    if (args.status === "refunded") where.refunded_cents = { gt: 0 };
    else if (args.status === "disputed") where.disputed = true;
    else if (args.status) where.status = args.status;
    const list_ = pageOf(await ctx.store.find("payments", where, { order: "-created_at" }), args.page, PAGE);
    const [who, refunds] = await Promise.all([whoFor(ctx, list_.slice), findIn(ctx.store, "refunds", "payment_id", list_.slice.map((row) => row.id))]);
    const back = groupBy(refunds, (row) => row.payment_id);
    const [stories, returns] = await Promise.all([Ops.pay.stories(ctx.store, refunds), Ops.pay.returns(ctx.store, list_.slice)]);
    return {
      from: range.from, to: range.to, page: list_.page, pages: list_.pages, total: list_.total,
      rows: list_.slice.map((row) => Object.assign(Ops.view.payment(row, "staff"), who(row), {
        what: KIND_WORDS[row.kind] || row.kind, state: paymentWords(row), leftCents: row.status === "succeeded" ? leftOf(row) : 0, sample: row.sample,
        refunds: (back.get(row.id) || []).sort((a, b) => a.created_at - b.created_at).map((one) => refundView(one, stories.get(one.id))),
        // Sent back by the bank and not with the customer yet.
        returnedCents: row.disputed ? 0 : (returns.get(row.id) || { cents: 0 }).cents
      }))
    };
  }

  const MESSAGE_WORDS = { queued: "waiting to be sent", sent: "sent", failed: "could not be sent", dropped: "not sent: it was too late to be useful" };

  function messageWords(row) {
    if (row.status === "held") return row.sample || row.error === "sample" ? "sample, never sent" : "not sent: " + (row.error || "no mail service connected");
    if (row.status === "queued" && row.tries > 0) return "trying again";
    return MESSAGE_WORDS[row.status] || row.status;
  }

  async function messagesOp(ctx, args) {
    const list_ = pageOf(await ctx.store.find("messages", {}, { order: "-created_at" }), args.page, MESSAGE_PAGE);
    const who = await whoFor(ctx, list_.slice);
    const rows = [];
    for (const row of list_.slice) {
      let text = null;
      try {
        text = await Ops.compose(ctx, row, { hidden: true });
      } catch (err) {
        // What it was about is gone, for example a client who was erased. The row itself still says when and to whom.
        text = null;
      }
      const view = Ops.view.message(row, "staff", { text });
      const to = view.to || (text && text.to ? (text.channel === "sms" ? Ops.maskPhone(text.to) : Ops.maskEmail(text.to)) : null);
      rows.push(Object.assign(view, who(row), { to, state: messageWords(row) }));
    }
    return { page: list_.page, pages: list_.pages, total: list_.total, rows };
  }

  /* What an audit row says, in words. An operation that is not named here gets its own name, spelled out. */
  const DID = {
    "admin.refund": "Refunded a payment", "admin.fee.waive": "Let a fee go", "admin.catalog.save": "Changed prices or settings", "catalog.changed": "Changed prices or settings",
    "admin.staff.save": "Changed who may sign in", "admin.station.open": "Opened a station on a device", "admin.demo.reset": "Started the demo again",
    "admin.export": "Exported a list", "admin.booking.new": "Took a booking", "admin.booking.edit": "Corrected a booking", "admin.booking.send": "Sent a booking message again",
    "admin.booking.status": "Changed the status of a booking", "admin.booking.cancel": "Cancelled a booking", "admin.booking.noShow": "Marked a missed visit",
    "admin.booking.move": "Moved a booking", "admin.booking.change": "Changed what is booked", "admin.booking.repeat": "Booked the same visit again",
    "admin.booking.say": "Told a customer something", "admin.block.add": "Blocked time off", "admin.block.remove": "Removed time off", "admin.day.close": "Closed a day",
    "admin.checkout.extra": "Added an extra", "admin.checkout.extra.remove": "Removed an extra", "admin.checkout.pay": "Took a payment", "admin.checkout.release": "Released a hold",
    "admin.client.get": "Opened a client", "admin.client.save": "Changed a client", "admin.client.vehicle.save": "Changed a client's vehicle", "admin.client.note.add": "Added a note",
    "admin.client.note.remove": "Removed a note", "admin.client.photo.add": "Added a photo", "admin.client.photo.remove": "Removed a photo", "admin.client.photo.share": "Changed whether a photo is public",
    "admin.clients.import": "Brought in clients", "admin.client.export": "Exported everything about a client", "admin.client.erase": "Erased a client",
    "admin.visit.save": "Wrote a visit record", "admin.order.new": "Took an order", "admin.order.status": "Changed the status of an order", "admin.order.cancel": "Cancelled an order",
    "admin.order.time": "Changed when an order is ready", "admin.order.number": "Gave out a number", "admin.stock.set": "Changed the stock", "admin.queue.add": "Added someone to the line",
    "admin.queue.step": "Moved the line on", "admin.queue.remove": "Took someone off the line", "admin.queue.pause": "Paused or opened the line", "admin.wait.remove": "Removed someone from the waiting list",
    "admin.voucher.redeem": "Used a gift card or a code", "admin.voucher.issue": "Made a gift card", "admin.voucher.adjust": "Corrected a gift card", "admin.voucher.void": "Cancelled a gift card",
    "admin.voucher.resend": "Sent a gift card again", "admin.voucher.raincheck": "Gave a rain check", "admin.purchase.new": "Sold a pack or a prepaid code", "admin.credit.adjust": "Corrected someone's credits",
    "admin.plan.stop": "Stopped a plan", "admin.plan.cardLink": "Sent a link to change a card", "staff.open": "Signed in", "staff.pin": "Signed in", "staff.out": "Signed out",
    // Written by the operations themselves, with more detail than the row every operation gets.
    "booking.edited": "Corrected a booking", "booking.sent": "Sent a booking message again", "booking.status": "Changed the status of a booking", "booking.told": "Told a customer something",
    "order.cancelled": "Cancelled an order", "order.late": "Told a customer an order is late", "credit.adjusted": "Corrected someone's credits", "plan.stopped": "Stopped a plan",
    "voucher.frozen": "Stopped a gift card because of a dispute", "voucher.raincheck": "Gave a rain check", "account.card.forget": "Removed a saved card",
    "account.plan.change": "Changed a plan", "account.plan.stop": "Stopped a plan"
  };

  const TARGETS = { bk: "bookings", od: "orders", py: "payments", cl: "clients", sf: "staff", pu: "purchases" };

  function didWords(row) {
    if (own(DID, row.action)) return DID[row.action];
    const words = String(row.action).replace(/^admin\./, "").replace(/[._]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  function changeWords(detail) {
    if (!detail) return [];
    const say = (value) => (value === null || value === undefined ? "nothing" : typeof value === "object" ? JSON.stringify(value) : String(value));
    return (Array.isArray(detail.set) ? detail.set : []).map((change) => change.path + ": from " + say(change.was) + " to " + say(change.now))
      .concat((detail.added || []).map((name) => "added " + name), (detail.removed || []).map((name) => "removed " + name));
  }

  /* The name behind each target, where it still has one. */
  async function targetNames(ctx, rows) {
    const names = new Map();
    for (const [prefix, table] of Object.entries(TARGETS)) {
      const ids = rows.map((row) => row.target).filter((id) => id && String(id).startsWith(prefix + "_"));
      for (const row of (await mapOf(ctx.store, table, ids)).values()) {
        names.set(row.id, { bookings: row.ref, orders: row.number ? "#" + row.number : null, payments: KIND_WORDS[row.kind], clients: row.name, staff: row.name, purchases: KIND_WORDS[row.kind] }[table] || null);
      }
    }
    return names;
  }

  async function auditOp(ctx, args) {
    const range = rangeOf(ctx, args, 30);
    const where = { created_at: { gte: range.start, lt: range.end } };
    if (args.staffId) where.staff_id = args.staffId;
    if (args.action) where.action = args.action;
    const list_ = pageOf(await ctx.store.find("audit", where, { order: "-created_at" }), args.page, PAGE);
    const staff = await mapOf(ctx.store, "staff", list_.slice.map((row) => row.staff_id));
    const names = await targetNames(ctx, list_.slice);
    const actors = { client: "The customer", public: "A visitor", system: "The system", staff: "Someone who worked here" };
    return {
      from: range.from, to: range.to, page: list_.page, pages: list_.pages, total: list_.total,
      rows: list_.slice.map((row) => ({
        id: row.id, at: row.created_at, action: row.action, target: row.target, detail: row.detail, staffId: row.staff_id,
        who: staff.has(row.staff_id) ? staff.get(row.staff_id).name : actors[row.actor] || row.actor,
        did: didWords(row) + (row.detail && row.detail.failed ? " (it did not go through)" : ""),
        about: names.get(row.target) || null, changes: changeWords(row.detail)
      })),
      actions: Object.keys(DID).filter((name) => Ops.list().some((op) => op.name === name)).map((name) => ({ action: name, did: DID[name] }))
    };
  }

  /* ====================================================================
     People
     ==================================================================== */

  async function staffOp(ctx) {
    const rows = await ctx.store.find("staff", {}, { order: "created_at" });
    const sessions = groupBy(await findIn(ctx.store, "sessions", "subject_id", rows.map((row) => row.id), { kind: "staff" }), (row) => row.subject_id);
    return {
      rows: rows.map((row) => staffRow(ctx, row, sessions.get(row.id) || [])),
      resources: ctx.config.resources.map((one) => ({ id: one.id, name: one.name }))
    };
  }

  function staffRow(ctx, row, sessions) {
    return Object.assign(Ops.view.staff(row, "staff"), {
      resourceName: nameIn(ctx.config, "resources", row.resource_id),
      seenAt: sessions.reduce((last, session) => Math.max(last, session.seen_at || session.created_at), 0) || null,
      signedIn: sessions.some((session) => session.expires_at > ctx.now()),
      you: !!(ctx.auth.staff && ctx.auth.staff.id === row.id)
    });
  }

  async function staffSaveOp(ctx, args) {
    return ctx.store.tx(async (tx) => {
      await tx.lock("staff");
      const row = args.id ? await tx.get("staff", args.id) : null;
      if (args.id && !row) Ops.stop("not_found", "That person is not on the list any more.", "id");
      const next = staffPatch(ctx, args, row);
      if (next.email && (!row || next.email !== row.email)) {
        const other = (await tx.find("staff", { email: next.email }, { limit: 1 }))[0];
        if (other && other.id !== args.id) Ops.stop("conflict", other.active ? other.name + " already signs in with that email." : other.name + " had that email and is switched off. Switch them on again instead.", "email");
      }
      const leaves = row && row.role === "owner" && row.active && (next.role !== "owner" || !next.active);
      if (leaves) {
        const owners = (await tx.find("staff", { role: "owner", active: true })).filter((one) => one.id !== row.id);
        if (!owners.length) Ops.stop("not_allowed", "There has to be one owner who can sign in. Make someone else an owner first.", "role");
      }
      const saved = row ? await tx.update("staff", row.id, next) : await tx.insert("staff", next);
      let ended = 0;
      // Off means off at once. A new email means the old mailbox must not keep a way in.
      if (row && (!next.active || next.email !== row.email)) ended = await endSessions(ctx, tx, row, next);
      const sessions = await tx.find("sessions", { subject_id: saved.id, kind: "staff" });
      return { staff: staffRow(ctx, saved, sessions), message: staffWords(row, saved) };
    });
  }

  function staffPatch(ctx, args, row) {
    const pick = (name, was) => (args[name] === undefined ? was : args[name]);
    const next = {
      name: pick("name", row ? row.name : null), role: pick("role", row ? row.role : "staff"), active: pick("active", row ? row.active : true),
      resource_id: args.resourceId === undefined ? (row ? row.resource_id : null) : args.resourceId || null,
      email: args.email === undefined ? (row ? row.email : null) : args.email ? String(args.email).trim().toLowerCase() : null
    };
    if (!next.name) Ops.stop("bad_request", "Give their name.", "name");
    if (row && row.role === "station") {
      if (next.role !== "station" || next.email || next.resource_id) Ops.stop("bad_request", "This is a station, not a person. Add the person as someone new.", "role");
    } else if (!next.email) {
      Ops.stop("bad_request", "Give their email. The code to sign in goes there.", "email");
    }
    if (next.resource_id && !ctx.config.resources.some((one) => one.id === next.resource_id)) Ops.stop("bad_request", "There is no calendar by that name.", "resourceId");
    return next;
  }

  async function endSessions(ctx, tx, row, next) {
    const mine = ctx.auth.staff && ctx.auth.staff.id === row.id && ctx.auth.session && next.active ? ctx.auth.session.id : null;
    let ended = 0;
    for (const session of await tx.find("sessions", { subject_id: row.id })) {
      if (session.id === mine) continue; // the owner changing their own email stays signed in here
      await tx.remove("sessions", session.id);
      ended += 1;
    }
    return ended;
  }

  function staffWords(before, after) {
    if (!before) return after.name + " can sign in now with a code sent to their email.";
    if (before.active && !after.active) return after.name + " is switched off and signed out everywhere.";
    if (!before.active && after.active) return after.name + " can sign in again.";
    if (before.email !== after.email) return "Saved. " + after.name + " signs in with the new email from now on.";
    return "Saved.";
  }

  /* A counter tablet or a kitchen screen: a row of its own, so that it can be switched off on its own. */
  const STATION_LIFE = 16 * HOUR;

  async function stationOp(ctx, args) {
    return ctx.store.tx(async (tx) => {
      await tx.lock("staff");
      const known = (await tx.find("staff", { role: "station", name: args.name }, { limit: 1 }))[0];
      const row = !known ? await tx.insert("staff", { name: args.name, role: "station", active: true }) : known.active ? known : await tx.update("staff", known.id, { active: true });
      const session = await Ops.signIn(ctx, tx, "staff", row.id);
      const kept = (await tx.find("sessions", { token_hash: await ctx.hash(session.token) }, { limit: 1 }))[0];
      const expiresAt = ctx.now() + STATION_LIFE;
      // Nobody touches a kitchen screen for hours, so it is not signed out for standing still.
      await tx.update("sessions", kept.id, { expires_at: expiresAt, idle_minutes: STATION_LIFE / MINUTE });
      return { session: { token: session.token, expiresAt }, staff: Ops.view.staff(row, "staff"), message: "This device is now a station. It can take orders and scan codes, and nothing else, for 16 hours." };
    });
  }

  /* ====================================================================
     Lists to take away, what is connected, and starting the demo again
     ==================================================================== */

  /* A cell for a spreadsheet. A text that starts like a formula gets a quote mark in front, or a name someone
     typed into a booking form could run as one when the owner opens the file. */
  function cell(value) {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return String(value);
    const text = String(value).replace(/\r\n?/g, "\n");
    const safe = /^[\s]*[=+\-@\t]/.test(text) ? "'" + text : text;
    return /[",\n]/.test(safe) ? "\"" + safe.replace(/"/g, "\"\"") + "\"" : safe;
  }

  function csv(names, rows) {
    return [names].concat(rows).map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  }

  function lineNames(row) {
    return ((row.quote && row.quote.lines) || row.lines || []).map((line) => ((line.qty || 1) > 1 ? line.qty + " x " : "") + (line.name || line.id)).join("; ");
  }

  const EXPORTS = {
    bookings: async function (ctx, range, at) {
      const rows = await ctx.store.find("bookings", { start_at: { gte: range.start, lt: range.end }, status: { ne: "expired" } }, { order: "start_at" });
      return csv(["Number", "Date", "Time", "Status", "Name", "Email", "Phone", "With", "What", "Party", "Total", "Tip", "Booked on", "Booked through"], rows.map((row) => {
        const start = at(row.start_at);
        const who = row.contact || {};
        const quote = row.quote || {};
        return [row.ref, start.date, start.time, row.status, who.name, who.email, who.phone, nameIn(ctx.config, "resources", row.resource_id), lineNames(row), row.party_size,
          amount((quote.totalCents || 0) + extrasOf(row)), amount(quote.tipCents || 0), at(row.created_at).date, row.source];
      }));
    },
    orders: async function (ctx, range, at) {
      const rows = await ctx.store.find("orders", { created_at: { gte: range.start, lt: range.end }, status: { ne: "expired" } }, { order: "created_at" });
      return csv(["Number", "Date", "Time", "Status", "Name", "Email", "Phone", "What", "Total", "Tax", "Tip"], rows.map((row) => {
        const made = at(row.created_at);
        const who = row.contact || {};
        const quote = row.quote || {};
        return [row.number, made.date, made.time, row.status, who.name, who.email, who.phone, lineNames(row), amount(quote.totalCents || 0), amount(quote.taxCents || 0), amount(quote.tipCents || 0)];
      }));
    },
    payments: async function (ctx, range, at) {
      const rows = await ctx.store.find("payments", { created_at: { gte: range.start, lt: range.end }, status: { in: ["processing", "authorized", "succeeded", "failed"] } }, { order: "created_at" });
      const who = await whoFor(ctx, rows);
      return csv(["Date", "Time", "What", "How", "State", "Name", "Number", "Amount", "Tip in it", "Taken", "Refunded", "Card"], rows.map((row) => {
        const when = at(row.settled_at || row.created_at);
        const about = who(row);
        return [when.date, when.time, KIND_WORDS[row.kind] || row.kind, (METHODS.find((pair) => pair[0] === (CARD_MODES.concat("setup").includes(row.mode) ? "card" : row.mode)) || [])[1],
          paymentWords(row), about.who, about.ref, amount(row.amount_cents), amount(row.tip_cents), amount(row.captured_cents), amount(row.refunded_cents), row.card_last4 ? "ends in " + row.card_last4 : ""];
      }));
    },
    clients: async function (ctx, range, at) {
      // Everyone in the book. A client is not tied to a day, so the dates do not narrow it.
      const rows = await ctx.store.find("clients", { provisional: false }, { order: "name" });
      return csv(["Name", "Email", "Phone", "Tags", "In the book since", "Last visit", "Agreed to reminders"], rows.map((row) => [
        row.name, row.email, row.phone, (row.tags || []).join("; "), at(row.created_at).date, row.last_visit_at ? at(row.last_visit_at).date : "", row.marketing_ok ? "yes" : "no"
      ]));
    }
  };

  /* 12050 -> 120.5. A number, so that a spreadsheet can add it up. */
  function amount(cents) {
    return cents / 100;
  }

  async function exportOp(ctx, args) {
    const range = rangeOf(ctx, args, 30);
    const at = (ms) => {
      const parts = engine().time.parts(ms, ctx.config.tz);
      return { date: parts.date, time: String(Math.floor(parts.minutes / 60)).padStart(2, "0") + ":" + String(parts.minutes % 60).padStart(2, "0") };
    };
    const text = await EXPORTS[args.what](ctx, range, at);
    const days = args.what === "clients" ? engine().time.today(ctx.config.tz, ctx.now()) : range.from + "-to-" + range.to;
    return { what: args.what, from: range.from, to: range.to, name: args.what + "-" + days + ".csv", type: "text/csv", count: text.split("\r\n").length - 2, text };
  }

  const SWEEP_LATE = 15 * MINUTE;

  async function lastMessage(ctx, channel, status) {
    const row = (await ctx.store.find("messages", { channel, status, sample: false }, { order: "-updated_at", limit: 1 }))[0];
    return row || null;
  }

  async function channelStatus(ctx, channel) {
    const [sent, failed, held] = await Promise.all([lastMessage(ctx, channel, "sent"), lastMessage(ctx, channel, "failed"), lastMessage(ctx, channel, "held")]);
    const lastAt = sent ? sent.sent_at || sent.updated_at : null;
    const trouble = [failed, held].filter((row) => row && row.updated_at > (lastAt || 0)).sort((a, b) => b.updated_at - a.updated_at)[0] || null;
    const name = channel === "sms" ? "Texts" : "Email";
    const waiting = (await ctx.store.find("messages", { channel, status: "held", sample: false })).length;
    let state = "waiting";
    let message = name + (channel === "sms" ? " have" : " has") + " not been used yet.";
    if (ctx.demo) [state, message] = ["demo", "This is a preview. Messages are written and never sent."];
    else if (channel === "sms" && !ctx.config.texts) [state, message] = ["off", "Texts are switched off. Everything goes by email."];
    else if (trouble) [state, message] = ["trouble", "The last one was not sent: " + (trouble.error || "no reason given") + "."];
    else if (lastAt) [state, message] = ["ok", name + (channel === "sms" ? " work." : " works.")];
    return { state, lastAt, held: waiting, message };
  }

  /* The payment provider's own events. The same table also keeps other things that may happen only once. */
  async function lastEvent(ctx) {
    const rows = await ctx.store.find("events", {}, { order: "-created_at", limit: 500 });
    const found = rows.find((row) => /^evt_/.test(row.id));
    return found ? found.created_at : null;
  }

  async function statusOp(ctx) {
    const now = ctx.now();
    const face = ctx.gateway && ctx.gateway.public ? await ctx.gateway.public() : {};
    const lastPaid = (await ctx.store.find("payments", { status: "succeeded", mode: { in: ["pay", "saved"] }, sample: false }, { order: "-settled_at", limit: 1 }))[0];
    const swept = await ctx.store.get("counters", "sweeps");
    const sweptAt = swept ? swept.updated_at : null;
    const eventAt = await lastEvent(ctx);
    const mode = ctx.demo ? "demo" : face && face.livemode ? "live" : "test";
    const says = {
      demo: "This is a preview. Nothing is charged.", test: "Test mode. Cards are not charged yet.", live: "Live. Cards are charged and the money goes to the shop's own Stripe account."
    };
    const isLate = !ctx.demo && (sweptAt === null || now - sweptAt > SWEEP_LATE);
    return {
      now,
      payments: { mode, lastAt: lastPaid ? lastPaid.settled_at : null, lastEventAt: eventAt, message: says[mode] + (!ctx.demo && lastPaid && eventAt === null ? " No event has come from Stripe yet, so check the webhook." : "") },
      email: await channelStatus(ctx, "email"),
      texts: await channelStatus(ctx, "sms"),
      // What the shop still has to say yes to before it opens, by the names in shop.js: ["prices", "hours"].
      confirm: Object.keys(ctx.config.confirm || {}).filter((name) => ctx.config.confirm[name] === false),
      sweep: {
        lastAt: sweptAt, late: isLate,
        message: isLate ? (sweptAt === null ? "The regular check has never run. Reminders, holds and messages wait for it." : "The regular check has not run for a while. Reminders, holds and messages wait for it.") : "Runs every few minutes."
      }
    };
  }

  /* So that admin.status can say when the sweep last ran. The row's own time stamp is the answer. */
  Ops.onSweep("owner.mark", 99, async function (ctx) {
    await ctx.store.tx((tx) => tx.next("sweeps"));
    return 0;
  });

  /* Empties the device and fills it again. The person who pressed the button stays signed in. */
  async function resetOp(ctx) {
    if (!ctx.demo) Ops.stop("not_allowed", "Only a preview can be started again.");
    if (!root.CoreSeed) throw new Error("admin.demo.reset: seed.js is not loaded");
    const { staff, session } = ctx.auth;
    await ctx.gateway.reset();
    if (ctx.files && ctx.files.reset) await ctx.files.reset();
    await ctx.store.reset();
    // The owner's changes went with the store, so the shop is what shop.js says again.
    const fresh = Object.assign({}, ctx, { config: configFrom(shopBehind(ctx), null), auth: { kind: "system", client: null, staff: null, session: null } });
    const made = await root.CoreSeed.fill(fresh);
    await ctx.store.tx(async (tx) => {
      const same_ = (await tx.get("staff", staff.id)) || (staff.email ? (await tx.find("staff", { email: staff.email }, { limit: 1 }))[0] : null);
      const row = same_ || (await tx.insert("staff", { id: staff.id, name: staff.name, email: staff.email, role: staff.role, resource_id: staff.resource_id, active: true }));
      if (!session) return;
      await tx.insert("sessions", {
        id: session.id, kind: session.kind, subject_id: row.id, token_hash: session.token_hash, expires_at: session.expires_at,
        seen_at: ctx.now(), idle_minutes: session.idle_minutes || null
      });
    });
    return { reset: true, made: (made && made.made) || null, message: "The preview starts fresh." };
  }

  /* ---------- the operations ---------- */

  const RANGE = { from: "date?", to: "date?" };

  Ops.register({
    "admin.refund": { who: "owner", writes: true, args: { paymentId: "id", amountCents: "cents:1:5000000?", reason: "text:200?", stillOwed: "bool?", byHand: "bool?", expectCents: "cents:0:5000000?", idem: "uuid?" }, run: refundOp },
    "admin.fee.waive": { who: "owner", writes: true, args: { paymentId: "id?", bookingId: "id?" }, run: waiveOp },
    "admin.catalog.get": { who: "owner", args: {}, run: catalogGet },
    "admin.catalog.save": { who: "owner", writes: true, args: { set: "json:50000?", add: "json:50000?", remove: "json:10000?" }, run: catalogSave },
    "admin.money": { who: "owner", args: RANGE, run: moneyOp },
    "admin.money.mine": { who: "staff", args: RANGE, run: mineOp },
    "admin.payments": { who: "owner", args: Object.assign({ status: "enum:" + PAYMENT_FILTERS + "?", page: "int:1:10000?" }, RANGE), run: paymentsOp },
    "admin.messages": { who: "owner", args: { page: "int:1:10000?" }, run: messagesOp },
    "admin.staff": { who: "owner", args: {}, run: staffOp },
    "admin.staff.save": {
      who: "owner", writes: true, run: staffSaveOp,
      args: { id: "id?", email: "email?", name: "name?", role: "enum:owner|staff|station?", resourceId: "id?", active: "bool?" }
    },
    "admin.station.open": { who: "owner", writes: true, args: { name: "name" }, run: stationOp },
    "admin.audit": { who: "owner", args: Object.assign({ staffId: "id?", action: "text:60?", page: "int:1:10000?" }, RANGE), run: auditOp },
    "admin.export": { who: "owner", writes: true, args: Object.assign({ what: "enum:bookings|orders|payments|clients" }, RANGE), run: exportOp },
    "admin.status": { who: "owner", args: {}, run: statusOp },
    "admin.demo.reset": { who: "owner", writes: true, args: {}, run: resetOp }
  });

  Ops.configFrom = configFrom;
})(typeof globalThis !== "undefined" ? globalThis : this);
