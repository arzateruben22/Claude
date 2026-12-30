/* The business core: the rules (global CoreEngine). API.md sections 4 and 5.

   Prices, discounts, tax, tips, deposits, card holds, fees, opening hours,
   free times, pickup times and every word that is sent. All of it is pure:
   no storage, no network, and no clock (the caller passes nowMs), so the page
   and the server always get the same answer.

   How the file is laid out
     1. small helpers          5. quote and the policy words
     2. time                   6. free times: need, slots, days, place
     3. shop.js checks         7. pickup and the live line
     4. hours and zones        8. cancelling, no-shows, what is due
                               9. messages

   Two kinds of failure. A mistake in shop.js, or a call without nowMs, throws
   an Error: somebody has to fix the code. Bad input from a customer never
   throws: the function returns { ok: false, error }. Inside, stop() carries
   such a refusal up to answer(), which turns it into that result. */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------------
  // 1. Small helpers
  // ---------------------------------------------------------------------

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const DAY_MINUTES = 24 * 60;

  const CARD_MIN_CENTS = 50; // a card can not be charged less
  const MAX_TOTAL_CENTS = 99999999; // the most one card payment can carry (eight digits)
  const MAX_LINES = 40;
  const HOLD_NOW_MS = 5 * DAY; // a visit this close gets its hold at the payment step
  const HOLD_LEAD_MAX_HOURS = 96; // a bank may drop a hold after 5 days, so never earlier than this
  const LOOK_AHEAD_DAYS = 14; // how far open() looks for the next opening
  const COUNTER_STEP = 5; // staff may book any five minutes
  const COUNTER_DAYS = 366;
  const LATEST_MINUTE = 48 * 60; // hours may run past midnight, never past the next day

  const KINDS = ["booking", "order", "gift", "pack", "plan", "code"];
  const MODES = ["appointment", "table", "session", "day", "days"];
  const POLICY_TYPES = ["none", "card", "hold", "deposit", "prepay"]; // from loosest to strictest

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isWhole(value) {
    return typeof value === "number" && Number.isSafeInteger(value);
  }

  function has(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function given(value) {
    return value !== undefined && value !== null;
  }

  function sum(list, pick) {
    let total = 0;
    for (const entry of list) total += pick(entry);
    return total;
  }

  function unique(list) {
    return Array.from(new Set(list));
  }

  /* A deep copy of plain data. The index is left out: normalize builds it
     again, so that it always points at the copy and not at the original. */
  function copy(value, isTop) {
    if (Array.isArray(value)) return value.map((entry) => copy(entry));
    if (!isObject(value)) return value;
    const out = {};
    for (const key of Object.keys(value)) {
      if (key === "__proto__" || (isTop && key === "index")) continue;
      out[key] = copy(value[key]);
    }
    return out;
  }

  /* a x b / c, rounded half up, exact whatever the size. Never negative input. */
  function share(a, b, c) {
    if (!c) return 0;
    const top = BigInt(a) * BigInt(b);
    const under = BigInt(c);
    return Number((top * BigInt(2) + under) / (under * BigInt(2)));
  }

  /* Percentages may have decimals (7.75, 8.875). They are counted in millionths
     so that half a cent is found exactly and not by floating point luck. */
  function percentUnits(percent) {
    return Math.round(percent * 10000);
  }

  function percentOf(cents, percent) {
    return share(cents, percentUnits(percent), 1000000);
  }

  /* An expected refusal, on its way up to answer(). Not an Error on purpose. */
  function stop(code, message, field, more) {
    throw { refusal: true, code: code, message: message, field: field || null, more: more || null };
  }

  /* Runs fn. A refusal becomes a result through shape(); anything else is a bug and goes on up. */
  function answer(fn, shape) {
    try {
      return fn();
    } catch (error) {
      if (error && error.refusal === true) return shape(error);
      throw error;
    }
  }

  function quoteError(refusal) {
    return { ok: false, error: { code: refusal.code, message: refusal.message, field: refusal.field } };
  }

  function placeError(refusal) {
    return Object.assign({ ok: false, code: refusal.code, message: refusal.message, field: refusal.field }, refusal.more || {});
  }

  /* An entry of one of the shop's lists by id. Works with and without the index,
     so the public copy of the shop can be used too. */
  function lookup(config, list, id) {
    if (typeof id !== "string") return null;
    if (config.index && config.index[list]) return has(config.index[list], id) ? config.index[list][id] : null;
    return (config[list] || []).find((entry) => entry.id === id) || null;
  }

  /* "a", "a and b", "a, b and c" */
  function joinWords(words) {
    if (words.length < 2) return words.join("");
    return words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
  }

  function plural(count, one, many) {
    return count + " " + (count === 1 ? one : many || one + "s");
  }

  // Money in words. Formatters are slow to make and are asked for thousands of times.
  const formatters = new Map();

  function formatter(key, make) {
    let found = formatters.get(key);
    if (!found) {
      found = make();
      formatters.set(key, found);
    }
    return found;
  }

  /* Some browsers put a narrow or fixed space inside "2:30 PM". Everything here uses a plain one. */
  function plainSpaces(text) {
    return text.replace(/[\u00a0\u202f\u2009]/g, " ");
  }

  /* A text message of plain signs holds 160 of them. With one curly quote or one long dash in it, it holds 70. */
  function phoneSigns(text) {
    return text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, "\"").replace(/[\u2010-\u2015]/g, "-").replace(/\u2026/g, "...");
  }

  function moneyText(cents, config, digits) {
    if (!isWhole(cents)) return "";
    const locale = (config && config.locale) || "en-US";
    const currency = (config && config.currency) || "USD";
    const format = formatter("money|" + locale + "|" + currency + "|" + digits, () =>
      new Intl.NumberFormat(locale, { style: "currency", currency: currency, minimumFractionDigits: digits, maximumFractionDigits: digits }));
    return plainSpaces(format.format(cents / 100));
  }

  function money(cents, config) {
    return moneyText(cents, config, cents % 100 === 0 ? 0 : 2);
  }

  function moneyExact(cents, config) {
    return moneyText(cents, config, 2);
  }

  // ---------------------------------------------------------------------
  // 2. Time
  // ---------------------------------------------------------------------

  const QUARTER = 15 * MINUTE; // clocks only ever change on a quarter hour
  const OFFSETS_KEPT = 20000;
  const offsets = new Map(); // time zone -> Map(quarter hour -> offset in ms)

  /* How far the zone's clock is ahead of UTC at this moment. Asking Intl is slow
     and a month of openings asks thousands of times, so answers are kept. */
  function offsetAt(ms, tz) {
    let known = offsets.get(tz);
    if (!known) {
      known = new Map();
      offsets.set(tz, known);
    }
    const quarter = Math.floor(ms / QUARTER);
    let offset = known.get(quarter);
    if (offset === undefined) {
      if (known.size > OFFSETS_KEPT) known.clear();
      offset = readOffset(quarter * QUARTER, tz);
      known.set(quarter, offset);
    }
    return offset;
  }

  function readOffset(ms, tz) {
    const format = formatter("offset|" + tz, () => new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric"
    }));
    const read = {};
    for (const part of format.formatToParts(ms)) read[part.type] = Number(part.value);
    return Date.UTC(read.year, read.month - 1, read.day, read.hour, read.minute, read.second) - ms;
  }

  function two(number) {
    return (number < 10 ? "0" : "") + number;
  }

  function dateText(y, m, d) {
    return String(y).padStart(4, "0") + "-" + two(m) + "-" + two(d);
  }

  function parts(ms, tz) {
    const local = new Date(ms + offsetAt(ms, tz));
    const y = local.getUTCFullYear();
    const m = local.getUTCMonth() + 1;
    const d = local.getUTCDate();
    const hh = local.getUTCHours();
    const mm = local.getUTCMinutes();
    return { date: dateText(y, m, d), minutes: hh * 60 + mm, dow: local.getUTCDay(), y: y, m: m, d: d, hh: hh, mm: mm };
  }

  /* The date at midnight UTC, only ever used to count days. NaN for a day that does not exist. */
  function dayNumber(date) {
    // Asked for every possible start of every day, so it is counted here and no Date is made.
    if (typeof date !== "string" || date.length !== 10 || date[4] !== "-" || date[7] !== "-") return NaN;
    const y = digitsAt(date, 0, 4);
    const m = digitsAt(date, 5, 7);
    const d = digitsAt(date, 8, 10);
    if (!(y >= 100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m))) return NaN;
    // The year is counted from March, so that a leap day is its last day. 719468 days go from there to 1970.
    const year = m > 2 ? y : y - 1;
    const months = m > 2 ? m - 3 : m + 9;
    const days = 365 * year + Math.floor(year / 4) - Math.floor(year / 100) + Math.floor(year / 400) + Math.floor((153 * months + 2) / 5) + d - 1;
    return (days - 719468) * DAY;
  }

  /* The number written from one place in a text to another, or NaN when anything else than a digit is there. */
  function digitsAt(text, from, to) {
    let number = 0;
    for (let i = from; i < to; i += 1) {
      const digit = text.charCodeAt(i) - 48;
      if (digit < 0 || digit > 9) return NaN;
      number = number * 10 + digit;
    }
    return number;
  }

  function daysInMonth(y, m) {
    if (m === 2) return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28;
    return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
  }

  function isDate(value) {
    return !Number.isNaN(dayNumber(value));
  }

  function dowOf(date) {
    return new Date(dayNumber(date)).getUTCDay();
  }

  function toMs(date, minutes, tz) {
    const day = dayNumber(date);
    if (Number.isNaN(day)) throw new Error("CoreEngine.time.toMs needs a real date as YYYY-MM-DD");
    const local = day + minutes * MINUTE;
    // The offset a day earlier and a day later. They differ only next to a clock change.
    const before = offsetAt(local - DAY, tz);
    const after = offsetAt(local + DAY, tz);
    const early = local - before;
    const late = local - after;
    const earlyHolds = offsetAt(early, tz) === before;
    const lateHolds = offsetAt(late, tz) === after;
    if (earlyHolds && lateHolds) return Math.min(early, late); // a repeated time: the first one
    if (lateHolds) return late;
    return early; // the normal case, and a missing time, which moves forward by the gap
  }

  function addDays(date, n) {
    const moved = new Date(dayNumber(date) + n * DAY);
    return dateText(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
  }

  function daysBetween(from, to) {
    return Math.round((dayNumber(to) - dayNumber(from)) / DAY);
  }

  function today(tz, nowMs) {
    return parts(nowMs, tz).date;
  }

  const LABEL_STYLES = {
    time: { hour: "numeric", minute: "2-digit" },
    day: { weekday: "short", month: "short", day: "numeric" },
    date: { year: "numeric", month: "long", day: "numeric" },
    weekday: { weekday: "long" }
  };

  function format(ms, tz, locale, style) {
    const made = formatter("time|" + locale + "|" + tz + "|" + style, () =>
      new Intl.DateTimeFormat(locale, Object.assign({ timeZone: tz }, LABEL_STYLES[style])));
    return plainSpaces(made.format(ms));
  }

  function label(ms, tz, locale, style) {
    const place = locale || "en-US";
    if (style === "full") return format(ms, tz, place, "day") + " at " + format(ms, tz, place, "time");
    return format(ms, tz, place, LABEL_STYLES[style] ? style : "time");
  }

  /* A time of day in words, as short as it goes: "10 AM", "2:30 PM". Minutes may pass midnight. */
  function clockText(minutes, locale) {
    const place = locale || "en-US";
    const uses24 = formatter("cycle|" + place, () => {
      const cycle = new Intl.DateTimeFormat(place, { hour: "numeric" }).resolvedOptions().hourCycle;
      return { yes: cycle === "h23" || cycle === "h24" };
    }).yes;
    const whole = minutes % 60 === 0 && !uses24; // "19" alone is not a time anywhere
    const made = formatter("clock|" + place + "|" + whole, () =>
      new Intl.DateTimeFormat(place, whole ? { timeZone: "UTC", hour: "numeric" } : { timeZone: "UTC", hour: "numeric", minute: "2-digit" }));
    return plainSpaces(made.format((minutes % DAY_MINUTES) * MINUTE));
  }

  const CLOCK_SHAPE = /^(\d{1,2}):([0-5]\d)$/;

  /* "HH:MM" to minutes, or NaN. "26:00" is 2 AM the next morning. */
  function clockMinutes(value) {
    const found = typeof value === "string" ? CLOCK_SHAPE.exec(value) : null;
    if (!found) return NaN;
    const minutes = Number(found[1]) * 60 + Number(found[2]);
    return minutes <= LATEST_MINUTE ? minutes : NaN;
  }

  // ---------------------------------------------------------------------
  // 3. Checking shop.js
  // ---------------------------------------------------------------------

  const ID_SHAPE = /^[a-z0-9][a-z0-9-]{0,39}$/;
  const CODE_SHAPE = /^[A-Za-z0-9][A-Za-z0-9-]{1,39}$/;
  const COLOUR_SHAPE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const QUESTION_TYPES = ["text", "long", "choice", "number", "check", "map"];
  const FEE_WORDS = "\"deposit\", \"hold\", { percent }, { cents }, { perGuestCents } or null";

  function show(value) {
    if (value === undefined) return "nothing";
    let text;
    try {
      text = JSON.stringify(value);
    } catch (error) {
      text = String(value);
    }
    if (text === undefined) text = String(value);
    return text.length > 60 ? text.slice(0, 57) + "..." : text;
  }

  function wrong(path, must, got) {
    const tail = arguments.length > 2 ? " (got " + show(got) + ")" : "";
    throw new Error("shop.js: " + path + " " + must + tail);
  }

  // One small check per kind of value. Each returns the value, or the default when it is missing.
  const check = {
    text: function (path, value, fallback) {
      if (!given(value)) return fallback;
      if (typeof value !== "string") wrong(path, "must be text", value);
      return value;
    },
    needText: function (path, value) {
      if (typeof value !== "string" || !value.trim()) wrong(path, "must be filled in", value);
      return value;
    },
    bool: function (path, value, fallback) {
      if (!given(value)) return fallback;
      if (typeof value !== "boolean") wrong(path, "must be true or false", value);
      return value;
    },
    cents: function (path, value, fallback) {
      if (!given(value) && fallback !== undefined) return fallback;
      if (!isWhole(value)) wrong(path, "must be whole cents", value);
      if (value < 0) wrong(path, "can not be negative", value);
      return value;
    },
    whole: function (path, value, min, fallback) {
      if (!given(value) && fallback !== undefined) return fallback;
      if (!isWhole(value) || value < min) wrong(path, "must be a whole number, " + min + " or more", value);
      return value;
    },
    minutes: function (path, value) {
      if (!isWhole(value) || value <= 0) wrong(path, "must be whole minutes, 1 or more", value);
      return value;
    },
    percent: function (path, value) {
      if (typeof value !== "number" || !(value >= 0 && value <= 100)) wrong(path, "must be a percentage from 0 to 100", value);
      return value;
    },
    oneOf: function (path, value, allowed, fallback) {
      if (!given(value) && fallback !== undefined) return fallback;
      if (!allowed.includes(value)) wrong(path, "must be one of " + allowed.join(", "), value);
      return value;
    },
    date: function (path, value) {
      if (!isDate(value)) wrong(path, "must be a real date as YYYY-MM-DD", value);
      return value;
    },
    clock: function (path, value, fallback) {
      if (!given(value) && fallback !== undefined) return fallback;
      if (Number.isNaN(clockMinutes(value))) wrong(path, "must be a time as HH:MM", value);
      return value;
    },
    list: function (path, value, fallback) {
      if (!given(value)) return fallback === undefined ? [] : fallback;
      if (!Array.isArray(value)) wrong(path, "must be a list", value);
      return value;
    },
    object: function (path, value, fallback) {
      if (!given(value)) return fallback;
      if (!isObject(value)) wrong(path, "must be a group of fields in { }", value);
      return value;
    },
    https: function (path, value) {
      if (!given(value)) return null;
      let url = null;
      try {
        url = new URL(value);
      } catch (error) {
        url = null;
      }
      if (typeof value !== "string" || !url || url.protocol !== "https:" || !url.hostname) wrong(path, "must be an https address", value);
      return value;
    },
    id: function (path, value) {
      if (typeof value !== "string" || !ID_SHAPE.test(value)) {
        wrong(path, "must be small letters, numbers and dashes, 40 at most", value);
      }
      return value;
    },
    days: function (path, value) {
      if (!given(value)) return null;
      if (!Array.isArray(value)) wrong(path, "must be a list of weekdays, 0 (Sunday) to 6", value);
      value.forEach((day, i) => {
        if (!isWhole(day) || day < 0 || day > 6) wrong(path + "[" + i + "]", "must be a weekday, 0 (Sunday) to 6", day);
      });
      return value;
    },
    refs: function (path, value, known, what) {
      const list = check.list(path, value);
      list.forEach((id, i) => check.ref(path + "[" + i + "]", id, known, what));
      return list;
    },
    ref: function (path, id, known, what) {
      if (typeof id !== "string" || !known.has(id)) wrong(path, "names " + what + " that is not in shop.js", id);
      return id;
    }
  };

  /* A path of this same site: "account.html" yes, "https://..." or "//..." or "../.." no. "" is the first page. */
  function checkSitePath(path, value) {
    if (typeof value !== "string" || /^[a-z][a-z0-9+.-]*:/i.test(value) || /^[\\/]/.test(value) || /[\s<>"'\\]/.test(value) ||
      value.split(/[/?#]/).includes("..")) {
      wrong(path, "must be a path inside the site, like account.html", value);
    }
    return value;
  }

  /* A list of things with ids: every one a group of fields, every id well formed and used once. */
  function checkIds(path, list) {
    const seen = new Set();
    list.forEach((entry, i) => {
      const at = path + "[" + i + "]";
      if (!isObject(entry)) wrong(at, "must be a group of fields in { }", entry);
      check.id(at + ".id", entry.id);
      if (seen.has(entry.id)) wrong(at + ".id", "is used twice in " + path, entry.id);
      seen.add(entry.id);
    });
    return seen;
  }

  function oneRange(path, value) {
    if (!Array.isArray(value) || value.length !== 2) wrong(path, "must be an opening and a closing time, like [\"10:00\",\"19:00\"]", value);
    const ends = value.map((end) => (typeof end === "number" ? end : clockMinutes(end)));
    ends.forEach((end, i) => {
      if (!isWhole(end) || end < 0 || end > LATEST_MINUTE) wrong(path + "[" + i + "]", "must be a time as HH:MM", value[i]);
    });
    if (ends[0] >= DAY_MINUTES) wrong(path + "[0]", "must open before midnight", value[0]);
    if (ends[1] <= ends[0]) wrong(path, "must close after it opens. Use \"26:00\" for 2 AM the next day", value);
    return ends;
  }

  /* One day's hours: null, one range, or a list of ranges in order. Already checked hours pass through. */
  function dayHours(path, value) {
    if (!given(value)) return [];
    if (!Array.isArray(value)) wrong(path, "must be null or a list of times", value);
    if (value.length === 0) return [];
    if (!Array.isArray(value[0])) return [oneRange(path, value)];
    const ranges = value.map((range, i) => oneRange(path + "[" + i + "]", range));
    for (let i = 1; i < ranges.length; i += 1) {
      if (ranges[i][0] < ranges[i - 1][1]) wrong(path + "[" + i + "]", "must start after the range before it ends", value[i]);
    }
    return ranges;
  }

  /* A week of hours. null means not known, which is not the same as closed: a day left out of a
     week that is given counts as closed, because offering a day the shop is shut is the worse mistake. */
  function weekHours(path, value) {
    if (!given(value)) return null;
    if (!isObject(value)) wrong(path, "must list the weekdays 0 to 6", value);
    const keys = Object.keys(value);
    if (!keys.length) return null;
    keys.forEach((key) => {
      if (!/^[0-6]$/.test(key)) wrong(path + "." + key, "is not a weekday, 0 (Sunday) to 6");
    });
    const week = {};
    for (let dow = 0; dow < 7; dow += 1) week[dow] = dayHours(path + "[" + dow + "]", value[dow]);
    return week;
  }

  // --- policy ---

  function checkFee(path, value) {
    if (!given(value)) return null;
    if (value === "deposit" || value === "hold") return value;
    if (!isObject(value)) wrong(path, "must be " + FEE_WORDS, value);
    const kinds = ["percent", "cents", "perGuestCents"].filter((key) => given(value[key]));
    if (kinds.length !== 1) wrong(path, "must be " + FEE_WORDS, value);
    if (kinds[0] === "percent") check.percent(path + ".percent", value.percent);
    else check.cents(path + "." + kinds[0], value[kinds[0]]);
    return value;
  }

  /* The fields that are there, checked one by one. Used for whole policies and for the
     few fields a service lays over the shop's. */
  function checkPolicyFields(path, policy) {
    if (!isObject(policy)) wrong(path, "must be a group of fields in { }", policy);
    if (given(policy.type)) check.oneOf(path + ".type", policy.type, POLICY_TYPES);
    if (given(policy.depositPercent)) check.percent(path + ".depositPercent", policy.depositPercent);
    if (given(policy.depositPercent) && given(policy.depositCents)) wrong(path, "must have depositPercent or depositCents, not both");
    if (given(policy.holdCents) && given(policy.holdPerGuestCents)) wrong(path, "must have holdCents or holdPerGuestCents, not both");
    for (const key of ["depositCents", "holdCents", "holdPerGuestCents"]) {
      if (!given(policy[key])) continue;
      check.cents(path + "." + key, policy[key]);
      if (policy[key] < CARD_MIN_CENTS) wrong(path + "." + key, "must be 50 cents or more, the least a card can take", policy[key]);
    }
    for (const key of ["cancelHours", "balanceHours"]) {
      if (given(policy[key])) check.whole(path + "." + key, policy[key], key === "balanceHours" ? 1 : 0);
    }
    if (given(policy.holdLeadHours)) check.whole(path + ".holdLeadHours", policy.holdLeadHours, 1);
    if (given(policy.graceMinutes)) check.whole(path + ".graceMinutes", policy.graceMinutes, 0);
    if (given(policy.releaseOn)) check.oneOf(path + ".releaseOn", policy.releaseOn, ["checkout", "arrived"]);
    for (const key of ["lateFee", "noShow"]) {
      if (has(policy, key)) policy[key] = checkFee(path + "." + key, policy[key]);
    }
    if (given(policy.withCredit)) {
      check.object(path + ".withCredit", policy.withCredit);
      for (const key of ["lateFee", "noShow"]) {
        if (has(policy.withCredit, key)) policy.withCredit[key] = checkFee(path + ".withCredit." + key, policy.withCredit[key]);
      }
    }
    if (given(policy.under)) {
      check.object(path + ".under", policy.under);
      check.cents(path + ".under.cents", policy.under.cents);
      if (!given(policy.under.type)) wrong(path + ".under.type", "must be one of " + POLICY_TYPES.join(", "), policy.under.type);
      if (given(policy.under.under)) wrong(path + ".under.under", "can not be nested");
      checkPolicyFields(path + ".under", policy.under);
    }
  }

  function checkPolicyComplete(path, policy) {
    if (policy.type === "deposit" && !given(policy.depositPercent) && !given(policy.depositCents)) {
      wrong(path, "needs depositPercent or depositCents for type \"deposit\"");
    }
    if (policy.type === "hold" && !given(policy.holdCents) && !given(policy.holdPerGuestCents)) {
      wrong(path, "needs holdCents or holdPerGuestCents for type \"hold\"");
    }
  }

  const POLICY_DEFAULTS = {
    depositPercent: null, depositCents: null, holdCents: null, holdPerGuestCents: null, holdLeadHours: 72, cancelHours: 24, graceMinutes: 0, releaseOn: "checkout",
    lateFee: null, noShow: null, balanceHours: null, under: null, withCredit: null
  };

  /* A policy that stands on its own: every field filled in. */
  function wholePolicy(path, value) {
    if (!given(value)) return { type: "none" };
    checkPolicyFields(path, value);
    if (!given(value.type)) wrong(path + ".type", "must be one of " + POLICY_TYPES.join(", "), value.type);
    if (value.type === "none") return value;
    const policy = Object.assign({}, value);
    for (const key of Object.keys(POLICY_DEFAULTS)) {
      if (!given(policy[key])) policy[key] = POLICY_DEFAULTS[key];
    }
    checkPolicyComplete(path, policy);
    return policy;
  }

  /* Lays the fields that are there over a base. A deposit in cents replaces one in percent, and so on. */
  function layOver(base, over) {
    const out = Object.assign({}, base);
    for (const pair of [["depositPercent", "depositCents"], ["holdCents", "holdPerGuestCents"]]) {
      if (given(over[pair[0]]) || given(over[pair[1]])) {
        out[pair[0]] = null;
        out[pair[1]] = null;
      }
    }
    for (const key of Object.keys(over)) {
      if (over[key] !== undefined) out[key] = over[key];
    }
    return out;
  }

  /* The policy of a service before anyone's total is known: its own, or its fields over the shop's. */
  function policyOf(config, service) {
    const base = config.policy || { type: "none" };
    if (!service || !service.policy) return base;
    return service.policy.type ? service.policy : layOver(base, service.policy);
  }

  /* policy.under takes the policy's place when the total is small. The number of hours to cancel and any
     amount it does not give come from the policy it replaces. The fees do not: a fee is never carried over unsaid. */
  function underPolicy(policy) {
    const under = Object.assign({}, policy.under);
    delete under.cents;
    for (const key of Object.keys(under)) {
      if (under[key] === null) delete under[key];
    }
    return layOver(Object.assign({}, policy, { lateFee: null, noShow: null, balanceHours: null, under: null }), under);
  }

  function checkResolvedPolicies(config) {
    const seen = [["policy", config.policy]];
    config.services.forEach((service, i) => {
      if (service.policy) seen.push(["services[" + i + "].policy", policyOf(config, service)]);
    });
    for (const [path, policy] of seen) {
      checkPolicyComplete(path, policy);
      if (policy.under) checkPolicyComplete(path + ".under", underPolicy(policy));
    }
  }

  // --- the parts of a shop ---

  function checkVariants(config) {
    checkIds("variants", config.variants);
    config.variants.forEach((variant, i) => {
      const at = "variants[" + i + "]";
      check.needText(at + ".name", variant.name);
      variant.choices = check.list(at + ".choices", variant.choices);
      if (!variant.choices.length) wrong(at + ".choices", "must have at least one choice");
      checkIds(at + ".choices", variant.choices);
      variant.choices.forEach((choice, j) => {
        const path = at + ".choices[" + j + "]";
        check.needText(path + ".name", choice.name);
        choice.addCents = check.cents(path + ".addCents", choice.addCents, 0);
        choice.addMinutes = check.whole(path + ".addMinutes", choice.addMinutes, 0, 0);
        choice.addDays = check.whole(path + ".addDays", choice.addDays, 0, 0);
      });
    });
  }

  function checkOptions(config) {
    checkIds("options", config.options);
    config.options.forEach((option, i) => {
      const at = "options[" + i + "]";
      check.needText(at + ".name", option.name);
      option.priceCents = check.cents(at + ".priceCents", option.priceCents);
      option.minutes = check.whole(at + ".minutes", option.minutes, 0, 0);
      option.addDays = check.whole(at + ".addDays", option.addDays, 0, 0);
      option.desc = check.text(at + ".desc", option.desc, "");
      option.flat = check.bool(at + ".flat", option.flat, false);
      option.hidden = check.bool(at + ".hidden", option.hidden, false);
    });
  }

  function checkQty(path, value, fallback) {
    if (!given(value)) return fallback;
    check.object(path, value);
    const qty = Object.assign({}, value);
    qty.min = check.whole(path + ".min", qty.min, 1, 1);
    qty.max = check.whole(path + ".max", qty.max, 1, Math.max(10, qty.min));
    qty.step = check.whole(path + ".step", qty.step, 1, 1);
    qty.label = check.text(path + ".label", qty.label, "");
    if (qty.max < qty.min) wrong(path + ".max", "must be at least " + path + ".min", qty.max);
    return qty;
  }

  function checkTiers(path, value) {
    if (!given(value)) return null;
    check.list(path, value);
    if (!value.length) return null;
    value.forEach((tier, i) => {
      const at = path + "[" + i + "]";
      if (!Array.isArray(tier) || tier.length !== 2) wrong(at, "must be [quantity, price in cents]", tier);
      check.whole(at + "[0]", tier[0], 1);
      check.cents(at + "[1]", tier[1]);
      if (i > 0 && tier[0] <= value[i - 1][0]) wrong(at + "[0]", "must be more than the quantity before it", tier[0]);
    });
    return value;
  }

  /* What a service and an item have in common: options, choice rules, variants, quantity prices. */
  function checkSellable(path, thing, sets) {
    thing.group = check.text(path + ".group", thing.group, "");
    thing.desc = check.text(path + ".desc", thing.desc, "");
    thing.hidden = check.bool(path + ".hidden", thing.hidden, false);
    thing.options = check.refs(path + ".options", thing.options, sets.options, "an option");
    thing.groups = check.list(path + ".groups", thing.groups);
    checkIds(path + ".groups", thing.groups);
    thing.groups.forEach((group, i) => {
      const at = path + ".groups[" + i + "]";
      check.needText(at + ".name", group.name);
      group.options = check.refs(at + ".options", group.options, sets.options, "an option");
      group.min = check.whole(at + ".min", group.min, 0, 0);
      group.max = check.whole(at + ".max", group.max, 1, null);
      if (group.max !== null && group.max < group.min) wrong(at + ".max", "must be at least " + at + ".min", group.max);
      if (group.min > group.options.length) wrong(at + ".min", "asks for more options than the group has", group.min);
    });
    thing.variants = check.refs(path + ".variants", thing.variants, sets.variants, "a variant");
    const choices = new Set();
    for (const id of thing.variants) sets.byVariant[id].choices.forEach((choice) => choices.add(choice.id));
    thing.variantAdds = check.object(path + ".variantAdds", thing.variantAdds, {});
    for (const id of Object.keys(thing.variantAdds)) {
      const at = path + ".variantAdds." + id;
      if (!choices.has(id)) wrong(at, "names a choice that none of its variants has");
      const add = check.object(at, thing.variantAdds[id], {});
      if (given(add.addCents)) check.cents(at + ".addCents", add.addCents);
      if (given(add.addMinutes)) check.whole(at + ".addMinutes", add.addMinutes, 0);
      if (given(add.addDays)) check.whole(at + ".addDays", add.addDays, 0);
      thing.variantAdds[id] = add;
    }
    thing.tiers = checkTiers(path + ".tiers", thing.tiers);
    thing.dates = checkDates(path + ".dates", thing.dates);
  }

  /* Sold only between two days, both included. One of the two may be left out. */
  function checkDates(path, value) {
    if (!given(value)) return null;
    check.object(path, value);
    const dates = Object.assign({}, value);
    for (const key of ["from", "until"]) dates[key] = given(dates[key]) ? check.date(path + "." + key, dates[key]) : null;
    if (!dates.from && !dates.until) wrong(path, "must have from, until or both");
    if (dates.from && dates.until && dates.until < dates.from) wrong(path + ".until", "must not be before " + path + ".from", dates.until);
    return dates;
  }

  /* The price. A business that is still being set up may leave one out: the page shows a note
     and quote refuses to sell it. A made-up business has no excuse. */
  function checkPrice(path, value, config) {
    if (!given(value) && !config.demo) return null;
    return check.cents(path, value);
  }

  /* The server refuses any argument with one of these names, so that a card number is never typed into it.
     A question called that could be shown but its answer never sent. */
  const CARD_WORDS = ["card", "number", "cvc", "cvv", "exp", "expiry", "cardnumber"];

  function checkNotCard(path, list) {
    list.forEach((entry, i) => {
      // The server reads "card-number" as "cardnumber".
      if (CARD_WORDS.includes(String(entry.id).toLowerCase().replace(/[^a-z0-9]/g, ""))) wrong(path + "[" + i + "].id", "can not be " + joinWords(CARD_WORDS).replace(" and ", " or ") + ", because the server refuses those names", entry.id);
    });
  }

  function checkFields(path, value) {
    const list = check.list(path, value);
    checkIds(path, list);
    checkNotCard(path, list);
    list.forEach((field, i) => {
      const at = path + "[" + i + "]";
      check.needText(at + ".label", field.label);
      field.type = check.oneOf(at + ".type", field.type, QUESTION_TYPES, "text");
      field.required = check.bool(at + ".required", field.required, false);
      if (given(field.choices)) check.list(at + ".choices", field.choices);
      if (field.type !== "map") return;
      // A page draws from the figure when the question has one, and answers with the ids it finds there.
      const figure = isObject(field.figure) ? field.figure : {};
      const named = (list) => (Array.isArray(list) ? list.filter(isObject) : []);
      named(figure.views).forEach((view, j) => checkNotCard(at + ".figure.views[" + j + "].parts", named(view.parts)));
      checkNotCard(at + ".figure.marks", named(figure.marks));
      for (const [key, what] of [["parts", "the places on the picture"], ["marks", "what can be marked there"]]) {
        // With neither, the site draws the picture and knows its own places.
        if (!given(field.parts) && !given(field.marks)) continue;
        if (!Array.isArray(field[key]) || !field[key].length) wrong(at + "." + key, "must list " + what + ", like { id: \"neck\", name: \"Neck\" }", field[key]);
        checkIds(at + "." + key, field[key]);
        checkNotCard(at + "." + key, field[key]); // the answer is { <part id>: <mark id> }
        field[key].forEach((entry, j) => check.needText(at + "." + key + "[" + j + "].name", entry.name));
      }
    });
    return list;
  }

  function checkOnly(path, value) {
    if (!given(value)) return null;
    check.object(path, value);
    const only = Object.assign({}, value);
    only.days = check.days(path + ".days", only.days);
    only.from = check.clock(path + ".from", only.from, null);
    only.to = check.clock(path + ".to", only.to, null);
    if (only.from !== null && only.to !== null && clockMinutes(only.to) <= clockMinutes(only.from)) {
      wrong(path + ".to", "must be after " + path + ".from", only.to);
    }
    only.outside = check.bool(path + ".outside", only.outside, false);
    if (only.outside && (only.from === null || only.to === null)) wrong(path, "needs from and to when outside is true");
    return only;
  }

  /* One time for every day, or a time by weekday. A weekday left out has no last start of its own. */
  function checkLastStart(path, value) {
    if (!isObject(value)) return check.clock(path, value, null);
    const times = {};
    for (const dow of Object.keys(value)) {
      if (!/^[0-6]$/.test(dow)) wrong(path + "." + dow, "is not a weekday, 0 (Sunday) to 6");
      times[dow] = check.clock(path + "[" + dow + "]", value[dow], null);
    }
    return times;
  }

  function checkTableService(at, service, config) {
    const rows = service.minutesByParty;
    if (!Array.isArray(rows) || !rows.length) wrong(at + ".minutesByParty", "must list [party size, minutes] for a table", rows);
    rows.forEach((row, i) => {
      const path = at + ".minutesByParty[" + i + "]";
      if (!Array.isArray(row) || row.length !== 2) wrong(path, "must be [party size, minutes]", row);
      check.whole(path + "[0]", row[0], 1);
      check.minutes(path + "[1]", row[1]);
      if (i > 0 && row[0] <= rows[i - 1][0]) wrong(path + "[0]", "must be more than the party size before it", row[0]);
    });
    service.partyMin = check.whole(at + ".partyMin", service.partyMin, 1, 1);
    service.partyMax = check.whole(at + ".partyMax", service.partyMax, 1, rows[rows.length - 1][0]);
    if (service.partyMax < service.partyMin) wrong(at + ".partyMax", "must be at least partyMin", service.partyMax);
    if (rows[rows.length - 1][0] < service.partyMax) wrong(at + ".minutesByParty", "must go up to partyMax, " + service.partyMax);
    service.lastStart = checkLastStart(at + ".lastStart", service.lastStart);
    config.resources.forEach((resource, i) => {
      if (resource.kind === service.resourceKind && !resource.seats) wrong("resources[" + i + "].seats", "must say how many it seats, like { min: 2, max: 4 }", resource.seats);
    });
  }

  function checkSessionService(at, service) {
    check.whole(at + ".capacity", service.capacity, 1);
    if (!Array.isArray(service.schedule) || !service.schedule.length) wrong(at + ".schedule", "must list the days and start times", service.schedule);
    service.schedule.forEach((entry, i) => {
      const path = at + ".schedule[" + i + "]";
      check.object(path, entry);
      if (!isObject(entry)) wrong(path, "must be a group of fields in { }", entry);
      if (!Array.isArray(entry.days) || !entry.days.length) wrong(path + ".days", "must be a list of weekdays, 0 (Sunday) to 6", entry.days);
      check.days(path + ".days", entry.days);
      if (!Array.isArray(entry.starts) || !entry.starts.length) wrong(path + ".starts", "must be a list of times as HH:MM", entry.starts);
      entry.starts.forEach((start, j) => check.clock(path + ".starts[" + j + "]", start));
      entry.label = check.text(path + ".label", entry.label, "");
      entry.priceCents = check.cents(path + ".priceCents", entry.priceCents, null);
    });
  }

  function checkMode(at, service, config) {
    if (service.mode === "appointment" || service.mode === "session") check.minutes(at + ".minutes", service.minutes);
    else service.minutes = given(service.minutes) ? check.whole(at + ".minutes", service.minutes, 0) : null;
    if (service.mode === "table") checkTableService(at, service, config);
    if (service.mode === "session") checkSessionService(at, service);
    if (service.mode === "day") {
      check.whole(at + ".perDay", service.perDay, 1);
      service.leadDays = check.whole(at + ".leadDays", service.leadDays, 0, 1);
      service.dayPool = given(service.dayPool) ? check.id(at + ".dayPool", service.dayPool) : null;
      service.times = check.list(at + ".times", service.times, null);
      if (service.times && !service.times.length) service.times = null;
      (service.times || []).forEach((time, i) => check.clock(at + ".times[" + i + "]", time));
    }
    if (service.mode === "days") {
      check.whole(at + ".days", service.days, 1);
      check.clock(at + ".dropOff", service.dropOff);
      check.clock(at + ".pickUp", service.pickUp);
      if (service.days === 1 && clockMinutes(service.pickUp) <= clockMinutes(service.dropOff)) {
        wrong(at + ".pickUp", "must be after dropOff for a one-day job", service.pickUp);
      }
    }
  }

  /* Services that share the places of a day have to agree on how many there are, and the pool's
     name must not be the name of a service with places of its own. */
  function checkDayPools(config) {
    const first = new Map();
    config.services.forEach((service, i) => {
      if (service.mode !== "day" || !service.dayPool) return;
      const at = "services[" + i + "]";
      const known = first.get(service.dayPool);
      if (known && known.perDay !== service.perDay) wrong(at + ".perDay", "must be " + known.perDay + ", like the other services in the pool " + service.dayPool, service.perDay);
      if (!known) first.set(service.dayPool, service);
      const named = config.services.find((other) => other.id === service.dayPool);
      if (named && named.mode === "day" && named.dayPool !== service.dayPool) wrong(at + ".dayPool", "is the id of a service outside the pool. Give the pool another name", service.dayPool);
    });
  }

  function defaultQty(service) {
    if (service.mode === "session") return { min: 1, max: service.capacity, step: 1, label: "" };
    if (service.mode === "table") return { min: 1, max: 1, step: 1, label: "" };
    return { min: 1, max: 10, step: 1, label: "" };
  }

  function checkServices(config, sets) {
    config.services.forEach((service, i) => {
      const at = "services[" + i + "]";
      check.needText(at + ".name", service.name);
      service.priceCents = checkPrice(at + ".priceCents", service.priceCents, config);
      service.mode = check.oneOf(at + ".mode", service.mode, MODES, "appointment");
      service.resourceKind = check.text(at + ".resourceKind", service.resourceKind, service.mode === "table" ? "table" : "staff");
      service.includes = check.list(at + ".includes", service.includes);
      service.from = check.bool(at + ".from", service.from, false);
      service.vehicle = check.bool(at + ".vehicle", service.vehicle, false);
      service.address = check.bool(at + ".address", service.address, false);
      service.againDays = check.whole(at + ".againDays", service.againDays, 1, null);
      checkSellable(at, service, sets);
      checkMode(at, service, config);
      service.qty = checkQty(at + ".qty", service.qty, defaultQty(service));
      service.resources = given(service.resources) ? check.refs(at + ".resources", service.resources, sets.resources, "a resource") : null;
      if (service.resources && !service.resources.length) service.resources = null;
      service.buffer = Object.assign({}, check.object(at + ".buffer", service.buffer, {}));
      service.buffer.before = check.whole(at + ".buffer.before", service.buffer.before, 0, 0);
      service.buffer.after = check.whole(at + ".buffer.after", service.buffer.after, 0, 0);
      service.only = checkOnly(at + ".only", service.only);
      service.questions = checkFields(at + ".questions", service.questions);
      service.forms = check.refs(at + ".forms", service.forms, sets.forms, "a form");
      if (!given(service.policy)) service.policy = null;
      else if (isObject(service.policy) && given(service.policy.type)) service.policy = wholePolicy(at + ".policy", service.policy);
      else checkPolicyFields(at + ".policy", service.policy);
    });
    checkDayPools(config);
  }

  function checkItems(config, sets) {
    config.items.forEach((item, i) => {
      const at = "items[" + i + "]";
      check.needText(at + ".name", item.name);
      item.priceCents = checkPrice(at + ".priceCents", item.priceCents, config);
      checkSellable(at, item, sets);
      item.taxable = check.bool(at + ".taxable", item.taxable, true);
      item.prepMinutes = check.whole(at + ".prepMinutes", item.prepMinutes, 0, 0);
      item.stock = check.whole(at + ".stock", item.stock, 0, null);
      item.pool = given(item.pool) ? check.ref(at + ".pool", item.pool, sets.pools, "a pool") : null;
      item.showLeft = check.bool(at + ".showLeft", item.showLeft, false);
      item.bakes = check.list(at + ".bakes", item.bakes);
      item.bakes.forEach((time, j) => check.clock(at + ".bakes[" + j + "]", time));
      item.qty = checkQty(at + ".qty", item.qty, null);
      item.days = check.days(at + ".days", item.days);
      item.tags = check.list(at + ".tags", item.tags);
      item.sell = check.bool(at + ".sell", item.sell, true);
    });
  }

  function checkResources(config, sets) {
    config.resources.forEach((resource, i) => {
      const at = "resources[" + i + "]";
      check.needText(at + ".name", resource.name);
      resource.kind = check.text(at + ".kind", resource.kind, "staff");
      resource.services = given(resource.services) ? check.refs(at + ".services", resource.services, sets.services, "a service") : null;
      resource.hours = weekHours(at + ".hours", resource.hours);
      resource.off = check.list(at + ".off", resource.off);
      resource.off.forEach((date, j) => check.date(at + ".off[" + j + "]", date));
      resource.priceCents = check.object(at + ".priceCents", resource.priceCents, {});
      for (const id of Object.keys(resource.priceCents)) {
        check.ref(at + ".priceCents." + id, id, sets.services, "a service");
        check.cents(at + ".priceCents." + id, resource.priceCents[id]);
      }
      resource.seats = check.object(at + ".seats", resource.seats, null);
      if (resource.seats) {
        resource.seats = Object.assign({}, resource.seats);
        resource.seats.min = check.whole(at + ".seats.min", resource.seats.min, 1, 1);
        check.whole(at + ".seats.max", resource.seats.max, 1);
        if (resource.seats.max < resource.seats.min) wrong(at + ".seats.max", "must be at least seats.min", resource.seats.max);
      }
      resource.zoneDays = check.object(at + ".zoneDays", resource.zoneDays, null);
      if (resource.zoneDays) {
        for (const dow of Object.keys(resource.zoneDays)) {
          if (!/^[0-6]$/.test(dow)) wrong(at + ".zoneDays." + dow, "is not a weekday, 0 (Sunday) to 6");
          resource.zoneDays[dow] = check.refs(at + ".zoneDays[" + dow + "]", resource.zoneDays[dow], sets.zones, "a zone");
        }
      }
      if (given(resource.color) && !COLOUR_SHAPE.test(resource.color)) wrong(at + ".color", "must be a colour like #0a5a5a", resource.color);
      if (!given(resource.color)) resource.color = null;
    });
  }

  function checkZones(config) {
    config.zones.forEach((zone, i) => {
      const at = "zones[" + i + "]";
      check.needText(at + ".name", zone.name);
      zone.zips = check.list(at + ".zips", zone.zips);
      zone.zips.forEach((zip, j) => {
        if (typeof zip !== "string" || !/^[A-Za-z0-9 -]{1,10}$/.test(zip)) wrong(at + ".zips[" + j + "]", "must be a ZIP or the start of one, in quotes", zip);
      });
    });
  }

  /* null, written out, means the shop takes no online orders. Left out means the usual settings. */
  function checkOrder(value) {
    if (value === null) return null;
    const order = Object.assign({}, check.object("order", value, {}));
    order.leadMinutes = check.whole("order.leadMinutes", order.leadMinutes, 0, 15);
    order.slotMinutes = check.whole("order.slotMinutes", order.slotMinutes, 1, 10);
    order.perSlot = check.whole("order.perSlot", order.perSlot, 1, 6);
    order.baseMinutes = check.whole("order.baseMinutes", order.baseMinutes, 0, 10);
    order.perItemMinutes = check.whole("order.perItemMinutes", order.perItemMinutes, 0, 1);
    order.perAheadMinutes = check.whole("order.perAheadMinutes", order.perAheadMinutes, 0, 0);
    order.minCents = check.cents("order.minCents", order.minCents, 0);
    order.maxCents = check.cents("order.maxCents", order.maxCents, 50000);
    if (order.maxCents < order.minCents) wrong("order.maxCents", "must be at least order.minCents", order.maxCents);
    order.maxQty = check.whole("order.maxQty", order.maxQty, 1, 20);
    order.holdMinutes = check.whole("order.holdMinutes", order.holdMinutes, 1, 5);
    order.aheadDays = check.whole("order.aheadDays", order.aheadDays, 0, 1);
    order.firstNumber = check.whole("order.firstNumber", order.firstNumber, 1, null);
    order.hours = weekHours("order.hours", order.hours);
    return order;
  }

  function checkBooking(value) {
    const booking = Object.assign({}, check.object("booking", value, {}));
    booking.slotMinutes = check.whole("booking.slotMinutes", booking.slotMinutes, 1, 15);
    booking.leadMinutes = check.whole("booking.leadMinutes", booking.leadMinutes, 0, 60);
    booking.horizonDays = check.whole("booking.horizonDays", booking.horizonDays, 0, 30);
    booking.holdMinutes = check.whole("booking.holdMinutes", booking.holdMinutes, 1, 10);
    booking.moveHours = check.whole("booking.moveHours", booking.moveHours, 0, null);
    booking.moves = check.whole("booking.moves", booking.moves, 0, 2);
    booking.travelMinutes = check.whole("booking.travelMinutes", booking.travelMinutes, 0, 0);
    booking.contact = check.oneOf("booking.contact", booking.contact, ["email", "phone", "either"], "email");
    booking.maxUpcoming = check.whole("booking.maxUpcoming", booking.maxUpcoming, 1, 4);
    if (given(booking.pictures)) booking.pictures = checkPictures(booking.pictures);
    else delete booking.pictures; // a shop that does not ask for pictures has no trace of them
    return booking;
  }

  function checkPictures(value) {
    const pictures = Object.assign({}, check.object("booking.pictures", value));
    pictures.max = check.whole("booking.pictures.max", pictures.max, 1, 3);
    if (pictures.max > 6) wrong("booking.pictures.max", "must be 6 or less", pictures.max);
    pictures.ask = check.text("booking.pictures.ask", pictures.ask, "") || "Pictures of what you want";
    return pictures;
  }

  function checkTaxAndTips(config) {
    const tax = Object.assign({}, check.object("tax", config.tax, { percent: 0, on: [] }));
    tax.percent = given(tax.percent) ? check.percent("tax.percent", tax.percent) : 0;
    tax.on = check.list("tax.on", tax.on);
    tax.on.forEach((what, i) => check.oneOf("tax.on[" + i + "]", what, ["items", "services"]));
    config.tax = tax;
    const tips = Object.assign({}, check.object("tips", config.tips, {}));
    tips.percents = check.list("tips.percents", tips.percents);
    tips.percents.forEach((percent, i) => check.percent("tips.percents[" + i + "]", percent));
    config.tips = tips;
  }

  function checkGift(config, sets) {
    const gift = check.object("gift", config.gift, null);
    config.gift = gift;
    if (!gift) return;
    gift.minCents = check.cents("gift.minCents", gift.minCents, 2500);
    if (gift.minCents < CARD_MIN_CENTS) wrong("gift.minCents", "must be 50 cents or more, the least a card can take", gift.minCents);
    gift.maxCents = check.cents("gift.maxCents", gift.maxCents, 50000);
    if (gift.maxCents < gift.minCents) wrong("gift.maxCents", "must be at least gift.minCents", gift.maxCents);
    gift.amountsCents = check.list("gift.amountsCents", gift.amountsCents);
    gift.amountsCents.forEach((amount, i) => {
      const at = "gift.amountsCents[" + i + "]";
      check.cents(at, amount);
      if (amount < gift.minCents || amount > gift.maxCents) wrong(at, "must be between gift.minCents and gift.maxCents", amount);
    });
    gift.services = check.refs("gift.services", gift.services, sets.services, "a service");
    gift.designs = check.list("gift.designs", gift.designs);
    checkIds("gift.designs", gift.designs);
    gift.designs.forEach((design, i) => check.needText("gift.designs[" + i + "].name", design.name));
    gift.expiresDays = check.whole("gift.expiresDays", gift.expiresDays, 1, null);
  }

  function checkPacksAndPlans(config, sets) {
    const sold = new Set([...sets.services, ...sets.items]); // a wash plan is a plan for an item
    config.packs.forEach((pack, i) => {
      const at = "packs[" + i + "]";
      check.needText(at + ".name", pack.name);
      pack.priceCents = checkPrice(at + ".priceCents", pack.priceCents, config);
      check.ref(at + ".serviceId", pack.serviceId, sold, "a service");
      check.whole(at + ".count", pack.count, 1);
      pack.expiresDays = check.whole(at + ".expiresDays", pack.expiresDays, 1, null);
      pack.asCode = check.bool(at + ".asCode", pack.asCode, false);
    });
    config.plans.forEach((plan, i) => {
      const at = "plans[" + i + "]";
      check.needText(at + ".name", plan.name);
      plan.priceCents = checkPrice(at + ".priceCents", plan.priceCents, config);
      plan.interval = check.oneOf(at + ".interval", plan.interval, ["week", "month", "year"], "month");
      plan.serviceId = given(plan.serviceId) ? check.ref(at + ".serviceId", plan.serviceId, sold, "a service") : null;
      plan.perPeriod = check.whole(at + ".perPeriod", plan.perPeriod, 1, null);
      plan.perDay = check.whole(at + ".perDay", plan.perDay, 1, 1);
      plan.asCode = check.bool(at + ".asCode", plan.asCode, false);
      plan.includes = check.list(at + ".includes", plan.includes);
    });
  }

  function checkPercentOrCents(at, thing) {
    if (given(thing.percent) === given(thing.cents)) wrong(at, "must have percent or cents, one of the two");
    if (given(thing.percent)) check.percent(at + ".percent", thing.percent);
    else check.cents(at + ".cents", thing.cents);
  }

  /* "Any 12 of these for $27." */
  function checkBundle(at, value, config) {
    const bundle = Object.assign({}, check.object(at, value));
    if (given(bundle.group) === given(bundle.items)) wrong(at, "must have group or items, one of the two");
    if (given(bundle.group)) {
      check.needText(at + ".group", bundle.group);
      if (!config.items.some((item) => item.group === bundle.group)) wrong(at + ".group", "names a group that none of the items has", bundle.group);
    } else {
      check.refs(at + ".items", bundle.items, new Set(config.items.map((item) => item.id)), "an item");
      if (!bundle.items.length) wrong(at + ".items", "must have at least one item");
    }
    check.whole(at + ".count", bundle.count, 2);
    check.cents(at + ".cents", bundle.cents);
    return bundle;
  }

  function checkCodesAndDeals(config) {
    const seen = new Set();
    config.codes.forEach((code, i) => {
      const at = "codes[" + i + "]";
      if (!isObject(code)) wrong(at, "must be a group of fields in { }", code);
      if (typeof code.code !== "string" || !CODE_SHAPE.test(code.code)) wrong(at + ".code", "must be 2 to 40 letters, numbers and dashes", code.code);
      const key = code.code.toUpperCase();
      if (seen.has(key)) wrong(at + ".code", "is used twice in codes", code.code);
      seen.add(key);
      checkPercentOrCents(at, code);
      code.on = check.oneOf(at + ".on", code.on, ["any", "booking", "order", "code"], "any");
      code.minCents = check.cents(at + ".minCents", code.minCents, 0);
      if (given(code.until) && !isWhole(code.until)) check.date(at + ".until", code.until);
      if (!given(code.until)) code.until = null;
      code.once = check.bool(at + ".once", code.once, false);
    });
    checkIds("deals", config.deals);
    config.deals.forEach((deal, i) => {
      const at = "deals[" + i + "]";
      check.needText(at + ".name", deal.name);
      deal.bundle = given(deal.bundle) ? checkBundle(at + ".bundle", deal.bundle, config) : null;
      if (!deal.bundle) checkPercentOrCents(at, deal);
      else if (given(deal.percent) || given(deal.cents)) wrong(at, "must have percent, cents or bundle, only one of them");
      deal.on = check.oneOf(at + ".on", deal.on, ["any", "items", "services"], deal.bundle ? "items" : "any");
      const only = checkOnly(at, { days: deal.days, from: deal.from, to: deal.to });
      deal.days = only.days;
      deal.from = only.from;
      deal.to = only.to;
    });
  }

  function checkLive(config) {
    const live = check.object("live", config.live, null);
    config.live = live;
    if (!live) return;
    let url = null;
    try {
      url = new URL(live.api);
    } catch (error) {
      url = null;
    }
    const isLocal = url && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (!url || !(url.protocol === "https:" || (isLocal && url.protocol === "http:"))) wrong("live.api", "must be an https address", live.api);
    // The value is never put in the message: if it is a secret key, a log is the last place for it.
    if (given(live.stripeKey) && (typeof live.stripeKey !== "string" || !live.stripeKey.startsWith("pk_"))) {
      wrong("live.stripeKey", "must be the publishable key, the one that starts with pk_");
    }
    if (!config.privacyUrl) wrong("privacyUrl", "is required when live is set", config.privacyUrl);
  }

  function checkSmallThings(config) {
    const links = Object.assign({ manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" }, check.object("links", config.links, {}));
    for (const key of Object.keys(links)) checkSitePath("links." + key, links[key]);
    config.links = links;

    // What the shop calls a visit, after "your" and "the": a car shop says drop-off. Pages and messages both use it.
    const words = Object.assign({}, check.object("words", config.words, {}));
    for (const key of Object.keys(words)) if (key !== "visit") wrong("words." + key, "is not a word that can be set. There is: visit");
    words.visit = check.text("words.visit", words.visit, "visit");
    if (!/^[a-z][a-z -]{1,22}[a-z]$/.test(words.visit)) wrong("words.visit", "must be one or two words in small letters, like drop-off", words.visit);
    config.words = words;

    const passes = Object.assign({}, check.object("passes", config.passes, {}));
    passes.selfRefund = check.bool("passes.selfRefund", passes.selfRefund, false);
    passes.prefix = check.text("passes.prefix", passes.prefix, "");
    if (!/^[A-Z0-9]{0,6}$/.test(passes.prefix)) wrong("passes.prefix", "must be up to 6 capital letters and numbers", passes.prefix);
    config.passes = passes;

    const queue = check.object("queue", config.queue, null);
    config.queue = queue;
    if (queue) {
      queue.lanes = check.list("queue.lanes", queue.lanes);
      checkIds("queue.lanes", queue.lanes);
      queue.lanes.forEach((lane, i) => check.needText("queue.lanes[" + i + "].name", lane.name));
      queue.perItemMinutes = check.whole("queue.perItemMinutes", queue.perItemMinutes, 1, 6);
      queue.sample = check.bool("queue.sample", queue.sample, false);
    }

    config.visitFields = checkFields("visitFields", config.visitFields);
    config.visitFields.forEach((field, i) => {
      field.toClient = check.bool("visitFields[" + i + "].toClient", field.toClient, false);
    });
    config.preferences = check.list("preferences", config.preferences);
    checkIds("preferences", config.preferences);
    config.preferences.forEach((choice, i) => check.needText("preferences[" + i + "].label", choice.label));

    const alerts = Object.assign({}, check.object("alerts", config.alerts, {}));
    alerts.email = check.text("alerts.email", alerts.email, null);
    alerts.on = check.list("alerts.on", alerts.on, ["booking", "cancel", "order"]);
    config.alerts = alerts;

    // Hints for the sample activity. What is not given stays out: seed.js knows what suits each trade.
    const seed = Object.assign({}, check.object("seed", config.seed, {}));
    if (given(seed.busy) && (typeof seed.busy !== "number" || !(seed.busy >= 0 && seed.busy <= 1))) wrong("seed.busy", "must be a share from 0 to 1", seed.busy);
    for (const key of ["clients", "gifts", "waits"]) {
      if (given(seed[key])) check.whole("seed." + key, seed[key], 0);
    }
    config.seed = seed;

    const look = Object.assign({}, check.object("console", config.console, {}));
    const colours = { accent: "#3355ff", ink: "#111111", ground: "#ffffff" };
    for (const key of Object.keys(colours)) {
      if (!given(look[key])) look[key] = colours[key];
      if (typeof look[key] !== "string" || !COLOUR_SHAPE.test(look[key])) wrong("console." + key, "must be a colour like #3355ff", look[key]);
    }
    look.mark = given(look.mark) ? checkSitePath("console.mark", look.mark) : null;
    config.console = look;
    if (given(config.demoPin) && !/^\d{4,8}$/.test(String(config.demoPin))) wrong("demoPin", "must be 4 to 8 digits in quotes");
    config.demoPin = given(config.demoPin) ? String(config.demoPin) : null;
  }

  function checkBasics(config) {
    check.id("id", config.id);
    check.needText("name", config.name);
    config.trade = check.oneOf("trade", config.trade, ["barber", "carcare", "restaurant", "spa"], null);
    config.demo = check.bool("demo", config.demo, false);
    config.preview = check.bool("preview", config.preview, false);
    // What the shop itself has not said yes to yet. Until it has, the site stays a preview.
    config.confirm = Object.assign({}, check.object("confirm", config.confirm, {}));
    for (const what of Object.keys(config.confirm)) {
      config.confirm[what] = check.bool("confirm." + what, config.confirm[what], false);
      if (!config.confirm[what] && !config.preview) wrong("confirm." + what, "must be true before preview can be false: the shop still has to say yes to it");
    }
    config.texts = check.bool("texts", config.texts, false);
    check.needText("tz", config.tz);
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: config.tz });
    } catch (error) {
      wrong("tz", "must be a real time zone, like America/Los_Angeles", config.tz);
    }
    if (!given(config.currency)) config.currency = "USD";
    if (typeof config.currency !== "string" || !/^[A-Z]{3}$/.test(config.currency)) wrong("currency", "must be three capital letters, like USD", config.currency);
    if (!given(config.locale)) config.locale = "en-US";
    try {
      new Intl.NumberFormat(config.locale);
    } catch (error) {
      wrong("locale", "must be a language and region, like en-US", config.locale);
    }
    for (const key of ["phone", "phoneLabel", "email"]) config[key] = check.text(key, config[key], null);
    config.address = check.object("address", config.address, null);
    if (config.address) {
      for (const key of Object.keys(config.address)) check.text("address." + key, config.address[key], null);
    }
    for (const key of ["mapsUrl", "privacyUrl", "reviewUrl"]) config[key] = check.https(key, config[key]);
    config.hours = weekHours("hours", config.hours);
    config.closed = check.list("closed", config.closed);
    config.closed.forEach((date, i) => check.date("closed[" + i + "]", date));
    config.hoursOn = check.object("hoursOn", config.hoursOn, {});
    for (const date of Object.keys(config.hoursOn)) {
      if (!isDate(date)) wrong("hoursOn", "must use real dates as YYYY-MM-DD", date);
      config.hoursOn[date] = dayHours("hoursOn[\"" + date + "\"]", config.hoursOn[date]);
    }
  }

  const INDEXED = ["services", "items", "options", "resources", "variants", "zones", "pools", "plans", "packs", "forms"];

  function byId(list) {
    const out = Object.create(null); // so that an id like "constructor" finds nothing by accident
    for (const entry of list) out[entry.id] = entry;
    return out;
  }

  /* shop.js in, a complete and checked shop out. See API.md section 5 for what is filled in. */
  function normalize(shop) {
    if (!isObject(shop)) throw new Error("shop.js: window.SHOP must be a group of fields in { }");
    const config = copy(shop, true);
    delete config.counter; // set by the console's operations for one call (see scanDay), never by a shop file
    checkBasics(config);

    // Ids first, so that everything after can point at anything.
    const sets = {};
    for (const list of INDEXED) {
      config[list] = check.list(list, config[list]);
      sets[list] = checkIds(list, config[list]);
    }
    config.codes = check.list("codes", config.codes);
    config.deals = check.list("deals", config.deals);

    checkVariants(config);
    sets.byVariant = byId(config.variants);
    checkOptions(config);
    checkZones(config);
    config.pools.forEach((pool, i) => {
      // Both are counted in the stock table under their own id.
      if (sets.items.has(pool.id)) wrong("pools[" + i + "].id", "is also the id of an item. Give one of them another id", pool.id);
      pool.name = check.text("pools[" + i + "].name", pool.name, pool.id);
      pool.stock = check.whole("pools[" + i + "].stock", pool.stock, 0, null);
      pool.showLeft = check.bool("pools[" + i + "].showLeft", pool.showLeft, false);
    });
    config.forms.forEach((form, i) => {
      const at = "forms[" + i + "]";
      check.needText(at + ".name", form.name);
      form.version = check.whole(at + ".version", form.version, 1, 1);
      form.sign = check.bool(at + ".sign", form.sign, false);
      form.fields = checkFields(at + ".fields", form.fields);
    });
    checkResources(config, sets);
    config.policy = wholePolicy("policy", config.policy);
    checkServices(config, sets);
    checkResolvedPolicies(config);
    checkItems(config, sets);
    config.order = checkOrder(config.order);
    config.booking = checkBooking(config.booking);
    checkTaxAndTips(config);
    checkGift(config, sets);
    checkPacksAndPlans(config, sets);
    checkCodesAndDeals(config);
    checkSmallThings(config);
    checkLive(config);

    config.index = {};
    for (const list of INDEXED) config.index[list] = byId(config[list]);
    return config;
  }

  /* The named fields of a thing, copied. Fields that are not there stay out. */
  function pick(thing, fields) {
    if (!isObject(thing)) return null;
    const out = {};
    for (const field of fields) {
      if (thing[field] !== undefined) out[field] = copy(thing[field]);
    }
    return out;
  }

  function pickAll(list, fields) {
    return (list || []).map((entry) => pick(entry, fields));
  }

  const PUBLIC_FEE = ["percent", "cents", "perGuestCents"];

  function publicFee(fee) {
    return isObject(fee) ? pick(fee, PUBLIC_FEE) : fee;
  }

  function publicPolicy(policy) {
    if (!policy) return null;
    const out = pick(policy, ["type", "depositPercent", "depositCents", "holdCents", "holdPerGuestCents", "holdLeadHours", "cancelHours", "graceMinutes", "releaseOn", "balanceHours"]);
    for (const key of ["lateFee", "noShow"]) {
      if (policy[key] !== undefined) out[key] = publicFee(policy[key]);
    }
    if (policy.under !== undefined) {
      out.under = policy.under ? Object.assign(publicPolicy(policy.under), pick(policy.under, ["cents"])) : null;
    }
    if (policy.withCredit !== undefined) {
      out.withCredit = policy.withCredit ? {} : null;
      for (const key of ["lateFee", "noShow"]) {
        if (policy.withCredit && policy.withCredit[key] !== undefined) out.withCredit[key] = publicFee(policy.withCredit[key]);
      }
    }
    return out;
  }

  const PUBLIC_FIELD = ["id", "label", "type", "required", "choices"];

  function publicFields(list) {
    const out = pickAll(list, PUBLIC_FIELD);
    out.forEach((field, i) => {
      if (field.type !== "map") return;
      if (list[i].parts) field.parts = pickAll(list[i].parts, ["id", "name"]);
      if (list[i].marks) field.marks = pickAll(list[i].marks, ["id", "name"]);
      if (isObject(list[i].figure)) field.figure = publicFigure(list[i].figure);
    });
    return out;
  }

  /* The picture a map question is answered on. */
  function publicFigure(figure) {
    const out = {};
    if (Array.isArray(figure.views)) {
      out.views = pickAll(figure.views, ["id", "name", "viewBox", "outline"]);
      out.views.forEach((view, i) => {
        if (view && Array.isArray(figure.views[i].parts)) view.parts = pickAll(figure.views[i].parts, ["id", "name", "d"]);
      });
    }
    if (Array.isArray(figure.marks)) out.marks = pickAll(figure.marks, ["id", "name", "fill", "rings"]);
    return out;
  }

  /* The part of the shop a visitor may see. An allow-list on purpose: a field added to shop.js
     tomorrow stays private until somebody writes its name here. There is no index in it (it would
     double what is sent); normalize() makes one, and the engine works without it too. */
  function publicConfig(config) {
    const out = pick(config, ["id", "name", "trade", "demo", "preview", "tz", "currency", "locale", "phone", "phoneLabel", "email",
      "mapsUrl", "privacyUrl", "reviewUrl", "texts", "hours", "closed", "hoursOn"]);
    out.address = pick(config.address, ["line1", "line2", "city", "region", "postal"]);
    out.links = pick(config.links, ["manage", "account", "order", "gift", "pass", "pay"]);
    out.words = pick(config.words, ["visit"]);
    out.resources = pickAll(config.resources, ["id", "kind", "name", "services", "hours", "off", "priceCents", "color"]);
    out.resources.forEach((resource, i) => {
      resource.seats = pick(config.resources[i].seats, ["min", "max"]);
      resource.zoneDays = copy(config.resources[i].zoneDays);
    });
    out.zones = pickAll(config.zones, ["id", "name", "zips"]);
    out.variants = pickAll(config.variants, ["id", "name"]);
    out.variants.forEach((variant, i) => {
      variant.choices = pickAll(config.variants[i].choices, ["id", "name", "addCents", "addMinutes", "addDays"]);
    });
    out.options = pickAll(config.options, ["id", "name", "priceCents", "minutes", "addDays", "desc", "flat", "hidden"]);
    out.services = config.services.map(publicService);
    out.items = pickAll(config.items, ["id", "name", "group", "desc", "priceCents", "options", "variants", "taxable", "prepMinutes",
      "pool", "showLeft", "bakes", "tiers", "days", "tags", "hidden", "sell"]);
    out.items.forEach((item, i) => publicChoices(item, config.items[i]));
    out.pools = pickAll(config.pools, ["id", "name", "showLeft"]);
    out.forms = pickAll(config.forms, ["id", "name", "version", "sign"]);
    out.forms.forEach((form, i) => {
      form.fields = publicFields(config.forms[i].fields);
    });
    out.order = pick(config.order, ["leadMinutes", "slotMinutes", "perSlot", "baseMinutes", "perItemMinutes", "perAheadMinutes", "minCents", "maxCents", "maxQty",
      "holdMinutes", "aheadDays", "firstNumber", "hours"]);
    out.tax = pick(config.tax, ["percent", "on"]);
    out.tips = pick(config.tips, ["percents"]);
    out.booking = pick(config.booking, ["slotMinutes", "leadMinutes", "horizonDays", "holdMinutes", "moveHours", "moves", "travelMinutes", "contact", "maxUpcoming"]);
    if (config.booking && config.booking.pictures) out.booking.pictures = pick(config.booking.pictures, ["max", "ask"]);
    out.policy = publicPolicy(config.policy);
    out.gift = pick(config.gift, ["amountsCents", "minCents", "maxCents", "services", "expiresDays"]);
    if (out.gift) out.gift.designs = pickAll(config.gift.designs, ["id", "name"]);
    out.packs = pickAll(config.packs, ["id", "name", "priceCents", "serviceId", "count", "expiresDays", "asCode"]);
    out.plans = pickAll(config.plans, ["id", "name", "priceCents", "interval", "serviceId", "perPeriod", "perDay", "asCode", "includes"]);
    out.deals = pickAll(config.deals, ["id", "name", "percent", "cents", "on", "days", "from", "to"]);
    out.deals.forEach((deal, i) => {
      deal.bundle = pick(config.deals[i].bundle, ["group", "items", "count", "cents"]);
    });
    out.passes = pick(config.passes, ["selfRefund", "prefix"]);
    out.queue = pick(config.queue, ["perItemMinutes", "sample"]);
    if (out.queue) out.queue.lanes = pickAll(config.queue.lanes, ["id", "name"]);
    out.preferences = pickAll(config.preferences, ["id", "label"]);
    return out;
  }

  function publicChoices(out, thing) {
    out.groups = pickAll(thing.groups, ["id", "name", "min", "max", "options"]);
    out.qty = pick(thing.qty, ["min", "max", "step", "label"]);
    out.dates = pick(thing.dates, ["from", "until"]);
    out.variantAdds = {};
    for (const id of Object.keys(thing.variantAdds)) out.variantAdds[id] = pick(thing.variantAdds[id], ["addCents", "addMinutes", "addDays"]);
  }

  function publicService(service) {
    const out = pick(service, ["id", "name", "group", "desc", "includes", "minutes", "priceCents", "from", "mode", "resourceKind", "resources",
      "options", "variants", "tiers", "vehicle", "address", "forms", "hidden", "minutesByParty", "partyMin", "partyMax", "lastStart",
      "capacity", "perDay", "leadDays", "dayPool", "times", "days", "dropOff", "pickUp"]);
    publicChoices(out, service);
    out.buffer = pick(service.buffer, ["before", "after"]);
    out.only = pick(service.only, ["days", "from", "to", "outside"]);
    out.questions = publicFields(service.questions);
    out.policy = publicPolicy(service.policy);
    if (service.schedule) out.schedule = pickAll(service.schedule, ["days", "starts", "label", "priceCents"]);
    return out;
  }

  // ---------------------------------------------------------------------
  // 4. Hours and zones
  // ---------------------------------------------------------------------

  /* The hours of a date: a closed day beats everything, then one-off hours, then the week. */
  function hoursOn(config, date) {
    if (config.closed.includes(date)) return [];
    if (has(config.hoursOn, date)) return config.hoursOn[date];
    return config.hours ? config.hours[dowOf(date)] : [];
  }

  function hoursKnown(config) {
    return Boolean(config.hours) || Object.keys(config.hoursOn).length > 0;
  }

  /* Where two lists of ranges overlap. */
  function overlapOf(some, others) {
    const out = [];
    for (const a of some) {
      for (const b of others) {
        const from = Math.max(a[0], b[0]);
        const to = Math.min(a[1], b[1]);
        if (from < to) out.push([from, to]);
      }
    }
    return out;
  }

  /* Hours that differ from the shop's own: a person, or the kitchen. They replace the weekly hours,
     but a closed day is closed for everyone, and on a day with one-off hours nobody works outside them. */
  function hoursWithin(config, own, date) {
    const shop = hoursOn(config, date);
    if (!own) return shop;
    if (config.closed.includes(date)) return [];
    const mine = own[dowOf(date)];
    return has(config.hoursOn, date) ? overlapOf(mine, shop) : mine;
  }

  /* Opening times as moments, joined where one runs into the next (open past midnight, or all day and night). */
  function openings(config, own, fromDate, days) {
    const out = [];
    for (let i = 0; i < days; i += 1) {
      const date = addDays(fromDate, i);
      for (const range of hoursWithin(config, own, date)) {
        const start = toMs(date, range[0], config.tz);
        const end = toMs(date, range[1], config.tz);
        const last = out[out.length - 1];
        if (last && start <= last.end) last.end = Math.max(last.end, end);
        else out.push({ start: start, end: end });
      }
    }
    return out;
  }

  /* "at 10 AM", "Tuesday at 10 AM", or with the date when the weekday alone could mean this week or next. */
  function momentWords(ms, nowMs, config) {
    const at = parts(ms, config.tz);
    const away = daysBetween(today(config.tz, nowMs), at.date);
    const time = clockText(at.minutes, config.locale);
    if (away === 0) return "at " + time;
    return format(ms, config.tz, config.locale, away < 7 ? "weekday" : "day") + " at " + time;
  }

  function open(config, nowMs) {
    if (!hoursKnown(config)) return { open: null, until: null, next: null, label: "" };
    const from = addDays(today(config.tz, nowMs), -1); // last night may still be going
    const windows = openings(config, null, from, LOOK_AHEAD_DAYS + 2);
    const current = windows.find((range) => range.start <= nowMs && nowMs < range.end) || null;
    const coming = windows.find((range) => range.start > nowMs) || null;
    const next = coming ? coming.start : null;
    if (current) {
      const endless = current.end - nowMs >= (LOOK_AHEAD_DAYS - 1) * DAY;
      if (endless) return { open: true, until: null, next: null, label: "Open 24 hours" };
      const clock = clockText(parts(current.end, config.tz).minutes, config.locale);
      const words = current.end - nowMs < DAY ? clock : momentWords(current.end, nowMs, config);
      return { open: true, until: current.end, next: next, label: "Open until " + words };
    }
    if (!coming) return { open: false, until: null, next: null, label: "Closed today" };
    return { open: false, until: null, next: next, label: "Closed. Opens " + momentWords(next, nowMs, config) };
  }

  /* The zone of an address: the longest ZIP or start of a ZIP that fits. */
  function zoneFor(config, postal) {
    const tidy = (value) => String(value).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!given(postal)) return null;
    const wanted = tidy(postal);
    let best = null;
    let longest = 0;
    for (const zone of config.zones) {
      for (const zip of zone.zips) {
        const start = tidy(zip);
        if (start.length > longest && wanted.startsWith(start)) {
          best = zone.id;
          longest = start.length;
        }
      }
    }
    return best;
  }

  function rangesText(ranges, config) {
    if (!ranges.length) return "Closed";
    return joinWords(ranges.map((range) => {
      if (range[1] - range[0] === DAY_MINUTES) return "Open 24 hours";
      return clockText(range[0], config.locale) + " to " + clockText(range[1], config.locale);
    }));
  }

  /* The weekly hours in words, Sunday first. An empty list when the shop has not given its hours. */
  function week(config) {
    if (!config.hours) return [];
    const sunday = Date.UTC(2023, 0, 1); // any Sunday will do, only its name is used
    const rows = [];
    for (let dow = 0; dow < 7; dow += 1) {
      const ranges = config.hours[dow].map((range) => range.slice());
      rows.push({ dow: dow, name: format(sunday + dow * DAY, "UTC", config.locale, "weekday"), ranges: ranges, text: rangesText(ranges, config) });
    }
    return rows;
  }

  // ---------------------------------------------------------------------
  // 5. Quote: what it costs, what is charged now, and what happens if plans change
  // ---------------------------------------------------------------------

  // --- reading the lines ---

  function qtyRule(config, thing, isItem) {
    if (thing.qty) return thing.qty;
    return isItem ? { min: 1, max: config.order ? config.order.maxQty : 20, step: 1, label: "" } : defaultQty(thing);
  }

  function stopTooMany(most, field) {
    stop("max_order", "The most for one online order is " + plural(most, "piece") + ". Please call us for more.", field);
  }

  function readQty(config, thing, isItem, value, field) {
    const rule = qtyRule(config, thing, isItem);
    const qty = given(value) ? value : 1;
    if (!isWhole(qty) || qty < 1) stop("bad_request", "Choose how many, as a whole number.", field);
    const unit = rule.label ? " " + rule.label : "";
    if (qty < rule.min) stop("bad_request", thing.name + " starts at " + rule.min + unit + ".", field);
    if (qty > rule.max && isItem && !thing.qty) stopTooMany(rule.max, field); // the limit is the order's, not the item's
    if (qty > rule.max) stop("bad_request", "The most for " + thing.name + " is " + rule.max + unit + ".", field);
    if ((qty - rule.min) % rule.step !== 0) stop("bad_request", thing.name + " goes up in steps of " + rule.step + ".", field);
    return qty;
  }

  function readOptions(config, thing, value, field) {
    const ids = given(value) ? value : [];
    if (!Array.isArray(ids)) stop("bad_request", "Choose the extras again.", field);
    const allowed = new Set(thing.options);
    thing.groups.forEach((group) => group.options.forEach((id) => allowed.add(id)));
    const seen = new Set();
    const chosen = ids.map((id) => {
      const option = allowed.has(id) ? lookup(config, "options", id) : null;
      if (!option || option.hidden) stop("bad_request", "One of the extras does not go with " + thing.name + ".", field);
      if (seen.has(id)) stop("bad_request", option.name + " was added twice.", field);
      seen.add(id);
      return option;
    });
    for (const group of thing.groups) {
      const count = group.options.filter((id) => seen.has(id)).length;
      if (count < group.min) stop("bad_request", group.name + ": choose at least " + group.min + ".", field);
      if (group.max !== null && count > group.max) stop("bad_request", group.name + ": choose at most " + group.max + ".", field);
    }
    return chosen;
  }

  function readVariants(config, thing, value, field) {
    const chosen = given(value) ? value : {};
    if (!isObject(chosen)) stop("bad_request", "Choose again for " + thing.name + ".", field);
    for (const id of Object.keys(chosen)) {
      if (!thing.variants.includes(id)) stop("bad_request", "That choice does not go with " + thing.name + ".", field);
    }
    return thing.variants.map((id) => {
      const variant = lookup(config, "variants", id);
      const wanted = has(chosen, id) ? chosen[id] : null;
      if (!given(wanted)) stop("bad_request", variant.name + ": please choose one.", field);
      const choice = variant.choices.find((entry) => entry.id === wanted);
      if (!choice) stop("bad_request", variant.name + ": that choice is not on the list.", field);
      const own = has(thing.variantAdds, choice.id) ? thing.variantAdds[choice.id] : {};
      return {
        id: variant.id, choice: choice.id, name: choice.name,
        cents: given(own.addCents) ? own.addCents : choice.addCents || 0,
        minutes: given(own.addMinutes) ? own.addMinutes : choice.addMinutes || 0,
        days: given(own.addDays) ? own.addDays : choice.addDays || 0
      };
    });
  }

  function readNote(value, field) {
    if (!given(value) || value === "") return null;
    if (typeof value !== "string") stop("bad_request", "The note could not be read.", field);
    if (value.length > 500) stop("bad_request", "That note is too long. Keep it under 500 characters.", field);
    return value;
  }

  /* Every line of a request against the catalog. sells: which lists it may come from. */
  function readLines(config, request, sells) {
    const lines = request.lines;
    if (!Array.isArray(lines) || !lines.length) stop("bad_request", "Choose something first.", "lines");
    if (lines.length > MAX_LINES) stop("bad_request", "That is too many different things at once. " + MAX_LINES + " is the most.", "lines");
    return lines.map((line, i) => {
      const at = "lines[" + i + "]";
      if (!isObject(line)) stop("bad_request", "Choose something first.", at);
      let thing = null;
      let isItem = false;
      for (const list of sells) {
        if (thing) break;
        thing = lookup(config, list, line.id);
        isItem = list === "items";
      }
      if (!thing || thing.hidden) stop("bad_request", "One of the things you chose is not available any more.", at + ".id");
      if (thing.sell === false && !config.counter) stop("bad_request", thing.name + " is not sold online. Please ask the shop.", at + ".id");
      return {
        thing: thing,
        isItem: isItem,
        qty: readQty(config, thing, isItem, line.qty, at + ".qty"),
        options: readOptions(config, thing, line.options, at + ".options"),
        variants: readVariants(config, thing, line.variants, at + ".variants"),
        note: readNote(line.note, at + ".note")
      };
    });
  }

  /* Adds up one measure of a line: options marked flat count once, everything else for each one. */
  function perLine(line, base, fromOption, fromVariant) {
    const each = base + sum(line.variants, fromVariant) + sum(line.options, (option) => (option.flat ? 0 : fromOption(option)));
    const once = sum(line.options, (option) => (option.flat ? fromOption(option) : 0));
    return { each: each, once: once, total: each * line.qty + once };
  }

  function lineMinutes(line, base) {
    return perLine(line, base || 0, (option) => option.minutes || 0, (variant) => variant.minutes).total;
  }

  function lineDays(line) {
    return perLine(line, line.thing.days || 0, (option) => option.addDays || 0, (variant) => variant.days).total;
  }

  /* The schedule entry a session start belongs to, or null. */
  function sessionEntry(config, service, startMs) {
    const at = parts(startMs, config.tz);
    for (const back of [0, 1]) { // a start after midnight is listed on the day before
      const dow = (at.dow + 7 - back) % 7;
      const minutes = at.minutes + back * DAY_MINUTES;
      const found = service.schedule.find((entry) => entry.days.includes(dow) && entry.starts.some((start) => clockMinutes(start) === minutes));
      if (found) return found;
    }
    return null;
  }

  /* The price of one, before options and variants. A price set for this person or this
     session is the price; otherwise the quantity decides. */
  function basePrice(config, line, resource, startMs) {
    const thing = line.thing;
    if (resource && resource.priceCents && has(resource.priceCents, thing.id)) return resource.priceCents[thing.id];
    if (thing.mode === "session" && startMs !== null) {
      const entry = sessionEntry(config, thing, startMs);
      if (entry && given(entry.priceCents)) return entry.priceCents;
    }
    let price = thing.priceCents;
    for (const tier of thing.tiers || []) {
      if (line.qty >= tier[0]) price = tier[1];
    }
    return price;
  }

  function needPrice(thing, price, field) {
    if (!isWhole(price)) stop("not_ready", "The price of " + thing.name + " is not set yet. Please ask the shop.", field);
    return price;
  }

  function priceLine(config, line, resource, startMs, at) {
    const base = needPrice(line.thing, basePrice(config, line, resource, startMs), at + ".id");
    const cents = perLine(line, base, (option) => option.priceCents, (variant) => variant.cents);
    if (!Number.isSafeInteger(cents.total) || cents.total > MAX_TOTAL_CENTS) stop("bad_request", "That is more than can be paid at once here.", at + ".qty");
    line.baseCents = base;
    line.unitCents = cents.each;
    line.totalCents = cents.total;
    line.taxable = line.isItem ? line.thing.taxable !== false && config.tax.on.includes("items") : config.tax.on.includes("services");
    return line;
  }

  function lineView(line) {
    return {
      id: line.thing.id, name: line.thing.name, qty: line.qty, unitCents: line.unitCents, totalCents: line.totalCents, minutes: line.minutes || 0,
      options: line.options.map((option) => ({ id: option.id, name: option.name, cents: option.priceCents, flat: option.flat === true })),
      variants: line.variants.map((variant) => ({ id: variant.id, choice: variant.choice, name: variant.name, cents: variant.cents })),
      note: line.note
    };
  }

  // --- what each kind of request sells ---

  function simpleLine(id, name, cents) {
    return { thing: { id: id, name: name }, isItem: false, qty: 1, options: [], variants: [], note: null, minutes: 0, baseCents: cents, unitCents: cents, totalCents: cents, taxable: false };
  }

  function firstId(request, name) {
    if (given(request[name])) return request[name];
    if (!Array.isArray(request.lines) || request.lines.length !== 1 || !isObject(request.lines[0])) return null;
    if (given(request.lines[0].qty) && request.lines[0].qty !== 1) stop("bad_request", "Buy these one at a time.", "lines[0].qty");
    return request.lines[0].id;
  }

  function giftLines(config, request) {
    const gift = config.gift;
    if (!gift) stop("bad_request", "Gift cards are not sold here.", "kind");
    const serviceId = firstId(request, "serviceId");
    if (given(serviceId)) {
      const service = gift.services.includes(serviceId) ? lookup(config, "services", serviceId) : null;
      if (!service || service.hidden) stop("bad_request", "That can not be given as a gift.", "serviceId");
      return [simpleLine(service.id, service.name, needPrice(service, service.priceCents, "serviceId"))];
    }
    const amount = request.amountCents;
    if (!isWhole(amount) || amount < gift.minCents || amount > gift.maxCents) {
      stop("bad_request", "Choose an amount from " + money(gift.minCents, config) + " to " + money(gift.maxCents, config) + ".", "amountCents");
    }
    return [simpleLine("gift", "Gift card", amount)];
  }

  function catalogLine(config, list, id, field) {
    const thing = lookup(config, list, id);
    if (!thing || thing.hidden) stop("bad_request", "That is not for sale any more.", field);
    return [simpleLine(thing.id, thing.name, needPrice(thing, thing.priceCents, field))];
  }

  function onSaleOn(thing, date) {
    const dates = thing.dates;
    return !dates || ((!dates.from || date >= dates.from) && (!dates.until || date <= dates.until));
  }

  function datesWords(config, dates) {
    const day = (date) => label(toMs(date, 0, config.tz), config.tz, config.locale, "day");
    if (dates.from && dates.until) return dates.from === dates.until ? "only on " + day(dates.from) : "only from " + day(dates.from) + " to " + day(dates.until);
    return dates.from ? "only from " + day(dates.from) : "only until " + day(dates.until);
  }

  /* Things sold for a few days only. A booking is checked against the day of the visit when the time is
     picked. An order may be for a day ahead, so only what can not be had on any of those days is refused here. */
  function checkOnSale(config, kind, lines, nowMs) {
    const now = today(config.tz, nowMs);
    const ahead = kind === "order" ? config.order.aheadDays : 0;
    lines.forEach((line, i) => {
      for (let away = 0; away <= ahead; away += 1) {
        if (onSaleOn(line.thing, addDays(now, away))) return;
      }
      stop("sold_out", line.thing.name + ": " + datesWords(config, line.thing.dates) + ".", "lines[" + i + "].id");
    });
  }

  function checkOrderSize(config, lines, subtotal) {
    const order = config.order;
    const pieces = sum(lines, (line) => line.qty);
    if (pieces > order.maxQty) stopTooMany(order.maxQty, "lines");
    if (subtotal > order.maxCents) stop("max_order", "The most for one online order is " + money(order.maxCents, config) + ". Please call us for more.", "lines");
    if (subtotal < order.minCents) stop("min_order", "Online orders start at " + money(order.minCents, config) + ". You are at " + money(subtotal, config) + ".", "lines");
  }

  // --- what comes off: every bundle that fits, then a code or a deal, whichever takes more off ---

  /* Is this moment inside the days and times given? A window past midnight belongs to the day it starts on. */
  function insideWindow(window, at) {
    for (const back of [0, 1]) {
      const dow = (at.dow + 7 - back) % 7;
      const minutes = at.minutes + back * DAY_MINUTES;
      const from = window.from ? clockMinutes(window.from) : 0;
      const to = window.to ? clockMinutes(window.to) : DAY_MINUTES;
      if ((!window.days || window.days.includes(dow)) && minutes >= from && minutes < to) return true;
    }
    return false;
  }

  function takeOff(rule, eligible) {
    if (!eligible) return 0;
    return given(rule.percent) ? percentOf(eligible, rule.percent) : Math.min(rule.cents, eligible);
  }

  function dealCovers(deal) {
    if (deal.bundle) return (line) => line.isItem && (deal.bundle.items ? deal.bundle.items.includes(line.thing.id) : line.thing.group === deal.bundle.group);
    return (line) => deal.on === "any" || (deal.on === "items") === line.isItem;
  }

  /* The deals that count at this moment. */
  function dealsAt(config, kind, momentMs) {
    if (momentMs === null || !["booking", "order", "code"].includes(kind)) return [];
    const at = parts(momentMs, config.tz);
    return config.deals.filter((deal) => insideWindow(deal, at));
  }

  /* One full bundle out of the pieces that are left, the dearest first, or null when there are too few or
     when they are cheaper one by one. lines are sorted already. */
  function nextBundle(deal, lines, left) {
    const pieces = [];
    let missing = deal.bundle.count;
    let worth = 0;
    for (const line of lines) {
      const take = Math.min(left.get(line), missing);
      if (take <= 0) continue;
      pieces.push([line, take]);
      worth += take * line.baseCents;
      missing -= take;
      if (missing === 0) break;
    }
    return missing > 0 || worth <= deal.bundle.cents ? null : { deal: deal, pieces: pieces, cents: worth - deal.bundle.cents };
  }

  /* Puts bundles together until none fits, each time the one that saves most. first: a deal that goes before the others. */
  function fillBundles(choices, lines, first) {
    const left = new Map(lines.map((line) => [line, line.qty]));
    const made = new Map();
    let cents = 0;
    const take = (set) => {
      if (!made.has(set.deal)) made.set(set.deal, { cents: 0, pieces: new Map() });
      const sums = made.get(set.deal);
      sums.cents += set.cents;
      cents += set.cents;
      for (const [line, count] of set.pieces) {
        left.set(line, left.get(line) - count);
        sums.pieces.set(line, (sums.pieces.get(line) || 0) + count);
      }
    };
    let set = null;
    while (first && (set = nextBundle(first.deal, first.lines, left))) take(set);
    do {
      set = null;
      for (const choice of choices) {
        const found = nextBundle(choice.deal, choice.lines, left);
        if (found && (!set || found.cents > set.cents)) set = found;
      }
      if (set) take(set);
    } while (set);
    return { cents: cents, left: left, made: made };
  }

  /* Which pieces go into which bundle. A piece is in one at most, so two bundles may want the same one. Trying each
     of them first as well makes sure that a second bundle on the menu never makes an order dearer. */
  function bundlesOf(deals, lines) {
    const choices = deals.filter((deal) => deal.bundle)
      .map((deal) => ({ deal: deal, lines: lines.filter(dealCovers(deal)).sort((a, b) => b.baseCents - a.baseCents) }));
    let best = fillBundles(choices, lines, null);
    if (choices.length < 2) return best;
    for (const first of choices) {
      const other = fillBundles(choices, lines, first);
      if (other.cents > best.cents) best = other;
    }
    return best;
  }

  /* Something that comes off, and what it comes off: on is how many cents of each line it is spread over. */
  function makeCut(kind, id, name, cents, on) {
    return { kind: kind, id: id, label: name, cents: cents, on: on, base: sum(Array.from(on.values()), (part) => part) };
  }

  /* What a line costs without its pieces that are in a bundle. An extra that is charged once goes with the others. */
  function looseCents(line, left) {
    return left === line.qty ? line.totalCents : left > 0 ? line.unitCents * left + (line.totalCents - line.unitCents * line.qty) : 0;
  }

  /* Everything that comes off, bundles first. typed: the code, checked already, or null. */
  function cutsFor(config, kind, lines, typed, momentMs) {
    const deals = dealsAt(config, kind, momentMs);
    const bundles = bundlesOf(deals, lines);
    const cuts = [];
    for (const deal of deals) {
      const made = bundles.made.get(deal);
      if (!made) continue;
      // The bundle's price is for the things themselves. Extras and sizes are still paid on top.
      cuts.push(makeCut("bundle", deal.id, deal.name, made.cents, new Map(Array.from(made.pieces, ([line, count]) => [line, count * line.baseCents]))));
    }
    let best = null;
    const offer = (rule, cutKind, id, name, covers) => {
      const on = new Map(lines.filter(covers).map((line) => [line, looseCents(line, bundles.left.get(line))]));
      const cut = makeCut(cutKind, id, name, 0, on);
      cut.cents = takeOff(rule, cut.base);
      if (cut.cents > 0 && (!best || cut.cents > best.cents)) best = cut;
    };
    // On a tie the deal wins, so a code that works once is not used up for nothing.
    for (const deal of deals) if (!deal.bundle) offer(deal, "deal", deal.id, deal.name, dealCovers(deal));
    if (typed) offer(typed, "code", typed.code, typed.code, () => true);
    return best ? cuts.concat(best) : cuts;
  }

  function findCode(config, typed, facts) {
    const key = String(typed).trim().toUpperCase();
    const live = facts.code;
    if (live && (!live.code || String(live.code).toUpperCase() === key)) return Object.assign({ code: key }, live);
    return (config.codes || []).find((code) => code.code.toUpperCase() === key) || null;
  }

  /* A date runs to the end of that day in the shop's zone. A live code may carry a moment instead. */
  function hasEnded(until, config, nowMs) {
    if (!given(until)) return false;
    return typeof until === "number" ? nowMs > until : today(config.tz, nowMs) > until;
  }

  /* The code that was typed, once it is sure that it works here. What it takes off is worked out later. */
  function readCode(config, kind, request, facts, subtotal) {
    if (!given(request.code) || request.code === "") return null;
    if (typeof request.code !== "string" || request.code.length > 60) stop("code_invalid", "That code is not valid.", "code");
    const code = findCode(config, request.code, facts);
    if (!code || (!given(code.percent) && !given(code.cents))) stop("code_invalid", "That code is not valid.", "code");
    if (kind === "gift") stop("code_invalid", "Codes do not work on gift cards.", "code");
    if (kind === "plan") stop("code_invalid", "Codes do not work on plans.", "code");
    const on = code.on || "any";
    if (on !== "any" && on !== kind) stop("code_invalid", "That code does not work here.", "code");
    if (hasEnded(code.until, config, facts.nowMs)) stop("code_invalid", "That code has ended.", "code");
    if (code.once && facts.codeUsedBefore) stop("code_invalid", "You have already used that code.", "code");
    if (subtotal < (code.minCents || 0)) stop("code_invalid", "That code needs " + money(code.minCents, config) + " or more.", "code");
    return code;
  }

  // --- the sums ---

  /* The lines as sums the rest of the arithmetic needs.
     off:       what comes off in all
     taxOn(...): tax on some taxable lines after their exact share of everything that comes off, rounded once.
     A piece is a line and some of its cents: all of it, or what is left to pay next to a credit. */
  function makeSums(config, lines, cuts) {
    const subtotal = sum(lines, (line) => line.totalCents);
    const off = sum(cuts, (cut) => cut.cents);
    // How much of these cents the cut is spread over. Part of a line is only ever asked for a service, and a service is
    // never in a bundle: there the cut is on all of the line or on none of it.
    const touched = (cut, piece) => Math.min(cut.on.get(piece.line) || 0, piece.cents);

    const taxOn = (pieces) => {
      const taxable = pieces.filter((piece) => piece.line.taxable);
      if (!taxable.length || !config.tax.percent) return 0;
      let top = BigInt(sum(taxable, (piece) => piece.cents));
      let under = BigInt(1);
      for (const cut of cuts) {
        const base = BigInt(cut.base);
        top = top * base - BigInt(cut.cents) * BigInt(sum(taxable, (piece) => touched(cut, piece))) * under;
        under *= base;
      }
      return share(top, percentUnits(config.tax.percent), under * BigInt(1000000));
    };
    const offOf = (line, cents) => sum(cuts, (cut) => share(cut.cents, touched(cut, { line: line, cents: cents }), cut.base));
    return { subtotal: subtotal, off: off, net: subtotal - off, taxOn: taxOn, offOf: offOf };
  }

  function readTip(config, kind, request, sums) {
    const cents = given(request.tipCents) ? request.tipCents : 0;
    const percent = given(request.tipPercent) ? request.tipPercent : 0;
    if (!isWhole(cents) || cents < 0) stop("bad_request", "The tip must be a whole amount.", "tipCents");
    if (typeof percent !== "number" || !(percent >= 0 && percent <= 100)) stop("bad_request", "The tip can be 0 to 100 percent.", "tipPercent");
    if (cents > 0 && percent > 0) stop("bad_request", "Choose a tip amount or a percentage, not both.", "tipCents");
    if ((cents > 0 || percent > 0) && (kind === "gift" || kind === "plan")) stop("bad_request", "There is no tip on this.", "tipCents");
    if (cents > sums.subtotal) stop("bad_request", "The tip can not be more than " + money(sums.subtotal, config) + ".", "tipCents");
    return percent > 0 ? percentOf(sums.net, percent) : cents;
  }

  // --- credits from a pack or a plan ---

  /* A plan goes first when it covers as much: a visit in a pack was paid for and can wait, one in a plan ends with its month. */
  function creditSource(facts, serviceId, wanted) {
    const planLeft = facts.plan && facts.plan.serviceId === serviceId ? (given(facts.plan.left) ? Math.max(0, facts.plan.left) : Infinity) : 0;
    const packLeft = sum((facts.credits || []).filter((credit) => credit.serviceId === serviceId), (credit) => Math.max(0, credit.left || 0));
    const fromPlan = planLeft > 0 && Math.min(planLeft, wanted) >= Math.min(packLeft, wanted);
    return fromPlan ? { source: "plan", left: planLeft } : { source: "credits", left: packLeft };
  }

  /* Uses credits on the first service that has some, on all of its lines in order. A credit pays for the service itself,
     whoever does it. A bigger size and extras stay to be paid: rest is what is left of each line.
     isWhole: every place of the visit has its credit. */
  function findCredits(kind, request, facts, lines) {
    if (request.useCredit !== true) return null;
    if (kind !== "booking") stop("no_credit", "Credits are for visits. They can not be used here.", "useCredit");
    let source = null;
    let serviceId = null;
    for (const line of lines) {
      const wanted = sum(lines.filter((other) => other.thing.id === line.thing.id), (other) => other.qty);
      const found = creditSource(facts, line.thing.id, wanted);
      if (found.left > 0) {
        source = found;
        serviceId = line.thing.id;
        break;
      }
    }
    if (!source) stop("no_credit", "There is no credit left for this.", "useCredit");
    let left = source.left;
    let count = 0;
    let everyPlace = true;
    const places = new Map();
    const rest = lines.map((line) => {
      const taken = line.thing.id === serviceId ? Math.min(left, line.qty) : 0;
      left -= taken;
      count += taken;
      places.set(line, taken);
      if (taken < line.qty && line.totalCents > 0) everyPlace = false;
      return { line: line, cents: line.totalCents - line.baseCents * taken };
    });
    return { serviceId: serviceId, count: count, source: source.source, places: places, rest: rest, isWhole: everyPlace, isAll: rest.every((piece) => piece.cents === 0) };
  }

  /* What the credits are worth: the price of the places, their share of the discount and the tax included. */
  function creditWorth(credit, sums, tax) {
    if (!credit) return { net: 0, cents: 0 };
    const covered = sum(credit.rest, (piece) => {
      const cents = piece.line.totalCents - piece.cents;
      return cents - sums.offOf(piece.line, cents);
    });
    // Rounding each line's share of the discount may miss a cent: never credit more than there was to pay,
    // and when everything is covered the visit costs exactly nothing.
    const net = credit.isAll ? sums.net : Math.min(covered, sums.net);
    return { net: net, cents: net + tax - sums.taxOn(credit.rest) };
  }

  // --- the policy, in cents ---

  function guestsOf(request, lines) {
    const typed = given(request.partySize) ? request.partySize : 1;
    // Places are what is really taken, so a small partySize can not shrink a fee per guest.
    const places = sum(lines.filter((line) => line.thing.mode === "session" || line.thing.mode === "day"), (line) => line.qty);
    return Math.max(typed, places);
  }

  function checkParty(service, request) {
    const size = request.partySize;
    if (service.mode !== "table") {
      if (given(size) && (!isWhole(size) || size < 1 || size > 1000)) stop("bad_request", "How many people? Use a whole number.", "partySize");
      return;
    }
    if (!isWhole(size)) stop("bad_request", "How many people? Choose a party size.", "partySize");
    if (size < service.partyMin) stop("bad_request", "We book tables from " + plural(service.partyMin, "person", "people") + " up.", "partySize");
    if (size > service.partyMax) stop("bad_request", "Online we book up to " + plural(service.partyMax, "person", "people") + ". Please call us for more.", "partySize");
  }

  /* sums of money: base is what the visit costs after everything that comes off and credits, before tax and tip. */
  function depositOf(policy, sums) {
    if (policy.type !== "deposit" || sums.payable < CARD_MIN_CENTS) return 0;
    const cents = given(policy.depositCents) ? policy.depositCents : percentOf(sums.base, policy.depositPercent);
    if (cents <= 0) return 0;
    return Math.min(sums.payable, Math.max(CARD_MIN_CENTS, cents));
  }

  function holdOf(policy, sums) {
    if (policy.type !== "hold") return 0;
    return given(policy.holdCents) ? policy.holdCents : policy.holdPerGuestCents * sums.guests;
  }

  function feeOf(fee, policy, sums) {
    if (policy.type === "none") return 0;
    // Prepaid and past the free time: what was paid stays paid, unless the shop says less.
    if (!given(fee)) return policy.type === "prepay" ? sums.payable : 0;
    if (fee === "deposit") return policy.type === "prepay" ? sums.payable : depositOf(policy, sums);
    if (fee === "hold") return holdOf(policy, sums);
    if (given(fee.percent)) return percentOf(sums.base, fee.percent);
    if (given(fee.cents)) return fee.cents;
    return fee.perGuestCents * sums.guests;
  }

  /* The fees of policy.withCredit, for a visit that is paid with a pack or a plan. */
  function creditFeesOf(policy, sums) {
    const over = sums.withCredit && policy.withCredit ? policy.withCredit : {};
    return [over.lateFee, over.noShow].filter(given);
  }

  /* A shop that asks nothing of the others may still have a fee for a visit on credit. Then there are terms, and a
     card for the fee: the same as type "card". */
  function termsOnCredit(policy, sums) {
    if (policy.type !== "none") return policy;
    const asCard = Object.assign({}, POLICY_DEFAULTS, policy, { type: "card" });
    return creditFeesOf(policy, sums).some((fee) => feeOf(fee, asCard, sums) > 0) ? asCard : policy;
  }

  /* What a policy comes to for these lines. The fees are worked out now and kept with
     the booking, so a later change of prices or terms never reaches back. */
  function policyInCents(policy, sums) {
    const over = sums.withCredit && policy.withCredit ? policy.withCredit : {};
    const lateFee = has(over, "lateFee") ? over.lateFee : policy.lateFee;
    const noShow = has(over, "noShow") ? over.noShow : policy.noShow;
    return {
      policy: policy, type: policy.type, depositCents: depositOf(policy, sums), holdCents: holdOf(policy, sums),
      lateFeeCents: feeOf(lateFee, policy, sums), noShowFeeCents: feeOf(noShow, policy, sums),
      // Nothing may be due on such a visit, so a fee for it has only the card to come from.
      creditNeedsCard: creditFeesOf(policy, sums).some((fee) => feeOf(fee, policy, sums) > 0)
    };
  }

  function isStricter(a, b) {
    const order = (terms) => [POLICY_TYPES.indexOf(terms.type), terms.depositCents, terms.holdCents, terms.noShowFeeCents, terms.lateFeeCents, terms.policy.cancelHours || 0];
    const left = order(a);
    const right = order(b);
    for (let i = 0; i < left.length; i += 1) {
      if (left[i] !== right[i]) return left[i] > right[i];
    }
    return false;
  }

  function bookingTerms(config, lines, sums, total) {
    let strictest = null;
    for (const line of lines) {
      let policy = policyOf(config, line.thing);
      if (policy.under && total < policy.under.cents) policy = underPolicy(policy);
      const terms = policyInCents(termsOnCredit(policy, sums), sums);
      if (!strictest || isStricter(terms, strictest)) strictest = terms;
    }
    return strictest;
  }

  // --- the gift card ---

  /* What a gift card pays of an amount. A card can not take less than 50 cents, so rather
     than leave 1 to 49 cents the gift card pays a little less. */
  function giftToward(due, have) {
    const pays = Math.min(due, have);
    const left = due - pays;
    return left > 0 && left < CARD_MIN_CENTS ? Math.max(0, due - CARD_MIN_CENTS) : pays;
  }

  /* How much the gift card may pay here. One bought for a service covers one of it at today's price. */
  function giftPower(config, kind, request, facts, lines, sums, credit) {
    if (!given(request.giftCode) || request.giftCode === "") return 0;
    if (kind === "gift" || kind === "plan") stop("gift_invalid", "A gift card can not pay for this.", "giftCode");
    const gift = facts.gift;
    if (!gift) stop("gift_invalid", "That gift card code is not valid.", "giftCode");
    if (gift.serviceId) {
      const booked = lines.filter((entry) => !entry.isItem && entry.thing.id === gift.serviceId);
      const service = lookup(config, "services", gift.serviceId);
      if (!booked.length) stop("gift_invalid", "That gift card is for " + (service ? service.name : "something else") + ".", "giftCode");
      // Every place has a credit already: the gift is kept for another day, not spent on the extras.
      const line = credit ? booked.find((entry) => credit.places.get(entry) < entry.qty) : booked[0];
      if (!line) return 0;
      return line.baseCents - sums.offOf(line, line.baseCents) + sums.taxOn([{ line: line, cents: line.baseCents }]);
    }
    if (!isWhole(gift.balanceCents) || gift.balanceCents <= 0) stop("gift_empty", "That gift card has nothing left on it.", "giftCode");
    return gift.balanceCents;
  }

  // --- the quote itself ---

  function linesFor(config, request, kind, resource, startMs) {
    if (kind === "gift") return giftLines(config, request);
    if (kind === "pack") return catalogLine(config, "packs", firstId(request, "packId"), "packId");
    if (kind === "plan") return catalogLine(config, "plans", firstId(request, "planId"), "planId");
    const sells = { booking: ["services"], order: ["items"], code: ["items", "services"] }[kind];
    return readLines(config, request, sells).map((line, i) => priceLine(config, line, resource, startMs, "lines[" + i + "]"));
  }

  function readSlot(config, request) {
    const slot = request.slot;
    if (!given(slot)) return { start: null, resource: null };
    if (!isObject(slot) || (given(slot.start) && !isWhole(slot.start))) stop("bad_request", "Pick a time again.", "slot");
    let resource = null;
    if (given(slot.resourceId) && slot.resourceId !== "any" && !/^(session|day):/.test(slot.resourceId)) {
      resource = lookup(config, "resources", slot.resourceId);
      if (!resource) stop("bad_request", "Pick a time again.", "slot.resourceId");
    }
    return { start: given(slot.start) ? slot.start : null, resource: resource };
  }

  function makeQuote(config, request, facts) {
    if (!isObject(request)) stop("bad_request", "Choose something first.", "lines");
    const kind = request.kind === undefined ? "booking" : request.kind;
    if (!KINDS.includes(kind)) stop("bad_request", "Choose something first.", "kind");
    const nowMs = facts.nowMs;
    const isBooking = kind === "booking";
    if (kind === "order" && !config.order) stop("not_ready", "Online orders are not taken here.", "kind");
    const slot = isBooking ? readSlot(config, request) : { start: null, resource: null };

    const lines = linesFor(config, request, kind, slot.resource, slot.start);
    const work = isBooking ? workOf(config, request, lines) : null;
    if (work) lines.forEach((line, i) => { line.minutes = work.lineMinutes[i]; });

    const subtotal = sum(lines, (line) => line.totalCents);
    if (subtotal > MAX_TOTAL_CENTS) stop("bad_request", "That is more than can be paid at once here.", "lines");
    if (kind === "order" || kind === "code") checkOnSale(config, kind, lines, nowMs);
    if (kind === "order") checkOrderSize(config, lines, subtotal);

    const typed = readCode(config, kind, request, facts, subtotal);
    const credit = findCredits(kind, request, facts, lines);
    // A visit the credit pays for whole leaves nothing to take off, so the code is kept for another day.
    const cuts = cutsFor(config, kind, lines, credit && credit.isAll ? null : typed, isBooking ? slot.start : nowMs);
    const code = cuts.find((cut) => cut.kind === "code");

    const sums = makeSums(config, lines, cuts);
    const taxCents = sums.taxOn(lines.map((line) => ({ line: line, cents: line.totalCents })));
    const tipCents = readTip(config, kind, request, sums);
    const totalCents = sums.net + taxCents + tipCents;
    if (totalCents > MAX_TOTAL_CENTS) stop("bad_request", "That is more than can be paid at once here.", "lines");

    const worth = creditWorth(credit, sums, taxCents);
    const creditCents = worth.cents;
    sums.payable = totalCents - creditCents;
    sums.base = sums.net - worth.net;
    const allCredit = Boolean(credit) && sums.base === 0;
    // Paid with a pack or a plan, also when a bigger size is paid on top.
    sums.withCredit = allCredit || Boolean(credit && credit.isWhole);
    sums.guests = guestsOf(request, lines);

    const terms = isBooking
      ? bookingTerms(config, lines, sums, totalCents)
      : { policy: {}, type: "prepay", depositCents: 0, holdCents: 0, lateFeeCents: 0, noShowFeeCents: 0 };

    const split = splitDue(terms, sums.payable, slot.start, nowMs);
    const power = giftPower(config, kind, request, facts, lines, sums, credit);
    const giftNow = giftToward(split.now, power);
    const giftLater = giftToward(split.later, power - giftNow);
    const giftCents = giftNow + giftLater;
    const dueNowCents = split.now - giftNow;
    const dueLaterCents = split.later - giftLater;
    if (dueNowCents > 0 && dueNowCents < CARD_MIN_CENTS) stop("min_order", "A card payment starts at " + money(CARD_MIN_CENTS, config) + ". Please add something.", "lines");

    const cancelHours = given(terms.policy.cancelHours) ? terms.policy.cancelHours : null;
    const graceMinutes = terms.policy.graceMinutes || 0;
    const cancelBy = slot.start !== null && cancelHours !== null
      ? freeUntil(slot.start, cancelHours, graceMinutes, isWhole(facts.bookedAt) ? facts.bookedAt : nowMs) : null;
    const hold = holdPlan(terms, slot.start, nowMs);
    const balanceAt = dueLaterCents > 0 ? split.balanceAt : null;
    const worstFee = Math.max(terms.lateFeeCents, terms.noShowFeeCents);
    const needsCard = kind === "plan" || terms.type === "card" || terms.type === "hold" || terms.creditNeedsCard === true ||
      (terms.type === "deposit" && sums.payable > 0 && (dueNowCents > 0 || balanceAt !== null || worstFee > giftCents));

    const quoteOut = {
      ok: true, kind: kind,
      lines: lines.map(lineView),
      minutes: work ? work.minutes : 0, days: work ? work.days : 0,
      subtotalCents: subtotal, discountCents: sums.off, discountLabel: cuts.length ? joinWords(cuts.map((cut) => cut.label)) : null,
      discounts: cuts.map((cut) => ({ kind: cut.kind, id: cut.id, label: cut.label, cents: cut.cents })),
      discountCode: code ? code.id : null,
      taxCents: taxCents, tipCents: tipCents, totalCents: totalCents,
      giftCents: giftCents,
      creditUsed: credit ? { serviceId: credit.serviceId, count: credit.count, source: credit.source } : null,
      creditCents: creditCents,
      dueNowCents: dueNowCents,
      holdCents: terms.holdCents, holdWhen: hold.when, holdAt: hold.at,
      dueLaterCents: dueLaterCents, balanceAt: balanceAt,
      policy: {
        type: terms.type, depositCents: terms.depositCents, holdCents: terms.holdCents, cancelHours: cancelHours, cancelBy: cancelBy,
        graceMinutes: graceMinutes, releaseOn: terms.type === "hold" ? terms.policy.releaseOn || "checkout" : null,
        lateFeeCents: terms.lateFeeCents, noShowFeeCents: terms.noShowFeeCents, needsCard: needsCard, sentences: null
      }
    };
    quoteOut.policy.sentences = policySentences(config, quoteOut, {
      start: slot.start, nowMs: nowMs, giftNow: giftNow, giftLater: giftLater, allCredit: allCredit, isWhole: sums.withCredit,
      from: lines.some((line) => line.thing.from === true), plan: kind === "plan" ? lookup(config, "plans", lines[0].thing.id) : null,
      isFull: split.isFull
    });
    return quoteOut;
  }

  /* The last moment to cancel free: the shop's hours before the visit or, when that is later, a little
     while after booking. Never after the visit starts. */
  function freeUntil(startMs, cancelHours, graceMinutes, bookedAt) {
    const before = startMs - cancelHours * HOUR;
    if (!graceMinutes) return before;
    return Math.min(startMs, Math.max(before, bookedAt + graceMinutes * MINUTE));
  }

  /* What is due at the payment step and what is due after it, before any gift card. */
  function splitDue(terms, payable, start, nowMs) {
    const later = { now: 0, later: payable, balanceAt: null, isFull: false };
    const full = { now: payable, later: 0, balanceAt: null, isFull: true };
    if (terms.type === "prepay") {
      // A visit that costs less than a card can take is paid at the visit.
      return terms.policy.type && payable < CARD_MIN_CENTS ? later : full;
    }
    if (terms.type !== "deposit" && terms.type !== "card") return later;
    const hours = terms.policy.balanceHours;
    const balanceAt = given(hours) && start !== null ? start - hours * HOUR : null;
    if (balanceAt !== null && balanceAt <= nowMs && payable >= CARD_MIN_CENTS) return full;
    const rest = payable - terms.depositCents;
    // A rest of 1 to 49 cents could never be charged to the card later, so it is taken with the deposit.
    if (balanceAt !== null && terms.depositCents > 0 && rest > 0 && rest < CARD_MIN_CENTS) return full;
    return { now: terms.depositCents, later: rest, balanceAt: rest >= CARD_MIN_CENTS ? balanceAt : null, isFull: false };
  }

  function holdPlan(terms, start, nowMs) {
    if (terms.type !== "hold" || terms.holdCents <= 0 || start === null) return { when: null, at: null };
    if (start - nowMs <= HOLD_NOW_MS) return { when: "now", at: null }; // no time: a sweep that places waiting holds must not place a second one
    return { when: "later", at: start - Math.min(terms.policy.holdLeadHours || 72, HOLD_LEAD_MAX_HOURS) * HOUR };
  }

  function quote(config, request, facts) {
    if (!facts || !isWhole(facts.nowMs)) throw new Error("CoreEngine.quote needs facts.nowMs, the time in milliseconds");
    return answer(() => makeQuote(config, request, facts), quoteError);
  }

  // --- the three sentences ---

  function join(sentences) {
    return sentences.filter(Boolean).join(" ");
  }

  function policySentences(config, q, more) {
    if (q.kind !== "booking") return saleSentences(config, q, more);
    return { now: nowSentence(config, q, more), later: laterSentence(config, q, more), cancel: cancelSentence(config, q, more) };
  }

  function dayLabel(config, ms) {
    return label(ms, config.tz, config.locale, "day");
  }

  function visitWord(config) {
    return (config && config.words && config.words.visit) || "visit";
  }

  function creditSentence(config, q, more) {
    if (!q.creditUsed) return "";
    if (more.allCredit) return "This " + visitWord(config) + " is paid with your credit.";
    if (more.isWhole) return q.creditUsed.count === 1 ? "Your credit pays for the service itself." : "Your credits pay for the service itself.";
    return plural(q.creditUsed.count, "place is", "places are") + " paid with your credit.";
  }

  function nowSentence(config, q, more) {
    const cash = (cents) => money(cents, config);
    const type = q.policy.type;
    const due = q.dueNowCents + more.giftNow;
    const credit = creditSentence(config, q, more);
    if (due > 0) {
      const full = q.creditUsed ? "The " + cash(due) + " your credit does not cover" : "The full " + cash(due);
      const what = more.isFull ? full : capital(article(due, config)) + cash(due) + " deposit";
      const covered = more.isFull ? "" : credit;
      if (!more.giftNow) return join([what + " is charged now.", covered]);
      if (!q.dueNowCents) return join([what + " is paid from your gift card. Nothing is charged now.", covered]);
      return join([what + " is due now: " + cash(more.giftNow) + " from your gift card and " + cash(q.dueNowCents) + " charged to your card.", covered]);
    }
    const gift = more.giftLater ? cash(more.giftLater) + " is paid from your gift card." : "";
    if (type === "hold" && q.holdCents > 0) {
      const amount = cash(q.holdCents);
      const held = q.holdWhen === "later"
        ? "Your card is saved now. On " + dayLabel(config, q.holdAt) + ", " + amount + " is held on it, not charged."
        : amount + " is held on your card, not charged.";
      return join([credit, gift, held, q.policy.releaseOn === "arrived" ? "It is let go when you arrive." : ""]);
    }
    return join([credit, gift, "No charge now.", q.policy.needsCard ? "Your card is kept on file." : ""]);
  }

  function laterSentence(config, q, more) {
    if (!q.dueLaterCents) return "";
    const amount = money(q.dueLaterCents, config);
    const isRest = q.dueNowCents + more.giftNow + more.giftLater + q.creditCents > 0;
    const what = isRest ? "The remaining " + amount : amount;
    const when = q.balanceAt !== null
      ? " is charged to your card on " + label(q.balanceAt, config.tz, config.locale, "full") + "."
      : " is due at your " + visitWord(config) + ".";
    return what + when + (more.from ? " That is the starting price. The final price is set at your " + visitWord(config) + "." : "");
  }

  /* "the $20 deposit is kept", "the $50 is charged", "a $25 late fee applies". The amount is always said: a deposit paid with a gift card shows nowhere else. */
  function feeWords(config, q, cents, name) {
    if (!cents) return "";
    const type = q.policy.type;
    const paid = q.totalCents - q.creditCents;
    if (type === "deposit" && cents === q.policy.depositCents) return "the " + money(cents, config) + " deposit is kept";
    if (type === "prepay" && cents === paid) return "what you paid is not refunded";
    if (type === "prepay" && paid && cents > paid) return article(cents, config) + money(cents, config) + " " + name + " applies"; // more than was paid: the number has to be said
    if (type === "hold" && cents === q.policy.holdCents) return "the " + money(cents, config) + " is charged";
    if (type === "deposit" && cents < q.policy.depositCents) return money(cents, config) + " of the deposit is kept";
    if (type === "prepay" && cents < paid) return money(cents, config) + " of what you paid is kept";
    // Never a word about a card that nobody was asked for.
    return article(cents, config) + money(cents, config) + " " + name + (q.policy.needsCard ? " is charged to your card" : " applies");
  }

  /* "a $20", "an $85": a number that is said with eight, eleven or eighteen in front. */
  function article(cents, config) {
    const said = (/\d+/.exec(money(cents, config)) || [""])[0];
    return /^8/.test(said) || said === "11" || said === "18" ? "an " : "a ";
  }

  function capital(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /* Nobody counts to 336 hours. From two days on a length of time reads in days, and keeps any hours over. */
  function hoursWords(hours) {
    if (hours < 48) return plural(hours, "hour");
    const rest = hours % 24;
    return plural(Math.floor(hours / 24), "day") + (rest ? " and " + plural(rest, "hour") : "");
  }

  /* The same for a number of minutes, from two hours on. */
  function minutesWords(minutes) {
    if (minutes < 120) return plural(minutes, "minute");
    const rest = minutes % 60;
    return hoursWords(Math.floor(minutes / 60)) + (rest ? " and " + plural(rest, "minute") : "");
  }

  function cancelSentence(config, q, more) {
    const terms = q.policy;
    const visit = visitWord(config);
    if (terms.type === "none") return "";
    const late = feeWords(config, q, terms.lateFeeCents, "late fee");
    const missed = feeWords(config, q, terms.noShowFeeCents, "no-show fee");
    const credit = q.creditUsed ? "the credit is not returned" : "";
    const lost = joinWords([late, credit].filter(Boolean));
    const out = [];
    if (!lost) out.push("Free to cancel until the " + visit + " starts.");
    else if (terms.cancelBy !== null && terms.cancelBy < more.nowMs) {
      out.push("Your " + visit + " is less than " + hoursWords(terms.cancelHours) + " away, so it is too late to cancel for free. If you cancel, " + lost + ".");
    } else {
      let until = "Free to cancel until the " + visit + " starts.";
      if (terms.cancelHours > 0) {
        until = terms.cancelBy !== null
          ? "Free to cancel until " + label(terms.cancelBy, config.tz, config.locale, "full") + "."
          : "Free to cancel up to " + hoursWords(terms.cancelHours) + " before your " + visit +
            (terms.graceMinutes ? ", and always for " + minutesWords(terms.graceMinutes) + " after booking" : "") + ".";
      }
      out.push(until + " After that " + lost + ".");
    }
    // When missing the visit costs the same as cancelling late, one sentence says it all.
    if (missed && missed !== late) out.push("If you do not come, " + missed + ".");
    return out.join(" ");
  }

  /* Orders, gift cards, packs, prepaid codes and plans: paid in full now. */
  function saleSentences(config, q, more) {
    const total = q.dueNowCents + q.giftCents;
    let now = money(q.dueNowCents, config) + " is charged now.";
    if (!total) now = "Nothing to pay.";
    else if (!q.dueNowCents) now = "The full " + money(total, config) + " is paid from your gift card. Nothing is charged now.";
    else if (q.giftCents) now = money(q.giftCents, config) + " is paid from your gift card and " + money(q.dueNowCents, config) + " is charged to your card now.";
    let later = "";
    let cancel = "";
    if (q.kind === "order") cancel = "You can cancel for a full refund until we start making it.";
    if (q.kind === "code" && config.passes.selfRefund) cancel = "You can cancel for a full refund until it is used.";
    if (more.plan) {
      later = money(more.plan.priceCents, config) + " is charged every " + more.plan.interval + " until you stop the plan.";
      cancel = "You can stop it any time. It then runs to the end of the " + more.plan.interval + " you have paid for.";
    }
    return { now: now, later: later, cancel: cancel };
  }

  // ---------------------------------------------------------------------
  // 6. Free times
  // ---------------------------------------------------------------------

  // --- what the request takes up ---

  function travels(resource) {
    return resource.kind === "van";
  }

  function mayDo(resource, services) {
    return services.every((service) =>
      (!service.resources || service.resources.includes(resource.id)) && (!resource.services || resource.services.includes(service.id)));
  }

  function zoneOf(config, request) {
    // The address decides. A zone typed next to a ZIP from somewhere else counts for nothing.
    if (given(request.postal) && request.postal !== "") return zoneFor(config, request.postal);
    return given(request.zone) && lookup(config, "zones", request.zone) ? request.zone : null;
  }

  /* Does this van go to the zone on this weekday? A van with no zoneDays goes everywhere, every day. */
  function vanServes(config, resource, zone, dow) {
    if (!travels(resource) || !config.zones.length || !resource.zoneDays) return true;
    const list = has(resource.zoneDays, dow) ? resource.zoneDays[dow] : [];
    return zone !== null && list.includes(zone);
  }

  function minutesForParty(service, size) {
    const row = service.minutesByParty.find((entry) => entry[0] >= size);
    if (!row) stop("bad_request", "Online we book up to " + plural(service.partyMax, "person", "people") + ". Please call us for more.", "partySize");
    return row[1];
  }

  function minutesOfLine(line, request) {
    const service = line.thing;
    if (service.mode === "appointment") return lineMinutes(line, service.minutes);
    if (service.mode === "table") return minutesForParty(service, request.partySize);
    return service.minutes || 0; // sessions share one start, a day is a day
  }

  /* Sessions and days are places, not people: the resource is the service itself. */
  function placesOf(lines, mode) {
    const taken = new Map();
    for (const line of lines) {
      const id = mode + ":" + ((mode === "day" && line.thing.dayPool) || line.thing.id);
      const entry = taken.get(id) || { resourceId: id, service: line.thing, units: 0, capacity: mode === "session" ? line.thing.capacity : line.thing.perDay };
      entry.units = mode === "session" ? entry.units + line.qty : 1; // catering takes one place of the day, however many guests
      taken.set(id, entry);
    }
    return Array.from(taken.values());
  }

  /* Everything the free times need to know about a request. Stops on anything that does not fit. */
  function workOf(config, request, readAlready) {
    const lines = readAlready || readLines(config, request, ["services"]);
    const services = lines.map((line) => line.thing);
    const first = services[0];
    if (services.some((service) => service.mode !== first.mode || service.resourceKind !== first.resourceKind)) {
      stop("mixed_lines", "These can not be booked together. Please book them one at a time.", "lines");
    }
    services.forEach((service) => checkParty(service, request));
    const mode = first.mode;
    const each = lines.map((line) => minutesOfLine(line, request));
    const work = {
      mode: mode, lines: lines, services: unique(services), lineMinutes: each, resourceKind: first.resourceKind,
      minutes: mode === "appointment" ? sum(each, (minutes) => minutes) : Math.max(...each),
      before: Math.max(...services.map((service) => service.buffer.before)), after: Math.max(...services.map((service) => service.buffer.after)),
      units: 1, days: 0, zone: null, resources: [], places: [], party: given(request.partySize) ? request.partySize : 1, outOfArea: false
    };
    if (mode === "session" || mode === "day") {
      work.places = placesOf(lines, mode);
      work.units = Math.max(...work.places.map((place) => place.units));
      work.before = 0; // places in a room or in a day are counted, not cleared one by one
      work.after = 0;
      return work;
    }
    if (mode === "days") {
      work.days = sum(lines, lineDays);
      work.dropOff = clockMinutes(first.dropOff);
      work.pickUp = clockMinutes(services[services.length - 1].pickUp);
    }
    work.resources = config.resources.filter((resource) => resource.kind === first.resourceKind && mayDo(resource, work.services));
    if (mode === "table") {
      // The smallest table that fits comes first, so that big tables stay free for big parties.
      work.resources = work.resources.filter((table) => table.seats && table.seats.min <= work.party && work.party <= table.seats.max);
      work.resources = work.resources.map((table, i) => ({ table: table, i: i }))
        .sort((a, b) => a.table.seats.max - b.table.seats.max || a.i - b.i).map((entry) => entry.table);
    }
    // A price can be asked for before the address is known. Free times can not.
    if (first.resourceKind === "van" && !readAlready) addTravel(config, request, work);
    return work;
  }

  function addTravel(config, request, work) {
    work.before += config.booking.travelMinutes;
    if (!config.zones.length) return;
    work.zone = zoneOf(config, request);
    const nothingTyped = (!given(request.postal) || request.postal === "") && !given(request.zone);
    const allEverywhere = work.resources.length > 0 && work.resources.every((van) => !van.zoneDays);
    if (nothingTyped && !allEverywhere) stop("bad_request", "Enter your ZIP code so we can check that we come to you.", "postal");
    const everServes = (van) => [0, 1, 2, 3, 4, 5, 6].some((dow) => vanServes(config, van, work.zone, dow));
    work.resources = work.resources.filter(everServes);
    work.outOfArea = work.resources.length === 0;
  }

  function need(config, request) {
    return answer(() => {
      if (!isObject(request)) stop("bad_request", "Choose something first.", "lines");
      const work = workOf(config, request);
      return {
        ok: true, mode: work.mode, minutes: work.minutes, before: work.before, after: work.after, resourceKind: work.resourceKind,
        resourceIds: work.places.length ? work.places.map((place) => place.resourceId) : work.resources.map((resource) => resource.id),
        units: work.units, zone: work.zone, days: work.days
      };
    }, quoteError);
  }

  // --- what is taken already ---

  /* Reservations by resource, in order of start, so that a month of openings does not read the whole list each time. */
  function takenBy(state) {
    const map = new Map();
    for (const row of (state && state.reservations) || []) {
      if (row.active === false) continue;
      if (!map.has(row.resource_id)) map.set(row.resource_id, []);
      map.get(row.resource_id).push(row);
    }
    for (const rows of map.values()) rows.sort((a, b) => a.start_at - b.start_at);
    return map;
  }

  /* Units in use at any point of a stretch of time: the same sum the store checks when it reserves. */
  function unitsIn(taken, resourceId, start, end) {
    let units = 0;
    for (const row of taken.get(resourceId) || []) {
      if (row.start_at >= end) break;
      if (row.end_at > start) units += given(row.units) ? row.units : 1;
    }
    return units;
  }

  function bookedMinutes(taken, resourceId, from, to) {
    return sum(taken.get(resourceId) || [], (row) =>
      (row.kind === "block" ? 0 : Math.max(0, Math.min(row.end_at, to) - Math.max(row.start_at, from)) / MINUTE));
  }

  // --- the times a day offers, before asking whether they are free ---

  function resourceRanges(config, resource, date) {
    if (resource.off && resource.off.includes(date)) return [];
    return hoursWithin(config, resource.hours, date);
  }

  /* When on a date the services can be done: the part of the day their "only" windows leave, or null when
     it is not one of their days. outside: a window that is open even though the shop is not. It opens days that
     are closed every week. A day somebody closed or gave other hours by hand stays as they set it. */
  function visitWindow(config, services, date) {
    if (!services.every((service) => onSaleOn(service, date))) return null;
    const only = onlyWindow(services, dowOf(date));
    const mayOpen = only && services.every((service) => service.only && service.only.outside) && !config.closed.includes(date) && !has(config.hoursOn, date);
    const outside = mayOpen && only.from < only.to ? [only.from, only.to] : null;
    if (config.counter) return { from: 0, to: LATEST_MINUTE, outside: outside };
    return only && { from: only.from, to: only.to, outside: outside };
  }

  /* The hours a person, table or van can be booked in on a date, with a window outside opening hours when there
     is one. Someone with a week of their own who has that weekday off stays off. */
  function workingRanges(config, resource, date, window) {
    const usual = resourceRanges(config, resource, date);
    if (!window.outside || (resource.off && resource.off.includes(date))) return usual;
    if (resource.hours && !resource.hours[dowOf(date)].length) return usual;
    if (!config.counter) return [window.outside];
    return usual.concat([window.outside]).sort((a, b) => a[0] - b[0]);
  }

  /* Cuts the day down to the "only" windows of all services. null when the weekday is not one of their days. */
  function onlyWindow(services, dow) {
    let from = 0;
    let to = LATEST_MINUTE;
    for (const service of services) {
      if (!service.only) continue;
      if (service.only.days && !service.only.days.includes(dow)) return null;
      if (service.only.from) from = Math.max(from, clockMinutes(service.only.from));
      if (service.only.to) to = Math.min(to, clockMinutes(service.only.to));
    }
    return { from: from, to: to };
  }

  /* The last start on a weekday in minutes, or null when the service has none that day. */
  function lastStartOn(service, dow) {
    const last = isObject(service.lastStart) ? service.lastStart[dow] : service.lastStart;
    return given(last) ? clockMinutes(last) : null;
  }

  /* Start times on the grid for one person, table or van. The grid counts from opening; the work has to be
     done by closing. Only a table with a last start may be kept longer, and only in the opening hours
     that last start belongs to: "last seating 20:30" says nothing about how lunch ends.
     tooLong collects what the work is too long for: each stretch, with the last start in it that would run over. */
  function gridStarts(config, work, resource, ranges, date, window, tooLong) {
    const starts = [];
    const lasts = work.services.map((service) => lastStartOn(service, dowOf(date)));
    const lastStart = Math.min(...lasts.map((last) => (last === null ? LATEST_MINUTE : last)));
    const step = config.counter ? COUNTER_STEP : config.booking.slotMinutes;
    for (const range of ranges) {
      const closing = toMs(date, Math.min(range[1], window.to), config.tz);
      const mayStay = work.mode === "table" && lasts.every((last) => last !== null && range[0] <= last && last <= range[1]);
      let over = null;
      for (let minute = range[0]; minute < range[1]; minute += step) {
        if (minute < window.from || minute > lastStart) continue;
        const start = toMs(date, minute, config.tz);
        const end = start + work.minutes * MINUTE;
        if (start >= closing) continue;
        if (end > closing && !mayStay) {
          over = start;
          continue;
        }
        // On the night the clocks go forward two local times are the same moment.
        if (!starts.length || starts[starts.length - 1].start < start) starts.push({ start: start, end: end });
      }
      if (over !== null) tooLong.push({ start: over, from: range[0], to: Math.min(range[1], window.to), resource: resource });
    }
    return starts;
  }

  /* The drop-off and pick-up of a job over several open days. Days the shop or the bay is closed are
     skipped when counting, but the car stays where it is, so the whole stretch is taken. */
  function daysStretch(config, work, resource, date, window) {
    if (!workingRanges(config, resource, date, window).length) return null;
    let day = date;
    let counted = 1;
    for (let looked = 0; counted < work.days; looked += 1) {
      if (looked > 366) return null; // a shop that never opens again
      day = addDays(day, 1);
      if (resourceRanges(config, resource, day).length) counted += 1;
    }
    const start = toMs(date, work.dropOff, config.tz);
    const end = toMs(day, work.pickUp, config.tz);
    return end > start ? { start: start, end: end } : null;
  }

  /* The scheduled starts of a session on a date. The schedule says when it runs, so weekly opening hours
     do not cut it; a closed day does, and so do one-off hours for that date. */
  function sessionStarts(config, service, date, tooLong) {
    if (config.closed.includes(date)) return [];
    const dow = dowOf(date);
    const oneOff = has(config.hoursOn, date) ? config.hoursOn[date] : null;
    const out = [];
    for (const entry of service.schedule) {
      if (!entry.days.includes(dow)) continue;
      for (const clock of entry.starts) {
        const minute = clockMinutes(clock);
        const start = toMs(date, minute, config.tz);
        const within = oneOff && oneOff.find((range) => range[0] <= minute && minute < range[1]);
        if (within && minute + service.minutes > within[1]) tooLong.push({ start: start, from: within[0], to: within[1], resource: null });
        if (oneOff && !oneOff.some((range) => range[0] <= minute && minute + service.minutes <= range[1])) continue;
        if (out.some((known) => known.start === start)) continue;
        out.push({ start: start, end: start + service.minutes * MINUTE, name: entry.label || "" });
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }

  /* A date for catering: one start for the whole day, or the hours to choose from. Whatever the hour, it takes
     one of the day's places, so every start carries the whole day (from, to) it counts against. */
  function dayStarts(config, work, date) {
    const from = toMs(date, 0, config.tz);
    const to = toMs(date, DAY_MINUTES, config.tz);
    const lists = work.services.filter((service) => service.times).map((service) => service.times.map(clockMinutes));
    if (!lists.length) return [{ start: from, end: to, from: from, to: to, name: "", takers: [] }];
    return unique(lists[0]).filter((minute) => lists.every((list) => list.includes(minute))).sort((a, b) => a - b).map((minute) => {
      const start = toMs(date, minute, config.tz);
      return { start: start, end: work.minutes ? start + work.minutes * MINUTE : Math.max(to, start + HOUR), from: from, to: to, name: "", takers: [] };
    });
  }

  /* Every start a date could offer, each with who or what could take it:
     { start, end, name, takers: [{ resource, order }] }  or, for sessions and days, no takers. */
  function candidatesOn(config, work, date, resources, tooLong) {
    const window = visitWindow(config, work.services, date);
    if (!window) return [];
    if (work.mode === "day") {
      const known = config.hours || has(config.hoursOn, date); // catering does not need opening hours to be on file
      if (config.closed.includes(date) || (known && !hoursOn(config, date).length && !window.outside)) return [];
      return dayStarts(config, work, date);
    }
    if (work.mode === "session") {
      const lists = work.services.map((service) => sessionStarts(config, service, date, tooLong));
      return lists[0]
        .filter((entry) => lists.every((list) => list.some((other) => other.start === entry.start)))
        .map((entry) => ({ start: entry.start, end: entry.start + work.minutes * MINUTE, name: entry.name, takers: [] }));
    }
    const byStart = new Map();
    for (const resource of resources) {
      const starts = work.mode === "days"
        ? [daysStretch(config, work, resource, date, window)].filter(Boolean)
        : gridStarts(config, work, resource, workingRanges(config, resource, date, window), date, window, tooLong);
      for (const entry of starts) {
        const key = entry.start + "|" + entry.end;
        if (!byStart.has(key)) byStart.set(key, { start: entry.start, end: entry.end, name: "", takers: [] });
        const takers = byStart.get(key).takers;
        if (!takers.includes(resource)) takers.push(resource);
      }
    }
    return Array.from(byStart.values()).sort((a, b) => a.start - b.start || a.end - b.end);
  }

  // --- putting it together for one date ---

  /* Who may take the job: everyone who can, or only the one asked for. */
  function chosenResources(work, wanted) {
    if (!given(wanted) || wanted === "any") return work.resources;
    if (work.places.length) {
      if (!work.places.some((place) => place.resourceId === wanted)) stop("bad_request", "Pick a time again.", "slot.resourceId");
      return work.resources;
    }
    const found = work.resources.filter((resource) => resource.id === wanted);
    if (!found.length && !work.outOfArea) stop("bad_request", "That choice is not available for this. Please choose again.", "resourceId");
    return found;
  }

  /* Why the work does not fit into an open day. stretches: from gridStarts, only the ones that are not over yet.
     It names the shop's closing time only when that is what is in the way. */
  function shortDayWords(config, work, date, stretches, named, earliest) {
    const small = ["", "one hour", "two hours", "three hours", "four hours", "five hours", "six hours", "seven hours", "eight hours", "nine hours", "ten hours", "eleven hours", "twelve hours"];
    const takes = "That takes " + (work.minutes % 60 === 0 && small[work.minutes / 60] || minutesWords(work.minutes)) + ", and ";
    const said = (range) => clockText(range[0], config.locale) + " to " + clockText(range[1], config.locale);
    const isIn = (ranges, one) => ranges.some((range) => range[0] === one[0] && range[1] === one[1]);
    const left = [];
    stretches.forEach((one) => { if (!isIn(left, [one.from, one.to])) left.push([one.from, one.to]); });
    left.sort((a, b) => a[0] - b[0]);
    const shop = hoursOn(config, date).filter((range) => toMs(date, range[1], config.tz) > earliest);
    if (shop.length && shop.every((range) => isIn(left, range))) {
      if (shop.length > 1) return takes + "we are open " + joinWords(shop.map(said)) + " that day.";
      return takes + "we close at " + clockText(shop[0][1], config.locale) + (shop[0][1] >= DAY_MINUTES ? " that night." : " that day.");
    }
    const who = named && stretches[0].resource;
    const own = who ? resourceRanges(config, who, date) : [];
    if (who && who.kind === "staff" && left.every((range) => isIn(own, range))) return takes + who.name + " is here from " + joinWords(left.map(said)) + " that day.";
    return takes + "there is not that much time that day.";
  }

  /* All starts on a date and which of them are free. reason is set when the whole day is out.
     config.counter is set by the console's operations for one call: at the counter there is no lead time (a start
     that has just begun is fine), no "only" window, any five minutes, up to a year ahead. Free is still free. */
  function scanDay(config, work, date, taken, nowMs, resources, named) {
    const none = (reason) => ({ reason: reason, starts: [] });
    if (work.outOfArea) return none("out_of_area");
    if (work.mode === "table" && !resources.length) return none("full"); // no table here seats this many
    const now = today(config.tz, nowMs);
    const away = daysBetween(now, date);
    if (away > (config.counter ? COUNTER_DAYS : config.booking.horizonDays)) return none("too_far");
    if (away < -1) return none("too_soon");
    const there = resources.filter((resource) => vanServes(config, resource, work.zone, dowOf(date)));
    if (resources.length && !there.length) return none("not_that_day");
    const earliest = config.counter ? nowMs - COUNTER_STEP * MINUTE + 1 : nowMs + config.booking.leadMinutes * MINUTE;
    const tooLong = [];
    const starts = candidatesOn(config, work, date, there, tooLong);
    // Nothing can start in time, but the day is not over: something shorter would still fit into its hours.
    if (away >= 0 && !starts.some((entry) => entry.start >= earliest)) {
      const ahead = tooLong.filter((one) => one.start >= earliest);
      if (ahead.length) return { reason: "short_day", message: shortDayWords(config, work, date, ahead, named, earliest), starts: [] };
    }
    if (!starts.length) return none(away < 0 || tooLong.length ? "too_soon" : "closed");

    const leadDays = work.mode === "day" && !config.counter ? Math.max(...work.services.map((service) => service.leadDays)) : 0;
    const dayStart = toMs(date, 0, config.tz);
    const dayEnd = toMs(date, DAY_MINUTES, config.tz);
    const load = new Map(); // minutes booked that day, counted once per resource and only when needed
    const loadOf = (resource) => {
      if (!load.has(resource.id)) load.set(resource.id, bookedMinutes(taken, resource.id, dayStart, dayEnd));
      return load.get(resource.id);
    };
    for (const entry of starts) {
      // Today is a day, not a moment: without an hour to choose from it is not too soon at noon.
      const isWholeDay = work.mode === "day" && entry.start === entry.from;
      entry.early = (work.mode === "day" && away < leadDays) || (!isWholeDay && entry.start < earliest);
      if (work.places.length) {
        const spare = work.places.map((place) => {
          const span = placeSpan(work, place, entry);
          return place.capacity - unitsIn(taken, place.resourceId, span.from, span.to);
        });
        entry.isFree = work.places.every((place, i) => spare[i] >= place.units);
        entry.left = Math.max(0, Math.min(...spare));
        entry.resourceId = work.places[0].resourceId;
        continue;
      }
      const from = entry.start - work.before * MINUTE;
      const to = entry.end + work.after * MINUTE;
      entry.free = entry.takers.filter((resource) => unitsIn(taken, resource.id, from, to) === 0);
      entry.isFree = entry.free.length > 0;
      entry.left = entry.free.length;
      entry.resourceId = entry.isFree ? pickResource(work, entry.free, loadOf, named).id : null;
    }
    return { reason: null, starts: starts };
  }

  /* Tables come smallest first already. People and vans: whoever has the least booked that day, so work is shared. */
  function pickResource(work, free, loadOf, named) {
    if (named || work.mode === "table") return free[0];
    let best = free[0];
    for (const resource of free) {
      if (loadOf(resource) < loadOf(best)) best = resource;
    }
    return best;
  }

  /* The time a place is counted in: a session for its own length, catering for the whole day. */
  function placeSpan(work, place, entry) {
    if (work.mode === "session") return { from: entry.start, to: entry.start + place.service.minutes * MINUTE };
    return { from: entry.from, to: entry.to };
  }

  function slotLabel(config, work, entry) {
    const words = (ms, style) => label(ms, config.tz, config.locale, style);
    if (work.mode === "day" && entry.start === entry.from) return words(entry.start, "day");
    if (work.mode === "days") return "Drop off " + words(entry.start, "full") + ", pick up " + words(entry.end, "full");
    return words(entry.start, "time");
  }

  /* What one place at this start costs, before options. Two different sessions at one start are paid for together.
     null while the shop has not set a price. */
  function sessionPrice(config, work, start) {
    const prices = work.services.map((service) => basePrice(config, work.lines.find((line) => line.thing === service), null, start));
    return prices.every(isWhole) ? sum(prices, (price) => price) : null;
  }

  /* wants.each: one slot for every person or table at a start. wants.all: also what is taken or full, with left 0.
     Starts too close to now are never listed: nobody can have them, so they are neither. */
  function slotsOn(config, work, date, taken, nowMs, resources, named, wants) {
    const day = scanDay(config, work, date, taken, nowMs, resources, named);
    if (day.reason) return Object.assign({ date: date, slots: [], reason: day.reason }, day.message ? { message: day.message } : {});
    const inTime = day.starts.filter((entry) => !entry.early);
    const free = inTime.filter((entry) => entry.isFree);
    const slotList = [];
    for (const entry of wants && wants.all ? inTime : free) {
      const add = (resourceId, left) => {
        const slot = { start: entry.start, end: entry.end, resourceId: resourceId, left: left, label: slotLabel(config, work, entry) };
        if (entry.name) slot.name = entry.name;
        if (work.mode === "session") Object.assign(slot, { kind: entry.name || null, priceCents: sessionPrice(config, work, entry.start) });
        slotList.push(slot);
      };
      if (!wants || !wants.each || work.places.length) add(entry.resourceId, entry.isFree ? entry.left : 0);
      else {
        for (const resource of entry.takers) {
          const isFree = entry.free.includes(resource);
          if (isFree || wants.all) add(resource.id, isFree ? 1 : 0);
        }
      }
    }
    return { date: date, slots: slotList, reason: free.length ? null : inTime.length ? "full" : "too_soon" };
  }

  function needNow(nowMs, what) {
    if (!isWhole(nowMs)) throw new Error("CoreEngine." + what + " needs nowMs, the time in milliseconds");
  }

  function slots(config, query, state, nowMs) {
    needNow(nowMs, "slots");
    const date = isObject(query) ? query.date : null;
    return answer(() => {
      if (!isDate(date)) stop("bad_request", "Pick a day.", "date");
      const work = workOf(config, query);
      return slotsOn(config, work, date, takenBy(state), nowMs, chosenResources(work, query.resourceId), isNamed(query.resourceId),
        { each: query.each === true, all: query.all === true });
    }, (refusal) => ({ date: date, slots: [], reason: refusal.code, error: quoteError(refusal).error }));
  }

  function isNamed(resourceId) {
    return given(resourceId) && resourceId !== "any";
  }

  /* left: places left that day for sessions and catering, otherwise how many start times are open. */
  function days(config, query, state, nowMs) {
    needNow(nowMs, "days");
    return answer(() => {
      const from = isObject(query) ? query.from : null;
      const count = isObject(query) && given(query.count) ? query.count : 7;
      if (!isDate(from)) stop("bad_request", "Pick a day.", "from");
      if (!isWhole(count) || count < 1 || count > 366) stop("bad_request", "Ask for 1 to 366 days.", "count");
      const work = workOf(config, query);
      const resources = chosenResources(work, query.resourceId);
      const taken = takenBy(state);
      const rows = [];
      for (let i = 0; i < count; i += 1) {
        const day = slotsOn(config, work, addDays(from, i), taken, nowMs, resources, isNamed(query.resourceId));
        let left = day.slots.length;
        if (work.mode === "session") left = sum(day.slots, (slot) => slot.left);
        if (work.mode === "day") left = Math.max(0, ...day.slots.map((slot) => slot.left)); // the hours share the day's places
        rows.push(Object.assign({ date: day.date, open: day.slots.length > 0, left: left, reason: day.reason }, day.message ? { message: day.message } : {}));
      }
      return rows;
    }, quoteError);
  }

  // --- taking a time ---

  const PLACE_WORDS = {
    closed: "We are closed then. Pick another time.",
    too_soon: "That is too soon. Pick a later time.",
    too_far: "That is further ahead than we book. Pick an earlier day.",
    out_of_area: "We do not come to that area.",
    not_that_day: "We are not in your area that day. Pick another day.",
    slot_taken: "That time was just taken. Pick another one."
  };

  function refusePlace(reason) {
    // "not that day" is a reason for the page; the answer code is the one for areas.
    stop(reason === "not_that_day" ? "out_of_area" : reason, PLACE_WORDS[reason], "slot", { reason: reason });
  }

  /* Takes a time only if slots() would offer it right now, and says what to reserve. */
  function place(config, request, state, nowMs) {
    needNow(nowMs, "place");
    return answer(() => {
      if (!isObject(request)) stop("bad_request", "Choose something first.", "lines");
      const slot = request.slot;
      if (!isObject(slot) || !isWhole(slot.start)) stop("bad_request", "Pick a time.", "slot");
      const work = workOf(config, request);
      const named = isNamed(slot.resourceId);
      const resources = chosenResources(work, slot.resourceId);
      const taken = takenBy(state);
      const own = parts(slot.start, config.tz).date;
      const looked = [own, addDays(own, -1)].map((date) => ({ date: date, day: scanDay(config, work, date, taken, nowMs, resources, named) }));
      // After midnight a start may belong to the evening before.
      const hit = looked.map((entry) => ({ date: entry.date, start: entry.day.starts.find((start) => start.start === slot.start) })).find((entry) => entry.start);
      if (!hit) refusePlace(missReason(config, looked[0].day, slot.start, nowMs));
      if (hit.start.early) refusePlace("too_soon");
      if (!hit.start.isFree) refusePlace("slot_taken");
      return Object.assign({
        ok: true, start_at: hit.start.start, end_at: hit.start.end, resource_id: hit.start.resourceId,
        date: hit.date, mode: work.mode, zone: work.zone
      }, { reservations: rowsFor(work, hit.start) });
    }, placeError);
  }

  /* Why a time that is not on the list is not on it. */
  function missReason(config, day, start, nowMs) {
    // The code stays "closed", which every page knows. The reason and the words say more.
    if (day.reason === "short_day") stop("closed", day.message, "slot", { reason: day.reason });
    if (day.reason) return day.reason;
    if (start < nowMs) return "too_soon";
    const first = day.starts[0].start;
    const last = day.starts[day.starts.length - 1].start;
    if (start > first && start < last) stop("bad_request", "That is not one of our start times. Pick another one.", "slot");
    return "closed";
  }

  function rowsFor(work, entry) {
    if (work.places.length) {
      return work.places.map((place) => {
        const span = placeSpan(work, place, entry);
        return { resource_id: place.resourceId, start_at: span.from, end_at: span.to, units: place.units, capacity: place.capacity, kind: "booking" };
      });
    }
    return [{
      resource_id: entry.resourceId, start_at: entry.start - work.before * MINUTE, end_at: entry.end + work.after * MINUTE, units: 1, capacity: 1, kind: "booking"
    }];
  }

  // ---------------------------------------------------------------------
  // 7. Pickup times and the live line
  // ---------------------------------------------------------------------

  const ORDER_GONE = ["cancelled", "expired"];

  function isPaused(state, nowMs) {
    const queue = state && state.live_queue;
    if (!queue || !queue.paused) return false;
    return !given(queue.until) || queue.until > nowMs; // no end given: paused until somebody turns it back on
  }

  /* How many are asked for, by item, by shared pool and by choice. A choice that has run out is kept in the
     stock table as "option:<id>". */
  function countStock(lines) {
    const wanted = new Map();
    const add = (id, name, qty) => {
      const entry = wanted.get(id) || { id: id, name: name, qty: 0 };
      entry.qty += qty;
      wanted.set(id, entry);
    };
    for (const line of lines) {
      add(line.thing.id, line.thing.name, line.qty);
      if (line.thing.pool) add(line.thing.pool, line.thing.name, line.qty);
      for (const option of line.options) add("option:" + option.id, option.name, option.flat ? 1 : line.qty);
    }
    return Array.from(wanted.values());
  }

  function checkStock(lines, state) {
    const stock = (state && state.stock) || {};
    const short = [];
    for (const entry of countStock(lines)) {
      const row = has(stock, entry.id) ? stock[entry.id] : null;
      if (!row) continue;
      const left = row.sold_out ? 0 : row.left;
      if (given(left) && left < entry.qty) short.push({ id: entry.id, name: entry.name, left: Math.max(0, left) });
    }
    if (!short.length) return;
    const names = unique(short.map((entry) => entry.name));
    const words = short.length === 1 && short[0].left > 0
      ? "Only " + short[0].left + " left of " + names[0] + "."
      : joinWords(names) + (names.length === 1 ? " is" : " are") + " sold out.";
    stop("sold_out", words, "lines", { items: short });
  }

  function weekdayWords(config, dows) {
    const sunday = Date.UTC(2023, 0, 1);
    return joinWords(dows.map((dow) => format(sunday + dow * DAY, "UTC", config.locale, "weekday")));
  }

  function itemsNotOn(lines, date) {
    const dow = dowOf(date);
    return lines.map((line) => line.thing).filter((item) => (item.days && !item.days.includes(dow)) || !onSaleOn(item, date));
  }

  /* Not sold out, but not sold that day. days is always there, so that nobody takes it for an empty shelf. */
  function refuseDay(config, items, date, more) {
    const first = items[0];
    const isWeekday = onSaleOn(first, date);
    const same = items.filter((item) => onSaleOn(item, date) === isWeekday && (isWeekday ? String(item.days) === String(first.days) : JSON.stringify(item.dates) === JSON.stringify(first.dates)));
    const words = isWeekday ? "only on " + weekdayWords(config, first.days) : datesWords(config, first.dates);
    stop("sold_out", joinWords(unique(same.map((item) => item.name))) + ": " + words + ".", "lines",
      Object.assign({ items: items.map((item) => ({ id: item.id, name: item.name, left: 0 })), days: first.days || [], dates: first.dates || null }, more));
  }

  /* Pickup times on a date: on the grid from opening, up to but not at closing time. */
  function pickupGrid(config, date) {
    const times = [];
    for (const range of hoursWithin(config, config.order.hours, date)) {
      const closing = toMs(date, range[1], config.tz);
      for (let minute = range[0]; minute < range[1]; minute += config.order.slotMinutes) {
        const at = toMs(date, minute, config.tz);
        if (at < closing && (!times.length || times[times.length - 1] < at)) times.push(at);
      }
    }
    return times;
  }

  /* The kitchen's opening times around now: last night's (it may still be open) to two weeks ahead. */
  function kitchenOpenings(config, nowMs) {
    return openings(config, config.order.hours, addDays(today(config.tz, nowMs), -1), LOOK_AHEAD_DAYS + 2);
  }

  function closedNow(config, windows, nowMs, more) {
    const next = windows.find((range) => range.start > nowMs);
    const opensAt = next ? next.start : null;
    const words = opensAt === null ? "We are closed right now." : "We are closed right now. We open " + momentWords(opensAt, nowMs, config) + ".";
    stop("closed", words, "pickup", Object.assign({ opensAt: opensAt }, more));
  }

  function prepMinutes(config, pieces, longest) {
    return Math.max(config.order.baseMinutes + config.order.perItemMinutes * pieces, longest);
  }

  function ordersToday(config, state, nowMs) {
    const now = today(config.tz, nowMs);
    const isToday = (row) => (row.day ? row.day === now : !given(row.pickup_at) || parts(row.pickup_at, config.tz).date === now);
    return ((state && state.orders) || []).filter((row) => isToday(row) && !ORDER_GONE.includes(row.status));
  }

  /* When the orders still to be made are due, the first one first. Today's, and in a kitchen open past midnight those of
     the evening before. One nobody has paid for yet is not made. */
  function dueToMake(config, state, nowMs) {
    const now = today(config.tz, nowMs);
    const current = kitchenOpenings(config, nowMs).find((range) => range.start <= nowMs && nowMs < range.end);
    const since = Math.min(toMs(now, 0, config.tz), current ? current.start : Infinity);
    return ((state && state.orders) || []).filter((row) => row.status === "received" || row.status === "making")
      .filter((row) => (given(row.pickup_at) ? row.pickup_at >= since : !row.day || row.day === now))
      .map((row) => (given(row.pickup_at) ? row.pickup_at : nowMs))
      .sort((a, b) => a - b);
  }

  /* The orders that go before a new one, and when the new one is ready after them. A lunch does not wait for tonight's
     dinners: an order counts when it is due no later than the pickup time reached so far, and each one that counts
     moves that time on. */
  function behindOthers(config, state, nowMs, from, grid) {
    const size = config.order.slotMinutes * MINUTE;
    const pickupFor = (ms) => {
      const next = grid.find((start) => start >= ms);
      return next !== undefined && next - ms < size ? next : ms;
    };
    const due = dueToMake(config, state, nowMs);
    let ready = from;
    let ahead = 0;
    while (ahead < due.length && due[ahead] <= pickupFor(ready)) {
      ahead += 1;
      ready += config.order.perAheadMinutes * MINUTE;
    }
    return { ahead: ahead, ready: ready };
  }

  /* A busy hour: the shop is open, but every new order takes this much longer. */
  function addedMinutes(state) {
    const minutes = state && state.live_queue ? state.live_queue.addMinutes : 0;
    return isWhole(minutes) && minutes > 0 ? minutes : 0;
  }

  /* Every pickup time, today and as many days ahead as the shop allows, and how many orders go first. */
  function pickupTimes(config, lines, state, nowMs) {
    const order = config.order;
    const pieces = sum(lines, (line) => line.qty);
    const longest = Math.max(0, ...lines.map((line) => line.thing.prepMinutes || 0));
    const alone = nowMs + (Math.max(order.leadMinutes, prepMinutes(config, pieces, longest)) + addedMinutes(state)) * MINUTE;
    const size = order.slotMinutes * MINUTE;
    const busy = ((state && state.orders) || []).filter((row) => given(row.pickup_at) && !ORDER_GONE.includes(row.status));
    const now = today(config.tz, nowMs);
    const dates = [];
    for (let i = -1; i <= order.aheadDays; i += 1) dates.push({ date: addDays(now, i), starts: pickupGrid(config, addDays(now, i)) });
    const queue = behindOthers(config, state, nowMs, alone, [].concat(...dates.map((day) => day.starts)));
    const all = [];
    for (const day of dates) {
      const isSold = itemsNotOn(lines, day.date).length === 0;
      for (const at of day.starts) {
        const used = busy.filter((row) => row.pickup_at >= at && row.pickup_at < at + size).length;
        all.push({ start: at, date: day.date, left: Math.max(0, order.perSlot - used), isSold: isSold, isEarly: at < queue.ready });
      }
    }
    return { all: all, ahead: queue.ahead };
  }

  function pickup(config, lines, state, nowMs, wanted) {
    needNow(nowMs, "pickup");
    return answer(() => {
      if (!config.order) stop("not_ready", "Online orders are not taken here.", "pickup");
      const read = readLines(config, { lines: lines }, ["items"]);
      const asap = !given(wanted) || wanted === "asap";
      if (!asap && !isWhole(wanted)) stop("bad_request", "Pick a pickup time.", "pickup");
      if (isPaused(state, nowMs)) {
        const until = given(state.live_queue.until) ? state.live_queue.until : null;
        stop("paused", until === null ? "Online orders are paused right now. Please try again soon."
          : "Online orders are paused until " + label(until, config.tz, config.locale, "time") + ".", "pickup", { until: until });
      }
      checkStock(read, state);

      const now = today(config.tz, nowMs);
      const all = pickupTimes(config, read, state, nowMs).all;
      const ready = all.filter((entry) => !entry.isEarly);
      const free = ready.filter((entry) => entry.left > 0 && entry.isSold)
        .map((entry) => ({ start: entry.start, date: entry.date, left: entry.left, label: label(entry.start, config.tz, config.locale, entry.date === now ? "time" : "full") }));
      const windows = kitchenOpenings(config, nowMs);
      const current = windows.find((range) => range.start <= nowMs && nowMs < range.end) || null;
      const isOpen = current !== null;
      const later = { slots: config.order.aheadDays > 0 ? free : [] };

      if (!isOpen && (asap || config.order.aheadDays === 0)) closedNow(config, windows, nowMs, later);
      if (asap) return soonestPickup(config, read, all, free, windows, current, nowMs, later);

      const hit = all.find((entry) => entry.start === wanted);
      if (!hit) refusePickup(config, all, wanted, now);
      if (!hit.isSold) refuseDay(config, itemsNotOn(read, hit.date), hit.date, later);
      if (hit.isEarly) stop("too_soon", "That is too soon for this order. Pick a later time.", "pickup", later);
      if (hit.left === 0) stop("slot_taken", "That pickup time is full. Pick another one.", "pickup", later);
      return { ok: true, readyAt: hit.start, earliest: ready[0].start, slots: free };
    }, placeError);
  }

  /* As soon as possible means during these opening hours, not first thing tomorrow. */
  function soonestPickup(config, lines, all, free, windows, current, nowMs, later) {
    const during = (entry) => entry.start >= current.start && entry.start < current.end;
    const next = free.find(during);
    if (next) return { ok: true, readyAt: next.start, earliest: all.find((entry) => !entry.isEarly).start, slots: free };
    const inTime = all.filter((entry) => during(entry) && !entry.isEarly);
    if (!inTime.length) closedNow(config, windows, nowMs, Object.assign({ message: "It is too late to order for today." }, later));
    if (inTime.every((entry) => !entry.isSold)) refuseDay(config, itemsNotOn(lines, inTime[0].date), inTime[0].date, later);
    stop("slot_taken", "Every pickup time left today is full.", "pickup", later);
  }

  function refusePickup(config, all, wanted, now) {
    const date = parts(wanted, config.tz).date;
    if (date < now) stop("too_soon", "That time has passed. Pick a later time.", "pickup");
    if (daysBetween(now, date) > config.order.aheadDays) stop("too_far", "That is further ahead than we take orders. Pick an earlier day.", "pickup");
    const near = all.some((entry) => Math.abs(entry.start - wanted) < config.order.slotMinutes * MINUTE && entry.start < wanted) &&
      all.some((entry) => entry.start > wanted && entry.start - wanted < config.order.slotMinutes * MINUTE);
    if (near) stop("bad_request", "That is not one of our pickup times. Pick another one.", "pickup");
    stop("closed", "We are closed then. Pick another time.", "pickup");
  }

  /* What the public sees of the live line: counts and waits, never labels or notes. */
  function line(config, state, nowMs) {
    needNow(nowMs, "line");
    const paused = isPaused(state, nowMs);
    if (config.queue && config.queue.lanes.length) {
      const entries = (state && state.live_queue && state.live_queue.entries) || [];
      const lanes = config.queue.lanes.map((lane) => {
        const cars = entries.filter((entry) => entry.lane === lane.id && (entry.status === "in_line" || entry.status === "working")).length;
        return { id: lane.id, name: lane.name, cars: cars, waitMinutes: cars * config.queue.perItemMinutes };
      });
      return { lanes: lanes, paused: paused };
    }
    if (!config.order) return { serving: null, next: null, ahead: 0, readyAt: null, paused: paused };
    return kitchenLine(config, state, nowMs, paused);
  }

  function kitchenLine(config, state, nowMs, paused) {
    const orders = ordersToday(config, state, nowMs);
    const highest = (rows) => rows.reduce((top, row) => (isWhole(row.number) && row.number > top ? row.number : top), 0);
    const serving = highest(orders.filter((row) => row.status === "making" || row.status === "ready"));
    const first = config.order.firstNumber || 1;
    const next = state && isWhole(state.next_number) ? state.next_number : Math.max(first, highest(orders) + 1);
    // One small thing ordered now: how many go before it, and when it would be ready.
    const times = pickupTimes(config, [{ qty: 1, thing: { prepMinutes: 0, days: null } }], state, nowMs);
    const current = paused ? null : kitchenOpenings(config, nowMs).find((range) => range.start <= nowMs && nowMs < range.end);
    const soonest = current && times.all.find((entry) => !entry.isEarly && entry.left > 0 && entry.start < current.end);
    return { serving: serving || null, next: next, ahead: times.ahead, readyAt: soonest ? soonest.start : null, paused: paused };
  }

  // ---------------------------------------------------------------------
  // 8. Cancelling, no-shows, and what is due
  // ---------------------------------------------------------------------

  const FEE_KINDS = ["fee_late_cancel", "fee_no_show"];
  const MONEY_MODES = ["pay", "saved", "hold", "cash", "reader"];

  /* The part of a refund that is owed again. What went back after the visit was over is not (goodwill_cents). */
  function owedAgain(row) {
    return Math.max(0, (row.refunded_cents || 0) - (row.goodwill_cents || 0));
  }

  /* What a payment row brought in toward the visit itself: tips aside, `back` taken off (what was refunded, or the
     part of it that counts). The tip may be counted inside amount_cents or on top of it; captured_cents tells which. */
  function towardVisit(row, back) {
    const tip = row.tip_cents || 0;
    const amount = row.amount_cents || 0;
    const moved = row.captured_cents || 0;
    let cents = amount;
    if (row.mode === "hold") cents = moved ? moved - tip : 0;
    else if (moved && tip && moved === amount) cents = amount - tip;
    else if (moved && !tip) cents = moved;
    return Math.max(0, cents - back);
  }

  function isTaken(row) {
    return row.status === "succeeded" && MONEY_MODES.includes(row.mode);
  }

  /* The tip on a row that is still with the shop: a refund comes off the visit first, then off the tip. */
  function tipKept(row, back) {
    const all = row.captured_cents || row.amount_cents || 0;
    return Math.max(0, Math.min(row.tip_cents || 0, all - back));
  }

  /* Adds up a booking's or an order's payment rows. toOwe: for what is still to pay, where money that was given
     back after the visit counts as paid. Without it these are the sums the shop really has. */
  function sumPayments(payments, toOwe) {
    const rows = payments || [];
    const back = (row) => (toOwe ? owedAgain(row) : row.refunded_cents || 0);
    const visit = rows.filter((row) => !FEE_KINDS.includes(row.kind) && row.kind !== "tip" && row.kind !== "card_setup");
    const giftRows = visit.filter((row) => row.mode === "gift" && row.status === "succeeded");
    return {
      paid: sum(visit.filter(isTaken), (row) => towardVisit(row, back(row))),
      tips: sum(visit.filter(isTaken), (row) => tipKept(row, back(row))),
      held: sum(rows.filter((row) => row.mode === "hold" && row.status === "authorized"), (row) => row.amount_cents || 0),
      refunded: sum(rows, (row) => row.refunded_cents || 0),
      // A gift card used at the counter is a row of its own. One used when booking is already in the quote.
      giftAdded: sum(giftRows.filter((row) => row.kind === "balance"), (row) => (row.amount_cents || 0) - back(row)),
      giftReturned: sum(giftRows.filter((row) => row.kind !== "balance"), back),
      waived: rows.some((row) => row.waived === true)
    };
  }

  function giftIn(subject, money) {
    const agreed = (subject.quote && subject.quote.giftCents) || 0;
    return Math.max(0, agreed + money.giftAdded - money.giftReturned);
  }

  function due(subject, payments) {
    const q = subject.quote || {};
    const paid = sumPayments(payments);
    const extras = sum(subject.extras || [], (extra) => (extra.cents || 0) * (given(extra.qty) ? extra.qty : 1));
    const total = (q.totalCents || 0) + extras;
    const gift = giftIn(subject, paid);
    const credit = q.creditCents || 0;
    // A tip agreed in the quote is part of the total, so what came in for it counts. A tip added at the counter is not.
    const cameIn = (sums) => sums.paid + Math.min(q.tipCents || 0, sums.tips);
    const came = cameIn(paid);
    const settled = sumPayments(payments, true);
    return {
      totalCents: total, extrasCents: extras, paidCents: came, heldCents: paid.held, refundedCents: paid.refunded,
      giftCents: gift, creditCents: credit, dueCents: Math.max(0, total - cameIn(settled) - giftIn(subject, settled) - credit)
    };
  }

  /* Splits a fee over what there is: what was paid, then the gift card, then the hold, then the card.
     A card can not be charged less than 50 cents, so a smaller rest is let go. */
  function takeFee(fee, have) {
    const fromDeposit = Math.min(fee, have.paid);
    const fromGift = Math.min(fee - fromDeposit, have.gift);
    let rest = fee - fromDeposit - fromGift;
    let fromHold = Math.min(rest, have.held);
    if (fromHold < CARD_MIN_CENTS) fromHold = 0;
    rest -= fromHold;
    const charge = rest >= CARD_MIN_CENTS ? rest : 0;
    return { fee: fromDeposit + fromGift + fromHold + charge, fromDeposit: fromDeposit, fromGift: fromGift, fromHold: fromHold, charge: charge };
  }

  function moneyIn(booking, payments) {
    const all = sumPayments(payments);
    // A tip paid ahead goes the same way as the rest of the money.
    return { paid: all.paid + all.tips, gift: giftIn(booking, all), held: all.held, waived: all.waived };
  }

  /* One fee per booking. When it has been taken or let go already, nothing new is charged, and what
     was kept for it stays kept, so running this twice never hands the fee back by accident. */
  function outcomeOf(booking, payments, fee, isFree) {
    const have = moneyIn(booking, payments);
    const terms = (booking.quote && booking.quote.policy) || {};
    if (booking.fee_done === true && !isFree) {
      const kept = have.waived ? 0 : Math.min(have.paid, Math.max(terms.lateFeeCents || 0, terms.noShowFeeCents || 0));
      const left = have.waived ? 0 : Math.min(have.gift, Math.max(0, Math.max(terms.lateFeeCents || 0, terms.noShowFeeCents || 0) - kept));
      return { taken: takeFee(0, have), refund: have.paid - kept, returnGift: have.gift - left, release: have.held > 0, settled: true, held: have.held };
    }
    const taken = takeFee(isFree ? 0 : fee, have);
    return { taken: taken, refund: have.paid - taken.fromDeposit, returnGift: have.gift - taken.fromGift, release: have.held > 0 && taken.fromHold === 0, settled: false, held: have.held };
  }

  /* "your $20 is refunded, the $50 hold is released and your credit goes back" */
  function returnWords(result, credit, config) {
    const cash = (cents) => money(cents, config);
    const out = [];
    if (result.refund > 0) out.push((result.taken.fromDeposit > 0 ? "the other " : "your ") + cash(result.refund) + " is refunded");
    if (result.returnGift > 0) out.push(cash(result.returnGift) + " goes back on the gift card");
    if (result.release) out.push("the " + cash(result.held) + " hold on your card is released");
    if (credit === true) out.push("your credit goes back");
    if (credit === false) out.push("the credit is not returned");
    return joinWords(out);
  }

  /* "Visa ending 4242", or "your card" when nobody told us which one it is. */
  function cardName(card) {
    return isObject(card) && card.last4 ? capital(oneLine(card.brand || "card")) + " ending " + oneLine(card.last4) : "your card";
  }

  /* An agreed sentence with the name of the card in it. */
  function onCard(text, card) {
    return text.split("charged to your card").join("charged to " + cardName(card));
  }

  /* Where a fee comes from: [cents, words], only the ones that give something. */
  function feeSources(taken, card) {
    return [
      [taken.fromDeposit, "kept from what you paid"],
      [taken.fromGift, "kept from the gift card"],
      [taken.fromHold, "taken from the hold on " + cardName(card)],
      [taken.charge, "charged to " + cardName(card)]
    ].filter((entry) => entry[0] > 0);
  }

  function sourceWords(sources, config) {
    return sources.length === 1 ? sources[0][1] : joinWords(sources.map((entry) => money(entry[0], config) + " " + entry[1]));
  }

  function feeSentence(name, result, credit, config, card) {
    const cash = (cents) => money(cents, config);
    const taken = result.taken;
    const back = returnWords(result, credit, config);
    if (!taken.fee) return "No " + name + " applies" + (back ? ": " + back : "") + ".";
    const sources = feeSources(taken, card);
    const how = sourceWords(sources, config);
    const lead = capital(article(taken.fee, config)) + cash(taken.fee) + " " + name + " applies";
    const main = sources.length === 1 ? lead + " and is " + how : lead + ": " + how;
    return main + (back ? ", and " + back : "") + ".";
  }

  function usedCredit(booking) {
    return Boolean(booking.quote && booking.quote.creditUsed);
  }

  /* What is left of tips that were paid on their own. */
  function ownTips(payments) {
    return sum((payments || []).filter((row) => row.kind === "tip" && isTaken(row)), (row) => Math.max(0, (row.captured_cents || 0) - (row.refunded_cents || 0)));
  }

  /* More guests can have brought a second hold. True when the fee is taken without touching one of them: that one goes. */
  function holdLeft(payments, fromHold) {
    let rest = fromHold;
    if (!rest) return false;
    return (payments || []).filter((row) => row.mode === "hold" && row.status === "authorized").some((row) => {
      const isUnused = rest <= 0;
      rest -= Math.min(rest, row.amount_cents || 0);
      return isUnused;
    });
  }

  /* What happens if this booking is cancelled at nowMs. by "shop": everything goes back, no fee, whenever it is.
     card: { brand, last4 }, to name the one the fee is charged to. */
  function cancelOutcome(booking, payments, nowMs, config, by, card) {
    needNow(nowMs, "cancelOutcome");
    const terms = (booking.quote && booking.quote.policy) || {};
    // The moment agreed when booking. Read as it is: nothing here ever moves it later.
    const isFree = by === "shop" || !given(terms.cancelBy) || nowMs <= terms.cancelBy;
    const result = outcomeOf(booking, payments, terms.lateFeeCents || 0, isFree);
    // A tip is a thank you for a visit. When there is none it goes back, whatever the fee is, and never pays for the fee.
    const tips = ownTips(payments);
    result.refund += tips;
    const credit = usedCredit(booking);
    const back = returnWords(result, credit ? isFree : null, config);
    let sentence;
    if (isFree) sentence = back ? "There is no fee: " + back + "." : "There is no fee and nothing to refund.";
    else if (result.settled) sentence = "There is no further fee" + (back ? ": " + back : "") + ".";
    else sentence = feeSentence("late fee", result, credit ? false : null, config, card);
    return {
      free: isFree, feeCents: result.taken.fee, fromDepositCents: result.taken.fromDeposit, fromGiftCents: result.taken.fromGift,
      fromHoldCents: result.taken.fromHold, chargeCents: result.taken.charge, refundCents: result.refund, refundTipCents: tips, releaseHold: result.release || holdLeft(payments, result.taken.fromHold),
      returnCredit: credit && isFree, returnGiftCents: result.returnGift, sentence: sentence
    };
  }

  /* What a no-show costs. Only ever applied by a person pressing the button, who sees this first. */
  function noShowOutcome(booking, payments, config, card) {
    const terms = (booking.quote && booking.quote.policy) || {};
    const result = outcomeOf(booking, payments, terms.noShowFeeCents || 0, false);
    const credit = usedCredit(booking) ? false : null;
    const back = returnWords(result, credit, config);
    return {
      feeCents: result.taken.fee, fromDepositCents: result.taken.fromDeposit, fromGiftCents: result.taken.fromGift, fromHoldCents: result.taken.fromHold,
      chargeCents: result.taken.charge, refundCents: result.refund, releaseHold: result.release || holdLeft(payments, result.taken.fromHold), returnCredit: false, returnGiftCents: result.returnGift,
      sentence: result.settled ? "There is no further fee" + (back ? ": " + back : "") + "." : feeSentence("no-show fee", result, credit, config, card)
    };
  }

  const NO_FEE = { feeCents: 0, from: null, last4: null, waived: false };

  /* What a visit that was cancelled or missed came to, as the customer's page says it. The rows say what was really
     taken: what was decided can still fail, or be given back later. null: the visit is not over in that way.
     from null with an amount: it is still to be paid. waived: the shop let the amount go. */
  function feeOutcome(booking, payments) {
    const isMissed = booking.status === "no_show";
    if (!isMissed && booking.status !== "cancelled") return null;
    const quote = booking.quote || {};
    const decided = quote.outcome || {};
    const rows = payments || [];
    const kept = (row) => Math.max(0, (row.captured_cents || 0) - (row.refunded_cents || 0));
    const fees = rows.filter((row) => FEE_KINDS.includes(row.kind));
    const visit = rows.filter((row) => !fees.includes(row) && row.kind !== "tip" && isTaken(row));
    const source = (from, found, most) => {
      const used = found.filter((row) => kept(row) > 0).sort((a, b) => kept(b) - kept(a));
      return { from: from, cents: Math.min(most, sum(used, kept)), last4: used.length ? used[0].card_last4 || null : null };
    };
    const sources = [
      source("deposit", visit.filter((row) => row.mode !== "hold"), decided.fromDepositCents || 0),
      source("hold", visit.filter((row) => row.mode === "hold"), decided.fromHoldCents || 0),
      source("card", fees.filter(isTaken), Infinity),
      { from: "gift", cents: Math.min(decided.fromGiftCents || 0, giftIn(booking, sumPayments(rows))), last4: null }
    ].filter((entry) => entry.cents > 0);
    const taken = sum(sources, (entry) => entry.cents);
    if (taken) {
      const most = sources.reduce((best, entry) => (entry.cents > best.cents ? entry : best));
      return { feeCents: taken, from: most.from, last4: most.last4, waived: false };
    }
    const agreed = decided.feeCents || 0;
    const letGo = feeLetGo(booking, quote, decided, isMissed);
    if (letGo) return Object.assign({}, NO_FEE, { feeCents: letGo, waived: true });
    // Decided a moment ago, and the money is about to move.
    if (agreed && booking.fee_done !== true) return Object.assign({}, NO_FEE, { feeCents: agreed });
    if (fees.some((row) => row.waived) || (agreed && visit.some((row) => (row.refunded_cents || 0) > 0))) {
      return Object.assign({}, NO_FEE, { feeCents: agreed || Math.max(...fees.map((row) => row.amount_cents || 0)), waived: true });
    }
    return Object.assign({}, NO_FEE, { feeCents: sum(fees.filter((row) => ["open", "processing"].includes(row.status)), (row) => row.amount_cents || 0) });
  }

  /* The fee that would have applied, when somebody at the shop chose not to take it: 0 when none would have. */
  function feeLetGo(booking, quote, decided, isMissed) {
    const terms = quote.policy || {};
    if (decided.free !== true || (quote.toApply && quote.toApply.neverOn) || booking.cancelled_by === "shop") return 0;
    if (isMissed) return terms.noShowFeeCents || 0;
    return given(terms.cancelBy) && booking.cancelled_at > terms.cancelBy ? terms.lateFeeCents || 0 : 0;
  }

  /* The agreed terms as they read at this moment, for the customer's own pages: the time to cancel for free may be over,
     and the card they saved has a name. What was agreed stays as it is on the booking. */
  function termsToday(booking, payments, nowMs, config, card) {
    needNow(nowMs, "termsToday");
    const policy = (booking.quote && booking.quote.policy) || {};
    const said = policy.sentences || {};
    const isLate = given(policy.cancelBy) && nowMs > policy.cancelBy;
    const cancel = isLate && booking.fee_done !== true
      ? lateNow(oneLine(said.cancel), policy, moneyIn(booking, payments), config, { card: card, hasStarted: nowMs >= booking.start_at })
      : oneLine(said.cancel);
    return { now: oneLine(said.now), later: onCard(oneLine(said.later), card), cancel: onCard(cancel, card) };
  }

  const FREE_UNTIL = /^Free to cancel until .+?\. After that /;

  /* "Free to cancel until ...", once that moment has passed. have: what there is to take a fee from, when it is known. */
  function lateNow(text, policy, have, config, how) {
    if (!FREE_UNTIL.test(text)) return text;
    const ended = given(policy.cancelBy) ? "The free time to cancel ended " + label(policy.cancelBy, config.tz, config.locale, "full") + "." : "The time to cancel for free has passed.";
    const at = text.indexOf(" If you do not come, ");
    const missed = at < 0 ? "" : text.slice(at);
    if (how.hasStarted) return ended + missed;
    const lost = (at < 0 ? text : text.slice(0, at)).replace(FREE_UNTIL, "");
    const taken = have && isWhole(policy.lateFeeCents) ? takeFee(policy.lateFeeCents, have) : null;
    if (!taken || !taken.fee) return ended + " If you cancel now, " + lost + missed;
    const sources = feeSources(taken, how.card);
    const credit = lost.includes("the credit is not returned") ? ", and the credit is not returned" : "";
    return ended + " Canceling now costs " + money(taken.fee, config) + (sources.length > 1 ? ": " : ", ") + sourceWords(sources, config) + credit + "." + missed;
  }

  /* The terms next to a step that only saves another card for a visit: nothing is charged, and what the card is for. */
  function cardTerms(booking, payments, nowMs, config) {
    needNow(nowMs, "cardTerms");
    const cash = (cents) => money(cents, config);
    const quote = booking.quote || {};
    const policy = quote.policy || {};
    const have = moneyIn(booking, payments);
    const uses = [];
    const left = due(booking, payments).dueCents;
    if (policy.type === "hold" && given(booking.hold_at)) uses.push("a hold of " + cash(policy.holdCents) + " on " + label(booking.hold_at, config.tz, config.locale, "day"));
    if (left > 0) {
      const what = have.paid + have.gift + (quote.creditCents || 0) > 0 ? "the rest of " + cash(left) : cash(left);
      uses.push(what + (given(booking.balance_at) ? " on " + label(booking.balance_at, config.tz, config.locale, "day") : " after your " + visitWord(config)));
    }
    const isCharged = (cents) => takeFee(cents || 0, have).charge > 0;
    const late = booking.fee_done !== true && isCharged(policy.lateFeeCents);
    const missed = booking.fee_done !== true && isCharged(policy.noShowFeeCents);
    if (late || missed) uses.push("a " + (late ? "late" : "no-show") + " fee, if one applies");
    return {
      now: "Nothing is charged now.", later: uses.length ? "From now on this card is used for " + joinWords(uses) + "." : "This card is kept for your " + visitWord(config) + ".",
      cancel: termsToday(booking, payments, nowMs, config, null).cancel
    };
  }

  /* The same for a plan. unpaid: its last bill did not go through, and is tried again as soon as there is another card. */
  function planCardTerms(plan, config) {
    const cash = money(plan.nextCents, config);
    const next = given(plan.nextAt) ? ", next on " + label(plan.nextAt, config.tz, config.locale, plan.interval === "year" ? "date" : "day") : "";
    return {
      now: plan.unpaid ? "The last bill of your plan is still unpaid. Its " + money(plan.priceCents, config) + " is charged to this card now." : "Nothing is charged now.",
      later: given(plan.nextAt) || plan.unpaid ? "From now on this card is used for your plan: " + cash + " a " + plan.interval + next + "." : "",
      cancel: "You can stop it any time. It then runs to the end of the " + plan.interval + " you have paid for."
    };
  }

  // ---------------------------------------------------------------------
  // 9. Messages: every word that is sent
  // ---------------------------------------------------------------------

  /* Text for a subject or a single line: no line breaks, no control characters. */
  function oneLine(value) {
    return given(value) ? String(value).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim() : "";
  }

  /* Text a person typed, kept with its line breaks. */
  function paragraph(value) {
    return given(value) ? String(value).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").trim() : "";
  }

  function whenWords(value, config, style) {
    if (isWhole(value)) return label(value, config.tz, config.locale, style || "full");
    if (isDate(value)) return label(toMs(value, 12 * 60, config.tz), config.tz, config.locale, "day");
    return oneLine(value);
  }

  function centsWords(value, config) {
    return isWhole(value) ? money(value, config) : "";
  }

  function placeWords(where) {
    if (isObject(where)) return [where.line1, where.line2, where.city, [where.region, where.postal].filter(Boolean).join(" ")].map(oneLine).filter(Boolean).join(", ");
    return oneLine(where);
  }

  function nameWords(value) {
    return oneLine(isObject(value) ? value.name || value.firstName : value);
  }

  function listLines(lines) {
    return (Array.isArray(lines) ? lines : []).map((entry) => {
      if (!isObject(entry)) return oneLine(entry);
      const extras = [...(entry.variants || []), ...(entry.options || [])].map(nameWords).filter(Boolean);
      return (entry.qty > 1 ? entry.qty + " x " : "") + oneLine(entry.name) + (extras.length ? " (" + extras.join(", ") + ")" : "");
    }).filter(Boolean);
  }

  function moneyRows(rows, config) {
    return (Array.isArray(rows) ? rows : [])
      .filter((row) => isObject(row) && isWhole(row.cents) && row.label)
      .map((row) => oneLine(row.label) + ": " + money(row.cents, config));
  }

  function cardWords(card) {
    if (!isObject(card) || !card.last4) return "";
    const brand = oneLine(card.brand || "card");
    return capital(brand) + " ending in " + oneLine(card.last4);
  }

  // Reason codes the operations and the payment provider use, in words. Anything else that reads
  // like a sentence is used as it is; a code nobody has words for is left out.
  const REASONS = {
    card_declined: "The card was declined.",
    generic_decline: "The card was declined.",
    insufficient_funds: "The card did not have enough money on it.",
    expired_card: "The card has expired.",
    authentication_required: "The bank wants you to approve it yourself.",
    cancelled: "It was canceled.",
    shop_cancelled: "We had to cancel it.",
    slot_taken: "Someone else took the time while the payment went through.",
    refund: "", hold: "", card_setup: ""
  };

  function reasonWords(value) {
    const text = oneLine(value);
    if (!text) return "";
    if (has(REASONS, text)) return REASONS[text];
    if (has(PURPOSES, text)) return ""; // what a payment is for has a sentence of its own
    if (/^[a-z0-9_]+$/.test(text) && text.includes("_")) return "";
    const sentence = capital(text);
    return /[.!?]$/.test(sentence) ? sentence.replace(/!+$/, ".") : sentence + ".";
  }

  /* What the money is about: "your visit on Tue, Jan 5 at 2:30 PM", "your order 47", "Five haircuts". */
  function subjectWords(d) {
    if (d.about === "order") return "your order" + (d.number ? " " + d.number : "");
    if (d.about === "purchase") return d.service || "what you bought";
    return "your " + d.visit + (d.when ? " on " + d.when : "");
  }

  function lateWords(d) {
    return "It is the fee for canceling " + subjectWords(d) + " after the time to cancel for free had passed.";
  }

  function missedWords(d) {
    return "It is the fee for missing " + subjectWords(d) + ".";
  }

  // What a payment is for. The codes are the kinds of payment (API.md section 6).
  const PURPOSES = {
    deposit: (d) => "It is the deposit for " + subjectWords(d) + ".",
    balance: (d) => "It is the rest of the bill for " + subjectWords(d) + ".",
    prepay: (d) => "It is for " + subjectWords(d) + ".",
    order: (d) => "It is for " + subjectWords(d) + ".",
    tip: (d) => "It is a tip for " + subjectWords(d) + ".",
    fee_late_cancel: lateWords, late_cancel: lateWords, fee_no_show: missedWords, no_show: missedWords,
    pack: (d) => "It is for " + (d.service || "your pack") + ".",
    plan: (d) => "It is for your plan" + (d.service ? ", " + d.service : "") + ".",
    code: (d) => "It is for " + (d.service || "your prepaid code") + ".",
    gift: () => "It is for your gift card."
  };

  function purposeWords(code, d) {
    return has(PURPOSES, code) ? PURPOSES[code](d) : "";
  }

  function linkOf(data, name) {
    const links = isObject(data.links) ? data.links : {};
    return typeof links[name] === "string" && links[name] ? oneLine(links[name]) : "";
  }

  function linkLine(words, data, name) {
    const url = linkOf(data, name);
    return url ? words + ": " + url : "";
  }

  /* The end of a gift card's code, to know it by. Whatever is handed in, never more than that. */
  function lastFour(value) {
    const plain = oneLine(value).replace(/[^A-Za-z0-9]/g, "");
    return plain.length < 4 ? "" : plain.slice(-4).toUpperCase();
  }

  /* The agreed sentences as they read today. A reminder goes out days after booking: the balance may be paid by then, the
     hold placed, and the time to cancel for free over. data.sums is what the payments say now, data.now the time.
     Without them the sentences stay as they were agreed. */
  function termsNow(data, config) {
    const policy = isObject(data.policy) ? data.policy : {};
    const said = isObject(policy.sentences) ? policy.sentences : {};
    const sums = isObject(data.sums) ? data.sums : null;
    const isPast = (ms) => isWhole(data.now) && isWhole(ms) && data.now >= ms;
    const waits = data.toPay === true; // a pay link is out, and paying it is agreeing to the terms
    // "charged now" is over by the time this is read. A hold still to come is not, and neither is a link still to pay.
    let ahead = policy.type === "hold" || waits ? oneLine(said.now) : "";
    if (ahead && sums && !waits) {
      if (sums.heldCents > 0) ahead = ahead.replace(/Your card is saved now\. On [^.]+?, (\S+) is held on it, not charged\./, "$1 is held on your card, not charged.");
      else if (!isWhole(sums.holdAt) || isPast(sums.holdAt)) ahead = "";
    }
    const later = onCard(waits || !sums ? oneLine(said.later) : laterNow(oneLine(said.later), sums, isPast, config), data.payCard);
    return { ahead: ahead, later: later, cancel: cancelNow(oneLine(said.cancel), isPast(policy.cancelBy), policy, data, config) };
  }

  function laterNow(text, sums, isPast, config) {
    if (!sums.leftCents) return "";
    const amount = money(sums.leftCents, config);
    if (text && isPast(sums.balanceAt)) return amount + " is still to pay.";
    // "The remaining" needs something that is paid already. A deposit may have been given back.
    const isPart = sums.leftCents < sums.totalCents || !isWhole(sums.totalCents);
    if (!text) return (isPart ? "The remaining " : "") + amount + " is due at your " + visitWord(config) + ".";
    return (isPart ? text : text.replace(/^The remaining /, "")).split(money(sums.laterCents || 0, config)).join(amount);
  }

  function cancelNow(text, isLate, policy, data, config) {
    const sums = isObject(data.sums) ? data.sums : null;
    const have = sums && { paid: sums.paidCents || 0, gift: sums.giftCents || 0, held: sums.heldCents || 0 };
    let words = isLate ? lateNow(text, policy, have, config, { card: data.payCard }) : text;
    words = onCard(words, data.payCard);
    return data.away === true ? words.replace("If you do not come,", "If you are not there,") : words;
  }

  /* The bill in a text message, where there is no room for all of it. */
  function shortMoney(data, config) {
    const sums = isObject(data.sums) ? data.sums : {};
    const say = (label, cents) => (cents > 0 ? label + money(cents, config) + "." : "");
    return [say("Paid: ", sums.paidCents), say("Left to pay: ", sums.leftCents), say("Held on your card, not charged: ", sums.heldCents)];
  }

  /* The codes of a purchase, each with what it is good for. */
  function codeLines(codes) {
    return (Array.isArray(codes) ? codes : []).filter((one) => isObject(one) && one.shown)
      .map((one) => oneLine(one.shown) + (one.name ? ": " + (one.uses > 1 ? one.uses + " x " : "") + oneLine(one.name) : ""));
  }

  /* The things most messages share, read once. Every one of them may be "". */
  function readData(data, config) {
    const forms = (Array.isArray(data.forms) ? data.forms : []).map(nameWords).filter(Boolean);
    const bring = (Array.isArray(data.bring) ? data.bring : [data.bring]).map(oneLine).filter(Boolean);
    const terms = termsNow(data, config);
    const when = whenWords(data.when, config);
    return {
      shop: oneLine(config.name), about: oneLine(data.about) || (when ? "visit" : ""), visit: visitWord(config),
      when: when, until: whenWords(data.until, config), people: isWhole(data.partySize) && data.partySize > 0 ? plural(data.partySize, "person", "people") : "",
      visitTo: data.away === true ? "booking with " : visitWord(config) === "visit" ? "visit to " : visitWord(config) + " at ", // away: the shop goes to them
      who: nameWords(data.who), where: placeWords(data.where),
      lines: listLines(data.lines), money: moneyRows(data.money, config), short: shortMoney(data, config), cents: centsWords(data.cents, config),
      reason: reasonWords(data.reason), reasonCode: oneLine(data.reason), card: cardWords(data.card), service: nameWords(data.service),
      number: given(data.number) ? oneLine(data.number) : "", readyAt: whenWords(data.readyAt, config),
      minutes: isWhole(data.minutes) && data.minutes > 0 ? minutesWords(data.minutes) : "",
      code: oneLine(data.code), shown: oneLine(data.shown), codes: codeLines(data.codes), ending: lastFour(given(data.hint) ? data.hint : data.shown),
      from: nameWords(data.from), to: nameWords(data.to), note: paragraph(data.message),
      expires: isWhole(data.expiresAt) ? label(data.expiresAt, config.tz, config.locale, "date") : isDate(data.expiresAt) ? whenWords(data.expiresAt, config) : "",
      ahead: terms.ahead, later: terms.later, cancel: terms.cancel,
      forms: forms, bring: bring, by: oneLine(data.by), outcome: oneLine(data.outcome), what: oneLine(data.what), ref: oneLine(data.ref)
    };
  }

  function block(title, rows) {
    return rows.length ? title + "\n" + rows.map((row) => "  " + row).join("\n") : "";
  }

  function visitBlock(d) {
    return [d.when && "When: " + d.when, d.until && "Ready: " + d.until, d.people && "For: " + d.people, d.who && "With: " + d.who, d.where && "Where: " + d.where, d.ref && "Reference: " + d.ref]
      .filter(Boolean).join("\n");
  }

  function manageWords(d) {
    return d.forms.length ? "Fill in, change or cancel" : "Change or cancel";
  }

  function visitBody(d, data, first) {
    return [
      first,
      visitBlock(d),
      block("What you booked:", d.lines),
      block("Money:", d.money),
      [d.ahead, d.later, d.cancel].filter(Boolean).join(" "),
      d.bring.length ? "Please bring: " + d.bring.join(", ") + "." : "",
      d.forms.length ? "Still to fill in before your " + d.visit + ": " + d.forms.join(", ") + "." : "",
      linkLine(manageWords(d), data, "manage")
    ];
  }

  function visitSms(d, first) {
    const isHeld = d.short[2] !== "";
    return [first, ...d.short, isHeld ? "" : d.ahead, d.forms.length ? "Still to fill in before your " + d.visit + ": " + d.forms.join(", ") + "." : ""];
  }

  /* "The hold on your card did not go through" and its relatives: what failed, why, and what to do. */
  function failedBody(d, data, first, ask) {
    return [first, d.reason, d.when && "Your " + d.visit + ": " + d.when, ask];
  }

  /* What a payment was for. A code has its sentence, words somebody typed are used as they are. */
  function forWords(d) {
    return purposeWords(d.reasonCode, d) || d.reason;
  }

  /* " for your visit on Tue, Jan 5 at 2:30 PM", when that is known. */
  function forSubject(d) {
    return d.about ? " for " + subjectWords(d) : "";
  }

  // One writer per template: { subject, body: [paragraphs], sms: [sentences], link: the one link of the text message }.
  // A subject never names a service: it shows on a locked phone.
  const TEMPLATES = {
    booking_confirmed: (d, data) => ({
      subject: "You are booked at " + d.shop + (d.when ? ": " + d.when : ""),
      body: visitBody(d, data, "You are booked at " + d.shop + "."),
      sms: visitSms(d, "You are booked" + (d.when ? " for " + d.when : "") + "."), act: manageWords(d), link: "manage"
    }),
    booking_moved: (d, data) => ({
      subject: "Your " + d.visitTo + d.shop + " has moved" + (d.when ? ": " + d.when : ""),
      body: visitBody(d, data, "Your " + d.visitTo + d.shop + " has a new time."),
      sms: visitSms(d, "Your " + d.visit + " has moved" + (d.when ? " to " + d.when : "") + "."), act: manageWords(d), link: "manage"
    }),
    booking_reminder: (d, data) => ({
      subject: "Your " + d.visitTo + d.shop + (d.when ? ": " + d.when : " is coming up"),
      body: visitBody(d, data, "A reminder of your " + d.visitTo + d.shop + "."),
      sms: visitSms(d, "A reminder of your " + d.visit + (d.when ? " on " + d.when : "") + "."), act: manageWords(d), link: "manage"
    }),
    booking_cancelled: (d, data) => {
      const isShop = d.by === "shop";
      const was = d.when ? " on " + d.when : "";
      return {
        subject: "Your " + d.visitTo + d.shop + " is canceled",
        body: [isShop ? "We are sorry. " + d.shop + " had to cancel your " + d.visit + was + "." : "Your " + d.visitTo + d.shop + was + " is canceled.", d.reason, d.outcome, d.ref && "Reference: " + d.ref, linkLine("Book another time", data, "site")],
        sms: [isShop ? "We are sorry, we had to cancel your " + d.visit + was + "." : "Your " + d.visit + was + " is canceled.", d.outcome], act: "Book again", link: "site"
      };
    },
    booking_on_the_way: (d, data) => ({
      subject: d.shop + " is on the way",
      body: ["We are on the way" + (d.minutes ? ". We should be there in about " + d.minutes : "") + ".", visitBlock(d), linkLine("Your booking", data, "manage")],
      sms: ["We are on the way" + (d.minutes ? ". We should be there in about " + d.minutes : "") + "."], act: "Your booking", link: "manage"
    }),
    booking_late: (d, data) => ({
      subject: d.shop + " is running late",
      body: ["We are running " + (d.minutes ? "about " + d.minutes + " " : "") + "late. Sorry for the wait.", visitBlock(d), linkLine("Your booking", data, "manage")],
      sms: ["We are running " + (d.minutes ? "about " + d.minutes + " " : "") + "late. Sorry for the wait."], act: "Your booking", link: "manage"
    }),
    booking_ready: (d, data) => {
      // A car left at the shop is what is ready. Everyone else is waited for.
      const isCar = data.pickup === true;
      const first = isCar
        ? "Your vehicle " + (d.minutes ? "will be ready to pick up in about " + d.minutes : "is ready to pick up") + "."
        : d.minutes ? "We will be ready for you in about " + d.minutes + "." : "We are ready for you.";
      return {
        subject: isCar ? "Your vehicle at " + d.shop + (d.minutes ? " is almost ready" : " is ready") : d.shop + (d.minutes ? " is almost ready for you" : " is ready for you"),
        body: [first, isCar ? [d.where && "Pick up at: " + d.where, d.ref && "Reference: " + d.ref].filter(Boolean).join("\n") : visitBlock(d), isCar ? block("Money:", d.money) : "", linkLine("Your booking", data, "manage")],
        sms: [first, ...(isCar ? d.short : [])], act: "Your booking", link: "manage"
      };
    },
    hold_placed: (d, data) => ({
      subject: "A hold on your card for " + d.shop,
      body: [(d.cents || "An amount") + " is held on your card for your " + d.visitTo + d.shop + ". It is not a charge.", d.card && "Card: " + d.card, visitBlock(d), d.cancel, linkLine("Change or cancel", data, "manage")],
      sms: [(d.cents || "An amount") + " is held on your card for your " + d.visit + (d.when ? " on " + d.when : "") + ". It is not a charge."], act: "Change or cancel", link: "manage"
    }),
    hold_failed: (d, data) => ({
      subject: "Your card needs a look: " + d.shop,
      body: failedBody(d, data, "We could not hold " + (d.cents || "the amount") + " on your card for your " + d.visitTo + d.shop + ". A hold is not a charge.", linkLine("Please use a different card", data, "manage")),
      sms: ["We could not hold " + (d.cents || "the amount") + " on your card for your " + d.visit + (d.when ? " on " + d.when : "") + ". A hold is not a charge."], act: "Please use a different card", link: "manage"
    }),
    balance_failed: (d, data) => {
      const link = linkOf(data, "pay") ? "pay" : "manage";
      const ask = link === "pay" ? "Pay here" : "Please use a different card";
      return {
        subject: "Your payment to " + d.shop + " did not go through",
        body: failedBody(d, data, "We could not charge " + (d.cents || "the rest") + " to your card for your " + d.visitTo + d.shop + ".", linkLine(ask, data, link)),
        sms: ["We could not charge " + (d.cents || "the rest") + " to your card for your " + d.visit + (d.when ? " on " + d.when : "") + "."], act: ask, link: link
      };
    },
    plan_failed: (d, data, config) => {
      const day = whenWords(data.when, config, "day");
      return {
        subject: "Your plan payment to " + d.shop + " did not go through",
        body: ["We could not charge " + (d.cents || "your plan") + " to your card" + (day ? " on " + day : "") + ".", d.service && "Your plan: " + d.service, d.reason, "Please change your card so that the plan can go on.", linkLine("Change your card", data, "account")],
        sms: ["We could not charge " + (d.cents || "your plan") + " to your card for your plan. Please change your card so that it can go on."], act: "Change your card", link: "account"
      };
    },
    payment_link: (d, data) => ({
      subject: "A payment for " + d.shop + (d.cents ? ": " + d.cents : ""),
      body: [d.shop + " asks you to pay" + (d.cents ? " " + d.cents : "") + ".", forWords(d), block("What it is for:", d.money), linkLine("Pay here", data, "pay"), "The link works for 7 days."],
      sms: [d.cents ? "You have " + d.cents + " to pay." : "You have a payment to make.", forWords(d)], act: "Pay here", link: "pay"
    }),
    receipt: (d, data) => {
      const plan = d.reasonCode === "plan" && data.renews ? "The plan renews every " + oneLine(data.renews) + " until you stop it." + (linkOf(data, "account") ? " You can stop it any time in your account." : "") : "";
      const page = ["pack", "plan"].includes(d.reasonCode) && linkOf(data, "pass"); // what they bought has a page of its own
      const use = data.useIt === true ? "To use it, sign in when you book." + (d.expires ? " Use it by " + d.expires + "." : "") : "";
      return {
        subject: "Receipt from " + d.shop + (d.cents ? ": " + d.cents : ""),
        body: ["You paid " + (d.cents || "your bill") + " at " + d.shop + ". Thank you.", forWords(d), block("Details:", d.money), d.card && "Card: " + d.card, d.ref && d.about !== "order" && "Reference: " + d.ref, use, plan, page && linkLine("Open your " + d.reasonCode, data, "pass"), linkLine("See your receipts", data, "account")],
        sms: ["You paid " + (d.cents || "your bill") + (d.card ? " with " + d.card : "") + ". Thank you.", forWords(d), use],
        act: page ? "Open it" : "Receipts", link: page ? "pass" : "account"
      };
    },
    fee_charged: (d, data) => ({
      subject: "A fee from " + d.shop + (d.cents ? ": " + d.cents : ""),
      body: [d.shop + " charged a fee" + (d.cents ? " of " + d.cents : "") + ".", forWords(d), block("Details:", d.money), d.card && "Card: " + d.card, d.ref && "Reference: " + d.ref, linkLine("Your booking", data, "manage"), "If this looks wrong, please get in touch with us."],
      sms: ["A fee" + (d.cents ? " of " + d.cents : "") + " was charged" + (d.card ? " to " + d.card : "") + ".", forWords(d)], act: "Details", link: "manage"
    }),
    refund: (d, data) => {
      const how = data.byHand === true ? "It was not paid online, so the shop gives it back to you directly." : d.card ? "Banks take 5 to 10 days to show it." : "";
      return {
        subject: "A refund from " + d.shop + (d.cents ? ": " + d.cents : ""),
        body: [d.shop + " refunded " + (d.cents || "your payment") + forSubject(d) + ".", d.reason, how, block("Details:", d.money), d.card && "Card: " + d.card, d.ref && d.about !== "order" && "Reference: " + d.ref],
        sms: [(d.cents || "Your payment") + " was refunded" + forSubject(d) + ".", how], act: "Details", link: "account"
      };
    },
    order_received: (d, data) => {
      const pay = data.payBy === "link" ? "You can pay with the link we sent you, or when you pick it up." : data.payBy === "pickup" ? "You pay when you pick it up." : "";
      return {
        subject: "Order" + (d.number ? " " + d.number : "") + " at " + d.shop,
        body: ["We have your order" + (d.number ? ". Your number is " + d.number : "") + ".", d.readyAt && "Ready: " + d.readyAt, d.where && "Pick up at: " + d.where, block("Your order:", d.lines), block("Money:", d.money), pay, linkLine("Follow your order", data, "order")],
        sms: ["We have your order" + (d.number ? " " + d.number : "") + "." + (d.readyAt ? " Ready " + d.readyAt + "." : ""), ...d.short, pay], act: "Follow it", link: "order"
      };
    },
    order_ready: (d, data) => ({
      subject: "Order" + (d.number ? " " + d.number : "") + " is ready at " + d.shop,
      body: ["Your order" + (d.number ? " " + d.number : "") + " is ready to pick up.", d.where && "Pick up at: " + d.where, data.payBy ? block("Money:", d.money) : "", linkLine("Your order", data, "order")],
      sms: ["Your order" + (d.number ? " " + d.number : "") + " is ready to pick up.", ...(data.payBy ? d.short : [])], act: "Your order", link: "order"
    }),
    order_cancelled: (d, data) => {
      const isShop = d.reasonCode === "shop_cancelled";
      const order = "your order" + (d.number ? " " + d.number : "");
      const first = isShop ? "We are sorry, we had to cancel " + order + "." : capital(order) + " is canceled.";
      return {
        subject: "Order" + (d.number ? " " + d.number : "") + " at " + d.shop + " is canceled",
        body: [first, isShop ? "" : d.reason, block("Money:", d.money), linkLine("Your order", data, "order")],
        sms: [first, isShop ? "" : d.reason, data.cents > 0 ? d.cents + " is refunded." : ""], act: "Your order", link: "order"
      };
    },
    order_late: (d, data) => ({
      subject: "Your order " + (d.number ? d.number + " " : "") + "at " + d.shop + " needs a little longer",
      body: ["Your order" + (d.number ? " " + d.number : "") + " needs a little longer. Sorry for the wait.", d.readyAt && "New time: " + d.readyAt, d.where && "Pick up at: " + d.where, linkLine("Your order", data, "order")],
      sms: ["Your order" + (d.number ? " " + d.number : "") + " needs a little longer. Sorry for the wait.", d.readyAt && "New time: " + d.readyAt + "."], act: "Your order", link: "order"
    }),
    stock_back: (d, data) => ({
      subject: "Back today at " + d.shop,
      body: [(d.service || "What you asked about") + " is back today.", "It may sell out again.", linkLine("Order", data, linkOf(data, "order") ? "order" : "site")],
      sms: [(d.service || "What you asked about") + " is back today. It may sell out again."], act: "Order", link: linkOf(data, "order") ? "order" : "site"
    }),
    gift_delivery: (d, data) => ({
      subject: (d.from ? d.from + " sent you a gift" : "A gift for you") + " from " + d.shop,
      body: [(d.from ? d.from + " sent you" : "You have") + " a gift card for " + d.shop + (giftWorth(d) ? ": " + giftWorth(d) : "") + ".", d.note && "\"" + d.note + "\"",
        d.shown && "Your code: " + d.shown, d.expires && "Use it by " + d.expires + ".", "Type the code when you book or order, or show it when you pay.", linkLine("See your gift card", data, "gift"), linkLine("Book or order", data, "site"),
        "Keep this message. The code works like cash."],
      sms: [(d.from ? d.from + " sent you" : "You have") + " a gift card" + (d.cents ? " of " + d.cents : "") + ".", d.shown && !linkOf(data, "gift") ? "Your code: " + d.shown + "." : ""], act: "Open it", link: "gift"
    }),
    gift_sent: (d, data) => ({
      subject: "Your gift card from " + d.shop + (d.when ? " is paid and waiting" : " is on its way"),
      body: [d.when ? "Your gift card" + (d.to ? " to " + d.to : "") + " goes out on " + d.when + "." : "Your gift card" + (d.to ? " to " + d.to : "") + " was sent.", giftWorth(d) && "Gift: " + giftWorth(d), block("What you paid:", d.money), d.ending && "Its code ends in " + d.ending + ".",
        d.note && "Your message: \"" + d.note + "\"", d.expires && "It can be used until " + d.expires + ".", linkLine("See the gift", data, "gift")],
      sms: ["Your gift card" + (d.to ? " to " + d.to : "") + (d.when ? " goes out on " + d.when : " was sent") + ".", ...d.short], act: "See it", link: "gift"
    }),
    code_ready: (d, data) => {
      if (data.kind === "gift") return cardReady(d, data);
      const isMany = d.codes.length > 1;
      const uses = isObject((data.codes || [])[0]) ? data.codes[0].uses : 0;
      const worth = giftWorth(d) ? (uses > 1 ? uses + " x " : "") + giftWorth(d) : "";
      return {
        subject: (isMany ? "Your codes from " : "Your code from ") + d.shop,
        body: [isMany ? "Your codes are ready to use." : "Your code is ready to use" + (worth ? ": " + worth : "") + ".", isMany ? block("Your codes:", d.codes) : d.shown && "Your code: " + d.shown, block("What you paid:", d.money), d.expires && "Use " + (isMany ? "them" : "it") + " by " + d.expires + ".",
          linkOf(data, "pass") ? linkLine(isMany ? "Show them at the counter" : "Show it at the counter", data, "pass") : "Show " + (isMany ? "them" : "it") + " at the counter."],
        sms: [isMany ? "Your codes are ready: " + d.codes.join(", ") + "." : "Your code is ready" + (worth ? " for " + worth : "") + (d.shown ? ": " + d.shown : "") + ".", ...d.short, linkOf(data, "pass") ? "" : "Show " + (isMany ? "them" : "it") + " at the counter."], act: isMany ? "Show them" : "Show it", link: "pass"
      };
    },
    sign_in: (d, data) => {
      const url = linkOf(data, "account");
      // The session is gone: used, or too old.
      const over = !url && !d.code ? "This sign-in link does not work any more. Please ask for a new one." : "";
      return {
        subject: "Your sign-in link for " + d.shop,
        body: [over || (url ? "Use this link to sign in. It works once, for 15 minutes." : "Use this code to sign in. It works once, for 15 minutes."), linkLine("Sign in", data, "account"), d.code && "Code: " + d.code, "If you did not ask for this, you can ignore it."],
        sms: [over || (d.code ? "Your sign-in code is " + d.code + "." : "Here is your sign-in link.") + " It works once, for 15 minutes."], act: "Sign in", link: "account"
      };
    },
    staff_code: (d) => ({
      subject: "Your sign-in code for " + d.shop,
      body: [d.code && "Your code: " + d.code, "It works for 10 minutes. Nobody from the shop will ever ask you for it.", "If you did not ask for this, tell the owner."],
      sms: [d.code ? "Your staff code is " + d.code + ". It works for 10 minutes." : "Ask for a new staff code."], act: "", link: ""
    }),
    email_changed: (d) => ({
      subject: "Your email at " + d.shop + " was changed",
      body: ["The email address on your account at " + d.shop + " was changed. You were signed out everywhere.", "If this was not you, please get in touch with us right away."],
      sms: ["The email on your account was changed. If this was not you, please get in touch with us right away."], act: "", link: ""
    }),
    wait_open: (d, data) => {
      // Their own place on the list shows this opening with what they asked for filled in.
      const book = linkOf(data, "wait") ? "wait" : "site";
      const asked = d.lines.length ? d.lines.join(", ") : d.service;
      return {
        subject: "A time has opened at " + d.shop + (d.when ? ": " + d.when : ""),
        body: ["A time has opened at " + d.shop + (d.when ? " on " + d.when : "") + ".", [asked && "You asked about: " + asked, d.people && "For: " + d.people].filter(Boolean).join("\n"), "The first person to book it gets it.", linkLine("Book it", data, book), linkLine("Stop telling me", data, "wait")],
        sms: ["A time has opened" + (d.when ? " on " + d.when : "") + ". The first person to book it gets it."], act: "Book it", link: book
      };
    },
    come_back: (d, data) => ({
      subject: "Time for your next visit to " + d.shop,
      body: ["It is about time for your next visit to " + d.shop + ".", d.service && "Last time: " + d.service + (d.when ? ", " + d.when : ""), linkLine("Book", data, "site"),
        linkOf(data, "account") ? linkLine("You asked for these reminders. To stop them", data, "account") : "You asked for these reminders. To stop them, tell us."],
      sms: ["It is about time for your next visit."], act: "Book", link: "site"
    }),
    thanks: (d, data, config) => {
      const isAway = data.away === true; // the shop came to them
      return {
        subject: isAway ? "Thank you from " + d.shop : "Thank you for coming to " + d.shop,
        body: [isAway ? "Thank you for having us." : "Thank you for coming in" + (d.who ? " to see " + d.who : "") + ".", config.reviewUrl ? "If you have a minute, a review helps us: " + config.reviewUrl : "", linkLine("Book again", data, "site")],
        sms: [isAway ? "Thank you for having us." : "Thank you for coming in."], act: config.reviewUrl ? "Leave a review" : "Book again", link: config.reviewUrl ? "" : "site", url: config.reviewUrl || ""
      };
    },
    owner_alert: (d, data) => {
      // A code without words here must not reach the owner as a code.
      const known = has(ALERTS, d.what) ? ALERTS[d.what] : null;
      const what = known ? known.title : (/^[a-z0-9_]*$/.test(d.what) ? "" : d.what.replace(/\.$/, "")) || "Something needs a look";
      const words = known ? known.words(d) : "Please open the console and check.";
      const time = d.about === "order" ? "pickup" : "visit";
      // "A customer paid twice, Jan 20" would read as the day it went wrong. It is the day of the visit.
      const when = d.when ? ", " + (known && known.isNews ? "" : time + " on ") + d.when : "";
      const bought = { order: "Ordered: ", purchase: "Bought: " }[d.about] || "Booked: ";
      return {
        subject: d.shop + ": " + what + when,
        body: [what + ". " + words, [d.who && "Who: " + d.who, d.when && capital(time) + ": " + d.when, d.people && "For: " + d.people, d.lines.length && bought + d.lines.join(", "), d.cents && "Amount: " + d.cents, d.number && "Order: " + d.number, d.ref && "Reference: " + d.ref].filter(Boolean).join("\n"),
          d.reason, linkLine("Open the console", data, "site")],
        sms: [what + when + (d.who ? ", " + d.who : "") + (d.people ? ", " + d.people : "") + (d.cents ? ", " + d.cents : "") + "."], act: "", link: "", isOwner: true
      };
    }
  };

  /* A gift card the buyer hands over: nobody else is told, so this is the only place its code is. */
  function cardReady(d, data) {
    const forWhom = d.to ? " for " + d.to : "";
    return {
      subject: "Your gift card code from " + d.shop,
      body: ["Your gift card" + forWhom + " is ready" + (giftWorth(d) ? ": " + giftWorth(d) : "") + ".", d.shown && "Its code: " + d.shown, block("What you paid:", d.money), d.expires && "Use it by " + d.expires + ".",
        d.to ? "Print this or pass the code on. Whoever has the code can use it." : "Type the code when you book or order, or show it when you pay. Whoever has the code can use it.", linkLine("See and print it", data, "gift")],
      sms: ["Your gift card" + forWhom + " is ready" + (d.shown ? ". Its code: " + d.shown : "") + ".", ...d.short], act: "See and print it", link: "gift"
    };
  }

  function news(title, words) {
    return { title: title, words: typeof words === "function" ? words : () => words, isNews: true };
  }

  function trouble(title, words) {
    return { title: title, words: () => words, isNews: false };
  }

  // What the shop is told, by data.what: a title for the subject, and what it means or what to do about it.
  const ALERTS = {
    booking: news("New booking", "It is in your calendar."),
    cancel: news("Booking canceled", (d) => (d.by === "shop" ? "It was canceled by the shop." : d.by === "client" ? "The customer canceled." : "The visit is off.") + " The time is free again."),
    move: news("Booking moved", "The customer chose the new time below."),
    change: news("Booking changed", "The customer changed how many are coming. The new number is below."),
    order: news("New order", "It came in from the site."),
    order_cancel: news("Order canceled", "The customer canceled it before you started. There is nothing to make."),
    gift: news("Gift card sold", "It is delivered by itself. There is nothing you need to do."),
    pack: news("Pack sold", "The visits are in the customer's account."),
    plan: news("New plan", "The customer is a member from now on. The next bills are charged on their own."),
    code: news("Prepaid code sold", "The customer shows the code at the counter."),
    wait: news("Someone joined the waiting list", "They are told by themselves when a time opens."),
    no_show: news("No-show", "The visit is marked as missed."),
    low_stock: trouble("Low stock", "Please count it, or make more."),
    hold_failed: trouble("A card hold failed", "The amount could not be held on the customer's card. They were asked to use another card."),
    balance_failed: trouble("A payment failed", "The rest of the bill could not be charged to the customer's card. They were asked to use another card."),
    plan_failed: trouble("A plan payment failed", "The plan could not be charged to the customer's card. They were asked to change the card."),
    charge_failed: trouble("A charge failed", "The customer's saved card could not be charged."),
    dispute: trouble("A customer disputed a payment", "They asked their bank to take it back. Open it in Stripe to see what to send, and by when."),
    overpaid: trouble("A customer paid twice", "A payment came in after it was already paid. Please check it and give back what is too much."),
    refund_failed: trouble("A refund did not go through", "The money did not reach the customer. Please try the refund again, or give it back another way."),
    refund_returned: trouble("A refund did not arrive", "The customer's bank sent it back, so the money is with you again and the customer does not have it. It is not sent again by itself. Please give the amount below back another way, in cash or by hand."),
    refund_waiting: trouble("A refund is waiting for money", "Your balance in Stripe does not cover it yet, so the amount below has not left. It goes out by itself as soon as there is enough. To send it now, add money to your balance in Stripe."),
    refund_twice: trouble("A customer got money back twice", "A refund was made in Stripe for money you had already given back by hand. The amount below went out on top of what was paid. Please settle it with the customer."),
    refund_disputed: trouble("A refund was stopped by a dispute", "The customer also asked their bank for this money, so the refund below did not go through. Do not give it back another way: the bank decides now. Open the dispute in Stripe."),
    link_stopped: trouble("A pay link was closed after too many declined cards", "Send a new one if they still want to pay."),
    hold_lapsed: trouble("A card hold ran out", "The amount below is not held on the customer's card any more."),
    hold_stuck: trouble("A card hold could not be charged or let go", "Please look at it in Stripe. The amount may still be held on the customer's card."),
    charge_unknown: trouble("A charge may or may not have gone through", "We got no answer about it. Look in Stripe before you charge the customer again."),
    fee_undecided: trouble("A late fee is waiting for you to decide", "The visit was canceled late and the fee below was not charged. Please choose whether the customer pays it."),
    give_back_cash: trouble("Money to give back by hand", "It was paid at the counter, so it can not go back by itself. Please give the customer the amount below.")
  };

  function giftWorth(d) {
    return d.cents || d.service;
  }

  function shopFooter(config) {
    const where = placeWords(config.address);
    return [oneLine(config.name), where, oneLine(config.phoneLabel || config.phone), oneLine(config.email)].filter(Boolean).join("\n");
  }

  /* The words of one message. A piece of data that is missing leaves its line out. */
  function message(template, data, config) {
    if (!has(TEMPLATES, template)) throw new Error("CoreEngine.message: there is no template called " + template);
    const input = isObject(data) ? data : {};
    const read = readData(input, config);
    const made = TEMPLATES[template](read, input, config);
    const first = nameWords(input.firstName);
    const hello = made.isOwner || template === "staff_code" ? "" : first ? "Hi " + first + "," : "Hello,";
    const text = [hello, ...made.body.filter(Boolean), shopFooter(config)].filter(Boolean).join("\n\n");
    const url = made.url || (made.link ? linkOf(input, made.link) : "");
    const sms = phoneSigns(read.shop + ": " + join(made.sms) + (url ? " " + (made.act ? made.act + ": " : "") + url : ""));
    return { subject: oneLine(made.subject), text: text, sms: sms };
  }

  // ---------------------------------------------------------------------

  root.CoreEngine = {
    normalize: normalize,
    publicConfig: publicConfig,
    money: money,
    moneyExact: moneyExact,
    time: { parts: parts, toMs: toMs, addDays: addDays, today: today, label: label },
    hoursOn: hoursOn,
    open: open,
    zoneFor: zoneFor,
    quote: quote,
    need: need,
    slots: slots,
    days: days,
    place: place,
    pickup: pickup,
    line: line,
    cancelOutcome: cancelOutcome,
    noShowOutcome: noShowOutcome,
    feeOutcome: feeOutcome,
    termsToday: termsToday,
    cardName: cardName,
    visitWord: visitWord,
    cardTerms: cardTerms,
    planCardTerms: planCardTerms,
    due: due,
    week: week,
    message: message,
    templates: Object.keys(TEMPLATES)
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
