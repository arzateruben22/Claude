/* The business core: every stored table, in one place.

   Both stores read this file: store-local.js (device storage) and
   server/store-pg.mjs (Postgres). server/schema.sql must match it, and a
   test compares the two. Change a field here, in schema.sql, and in API.md
   section 6, in the same change.

   Every table has: id (text key), shop_id, created_at, updated_at.
   A store is opened for one shop and can only see that shop's rows.

   append: true   rows are added and never changed or removed.

   Field types
     text   string or null
     int    whole number or null (money is whole cents)
     num    number or null
     bool   true or false
     time   epoch milliseconds or null (timestamptz in Postgres)
     date   "YYYY-MM-DD" or null
     json   object or array or null (jsonb in Postgres)
*/
(function (root) {
  "use strict";

  var T = {
    shops: {
      prefix: null, // id is the shop id from shop.js
      fields: { config: "json", live_queue: "json" }
    },
    staff: {
      prefix: "st",
      fields: { email: "text", name: "text", role: "text", resource_id: "text", active: "bool" },
      defaults: { role: "staff", active: true },
      unique: [["email"]]
    },
    clients: {
      prefix: "cl",
      fields: {
        name: "text", email: "text", email_lc: "text", phone: "text", phone_digits: "text",
        address: "json", summary: "text", tags: "json", prefs: "json",
        marketing_ok: "bool", marketing_at: "time", marketing_source: "text",
        customer_id: "text", last_visit_at: "time", provisional: "bool", sample: "bool"
      },
      defaults: { tags: [], marketing_ok: false, provisional: false, sample: false },
      unique: [["email_lc"]]
    },
    vehicles: {
      prefix: "vh",
      fields: {
        client_id: "text", year: "int", make: "text", model: "text", color: "text", plate: "text",
        size: "text", paint_code: "text", note: "text", data: "json"
      }
    },
    cards: {
      prefix: "cd",
      fields: { client_id: "text", pm: "text", brand: "text", last4: "text", exp_month: "int", exp_year: "int", is_default: "bool", guest: "bool" },
      defaults: { is_default: false, guest: false },
      unique: [["client_id", "pm"]]
    },
    client_notes: {
      prefix: "nt",
      fields: { client_id: "text", body: "text", pinned: "bool", by_staff: "text" },
      defaults: { pinned: false }
    },
    photos: {
      prefix: "ph",
      fields: {
        client_id: "text", booking_id: "text", vehicle_id: "text", kind: "text", caption: "text", path: "text",
        width: "int", height: "int", to_client: "bool", public: "bool", public_path: "text", public_caption: "text", consent: "json", by_staff: "text"
      },
      defaults: { kind: "after", to_client: false, public: false }
    },
    bookings: {
      prefix: "bk",
      fields: {
        ref: "text", client_id: "text", contact: "json", status: "text", mode: "text", start_at: "time", end_at: "time",
        resource_id: "text", party_size: "int", lines: "json", quote: "json", answers: "json", note: "text",
        zone: "text", address: "json", vehicle_id: "text", vehicle: "json", source: "text", hold_until: "time",
        agreed_at: "time", card_id: "text", manage_hash: "text", link_v: "int", idem: "text", idem_args: "text",
        extras: "json", visit_notes: "text", visit_data: "json", cancelled_at: "time", cancel_reason: "text", cancelled_by: "text",
        fee_done: "bool", hold_at: "time", balance_at: "time", moves: "int", repeat_of: "text", ip_hash: "text", sample: "bool"
      },
      defaults: { status: "pending", source: "site", party_size: 1, extras: [], link_v: 1, fee_done: false, moves: 0, sample: false },
      unique: [["idem"], ["manage_hash"], ["ref"]]
    },
    reservations: {
      prefix: "rs",
      fields: {
        resource_id: "text", start_at: "time", end_at: "time", units: "int", capacity: "int", exclusive: "bool",
        booking_id: "text", kind: "text", note: "text", active: "bool"
      },
      // capacity is copied from the resource when the row is made, so the
      // store can check "units in use + new units <= capacity" without the shop config.
      defaults: { units: 1, capacity: 1, exclusive: true, kind: "booking", active: true }
    },
    orders: {
      prefix: "od",
      fields: {
        number: "int", day: "date", client_id: "text", contact: "json", status: "text", pickup_at: "time", ready_at: "time",
        asap: "bool", lines: "json", quote: "json", note: "text", token_hash: "text", link_v: "int", hold_until: "time",
        idem: "text", idem_args: "text", started_at: "time", done_at: "time", cancelled_at: "time", cancel_reason: "text",
        source: "text", ip_hash: "text", sample: "bool"
      },
      defaults: { status: "pending", source: "site", asap: true, link_v: 1, sample: false },
      unique: [["idem"], ["token_hash"]]
    },
    purchases: {
      prefix: "pu",
      fields: {
        client_id: "text", contact: "json", kind: "text", status: "text", detail: "json", quote: "json",
        token_hash: "text", link_v: "int", hold_until: "time", idem: "text", idem_args: "text", ip_hash: "text", sample: "bool"
      },
      defaults: { status: "pending", link_v: 1, sample: false },
      unique: [["idem"], ["token_hash"]]
    },
    payments: {
      prefix: "py",
      fields: {
        client_id: "text", booking_id: "text", order_id: "text", purchase_id: "text", card_id: "text", voucher_id: "text",
        kind: "text", mode: "text", status: "text",
        amount_cents: "int", tip_cents: "int", captured_cents: "int", refunded_cents: "int", goodwill_cents: "int", currency: "text",
        intent_id: "text", charge_id: "text", card_brand: "text", card_last4: "text", lapses_at: "time",
        failure_code: "text", failure_message: "text", tries: "int", disputed: "bool", waived: "bool",
        token_hash: "text", link_v: "int", off_session: "bool",
        by_staff: "text", due_at: "time", settled_at: "time", sample: "bool"
      },
      // goodwill_cents: the part of refunded_cents that went back after the visit or the order was over. It is not owed again.
      // settled_at: when the card was saved, the hold placed or the money taken. For a hold that is taken: that moment.
      defaults: {
        status: "open", amount_cents: 0, tip_cents: 0, captured_cents: 0, refunded_cents: 0, goodwill_cents: 0, currency: "usd",
        tries: 0, disputed: false, waived: false, link_v: 1, off_session: false, sample: false
      },
      unique: [["intent_id"], ["token_hash"]]
    },
    refunds: {
      prefix: "rf",
      fields: { payment_id: "text", amount_cents: "int", reason: "text", status: "text", refund_ref: "text", by_staff: "text" },
      defaults: { status: "pending" }
    },
    stock: {
      prefix: null, // id is the item or pool id
      fields: { left: "int", sold_out: "bool", next_at: "time" },
      defaults: { sold_out: false }
    },
    vouchers: {
      prefix: "vc",
      fields: {
        kind: "text", code_hash: "text", code_hint: "text", link_v: "int", initial_cents: "int", balance_cents: "int",
        service_id: "text", item: "json", uses_left: "int", per_day: "int", purchase_id: "text", membership_id: "text", client_id: "text",
        recipient: "json", message: "text", design: "text", deliver_at: "time", delivered_at: "time", expires_at: "time",
        last_used_at: "time", status: "text", sample: "bool"
      },
      defaults: { kind: "gift", status: "active", link_v: 1, initial_cents: 0, balance_cents: 0, sample: false },
      unique: [["code_hash"]]
    },
    voucher_moves: {
      prefix: "vm",
      append: true,
      fields: { voucher_id: "text", delta_cents: "int", delta_uses: "int", booking_id: "text", order_id: "text", purchase_id: "text", reason: "text", by_staff: "text" },
      defaults: { delta_cents: 0, delta_uses: 0 }
    },
    credits: {
      prefix: "cr",
      append: true,
      // ref makes a grant count once: the invoice id for a renewal, the booking id for a use.
      fields: { client_id: "text", service_id: "text", delta: "int", expires_at: "time", purchase_id: "text", booking_id: "text", membership_id: "text", reason: "text", ref: "text" },
      unique: [["ref"]]
    },
    memberships: {
      prefix: "mb",
      fields: {
        client_id: "text", plan_id: "text", next_plan_id: "text", status: "text", subscription_id: "text",
        period_end: "time", ends_at: "time", purchase_id: "text", card_id: "text", vehicle_id: "text", sample: "bool"
      },
      defaults: { status: "incomplete", sample: false },
      unique: [["subscription_id"]]
    },
    code_uses: {
      prefix: "cu",
      fields: { code: "text", client_id: "text", email_lc: "text", booking_id: "text", order_id: "text", purchase_id: "text" }
    },
    form_answers: {
      prefix: "fa",
      fields: { client_id: "text", booking_id: "text", form_id: "text", version: "int", answers: "json", signed_name: "text", signed_at: "time" }
    },
    waits: {
      prefix: "wt",
      fields: {
        kind: "text", client_id: "text", contact: "json", lines: "json", day: "date", until_day: "date", resource_id: "text", party_size: "int", zone: "text",
        status: "text", told_at: "time", token_hash: "text", link_v: "int", idem: "text", idem_args: "text", sample: "bool"
      },
      // kind: "visit" (a free time on a day) or "stock" (an item that is sold out; its id is in lines).
      // until_day: any day from day to until_day will do. null: that one day.
      defaults: { kind: "visit", status: "waiting", party_size: 1, link_v: 1, sample: false },
      unique: [["idem"], ["token_hash"]]
    },
    messages: {
      prefix: "ms",
      // Only which template and which rows it is about. The text, the links and
      // the codes are made at the moment of sending and never stored.
      fields: {
        channel: "text", template: "text", to_email: "text", to_phone: "text", data: "json",
        booking_id: "text", order_id: "text", purchase_id: "text", payment_id: "text", voucher_id: "text", session_id: "text", client_id: "text",
        send_after: "time", sent_at: "time", status: "text", error: "text", tries: "int", once: "text", sample: "bool"
      },
      // once: a key that lets a message be queued only one time, for example "reminder:bk_...".
      defaults: { channel: "email", status: "queued", tries: 0, sample: false },
      unique: [["once"]]
    },
    sessions: {
      prefix: "ss",
      fields: { kind: "text", subject_id: "text", token_hash: "text", expires_at: "time", used_at: "time", seen_at: "time", idle_minutes: "int", tries: "int" },
      defaults: { tries: 0 },
      unique: [["token_hash"]]
    },
    audit: {
      prefix: "au",
      append: true,
      fields: { actor: "text", staff_id: "text", action: "text", target: "text", detail: "json" },
      defaults: { actor: "staff" }
    },
    events: {
      prefix: null, // id is the payment provider's event id
      append: true,
      fields: { type: "text" }
    },
    counters: {
      prefix: null, // id is the counter name
      fields: { value: "int" },
      defaults: { value: 0 }
    },
    rate: {
      prefix: null, // id is the limiter key
      fields: { window_start: "time", count: "int" },
      defaults: { count: 0 }
    }
  };

  // Fields every table has, in this order.
  var COMMON = { id: "text", shop_id: "text", created_at: "time", updated_at: "time" };

  root.CoreTables = {
    tables: T,
    common: COMMON,
    names: Object.keys(T),
    /* All fields of a table, common ones first. */
    fields: function (name) {
      var t = T[name];
      if (!t) throw new Error("CoreTables: no table called " + name);
      var out = {}, k;
      for (k in COMMON) out[k] = COMMON[k];
      for (k in t.fields) out[k] = t.fields[k];
      return out;
    },
    /* Booking statuses that keep their reservations. */
    liveBookingStatuses: ["pending", "confirmed", "arrived", "done"]
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
