/* Lumevina Studio sign-in (Dec 1 2026): how Evelyn gets into her dashboard and checkout screen.
 *
 * Before: one shared "studio key", pasted once per device and kept in the browser.
 * Now, once the server has STUDIO_SIGNIN_EMAILS set (server/functions/_shared/studio.ts), a real sign-in:
 *   1. a 6-digit code emailed to her (Supabase Auth's email code), then
 *   2. a 6-digit code from an authenticator app (the iPhone's Passwords app works). The first time she sets it
 *      up by scanning a square; after that she only types the code.
 * Someone who only reaches her inbox gets as far as step 2 and no further: the server refuses a session that
 * hasn't passed it. Her phone stays signed in; "Sign out my other devices" (Settings → Lumevina Studio) cuts a
 * lost one off.
 *
 * No library: the same plain calls to Supabase Auth that js/account.js makes for clients.
 *
 * How it plugs in (nothing else had to change):
 *   - Every studio module reads the "studio key" from localStorage "lumevina_studio_key" and sends it as the
 *     x-studio-key header. While she is signed in that slot holds her session's access token instead, so they
 *     all keep working as they are. The token lasts about an hour; this file refreshes it, and a small wrapper
 *     around fetch (only for requests to our own functions that carry x-studio-key) makes sure the token sent is
 *     fresh, refreshing and retrying once if the server says it ran out.
 *   - Which door to show (this sign-in, or the old key box) comes from the server: studio → auth_mode. With no
 *     Supabase connected (the preview) none of this runs.
 *   - window.LumevinaOwner: { mode: "demo" | "checking" | "owner" | "key", signedIn(), email(), signOut(),
 *     signOutOthers() }.
 */
(function () {
  "use strict";

  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var BASE = /^https:\/\//.test(SHOP.supabase || "") && SHOP.key ? SHOP.supabase.replace(/\/$/, "") : "";
  var api = window.LumevinaOwner = {
    mode: BASE ? "checking" : "demo",
    signedIn: function () { return false; },
    email: function () { return ""; },
    signOut: function () {},
    signOutOthers: function () { return Promise.resolve(false); }
  };
  if (!BASE) return;                 /* the preview: nothing is connected, so nothing to sign in to */

  var AUTH = BASE + "/auth/v1", FN = BASE + "/functions/v1/";
  var STORE = "lumevina_owner_auth";   /* { access, refresh, expiresAt, email } */
  var SLOT = "lumevina_studio_key";    /* what every studio module reads */
  var realFetch = window.fetch.bind(window);
  var cur = null;                      /* the sign-in on this device */
  var refreshTimer = null, refreshing = null;

  /* ── small helpers ── */
  var lread = function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  var lwrite = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  var lclear = function (k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var claimsOf = function (token) {
    try {
      var p = String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(p + "===".slice((p.length + 3) % 4)), function (c) {
        return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2); }).join("")));
    } catch (e) { return null; }
  };
  var looksLikeToken = function (v) { return /^[\w-]+\.[\w-]+\.[\w-]+$/.test(v || ""); };

  var authCall = function (path, body, token, method) {
    var headers = { apikey: SHOP.key, "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    return realFetch(AUTH + path, { method: method || (body ? "POST" : "GET"), headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        if (r.status === 204) return {};
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; throw j; } return j; });
      });
  };
  var offline = function (err) { return err instanceof TypeError || (err && err.name === "TypeError"); };
  var errCode = function (err) { return String((err && (err.error_code || err.code)) || "") + " " + String((err && (err.msg || err.message || err.error_description)) || ""); };

  /* ── the sign-in kept on this device ── */
  var readSession = function () {
    try {
      var s = JSON.parse(lread(STORE));
      return s && looksLikeToken(s.access) && s.refresh ? s : null;
    } catch (e) { return null; }
  };
  var keep = function (s) {
    cur = s;
    if (s) { lwrite(STORE, JSON.stringify(s)); lwrite(SLOT, s.access); }
    else { lclear(STORE); }
  };
  var takeSession = function (j) {
    var email = (j.user && j.user.email) || (cur && cur.email) || "";
    keep({ access: j.access_token, refresh: j.refresh_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000, email: String(email).toLowerCase() });
    scheduleRefresh();
    return cur;
  };
  var aal2 = function () { var c = cur && claimsOf(cur.access); return !!(c && c.aal === "aal2"); };
  var endSession = function (message) {
    var wasIn = !!cur, email = cur && cur.email;
    if (cur && lread(SLOT) === cur.access) lclear(SLOT);
    keep(null);
    clearTimeout(refreshTimer);
    api.signedIn = function () { return false; };
    if (wasIn || message) showEmail(message || "", email || "");
  };

  var scheduleRefresh = function () {
    clearTimeout(refreshTimer);
    if (cur) refreshTimer = setTimeout(function () { refresh(); }, Math.max(5000, cur.expiresAt - Date.now() - 120000));
  };
  /* Supabase swaps the refresh token for a new one each time and signs the session out if an old one is used
     again, so two tabs refreshing at once could end her session. The tabs take turns (Web Locks) and a tab that
     finds a newer sign-in in storage uses that instead of refreshing. */
  var adoptStored = function () {
    var s = readSession();
    if (s && cur && s.refresh !== cur.refresh && s.expiresAt >= cur.expiresAt) { cur = s; return true; }
    return false;
  };
  /* one refresh at a time; offline or a server hiccup keeps the sign-in and tries again later; refused ends it.
     force: the server just refused this pass, so refresh even if it looks fresh. */
  var refresh = function (force) {
    if (!cur || !cur.refresh) return Promise.resolve(false);
    if (refreshing) return refreshing;
    var run = function () {
      var adopted = adoptStored();
      var left = cur.expiresAt - Date.now();
      if (adopted && left > 60000) return Promise.resolve(true);             /* another tab got there first */
      if (!force && left > 120000) return Promise.resolve(true);
      return authCall("/token?grant_type=refresh_token", { refresh_token: cur.refresh }).then(function (j) {
        takeSession(j);
        return true;
      }, function (err) {
        if (offline(err) || !err || !err.status || err.status >= 500) { clearTimeout(refreshTimer); refreshTimer = setTimeout(function () { refresh(); }, 60000); return false; }
        endSession("Your session ended. Sign in again.");
        return false;
      });
    };
    var turn = navigator.locks && navigator.locks.request ? navigator.locks.request("lumevina-owner-refresh", run) : run();
    refreshing = Promise.resolve(turn).then(function (ok) { refreshing = null; return ok; }, function () { refreshing = null; return false; });
    return refreshing;
  };
  var fresh = function () { return cur && cur.expiresAt - Date.now() < 90000 ? refresh() : Promise.resolve(true); };
  /* another tab signed in, refreshed or signed out */
  window.addEventListener("storage", function (e) {
    if (e.key !== STORE) return;
    if (!e.newValue) {
      if (cur) { if (lread(SLOT) === cur.access) lclear(SLOT); clearTimeout(refreshTimer); var was = cur.email; cur = null; showEmail("Signed out in another tab.", was); }
      return;
    }
    var s = readSession();
    if (s && cur && s.refresh !== cur.refresh && s.expiresAt >= cur.expiresAt) { cur = s; scheduleRefresh(); }
  });

  /* ── fetch: the pass sent to our own functions is always the current one ── */
  var hasKey = function (init) {
    var h = init && init.headers;
    if (!h) return false;
    if (typeof Headers !== "undefined" && h instanceof Headers) return h.has("x-studio-key");
    if (Array.isArray(h)) return h.some(function (p) { return String(p[0]).toLowerCase() === "x-studio-key"; });
    return Object.keys(h).some(function (k) { return k.toLowerCase() === "x-studio-key"; });
  };
  var withPass = function (init) {
    var h = {}, src = (init && init.headers) || {};
    if (typeof Headers !== "undefined" && src instanceof Headers) src.forEach(function (v, k) { h[k] = v; });
    else if (Array.isArray(src)) src.forEach(function (p) { h[p[0]] = p[1]; });
    else Object.keys(src).forEach(function (k) { h[k] = src[k]; });
    Object.keys(h).forEach(function (k) { if (k.toLowerCase() === "x-studio-key") delete h[k]; });
    h["x-studio-key"] = cur.access;
    return Object.assign({}, init, { headers: h });
  };
  /* the server said no: refresh once if the pass just ran out; show the right screen if it's something else */
  var recover = function (why) {
    if (lock) return Promise.resolve(false);          /* a sign-in screen is already up */
    if (why === "second_step") { showChallenge(""); return Promise.resolve(false); }
    if (why === "not_owner") { showNotOwner(); return Promise.resolve(false); }
    if (why === "extra_factor" || why === "factor_check") { showFrozen(why); return Promise.resolve(false); }
    return refresh(true);
  };
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    if (!cur || url.indexOf(FN) !== 0 || !hasKey(init)) return realFetch(input, init);
    return fresh().then(function () {
      if (!cur) return realFetch(input, init);
      return realFetch(input, withPass(init)).then(function (res) {
        if (res.status !== 401 && res.status !== 403) return res;
        return res.clone().json().catch(function () { return {}; }).then(function (j) {
          if (!j || j.reason !== "studio_key") return res;
          return recover(j.why).then(function (again) { return again && cur ? realFetch(input, withPass(init)) : res; });
        });
      });
    });
  };
  document.addEventListener("visibilitychange", function () { if (!document.hidden && cur) fresh(); });
  window.addEventListener("online", function () { if (cur) fresh(); });
  window.addEventListener("pageshow", function () { if (cur) fresh(); });
  /* a module that clears the slot after a refusal gets it back at once */
  setInterval(function () { if (cur && lread(SLOT) !== cur.access) lwrite(SLOT, cur.access); }, 2000);

  /* ── the screen ── */
  var STYLE =
    ".so-lock{position:fixed;inset:0;z-index:2147483000;overflow:auto;background:var(--ground,#F6F4EF);color:var(--ink,#171717);display:flex;align-items:flex-start;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 2.5rem) 1rem 2.5rem;font-family:inherit;-webkit-font-smoothing:antialiased}" +
    ".so-card{width:100%;max-width:26rem;background:var(--card,#fff);border:1px solid var(--edge,rgba(64, 61, 57,.14));border-radius:18px;padding:1.75rem 1.5rem 1.5rem;box-shadow:0 18px 50px rgba(64, 61, 57,.10)}" +
    ".so-kicker{font-size:.72rem;letter-spacing:.2em;text-transform:uppercase;font-weight:500;color:var(--ink-45,#6B625A);margin:0 0 .5rem}" +
    ".so-card h1{font-size:1.55rem;font-weight:650;letter-spacing:-.025em;line-height:1.15;margin:0 0 .6rem;color:var(--ink,#171717)}" +
    ".so-lede{font-size:.98rem;line-height:1.5;color:var(--ink-70,rgba(23, 23, 23,.78));margin:0 0 1.1rem}" +
    ".so-form{display:grid;gap:.85rem}" +
    ".so-field{display:grid;gap:.35rem;font-size:.86rem;color:var(--ink-60,rgba(23, 23, 23,.64))}" +
    ".so-field input{font:inherit;font-size:1.1rem;color:var(--ink,#171717);background:#fff;border:1px solid var(--ink-25,#D8D4CD);border-radius:12px;padding:.8rem .9rem;width:100%}" +
    ".so-field input:focus-visible{outline:2px solid var(--ink,#171717);outline-offset:2px}" +
    ".so-code{text-align:center;letter-spacing:.35em;font-variant-numeric:tabular-nums;font-size:1.5rem!important}" +
    ".so-go{font:inherit;font-size:1rem;font-weight:500;color:#FBFAF7;background:var(--plum,#171717);border:0;border-radius:999px;padding:.85rem 1.2rem;cursor:pointer;width:100%}" +
    ".so-go[disabled]{opacity:.55;cursor:default}" +
    ".so-go:focus-visible,.so-link:focus-visible{outline:2px solid var(--ink,#171717);outline-offset:3px}" +
    ".so-links{display:flex;flex-wrap:wrap;gap:.4rem 1.1rem;margin-top:.2rem}" +
    ".so-link{font:inherit;font-size:.88rem;color:var(--ink-60,rgba(23, 23, 23,.64));background:none;border:0;padding:.2rem 0;cursor:pointer;text-decoration:underline;text-underline-offset:3px}" +
    ".so-status{min-height:1.3em;margin:.2rem 0 0;font-size:.9rem;color:var(--bad,#A4432F)}" +
    ".so-status.is-ok{color:var(--good,#4E6A45)}.so-status.is-info{color:var(--ink-70,rgba(23, 23, 23,.78))}" +
    ".so-qr{display:block;width:12rem;height:12rem;margin:.2rem auto .6rem;background:#fff;border:1px solid var(--edge,rgba(64, 61, 57,.14));border-radius:12px;padding:.5rem}" +
    ".so-key{display:flex;gap:.5rem;align-items:center;justify-content:space-between;background:var(--panel,#FBFAF7);border:1px solid var(--edge,rgba(64, 61, 57,.14));border-radius:12px;padding:.55rem .7rem;margin:0 0 .7rem}" +
    ".so-key code{font:600 .95rem/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;word-break:break-all;user-select:all}" +
    ".so-copy{font:inherit;font-size:.82rem;color:var(--ink,#171717);background:#fff;border:1px solid var(--ink-25,#D8D4CD);border-radius:999px;padding:.3rem .8rem;cursor:pointer;flex:none}" +
    ".so-note{font-size:.84rem;line-height:1.45;color:var(--ink-60,rgba(23, 23, 23,.64));margin:0 0 .9rem}" +
    ".so-acct{display:grid;gap:.6rem;margin:.5rem 0 1rem}.so-acct b{font-weight:600}" +
    "@media (prefers-reduced-motion:no-preference){.so-card{animation:so-in .22s ease-out both}@keyframes so-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}}";

  var lock = null, card = null, inerted = [], watcher = null;
  var addStyle = function () {
    if (document.getElementById("so-style")) return;
    var s = el("style"); s.id = "so-style"; s.textContent = STYLE; document.head.appendChild(s);
  };
  var ensureLock = function () {
    if (lock) return;
    addStyle();
    lock = el("div", "so-lock");
    lock.setAttribute("role", "dialog"); lock.setAttribute("aria-modal", "true"); lock.setAttribute("aria-labelledby", "so-title");
    card = el("div", "so-card");
    lock.appendChild(card);
    document.body.appendChild(lock);
    /* everything behind the screen is out of reach, for the keyboard and screen readers too, including
       anything the page adds while it is up */
    inerted = [];
    var shut = function () {
      Array.prototype.forEach.call(document.body.children, function (c) {
        if (c !== lock && c.tagName !== "SCRIPT" && c.tagName !== "STYLE" && !c.inert) { c.inert = true; inerted.push(c); }
      });
    };
    shut();
    if (window.MutationObserver) { watcher = new MutationObserver(shut); watcher.observe(document.body, { childList: true }); }
  };
  var unlock = function () {
    if (!lock) return;
    if (watcher) { watcher.disconnect(); watcher = null; }
    lock.parentNode.removeChild(lock);
    inerted.forEach(function (c) { c.inert = false; });
    lock = card = null; inerted = [];
  };

  /* one screen: a heading, a line of words, then the pieces */
  var screen = function (title, lede) {
    ensureLock();
    while (card.firstChild) card.removeChild(card.firstChild);
    card.appendChild(el("p", "so-kicker", "Lumevina Studio"));
    var h = el("h1", "", title); h.id = "so-title"; card.appendChild(h);
    if (lede) card.appendChild(el("p", "so-lede", lede));
    return card;
  };
  /* a form with one input, a button and a status line */
  var oneField = function (opts) {
    var form = el("form", "so-form");
    form.setAttribute("novalidate", "");
    var label = el("label", "so-field", opts.label);
    var input = el("input", opts.code ? "so-code" : "");
    input.type = opts.type || "text"; input.name = opts.name; input.required = true;
    input.autocomplete = opts.autocomplete || "off";
    if (opts.code) { input.inputMode = "numeric"; input.setAttribute("pattern", "[0-9]*"); input.maxLength = 10; input.placeholder = "••••••"; }
    if (opts.email) { input.inputMode = "email"; input.autocapitalize = "none"; input.spellcheck = false; }
    if (opts.value) input.value = opts.value;
    label.appendChild(input);
    var go = el("button", "so-go", opts.button); go.type = "submit";
    var status = el("p", "so-status"); status.setAttribute("role", "alert");
    form.appendChild(label); form.appendChild(go); form.appendChild(status);
    var busy = function (on, text) { go.disabled = on; if (text) go.textContent = text; };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      status.className = "so-status"; status.textContent = "";
      var v = input.value.trim();
      if (opts.code) v = v.replace(/\s+/g, "");
      busy(true, opts.busy || "One moment…");
      Promise.resolve(opts.onSubmit(v)).then(function () { /* the next screen replaces this one */ }, function (msg) {
        status.textContent = msg || "That didn't work. Try again.";
        busy(false, opts.button);
        input.focus(); input.select();
      });
    });
    return { form: form, input: input, status: status, go: go };
  };
  var link = function (text, onClick) { var b = el("button", "so-link", text); b.type = "button"; b.addEventListener("click", onClick); return b; };

  var friendly = function (err, mapping) {
    if (offline(err)) return "Can't reach the studio. Check your connection and try again.";
    var s = errCode(err).toLowerCase();
    for (var i = 0; i < mapping.length; i++) if (s.indexOf(mapping[i][0]) !== -1) return mapping[i][1];
    return mapping[mapping.length - 1][1];
  };

  /* 1. the email */
  var showEmail = function (note, prefill) {
    var c = screen("Sign in", "Studio is private. We'll email you a 6-digit code, then you'll enter a code from your authenticator app.");
    var f = oneField({
      label: "Your email", name: "email", type: "email", email: true, autocomplete: "email", button: "Email me a code", busy: "Sending…", value: prefill || "",
      onSubmit: function (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.reject("Enter the email you use for Studio.");
        return authCall("/otp", { email: email, create_user: false }).then(function () { showCode(email); }, function (err) {
          return Promise.reject(friendly(err, [
            ["rate", "Too many codes just now. Wait a minute, then try again."],
            ["over_", "Too many codes just now. Wait a minute, then try again."],
            ["signup", "That email isn't set up for Studio. Use the email Ruben added."],
            ["not allowed", "That email isn't set up for Studio. Use the email Ruben added."],
            ["otp_disabled", "That email isn't set up for Studio. Use the email Ruben added."],
            ["", "Couldn't send the code. Check the address and try again in a minute."]
          ]));
        });
      }
    });
    c.appendChild(f.form);
    if (note) { f.status.className = "so-status is-info"; f.status.textContent = note; }
    f.input.focus();
  };

  /* 2. the code from the email */
  var showCode = function (email) {
    var c = screen("Check your email", "We sent a 6-digit code to " + email + ". It can take a minute to arrive.");
    var f = oneField({
      label: "Code from the email", name: "code", code: true, autocomplete: "one-time-code", button: "Continue", busy: "Checking…",
      onSubmit: function (code) {
        if (!/^\d{6,10}$/.test(code)) return Promise.reject("Enter the 6-digit code from the email.");
        return authCall("/verify", { type: "email", email: email, token: code }).then(function (j) { takeSession(j); return afterEmail(); }, function (err) {
          return Promise.reject(friendly(err, [["", "That code didn't work. It may have expired: send a new one."]]));
        });
      }
    });
    c.appendChild(f.form);
    var links = el("div", "so-links");
    links.appendChild(link("Send a new code", function () { f.status.className = "so-status"; authCall("/otp", { email: email, create_user: false }).then(function () { f.status.className = "so-status is-ok"; f.status.textContent = "A new code is on its way."; }, function (err) { f.status.textContent = friendly(err, [["rate", "Wait a minute before asking again."], ["over_", "Wait a minute before asking again."], ["", "Couldn't send a new code."]]); }); }));
    links.appendChild(link("Use a different email", function () { showEmail("", email); }));
    c.appendChild(links);
    f.input.focus();
  };

  /* after the emailed code: has she set up the authenticator yet? */
  var verifiedFactor = function () {
    return authCall("/user", null, cur.access).then(function (u) {
      var all = u.factors || [];
      var ok = all.filter(function (x) { return x.factor_type === "totp" && x.status === "verified"; });
      return { ok: ok[0] || null, loose: all.filter(function (x) { return x.factor_type === "totp" && x.status !== "verified"; }) };
    });
  };
  var afterEmail = function () {
    return verifiedFactor().then(function (f) { if (f.ok) showChallenge(f.ok.id); else showEnroll(); }, function (err) {
      return Promise.reject(friendly(err, [["", "Signed in by email, but couldn't check the second step. Try again."]]));
    });
  };

  /* 3a. the second step, the first time: a square to scan */
  var showEnroll = function () {
    var c = screen("Set up your authenticator", "This is the second lock, and you only do it once. Open an authenticator app (on iPhone, the built-in Passwords app works) and add a new code with the square below or the setup key.");
    c.appendChild(el("p", "so-note", "Getting your setup square…"));
    /* clear any half-finished setups, then start a fresh one */
    verifiedFactor().then(function (f) {
      if (f.ok) { showChallenge(f.ok.id); return null; }
      return Promise.all(f.loose.map(function (x) { return authCall("/factors/" + x.id, null, cur.access, "DELETE").catch(function () { return null; }); })).then(function () {
        return authCall("/factors", { factor_type: "totp", issuer: "Lumevina Studio", friendly_name: "Lumevina Studio " + new Date().toISOString().slice(0, 16) + " " + Math.random().toString(36).slice(2, 5) }, cur.access);
      });
    }).then(function (made) {
      if (!made) return;
      var c2 = screen("Set up your authenticator", "This is the second lock, and you only do it once. Open an authenticator app (on iPhone, the built-in Passwords app works) and add a new code with the square below or the setup key.");
      var qr = el("img", "so-qr"); qr.alt = "Square to scan with your authenticator app"; var raw = (made.totp && made.totp.qr_code) || "";
      /* Supabase's API sends the square as plain SVG (its JS library adds the data: prefix; we call the API directly) */
      qr.src = !raw ? "" : /^data:/.test(raw) ? raw : "data:image/svg+xml;charset=utf-8," + encodeURIComponent(raw);
      c2.appendChild(qr);
      var key = el("div", "so-key"); key.appendChild(el("code", "", (made.totp && made.totp.secret) || ""));
      var copy = el("button", "so-copy", "Copy"); copy.type = "button";
      copy.addEventListener("click", function () {
        var secret = (made.totp && made.totp.secret) || "";
        var done = function () { copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy"; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(secret).then(done, function () {});
      });
      key.appendChild(copy);
      c2.appendChild(key);
      c2.appendChild(el("p", "so-note", "On a computer, scan the square with your phone. On the same phone you're signing in on, tap Copy and paste the setup key into your authenticator app instead."));
      c2.appendChild(el("p", "so-note", "Also save the setup key somewhere safe, like a password manager. It is how you get back in if you lose this phone."));
      var f = oneField({
        label: "Code from the app", name: "totp", code: true, autocomplete: "one-time-code", button: "Finish setup", busy: "Checking…",
        onSubmit: function (code) {
          if (!/^\d{6}$/.test(code)) return Promise.reject("Enter the 6-digit code your app shows.");
          return proveSecondStep(made.id, code).then(finish, function (err) {
            return Promise.reject(friendly(err, [["", "That code isn't right. Wait for the app to show a new one, then try again."]]));
          });
        }
      });
      c2.appendChild(f.form);
      c2.appendChild(link("Start over", function () { endSession("Signed out. Sign in again to start over."); }));
      f.input.focus();
    }).catch(function (err) {
      var c3 = screen("Set up your authenticator", "");
      c3.appendChild(el("p", "so-status", friendly(err, [["aal2", "The second step is already set up for this account. Ask Ruben to reset it."], ["", "Couldn't start the setup. Try again in a moment."]])));
      c3.appendChild(link("Try again", showEnroll));
    });
  };

  /* 3b. the second step, every time after: just the code */
  var showChallenge = function (factorId) {
    var c = screen("One more step", "Enter the 6-digit code from your authenticator app.");
    var f = oneField({
      label: "Code from the app", name: "totp", code: true, autocomplete: "one-time-code", button: "Sign in", busy: "Checking…",
      onSubmit: function (code) {
        if (!/^\d{6}$/.test(code)) return Promise.reject("Enter the 6-digit code your app shows.");
        var id = factorId ? Promise.resolve(factorId) : verifiedFactor().then(function (v) { if (!v.ok) { showEnroll(); throw ""; } return v.ok.id; });
        return id.then(function (fid) { return proveSecondStep(fid, code); }).then(finish, function (err) {
          if (err === "") return Promise.reject("");
          return Promise.reject(friendly(err, [["", "That code isn't right. Wait for the app to show a new one, then try again."]]));
        });
      }
    });
    c.appendChild(f.form);
    var links = el("div", "so-links");
    links.appendChild(link("Use a different email", function () { endSession("Signed out."); }));
    c.appendChild(links);
    f.input.focus();
  };
  var proveSecondStep = function (factorId, code) {
    return authCall("/factors/" + factorId + "/challenge", {}, cur.access).then(function (ch) {
      return authCall("/factors/" + factorId + "/verify", { challenge_id: ch.id, code: code }, cur.access);
    }).then(function (j) { takeSession(j); });
  };

  /* signed in, both steps */
  var finish = function () {
    if (!aal2()) return Promise.reject("Signed in, but the second step didn't register. Try again.");
    var wasLocked = !!lock;
    ready();
    if (wasLocked) { location.reload(); }   /* the studio modules start again with her pass in place */
    return Promise.resolve();
  };

  /* the server found a second authenticator on the account that wasn't set up here: it shuts the door on everyone */
  var showFrozen = function (why) {
    var c = screen("Studio is locked", why === "extra_factor"
      ? "A second authenticator has been added to this account. If that wasn't you, someone else may have reached your email. Ask Ruben to check the account before Studio is opened again."
      : "Studio couldn't check the account's authenticator. Ask Ruben to look at the setup.");
    c.appendChild(link("Sign out", function () { signOut(); }));
  };
  var showNotOwner = function () {
    var c = screen("This account can't open Studio", "You're signed in as " + ((cur && cur.email) || "someone else") + ", which isn't one of the studio's emails.");
    c.appendChild(link("Sign out and use a different email", function () { signOut(); }));
  };

  /* ── the Studio card in the dashboard's Settings ── */
  var enhanceCard = function () {
    var input = document.getElementById("st-key");
    if (!input || document.getElementById("so-account")) return;
    addStyle();
    var row = input.closest(".st-row");
    if (row) { row.hidden = true; row.style.display = "none"; }   /* the page's own CSS gives .st-row a display that beats [hidden] */
    var steps = document.getElementById("st-steps");
    if (steps && steps.children[2]) steps.children[2].textContent = "Tap Turn on notifications below and allow them.";
    var box = el("div", "so-acct"); box.id = "so-account";
    var line = el("p", "st-status"); line.appendChild(document.createTextNode("Signed in as "));
    line.appendChild(el("b", "", (cur && cur.email) || "")); line.appendChild(document.createTextNode(". Sign-in uses your email and an authenticator code."));
    var actions = el("div", "st-row");
    var out = el("button", "crm-plan-btn", "Sign out of this device"); out.type = "button";
    var others = el("button", "crm-plan-btn", "Sign out my other devices"); others.type = "button";
    var msg = el("p", "st-status"); msg.setAttribute("role", "status");
    out.addEventListener("click", function () { signOut(); });
    others.addEventListener("click", function () {
      others.disabled = true; msg.className = "st-status"; msg.textContent = "Signing out the others…";
      api.signOutOthers().then(function (ok) {
        msg.className = "st-status " + (ok ? "is-ok" : "is-bad");
        msg.textContent = ok ? "Done. Every other device is signed out. They'll need the email code and authenticator code to come back." : "Couldn't do that just now. Try again.";
        others.disabled = false;
      });
    });
    actions.appendChild(out); actions.appendChild(others);
    box.appendChild(line); box.appendChild(actions); box.appendChild(msg);
    if (row && row.parentNode) row.parentNode.insertBefore(box, row);
  };

  /* ── going in and out ── */
  var ready = function () {
    api.mode = "owner";
    api.signedIn = function () { return !!cur && aal2(); };
    api.email = function () { return (cur && cur.email) || ""; };
    unlock();
    scheduleRefresh();
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enhanceCard); else enhanceCard();
  };
  var signOut = function () {
    var tok = cur && cur.access;
    var done = function () { clearTimeout(refreshTimer); keep(null); lclear(SLOT); location.reload(); };
    if (!tok) return done();
    authCall("/logout?scope=local", {}, tok).then(done, done);
  };
  api.signOut = signOut;
  api.signOutOthers = function () {
    if (!cur) return Promise.resolve(false);
    return fresh().then(function () { return authCall("/logout?scope=others", {}, cur.access); }).then(function () { return true; }, function () { return false; });
  };

  /* ── start ── */
  var getMode = function () {
    return realFetch(FN + "studio", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key }, body: JSON.stringify({ action: "auth_mode" }) })
      .then(function (r) { return r.json(); }).then(function (j) { return j && j.mode === "owner" ? "owner" : "key"; });
  };
  var start = function () {
    if (!cur) {
      screen("One moment…", "");   /* nothing of the page shows until we know which door it has */
    }
    getMode().then(function (mode) {
      if (mode === "key") {
        /* the old shared key is what this server wants: leave the page as it is */
        api.mode = "key";
        if (cur) { if (lread(SLOT) === cur.access) lclear(SLOT); keep(null); }
        unlock();
        return;
      }
      api.mode = "owner";
      if (!cur) { showEmail(""); return; }
      fresh().then(function () {
        if (!cur) return;                       /* the refresh ended the session and the sign-in screen is up */
        if (aal2()) { ready(); return; }
        verifiedFactor().then(function (f) { if (f.ok) showChallenge(f.ok.id); else showEnroll(); }, function () { showChallenge(""); });
      });
    }, function () {
      /* can't reach the server: with a sign-in on this device, carry on (each card says if it can't load); without, wait */
      if (cur) { ready(); return; }
      var c = screen("Can't reach the studio", "Check your connection, then try again.");
      c.appendChild(link("Try again", function () { location.reload(); }));
    });
  };
  /* the pass goes into the slot right now, before the modules that load after this file read it */
  cur = readSession();
  if (cur) { lwrite(SLOT, cur.access); scheduleRefresh(); }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
