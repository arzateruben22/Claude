/* The shop's client book (API.md section 9 "Staff" and "Owner", sections 7 and 12).

   The list with its search, one client's whole file, notes, photos, the record of
   a visit, joining two records, bringing people over from an old system, the
   public gallery, and handing out or erasing everything held on a person.

   How it stays safe

   1. Staff find people by searching, never by paging through the whole book, and
      see no spending figures. The owner sees everything.
   2. A photo is for the staff until somebody shares it. The gallery serves a copy
      under a name of its own, so its address says nothing about the client. Taking
      it back removes that copy.
      A picture a client added to a booking is never shared, because the work in it
      is mostly somebody else's. In the rows it is the one without by_staff.
   3. Changing the email moves the key to the client's account, so it ends their
      sessions and tells the old address.
   4. Erasing refuses while money or a visit is still open, can be run again when
      it stopped half way, and leaves amounts and dates only.

   For the other files: await CoreOps.people.pictures(ctx, bookings) -> null when the
   shop does not ask for pictures, or what clients added to these bookings, a Map of
   booking id -> [{ id, url, caption, width, height }].

   Payments and refunds belong to ops-pay.js. Two things here touch their rows and
   never the money in them: joining two records gives them their new client, and
   erasing blanks the words and card digits on them.

   A client row without a name, an email and a phone is one that was erased or
   joined to another. It stays only so that old rows have something to point at. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  if (!Ops || !Ops.people) throw new Error("ops-clients.js: load ops.js and ops-account.js first");
  const People = Ops.people;

  const DAY = 24 * 60 * 60 * 1000;
  const ROWS_OWNER = 50;
  const ROWS_STAFF = 25;
  const BATCH = 5000;                     // rows read at a time when a sort needs the whole book
  const GALLERY_SHOWN = 60;
  const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
  const MAX_PHOTO_PIXELS = 60 * 1000 * 1000;
  const MAX_TAGS = 20;
  const IMPORT_ROWS = 200;
  const PICTURES_A_DAY = 500;             // from customers, for the whole shop: at most 2.5 GB, whoever it is that sends them

  const FROM_CUSTOMER = ["pay", "saved", "hold", "cash", "reader"];   // money. A gift card or a credit was paid for before

  /* ---------- small helpers ---------- */

  function engine() {
    return root.CoreEngine;
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function isOwner(ctx) {
    return ctx.auth.staff.role === "owner";
  }

  function needOwner(ctx, message) {
    if (!isOwner(ctx)) Ops.stop("not_allowed", message);
  }

  function isBlank(client) {
    return !client.name && !client.email && !client.phone;
  }

  async function clientOf(store, id) {
    const client = await store.get("clients", id);
    if (!client || isBlank(client)) Ops.stop("not_found", "We could not find that client.");
    return client;
  }

  /* A booking being made takes the same locks (Ops.client), so it is either all there already or it starts afterwards.
     A photo being added takes the one with the id, which every client has. */
  async function lockClients(tx, clients) {
    const keys = new Set();
    for (const client of clients) for (const key of [client.id, client.email_lc, client.phone_digits]) if (key) keys.add("client:" + key);
    // Always in the same order, so that two of these never wait for each other.
    for (const key of Array.from(keys).sort()) await tx.lock(key);
  }

  function sum(rows, read) {
    return rows.reduce((total, row) => total + read(row), 0);
  }

  function has(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  /* ---------- the list ---------- */

  /* Everyone who matches the words, by name, email, phone digits or number plate. */
  async function search(ctx, words) {
    const store = ctx.store;
    const real = { provisional: false };
    if (words.length < 2) {
      const all = (await store.find("clients", real)).filter((row) => !isBlank(row));
      const letter = words.toLowerCase();
      return letter ? all.filter((row) => (row.name || "").toLowerCase().startsWith(letter)) : all;
    }
    const parts = words.toLowerCase().split(" ");
    const longest = parts.reduce((best, part) => (part.length > best.length ? part : best), "");
    const digits = /[a-z@]/i.test(words) ? "" : words.replace(/\D/g, "");
    const plate = words.replace(/[^\p{L}\p{N}]/gu, "");
    const asks = [store.find("clients", Object.assign({ email_lc: { has: words } }, real))];
    // "smith john" finds John Smith: the store looks for the longest word, the rest is checked here.
    if (longest.length >= 2) {
      asks.push(store.find("clients", Object.assign({ name: { has: longest } }, real))
        .then((rows) => rows.filter((row) => parts.every((part) => row.name.toLowerCase().includes(part)))));
    }
    if (digits.length >= 2) asks.push(store.find("clients", Object.assign({ phone_digits: { has: digits } }, real)));
    if (plate.length >= 2 && words.length <= 16) asks.push(byPlate(store, Array.from(new Set([words, plate]))));
    const found = new Map();
    for (const rows of await Promise.all(asks)) for (const row of rows) found.set(row.id, row);
    return Array.from(found.values()).filter((row) => !isBlank(row));
  }

  async function byPlate(store, texts) {
    const cars = [].concat(...await Promise.all(texts.map((text) => store.find("vehicles", { plate: { has: text } }))));
    const ids = Array.from(new Set(cars.map((car) => car.client_id).filter(Boolean)));
    return (await People.findIn(store, "clients", "id", ids)).filter((row) => !row.provisional);
  }

  /* Every matching row of a large table, a few thousand at a time, so that a year of bookings is never in memory at once. */
  async function eachRow(store, table, where, fn) {
    let last = null;
    for (;;) {
      const rows = await store.find(table, last === null ? where : Object.assign({ id: { gt: last } }, where), { order: "id", limit: BATCH });
      rows.forEach(fn);
      if (rows.length < BATCH) return;
      last = rows[rows.length - 1].id;
    }
  }

  /* A visit that took place. A shop that forgets to press "done" still has visits. */
  function isVisit(ctx, booking) {
    return booking.status === "done" || (["confirmed", "arrived"].includes(booking.status) && booking.end_at <= ctx.now());
  }

  /* What the customer paid and has not had back. */
  function spentOf(payments) {
    return sum(payments.filter((row) => row.status === "succeeded" && FROM_CUSTOMER.includes(row.mode)), (row) => Math.max(0, row.captured_cents - row.refunded_cents));
  }

  async function totalsBy(ctx, clients, table, where, amountOf) {
    const totals = new Map(clients.map((row) => [row.id, 0]));
    const add = (row) => {
      if (totals.has(row.client_id)) totals.set(row.client_id, totals.get(row.client_id) + amountOf(row));
    };
    // A short list is asked for by name. For the whole book it is quicker to read past everything.
    if (clients.length <= 500) (await People.findIn(ctx.store, table, "client_id", Array.from(totals.keys()), where)).forEach(add);
    else await eachRow(ctx.store, table, where, add);
    return totals;
  }

  // A code or a pass shown at the counter with no bill behind it. A shop with a line takes no bookings: these are its visits.
  const CODES = ["code", "pass"];
  const SCANNED = { reason: "redeemed", booking_id: null, order_id: null };

  /* Who has a code or a pass, and when it was shown: client id -> [ms], oldest first. Nobody without one is in here. */
  async function scansBy(ctx, clients) {
    const known = new Set(clients.map((row) => row.id));
    const times = new Map();
    const ownerOf = new Map();
    const note = (row) => { if (known.has(row.client_id)) { ownerOf.set(row.id, row.client_id); if (!times.has(row.client_id)) times.set(row.client_id, []); } };
    const add = (row) => { if (ownerOf.has(row.voucher_id)) times.get(ownerOf.get(row.voucher_id)).push(row.created_at); };
    if (clients.length <= 500) (await People.findIn(ctx.store, "vouchers", "client_id", Array.from(known), { kind: { in: CODES } })).forEach(note);
    else await eachRow(ctx.store, "vouchers", { kind: { in: CODES } }, note);
    if (ownerOf.size <= 500) (await People.findIn(ctx.store, "voucher_moves", "voucher_id", Array.from(ownerOf.keys()), SCANNED)).forEach(add);
    else await eachRow(ctx.store, "voucher_moves", SCANNED, add);
    for (const own of times.values()) own.sort((a, b) => a - b);
    return times;
  }

  /* The same for the one client whose rows were read already. */
  function scansOf(rows) {
    if (!rows.vouchers.some((row) => CODES.includes(row.kind))) return undefined;
    return rows.voucher_moves.filter((row) => row.reason === SCANNED.reason && !row.booking_id && !row.order_id).map((row) => row.created_at).sort((a, b) => a - b);
  }

  async function sorted(ctx, clients, sort) {
    const collator = new Intl.Collator(ctx.config.locale || "en-US", { sensitivity: "base" });
    const byName = (a, b) => {
      if (!a.name !== !b.name) return a.name ? -1 : 1;
      return collator.compare(a.name || "", b.name || "") || (a.id < b.id ? -1 : 1);
    };
    if (sort === "name") return clients.sort(byName);
    let worth;
    if (sort === "visits") {
      const [visits, orders, scans] = await Promise.all([
        totalsBy(ctx, clients, "bookings", { status: { in: ["done", "confirmed", "arrived"] } }, (row) => (isVisit(ctx, row) ? 1 : 0)),
        totalsBy(ctx, clients, "orders", { status: "picked_up" }, () => 1), scansBy(ctx, clients)
      ]);
      worth = (row) => visits.get(row.id) + orders.get(row.id) + (scans.get(row.id) || []).length;
    } else if (sort === "spend") {
      const spent = await totalsBy(ctx, clients, "payments", { status: "succeeded" }, (row) => spentOf([row]));
      worth = (row) => spent.get(row.id);
    } else {
      worth = (row) => row.last_visit_at || row.created_at;
    }
    return clients.sort((a, b) => worth(b) - worth(a) || byName(a, b));
  }

  async function clientsOp(ctx, args) {
    const owner = isOwner(ctx);
    const words = (args.q || "").replace(/\s+/g, " ").trim();
    const sort = args.sort || "recent";
    if (!owner && words.length < 2) Ops.stop("bad_request", "Type at least 2 letters or digits to search.", "q");
    if (!owner && sort === "spend") Ops.stop("not_allowed", "Only the owner can sort by spending.", "sort");
    const per = owner ? ROWS_OWNER : ROWS_STAFF;
    const all = await sorted(ctx, await search(ctx, words), sort);
    const pages = owner ? Math.max(1, Math.ceil(all.length / per)) : 1;
    const page = owner ? args.page || 1 : 1;
    const shown = all.slice((page - 1) * per, page * per);
    return { rows: await listRows(ctx, shown, owner), total: all.length, page, pages };
  }

  /* The bookings, orders, payments, forms and codes of the people on this page only: six questions, whatever the size of the book. */
  async function listRows(ctx, clients, owner) {
    const ids = clients.map((row) => row.id);
    const [[bookings, orders, payments], scans] = await Promise.all([
      Promise.all(["bookings", "orders", "payments"].map((table) => People.findIn(ctx.store, table, "client_id", ids))), scansBy(ctx, clients)
    ]);
    const coming = bookings.filter((row) => People.isComing(ctx, row) && People.formsFor(ctx.config, row).length);
    const answers = await People.findIn(ctx.store, "form_answers", "booking_id", coming.map((row) => row.id));
    const own = { bookings: People.group(bookings, "client_id"), orders: People.group(orders, "client_id"), payments: People.group(payments, "client_id") };
    const filled = People.group(answers, "booking_id");
    return clients.map((client) => {
      const rows = {
        bookings: own.bookings.get(client.id) || [], orders: own.orders.get(client.id) || [], payments: own.payments.get(client.id) || []
      };
      const visits = rows.bookings.filter((row) => isVisit(ctx, row));
      const next = rows.bookings.filter((row) => People.isComing(ctx, row)).sort((a, b) => a.start_at - b.start_at);
      const unpaid = sum(People.unpaid(ctx, rows), (entry) => entry.cents);
      const out = {
        id: client.id, name: client.name, phone: client.phone, email: client.email, tags: client.tags || [],
        lastVisitAt: lastVisitOf(client, rows, visits, scans.get(client.id)), nextVisitAt: next.length ? next[0].start_at : null,
        visits: visits.length, orders: rows.orders.filter((row) => row.status === "picked_up").length, scans: (scans.get(client.id) || []).length,
        noShows: rows.bookings.filter((row) => row.status === "no_show").length,
        flags: { form: next.some((row) => People.formsLeft(ctx.config, row, filled.get(row.id)).length > 0), unpaid: unpaid > 0 },
        sample: client.sample === true
      };
      return owner ? Object.assign(out, { spentCents: spentOf(rows.payments), unpaidCents: unpaid }) : out;
    });
  }

  /* From the visits, orders and codes themselves. Someone brought over from an old system only has the date that came along.
     scans: undefined for somebody without a code or a pass. */
  function lastVisitOf(client, rows, visits, scans) {
    const times = visits.map((row) => row.start_at)
      .concat(rows.orders.filter((row) => row.status === "picked_up").map((row) => row.done_at || row.pickup_at || row.created_at), scans || []);
    if (times.length) return Math.max(...times);
    return rows.bookings.length || rows.orders.length || scans ? null : client.last_visit_at;
  }

  /* ---------- one client's file ---------- */

  async function staffNames(ctx) {
    return new Map((await ctx.store.find("staff")).map((row) => [row.id, row.name]));
  }

  async function clientGet(ctx, args) {
    const client = await clientOf(ctx.store, args.id);
    const rows = await People.rowsOf(ctx, ctx.store, client.id);
    const [notes, names] = await Promise.all([ctx.store.find("client_notes", { client_id: client.id }, { order: "-created_at" }), staffNames(ctx)]);
    const photos = await staffPhotos(ctx, rows.photos);
    const parts = {
      payments: People.group(rows.payments, "booking_id"), photos: People.group(photos, "bookingId"), answers: People.group(rows.form_answers, "booking_id")
    };
    const byStart = (way) => (a, b) => way * (a.start_at - b.start_at);
    const orderPayments = People.group(rows.payments, "order_id");
    const seen = lastVisitOf(client, rows, rows.bookings.filter((row) => isVisit(ctx, row)), scansOf(rows));
    return {
      client: Object.assign(Ops.view.client(client, "staff"), { lastVisitAt: seen }),
      vehicles: rows.vehicles.map((row) => Ops.view.vehicle(row, "staff")),
      upcoming: rows.bookings.filter((row) => People.isComing(ctx, row)).sort(byStart(1)).map((row) => visitView(ctx, row, parts)),
      visits: rows.bookings.filter((row) => People.isPast(ctx, row)).sort(byStart(-1)).map((row) => visitView(ctx, row, parts)),
      orders: rows.orders.filter((row) => !["pending", "expired"].includes(row.status))
        .map((row) => Ops.view.order(row, "staff", { config: ctx.config, payments: orderPayments.get(row.id) || [] })),
      notes: notes.map((row) => noteView(row, names)).sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      photos,
      payments: paymentViews(ctx, rows),
      // A guest card was saved by someone who was not signed in. It pays for its own booking and nothing else.
      cards: rows.cards.map((row) => Object.assign(Ops.view.card(row, "staff"), { guest: row.guest === true })),
      credits: People.credits(ctx, rows.credits),
      plan: People.planOf(ctx, rows),
      plans: People.plansOf(ctx, rows),
      vouchers: rows.vouchers.map((row) => Ops.view.voucher(row, "staff", { config: ctx.config })),
      forms: rows.form_answers.map((row) => formView(ctx, row)),
      totals: totalsOf(ctx, rows, isOwner(ctx))
    };
  }

  function visitView(ctx, booking, parts) {
    const payments = parts.payments.get(booking.id) || [];
    const answers = parts.answers.get(booking.id) || [];
    return Object.assign(Ops.view.booking(booking, "staff", { config: ctx.config, payments }), {
      held: engine().due(booking, payments).heldCents,
      visit: People.visitFields(ctx.config, booking, true),
      visitToClient: !(booking.visit_data && booking.visit_data._private === true),
      photos: parts.photos.get(booking.id) || [],
      forms: People.formsFor(ctx.config, booking).map((form) => Object.assign({}, form, { done: answers.some((row) => row.form_id === form.id) }))
    });
  }

  function noteView(row, names) {
    return {
      id: row.id, body: row.body, pinned: row.pinned === true, createdAt: row.created_at,
      by: row.by_staff ? { id: row.by_staff, name: (names && names.get(row.by_staff)) || null } : null
    };
  }

  /* Every attempt, also the ones that failed: the shop needs to see those. The words are the ones the client reads. */
  function paymentViews(ctx, rows) {
    const refunds = People.group(rows.refunds, "payment_id");
    const words = new Map(People.receipts(ctx, rows).map((row) => [row.id, row.what]));
    return rows.payments.map((row) => Object.assign(Ops.view.payment(row, "staff"), {
      what: words.get(row.id) || null,
      refunds: (refunds.get(row.id) || []).map((refund) => ({
        id: refund.id, cents: refund.amount_cents, reason: refund.reason, status: refund.status, byStaff: refund.by_staff, createdAt: refund.created_at
      }))
    }));
  }

  /* The answers next to the questions as they are asked now. A question the shop has dropped keeps its id. */
  function formView(ctx, row) {
    const form = has(ctx.config.index.forms, row.form_id) ? ctx.config.index.forms[row.form_id] : null;
    const answers = row.answers || {};
    const label = (id) => ((form && form.fields.find((field) => field.id === id)) || {}).label || id;
    return {
      id: row.id, formId: row.form_id, name: form ? form.name : row.form_id, version: row.version, bookingId: row.booking_id,
      answers: Object.keys(answers).map((id) => ({ id, label: label(id), value: answers[id] })),
      signedName: row.signed_name, signedAt: row.signed_at
    };
  }

  /* What comes up most, or null. entries: [{ id, name }]. */
  function mostOften(entries) {
    const counts = new Map();
    for (const entry of entries) {
      const known = counts.get(entry.id) || { id: entry.id, name: entry.name, times: 0 };
      known.times += 1;
      counts.set(entry.id, known);
    }
    return Array.from(counts.values()).sort((a, b) => b.times - a.times)[0] || null;
  }

  /* Worked out from the rows every time, so it can never disagree with them. */
  function totalsOf(ctx, rows, owner) {
    const visits = rows.bookings.filter((row) => isVisit(ctx, row)).sort((a, b) => a.start_at - b.start_at);
    const orders = rows.orders.filter((row) => row.status === "picked_up");
    const services = [].concat(...visits.map((row) => row.lines || [])).map((line) => ({ id: line.id, name: nameOf(ctx, "services", line.id) }));
    const people = visits.filter((row) => row.resource_id && has(ctx.config.index.resources, row.resource_id))
      .map((row) => ({ id: row.resource_id, name: nameOf(ctx, "resources", row.resource_id) }));
    const scans = scansOf(rows) || [];
    const came = visits.map((row) => row.start_at).concat(scans).sort((a, b) => a - b);
    const first = came.length ? came[0] : null;
    const last = came.length ? came[came.length - 1] : null;
    const spent = spentOf(rows.payments);
    const count = visits.length + orders.length + scans.length;
    return {
      visits: visits.length, orders: orders.length, scans: scans.length,
      noShows: rows.bookings.filter((row) => row.status === "no_show").length,
      cancelled: rows.bookings.filter((row) => row.status === "cancelled").length,
      spentCents: owner ? spent : null, averageCents: owner && count ? Math.round(spent / count) : null,
      unpaidCents: sum(People.unpaid(ctx, rows), (entry) => entry.cents),
      usualService: mostOften(services), usualPerson: mostOften(people),
      everyDays: came.length > 1 ? Math.max(1, Math.round((last - first) / DAY / (came.length - 1))) : null,
      firstVisitAt: first, lastVisitAt: last
    };
  }

  function nameOf(ctx, list, id) {
    return has(ctx.config.index[list], id) ? ctx.config.index[list][id].name || id : id;
  }

  /* ---------- making and changing a client ---------- */

  function cleanTags(tags) {
    const out = [];
    for (const tag of tags) {
      const text = tag.replace(/\s+/g, " ").trim();
      if (text && !out.some((known) => known.toLowerCase() === text.toLowerCase())) out.push(text);
    }
    return out.slice(0, MAX_TAGS);
  }

  /* undefined leaves a field alone, null or an empty text clears it. */
  function clientPatch(ctx, client, args) {
    const patch = People.readMarketing(ctx, client, args.marketingOk, "staff");
    if (args.name !== undefined) patch.name = args.name;
    if (args.phone !== undefined) Object.assign(patch, { phone: args.phone, phone_digits: args.phone ? Ops.phoneDigits(ctx, args.phone) : null });
    if (args.email !== undefined) Object.assign(patch, { email: args.email, email_lc: args.email ? args.email.toLowerCase() : null });
    if (args.address !== undefined) patch.address = People.cleanAddress(args.address);
    if (args.summary !== undefined) patch.summary = args.summary || null;
    if (args.tags !== undefined) patch.tags = cleanTags(args.tags || []);
    if (given(args.prefs)) patch.prefs = People.readPrefs(ctx, args.prefs, client.prefs);
    return patch;
  }

  function needsSomething(client) {
    if (isBlank(client)) Ops.stop("bad_request", "Please give a name, an email address or a phone number.", "name");
  }

  /* Who has this email already. A visitor's unfinished try does not count as a client. */
  async function holderOf(tx, emailLc, exceptId) {
    if (!emailLc) return null;
    await tx.lock("client:" + emailLc);
    const holder = (await tx.find("clients", { email_lc: emailLc }, { limit: 1 }))[0] || null;
    if (!holder || holder.id === exceptId) return null;
    if (!holder.provisional) {
      Ops.stop("conflict", "Another client already has this email address: " + (holder.name || holder.email) + ". The owner can join the two records.", "email", { clientId: holder.id });
    }
    return holder;
  }

  async function clientSave(ctx, args) {
    if (args.mergeId) {
      needOwner(ctx, "Only the owner can join two records.");
      if (!args.id) Ops.stop("bad_request", "Please choose the record to keep.", "id");
      if (args.id === args.mergeId) Ops.stop("bad_request", "Those are the same record.", "mergeId");
    }
    const newId = args.id ? null : await People.rowId(ctx, "cl", args.idem);
    const out = await ctx.store.tx(async (tx) => {
      if (newId) return { client: await makeClient(ctx, tx, newId, args), forget: [] };
      const forget = args.mergeId ? await merge(ctx, tx, args.id, args.mergeId) : [];
      return { client: await changeClient(ctx, tx, args, forget), forget };
    });
    for (const card of out.forget) await forgetCard(ctx, card);
    return { client: Ops.view.client(out.client, "staff"), similar: await similarTo(ctx, out.client) };
  }

  async function makeClient(ctx, tx, id, args) {
    const known = await tx.get("clients", id);
    if (known) {
      if ((known.email_lc || null) !== (args.email ? args.email.toLowerCase() : null) || (known.name || null) !== (args.name || null)) Ops.stop("conflict", null, "idem");
      return known; // the same request, sent twice
    }
    const holder = await holderOf(tx, args.email ? args.email.toLowerCase() : null, null);
    const patch = clientPatch(ctx, holder || {}, args);
    needsSomething(Object.assign({}, holder, patch));
    // They started a booking on the site once and never finished it. Now the shop knows them.
    if (holder) return tx.update("clients", holder.id, Object.assign(patch, { provisional: false }));
    return tx.insert("clients", Object.assign({ id, provisional: false }, patch));
  }

  /* forget: a list this adds to, of cards the provider has to let go of afterwards. */
  async function changeClient(ctx, tx, args, forget) {
    const client = await clientOf(tx, args.id);
    const patch = clientPatch(ctx, client, args);
    needsSomething(Object.assign({}, client, patch));
    const newKey = has(patch, "email_lc") && patch.email_lc !== client.email_lc;
    if (newKey) {
      const holder = await holderOf(tx, patch.email_lc, client.id);
      if (holder) {
        // What that visitor started belongs to this client now.
        forget.push(...await joinCards(ctx, tx, holder, client, "Someone is booking with that email address right now. Please try again in a few minutes."));
        await moveAll(ctx, tx, holder, client);
      }
    }
    if (client.provisional) patch.provisional = false;
    const saved = Object.keys(patch).length ? await tx.update("clients", client.id, patch) : client;
    if (newKey) {
      // Whoever reads the old mailbox must not stay signed in, and should know why.
      await Ops.signOut(ctx, tx, { subjectId: client.id });
      if (client.email) await Ops.say(ctx, tx, "email_changed", { client_id: client.id }, { to: { email: client.email } });
    }
    return saved;
  }

  /* People with the same phone number: a family, or the same person twice. The console offers to join them. */
  async function similarTo(ctx, client) {
    if (!client.phone_digits) return [];
    const rows = await ctx.store.find("clients", { phone_digits: client.phone_digits, provisional: false }, { limit: 6 });
    return rows.filter((row) => row.id !== client.id).map((row) => ({ id: row.id, name: row.name, email: row.email }));
  }

  /* ---------- joining two records ---------- */

  const MOVED = ["vehicles", "client_notes", "photos", "bookings", "orders", "purchases", "payments", "vouchers", "memberships", "code_uses", "form_answers", "waits", "messages"];

  /* What only works while this record keeps its own customer at the payment provider: cards belong to that customer. */
  async function needsItsCustomer(ctx, tx, client) {
    if (!client.customer_id) return false;
    const mine = { client_id: client.id };
    const plans = await tx.find("memberships", mine);
    if (plans.some((row) => ["incomplete", "active", "past_due", "stopping"].includes(row.status))) return true;
    const bookings = await tx.find("bookings", mine);
    const payments = await tx.find("payments", mine);
    if (bookings.some((row) => row.card_id && (People.isComing(ctx, row) || row.status === "pending"))) return true;
    if (payments.some((row) => ["open", "processing"].includes(row.status) && row.intent_id)) return true;
    return People.unpaid(ctx, { bookings, orders: [], payments }).some((entry) => entry.booking.card_id);
  }

  /* Gives the cards that are not usable any more afterwards: the caller tells the provider once the transaction is through. */
  async function merge(ctx, tx, keepId, goneId) {
    await lockClients(tx, [await clientOf(tx, keepId), await clientOf(tx, goneId)]);
    const keep = await clientOf(tx, keepId);
    const gone = await clientOf(tx, goneId);
    const dropped = await joinCards(ctx, tx, gone, keep);
    await moveAll(ctx, tx, gone, keep);
    const now = await tx.get("clients", keep.id);
    const patch = {
      name: keep.name || gone.name, phone: keep.phone || gone.phone, phone_digits: keep.phone ? keep.phone_digits : gone.phone_digits,
      address: keep.address || gone.address, tags: cleanTags((keep.tags || []).concat(gone.tags || [])),
      prefs: Object.assign({}, gone.prefs, keep.prefs),
      summary: [keep.summary, gone.summary].filter(Boolean).join("\n") || null,
      last_visit_at: Math.max(now.last_visit_at || 0, gone.last_visit_at || 0) || null
    };
    if (!Object.keys(patch.prefs).length) patch.prefs = null;
    // An address nobody could sign in with before gets the account now, so it is only taken when there was none.
    if (!keep.email && gone.email) Object.assign(patch, { email: gone.email, email_lc: gone.email_lc });
    await tx.update("clients", keep.id, patch);
    return dropped;
  }

  /* One customer at the provider for the joined record. The cards of the other customer can not be charged through it. */
  async function joinCards(ctx, tx, gone, keep, clash) {
    const goneNeeds = await needsItsCustomer(ctx, tx, gone);
    const keepNeeds = await needsItsCustomer(ctx, tx, keep);
    if (goneNeeds && keepNeeds) {
      Ops.stop("conflict", clash || "Both records have a card in use for a coming visit, a plan or an open payment. Join them after one of those is over.");
    }
    if (!gone.customer_id) return [];
    const useGone = goneNeeds || !keep.customer_id;
    if (useGone) await tx.update("clients", keep.id, { customer_id: gone.customer_id });
    if (useGone && !keep.customer_id) return [];
    const dead = await tx.find("cards", { client_id: useGone ? keep.id : gone.id });
    for (const card of dead) await tx.remove("cards", card.id);
    const sample = (useGone ? keep : gone).sample === true;
    return sample ? [] : dead;
  }

  /* Every row of one client becomes the other's, and what is left is an empty shell. */
  async function moveAll(ctx, tx, from, to) {
    const mine = { client_id: from.id };
    for (const table of MOVED) {
      for (const row of await tx.find(table, mine)) await tx.update(table, row.id, { client_id: to.id });
    }
    await moveCards(tx, from, to);
    await moveCredits(ctx, tx, from, to);
    await Ops.signOut(ctx, tx, { subjectId: from.id });
    await blankClient(tx, from.id);
    // Nothing hangs on it any more, so the sweep may take the empty row away.
    await tx.update("clients", from.id, { provisional: true });
  }

  async function moveCards(tx, from, to) {
    const known = await tx.find("cards", { client_id: to.id });
    let isDefault = known.some((row) => row.is_default);
    for (const card of await tx.find("cards", { client_id: from.id })) {
      const first = !isDefault && card.is_default && card.guest !== true;
      await tx.update("cards", card.id, { client_id: to.id, is_default: first });
      isDefault = isDefault || first;
    }
  }

  /* Credits are a ledger that is only ever added to, so they are written off on one side and on again on the other.
     A visit's use moves with the visit and a grant with its purchase, because ops-extras.js finds them by those ids and
     gives a cancelled visit's credit back to whoever its first row names. That is why the new rows are dated just before. */
  async function moveCredits(ctx, tx, from, to) {
    await tx.lock("credits:" + from.id);
    await tx.lock("credits:" + to.id);
    const rows = (await tx.find("credits", { client_id: from.id })).filter((row) => !given(row.expires_at) || row.expires_at > ctx.now());
    for (const own of byLot(rows)) {
      const first = own[0];
      const lot = { service_id: first.service_id, purchase_id: first.purchase_id, membership_id: first.membership_id, expires_at: first.expires_at, booking_id: first.booking_id };
      const before = Math.min(...own.map((row) => row.created_at)) - 1;
      const both = async (delta, off, on) => {
        await tx.insert("credits", Object.assign({}, lot, { client_id: from.id, delta: -delta, reason: off }));
        await tx.insert("credits", Object.assign({}, lot, { client_id: to.id, delta, reason: on, created_at: before }));
      };
      const total = sum(own, (row) => row.delta);
      if (total) await both(total, first.booking_id ? "returned" : "moved", first.booking_id ? "used" : "moved");
      // A plan without a limit: its uses are rows of 0 and count by their number.
      const free = first.booking_id ? sum(own.filter((row) => !row.delta), (row) => (row.reason === "returned" ? -1 : 1)) : 0;
      for (let i = 0; i < free; i += 1) await both(0, "returned", "used");
    }
  }

  /* Rows of the same grant for the same visit, together. */
  function byLot(rows) {
    const lots = new Map();
    for (const row of rows) {
      const key = [row.service_id, row.purchase_id, row.membership_id, row.expires_at, row.booking_id].join("|");
      lots.set(key, (lots.get(key) || []).concat([row]));
    }
    return Array.from(lots.values());
  }

  async function blankClient(tx, id) {
    return tx.update("clients", id, {
      name: null, email: null, email_lc: null, phone: null, phone_digits: null, address: null, summary: null, tags: [], prefs: null,
      marketing_ok: false, marketing_at: null, marketing_source: null, customer_id: null, last_visit_at: null
    });
  }

  async function forgetCard(ctx, card) {
    try {
      await Ops.pay.forget(ctx, card.pm);
    } catch (err) {
      if (!err || err.code !== "gateway") throw err;
      // Our row is gone, so nobody can charge it from here. Worth a line in the log, not a failed answer.
      ctx.log({ level: "warn", op: "admin.client.save", code: err.code, message: "a card of a joined record was not detached at the provider" });
    }
  }

  /* ---------- vehicles and notes ---------- */

  async function vehicleSave(ctx, args) {
    return ctx.store.tx(async (tx) => {
      const client = await clientOf(tx, args.clientId);
      const more = {};
      if (args.note !== undefined) more.note = args.note || null;
      if (args.data !== undefined) more.data = args.data && typeof args.data === "object" ? args.data : null;
      return { vehicle: Ops.view.vehicle(await People.saveVehicle(ctx, tx, client.id, args.vehicle, { more }), "staff") };
    });
  }

  async function noteAdd(ctx, args) {
    const id = await People.rowId(ctx, "nt", args.idem);
    return ctx.store.tx(async (tx) => {
      const client = await clientOf(tx, args.clientId);
      const known = await tx.get("client_notes", id);
      if (known && (known.client_id !== client.id || known.body !== args.body)) Ops.stop("conflict", null, "idem");
      const note = known || await tx.insert("client_notes", { id, client_id: client.id, body: args.body, pinned: args.pinned === true, by_staff: ctx.auth.staff.id });
      return { note: noteView(note, new Map([[ctx.auth.staff.id, ctx.auth.staff.name]])) };
    });
  }

  /* Someone's own note, or any note for the owner: what a colleague wrote down is not for others to take away. */
  async function noteRemove(ctx, args) {
    return ctx.store.tx(async (tx) => {
      const note = await tx.get("client_notes", args.id);
      if (!note) Ops.stop("not_found", "We could not find that note.");
      if (!isOwner(ctx) && note.by_staff !== ctx.auth.staff.id) Ops.stop("not_allowed", "Only the owner or the person who wrote a note can remove it.");
      await tx.remove("client_notes", note.id);
      return { removed: true };
    });
  }

  /* ---------- photos ---------- */

  function bytesOf(base64) {
    let raw;
    try {
      raw = atob(base64);
    } catch (err) {
      return new Uint8Array(0);
    }
    const bytes = new Uint8Array(raw.length);
    for (let at = 0; at < raw.length; at += 1) bytes[at] = raw.charCodeAt(at);
    return bytes;
  }

  function startsWith(bytes, marks, from) {
    return marks.every((mark, at) => bytes[from + at] === mark);
  }

  /* What a file is, by how it begins. The name and the type it came with prove nothing. */
  function photoType(bytes) {
    if (startsWith(bytes, [0xff, 0xd8, 0xff], 0)) return "image/jpeg";
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)) return "image/png";
    if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46], 0) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
    return null;
  }

  /* Width and height from the header, or null when there is none to read. */
  function photoSize(bytes, type) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    try {
      if (type === "image/png") return { width: view.getUint32(16), height: view.getUint32(20) };
      if (type === "image/webp") return webpSize(bytes, view);
      return jpegSize(bytes, view);
    } catch (err) {
      return null; // the file ends in the middle of its header
    }
  }

  function webpSize(bytes, view) {
    const kind = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    const three = (at) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
    if (kind === "VP8X") return { width: three(24) + 1, height: three(27) + 1 };
    if (kind === "VP8L") {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (kind === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    return null;
  }

  function jpegSize(bytes, view) {
    let at = 2;
    while (at < bytes.length) {
      if (bytes[at] !== 0xff) return null;
      const mark = bytes[at + 1];
      if (mark === 0xff) { at += 1; continue; }
      // The start-of-frame marks, without the three in that range that mean something else.
      if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
      if (mark === 0xda || mark === 0xd9) return null;
      at += 2 + view.getUint16(at + 2);
    }
    return null;
  }

  function indexOfText(bytes, text, from) {
    const marks = Array.from(text, (letter) => letter.charCodeAt(0));
    let at = bytes.indexOf(marks[0], from);
    while (at !== -1) {
      if (startsWith(bytes, marks, at)) return at;
      at = bytes.indexOf(marks[0], at + 1);
    }
    return -1;
  }

  /* Does the photo still say where it was taken? Phones write that in a block of its own (Exif, tag 0x8825 points to
     the position) or as text (XMP). The whole file is looked through: some phones keep a second picture behind the first. */
  function saysWhere(bytes) {
    if (indexOfText(bytes, "GPSLatitude", 0) !== -1 || indexOfText(bytes, "GPSLongitude", 0) !== -1) return true;
    for (let at = indexOfText(bytes, "Exif\0\0", 0); at !== -1; at = indexOfText(bytes, "Exif\0\0", at + 6)) {
      if (exifHasPlace(bytes, at + 6)) return true;
    }
    for (const name of ["eXIf", "EXIF"]) { // the same block as PNG and WebP carry it
      const at = indexOfText(bytes, name, 0);
      if (at !== -1 && exifHasPlace(bytes, at + (name === "eXIf" ? 4 : 8))) return true;
    }
    return false;
  }

  function exifHasPlace(bytes, start) {
    const little = startsWith(bytes, [0x49, 0x49, 0x2a, 0x00], start);
    if (!little && !startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a], start)) return false;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    try {
      const list = start + view.getUint32(start + 4, little);
      const count = view.getUint16(list, little);
      for (let entry = 0; entry < count; entry += 1) {
        const at = list + 2 + entry * 12;
        if (view.getUint16(at, little) === 0x8825) return placeHasEntries(view, start + view.getUint32(at + 8, little), little);
      }
      return false;
    } catch (err) {
      return true; // it can not be read to the end, so nobody can say that it is clean
    }
  }

  /* Some cameras write the block with only its version (tag 0) in it: that says nothing about a place. */
  function placeHasEntries(view, list, little) {
    const count = view.getUint16(list, little);
    for (let entry = 0; entry < count; entry += 1) {
      if (view.getUint16(list + 2 + entry * 12, little) !== 0) return true;
    }
    return false;
  }

  const SAYS_WHERE = "This photo still says where it was taken. Please add it from the console, which takes that out.";

  /* Every check of API.md section 7, on the bytes themselves. */
  function readPhoto(file, whereWords) {
    const bytes = bytesOf(file.base64);
    const type = photoType(bytes);
    if (!type) Ops.stop("bad_request", "Photos can be JPEG, PNG or WebP.", "file");
    if (type !== file.type) Ops.stop("bad_request", "This file is not the kind of photo it says it is.", "file");
    if (bytes.length > MAX_PHOTO_BYTES) Ops.stop("bad_request", "This photo is larger than 5 MB. Please use a smaller one.", "file");
    const size = photoSize(bytes, type);
    if (!size || !size.width || !size.height) Ops.stop("bad_request", "That photo could not be read. Please try another one.", "file");
    if (size.width * size.height > MAX_PHOTO_PIXELS) Ops.stop("bad_request", "That photo is too large. Please use a smaller one.", "file");
    if (saysWhere(bytes)) Ops.stop("bad_request", whereWords || SAYS_WHERE, "file");
    return { bytes, type, width: size.width, height: size.height };
  }

  const ENDINGS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

  function needFiles(ctx) {
    if (!ctx.files) Ops.stop("not_ready", "There is no place for photos connected yet.");
    return ctx.files;
  }

  /* Removing a file that is not there is fine. When the storage does not answer, whoever asked can simply ask again. */
  async function removeFile(ctx, path, message) {
    if (!path) return;
    const files = needFiles(ctx);
    try {
      await files.remove(path);
    } catch (err) {
      ctx.log({ level: "warn", op: "photo file", code: (err && err.code) || null, message: "a photo could not be removed from the storage" });
      Ops.stop("not_ready", message);
    }
  }

  /* The visit and the vehicle a photo is about must be this client's. */
  async function checkAbout(tx, client, args) {
    for (const [name, table, words] of [["bookingId", "bookings", "visit"], ["vehicleId", "vehicles", "vehicle"]]) {
      if (!args[name]) continue;
      const row = await tx.get(table, args[name]);
      if (!row || row.client_id !== client.id) Ops.stop("not_found", "We could not find that " + words + " in this client's file.", name);
    }
  }

  async function photoAdd(ctx, args) {
    if (args.id) return photoChange(ctx, args);
    if (!args.clientId) Ops.stop("bad_request", "Please choose the client.", "clientId");
    if (!args.file) Ops.stop("bad_request", "Please choose a photo.", "file");
    needFiles(ctx);
    const photo = readPhoto(args.file);
    const id = await People.rowId(ctx, "ph", args.idem);
    const ending = "." + ENDINGS[photo.type];
    let isNew = false;
    const row = await ctx.store.tx(async (tx) => {
      await lockClients(tx, [{ id: args.clientId }]); // not while the client is erased or joined to another
      const client = await clientOf(tx, args.clientId);
      await checkAbout(tx, client, args);
      const known = await tx.get("photos", id);
      if (known && (known.client_id !== client.id || !known.path.endsWith(ending))) Ops.stop("conflict", null, "idem");
      isNew = !known;
      return known || tx.insert("photos", {
        id, client_id: client.id, booking_id: args.bookingId || null, vehicle_id: args.vehicleId || null, kind: args.kind || "after",
        caption: args.caption || null, path: client.id + "/" + id + ending, width: photo.width, height: photo.height,
        to_client: args.toClient === true, by_staff: ctx.auth.staff.id
      });
    });
    await keepFile(ctx, "admin.client.photo.add", row, isNew, photo);
    return { photo: await staffPhoto(ctx, row) };
  }

  /* The file of a row that is there already. No row stays without its file, and no file without its row. */
  async function keepFile(ctx, op, row, isNew, photo) {
    try {
      await ctx.files.put(row.path, photo.bytes, photo.type);
    } catch (err) {
      // Sent a second time, the first one may well have its file: that row stays.
      if (isNew) await ctx.store.remove("photos", row.id);
      if (err && err.code === "bad_request") Ops.stop("bad_request", err.message, "file");
      ctx.log({ level: "warn", op, code: (err && err.code) || null, message: "the photo could not be stored" });
      Ops.stop("not_ready", "The photo could not be saved. Please try again.");
    }
    // Somebody may have taken it away, or erased the client, while the file was on its way.
    if (await ctx.store.get("photos", row.id)) return;
    await removeFile(ctx, row.path, "The photo could not be saved. Please try again.");
    Ops.stop("conflict");
  }

  /* The words, the kind and whether the client sees it. The picture itself never changes. */
  async function photoChange(ctx, args) {
    if (args.file) Ops.stop("bad_request", "A photo can not be replaced. Please remove it and add the new one.", "file");
    const row = await ctx.store.tx(async (tx) => {
      const photo = await photoOf(tx, args.id);
      await checkAbout(tx, { id: photo.client_id }, args);
      const patch = {};
      if (args.kind) patch.kind = args.kind;
      if (args.caption !== undefined) patch.caption = args.caption || null;
      if (args.bookingId !== undefined) patch.booking_id = args.bookingId;
      if (args.vehicleId !== undefined) patch.vehicle_id = args.vehicleId;
      if (given(args.toClient)) patch.to_client = args.toClient;
      const isTheirs = (name) => name !== "vehicle_id" && patch[name] !== photo[name];
      if (fromClient(photo) && Object.keys(patch).some(isTheirs)) Ops.stop("not_allowed", "This picture came from the client, so what it says stays as they sent it.");
      return Object.keys(patch).length ? tx.update("photos", photo.id, patch) : photo;
    });
    return { photo: await staffPhoto(ctx, row) };
  }

  async function photoOf(store, id) {
    const photo = await store.get("photos", id);
    if (!photo) Ops.stop("not_found", "We could not find that photo.");
    return photo;
  }

  function fromClient(photo) {
    return !photo.by_staff;
  }

  /* For the console: with who it came from. */
  async function staffPhotos(ctx, rows) {
    const views = await People.photoViews(ctx, rows, "staff");
    return views.map((view, at) => Object.assign(view, { from: fromClient(rows[at]) ? "client" : "staff" }));
  }

  async function staffPhoto(ctx, row) {
    return (await staffPhotos(ctx, [row]))[0];
  }

  /* The files first: while the row is there, trying again finds them. */
  async function photoRemove(ctx, args) {
    return dropPhoto(ctx, await photoOf(ctx.store, args.id));
  }

  async function dropPhoto(ctx, photo) {
    if (photo.public) await ctx.store.update("photos", photo.id, { public: false });
    for (const path of [photo.public_path, photo.path]) await removeFile(ctx, path, "The photo could not be removed yet. Please try again.");
    await ctx.store.remove("photos", photo.id);
    return { removed: true };
  }

  /* The storage has no way to read a photo back (API.md section 7), so the copy is made through its own address. A
     storage that can copy by itself is asked to. */
  async function copyPhoto(ctx, from, to, type) {
    const files = needFiles(ctx);
    if (typeof files.copy === "function") return files.copy(from, to);
    const url = await files.url(from);
    if (!url) throw new Error("the photo is not in the storage");
    const answer = await fetch(url);
    if (!answer.ok) throw new Error("the photo could not be read: " + answer.status);
    return files.put(to, new Uint8Array(await answer.arrayBuffer()), type);
  }

  async function photoShare(ctx, args) {
    const photo = await photoOf(ctx.store, args.id);
    return args.on ? shareOn(ctx, photo, args) : shareOff(ctx, photo);
  }

  async function shareOn(ctx, photo, args) {
    if (fromClient(photo)) Ops.stop("not_allowed", "This picture came from the client. The work in it may be somebody else's, so it can not be made public.");
    if (!args.how) Ops.stop("bad_request", "Please say how the client agreed: on a form, in a message or in person.", "how");
    const consent = { how: args.how, by: ctx.auth.staff.id, at: ctx.now() };
    const words = args.caption !== undefined ? args.caption || null : photo.public_caption;
    if (photo.public) return { photo: await staffPhoto(ctx, await ctx.store.update("photos", photo.id, { public_caption: words, consent })) };
    needFiles(ctx);
    // A copy that could not be taken away earlier is taken away now.
    await removeFile(ctx, photo.public_path, "The public copy could not be made. Please try again.");
    const ending = photo.path.split(".").pop();
    // A name of its own: from this address nobody can tell whose photo it is, or find another one of theirs.
    const publicPath = "gallery/" + ctx.id("p") + "." + ending;
    const type = Object.keys(ENDINGS).find((name) => ENDINGS[name] === ending);
    try {
      await copyPhoto(ctx, photo.path, publicPath, type);
    } catch (err) {
      ctx.log({ level: "warn", op: "admin.client.photo.share", code: (err && err.code) || null, message: String((err && err.message) || err).slice(0, 200) });
      Ops.stop("not_ready", "The public copy could not be made. Please try again.");
    }
    const saved = await ctx.store.update("photos", photo.id, { public: true, public_path: publicPath, public_caption: words, consent }, { public: false, public_path: photo.public_path });
    if (!saved) {
      await removeFile(ctx, publicPath, "Someone else changed this photo at the same moment. Please try again.");
      Ops.stop("conflict");
    }
    return { photo: await staffPhoto(ctx, saved) };
  }

  /* Out of the gallery first, then the copy itself. The path stays on the row until the copy is really gone. */
  async function shareOff(ctx, photo) {
    const consent = photo.consent && !photo.consent.ended ? Object.assign({}, photo.consent, { ended: ctx.now(), endedBy: ctx.auth.staff.id }) : photo.consent;
    let row = await ctx.store.update("photos", photo.id, { public: false, consent });
    if (photo.public_path) {
      await removeFile(ctx, photo.public_path, "The photo is out of the gallery, but its public copy could not be removed yet. Please try again.");
      row = await ctx.store.update("photos", photo.id, { public_path: null, public_caption: null });
    }
    return { photo: await staffPhoto(ctx, row) };
  }

  async function galleryGet(ctx) {
    const rows = await ctx.store.find("photos", { public: true }, { order: "-created_at", limit: GALLERY_SHOWN });
    const urls = await Promise.all(rows.map((row) => (ctx.files && row.public_path ? ctx.files.url(row.public_path) : null)));
    const pairs = pairsOf(rows.filter((row, at) => urls[at]));
    const photos = rows.map((row, at) => (urls[at] ? Object.assign(Ops.view.photo(row, "public", { url: urls[at] }), { pair: pairs.get(row.id) || null }) : null));
    return { photos: photos.filter(Boolean) };
  }

  /* A before and an after of one visit get the same small number, first with first and second with second as they were
     taken. It counts within this one answer, so it says nothing about the visit or the client. */
  function pairsOf(rows) {
    const pairs = new Map();
    const visits = People.group(rows.filter((row) => row.booking_id), "booking_id");
    let last = 0;
    for (const own of visits.values()) {
      const taken = (kind) => own.filter((row) => row.kind === kind).sort((a, b) => a.created_at - b.created_at);
      const after = taken("after");
      taken("before").slice(0, after.length).forEach((row, at) => {
        last += 1;
        pairs.set(row.id, last);
        pairs.set(after[at].id, last);
      });
    }
    return pairs;
  }

  /* ---------- pictures a customer adds to a booking ----------

     "Like this", "this scratch". They come with the link of the booking, so there is nobody to sign in. Each belongs to
     that booking and to the client it was made for. */

  const NO_LINK = "We could not find that booking. Please use the link in your confirmation.";
  const PICTURE_SAYS_WHERE = "This picture still says where it was taken. Please take a screenshot of it and add that.";

  function picturesAsked(ctx) {
    return ctx.config.booking.pictures || null;
  }

  async function bookingOf(ctx, token) {
    if (!picturesAsked(ctx)) Ops.stop("not_found", "This shop does not take pictures here.");
    const booking = await Ops.byToken(ctx, ctx.store, "manage", token);
    if (!booking) Ops.stop("not_found", NO_LINK);
    return booking;
  }

  function isOver(ctx, booking) {
    return ["done", "no_show"].includes(booking.status) || booking.end_at <= ctx.now();
  }

  function stopUnlessOpen(ctx, booking) {
    if (!booking || booking.status !== "confirmed" || isOver(ctx, booking)) Ops.stop("not_allowed", "Pictures can only be added to a booking that is confirmed and still to come.");
    // Without a client there is no file it would show in, and nothing to erase it with.
    if (!booking.client_id) Ops.stop("not_allowed", "Pictures can not be added to this booking here. Please show them at your visit.");
  }

  async function pictureAdd(ctx, args) {
    const seen = await bookingOf(ctx, args.token);
    stopUnlessOpen(ctx, seen);
    needFiles(ctx);
    const photo = readPhoto(args.file, PICTURE_SAYS_WHERE);
    const id = await People.rowId(ctx, "ph", seen.id + "|" + args.idem);
    // Counted here and not before the call, so that made-up links can not use up the day.
    if (!(await ctx.store.hit("limit:picture:shop:86400", DAY / 1000, PICTURES_A_DAY))) {
      Ops.stop("rate_limited", "We can not take more pictures today. Please try again tomorrow, or show them at your visit.");
    }
    const path = seen.client_id + "/" + id + "." + ENDINGS[photo.type];
    const made = await ctx.store.tx((tx) => pictureRow(ctx, tx, seen.id, {
      id, path, kind: "reference", caption: args.caption || null, width: photo.width, height: photo.height, to_client: false, by_staff: null
    }));
    await keepFile(ctx, "manage.picture.add", made.row, made.isNew, photo);
    return { picture: await pictureView(ctx, made.row), left: made.left };
  }

  async function pictureRow(ctx, tx, bookingId, fields) {
    const before = await tx.get("bookings", bookingId);
    stopUnlessOpen(ctx, before);
    // Two pictures at once must not make one too many, and none may arrive while the client is erased or joined.
    await lockClients(tx, [{ id: before.client_id }]);
    const booking = await tx.get("bookings", bookingId);
    stopUnlessOpen(ctx, booking);
    if (booking.client_id !== before.client_id) Ops.stop("conflict");
    const own = (await tx.find("photos", { booking_id: booking.id })).filter(fromClient);
    const max = picturesAsked(ctx).max;
    const known = own.find((row) => row.id === fields.id);
    if (known) {
      if (["caption", "width", "height"].some((name) => known[name] !== fields[name]) || !known.path.endsWith(fields.path.split(".").pop())) Ops.stop("conflict", null, "idem");
      return { row: known, isNew: false, left: Math.max(0, max - own.length) };
    }
    if (own.length >= max) {
      Ops.stop("conflict", "This booking has " + countWords(own.length, "picture", "pictures")[0] + " already, and that is all we take. Take one away to add another.");
    }
    const row = await tx.insert("photos", Object.assign({ client_id: booking.client_id, booking_id: booking.id }, fields));
    return { row, isNew: true, left: max - own.length - 1 };
  }

  async function pictureRemove(ctx, args) {
    const booking = await bookingOf(ctx, args.token);
    const photo = await ctx.store.get("photos", args.id);
    if (!photo || photo.booking_id !== booking.id || !fromClient(photo)) Ops.stop("not_found", "We could not find that picture.");
    if (isOver(ctx, booking)) Ops.stop("not_allowed", "This visit is over, so its pictures can not be changed here any more. Please contact us.");
    return dropPhoto(ctx, photo);
  }

  /* For whoever has the link, and the client in their account. Nothing in it says who else is involved. */
  async function pictureView(ctx, row) {
    return { id: row.id, url: ctx.files ? await ctx.files.url(row.path) : null, caption: row.caption, width: row.width, height: row.height };
  }

  async function pictures(ctx, bookings) {
    if (!picturesAsked(ctx)) return null;
    const rows = (await People.findIn(ctx.store, "photos", "booking_id", bookings.map((booking) => booking.id))).filter(fromClient);
    rows.sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1));
    const views = await Promise.all(rows.map((row) => pictureView(ctx, row)));
    const out = new Map(bookings.map((booking) => [booking.id, []]));
    rows.forEach((row, at) => out.get(row.booking_id).push(views[at]));
    return out;
  }

  People.pictures = pictures;

  Ops.onAnswer("account.me", async (ctx, answer) => {
    const visits = answer.upcoming.concat(answer.past);
    const own = await pictures(ctx, visits);
    if (own) for (const visit of visits) visit.pictures = own.get(visit.id);
  });

  /* ---------- the record of a visit ---------- */

  function wrongField(field) {
    Ops.stop("bad_request", "Please check \"" + field.label + "\".", "data." + field.id);
  }

  function words(field, value, max) {
    const checked = Ops.valid({ value: "text:" + max }, { value });
    if (!checked.ok) Ops.stop("bad_request", field.label + ": " + checked.message, "data." + field.id);
    return checked.value.value;
  }

  function choiceIds(list) {
    return (list || []).map((entry) => (typeof entry === "string" ? entry : entry.id));
  }

  /* { part: mark }: only parts and marks the shop named, when it named them. */
  function readMap(field, value) {
    if (typeof value !== "object" || Array.isArray(value)) wrongField(field);
    const parts = choiceIds(field.parts);
    const marks = choiceIds(field.marks);
    const out = {};
    for (const part of Object.keys(value)) {
      const mark = value[part];
      if (!given(mark) || mark === "") continue;
      if (typeof mark !== "string" || !/^[\w-]{1,40}$/.test(part) || !/^[\w-]{1,40}$/.test(mark)) wrongField(field);
      if ((parts.length && !parts.includes(part)) || (marks.length && !marks.includes(mark))) wrongField(field);
      out[part] = mark;
    }
    if (Object.keys(out).length > 40) wrongField(field);
    return Object.keys(out).length ? out : null;
  }

  /* One answer of config.visitFields, checked by its type. Null clears it. */
  function readField(field, value) {
    if (!given(value) || value === "") return null;
    if (field.type === "text") return words(field, value, 200);
    if (field.type === "long") return words(field, value, 4000);
    if (field.type === "choice" && !choiceIds(field.choices).includes(value)) wrongField(field);
    if (field.type === "number" && !(typeof value === "number" && Number.isFinite(value))) wrongField(field);
    if (field.type === "check" && typeof value !== "boolean") wrongField(field);
    if (field.type === "map") return readMap(field, value);
    return value;
  }

  async function visitSave(ctx, args) {
    if (args.notes === undefined && args.data === undefined && args.toClient === undefined) Ops.stop("bad_request", "There is nothing to save.");
    if (given(args.data) && (typeof args.data !== "object" || Array.isArray(args.data))) Ops.stop("bad_request", null, "data");
    return ctx.store.tx(async (tx) => {
      const booking = await tx.get("bookings", args.bookingId);
      if (!booking) Ops.stop("not_found", "We could not find that visit.");
      const data = Object.assign({}, booking.visit_data);
      for (const id of Object.keys(args.data || {})) {
        const field = ctx.config.visitFields.find((entry) => entry.id === id);
        if (!field) Ops.stop("bad_request", "There is no such field in this shop.", "data");
        const value = readField(field, args.data[id]);
        if (value === null) delete data[id];
        else data[id] = value;
      }
      // No field can be called this: ids never start with an underscore.
      if (args.toClient === false) data._private = true;
      if (args.toClient === true) delete data._private;
      const patch = { visit_data: Object.keys(data).length ? data : null };
      if (args.notes !== undefined) patch.visit_notes = args.notes || null;
      const saved = await tx.update("bookings", booking.id, patch, { status: ["confirmed", "arrived", "done", "no_show", "cancelled"] });
      if (!saved) Ops.stop("not_allowed", "This visit was never confirmed, so there is nothing to write down.");
      return {
        visit: { bookingId: saved.id, notes: saved.visit_notes, data: People.visitFields(ctx.config, saved, true), toClient: data._private !== true }
      };
    });
  }

  /* ---------- everything held on a client ---------- */

  /* Messages carry the id of what they are about, not always the client's own. */
  async function messagesOf(store, client, rows) {
    const found = new Map();
    const add = (list) => list.forEach((row) => found.set(row.id, row));
    add(await store.find("messages", { client_id: client.id }));
    const links = [["booking_id", rows.bookings], ["order_id", rows.orders], ["purchase_id", rows.purchases], ["payment_id", rows.payments], ["voucher_id", rows.vouchers]];
    for (const [field, list] of links) add(await People.findIn(store, "messages", field, list.map((row) => row.id)));
    const emails = Array.from(new Set([client.email, client.email_lc].filter(Boolean)));
    if (emails.length) add(await store.find("messages", { to_email: { in: emails } }));
    if (client.phone) add(await store.find("messages", { to_phone: client.phone }));
    return Array.from(found.values());
  }

  /* A code that works once is remembered by email and phone, also for someone who was not in the book yet. */
  async function codeUsesOf(ctx, store, client, rows) {
    const found = new Map();
    const add = (list) => list.forEach((row) => found.set(row.id, row));
    add(await store.find("code_uses", { client_id: client.id }));
    for (const [field, list] of [["booking_id", rows.bookings], ["order_id", rows.orders], ["purchase_id", rows.purchases]]) {
      add(await People.findIn(store, "code_uses", field, list.map((row) => row.id)));
    }
    const marks = [client.email_lc, client.phone_digits ? "tel:" + client.phone_digits : null].filter(Boolean);
    if (marks.length) add(await store.find("code_uses", { email_lc: { in: marks } }));
    return Array.from(found.values());
  }

  async function everything(ctx, store, client) {
    const rows = await People.rowsOf(ctx, store, client.id);
    const mine = { client_id: client.id };
    rows.notes = await store.find("client_notes", mine, { order: "-created_at" });
    rows.waits = await store.find("waits", mine, { order: "-created_at" });
    rows.code_uses = await codeUsesOf(ctx, store, client, rows);
    // A gift for someone else has no client on it, only the purchase it came from.
    rows.gifts = (await People.findIn(store, "vouchers", "purchase_id", rows.purchases.map((row) => row.id))).filter((row) => row.client_id !== client.id);
    rows.sessions = await store.find("sessions", { subject_id: client.id });
    rows.messages = await messagesOf(store, client, rows);
    return rows;
  }

  /* "2027-01-05 14:30", in the shop's time zone. */
  function stamp(ctx, ms) {
    if (!given(ms)) return null;
    const at = engine().time.parts(ms, ctx.config.tz);
    const two = (value) => String(value).padStart(2, "0");
    return at.date + " " + two(at.hh) + ":" + two(at.mm);
  }

  function cash(ctx, cents) {
    return given(cents) ? engine().moneyExact(cents, ctx.config) : null;
  }

  function linesInWords(row) {
    const lines = (row.quote && row.quote.lines) || row.lines || [];
    return lines.map((line) => {
      const extras = (Array.isArray(line.options) ? line.options : []).map((option) => option.name || option)
        .concat(Array.isArray(line.variants) ? line.variants.map((choice) => choice.name) : []);
      return (line.qty > 1 ? line.qty + " x " : "") + (line.name || line.id) + (extras.length ? " (" + extras.join(", ") + ")" : "") + (line.note ? ". Note: " + line.note : "");
    });
  }

  function contactWords(contact) {
    return contact ? { name: contact.name || null, email: contact.email || null, phone: contact.phone || null } : null;
  }

  const WAYS = {
    pay: "card, on the site", saved: "saved card", setup: "card saved, nothing charged", hold: "hold on a card", gift: "gift card", cash: "cash", reader: "card, at the shop", credit: "prepaid visit"
  };

  /* One object with a plain heading for every part. No hashes and no ids of the payment provider. */
  async function clientExport(ctx, args) {
    const client = await clientOf(ctx.store, args.id);
    const rows = await everything(ctx, ctx.store, client);
    const names = await staffNames(ctx);
    const at = (ms) => stamp(ctx, ms);
    const paidFor = new Map(People.receipts(ctx, rows).map((row) => [row.id, row.what]));
    const refs = new Map(rows.bookings.map((row) => [row.id, row.ref]));
    const photos = await staffPhotos(ctx, rows.photos);
    const out = {
      "About this file": { shop: ctx.config.name, made: at(ctx.now()), timeZone: ctx.config.tz, photoLinks: "Links to photos work for five minutes." },
      "Client": {
        name: client.name, email: client.email, phone: client.phone, address: client.address, summary: client.summary, tags: client.tags,
        preferences: Object.keys(client.prefs || {}).filter((id) => client.prefs[id]).map((id) => (ctx.config.preferences.find((choice) => choice.id === id) || {}).label || id),
        remindersAllowed: client.marketing_ok, remindersAnswered: at(client.marketing_at), remindersAskedIn: client.marketing_source, clientSince: at(client.created_at)
      },
      "Vehicles": rows.vehicles.map((row) => ({
        year: row.year, make: row.make, model: row.model, color: row.color, plate: row.plate, size: row.size, paintCode: row.paint_code, note: row.note, details: row.data
      })),
      "Visits": rows.bookings.map((row) => ({
        reference: row.ref, status: row.status, start: at(row.start_at), end: at(row.end_at), with: nameOf(ctx, "resources", row.resource_id), people: row.party_size,
        booked: linesInWords(row), added: (row.extras || []).map((extra) => ({ name: extra.name, price: cash(ctx, extra.cents), count: extra.qty || 1 })),
        total: cash(ctx, (row.quote || {}).totalCents), terms: ((row.quote || {}).policy || {}).sentences || null, agreed: at(row.agreed_at),
        contactGiven: contactWords(row.contact), address: row.address, vehicle: row.vehicle, answers: row.answers, noteFromClient: row.note,
        shopNotes: row.visit_notes, visitRecord: People.visitFields(ctx.config, row, true).map((field) => ({ label: field.label, value: field.value })),
        cancelled: at(row.cancelled_at), cancelReason: row.cancel_reason, made: at(row.created_at)
      })),
      "Orders": rows.orders.map((row) => ({
        number: row.number, day: row.day, status: row.status, pickup: at(row.pickup_at), ordered: linesInWords(row), total: cash(ctx, (row.quote || {}).totalCents),
        contactGiven: contactWords(row.contact), note: row.note, made: at(row.created_at)
      })),
      "Purchases": rows.purchases.map((row) => ({
        what: People.purchaseName(ctx, row), status: row.status, total: cash(ctx, (row.quote || {}).totalCents), contactGiven: contactWords(row.contact),
        to: contactWords((row.detail || {}).to), message: (row.detail || {}).message || null, drawing: (row.detail || {}).sign || null, made: at(row.created_at)
      })),
      "Payments": rows.payments.map((row) => ({
        for: paidFor.get(row.id) || row.kind, how: WAYS[row.mode] || row.mode, status: row.status, amount: cash(ctx, row.amount_cents), tip: cash(ctx, row.tip_cents), taken: cash(ctx, row.captured_cents),
        givenBack: cash(ctx, row.refunded_cents), card: row.card_last4 ? row.card_brand + " ending in " + row.card_last4 : null, visit: refs.get(row.booking_id) || null, at: at(row.settled_at || row.created_at)
      })),
      "Refunds": rows.refunds.map((row) => ({ amount: cash(ctx, row.amount_cents), reason: row.reason, status: row.status, at: at(row.created_at) })),
      "Saved cards": rows.cards.map((row) => ({ brand: row.brand, lastFour: row.last4, savedWithoutSigningIn: row.guest === true, saved: at(row.created_at) })),
      "Prepaid visits": {
        left: People.credits(ctx, rows.credits).map((row) => ({ service: row.serviceName || row.serviceId, left: row.left, nextEnd: at(row.expiresAt) })),
        changes: rows.credits.map((row) => ({ service: nameOf(ctx, "services", row.service_id), change: row.delta, reason: row.reason, ends: at(row.expires_at), at: at(row.created_at) }))
      },
      "Plans": rows.memberships.map((row) => ({ plan: nameOf(ctx, "plans", row.plan_id), status: row.status, paidUntil: at(row.period_end), ends: at(row.ends_at), started: at(row.created_at) })),
      "Gift cards and codes": rows.vouchers.map((row) => ({
        kind: row.kind, endsWith: row.code_hint, status: row.status, balance: cash(ctx, row.balance_cents), usesLeft: row.uses_left, sentTo: contactWords(row.recipient), message: row.message,
        ends: at(row.expires_at), made: at(row.created_at)
      })),
      "Discount codes used": Array.from(new Map(rows.code_uses.map((row) => [row.code + "|" + row.created_at, { code: row.code, at: at(row.created_at) }])).values()),
      "Forms": rows.form_answers.map((row) => {
        const form = formView(ctx, row);
        return { form: form.name, version: form.version, visit: refs.get(row.booking_id) || null, answers: form.answers.map((answer) => ({ question: answer.label, answer: answer.value })), signedBy: form.signedName, signed: at(form.signedAt) };
      }),
      "Notes by the shop": rows.notes.map((row) => ({ note: row.body, by: names.get(row.by_staff) || null, at: at(row.created_at) })),
      "Photos": photos.map((photo) => ({
        kind: photo.kind, from: photo.from, caption: photo.caption, visit: refs.get(photo.bookingId) || null, seenByClient: photo.toClient, inGallery: photo.public, galleryCaption: photo.publicCaption,
        agreed: photo.consent ? { how: photo.consent.how, at: at(photo.consent.at), ended: at(photo.consent.ended) } : null, link: photo.url, at: at(photo.createdAt)
      })),
      "Waiting list": rows.waits.map((row) => ({ day: row.day, people: row.party_size, status: row.status, contactGiven: contactWords(row.contact), at: at(row.created_at) })),
      // The notes the shop sends itself about a booking are not theirs.
      "Messages": rows.messages.filter((row) => row.template !== "owner_alert").map((row) => ({ what: row.template, by: row.channel, to: row.to_email || row.to_phone, status: row.status, sent: at(row.sent_at), made: at(row.created_at) })),
      "Signed in": rows.sessions.filter((row) => row.kind === "client").map((row) => ({ from: at(row.created_at), until: at(row.expires_at) }))
    };
    return { export: out, fileName: "client-" + stamp(ctx, ctx.now()).slice(0, 10) + ".json" };
  }

  /* ---------- erasing ---------- */

  /* Everything that is still open, one sentence each. */
  async function stillOpen(ctx, store, rows) {
    const out = [];
    const day = (ms) => People.timeWords(ctx, ms);
    // Also when its time is up: the sweep has the last word on whether it was paid after all.
    const waiting = (row) => row.status === "pending";
    for (const row of rows.bookings) {
      if (People.isComing(ctx, row)) out.push("A visit is booked for " + day(row.start_at) + ".");
      else if (waiting(row)) out.push("A booking for " + day(row.start_at) + " is being paid for right now.");
    }
    for (const row of rows.orders) {
      if (["received", "making", "ready"].includes(row.status)) out.push("Order " + row.number + " has not been picked up yet.");
      else if (waiting(row)) out.push("An order is being paid for right now.");
    }
    if (rows.purchases.some(waiting)) out.push("Something is being bought right now.");
    for (const entry of People.unpaid(ctx, rows)) out.push(entry.words);
    for (const row of rows.payments) {
      if (row.status === "processing") out.push("A payment of " + engine().money(row.amount_cents, ctx.config) + " is still going through.");
      if (row.status === "authorized") out.push("There is still a hold of " + engine().money(row.amount_cents, ctx.config) + " on their card.");
    }
    if (rows.refunds.some((row) => row.status === "pending")) out.push("A refund is still on its way.");
    for (const row of rows.memberships) {
      if (["active", "past_due"].includes(row.status) && !given(row.ends_at)) out.push("Their plan is still running.");
      else if (["active", "past_due", "stopping"].includes(row.status)) out.push("Their plan runs until " + People.dateWords(ctx, row.ends_at || row.period_end) + ".");
    }
    for (const row of rows.gifts) {
      if (row.status === "active" && row.recipient && given(row.deliver_at) && !given(row.delivered_at)) out.push("A gift card they bought is to be sent on " + People.dateWords(ctx, row.deliver_at) + ".");
    }
    const shop = await store.get("shops", ctx.shopId);
    const line = (shop && shop.live_queue && shop.live_queue.entries) || [];
    if (line.some((entry) => entry.voucherId && rows.vouchers.some((row) => row.id === entry.voucherId))) out.push("They are in the line right now.");
    return out;
  }

  function stopWhileOpen(open) {
    if (open.length) Ops.stop("conflict", "This client can not be erased yet. " + Array.from(new Set(open)).join(" "), null, { open });
  }

  function plainLines(lines) {
    return Array.isArray(lines) ? lines.map((line) => Object.assign({}, line, { note: null })) : lines;
  }

  /* offer: terms the client never answered (ops-book.js). They repeat the lines, notes included. */
  function plainQuote(quote) {
    if (!quote) return quote;
    const plain = Object.assign({}, quote, { lines: plainLines(quote.lines) });
    delete plain.offer;
    return plain;
  }

  /* What a booking, an order or a purchase keeps: what it was, when, and the amounts. */
  function plainBooking(row) {
    return {
      contact: null, note: null, answers: null, address: null, vehicle: null, vehicle_id: null, card_id: null, zone: null, visit_notes: null, visit_data: null,
      cancel_reason: null, ip_hash: null, idem_args: null, manage_hash: null, link_v: row.link_v + 1, lines: plainLines(row.lines), quote: plainQuote(row.quote)
    };
  }

  function plainOrder(row) {
    return {
      contact: null, note: null, cancel_reason: null, ip_hash: null, idem_args: null, token_hash: null, link_v: row.link_v + 1,
      lines: plainLines(row.lines), quote: plainQuote(row.quote)
    };
  }

  function plainPurchase(row) {
    const detail = {};
    // A list of what stays, not of what goes: something new and personal in there is gone without anyone thinking of it.
    for (const name of ["amountCents", "serviceId", "itemId", "packId", "pack", "planId", "plan", "design", "deliverAt", "expiresAt", "subscriptionId", "cancelledAt"]) if (row.detail && given(row.detail[name])) detail[name] = row.detail[name];
    if (row.detail && row.detail.lines) detail.lines = plainLines(row.detail.lines);
    return { contact: null, detail, quote: plainQuote(row.quote), ip_hash: null, idem_args: null, token_hash: null, link_v: row.link_v + 1 };
  }

  async function removeAll(tx, table, rows) {
    for (const row of rows) await tx.remove(table, row.id);
    return rows.length;
  }

  async function eraseRows(ctx, tx, client, rows) {
    const removed = {
      notes: await removeAll(tx, "client_notes", rows.notes), photos: await removeAll(tx, "photos", rows.photos),
      vehicles: await removeAll(tx, "vehicles", rows.vehicles), forms: await removeAll(tx, "form_answers", rows.form_answers),
      cards: await removeAll(tx, "cards", rows.cards), messages: await removeAll(tx, "messages", rows.messages), waits: await removeAll(tx, "waits", rows.waits)
    };
    await Ops.signOut(ctx, tx, { subjectId: client.id });
    for (const row of rows.bookings) await tx.update("bookings", row.id, plainBooking(row));
    for (const row of rows.orders) await tx.update("orders", row.id, plainOrder(row));
    for (const row of rows.purchases) await tx.update("purchases", row.id, plainPurchase(row));
    // The code of a gift card still works for whoever holds it. The shop just no longer knows who that is.
    for (const row of rows.vouchers.concat(rows.gifts)) await tx.update("vouchers", row.id, { recipient: null, message: null });
    for (const row of rows.code_uses) await tx.update("code_uses", row.id, { email_lc: null });
    for (const row of rows.memberships) await tx.update("memberships", row.id, { card_id: null, vehicle_id: null });
    // Words and card digits only. The amounts and dates are the shop's books.
    for (const row of rows.payments) await tx.update("payments", row.id, { card_brand: null, card_last4: null, card_id: null, failure_message: null });
    for (const row of rows.refunds) await tx.update("refunds", row.id, { reason: null });
    const toCome = await eraseGiftsTo(tx, client);
    const givenUp = await endCredits(ctx, tx, client);
    await blankClient(tx, client.id);
    return { removed, givenUp, toCome };
  }

  /* Gifts other people sent them: the buyer's record keeps the amount, not who it was for. One that is still to be
     sent keeps its address, because that is what somebody else paid for. */
  async function eraseGiftsTo(tx, client) {
    if (!client.email_lc) return 0;
    let toCome = 0;
    const isTheirs = (person) => !!person && !!person.email && person.email.toLowerCase() === client.email_lc;
    for (const row of await tx.find("vouchers", { kind: { in: ["gift", "service"] } })) {
      if (!isTheirs(row.recipient)) continue;
      if (given(row.deliver_at) && !given(row.delivered_at) && row.status === "active") {
        toCome += 1;
        continue;
      }
      await tx.update("vouchers", row.id, { recipient: null, message: null });
      const purchase = row.purchase_id ? await tx.get("purchases", row.purchase_id) : null;
      if (purchase && purchase.detail) await tx.update("purchases", purchase.id, { detail: Object.assign({}, purchase.detail, { to: null, message: null }) });
    }
    // A gift that was never paid for has no card, but it was typed who it was for.
    for (const purchase of await tx.find("purchases", { kind: "gift", status: "cancelled" })) {
      if (purchase.detail && isTheirs(purchase.detail.to)) await tx.update("purchases", purchase.id, { detail: Object.assign({}, purchase.detail, { to: null, message: null }) });
    }
    return toCome;
  }

  /* Prepaid visits nobody can use any more: written off, never deleted. Gives how many. */
  async function endCredits(ctx, tx, client) {
    await tx.lock("credits:" + client.id);
    const lots = People.lotsOf(ctx, await tx.find("credits", { client_id: client.id })).filter((lot) => lot.left > 0);
    for (const lot of lots) {
      await tx.insert("credits", {
        client_id: client.id, service_id: lot.service_id, purchase_id: lot.purchase_id, membership_id: lot.membership_id, expires_at: lot.expires_at,
        delta: -lot.left, reason: "erased"
      });
    }
    return sum(lots, (lot) => lot.left);
  }

  function countWords(count, one, many) {
    return count ? [count + " " + (count === 1 ? one : many)] : [];
  }

  function keptWords(rows, toCome) {
    return [].concat(
      countWords(rows.bookings.length, "visit, with its date, services and amounts", "visits, with their dates, services and amounts"),
      countWords(rows.orders.length, "order, with its date and amounts", "orders, with their dates and amounts"),
      countWords(rows.purchases.length, "purchase, with its date and amounts", "purchases, with their dates and amounts"),
      countWords(rows.payments.length, "payment, with its date and amount", "payments, with their dates and amounts"),
      countWords(rows.refunds.length, "refund, with its date and amount", "refunds, with their dates and amounts"),
      countWords(rows.vouchers.length + rows.gifts.length, "gift card or code, with what is left on it", "gift cards or codes, with what is left on them"),
      countWords(toCome, "gift card from someone else that is still to be sent to them", "gift cards from other people that are still to be sent to them")
    );
  }

  /* In an order that can be started again wherever it stopped: the cards at the provider, the files, and last the rows
     that say where those were. */
  async function clientErase(ctx, args) {
    const client = await ctx.store.get("clients", args.id);
    if (!client) Ops.stop("not_found", "We could not find that client.");
    const rows = await everything(ctx, ctx.store, client);
    stopWhileOpen(await stillOpen(ctx, ctx.store, rows));
    if (!client.sample) for (const card of rows.cards) await People.atProvider(ctx, "admin.client.erase", () => Ops.pay.forget(ctx, card.pm));
    for (const photo of rows.photos) {
      for (const path of [photo.public_path, photo.path]) await removeFile(ctx, path, "A photo could not be removed, so the erasing stopped there. Please try again.");
    }
    const done = await ctx.store.tx(async (tx) => {
      await lockClients(tx, [client]);
      const now = await everything(ctx, tx, client);
      stopWhileOpen(await stillOpen(ctx, tx, now)); // someone may have booked in the meantime
      // The file of a photo added in the meantime is still there, and its row is all that says where.
      const gone = new Set(rows.photos.map((photo) => photo.id));
      if (now.photos.some((photo) => !gone.has(photo.id))) Ops.stop("conflict", "A photo was added at the same moment. Please erase again.");
      const erased = await eraseRows(ctx, tx, client, now);
      return { removed: erased.removed, givenUp: erased.givenUp, kept: keptWords(now, erased.toCome) };
    });
    return Object.assign({ erased: true }, done, {
      message: done.kept.length ? "Everything personal is gone. What stays for the books: " + done.kept.join("; ") + "." : "Everything about this client is gone."
    });
  }

  /* ---------- bringing people over ---------- */

  const IMPORT_ROW = { name: "name?", email: "email?", phone: "phone?", note: "text:4000?", tags: ["text:30", MAX_TAGS, "?"], lastVisit: "date?" };

  async function clientsImport(ctx, args) {
    const staffId = ctx.auth.staff.id;
    return ctx.store.tx(async (tx) => {
      const out = { added: 0, updated: 0, unchanged: 0, skipped: [] };
      for (let at = 0; at < args.rows.length; at += 1) {
        const checked = Ops.valid(IMPORT_ROW, args.rows[at]);
        const row = checked.value || {};
        const why = !checked.ok ? checked.message
          : !row.name && !row.email && !row.phone ? "There is no name, email address or phone number."
            : row.lastVisit && visitMs(ctx, row.lastVisit) > ctx.now() ? "The last visit is in the future." : null;
        if (why) out.skipped.push({ row: at + 1, why });
        else out[await importOne(ctx, tx, row, staffId)] += 1;
      }
      return out;
    });
  }

  function visitMs(ctx, date) {
    return date ? engine().time.toMs(date, 12 * 60, ctx.config.tz) : null;
  }

  /* By email, else by phone. A number shared by two people with two addresses is a family, not one person. */
  async function importMatch(tx, row, emailLc, digits) {
    const byEmail = emailLc ? (await tx.find("clients", { email_lc: emailLc }, { limit: 1 }))[0] : null;
    if (byEmail || !digits) return byEmail || null;
    const same = (await tx.find("clients", { phone_digits: digits, provisional: false }, { order: "created_at" })).filter((known) => !emailLc || !known.email_lc);
    const name = (row.name || "").toLowerCase();
    return same.find((known) => name && (known.name || "").toLowerCase() === name) || same.find((known) => !name || !known.name) || (same.length === 1 && !emailLc ? same[0] : null);
  }

  async function importOne(ctx, tx, row, staffId) {
    const emailLc = row.email ? row.email.toLowerCase() : null;
    const digits = Ops.phoneDigits(ctx, row.phone);
    const last = visitMs(ctx, row.lastVisit);
    const known = await importMatch(tx, row, emailLc, digits);
    // Never marked as agreeing to reminders: they said yes to the old system, not here.
    const id = known ? known.id : (await tx.insert("clients", {
      name: row.name || null, email: row.email || null, email_lc: emailLc, phone: row.phone || null, phone_digits: digits,
      tags: cleanTags(row.tags || []), last_visit_at: last, provisional: false
    })).id;
    const noted = row.note ? await importNote(tx, id, row.note, staffId) : false;
    if (!known) return "added";
    const patch = {};
    if (!known.name && row.name) patch.name = row.name;
    if (!known.email && row.email) Object.assign(patch, { email: row.email, email_lc: emailLc });
    if (!known.phone && row.phone) Object.assign(patch, { phone: row.phone, phone_digits: digits });
    const tags = cleanTags((known.tags || []).concat(row.tags || []));
    if (tags.length > (known.tags || []).length) patch.tags = tags;
    if (last && last > (known.last_visit_at || 0)) patch.last_visit_at = last;
    if (known.provisional) patch.provisional = false;
    if (Object.keys(patch).length) await tx.update("clients", known.id, patch);
    return noted || Object.keys(patch).length ? "updated" : "unchanged";
  }

  /* The same list brought over twice does not write every note twice. */
  async function importNote(tx, clientId, body, staffId) {
    const known = await tx.find("client_notes", { client_id: clientId });
    if (known.some((note) => note.body === body)) return false;
    await tx.insert("client_notes", { client_id: clientId, body, by_staff: staffId });
    return true;
  }

  /* ---------- registered ---------- */

  /* A tablet on the counter is signed in as staff, but it is not a person. The client book is for people. */
  function forPeople(operations) {
    for (const name of Object.keys(operations)) {
      const op = operations[name];
      if (op.who !== "staff") continue;
      const run = op.run;
      op.run = (ctx, args) => {
        if (ctx.auth.staff.role === "station") Ops.stop("not_allowed", "This device can not do that. Sign in as yourself.");
        return run(ctx, args);
      };
    }
    return operations;
  }

  Ops.register(forPeople({
    "admin.clients": { who: "staff", args: { q: "text:80?", sort: "enum:recent|name|visits|spend?", page: "int:1:100000?" }, run: clientsOp },
    // Reading someone's file leaves a trace, so it counts as writing: call() makes the audit row.
    "admin.client.get": { who: "staff", writes: true, args: { id: "id" }, run: clientGet },
    "admin.client.save": {
      who: "staff", writes: true, run: clientSave,
      args: {
        id: "id?", mergeId: "id?", name: "name?", email: "email?", phone: "phone?", address: "address?", summary: "text:2000?",
        tags: ["text:30", MAX_TAGS, "?"], prefs: "json:4000?", marketingOk: "bool?", idem: "uuid?"
      }
    },
    "admin.client.vehicle.save": { who: "staff", writes: true, args: { clientId: "id", vehicle: "vehicle", note: "text:500?", data: "json:4000?" }, run: vehicleSave },
    "admin.client.note.add": { who: "staff", writes: true, args: { clientId: "id", body: "text:4000", pinned: "bool?", idem: "uuid?" }, run: noteAdd },
    "admin.client.note.remove": { who: "staff", writes: true, args: { id: "id" }, run: noteRemove },
    "admin.client.photo.add": {
      who: "staff", writes: true, run: photoAdd,
      args: {
        id: "id?", clientId: "id?", bookingId: "id?", vehicleId: "id?", kind: "enum:before|after|reference?", caption: "text:200?", toClient: "bool?",
        file: "file?", idem: "uuid?"
      }
    },
    "admin.client.photo.remove": { who: "staff", writes: true, args: { id: "id" }, run: photoRemove },
    "admin.client.photo.share": {
      who: "owner", writes: true, run: photoShare,
      args: { id: "id", on: "bool", how: "enum:form|message|spoken?", caption: "text:200?" }
    },
    "admin.client.export": { who: "owner", writes: true, args: { id: "id" }, run: clientExport },
    "admin.client.erase": { who: "owner", writes: true, args: { id: "id" }, run: clientErase },
    "admin.clients.import": { who: "owner", writes: true, args: { rows: ["json:6000", IMPORT_ROWS] }, run: clientsImport },
    "admin.visit.save": { who: "staff", writes: true, args: { bookingId: "id", notes: "text:4000?", data: "json:20000?", toClient: "bool?" }, run: visitSave },
    "manage.picture.add": { who: "public", limit: "picture", writes: true, args: { token: "token", file: "file", caption: "text:200?", idem: "uuid" }, run: pictureAdd },
    "manage.picture.remove": { who: "public", limit: "token", writes: true, args: { token: "token", id: "id" }, run: pictureRemove },
    "gallery.get": { who: "public", args: {}, run: galleryGet }
  }));
})(typeof globalThis !== "undefined" ? globalThis : this);
