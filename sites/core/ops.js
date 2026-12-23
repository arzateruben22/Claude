/* CoreOps: the operations registry, and everything the ops-*.js files share.

   An operation (take a booking, refund a charge) is registered here with who may
   call it, how often, and what its arguments look like. CoreOps.call is the only
   way in, so those checks can not be forgotten by an operation. The same file runs
   in the page (demo) and on the server (live): it knows only ctx, never the browser
   or a database.

   The contract is API.md section 9 (operations), section 6 (links and codes) and
   section 7 (the store this file calls).

   What the other ops-*.js files call. Everything marked "await" returns a promise.

     CoreOps.register({ "book.start": { who, limit, args, writes, station, run } })
           who: "public" | "client" | "staff" | "owner" | "system". args and run are required ({} when there are none).
           limit left out: "read" for public and client operations, "staff" for staff and owner, none for system.
           demo: true makes an operation that exists only in a demo. station: true lets a counter tablet or a kitchen screen
           use a staff operation. Without it a station is refused, and in a public operation it is a visitor.
     await CoreOps.call(ctx, name, args)
           A run that returns plain fields gets ok: true added. Counting wrong codes is done here: an operation that is
           given `code` or `giftCode` only has to answer code_invalid or gift_invalid.
     CoreOps.valid(spec, value)
     CoreOps.context({ ... }) -> ctx
           id(prefix) and secret(bytes) answer at once. hash(text) (hex) and hmac(text) (base64url) return promises.
     CoreOps.onAnswer(name, fn)   fn(ctx, answer) adds to a good answer of an operation in another file, before it leaves
     CoreOps.ok(fields)   CoreOps.fail(code, message, field, more)   CoreOps.stop(code, message, field, more)
           message may be left out: every code has a plain sentence. more: extra fields on the error, such as { next: [...] }.
     await CoreOps.token(ctx, kind, row)
           kind "manage" | "order" | "purchase" | "pay" | "wait" | "sign_in". Derived from the row's id, so make the id first: ctx.id("bk").
           To void a link: raise link_v and store the hash of the new token in the same update.
     Signing in: make the sessions row with id: ctx.id("ss"), kind "sign_in" or "staff_code", its token_hash from one of the two below, and
     queue the message with { session_id }. The link and the code are worked out again when it is sent.
           "sign_in": token(ctx, "sign_in", row), then byToken(ctx, tx, "sign_in", typed). byToken refuses one that was used or is too old.
           "staff_code": await CoreOps.signInCode(ctx, row) -> { code, hash }. signInCode(ctx, row, typed).matches checks what was typed.
     await CoreOps.byToken(ctx, store, kind, token, { paid: true })  paid: true also lets a payment through that is already paid (pay.settle)
     await CoreOps.voucherCode(ctx, voucher)  or  (ctx, "typed text")   typed text that can not be a code gives null
     CoreOps.link(ctx, what, token)                                  what also "gift_code": the gift page with the card's own code
     await CoreOps.signIn(ctx, tx, "client" | "staff", id, { keep: true })     keep: the person's own phone. A station gets its 16 hours by itself
     await CoreOps.client(ctx, tx, person, { marketingOk })          await CoreOps.settled(ctx, tx, clientId)
     await CoreOps.say(ctx, tx, template, ids, { sendAfter, to: { email, phone }, once, data })
     await CoreOps.compose(ctx, message, { hidden: true })           hidden: links and codes left out, for the console
     await CoreOps.audit / state / idem / ipHash / signIn / whoIs / signOut
     CoreOps.onPaid / onFailed / onExpired / onRefunded(subject, fn)     CoreOps.hooks(kind, subject)     CoreOps.onSweep / sweepSteps
     CoreOps.giveUp(ctx, { of }) -> { row, state }                   what was not paid is let go at once
     CoreOps.view.booking(row, audience, { config, payments })       and friends, listed above the views below
     CoreOps.pay, CoreOps.value                                      filled by ops-pay.js and ops-extras.js */
(function (root) {
  "use strict";

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const CoreOps = {
    pay: {},
    value: {},
    view: {}
  };

  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  /* ---------- answers ---------- */

  // Every error code there is, with the sentence used when an operation gives none.
  const MESSAGES = {
    bad_request: "Something in that request is not right. Please check it and try again.",
    not_found: "We could not find that.",
    mixed_lines: "These can not be booked together. Please book them one at a time.",
    closed: "We are closed then. Please pick another time.",
    too_soon: "That is too soon for us. Please pick a later time.",
    too_far: "That is further ahead than we take bookings. Please pick an earlier day.",
    out_of_area: "That address is outside the area we cover.",
    slot_taken: "That time was just taken. Please pick another one.",
    sold_out: "That is sold out.",
    min_order: "That is below our smallest order.",
    max_order: "That is above our largest online order. Please call us.",
    paused: "Online orders are paused right now. Please try again later.",
    code_invalid: "That code does not work. Please check it and try again.",
    gift_invalid: "We could not find that gift card. Please check the code.",
    gift_empty: "There is nothing left on that gift card.",
    no_credit: "There is no visit left to use for this.",
    payment_failed: "The payment did not go through. Please try again or use another card.",
    needs_action: "Your bank needs to approve this payment first.",
    expired: "This link is no longer in use. Please ask us for a new one.",
    not_allowed: "That is not allowed.",
    sign_in: "Please sign in first.",
    rate_limited: "That was a lot of tries. Please wait a few minutes and try again.",
    conflict: "Something changed in the meantime. Please check the details and try again.",
    not_ready: "That is not ready yet. Please try again in a moment.",
    server: "Something went wrong on our side. Please try again."
  };

  function errorOf(code, message, field, more) {
    if (!own(MESSAGES, code)) throw new Error("CoreOps: no error code called " + code);
    return Object.assign({}, more, { code: code, message: message || MESSAGES[code], field: field || null });
  }

  function ok(fields) {
    return Object.assign({ ok: true }, fields);
  }

  function fail(code, message, field, more) {
    return { ok: false, error: errorOf(code, message, field, more) };
  }

  /* An expected failure from deep inside a transaction: throwing is what rolls it back.
     call() turns it into the same answer fail() gives. */
  function stop(code, message, field, more) {
    const err = new Error("CoreOps.stop: " + code);
    err.coreStop = errorOf(code, message, field, more);
    err.code = code;
    throw err;
  }

  /* The store refuses these three as a matter of course (someone else was faster).
     Its own message and column names stay out of the answer. */
  function storeRefusal(err) {
    if (err.code === "slot_taken") return errorOf("slot_taken");
    if (err.code === "conflict") return errorOf("conflict");
    if (err.code === "sold_out") {
      const items = (Array.isArray(err.items) ? err.items : []).map(function (item) {
        return { id: item.id, left: publicLeft(item.left) };
      });
      return errorOf("sold_out", null, null, { items: items });
    }
    return null;
  }

  // The exact count is the shop's business until it is nearly gone (API.md section 9, Views).
  function publicLeft(left) {
    return typeof left === "number" && left <= 5 ? left : null;
  }

  /* ---------- bytes, hashes, random values ---------- */

  const ENCODER = new TextEncoder();
  const ID_LETTERS = "abcdefghijklmnopqrstuvwxyz234567";

  function base64url(bytes) {
    let raw = "";
    for (const byte of bytes) raw += String.fromCharCode(byte);
    return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64url(text) {
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, function (letter) { return letter.charCodeAt(0); });
  }

  function hex(bytes) {
    return Array.from(bytes, function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
  }

  function randomBytes(count) {
    return crypto.getRandomValues(new Uint8Array(count));
  }

  function randomId(prefix) {
    // 32 letters, so the low five bits of a byte pick one evenly.
    const letters = Array.from(randomBytes(20), function (byte) { return ID_LETTERS[byte & 31]; });
    return prefix + "_" + letters.join("");
  }

  async function sha256(text) {
    return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", ENCODER.encode(String(text)))));
  }

  /* A signer for one key. The key itself stays inside this function: nothing on ctx can read it back. */
  function makeHmac(linkKey) {
    let imported = null;
    return async function hmac(text) {
      if (!imported) {
        imported = crypto.subtle.importKey("raw", ENCODER.encode(linkKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      }
      return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", await imported, ENCODER.encode(String(text)))));
    };
  }

  /* ---------- the context ---------- */

  function context(input) {
    const demo = input.demo === true;
    const linkKey = input.linkKey;
    if (!isObject(input.config) || !input.config.id) throw new Error("CoreOps.context: config is missing");
    if (!input.store) throw new Error("CoreOps.context: store is missing");
    if (typeof linkKey !== "string" || !linkKey) throw new Error("CoreOps.context: linkKey is missing");
    // A short key would let someone work out every link and gift card from one of them.
    if (!demo && linkKey.length < 32) throw new Error("CoreOps.context: linkKey must be 32 characters or more");
    return {
      shopId: input.config.id,
      config: input.config,
      store: input.store,
      gateway: input.gateway || null,
      mail: input.mail || null,
      files: input.files || null,
      now: input.now || function () { return Date.now(); },
      auth: input.auth || { kind: "public" },
      ip: input.ip ? cutIp(input.ip) : null,
      demo: demo,
      siteUrl: input.siteUrl || null,
      requestId: input.requestId || null,
      log: input.log || function () {},
      id: randomId,
      secret: function (bytes) { return base64url(randomBytes(bytes || 32)); },
      hash: sha256,
      hmac: makeHmac(linkKey)
    };
  }

  /* One household or phone gets a whole /64 of IPv6 addresses, so the last half says nothing about who is calling. */
  function cutIp(ip) {
    const text = String(ip).trim().toLowerCase()
      // Some platforms add the port, which is another one for every connection.
      .replace(/^\[([^\]]*)\](?::\d+)?$/, "$1").replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1")
      .replace(/%.*$/, "").replace(/\/\d+$/, "")
      // ::ffff:203.0.113.7 and ::ffff:cb00:7107 are one address: the last part is put in hexadecimal first.
      .replace(/:(\d+)\.(\d+)\.(\d+)\.(\d+)$/, function (all, a, b, c, d) { return ":" + (a * 256 + +b).toString(16) + ":" + (c * 256 + +d).toString(16); });
    if (!text.includes(":")) return text.slice(0, 64);
    const halves = text.split("::");
    const head = halves[0] ? halves[0].split(":") : [];
    const tail = halves.length > 1 && halves[1] ? halves[1].split(":") : [];
    const missing = halves.length > 1 ? Math.max(0, 8 - head.length - tail.length) : 0;
    const groups = head.concat(new Array(missing).fill("0"), tail).map(function (group) { return parseInt(group, 16) || 0; });
    if (groups.length === 8 && groups.slice(0, 6).join(":") === "0:0:0:0:0:65535") {
      return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join(".");
    }
    return groups.slice(0, 4).map(function (group) { return group.toString(16); }).join(":") + "::/64";
  }

  /* What a row keeps so that pending bookings can be counted per address without keeping the address. */
  async function ipHash(ctx) {
    return ctx.ip ? ctx.hmac("ip|" + cutIp(ctx.ip)) : null;
  }

  /* ---------- arguments: card numbers and web addresses in free text ---------- */

  const CARD_MESSAGE = "Please don't type card numbers here. Send a pay link instead.";

  // Names no operation takes at any depth: card details never reach this code, not even by mistake.
  // engine.js refuses the same names for a shop's own questions.
  const CARD_NAMES = ["card", "number", "cvc", "cvv", "exp", "expiry", "cardnumber"];
  // Keys that would reach an object's own machinery.
  const UNSAFE_KEYS = ["__proto__", "constructor", "prototype"];

  // The text as somebody sees it: one form for every letter, and without the characters that show nothing.
  function seen(text) {
    return text.normalize("NFKC").replace(/\p{Cf}/gu, "");
  }

  function luhn(digits) {
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      let digit = Number(digits[digits.length - 1 - i]);
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    return sum % 10 === 0;
  }

  function isCardNumber(digits) {
    return digits.length >= 13 && digits.length <= 19 && luhn(digits);
  }

  /* True when the text holds 13 to 19 digits, with spaces or dashes between them, that pass the card check.
     A card typed right after a phone number makes one long run, so the ways cards are printed
     (4-4-4-4, 4-4-4-4-3, 4-6-5, or in one piece) are also looked for inside a run. */
  function hasCardNumber(text) {
    const plain = seen(text).replace(/[\u2010-\u2015\u2212]/g, "-");
    const runs = plain.match(/\d(?:[\s-]{0,3}\d){12,}/g) || [];
    return runs.some(function (run) {
      const groups = run.split(/[\s-]+/);
      if (isCardNumber(groups.join(""))) return true;
      return groups.some(function (group, at) {
        const sizes = groups.slice(at, at + 5).map(function (part) { return part.length; });
        const shapes = [];
        if (sizes[0] >= 13) shapes.push(1);
        if (sizes.slice(0, 3).join("-") === "4-6-5") shapes.push(3);
        if (sizes.slice(0, 4).join("-") === "4-4-4-4") shapes.push(4);
        if (sizes.join("-") === "4-4-4-4-3") shapes.push(5);
        return shapes.some(function (count) { return isCardNumber(groups.slice(at, at + count).join("")); });
      });
    });
  }

  const WEB_ENDINGS = "com|net|org|info|biz|co|io|me|app|dev|ly|gg|tv|cc|xyz|site|online|shop|store|link|click|live|top|club|page|us|uk|ca|mx|eu|de|fr|es|ru|cn|in";
  const WEB_ADDRESS = new RegExp("https?:|://|\\bwww\\.|[\\p{L}\\p{N}-]\\.(?:" + WEB_ENDINGS + ")(?![\\p{L}\\p{N}])|[\\p{L}\\p{N}-]\\.\\p{L}{2,}/", "iu");

  function hasWebAddress(text) {
    return WEB_ADDRESS.test(seen(text).replace(/[\u3002\uff61]/g, "."));
  }

  // Characters that turn the reading direction around can make a name look like another one.
  const DIRECTION = /[\u202a-\u202e\u2066-\u2069\ufeff]/g;

  function cleanText(text) {
    return text
      .replace(/\r\n?|[\u2028\u2029]/g, "\n")
      .replace(/\t/g, " ")
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, "")
      .replace(DIRECTION, "")
      .replace(/\p{Surrogate}/gu, "") // half of a broken pair: Postgres refuses it
      .trim();
  }

  /* ---------- arguments: the little language of section 9 ---------- */

  function BadArgument(message, field) {
    this.message = message;
    this.field = field;
  }

  function bad(message, field) {
    throw new BadArgument(message, field || null);
  }

  function join(path, key) {
    // The key may come from the caller: keep it short and harmless before it is repeated in an answer.
    const name = String(key).replace(/[^\w-]/g, "").slice(0, 40);
    return path ? path + "." + name : name;
  }

  const MISSING = {
    name: "Please give a name.",
    email: "Please give an email address.",
    phone: "Please give a phone number.",
    line1: "Please give the address.",
    code: "Please type the code.",
    date: "Please pick a day.",
    slot: "Please pick a time.",
    start: "Please pick a time."
  };

  function missing(path) {
    const last = path.split(".").pop();
    bad(own(MISSING, last) ? MISSING[last] : "Something is missing. Please check the form and try again.", path);
  }

  function needString(value, path) {
    if (typeof value !== "string") bad("Something in the form is not right. Please check it and try again.", path);
    return value;
  }

  function byPattern(pattern, message) {
    return function (value, path) {
      const text = needString(value, path).trim();
      if (!pattern.test(text)) bad(message, path);
      return text;
    };
  }

  function wholeNumber(min, max) {
    return function (value, path) {
      if (typeof value !== "number" || !Number.isSafeInteger(value)) bad("Please use a whole number.", path);
      if (value < min) bad("That number is too low.", path);
      if (value > max) bad("That number is too high.", path);
      return value === 0 ? 0 : value; // -0 is 0
    };
  }

  function checkId(value, path) {
    const text = needString(value, path);
    // Row ids (bk_...), ids from shop.js, and the ids the engine makes (session:sauna).
    if (!/^[a-z0-9][a-z0-9:_-]{0,79}$/.test(text) || UNSAFE_KEYS.includes(text)) bad("We could not find that.", path);
    return text;
  }

  function checkName(value, path) {
    const text = needString(value, path).trim();
    if (!text) missing(path);
    if (text.length > 80) bad("Please keep the name under 80 characters.", path);
    if (/[\p{Cc}\p{Surrogate}\u2028\u2029<>]/u.test(text) || text.search(DIRECTION) !== -1) bad("Please use only letters in the name.", path);
    // A name of invisible characters or dots would be an empty line in the shop's list.
    if (!/[\p{L}\p{N}]/u.test(text)) missing(path);
    if (hasWebAddress(text)) bad("Please leave web addresses out of the name.", path);
    if (hasCardNumber(text)) bad(CARD_MESSAGE, path);
    return text;
  }

  function checkEmail(value, path) {
    // One spelling for one mailbox. Some letters only turn into plain ones when the address is looked up in small
    // letters: the record of one person would be found while the message went to the address of another.
    const typed = needString(value, path).trim();
    const text = typed.length > 254 ? typed : typed.normalize("NFKC");
    const shape = /^[^\s@<>(),;:"\\[\]\p{C}]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/iu;
    if (text.length > 254 || !shape.test(text) || /^\.|\.\.|\.@/.test(text)) bad("Please check the email address.", path);
    return text;
  }

  function checkPhone(value, path) {
    const text = needString(value, path).trim();
    const digits = text.replace(/\D/g, "");
    if (!/^[0-9 ()+.-]{1,20}$/.test(text) || digits.length < 7 || digits.length > 15) bad("Please check the phone number.", path);
    // Real numbers of 13 digits exist abroad and one in ten passes the card check by chance. Those are written with a plus.
    if (!text.startsWith("+") && isCardNumber(digits)) bad(CARD_MESSAGE, path);
    return text;
  }

  function checkCode(value, path) {
    const text = needString(value, path).normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").trim();
    if (!/^[a-z0-9](?:[a-z0-9 _-]{0,38}[a-z0-9])?$/i.test(text)) bad("Please check the code.", path);
    if (hasCardNumber(text)) bad(CARD_MESSAGE, path);
    return text;
  }

  function checkDate(value, path) {
    const text = needString(value, path);
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const time = parts ? Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])) : NaN;
    // February 30 comes back as March 2, so it does not survive the round trip.
    if (!parts || Number(parts[1]) < 1900 || new Date(time).toISOString().slice(0, 10) !== text) bad("Please pick a real day.", path);
    return text;
  }

  function checkBool(value, path) {
    if (value !== true && value !== false) bad("Something in the form is not right. Please check it and try again.", path);
    return value;
  }

  function checkText(max) {
    return function (value, path) {
      const text = cleanText(needString(value, path));
      if (text.length > max) bad("That is too long. Please keep it under " + max + " characters.", path);
      if (hasCardNumber(text)) bad(CARD_MESSAGE, path);
      return text;
    };
  }

  function checkEnum(choices) {
    return function (value, path) {
      if (typeof value !== "string" || !choices.includes(value)) bad("Please pick one of the choices.", path);
      return value;
    };
  }

  /* Free data, such as the answers to a shop's own questions: any plain JSON up to a size, cleaned the way text is. */
  function checkJson(max) {
    // The size is added up on the way, so that something far too large is not read to its end.
    function count(tally, size, path) {
      tally.size += size + 1;
      if (tally.size > max + 1) bad("That is too long. Please shorten it.", path);
    }
    function clean(value, path, depth, tally) {
      if (depth > 10) bad("Something in the form is not right. Please check it and try again.", path);
      count(tally, 0, path);
      if (value === null || typeof value === "boolean") return value;
      if (typeof value === "string") {
        const text = cleanText(value);
        count(tally, text.length, path);
        if (hasCardNumber(text)) bad(CARD_MESSAGE, path);
        return text;
      }
      if (typeof value === "number") {
        if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) bad("That number is too high.", path);
        // Thirteen digits is also what a time in milliseconds has, so numbers count from fourteen.
        if (value >= 1e13 && isCardNumber(String(value))) bad(CARD_MESSAGE, path);
        return value;
      }
      if (Array.isArray(value)) {
        return value.map(function (item, at) { return clean(item === undefined ? null : item, join(path, at), depth + 1, tally); });
      }
      if (typeof value !== "object") bad("Something in the form is not right. Please check it and try again.", path);
      const out = {};
      Object.keys(value).forEach(function (key) {
        if (key.length > 80 || hasCardNumber(key) || cleanText(key) !== key.trim()) bad("Something in the form is not right. Please check it and try again.", join(path, key));
        if (value[key] !== undefined) out[key] = clean(value[key], join(path, key), depth + 1, tally);
      });
      return out;
    }
    return function (value, path) {
      const out = clean(value, path, 0, { size: 0 });
      if (JSON.stringify(out).length > max) bad("That is too long. Please shorten it.", path);
      return out;
    };
  }

  function checkBase64(value, path) {
    // 5 MB of photo is just under 7 million characters. The bytes themselves are checked where the photo is kept.
    const text = needString(value, path);
    if (text.length > 7000000) bad("That photo is too large. Please use one under 5 MB.", path);
    if (!text || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) bad("That photo could not be read. Please try another one.", path);
    return text;
  }

  /* variants: { size: "suv" }: ids on both sides. */
  function checkChoices(value, path) {
    if (!isObject(value)) bad("Something in the form is not right. Please check it and try again.", path);
    const keys = Object.keys(value);
    if (keys.length > 20) bad("That is too many choices.", path);
    const out = {};
    keys.forEach(function (key) {
      checkId(key, join(path, key));
      if (value[key] !== null && value[key] !== undefined) out[key] = checkId(value[key], join(path, key));
    });
    return out;
  }

  /* "es", "en-US", "es-419": what a browser says. Written the same way whatever way it came. */
  function checkLang(value, path) {
    const parts = /^([a-z]{2})(?:-([a-z]{2}|\d{3}))?$/i.exec(needString(value, path).trim());
    if (!parts) bad("Please pick one of the languages.", path);
    return parts[1].toLowerCase() + (parts[2] ? "-" + parts[2].toUpperCase() : "");
  }

  const SIMPLE = {
    id: checkId,
    uuid: function (value, path) {
      return byPattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, MESSAGES.bad_request)(value, path).toLowerCase();
    },
    token: byPattern(/^[A-Za-z0-9_-]{20,200}$/, "This link does not work. Please open it again from the message we sent."),
    code: checkCode,
    name: checkName,
    email: checkEmail,
    phone: checkPhone,
    lang: checkLang,
    postal: byPattern(/^[a-z0-9](?:[a-z0-9 -]{0,8}[a-z0-9])?$/i, "Please check the ZIP code."),
    date: checkDate,
    ms: wholeNumber(0, Date.UTC(2200, 0, 1)),
    bool: checkBool,
    base64: checkBase64,
    choices: checkChoices
  };

  const SHAPES = {
    lines: [{ id: "id", qty: "int:1:100000?", options: ["id", 40, "?"], variants: "choices?", note: "text:300?" }, 40],
    slot: { start: "ms", resourceId: "id?" },
    person: { name: "name", email: "email?", phone: "phone?", lang: "lang?" },
    address: { line1: "text:120", line2: "text:120?", city: "text:80?", region: "text:40?", postal: "postal?", note: "text:300?" },
    vehicle: {
      id: "id?", year: "int:1900:2100?", make: "text:40?", model: "text:60?", color: "text:40?", plate: "text:16?",
      size: "id?", paintCode: "text:20?"
    },
    file: { type: "enum:image/jpeg|image/png|image/webp", base64: "base64" }
  };

  /* A spec becomes { optional, text, run(value, path) }. Done once, when an operation is registered, so a typing
     mistake in a spec shows at load and not in front of a customer. */
  function compile(spec) {
    if (typeof spec === "string") return compileWord(spec);
    if (Array.isArray(spec)) return compileList(spec);
    if (isObject(spec)) return compileObject(spec);
    throw new Error("CoreOps: an argument needs a type, not " + spec);
  }

  function compileWord(word) {
    const optional = word.endsWith("?");
    const plain = optional ? word.slice(0, -1) : word;
    const colon = plain.indexOf(":");
    const type = colon === -1 ? plain : plain.slice(0, colon);
    const rest = colon === -1 ? null : plain.slice(colon + 1);
    if (rest === null && own(SHAPES, type)) return Object.assign(compile(SHAPES[type]), { optional: optional });
    if (rest === null && own(SIMPLE, type)) return { optional: optional, run: SIMPLE[type] };
    if (type === "int" || type === "cents") {
      const range = rest === null ? [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER] : rest.split(":").map(Number);
      if (range.length === 2 && range.every(Number.isSafeInteger) && range[0] <= range[1]) {
        return { optional: optional, run: wholeNumber(range[0], range[1]) };
      }
    }
    if ((type === "text" || type === "json") && /^[1-9]\d*$/.test(rest || "")) {
      const isText = type === "text";
      return { optional: optional, text: isText, run: isText ? checkText(Number(rest)) : checkJson(Number(rest)) };
    }
    if (type === "enum" && rest) return { optional: optional, run: checkEnum(rest.split("|")) };
    throw new Error("CoreOps: no argument type called \"" + word + "\"");
  }

  /* ["id"], ["id", 40]. Optional: ["id", 40, "?"], ["id?"], or a "?" on the name of the argument. */
  function compileList(spec) {
    const item = compile(spec[0]);
    const cap = spec.slice(1).find(function (part) { return typeof part === "number"; }) || 50;
    return {
      optional: spec.includes("?", 1) || item.optional,
      run: function (value, path) {
        if (!Array.isArray(value)) bad("Something in the form is not right. Please check it and try again.", path);
        if (value.length > cap) bad("That is too many. The most is " + cap + ".", path);
        return Array.from(value, function (entry, at) {
          return check({ optional: false, text: item.text, run: item.run }, entry, join(path, at));
        });
      }
    };
  }

  function compileObject(spec) {
    const parts = new Map();
    Object.keys(spec).forEach(function (key) {
      const name = key.endsWith("?") ? key.slice(0, -1) : key;
      if (CARD_NAMES.includes(name.toLowerCase())) throw new Error("CoreOps: an argument can not be called " + name);
      const part = compile(spec[key]);
      parts.set(name, name === key ? part : Object.assign({}, part, { optional: true }));
    });
    return {
      optional: false,
      run: function (value, path) {
        if (!isObject(value)) bad("Something in the form is not right. Please check it and try again.", path);
        Object.keys(value).forEach(function (key) {
          if (!parts.has(key)) bad("There is something here we did not expect. Please reload the page and try again.", join(path, key));
        });
        const out = {};
        parts.forEach(function (part, name) {
          const clean = check(part, own(value, name) ? value[name] : undefined, join(path, name));
          if (clean !== undefined) out[name] = clean;
        });
        return out;
      }
    };
  }

  /* An optional argument that was not sent stays away. null is handed on, because it can mean "clear this". */
  function check(part, value, path) {
    const blank = typeof value === "string" && value.trim() === "";
    if (part.optional) {
      if (value === undefined || value === null) return value;
      if (blank && !part.text) return null; // an empty field of a form
    } else if (value === undefined || value === null || blank) {
      missing(path);
    }
    return part.run(value, path);
  }

  // More values than any request has. The largest is a list of 200 people to import.
  const MOST_VALUES = 50000;

  /* Before anything else: no card details and no unsafe keys, at any depth, wherever they were put.
     trail: the keys on the way down, made into the name of the field only when something is refused. */
  function refuseNames(value, trail, tally) {
    if (value === null || typeof value !== "object") return;
    if (trail.length > 20) bad("Something in the form is not right. Please check it and try again.", trail.reduce(join, ""));
    const list = Array.isArray(value);
    const keys = list ? null : Object.keys(value);
    const count = list ? value.length : keys.length;
    tally.count += count;
    if (tally.count > MOST_VALUES) bad("That is too long. Please shorten it.", trail.reduce(join, ""));
    for (let i = 0; i < count; i++) {
      const key = list ? i : keys[i];
      trail.push(key);
      if (!list) {
        // A shop's own question may be called card-2, so only what is written between the letters is left out.
        if (CARD_NAMES.includes(key.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))) bad(CARD_MESSAGE, trail.reduce(join, ""));
        if (UNSAFE_KEYS.includes(key)) bad("There is something here we did not expect. Please reload the page and try again.", trail.reduce(join, ""));
      }
      refuseNames(value[key], trail, tally);
      trail.pop();
    }
  }

  function runCheck(part, value) {
    try {
      refuseNames(value, [], { count: 0 });
      return { ok: true, value: check(part, value, "") };
    } catch (err) {
      if (err instanceof BadArgument) return { ok: false, message: err.message, field: err.field };
      throw err;
    }
  }

  function valid(spec, value) {
    return runCheck(compile(spec), value);
  }

  /* ---------- the registry ---------- */

  const WHO = ["public", "client", "staff", "owner", "system"];
  const OP_KEYS = ["who", "limit", "args", "writes", "run", "demo", "station"];
  // These work only in the page of a demo, whatever their registration says.
  const DEMO_ONLY = ["staff.pin", "account.sample", "admin.demo.reset"];
  // Whoever is signed in may ask who they are and sign out, a station too.
  const STATION_TOO = ["staff.me", "staff.out"];

  // [seconds, most]. The table in API.md section 9.
  const LIMITS = {
    read: { ip: [[60, 240]] },
    start: { ip: [[600, 20], [86400, 100]], contact: [[600, 6]] },
    link: { ip: [[3600, 5]], email: [[60, 1], [3600, 3]] },
    token: { ip: [[60, 60]], token: [[60, 30]] },
    // Pictures a customer adds. Each may be 5 MB, so this is counted for much longer than a minute.
    picture: { ip: [[600, 40], [86400, 120]], token: [[600, 20], [86400, 40]] },
    guess: { ip: [[60, 240]] }, // how often it may be asked at all. Wrong codes are counted by GUESS below.
    staff: { session: [[60, 600]] }
  };
  const GUESS = { seconds: 600, most: 10 };
  const DEFAULT_LIMIT = { public: "read", client: "read", staff: "staff", owner: "staff", system: null };

  const registry = new Map();

  function register(map) {
    // All of the map is checked before any of it is kept, so a mistake never leaves half of a file registered.
    const entries = Object.keys(map).map(function (name) { return [name, readOperation(name, map[name])]; });
    entries.forEach(function (entry) { registry.set(entry[0], entry[1]); });
  }

  function readOperation(name, op) {
    function refuse(why) {
      throw new Error("CoreOps.register: " + name + " " + why);
    }
    if (registry.has(name)) refuse("is registered twice");
    if (!isObject(op)) refuse("is not an operation");
    if (!op.who) refuse("has no who");
    if (!WHO.includes(op.who)) refuse("has an unknown who: " + op.who);
    if (!op.args) refuse("has no args");
    if (!isObject(op.args)) refuse("needs args as an object: { name: type }");
    if (typeof op.run !== "function") refuse("has no run");
    if (op.limit !== undefined && op.limit !== null && !own(LIMITS, op.limit)) refuse("has an unknown limit: " + op.limit);
    if (op.writes !== undefined && typeof op.writes !== "boolean") refuse("needs writes to be true or false");
    if (op.station !== undefined && typeof op.station !== "boolean") refuse("needs station to be true or false");
    if (op.station === true && op.who !== "staff") refuse("can not have station: only a staff operation can be opened to one");
    // A typing mistake such as "write: true" would quietly switch a safeguard off.
    Object.keys(op).forEach(function (key) {
      if (!OP_KEYS.includes(key)) refuse("has something unknown: " + key);
    });
    return {
      name: name,
      who: op.who,
      limit: op.limit || DEFAULT_LIMIT[op.who],
      args: op.args,
      check: compile(op.args),
      writes: op.writes === true,
      demo: op.demo === true || DEMO_ONLY.includes(name),
      station: op.station === true || (op.who === "staff" && STATION_TOO.includes(name)),
      run: op.run
    };
  }

  /* Something another file adds to a good answer: fn(ctx, answer) puts it in before the answer leaves. For what an
     operation's own file knows nothing about. */
  const additions = new Map();

  function onAnswer(name, fn) {
    if (typeof fn !== "function") throw new Error("CoreOps.onAnswer: " + name + " needs a function");
    additions.set(name, (additions.get(name) || []).concat(fn));
  }

  function list() {
    return Array.from(registry.values(), function (op) {
      return { name: op.name, who: op.who, limit: op.limit, args: op.args, writes: op.writes, station: op.station };
    });
  }

  /* ---------- calling an operation ---------- */

  async function call(ctx, name, args) {
    try {
      const op = registry.get(name);
      if (!op) return fail("not_found", "There is nothing here by that name.");
      const refused = whoRefuses(ctx, op);
      if (refused) return refused;
      const limits = await countCall(ctx, op, args);
      if (limits.refused) return limits.refused;
      const result = await checkAndRun(ctx, op, args);
      await settleGuess(ctx, op, limits.guessKey, result);
      return result;
    } catch (err) {
      return unexpected(ctx, name, err);
    }
  }

  function whoRefuses(ctx, op) {
    if (op.demo && ctx.demo !== true) return fail("not_allowed", "That only works in a demo.");
    const auth = ctx.auth || { kind: "public" };
    if (op.who === "public") return null;
    if (op.who === "system") return auth.kind === "system" ? null : fail("not_allowed");
    if (op.who === "client") return auth.kind === "client" && auth.client ? null : fail("sign_in");
    if (!staffOf(ctx)) return fail("sign_in");
    const role = auth.staff.role;
    if (role === "station") return op.station ? null : fail("not_allowed", "This device can not do that. Sign in as yourself.");
    if (role === "owner") return null;
    if (op.who === "owner") return fail("not_allowed", "Only the owner can do that.");
    return role === "staff" ? null : fail("not_allowed");
  }

  // The person or the device from the staff list behind this call, or null.
  function staffOf(ctx) {
    const auth = ctx.auth || {};
    return auth.kind === "staff" && auth.staff && auth.staff.active === true ? auth.staff : null;
  }

  /* A public operation may do more for staff: take a booking past the rules for visitors, say. A tablet that anyone
     at the counter can reach gets none of that. */
  function runsAs(ctx, op) {
    const staff = staffOf(ctx);
    if (op.who !== "public" || !staff || staff.role !== "station") return ctx;
    return Object.assign({}, ctx, { auth: { kind: "public", client: null, staff: null, session: null } });
  }

  async function checkAndRun(ctx, op, args) {
    const checked = runCheck(op.check, args === undefined || args === null ? {} : args);
    if (!checked.ok) return fail("bad_request", checked.message, checked.field);
    let result;
    try {
      result = await runOnce(runsAs(ctx, op), op, checked.value);
    } catch (err) {
      const known = err && (err.coreStop || storeRefusal(err));
      result = known ? { ok: false, error: known } : unexpected(ctx, op.name, err);
    }
    if (op.writes && ctx.auth && ctx.auth.kind === "staff") await auditCall(ctx, op, checked.value, result);
    return result;
  }

  async function runOnce(ctx, op, args) {
    let result;
    try {
      result = await op.run(ctx, args);
    } catch (err) {
      // Two copies of one request ran side by side and the other one was stored first. Nothing of this one was
      // kept, so running it again finds that row and gives its answer.
      const twin = err && !err.coreStop && err.code === "conflict" && err.field === "idem";
      if (!twin) throw err;
      result = await op.run(ctx, args);
    }
    if (isObject(result) && result.ok === false) {
      const error = result.error || {};
      return { ok: false, error: errorOf(error.code, error.message, error.field, error) };
    }
    const answer = ok(isObject(result) ? result : null);
    for (const fn of additions.get(op.name) || []) await fn(ctx, answer);
    return answer;
  }

  /* What went wrong goes to the log. The caller gets a number to mention, and nothing else. */
  function unexpected(ctx, name, err) {
    const requestId = (ctx && ctx.requestId) || randomId("rq");
    try {
      ctx.log({
        level: "error", op: String(name).slice(0, 60), requestId: requestId,
        code: (err && err.code) || null, message: String((err && err.message) || err), stack: (err && err.stack) || null
      });
    } catch (logError) {
      // A broken log must not turn into a second failure for the caller.
    }
    return fail("server", null, null, { requestId: requestId });
  }

  /* The names of the arguments, never what was in them: those can be personal. */
  async function auditCall(ctx, op, args, result) {
    const target = args.id || args.bookingId || args.orderId || args.paymentId || args.clientId || null;
    const detail = { args: Object.keys(args) };
    if (!result.ok) detail.failed = result.error.code;
    try {
      await audit(ctx, ctx.store, op.name, target, detail);
    } catch (err) {
      // The change itself is done, and money may have moved. Answering "failed" would invite a second try.
      unexpected(ctx, op.name + " (audit row)", err);
    }
  }

  async function audit(ctx, tx, action, target, detail) {
    const auth = ctx.auth || { kind: "public" };
    return tx.insert("audit", {
      actor: auth.kind,
      staff_id: auth.kind === "staff" && auth.staff ? auth.staff.id : null,
      action: action,
      target: target || null,
      detail: detail || null
    });
  }

  /* ---------- limits ---------- */

  async function countCall(ctx, op, args) {
    const none = { refused: null, guessKey: null };
    if (ctx.auth && ctx.auth.kind === "system") return none;
    // The limit on sign-in links keeps a mailbox from being filled. A demo sends no mail: the page shows the link.
    if (ctx.demo === true && op.limit === "link") return none;
    try {
      const staff = staffOf(ctx);
      // Staff share the shop's address with the customers on its Wi-Fi, so nothing they look up counts against it.
      const limit = op.limit === "guess" && staff ? "staff" : op.limit;
      for (const counter of countersFor(ctx, limit, args)) {
        const key = await limitKey(ctx, limit, counter);
        if (!(await ctx.store.hit(key, counter.seconds, counter.most))) return { refused: fail("rate_limited"), guessKey: null };
      }
      if (!givesCode(op, args)) return none;
      // Counted before the code is looked at, so a hundred guesses sent at the same moment can not slip past.
      // settleGuess takes it back when the code was right.
      const guesser = staff ? { by: "wrong_staff", value: staff.id } : { by: "wrong", value: ctx.ip || "none" };
      const guessKey = await limitKey(ctx, "guess", Object.assign(guesser, { seconds: GUESS.seconds }));
      const allowed = await ctx.store.hit(guessKey, GUESS.seconds, GUESS.most);
      return allowed ? { refused: null, guessKey: guessKey } : { refused: fail("rate_limited"), guessKey: null };
    } catch (err) {
      const failure = unexpected(ctx, op.name + " (limits)", err);
      // Reading the menu goes on without a limiter. Anything that writes does not, nor anything a code can be guessed with.
      if (!op.writes && !givesCode(op, args)) return none;
      return { refused: fail("rate_limited", "We can not take this right now. Please try again in a minute.", null, { requestId: failure.error.requestId }), guessKey: null };
    }
  }

  function countersFor(ctx, limit, args) {
    const values = {
      ip: ctx.ip || "none",
      session: sessionOf(ctx),
      contact: contactIn(ctx, args),
      email: lowerText(args, "email"),
      token: rawText(args, "token")
    };
    const counters = [];
    const limits = limit ? LIMITS[limit] : {};
    Object.keys(limits).forEach(function (by) {
      if (!values[by]) return;
      limits[by].forEach(function (rule) {
        counters.push({ by: by, value: values[by], seconds: rule[0], most: rule[1] });
      });
    });
    return counters;
  }

  async function limitKey(ctx, name, counter) {
    const hashed = await ctx.hmac("limit|" + counter.by + "|" + (counter.by === "ip" || counter.by === "wrong" ? cutIp(counter.value) : counter.value));
    return ["limit", name, counter.by, counter.seconds, hashed.slice(0, 22)].join(":");
  }

  function sessionOf(ctx) {
    const auth = ctx.auth || {};
    if (auth.session && auth.session.id) return auth.session.id;
    return auth.staff ? auth.staff.id : null;
  }

  // The limits come before the argument checks, so these read arguments that may be anything at all.
  function rawText(args, name) {
    return isObject(args) && typeof args[name] === "string" ? args[name].trim().slice(0, 300) : "";
  }

  function lowerText(args, name) {
    return rawText(args, name).normalize("NFKC").toLowerCase(); // as checkEmail will read it
  }

  function contactIn(ctx, args) {
    if (!isObject(args)) return "";
    const person = isObject(args.client) ? args.client : args.from; // a gift is bought by "from"
    const phone = rawText(person, "phone");
    return lowerText(person, "email") || phoneDigits(ctx, phone) || phone.replace(/\D/g, "");
  }

  function givesCode(op, args) {
    return op.limit === "guess" || rawText(args, "code") !== "" || rawText(args, "giftCode") !== "";
  }

  const WRONG_CODE = ["code_invalid", "gift_invalid"];
  // An operation that exists to look up a code may also say it this way.
  const WRONG_GUESS = WRONG_CODE.concat(["not_found", "sign_in", "expired", "not_allowed"]);

  async function settleGuess(ctx, op, guessKey, result) {
    if (!guessKey) return;
    const wrong = op.limit === "guess" ? WRONG_GUESS : WRONG_CODE;
    if (!result.ok && wrong.includes(result.error.code)) return;
    try {
      await ctx.store.bump("rate", guessKey, "count", -1, { min: 0 });
    } catch (err) {
      unexpected(ctx, op.name + " (limits)", err); // the guess stays counted: the careful side
    }
  }

  /* ---------- links and codes (API.md section 6) ---------- */

  const TOKENS = {
    manage: { table: "bookings", field: "manage_hash" },
    order: { table: "orders", field: "token_hash" },
    purchase: { table: "purchases", field: "token_hash" },
    pay: { table: "payments", field: "token_hash" },
    wait: { table: "waits", field: "token_hash" },
    sign_in: { table: "sessions", field: "token_hash" }
  };

  function tokenKind(kind) {
    if (!own(TOKENS, kind)) throw new Error("CoreOps: no token called " + kind);
    return TOKENS[kind];
  }

  /* The same row always gives the same token, so a reminder can carry the link again without the link being stored. */
  async function token(ctx, kind, row) {
    tokenKind(kind);
    if (!row || !row.id) throw new Error("CoreOps.token: the row needs its id first");
    const text = await ctx.hmac([ctx.shopId, kind, row.id, row.link_v || 1].join("|"));
    return { token: text, hash: await ctx.hash(text) };
  }

  async function byToken(ctx, store, kind, text, options) {
    const where = tokenKind(kind);
    if (typeof text !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(text)) return null;
    const hash = await ctx.hash(text);
    const row = (await store.find(where.table, { [where.field]: hash }, { limit: 1 }))[0];
    if (!row) return null;
    // Sessions and staff codes are rows of the same table as sign-in links.
    if (kind === "sign_in" && row.kind !== "sign_in") return null;
    // Raising link_v is enough to void a link, even if the old hash was left on the row.
    if ((await token(ctx, kind, row)).hash !== hash) return null;
    const over = tokenOver(ctx, kind, row, options || {});
    if (over && !(await stillRuns(store, kind, row))) stop("expired", over);
    return row;
  }

  /* A plan can run for years, and its page has to open as long as it does. */
  async function stillRuns(store, kind, row) {
    if (kind !== "purchase" || row.kind !== "plan") return false;
    return (await store.find("memberships", { purchase_id: row.id, status: { in: ["active", "past_due", "stopping"] } }, { limit: 1 })).length > 0;
  }

  /* The sentence that says why a link no longer works, or null while it does. */
  function tokenOver(ctx, kind, row, options) {
    const now = ctx.now();
    if (kind === "manage") {
      const over = now >= (row.end_at || row.start_at || row.created_at) + DAY;
      return over ? "This booking is over, so its link no longer works. Please contact us if you need anything." : null;
    }
    if (kind === "order") {
      const picked = Math.max(row.pickup_at || row.created_at, row.done_at || 0);
      return now >= picked + DAY ? "This order is finished, so its link no longer works." : null;
    }
    if (kind === "purchase") {
      return now >= row.created_at + 365 * DAY ? "This link is more than a year old and no longer works. Please ask us for a new one." : null;
    }
    if (kind === "pay") {
      const paid = row.status === "succeeded" || row.status === "authorized";
      if (paid) return options.paid ? null : "This is already paid. There is nothing left to do.";
      if (row.status === "canceled") return "This payment link is no longer needed.";
      return now >= row.created_at + 7 * DAY ? "This payment link is more than 7 days old. Please ask us for a new one." : null;
    }
    if (kind === "wait") {
      // Two days past midnight UTC is past the end of that day in every time zone.
      const last = row.until_day || row.day; // any day up to until_day will do
      const day = last ? Date.parse(last + "T00:00:00Z") : row.created_at;
      return now >= day + 2 * DAY ? "That day has passed, so this link no longer works." : null;
    }
    const used = row.used_at !== null && row.used_at !== undefined;
    return used || !(now < row.expires_at) ? "This sign-in link was already used or is too old. Please ask for a new one." : null;
  }

  // No I, O, 0 or 1: they are read wrong over the phone.
  const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const CODE_LENGTH = 16;

  /* Letters drawn from the key, evenly. A byte at or above the last full round of the alphabet is thrown away, because
     using it would make the first letters more likely; when the bytes run out a counter gives the next ones. */
  async function drawLetters(ctx, seed, letters, count) {
    const limit = 256 - (256 % letters.length);
    let out = "";
    for (let round = 0; out.length < count; round++) {
      for (const byte of fromBase64url(await ctx.hmac(seed + "|" + round))) {
        if (byte < limit && out.length < count) out += letters[byte % letters.length];
      }
    }
    return out;
  }

  function codePrefix(ctx) {
    const passes = ctx.config.passes;
    return String((passes && passes.prefix) || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  /* What someone typed, as the 16 characters, or null when it can not be one of our codes. */
  function readCode(ctx, typed) {
    const text = String(typed).normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const prefix = codePrefix(ctx);
    const code = prefix && text.length === prefix.length + CODE_LENGTH && text.startsWith(prefix) ? text.slice(prefix.length) : text;
    const good = code.length === CODE_LENGTH && Array.from(code).every(function (letter) { return CODE_LETTERS.includes(letter); });
    return good ? code : null;
  }

  async function voucherCode(ctx, voucher) {
    const typed = typeof voucher === "string";
    if (!typed && (!voucher || !voucher.id)) throw new Error("CoreOps.voucherCode: the voucher needs its id first");
    const code = typed
      ? readCode(ctx, voucher)
      : await drawLetters(ctx, [ctx.shopId, "voucher", voucher.id, voucher.link_v || 1].join("|"), CODE_LETTERS, CODE_LENGTH);
    if (!code) return null;
    const prefix = codePrefix(ctx);
    return {
      code: code,
      shown: (prefix ? prefix + "-" : "") + code.match(/.{4}/g).join("-"),
      hash: await ctx.hmac("code|" + code),
      hint: code.slice(-4)
    };
  }

  /* The 6 digits a person on the staff types to sign in. They follow from the session row, so the message can carry
     them without their being stored. typed: matches says whether it is the right one. */
  async function signInCode(ctx, session, typed) {
    if (!session || !session.id) throw new Error("CoreOps.signInCode: the session needs its id first");
    const code = await drawLetters(ctx, [ctx.shopId, "staff_code", session.id].join("|"), "0123456789", 6);
    const sign = function (digits) { return ctx.hmac("staff_code|" + session.id + "|" + digits); };
    const hash = await sign(code);
    const given = typeof typed === "string" ? typed.replace(/\D/g, "") : null;
    return { code: code, hash: hash, matches: given !== null && (await sign(given)) === hash };
  }

  const LINKS = {
    manage: { page: "manage", mark: "m" },
    account: { page: "account", mark: "in" },
    order: { page: "order", mark: "o" },
    gift: { page: "gift", mark: "g" },
    gift_code: { page: "gift", mark: "c" },
    pass: { page: "pass", mark: "g" },
    pay: { page: "pay", mark: "p" },
    wait: { page: "manage", mark: "w" }
  };

  /* Always on the shop's own address. The token goes after the #, which a browser never sends to a server. */
  function link(ctx, what, text) {
    if (!own(LINKS, what)) throw new Error("CoreOps.link: no link called " + what);
    const place = LINKS[what];
    const pages = ctx.config.links || {};
    const page = String((what === "wait" && pages.wait) || pages[place.page] || "");
    return pageUrl(ctx, page) + (text ? "#" + place.mark + "=" + encodeURIComponent(text) : "");
  }

  function pageUrl(ctx, page) {
    if (!ctx.siteUrl) return page;
    const site = new URL(ctx.siteUrl);
    site.hash = "";
    site.search = "";
    // "https://shop.example/site" is a folder. "https://shop.example/site/index.html" is a page in one.
    if (!site.pathname.endsWith("/") && !/\.html?$/i.test(site.pathname)) site.pathname += "/";
    const url = new URL(page, site);
    url.hash = "";
    const sameSite = url.protocol === site.protocol && url.host === site.host;
    return (sameSite ? url : site).href;
  }

  /* ---------- sessions ---------- */

  // life: the longest it lasts. idle: the longest without use (a customer's has none).
  const SESSIONS = {
    client: { life: 30 * DAY, idle: null },
    staff: { life: 12 * HOUR, idle: 30 * MINUTE },
    keep: { life: 14 * DAY, idle: 3 * DAY },
    // Nobody touches a kitchen screen for hours, so it is not signed out for standing still.
    station: { life: 16 * HOUR, idle: 16 * HOUR }
  };
  const SIGNED_IN = ["client", "staff"];
  const SEEN_EVERY = MINUTE;

  /* options.keep: this is the person's own phone. options.idle_minutes: another time without use.
     A station is known by its row, so that no caller can forget to say so. */
  async function signIn(ctx, tx, kind, subjectId, options) {
    if (!SIGNED_IN.includes(kind) || !subjectId) throw new Error("CoreOps.signIn: needs client or staff, and who it is");
    const settings = options || {};
    const row = await tx.get(kind === "staff" ? "staff" : "clients", subjectId);
    if (!row || (kind === "staff" && row.active !== true)) stop("sign_in");
    let rules = SESSIONS[kind];
    if (kind === "staff" && row.role === "station") rules = SESSIONS.station;
    else if (kind === "staff" && settings.keep === true) rules = SESSIONS.keep;
    const text = ctx.secret(32);
    const now = ctx.now();
    await tx.insert("sessions", {
      id: ctx.id("ss"), kind: kind, subject_id: subjectId, token_hash: await ctx.hash(text), expires_at: now + rules.life, seen_at: now,
      idle_minutes: settings.idle_minutes || (rules.idle && rules.idle / MINUTE)
    });
    return { token: text, expiresAt: now + rules.life };
  }

  function idleTime(session) {
    return session.idle_minutes > 0 ? session.idle_minutes * MINUTE : SESSIONS.staff.idle;
  }

  async function whoIs(ctx, text) {
    const nobody = { kind: "public", client: null, staff: null, session: null };
    if (typeof text !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(text)) return nobody;
    const session = (await ctx.store.find("sessions", { token_hash: await ctx.hash(text) }, { limit: 1 }))[0];
    const now = ctx.now();
    // A sign-in link or a staff code is a row here too, with another kind. Holding one is not being signed in.
    if (!session || !SIGNED_IN.includes(session.kind) || !(now < session.expires_at)) return nobody;
    if (session.kind === "client") {
      const client = await ctx.store.get("clients", session.subject_id);
      return client ? { kind: "client", client: client, staff: null, session: session } : nobody;
    }
    const unused = now - (session.seen_at || session.created_at);
    if (unused >= idleTime(session)) return nobody;
    const staff = await ctx.store.get("staff", session.subject_id);
    if (!staff || staff.active !== true) return nobody;
    // A console asks many things at once. Once a minute is exact enough and spares the database a write for each.
    const seen = unused < SEEN_EVERY ? session : await ctx.store.update("sessions", session.id, { seen_at: now });
    if (!seen) return nobody; // signed out a moment ago
    return { kind: "staff", client: null, staff: staff, session: seen };
  }

  /* Ends every session of a person, and the sign-in links still on their way to them.
     With sessionId only that one session ends: signing out on one device. */
  async function signOut(ctx, tx, who) {
    if (who.sessionId) {
      await tx.remove("sessions", who.sessionId);
      return 1;
    }
    if (!who.subjectId) throw new Error("CoreOps.signOut: needs subjectId");
    const sessions = await tx.find("sessions", { subject_id: who.subjectId });
    for (const session of sessions) await tx.remove("sessions", session.id);
    return sessions.length;
  }

  /* ---------- the client book: who is a client (API.md section 9) ---------- */

  function normalEmail(email) {
    return email ? String(email).trim().toLowerCase() : null;
  }

  /* The digits a phone number is matched by. In the US a number is the same with and without its leading 1. */
  function phoneDigits(ctx, phone) {
    const digits = String(phone || "").replace(/\D/g, "").replace(/^00/, "");
    if (digits.length < 7) return null;
    const north = /-(US|CA)$/.test(ctx.config.locale || "en-US");
    const abroad = String(phone).trim().startsWith("+");
    return north && !abroad && digits.length === 10 ? "1" + digits : digits;
  }

  /* Finds the client, or makes one. Call it inside a transaction.
     Typing someone's email does not make a visitor that person, so for a public caller a row that is already there
     comes back exactly as it was: what they typed belongs in `contact` on the booking, order or purchase. */
  async function client(ctx, tx, person, options) {
    const auth = ctx.auth || { kind: "public" };
    const wants = !!(options && options.marketingOk === true);
    const typed = {
      name: (person && person.name) || null,
      email: (person && person.email && String(person.email).trim()) || null,
      email_lc: normalEmail(person && person.email),
      phone: (person && person.phone) || null,
      phone_digits: phoneDigits(ctx, person && person.phone)
    };
    if (auth.kind === "client") {
      // Signed in: it is their own record, whoever they typed the booking for.
      const self = await tx.get("clients", auth.client.id);
      if (!self) stop("sign_in");
      return fillBlanks(ctx, tx, self, { phone: typed.phone, phone_digits: typed.phone_digits, name: typed.name }, wants, "account");
    }
    const byStaff = auth.kind === "staff";
    if (!typed.email_lc && !typed.phone_digits && !byStaff) {
      stop("bad_request", "Please give an email address or a phone number.", "client.email");
    }
    const key = typed.email_lc || typed.phone_digits;
    if (key) await tx.lock("client:" + key); // two first bookings at once must not make two clients
    const known = await findClient(tx, typed);
    if (known) return byStaff ? fillBlanks(ctx, tx, known, typed, wants, "staff") : known;
    try {
      return await tx.insert("clients", Object.assign({ id: ctx.id("cl"), provisional: !byStaff }, typed, marketing(ctx, wants, byStaff ? "staff" : "first booking")));
    } catch (err) {
      // Someone on the staff saved this email at the same moment, without the lock above.
      const other = err && err.code === "conflict" && err.field === "email_lc" ? await findClient(tx, typed) : null;
      if (!other) throw err;
      return other;
    }
  }

  async function findClient(tx, typed) {
    if (typed.email_lc) return (await tx.find("clients", { email_lc: typed.email_lc }, { limit: 1 }))[0] || null;
    if (!typed.phone_digits) return null;
    const rows = await tx.find("clients", { phone_digits: typed.phone_digits }, { order: "created_at" });
    // A family may share a number. The oldest real client is the best guess, a visitor's unfinished try the worst.
    return rows.find(function (row) { return !row.provisional; }) || rows[0] || null;
  }

  function marketing(ctx, wants, source) {
    return wants ? { marketing_ok: true, marketing_at: ctx.now(), marketing_source: source } : {};
  }

  /* Adds what is missing and never replaces what is there: changing a client's details is an operation of its own. */
  async function fillBlanks(ctx, tx, row, typed, wants, source) {
    const patch = wants && !row.marketing_ok ? marketing(ctx, true, source) : {};
    if (!row.name && typed.name) patch.name = typed.name;
    if (!row.phone && typed.phone) Object.assign(patch, { phone: typed.phone, phone_digits: typed.phone_digits });
    return Object.keys(patch).length ? tx.update("clients", row.id, patch) : row;
  }

  /* Something of theirs is confirmed: the row is no longer a visitor's unfinished try. */
  async function settled(ctx, tx, clientId) {
    if (!clientId) return null;
    return tx.update("clients", clientId, { provisional: false, last_visit_at: ctx.now() });
  }

  /* ---------- messages: queueing ---------- */

  const MESSAGE_IDS = {
    booking_id: "bookings", order_id: "orders", purchase_id: "purchases", payment_id: "payments",
    client_id: "clients", voucher_id: "vouchers", session_id: "sessions"
  };
  // Rows a message can be about that have no column of their own: their id goes in data.
  const DATA_IDS = { wait_id: "waits", refund_id: "refunds", membership_id: "memberships" };

  /* Queues a message. The row says which template and which rows; the words, the links and the codes are made when it
     is sent, so nothing in the table can be used by someone who reads it. Gives null when there is nobody to send to
     or when it was queued before. */
  async function say(ctx, tx, template, ids, options) {
    const settings = options || {};
    const about = messageIds(ids);
    const data = smallFacts(ctx, template, settings.data);
    if (template === "owner_alert" && !wantsAlert(ctx, data.what)) return null;
    if (settings.once && (await tx.find("messages", { once: settings.once }, { limit: 1 })).length) return null;
    const rows = await loadRows(tx, about, data);
    const to = settings.to ? readTo(settings.to) : await recipientOf(ctx, tx, template, rows);
    if (!to.email && !to.phone) return null;
    const row = Object.assign({
      id: ctx.id("ms"),
      template: template,
      channel: channelFor(ctx, template, to) || "email",
      to_email: to.email || null,
      to_phone: to.phone || null,
      data: data,
      send_after: settings.sendAfter || ctx.now(),
      once: settings.once || null,
      sample: Object.keys(rows).some(function (name) { return rows[name] && rows[name].sample === true; })
    }, about);
    try {
      return await tx.insert("messages", row);
    } catch (err) {
      if (err && err.code === "conflict" && err.field === "once") return null;
      throw err;
    }
  }

  function messageIds(ids) {
    const out = {};
    Object.keys(ids || {}).forEach(function (name) {
      if (!own(MESSAGE_IDS, name)) throw new Error("CoreOps.say: no id called " + name);
      if (ids[name]) out[name] = ids[name];
    });
    return out;
  }

  function readTo(to) {
    return typeof to === "string" ? { email: to, phone: null } : { email: to.email || null, phone: to.phone || null };
  }

  /* Amounts, times, ids and reason codes. Anything that reads like words, a link or a code is left out: a note or a
     gift card number must not end up in this table because someone passed it along. */
  function smallFacts(ctx, template, data) {
    const out = {};
    Object.keys(data || {}).forEach(function (name) {
      const value = data[name];
      if (value === undefined || value === null) return;
      if (isSmallFact(value)) out[name] = value;
      else ctx.log({ level: "warn", op: "say", message: "left out data." + name + " of " + template + ": only amounts, ids and reason codes are kept" });
    });
    return out;
  }

  function isSmallFact(value) {
    if (typeof value === "boolean") return true;
    if (typeof value === "number") return Number.isSafeInteger(value);
    if (typeof value !== "string") return false;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return true;
    return /^(?=.*[a-z])[a-z0-9][a-z0-9:_-]{0,59}$/.test(value);
  }

  // The everyday news, and which of the owner's choices in alerts.on it falls under.
  const EVERYDAY = {
    booking: "booking", move: "booking", change: "booking", wait: "booking", cancel: "cancel", order_cancel: "cancel",
    order: "order", gift: "order", pack: "order", plan: "order", code: "order"
  };

  function wantsAlert(ctx, what) {
    const alerts = ctx.config.alerts || {};
    if (!alerts.email) return false;
    // Trouble (a failed charge, a dispute) is always told.
    if (!own(EVERYDAY, what) || !Array.isArray(alerts.on)) return true;
    return alerts.on.includes(what) || alerts.on.includes(EVERYDAY[what]);
  }

  async function loadRows(store, ids, data) {
    const rows = {};
    async function load(name, table, id) {
      if (id && !rows[name]) rows[name] = await store.get(table, id);
    }
    for (const name of Object.keys(MESSAGE_IDS)) await load(name.replace("_id", ""), MESSAGE_IDS[name], ids[name]);
    for (const name of Object.keys(DATA_IDS)) await load(name.replace("_id", ""), DATA_IDS[name], (data || {})[name]);
    if (rows.refund) await load("payment", "payments", rows.refund.payment_id);
    // A payment, a voucher or a membership leads to what it was for.
    for (const from of [rows.payment, rows.voucher, rows.membership]) {
      if (!from) continue;
      await load("booking", "bookings", from.booking_id);
      await load("order", "orders", from.order_id);
      await load("purchase", "purchases", from.purchase_id);
    }
    if (rows.session) {
      const isStaff = rows.session.kind.startsWith("staff");
      await load(isStaff ? "staff" : "client", isStaff ? "staff" : "clients", rows.session.subject_id);
    }
    const subject = rows.booking || rows.order || rows.purchase || rows.wait || rows.payment || rows.membership;
    if (subject) await load("client", "clients", subject.client_id);
    return rows;
  }

  /* What was typed for this booking, order or purchase comes before the client book: it may not be the same person. */
  function contactOf(rows) {
    const subject = [rows.booking, rows.order, rows.purchase, rows.wait].find(function (row) { return row && row.contact; });
    if (subject) return subject.contact;
    return rows.staff || rows.client || {};
  }

  async function recipientOf(ctx, store, template, rows) {
    if (template === "owner_alert") return { email: (ctx.config.alerts || {}).email || null, phone: null };
    if (template === "gift_delivery") return { email: giftTo(rows).email || null, phone: null };
    const contact = contactOf(rows);
    return { email: contact.email || null, phone: contact.phone || null };
  }

  /* Short messages about something happening today go by text when the shop can send texts. */
  const TEXT_TEMPLATES = ["booking_reminder", "booking_on_the_way", "booking_late", "booking_ready", "order_ready", "wait_open"];

  function channelFor(ctx, template, to) {
    if (ctx.config.texts === true && to.phone && (TEXT_TEMPLATES.includes(template) || !to.email)) return "sms";
    return to.email ? "email" : null;
  }

  /* ---------- the state the engine plans with ---------- */

  /* What already exists between two moments: who and what is taken, the orders being made, the stock, the line. */
  async function state(ctx, store, query) {
    const range = query || {};
    const shop = await store.get("shops", ctx.shopId);
    return {
      reservations: await reservationsIn(store, range),
      orders: await ordersIn(ctx, store, range),
      stock: await stockNow(ctx, store),
      live_queue: (shop && shop.live_queue) || null
    };
  }

  function hasRange(range) {
    return typeof range.from === "number" && typeof range.to === "number";
  }

  async function reservationsIn(store, range) {
    const ids = range.resourceIds;
    if (!hasRange(range) || !ids || !ids.length) return [];
    const rows = await store.find("reservations", {
      active: true, resource_id: { in: ids }, start_at: { lt: range.to }, end_at: { gt: range.from }
    });
    return rows.filter(function (row) { return !range.except || row.booking_id !== range.except; }).map(function (row) {
      return { resource_id: row.resource_id, start_at: row.start_at, end_at: row.end_at, units: row.units, capacity: row.capacity };
    });
  }

  async function ordersIn(ctx, store, range) {
    if (!hasRange(range)) return [];
    const rows = await store.find("orders", {
      status: { in: ["pending", "received", "making", "ready"] }, pickup_at: { gte: range.from, lt: range.to }
    });
    // An order whose payment step was left open no longer holds a place in the kitchen.
    return rows.filter(function (row) {
      return row.status !== "pending" || (row.hold_until !== null && row.hold_until >= ctx.now());
    }).map(function (row) {
      return { pickup_at: row.pickup_at, status: row.status, number: row.number };
    });
  }

  async function stockNow(ctx, store) {
    const out = {};
    for (const row of await store.find("stock")) {
      const soldOut = row.sold_out === true || row.left === 0;
      const planned = row.next_at && row.next_at > ctx.now() ? row.next_at : null;
      out[row.id] = { left: row.left, sold_out: row.sold_out === true, next_at: planned || (soldOut ? nextBake(ctx, row.id) : null) };
    }
    return out;
  }

  /* When more of a sold out item is ready: its next `bakes` time on a day the shop is open and the item is sold.
     A stock row can also be a pool, which is back as soon as any item in it is. */
  function nextBake(ctx, stockId) {
    const engine = root.CoreEngine;
    const items = (ctx.config.items || []).filter(function (item) {
      return (item.id === stockId || item.pool === stockId) && Array.isArray(item.bakes) && item.bakes.length;
    });
    if (!items.length) return null;
    const now = ctx.now();
    const today = engine.time.today(ctx.config.tz, now);
    for (let ahead = 0; ahead <= 14; ahead++) {
      const date = engine.time.addDays(today, ahead);
      if (!engine.hoursOn(ctx.config, date).length) continue;
      const weekday = new Date(date + "T00:00:00Z").getUTCDay();
      const times = [];
      items.forEach(function (item) {
        if (item.days && !item.days.includes(weekday)) return;
        item.bakes.forEach(function (time) { times.push(engine.time.toMs(date, minutesOf(time), ctx.config.tz)); });
      });
      const next = times.filter(function (time) { return time > now; }).sort(function (a, b) { return a - b; })[0];
      if (next) return next;
    }
    return null;
  }

  function minutesOf(time) {
    if (typeof time === "number") return time;
    const parts = time.split(":").map(Number);
    return parts[0] * 60 + parts[1];
  }

  /* ---------- sending the same request twice ---------- */

  /* The same words in the same order whatever way the page built the object. null and "not sent" count as the same. */
  function canonical(value) {
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (!isObject(value)) return JSON.stringify(value === undefined ? null : value);
    const keys = Object.keys(value).filter(function (key) { return value[key] !== undefined && value[key] !== null; }).sort();
    return "{" + keys.map(function (key) { return JSON.stringify(key) + ":" + canonical(value[key]); }).join(",") + "}";
  }

  async function idem(ctx, store, table, key, args) {
    if (typeof key !== "string" || !key) throw new Error("CoreOps.idem: needs the key the page made");
    const hash = await ctx.hash(key);
    const rest = Object.assign({}, args);
    delete rest.idem;
    const argsHash = await ctx.hmac("args|" + canonical(rest));
    const row = (await store.find(table, { idem: hash }, { limit: 1 }))[0] || null;
    if (row && row.idem_args !== argsHash) stop("conflict", "This was already sent with different details. Please reload the page and start again.", "idem");
    return { hash: hash, argsHash: argsHash, row: row };
  }

  /* ---------- what other files hang on to a payment, and the sweep ---------- */

  const HOOK_KINDS = ["paid", "failed", "expired", "refunded"];
  const HOOK_SUBJECTS = ["booking", "order", "purchase"];
  const hookLists = new Map();
  const steps = [];

  function hookKey(kind, subject) {
    if (!HOOK_KINDS.includes(kind)) throw new Error("CoreOps: no hook called " + kind);
    if (!HOOK_SUBJECTS.includes(subject)) throw new Error("CoreOps: hooks are for a booking, an order or a purchase, not " + subject);
    return kind + ":" + subject;
  }

  function addHook(kind) {
    return function (subject, fn) {
      const key = hookKey(kind, subject);
      if (typeof fn !== "function") throw new Error("CoreOps: the " + key + " hook needs a function");
      hookLists.set(key, (hookLists.get(key) || []).concat([fn]));
    };
  }

  function hooks(kind, subject) {
    return (hookLists.get(hookKey(kind, subject)) || []).slice();
  }

  function onSweep(name, order, fn) {
    if (!name || typeof order !== "number" || typeof fn !== "function") throw new Error("CoreOps.onSweep: needs a name, a number and a function");
    if (steps.some(function (step) { return step.name === name; })) throw new Error("CoreOps.onSweep: " + name + " is there twice");
    steps.push({ name: name, order: order, fn: fn });
  }

  function sweepSteps() {
    return steps.slice().sort(function (a, b) { return a.order - b.order || (a.name < b.name ? -1 : 1); });
  }

  /* ---------- giving up what was not paid ---------- */

  // The row each payment is for, and the status of one that never came about. The same as in ops-pay.js.
  const UNPAID = { booking_id: { name: "booking", table: "bookings", over: "expired" }, order_id: { name: "order", table: "orders", over: "expired" }, purchase_id: { name: "purchase", table: "purchases", over: "cancelled" } };

  /* Somebody went back from the payment step (API.md section 9, "Giving up"). of: { booking_id | order_id | purchase_id }.
     The caller has checked that it is theirs. Answers { row, state }:
       "gone"    it never came about: the payment is closed, and what it kept is free again
       "stands"  the money had arrived, so it is confirmed. Also for one that was not waiting for a payment any more
       "bank"    the bank is still thinking about the payment. It stays as it is until the bank answers

     Its minutes are simply over, now. So everything that ends an unfinished booking by itself ends this one, in the
     same order: first the payment is looked at and closed, then the time goes back. */
  async function giveUp(ctx, of) {
    const key = Object.keys(UNPAID).find(function (name) { return of && of[name]; });
    if (!key) throw new Error("CoreOps.giveUp: needs booking_id, order_id or purchase_id");
    const kind = UNPAID[key];
    const id = of[key];
    // Whoever comes second finds the minutes over already, and does not count as giving up once more.
    const seen = await ctx.store.tx(async function (tx) {
      await tx.lock("money:" + id);
      const row = await tx.get(kind.table, id);
      if (!row || row.status !== "pending") return { isOpen: false };
      const isFirst = row.hold_until >= ctx.now();
      if (isFirst) await tx.update(kind.table, id, { hold_until: ctx.now() - 1 }, { status: "pending" });
      return { isOpen: true, isFirst: isFirst };
    });
    if (seen.isOpen) {
      const step = steps.find(function (one) { return one.name === "pay.pending"; });
      if (step) await step.fn(ctx);
      await ctx.store.tx(function (tx) { return endUnpaid(ctx, tx, kind, key, id); });
    }
    const row = await ctx.store.get(kind.table, id);
    const state = !row || row.status === kind.over ? "gone" : row.status === "pending" ? "bank" : "stands";
    if (seen.isFirst && state === "gone" && row) await forgetStart(ctx, row.contact);
    return { row: row, state: state };
  }

  /* The payment service did not answer, so the payment could not be closed yet. The time is not kept for that: the
     sweep closes it later, and money that comes in after all goes back or gives them their time again. */
  async function endUnpaid(ctx, tx, kind, key, id) {
    await tx.lock("money:" + id);
    const row = await tx.get(kind.table, id);
    if (!row || row.status !== "pending") return;
    if ((await tx.find("payments", { [key]: id, status: "processing" }, { limit: 1 })).length) return;
    for (const fn of hooks("expired", kind.name)) await fn(ctx, tx, row);
    await tx.update(kind.table, id, { status: kind.over, ip_hash: null }, { status: "pending" });
    if (kind.name === "booking") await tx.release(id);
  }

  /* Going back to add something is not one more try. The connection's own count stays, or this could be done for ever. */
  async function forgetStart(ctx, contact) {
    try {
      for (const counter of countersFor(ctx, "start", { client: contact }).filter(function (one) { return one.by === "contact"; })) {
        await ctx.store.bump("rate", await limitKey(ctx, "start", counter), "count", -1, { min: 0 });
      }
    } catch (err) {
      unexpected(ctx, "giveUp (limits)", err); // it stays counted: the careful side
    }
  }

  /* ---------- messages: the words, at the moment of sending ---------- */

  const HIDDEN = "(hidden)";

  /* Reads the rows a message is about, derives its links and codes and lets the engine write it.
     hidden: true leaves the links and codes out, so the console can show a message without handing out its keys. */
  async function compose(ctx, message, options) {
    const hidden = !!(options && options.hidden);
    const facts = message.data || {};
    const rows = await loadRows(ctx.store, message, facts);
    const written = message.to_email || message.to_phone;
    const to = written ? { email: message.to_email, phone: message.to_phone } : await recipientOf(ctx, ctx.store, message.template, rows);
    const channel = channelFor(ctx, message.template, to);
    const data = Object.assign({}, facts, await dataFor(ctx, message, rows, facts));
    data.links = await linksFor(ctx, message, rows);
    if (hidden) hideKeys(data);
    const words = root.CoreEngine.message(message.template, data, ctx.config);
    return {
      channel: channel,
      to: channel === "sms" ? to.phone : to.email || null,
      subject: words.subject,
      text: channel === "sms" ? words.sms : words.text
    };
  }

  function hideKeys(data) {
    Object.keys(data.links).forEach(function (name) {
      if (name !== "site") data.links[name] = HIDDEN;
    });
    if (data.code) data.code = HIDDEN;
    if (data.shown) data.shown = HIDDEN;
    if (data.codes) data.codes = data.codes.map(function (one) { return Object.assign({}, one, { shown: HIDDEN }); });
  }

  // About one payment. Any other message keeps the whole bill, also when it was queued with a payment's id.
  const MONEY_TEMPLATES = ["receipt", "refund", "fee_charged", "payment_link", "hold_placed", "hold_failed", "balance_failed", "plan_failed"];

  /* What each template needs (the table in API.md section 5). Notes, answers and the visit record are never in here. */
  async function dataFor(ctx, message, rows, facts) {
    const template = message.template;
    const booking = rows.booking;
    const order = rows.order;
    const person = template === "gift_delivery" ? giftTo(rows) : contactOf(rows);
    const out = { firstName: firstName(person.name), ref: refOf(rows), lang: null, now: ctx.now(), about: aboutOf(rows), away: Boolean(booking && booking.address) };

    if (template === "owner_alert") return Object.assign(out, alertFacts(ctx, rows, facts));
    out.lang = person.lang || null; // for a site that brings its own words. The engine writes English.
    if (template.startsWith("gift_") || template === "code_ready") return Object.assign(out, await giftFacts(ctx, template, rows));
    if (template === "sign_in" || template === "staff_code") return Object.assign(out, await signInFacts(ctx, template, rows));
    if (template === "wait_open" || template === "stock_back" || template === "come_back" || template === "thanks") return Object.assign(out, invitationFacts(ctx, rows, facts));

    if (booking) Object.assign(out, await bookingFacts(ctx, template, booking, facts));
    if (order && !booking) Object.assign(out, await orderFacts(ctx, template, order, facts));
    if (MONEY_TEMPLATES.includes(template)) Object.assign(out, await moneyFacts(ctx, template, rows, facts));
    if (rows.purchase && !booking && !order) Object.assign(out, await purchaseFacts(ctx, template, rows));
    if (rows.membership && facts.when === undefined) out.when = rows.membership.period_end;
    return out;
  }

  function refOf(rows) {
    if (rows.booking) return rows.booking.ref;
    if (rows.order) return rows.order.number === null ? null : String(rows.order.number);
    return null;
  }

  function aboutOf(rows) {
    return rows.booking ? "visit" : rows.order ? "order" : rows.purchase ? "purchase" : null;
  }

  /* The person somebody comes to see. A van, a bay or a table is the shop's own business, and may still change. */
  function personName(ctx, id) {
    const found = (ctx.config.resources || []).find(function (entry) { return entry.id === id; });
    return found && (!found.kind || found.kind === "staff") ? found.name : null;
  }

  function thingName(ctx, id) {
    return nameIn({ config: ctx.config }, "services", id) || nameIn({ config: ctx.config }, "items", id);
  }

  function serviceNames(ctx, lines) {
    return (lines || []).map(function (line) { return line.name || thingName(ctx, line.id); }).filter(Boolean).join(", ") || null;
  }

  /* A day without an hour (catering, say) is kept as midnight. Said as a time it would be wrong. */
  function timeOf(ctx, lines, start) {
    const isDay = (lines || []).some(function (line) {
      return (ctx.config.services || []).some(function (service) { return service.id === line.id && service.mode === "day" && !(service.times && service.times.length); });
    });
    if (!isDay || typeof start !== "number") return start;
    const at = root.CoreEngine.time.parts(start, ctx.config.tz);
    return at.minutes === 0 ? at.date : start;
  }

  /* The lines for a message: what and how many. The note the customer typed on a line stays out. */
  function messageLines(row) {
    return lineViews(row).map(function (entry) {
      return Object.assign({}, entry, { note: null, options: Array.isArray(entry.options) ? entry.options : [], variants: Array.isArray(entry.variants) ? entry.variants : [] });
    });
  }

  async function bookingFacts(ctx, template, booking, facts) {
    const quote = booking.quote || {};
    const out = {
      when: timeOf(ctx, booking.lines, booking.start_at),
      until: booking.mode === "days" ? booking.end_at : null,
      partySize: booking.mode === "table" ? booking.party_size : null,
      who: personName(ctx, booking.resource_id),
      where: booking.address || ctx.config.address || null,
      lines: messageLines(booking),
      policy: (quoteView(booking.quote) || {}).policy || null,
      toPay: isObject(quote.offer),
      forms: await formsLeft(ctx, booking),
      bring: bringFor(ctx, booking)
    };
    if (template === "booking_cancelled") {
      out.by = cancelledBy(booking, facts);
      out.outcome = await cancelSentence(ctx, booking, out.by, facts);
      return out;
    }
    out.sums = sumsOf(booking, await ctx.store.find("payments", { booking_id: booking.id }));
    out.payCard = await cardOf(ctx, booking); // named where the terms say what is charged to it
    out.money = moneyRows(booking, out.sums);
    // Left with us and done: it is picked up, not waited for.
    out.pickup = Boolean(booking.vehicle) && !booking.address && ["arrived", "done"].includes(booking.status);
    return out;
  }

  /* What was paid, what is held and what is left today. The quote says what was agreed, the payments what happened since:
     a reminder goes out after the balance was charged, and a pay link may still be open. */
  function sumsOf(row, payments) {
    const quote = row.quote || {};
    const extras = (row.extras || []).reduce(function (sum, extra) { return sum + (extra.cents || 0) * (extra.qty || 1); }, 0);
    const out = {
      laterCents: quote.dueLaterCents || 0, balanceAt: quote.balanceAt || null, holdAt: quote.holdAt || null,
      paidCents: quote.dueNowCents || 0, leftCents: (quote.dueLaterCents || 0) + extras, heldCents: quote.holdWhen === "now" ? quote.holdCents || 0 : 0,
      giftCents: quote.giftCents || 0, totalCents: (quote.totalCents || 0) + extras
    };
    if (!payments.length) return out;
    const now = root.CoreEngine.due(row, payments);
    return Object.assign(out, { paidCents: now.paidCents, leftCents: now.dueCents, heldCents: now.heldCents, giftCents: now.giftCents, totalCents: now.totalCents });
  }

  /* The forms the services ask for that are not filled in yet: names only, never what was answered. */
  async function formsLeft(ctx, booking) {
    const wanted = new Set();
    (booking.lines || []).forEach(function (line) {
      const service = (ctx.config.services || []).find(function (entry) { return entry.id === line.id; });
      ((service && service.forms) || []).forEach(function (id) { wanted.add(id); });
    });
    if (!wanted.size) return [];
    const filled = new Set((await ctx.store.find("form_answers", { booking_id: booking.id })).map(function (row) { return row.form_id; }));
    return Array.from(wanted).filter(function (id) { return !filled.has(id); }).map(function (id) {
      return nameIn({ config: ctx.config }, "forms", id) || id;
    });
  }

  function bringFor(ctx, booking) {
    const ids = (booking.lines || []).map(function (line) { return line.id; });
    const service = (ctx.config.services || []).find(function (entry) { return ids.includes(entry.id) && entry.bring; });
    return service ? service.bring : null;
  }

  /* Who cancelled, for the words: the customer or the shop. The row may name the person on the staff. */
  function cancelledBy(booking, facts) {
    const by = facts.by || booking.cancelled_by;
    return !by || ["client", "customer", "public"].includes(by) ? "client" : "shop";
  }

  /* The sentence the customer was shown before cancelling. The money has moved since, so the payments are first put
     back to how they were at that moment, and the same rule is asked again. data.fee "none": the shop let the fee go. */
  async function cardOf(ctx, booking) {
    const card = booking.card_id ? await ctx.store.get("cards", booking.card_id) : null;
    return card ? { brand: card.brand, last4: card.last4 } : null;
  }

  async function cancelSentence(ctx, booking, by, facts) {
    const at = booking.cancelled_at || ctx.now();
    const before = [];
    for (const row of await ctx.store.find("payments", { booking_id: booking.id })) {
      if (row.kind.startsWith("fee_")) continue;
      before.push(await paymentBefore(ctx, row, at));
    }
    const free = facts.fee === "none" ? "shop" : by;
    return root.CoreEngine.cancelOutcome(Object.assign({}, booking, { fee_done: false }), before, at, ctx.config, free, await cardOf(ctx, booking)).sentence;
  }

  async function paymentBefore(ctx, row, at) {
    const since = (await ctx.store.find("refunds", { payment_id: row.id, created_at: { gte: at } })).filter(function (refund) { return refund.status !== "failed"; });
    const back = since.reduce(function (sum, refund) { return sum + refund.amount_cents; }, 0);
    const was = Object.assign({}, row, { refunded_cents: Math.max(0, row.refunded_cents - back) });
    // A hold that ended with the cancellation, by release or by taking the fee from it, was still held.
    const ended = row.mode === "hold" && row.updated_at >= at && ["succeeded", "canceled"].includes(row.status);
    return ended ? Object.assign(was, { status: "authorized", captured_cents: 0 }) : was;
  }

  async function orderFacts(ctx, template, order, facts) {
    const payments = await ctx.store.find("payments", { order_id: order.id });
    const sums = sumsOf(order, payments);
    const hasLink = payments.some(function (row) { return row.mode === "pay" && row.status === "open" && row.due_at; });
    return {
      number: order.number, readyAt: template === "order_late" ? order.pickup_at : order.ready_at || order.pickup_at, when: order.pickup_at, where: ctx.config.address || null,
      lines: messageLines(order), sums: sums, payBy: sums.leftCents > 0 ? (hasLink ? "link" : "pickup") : null,
      money: template === "order_cancelled" ? await cancelledRows(ctx, order, payments, facts.cents || 0) : moneyRows(order, sums)
    };
  }

  /* An order that is off: what was paid for it and what goes back, a gift card included. */
  async function cancelledRows(ctx, order, payments, backCents) {
    const paid = payments.filter(function (row) { return row.status === "succeeded" && row.mode !== "gift"; })
      .reduce(function (sum, row) { return sum + row.captured_cents; }, 0);
    const moves = await ctx.store.find("voucher_moves", { order_id: order.id, reason: "returned" });
    const gift = moves.reduce(function (sum, row) { return sum + (row.delta_cents || 0); }, 0);
    const rows = [{ label: "Paid", cents: paid }, { label: "Refunded", cents: backCents }, { label: "Back on your gift card", cents: gift }];
    return rows.filter(function (row) { return row.cents > 0 || (row.label === "Refunded" && paid > 0); });
  }

  /* Each discount by its own name. A quote whose list does not add up to what was taken off is told in one row. */
  function discountRows(quote) {
    const all = discountsOf(quote);
    if (all.length) return all.map(function (one) { return [one.kind === "code" ? "Code " + one.label : one.label || "Discount", -one.cents]; });
    return [[quote.discountLabel || "Discount", -(quote.discountCents || 0)]];
  }

  function discountsOf(quote) {
    const all = (Array.isArray(quote.discounts) ? quote.discounts : []).filter(isObject);
    const cents = all.reduce(function (sum, one) { return sum + (one.cents || 0); }, 0);
    return cents === (quote.discountCents || 0) ? all.map(function (one) { return pickJson(one, ["kind", "id", "label", "cents"]); }) : [];
  }

  function creditLabel(quote) {
    const used = quote.creditUsed || {};
    if (used.source === "plan") return "Covered by your plan";
    return used.count > 1 ? "Covered by your credits" : "Covered by your credit";
  }

  /* The bill as rows to read, each step of it: what is paid in one way or another and what is left add up to the total.
     What is 0 is left out, and so is a subtotal with nothing between it and the total. sums: from sumsOf. */
  function moneyRows(row, sums) {
    const quote = row.quote;
    if (!quote) return [];
    const extras = (row.extras || []).map(function (extra) { return [extra.name || "Extra", (extra.cents || 0) * (extra.qty || 1)]; });
    const steps = discountRows(quote).concat([["Tax", quote.taxCents], ["Tip", quote.tipCents]], extras).filter(function (one) { return one[1]; });
    const rows = [["Subtotal", steps.length ? quote.subtotalCents : 0]].concat(steps, [
      ["Total", sums.totalCents], [creditLabel(quote), quote.creditCents], ["From your gift card", sums.giftCents], ["Paid", sums.paidCents],
      ["Held on your card, not charged", sums.heldCents], ["Left to pay", sums.leftCents]
    ]);
    return rows.filter(function (one) { return one[1]; }).map(function (one) { return { label: one[0], cents: one[1] }; });
  }

  /* A gift card, a pack, a plan or a prepaid code: its name, and for a receipt what to do with it. */
  async function purchaseFacts(ctx, template, rows) {
    const purchase = rows.purchase;
    const detail = giftDetail(rows);
    const plan = purchase.kind === "plan" ? await planOf(ctx, rows) : null;
    const out = { service: plan ? plan.name : purchase.kind === "gift" ? "your gift card" : serviceNames(ctx, lineViews(purchase)) };
    if (template !== "receipt") return out;
    out.renews = plan && plan.renews ? plan.interval : null;
    if (purchase.kind !== "pack") return out;
    const pack = detail.pack || (ctx.config.packs || []).find(function (entry) { return entry.id === detail.packId; }) || {};
    out.useIt = !pack.asCode; // a pack with a code says how to use it in the message that brings the code
    const given = out.useIt ? await ctx.store.find("credits", { purchase_id: purchase.id, reason: "pack" }) : [];
    out.expiresAt = given.length ? given[0].expires_at : null;
    const money = purchaseMoney(purchase, []);
    if (money.length > 1) out.money = money; // one row would only say again what was paid
    return out;
  }

  /* The plan they are on now, which may be another one than was bought at first. */
  async function planOf(ctx, rows) {
    const own = rows.membership || (await ctx.store.find("memberships", { purchase_id: rows.purchase.id }, { limit: 1 }))[0] || null;
    const id = (own && own.plan_id) || giftDetail(rows).planId;
    const plan = (ctx.config.plans || []).find(function (entry) { return entry.id === id; }) || {};
    return { name: plan.name || serviceNames(ctx, lineViews(rows.purchase)), interval: plan.interval || null, renews: !own || !["stopping", "ended"].includes(own.status) };
  }

  /* What a purchase cost, when there is more to say than one sum. */
  function purchaseMoney(purchase, payments) {
    const quote = purchase.quote;
    if (!quote) return [];
    const rows = moneyRows({ quote: quote }, sumsOf({ quote: quote }, payments));
    return rows.length > 2 ? rows : rows.filter(function (row) { return row.label !== "Total"; });
  }

  /* A receipt, a fee, a refund, a pay link, a hold or a balance: this payment only, not the whole bill. */
  async function moneyFacts(ctx, template, rows, facts) {
    const payment = rows.payment || {};
    const refund = template === "refund" ? rows.refund || (await lastRefund(ctx, payment, facts.cents)) : null;
    const cents = facts.cents === undefined ? (refund ? refund.amount_cents : payment.amount_cents) : facts.cents;
    const tip = ["receipt", "payment_link"].includes(template) && payment.kind !== "tip" ? payment.tip_cents || 0 : 0;
    const out = {
      cents: cents,
      byHand: ["cash", "reader"].includes(payment.mode),
      money: tip > 0 && tip < cents ? [{ label: "Bill", cents: cents - tip }, { label: "Tip", cents: tip }] : [],
      reason: (refund && refund.reason) || facts.reason || payment.failure_code || payment.kind || null,
      card: payment.card_last4 ? { brand: payment.card_brand, last4: payment.card_last4 } : null
    };
    if (facts.when !== undefined) out.when = facts.when;
    return out;
  }

  async function lastRefund(ctx, payment, cents) {
    if (!payment.id) return null;
    const refunds = await ctx.store.find("refunds", { payment_id: payment.id }, { order: "-created_at" });
    return refunds.find(function (row) { return cents === undefined || row.amount_cents === cents; }) || null;
  }

  function giftDetail(rows) {
    return (rows.purchase && rows.purchase.detail) || {};
  }

  function giftTo(rows) {
    const voucher = rows.voucher || {};
    return voucher.recipient || giftDetail(rows).to || contactOf(rows);
  }

  async function giftVouchers(ctx, rows) {
    if (rows.voucher) return [rows.voucher];
    return rows.purchase ? ctx.store.find("vouchers", { purchase_id: rows.purchase.id }) : [];
  }

  async function giftFacts(ctx, template, rows) {
    const vouchers = await giftVouchers(ctx, rows);
    const first = vouchers[0] || {};
    const codes = [];
    for (const voucher of vouchers) codes.push(Object.assign(await voucherCode(ctx, voucher), { name: voucherThing(ctx, voucher), uses: voucher.uses_left }));
    // gift_sent goes to the buyer, who never gets the code of a gift for someone else: only its last four characters,
    // to tell it apart. Their link shows what they may see.
    const buyer = template === "gift_sent";
    const to = giftTo(rows).name || null;
    const paid = template === "gift_delivery" ? [] : await onlineMoney(ctx, rows); // what it cost is not for the person who gets it
    return {
      kind: first.kind || null,
      codes: buyer ? null : codes.map(function (code) { return { shown: code.shown, name: code.name, uses: code.uses }; }),
      money: paid.rows || [], sums: paid.sums || null,
      hint: buyer && codes.length ? codes[0].hint : null,
      from: (giftDetail(rows).from || contactOf(rows)).name || null,
      to: template === "code_ready" && to === contactOf(rows).name ? null : to, // their own card is not "for" them
      message: first.message || giftDetail(rows).message || null,
      shown: buyer ? null : codes.map(function (code) { return code.shown; }).join(", ") || null,
      when: first.deliver_at > ctx.now() ? first.deliver_at : null,
      cents: first.initial_cents || null,
      service: voucherThing(ctx, first),
      expiresAt: first.expires_at || null
    };
  }

  function voucherThing(ctx, voucher) {
    return nameIn({ config: ctx.config }, "services", voucher.service_id) || (voucher.item && (voucher.item.name || nameIn({ config: ctx.config }, "items", voucher.item.id))) || null;
  }

  /* What the buyer paid on the site. Money taken at the counter came with its own slip, perhaps from someone else. */
  async function onlineMoney(ctx, rows) {
    const purchase = rows.purchase;
    if (!purchase || !purchase.quote) return {};
    const payments = await ctx.store.find("payments", { purchase_id: purchase.id });
    if (payments.some(function (row) { return ["cash", "reader"].includes(row.mode); })) return {};
    if (!payments.some(function (row) { return row.status === "succeeded"; }) && !purchase.quote.giftCents) return {};
    return { rows: purchaseMoney(purchase, payments), sums: { paidCents: sumsOf(purchase, payments).paidCents } };
  }

  async function signInFacts(ctx, template, rows) {
    if (template === "sign_in" || !rows.session) return {};
    return { code: (await signInCode(ctx, rows.session)).code };
  }

  /* wait_open, stock_back, come_back, thanks. */
  function invitationFacts(ctx, rows, facts) {
    const wait = rows.wait;
    const lines = (wait && wait.lines) || (rows.booking && lineViews(rows.booking)) || [];
    const when = facts.when || (rows.booking && rows.booking.start_at) || (wait && wait.day) || null;
    return {
      who: rows.booking ? personName(ctx, rows.booking.resource_id) : null,
      service: facts.service ? thingName(ctx, facts.service) : serviceNames(ctx, lines),
      lines: wait ? lines.map(function (line) { return { name: line.name || thingName(ctx, line.id), qty: line.qty }; }).filter(function (line) { return line.name; }) : [],
      partySize: wait && isTable(ctx, lines) ? wait.party_size : null,
      when: timeOf(ctx, lines, when)
    };
  }

  function isTable(ctx, lines) {
    return lines.some(function (line) { return (ctx.config.services || []).some(function (service) { return service.id === line.id && service.mode === "table"; }); });
  }

  function alertFacts(ctx, rows, facts) {
    const booking = rows.booking;
    const subject = booking || rows.order || rows.purchase;
    const quote = (subject && subject.quote) || {};
    return {
      what: facts.what || null,
      when: facts.when || (booking && timeOf(ctx, booking.lines, booking.start_at)) || (rows.order && rows.order.pickup_at) || null,
      who: contactOf(rows).name || null,
      by: booking && booking.status === "cancelled" ? cancelledBy(booking, facts) : null,
      partySize: booking && booking.mode === "table" ? booking.party_size : null,
      lines: subject ? messageLines(subject) : [],
      number: rows.order && !booking ? rows.order.number : null,
      ref: booking ? booking.ref : null,
      cents: (facts.cents === undefined ? quote.totalCents : facts.cents) || null
    };
  }

  /* Only the links that exist: the row is there and the site has a page for it. */
  async function linksFor(ctx, message, rows) {
    const links = {};
    const pages = ctx.config.links || {};
    if (ctx.siteUrl) links.site = pageUrl(ctx, "");
    if (message.template === "owner_alert" && ctx.siteUrl) links.site = pageUrl(ctx, "owner.html");
    if (message.template === "gift_delivery" && pages.gift) {
      // Opens the card itself. The buyer's link to the same page is another one, and never goes to this person.
      const voucher = (await giftVouchers(ctx, rows))[0];
      if (voucher) links.gift = link(ctx, "gift_code", (await voucherCode(ctx, voucher)).code);
    }
    // The shop and the person a gift is for never get the customer's own links.
    if (["owner_alert", "gift_delivery", "staff_code", "email_changed"].includes(message.template)) return links;
    async function add(what, kind, row) {
      if (row && (pages[what] || (what === "wait" && pages.manage))) links[what] = link(ctx, what, kind ? (await token(ctx, kind, row)).token : null);
    }
    await add("manage", "manage", rows.booking);
    await add("order", "order", rows.order);
    if (rows.purchase && rows.purchase.kind === "gift") await add("gift", "purchase", rows.purchase);
    if (rows.purchase && ["code", "pack", "plan"].includes(rows.purchase.kind)) await add("pass", "purchase", rows.purchase);
    if (message.template === "payment_link") await add("pay", "pay", rows.payment);
    await add("wait", "wait", rows.wait);
    if (links.wait) links.manage = links.wait; // leaving the list is all there is to manage
    if (message.template === "sign_in") await add("account", "sign_in", rows.session);
    else await add("account", null, rows.client);
    return links;
  }

  /* ---------- views (API.md section 9, "Views") ----------

     What leaves the core. Every view is a list of names: a field that is not on it stays inside, so a column added to
     a table later is private until someone puts it here. A test fills every column of tables.js with a marker and
     checks the exact names of each view.

     audience: "public" (anyone holding the link), "client" (signed in, their own), "staff".
     A view that an audience may not have at all is null.
     extra:
       config      ctx.config, for the names of people and services
       payments    the payment rows of this booking, order or purchase: gives paid, due and receipts
       code        what voucherCode() gave, only for whoever may see the code
       url         where a photo can be fetched
       text        { subject, text } of a message, from compose(ctx, message, { hidden: true }) */

  const AUDIENCES = ["public", "client", "staff"];

  function audienceOf(audience) {
    if (!AUDIENCES.includes(audience)) throw new Error("CoreOps.view: no audience called " + audience);
    return audience;
  }

  /* names: { nameInView: "column" }. */
  function pick(row, names) {
    const out = {};
    Object.keys(names).forEach(function (name) {
      const value = row[names[name]];
      out[name] = value === undefined ? null : value;
    });
    return out;
  }

  /* The same for plain JSON kept in a column. Only names that are there come along. */
  function pickJson(value, names) {
    if (!isObject(value)) return null;
    const out = {};
    names.forEach(function (name) {
      if (value[name] !== undefined) out[name] = value[name];
    });
    return out;
  }

  function firstName(name) {
    return String(name || "").trim().split(/\s+/)[0] || null;
  }

  function maskEmail(email) {
    const at = String(email || "").lastIndexOf("@");
    return at < 1 ? null : email.slice(0, 1) + "***" + email.slice(at);
  }

  function maskPhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    return digits.length < 4 ? null : "*** " + digits.slice(-2);
  }

  /* Enough for the person to see that it is theirs, too little for anyone else to use. */
  function maskedContact(contact) {
    if (!isObject(contact)) return null;
    return { firstName: firstName(contact.name), email: maskEmail(contact.email), phone: maskPhone(contact.phone) };
  }

  function fullContact(contact) {
    if (!isObject(contact)) return null;
    return { name: contact.name || null, firstName: firstName(contact.name), email: contact.email || null, phone: contact.phone || null };
  }

  function contactFor(audience, contact) {
    return audience === "public" ? maskedContact(contact) : fullContact(contact);
  }

  const LINE_NAMES = ["id", "name", "qty", "unitCents", "totalCents", "minutes", "note"];

  function lineView(line) {
    const out = pickJson(line, LINE_NAMES);
    if (!out) return null;
    // As asked for they are ids, as priced they are { id, name, cents }.
    if (Array.isArray(line.options)) out.options = line.options.map(function (item) { return isObject(item) ? pickJson(item, ["id", "name", "cents"]) : item; });
    if (Array.isArray(line.variants)) out.variants = line.variants.map(function (item) { return pickJson(item, ["id", "choice", "name", "cents"]); });
    else if (isObject(line.variants)) out.variants = Object.assign({}, line.variants);
    return out;
  }

  function lineViews(row) {
    // The quote has the lines with their names and prices as agreed.
    const priced = row.quote && Array.isArray(row.quote.lines) ? row.quote.lines : row.lines;
    return Array.isArray(priced) ? priced.map(lineView).filter(Boolean) : [];
  }

  const QUOTE_NAMES = ["kind", "minutes", "days", "subtotalCents", "discountCents", "discountLabel", "taxCents", "tipCents", "totalCents",
    "giftCents", "creditCents", "dueNowCents", "holdCents", "holdWhen", "holdAt", "dueLaterCents", "balanceAt"];
  const POLICY_NAMES = ["type", "depositCents", "holdCents", "cancelHours", "cancelBy", "lateFeeCents", "noShowFeeCents", "needsCard"];

  function quoteView(quote) {
    const out = pickJson(quote, QUOTE_NAMES);
    if (!out) return null;
    out.discounts = discountsOf(quote);
    out.creditUsed = pickJson(quote.creditUsed, ["serviceId", "count", "source"]);
    out.policy = pickJson(quote.policy, POLICY_NAMES);
    if (out.policy) out.policy.sentences = pickJson(quote.policy.sentences, ["now", "later", "cancel"]);
    return out;
  }

  const ADDRESS_NAMES = ["line1", "line2", "city", "region", "postal", "note"];
  const CAR_NAMES = ["year", "make", "model", "color", "plate", "size", "paintCode"];

  function moneyOf(row, extra) {
    const payments = extra.payments;
    if (!payments || !root.CoreEngine) return { paid: null, due: null };
    const sums = root.CoreEngine.due(row, payments);
    return { paid: sums.paidCents, due: sums.dueCents };
  }

  /* Money that moved, for the customer's own list. An attempt that failed is not a receipt. */
  function receiptsOf(extra) {
    return (extra.payments || []).filter(function (payment) {
      return ["succeeded", "authorized"].includes(payment.status) && payment.mode !== "setup";
    }).map(function (payment) { return paymentView(payment, "client"); });
  }

  function nameIn(extra, listName, id) {
    const all = (extra.config && extra.config[listName]) || [];
    const found = id ? all.find(function (entry) { return entry.id === id; }) : null;
    return found ? found.name || null : null;
  }

  const STAMPS = { sample: "sample", createdAt: "created_at", updatedAt: "updated_at" };

  /* The customer's own page says the terms as they are now. The shop's page shows what was agreed. */
  function sayToday(out, row, more) {
    if (!out.quote || !out.quote.policy || !out.quote.policy.sentences || !["confirmed", "arrived"].includes(row.status)) return;
    out.quote.policy.sentences = root.CoreEngine.termsToday(row, more.payments, more.now, more.config, more.card);
  }

  /* extra: { config, payments, now, card }. now (milliseconds) and card (the row of the card the visit is charged to)
     are for the customer's own pages. */
  function bookingView(row, audience, extra) {
    if (!row) return null;
    const more = extra || {};
    const out = Object.assign(
      pick(row, { ref: "ref", status: "status", mode: "mode", start: "start_at", end: "end_at", resourceId: "resource_id", partySize: "party_size", answers: "answers" }),
      {
        resourceName: nameIn(more, "resources", row.resource_id),
        lines: lineViews(row),
        quote: quoteView(row.quote),
        contact: contactFor(audienceOf(audience), row.contact),
        address: pickJson(row.address, ADDRESS_NAMES),
        vehicle: pickJson(row.vehicle, CAR_NAMES)
      },
      moneyOf(row, more),
      // null without the payments: then nobody knows.
      { fee: more.payments && root.CoreEngine ? root.CoreEngine.feeOutcome(row, more.payments) : null }
    );
    if (audience !== "staff" && more.payments && more.now) sayToday(out, row, more);
    if (audience === "public") return out;
    out.id = row.id; // needed to book the same again
    out.receipts = receiptsOf(more);
    if (audience === "client") return out;
    return Object.assign(out, pick(row, {
      clientId: "client_id", vehicleId: "vehicle_id", cardId: "card_id", zone: "zone", note: "note", source: "source", extras: "extras",
      visitNotes: "visit_notes", visitData: "visit_data", holdUntil: "hold_until", agreedAt: "agreed_at", holdAt: "hold_at", balanceAt: "balance_at",
      cancelledAt: "cancelled_at", cancelReason: "cancel_reason", cancelledBy: "cancelled_by", feeDone: "fee_done", moves: "moves", repeatOf: "repeat_of"
    }), pick(row, STAMPS));
  }

  function orderView(row, audience, extra) {
    if (!row) return null;
    const more = extra || {};
    const out = Object.assign(
      pick(row, { number: "number", status: "status", pickupAt: "pickup_at", readyAt: "ready_at", asap: "asap", note: "note" }),
      { lines: lineViews(row), quote: quoteView(row.quote), contact: contactFor(audienceOf(audience), row.contact) },
      moneyOf(row, more)
    );
    if (audience === "public") return out;
    out.id = row.id;
    out.day = row.day;
    out.receipts = receiptsOf(more);
    if (audience === "client") return out;
    return Object.assign(out, pick(row, {
      clientId: "client_id", source: "source", holdUntil: "hold_until", startedAt: "started_at", doneAt: "done_at",
      cancelledAt: "cancelled_at", cancelReason: "cancel_reason"
    }), pick(row, STAMPS));
  }

  /* What was bought, as the buyer filled it in. */
  function purchaseDetail(detail, audience) {
    const out = pickJson(detail, ["amountCents", "serviceId", "packId", "planId", "design", "deliverAt", "message"]);
    if (!out) return null;
    if (Array.isArray(detail.lines)) out.lines = detail.lines.map(lineView).filter(Boolean);
    ["to", "from"].forEach(function (side) {
      const person = detail[side];
      if (!isObject(person)) return;
      out[side] = { name: person.name || null, email: audience === "public" ? maskEmail(person.email) : person.email || null };
    });
    return out;
  }

  function purchaseView(row, audience, extra) {
    if (!row) return null;
    const more = extra || {};
    const out = Object.assign(
      pick(row, { kind: "kind", status: "status" }),
      { detail: purchaseDetail(row.detail, audienceOf(audience)), quote: quoteView(row.quote), contact: contactFor(audience, row.contact) },
      moneyOf(row, more)
    );
    if (audience === "public") return out;
    out.id = row.id;
    out.receipts = receiptsOf(more);
    out.createdAt = row.created_at;
    if (audience === "client") return out;
    return Object.assign(out, pick(row, { clientId: "client_id", holdUntil: "hold_until" }), pick(row, STAMPS));
  }

  function paymentView(row, audience) {
    if (!row) return null;
    audienceOf(audience);
    const out = pick(row, {
      id: "id", kind: "kind", mode: "mode", status: "status", amountCents: "amount_cents", tipCents: "tip_cents", refundedCents: "refunded_cents",
      currency: "currency", dueAt: "due_at", settledAt: "settled_at"
    });
    out.card = row.card_last4 ? { brand: row.card_brand || null, last4: row.card_last4 } : null;
    if (audience === "public") return out;
    Object.assign(out, pick(row, { waived: "waived", createdAt: "created_at" }));
    if (audience === "client") return out;
    return Object.assign(out, pick(row, {
      clientId: "client_id", bookingId: "booking_id", orderId: "order_id", purchaseId: "purchase_id", voucherId: "voucher_id", cardId: "card_id",
      capturedCents: "captured_cents", lapsesAt: "lapses_at", failureCode: "failure_code", failureMessage: "failure_message", tries: "tries",
      disputed: "disputed", offSession: "off_session", byStaff: "by_staff"
    }), pick(row, STAMPS));
  }

  /* Someone who is not signed in never learns what the client book says, so there is no public view of a client. */
  function clientView(row, audience) {
    if (!row || audienceOf(audience) === "public") return null;
    const out = pick(row, { name: "name", email: "email", phone: "phone", marketingOk: "marketing_ok" });
    out.firstName = firstName(row.name);
    out.address = pickJson(row.address, ADDRESS_NAMES);
    out.prefs = row.prefs || null;
    if (audience === "client") return out;
    return Object.assign(out, pick(row, {
      id: "id", summary: "summary", tags: "tags", marketingAt: "marketing_at", marketingSource: "marketing_source",
      lastVisitAt: "last_visit_at", provisional: "provisional"
    }), pick(row, STAMPS));
  }

  /* What a gift card is worth, and whether it was used, is for whoever holds the code. Without extra.code the public
     view has only the hint. */
  function voucherView(row, audience, extra) {
    if (!row) return null;
    const more = extra || {};
    const code = more.code || null;
    const out = pick(row, { kind: "kind", hint: "code_hint", status: "status", serviceId: "service_id", usesLeft: "uses_left", expiresAt: "expires_at" });
    out.serviceName = nameIn(more, "services", row.service_id);
    out.item = lineView(row.item);
    out.code = code ? code.code : null;
    out.shown = code ? code.shown : null;
    out.balanceCents = code || audienceOf(audience) !== "public" ? row.balance_cents : null;
    if (audience === "public") return code ? out : Object.assign(out, { status: null, usesLeft: null });
    Object.assign(out, pick(row, { id: "id", initialCents: "initial_cents", perDay: "per_day", design: "design", lastUsedAt: "last_used_at", createdAt: "created_at" }));
    if (audience === "client") return out;
    out.recipient = pickJson(row.recipient, ["name", "email"]);
    return Object.assign(out, pick(row, {
      clientId: "client_id", purchaseId: "purchase_id", membershipId: "membership_id", message: "message", deliverAt: "deliver_at", deliveredAt: "delivered_at"
    }), pick(row, STAMPS));
  }

  /* Never the provider's id: with it and the shop's key a card can be charged. */
  function cardView(row, audience) {
    if (!row) return null;
    const out = pick(row, { brand: "brand", last4: "last4" });
    if (audienceOf(audience) === "public") return out;
    Object.assign(out, pick(row, { id: "id", expMonth: "exp_month", expYear: "exp_year", isDefault: "is_default" }));
    if (audience === "client") return out;
    return Object.assign(out, pick(row, { clientId: "client_id", createdAt: "created_at" }));
  }

  /* A photo is for the staff until it is shared with its client or with everyone. The path in storage is never shown. */
  function photoView(row, audience, extra) {
    if (!row) return null;
    if (audienceOf(audience) === "public" && row.public !== true) return null;
    if (audience === "client" && row.to_client !== true) return null;
    const out = Object.assign({ url: (extra && extra.url) || null }, pick(row, { kind: "kind", width: "width", height: "height" }));
    out.caption = (audience === "public" ? row.public_caption : row.caption) || null;
    if (audience === "public") return out;
    Object.assign(out, pick(row, { id: "id", bookingId: "booking_id", createdAt: "created_at" }));
    if (audience === "client") return out;
    return Object.assign(out, pick(row, {
      clientId: "client_id", vehicleId: "vehicle_id", toClient: "to_client", public: "public", publicCaption: "public_caption", consent: "consent", byStaff: "by_staff"
    }));
  }

  /* What was sent is for the console only, with the recipient masked. */
  function messageView(row, audience, extra) {
    if (!row || audienceOf(audience) !== "staff") return null;
    const shown = (extra && extra.text) || {};
    return Object.assign(pick(row, {
      id: "id", channel: "channel", template: "template", status: "status", error: "error", tries: "tries", sendAfter: "send_after", sentAt: "sent_at",
      bookingId: "booking_id", orderId: "order_id", purchaseId: "purchase_id", paymentId: "payment_id", clientId: "client_id", sample: "sample", createdAt: "created_at"
    }), {
      to: row.channel === "sms" ? maskPhone(row.to_phone) : maskEmail(row.to_email) || maskPhone(row.to_phone),
      subject: shown.subject || null,
      text: shown.text || null
    });
  }

  function vehicleView(row, audience) {
    if (!row) return null;
    const out = pick(row, { year: "year", make: "make", model: "model", color: "color", plate: "plate", size: "size", paintCode: "paint_code" });
    if (audienceOf(audience) === "public") return out;
    out.id = row.id;
    if (audience === "client") return out;
    return Object.assign(out, pick(row, { clientId: "client_id", note: "note", data: "data", createdAt: "created_at" }));
  }

  /* A place on the waiting list, as its link shows it. */
  function waitView(row, audience, extra) {
    if (!row) return null;
    const out = Object.assign(
      pick(row, { status: "status", date: "day", resourceId: "resource_id", partySize: "party_size", toldAt: "told_at" }),
      {
        resourceName: nameIn(extra || {}, "resources", row.resource_id),
        lines: (row.lines || []).map(lineView).filter(Boolean),
        contact: contactFor(audienceOf(audience), row.contact)
      }
    );
    if (audience === "public") return out;
    out.id = row.id;
    if (audience === "client") return out;
    return Object.assign(out, pick(row, { clientId: "client_id", zone: "zone" }), pick(row, STAMPS));
  }

  /* Someone on the staff, for the console. */
  function staffView(row, audience) {
    if (!row || audienceOf(audience) !== "staff") return null;
    return Object.assign(pick(row, { id: "id", name: "name", email: "email", role: "role", resourceId: "resource_id", active: "active" }), { firstName: firstName(row.name) });
  }

  /* ---------- the public face ---------- */

  Object.assign(CoreOps, {
    register: register, call: call, list: list, valid: valid, onAnswer: onAnswer,
    context: context, ok: ok, fail: fail, stop: stop,
    token: token, byToken: byToken, voucherCode: voucherCode, signInCode: signInCode, link: link,
    signIn: signIn, whoIs: whoIs, signOut: signOut,
    client: client, settled: settled, say: say, compose: compose,
    audit: audit, state: state, idem: idem, ipHash: ipHash,
    onPaid: addHook("paid"), onFailed: addHook("failed"), onExpired: addHook("expired"), onRefunded: addHook("refunded"),
    hooks: hooks, onSweep: onSweep, sweepSteps: sweepSteps, giveUp: giveUp,
    phoneDigits: phoneDigits, maskEmail: maskEmail, maskPhone: maskPhone,
    // For ops.test.mjs only.
    inside: { cutIp: cutIp, luhn: luhn, drawLetters: drawLetters, limits: LIMITS }
  });

  CoreOps.view = {
    booking: bookingView, order: orderView, purchase: purchaseView, payment: paymentView, client: clientView, voucher: voucherView,
    card: cardView, photo: photoView, message: messageView, vehicle: vehicleView, wait: waitView, staff: staffView, quote: quoteView
  };

  root.CoreOps = CoreOps;
})(typeof globalThis !== "undefined" ? globalThis : this);
