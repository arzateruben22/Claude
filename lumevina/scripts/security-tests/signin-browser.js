// End-to-end test of js/studio-auth.js in a real browser against a fake Supabase (Auth + the studio function).
// Run (see README.md here): node scripts/security-tests/signin-browser.js http://localhost:8765 /tmp/shots
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.argv[2] || "http://localhost:8765";
const SHOTS = process.argv[3] || "/tmp/shots";
fs.mkdirSync(SHOTS, { recursive: true });
const SUPA = "https://test.supabase.co";
const OWNER = "evelyn@example.com";

const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
let seq = 0;

// ── the fake Supabase ──
function makeWorld() {
  const w = {
    mode: "owner", otpFor: OWNER, studioOwners: [OWNER],
    factor: null,                        // { id, verified }
    tokens: new Map(),                   // access → { email, aal, exp, sid }
    refresh: new Map(),                  // refresh → { email, aal, sid }
    revokedSids: new Set(),
    logouts: [], studioCalls: [], authCalls: [],
    failNextWithExpired: false, freeze: "", modeDelay: 0, tokenDelay: 0,
  };
  w.mint = (email, aal, sid, expOffset = 3600) => {
    const exp = Math.floor(Date.now() / 1000) + expOffset;
    const access = `${b64u({ alg: "ES256", typ: "JWT" })}.${b64u({ sub: "u-" + email, email, role: "authenticated", aal, exp, session_id: sid })}.s${seq++}`;
    const refresh = "r" + seq++;
    w.tokens.set(access, { email, aal, exp, sid });
    w.refresh.set(refresh, { email, aal, sid });
    return { access_token: access, refresh_token: refresh, expires_in: expOffset, token_type: "bearer", user: { email } };
  };
  return w;
}
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const reply = (route, status, body) => route.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body: status === 204 ? "" : JSON.stringify(body) });
const QR = "data:image/svg+xml;utf-8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 21 21'><rect width='21' height='21' fill='white'/><path d='M1 1h7v7H1zM13 1h7v7h-7zM1 13h7v7H1zM10 10h2v2h-2zM14 12h5v2h-5zM12 16h3v4h-3zM17 17h3v3h-3z' fill='black'/></svg>";

async function attach(ctx, w) {
  await ctx.route("**/js/site-config.js", async (route) => {
    try {
      const r = await route.fetch();
      let body = await r.text();
      body = body.replace('supabase: "",', `supabase: "${SUPA}",`).replace('key: "",        /* the Supabase anon key (public) */', 'key: "anon-test-key",');
      await route.fulfill({ response: r, body, headers: { ...r.headers(), "content-type": "application/javascript" } });
    } catch (e) { /* the page went away while this was in flight */ }
  });
  await ctx.route(SUPA + "/**", async (route) => {
   try {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const p = url.pathname;
    const bearer = (req.headers()["authorization"] || "").replace(/^Bearer /, "");
    const body = req.postData() ? (() => { try { return JSON.parse(req.postData()); } catch { return {}; } })() : {};
    const sess = w.tokens.get(bearer);
    const live = sess && !w.revokedSids.has(sess.sid) && sess.exp * 1000 > Date.now() ? sess : null;

    if (p === "/functions/v1/studio") {
      if (body.action === "auth_mode") { if (w.modeDelay) await new Promise((r) => setTimeout(r, w.modeDelay)); return reply(route, 200, { mode: w.mode }); }
      const key = req.headers()["x-studio-key"] || "";
      w.studioCalls.push({ action: body.action, key });
      if (w.mode === "key") return reply(route, 200, { alerts: [] });
      if (w.freeze) return reply(route, 403, { reason: "studio_key", why: w.freeze });
      if (w.failNextWithExpired) { w.failNextWithExpired = false; return reply(route, 401, { reason: "studio_key", why: "expired" }); }
      const s = w.tokens.get(key);
      if (!s || w.revokedSids.has(s.sid)) return reply(route, 401, { reason: "studio_key", why: "sign_in" });
      if (s.exp * 1000 < Date.now()) return reply(route, 401, { reason: "studio_key", why: "expired" });
      if (!w.studioOwners.includes(s.email)) return reply(route, 403, { reason: "studio_key", why: "not_owner" });
      if (s.aal !== "aal2") return reply(route, 401, { reason: "studio_key", why: "second_step" });
      return reply(route, 200, { alerts: [], orders: [], ok: true });
    }
    if (p.startsWith("/auth/v1/")) {
      const ap = p.slice("/auth/v1".length);
      w.authCalls.push(req.method() + " " + ap + (url.search || ""));
      if (ap === "/otp") return body.email === w.otpFor ? reply(route, 200, {}) : reply(route, 422, { code: 422, error_code: "otp_disabled", msg: "Signups not allowed for otp" });
      if (ap === "/verify") return body.token === "123456" && body.email === w.otpFor ? reply(route, 200, w.mint(body.email, "aal1", "sid-" + seq++)) : reply(route, 403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
      if (ap === "/user") return live ? reply(route, 200, { id: "u1", email: live.email, factors: w.factor ? [{ id: w.factor.id, factor_type: "totp", status: w.factor.verified ? "verified" : "unverified", friendly_name: "x" }] : [] }) : reply(route, 401, { code: 401, msg: "invalid JWT" });
      if (ap === "/factors" && req.method() === "POST") { w.factor = { id: "f1", verified: false }; return reply(route, 200, { id: "f1", type: "totp", friendly_name: body.friendly_name, totp: { qr_code: QR, secret: "JBSWY3DPEHPK3PXP", uri: "otpauth://totp/Lumevina%20Studio:evelyn?secret=JBSWY3DPEHPK3PXP" } }); }
      if (/^\/factors\/[^/]+$/.test(ap) && req.method() === "DELETE") { w.factor = null; return reply(route, 200, {}); }
      if (/\/challenge$/.test(ap)) return live ? reply(route, 200, { id: "c1", expires_at: Date.now() / 1000 + 300 }) : reply(route, 401, {});
      if (/\/verify$/.test(ap)) {
        if (!live) return reply(route, 401, {});
        if (body.code !== "654321") return reply(route, 400, { code: 400, error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" });
        if (w.factor) w.factor.verified = true;
        return reply(route, 200, w.mint(live.email, "aal2", live.sid));
      }
      if (ap === "/token") {
        const r = w.refresh.get(body.refresh_token);
        if (!r || w.revokedSids.has(r.sid)) return reply(route, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
        w.refresh.delete(body.refresh_token);                        // single use, from the moment it arrives
        if (w.tokenDelay) await new Promise((res) => setTimeout(res, w.tokenDelay));
        return reply(route, 200, w.mint(r.email, r.aal, r.sid));
      }
      if (ap === "/logout") {
        const scope = url.searchParams.get("scope");
        w.logouts.push(scope);
        if (live) { if (scope === "others") { for (const [, t] of w.tokens) if (t.sid !== live.sid) w.revokedSids.add(t.sid); } else w.revokedSids.add(live.sid); }
        return reply(route, 204, {});
      }
      return reply(route, 404, {});
    }
    return reply(route, 200, {});     // anything else the page asks of the server
   } catch (e) { /* the page went away while this was in flight */ }
  });
}

let pass = 0, fail = 0;
const t = (name, ok, extra = "") => { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + (ok || !extra ? "" : "  → " + extra)); };
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const text = (page, sel) => page.locator(sel).first().innerText().catch(() => "");

(async () => {
  const browser = await chromium.launch();
  const open = async (w, { url = "/dashboard.html?preview=v3", width = 430, height = 900, storage, noConfig } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, storageState: storage });
    if (!noConfig) await attach(ctx, w);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => { if (/Content Security Policy|violates the following/i.test(m.text())) errors.push("CSP: " + m.text().slice(0, 200)); });
    await page.goto(BASE + url, { waitUntil: "load" });
    return { ctx, page, errors };
  };
  const shot = (page, name) => page.locator(".so-card").first().screenshot({ path: path.join(SHOTS, name + ".png") }).catch(() => {});

  // ═══ A–D: first visit, the whole sign-in ═══
  let w = makeWorld();
  let { ctx, page, errors } = await open(w);
  await page.waitForSelector(".so-lock", { timeout: 5000 });
  t("first visit shows the sign-in, not the dashboard", await visible(page, ".so-lock") && /Sign in/.test(await text(page, ".so-card h1")));
  t("the page behind it is out of reach (inert)", await page.evaluate(() => Array.from(document.body.children).filter((c) => !c.classList.contains("so-lock") && c.tagName !== "SCRIPT" && c.tagName !== "STYLE").every((c) => c.inert)));
  await shot(page, "1-email");

  await page.fill(".so-lock input[name=email]", "someone.else@example.com"); await page.click(".so-go");
  await page.waitForFunction(() => /isn't set up/.test(document.querySelector(".so-status")?.textContent || ""));
  t("an email that isn't set up is told so, kindly", /isn't set up for Studio/.test(await text(page, ".so-status")));

  await page.fill(".so-lock input[name=email]", OWNER); await page.click(".so-go");
  await page.waitForSelector("input[name=code]");
  t("then it asks for the emailed code", /Check your email/.test(await text(page, ".so-card h1")) && (await text(page, ".so-lede")).includes(OWNER));
  await shot(page, "2-code");
  await page.fill("input[name=code]", "000000"); await page.click(".so-go");
  await page.waitForFunction(() => /didn't work/.test(document.querySelector(".so-status")?.textContent || ""));
  t("a wrong emailed code is refused", /didn't work/.test(await text(page, ".so-status")));
  await page.fill("input[name=code]", "123456"); await page.click(".so-go");
  await page.waitForSelector(".so-qr");
  t("no authenticator yet → the setup screen with a square and a key", (await page.getAttribute(".so-qr", "src")).startsWith("data:image/svg+xml") && (await text(page, ".so-key code")) === "JBSWY3DPEHPK3PXP");
  await shot(page, "3-enroll");
  t("after the emailed code alone the lock stays up (it only comes off after the authenticator step)", await visible(page, ".so-lock") && (await page.evaluate(() => window.LumevinaOwner.signedIn())) === false);
  await page.fill("input[name=totp]", "111111"); await page.click(".so-go");
  await page.waitForFunction(() => /isn't right/.test(document.querySelector(".so-status")?.textContent || ""));
  t("a wrong authenticator code is refused", /isn't right/.test(await text(page, ".so-status")));
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), (async () => { await page.fill("input[name=totp]", "654321"); await page.click(".so-go"); })()]);
  await page.waitForTimeout(800);
  t("the right code signs her in and the page reloads without the lock", !(await visible(page, ".so-lock")));
  t("LumevinaOwner says owner + signed in", await page.evaluate(() => window.LumevinaOwner.mode === "owner" && window.LumevinaOwner.signedIn() && window.LumevinaOwner.email() === "evelyn@example.com"));
  const slot = await page.evaluate(() => localStorage.getItem("lumevina_studio_key"));
  t("the studio modules' slot now holds her session token (aal2)", w.tokens.get(slot)?.aal === "aal2");
  /* on a phone the dashboard is the app (js/studio-app.js): the Studio card is the Account screen, so open it */
  await page.evaluate(() => { location.hash = "#/tool/account"; }); await page.waitForTimeout(500);
  t("the Studio card shows who is signed in, and the key box is gone", /Signed in as evelyn@example.com/.test(await text(page, "#so-account")) && !(await visible(page, "#st-key")));
  await page.locator("#studio").scrollIntoViewIfNeeded();
  await page.locator("#studio").screenshot({ path: path.join(SHOTS, "5-studio-card.png") });
  await page.waitForTimeout(500);
  t("the dashboard's own calls carry her token and are accepted", w.studioCalls.some((c) => c.action === "alerts" && w.tokens.get(c.key)?.aal === "aal2"), JSON.stringify(w.studioCalls.slice(-3)));
  t("no page errors", errors.length === 0, errors.join(" | "));
  const signedInState = await ctx.storageState();

  // ═══ E: reload → still in, no lock ═══
  await page.reload({ waitUntil: "load" }); await page.waitForTimeout(700);
  t("a later visit goes straight in", !(await visible(page, ".so-lock")));
  await ctx.close();

  // ═══ F: the stored token ran out while the app was closed ═══
  {
    const w2 = makeWorld(); w2.factor = { id: "f1", verified: true };
    const sid = "sid-F", first = w2.mint(OWNER, "aal2", sid, -60);        // already expired
    const ctx2 = await browser.newContext({ viewport: { width: 430, height: 900 }, storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [
      { name: "lumevina_owner_auth", value: JSON.stringify({ access: first.access_token, refresh: first.refresh_token, expiresAt: Date.now() - 60000, email: OWNER }) },
      { name: "lumevina_studio_key", value: first.access_token } ] }] } });
    await attach(ctx2, w2);
    const pg = await ctx2.newPage();
    await pg.goto(BASE + "/dashboard.html?preview=v3", { waitUntil: "load" }); await pg.waitForTimeout(1500);
    t("F: an expired stored token is refreshed on open and she stays in", !(await visible(pg, ".so-lock")) && w2.authCalls.some((c) => c.startsWith("POST /token")));
    t("F: no studio call was sent with the expired token", !w2.studioCalls.some((c) => c.key === first.access_token), JSON.stringify(w2.studioCalls.map((c) => c.action)));
    t("F: the calls that were sent were accepted (fresh aal2 token)", w2.studioCalls.length > 0 && w2.studioCalls.every((c) => w2.tokens.get(c.key)?.aal === "aal2"));

    // ═══ G: the server says "expired" once (clock skew) → refresh and retry once ═══
    w2.studioCalls.length = 0; w2.failNextWithExpired = true;
    const res = await pg.evaluate(async (FN) => {
      const r = await fetch(FN + "studio", { method: "POST", headers: { "Content-Type": "application/json", "x-studio-key": localStorage.getItem("lumevina_studio_key") }, body: JSON.stringify({ action: "orders" }) });
      return { status: r.status, body: await r.json() };
    }, SUPA + "/functions/v1/");
    t("G: a refused-as-expired call is refreshed and retried once, transparently", res.status === 200 && w2.studioCalls.filter((c) => c.action === "orders").length === 2 && new Set(w2.studioCalls.map((c) => c.key)).size === 2, JSON.stringify({ res, calls: w2.studioCalls.length }));

    // ═══ H: her session was ended elsewhere → back to the sign-in ═══
    for (const sidv of new Set([...w2.tokens.values()].map((x) => x.sid))) w2.revokedSids.add(sidv);
    await pg.evaluate(async (FN) => { await fetch(FN + "studio", { method: "POST", headers: { "Content-Type": "application/json", "x-studio-key": localStorage.getItem("lumevina_studio_key") }, body: JSON.stringify({ action: "orders" }) }).catch(() => {}); }, SUPA + "/functions/v1/");
    await pg.waitForSelector(".so-lock", { timeout: 5000 });
    t("H: a session ended elsewhere sends her back to sign in, with her email filled in", /Sign in/.test(await text(pg, ".so-card h1")) && (await pg.inputValue("input[name=email]")) === OWNER && /session ended/i.test(await text(pg, ".so-status")));
    t("H: the pass is gone from the slot", (await pg.evaluate(() => localStorage.getItem("lumevina_studio_key"))) === "" || (await pg.evaluate(() => localStorage.getItem("lumevina_studio_key"))) === null);
    await shot(pg, "6-session-ended");
    await ctx2.close();
  }

  // ═══ I, J: sign out others, sign out ═══
  {
    const w3 = makeWorld(); w3.factor = { id: "f1", verified: true };
    const sid = "sid-I", s = w3.mint(OWNER, "aal2", sid), other = w3.mint(OWNER, "aal2", "sid-other-phone");
    const ctx3 = await browser.newContext({ viewport: { width: 430, height: 900 }, storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [
      { name: "lumevina_owner_auth", value: JSON.stringify({ access: s.access_token, refresh: s.refresh_token, expiresAt: Date.now() + 3600000, email: OWNER }) },
      { name: "lumevina_studio_key", value: s.access_token } ] }] } });
    await attach(ctx3, w3);
    const pg = await ctx3.newPage();
    await pg.goto(BASE + "/dashboard.html?preview=v3", { waitUntil: "load" }); await pg.waitForSelector("#so-account", { state: "attached" });
    await pg.evaluate(() => { location.hash = "#/tool/account"; }); await pg.waitForTimeout(400);   // on a phone the Studio card is the Account screen
    await pg.locator("#so-account button", { hasText: "Sign out my other devices" }).click();
    await pg.waitForFunction(() => /Every other device is signed out/.test(document.querySelector("#so-account")?.textContent || ""));
    t("I: 'sign out my other devices' asks Supabase for scope=others and keeps this one in", w3.logouts.includes("others") && !w3.revokedSids.has(sid) && w3.revokedSids.has("sid-other-phone"));
    await Promise.all([pg.waitForNavigation({ waitUntil: "load" }), pg.locator("#so-account button", { hasText: "Sign out of this device" }).click()]);
    await pg.waitForSelector(".so-lock");
    t("J: 'sign out of this device' ends the session and shows the sign-in", w3.logouts.includes("local") && /Sign in/.test(await text(pg, ".so-card h1")) && !(await pg.evaluate(() => localStorage.getItem("lumevina_owner_auth"))));
    await ctx3.close();
  }

  // ═══ K: closed the app between the two steps (aal1 stored) ═══
  {
    const w4 = makeWorld(); w4.factor = { id: "f1", verified: true };
    const s = w4.mint(OWNER, "aal1", "sid-K");
    const ctx4 = await browser.newContext({ viewport: { width: 430, height: 900 }, storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [
      { name: "lumevina_owner_auth", value: JSON.stringify({ access: s.access_token, refresh: s.refresh_token, expiresAt: Date.now() + 3600000, email: OWNER }) } ] }] } });
    await attach(ctx4, w4);
    const pg = await ctx4.newPage();
    await pg.goto(BASE + "/dashboard.html?preview=v3", { waitUntil: "load" });
    await pg.waitForSelector("input[name=totp]", { timeout: 5000 });
    t("K: a half-finished sign-in resumes at the authenticator code", /One more step/.test(await text(pg, ".so-card h1")));
    await shot(pg, "4-challenge");
    await Promise.all([pg.waitForNavigation({ waitUntil: "load" }), (async () => { await pg.fill("input[name=totp]", "654321"); await pg.click(".so-go"); })()]);
    await pg.waitForTimeout(700);
    t("K: the code completes it", !(await visible(pg, ".so-lock")) && (await pg.evaluate(() => window.LumevinaOwner.signedIn())));
    await ctx4.close();
  }

  // ═══ L: the server is in the old shared-key mode → nothing changes ═══
  {
    const w5 = makeWorld(); w5.mode = "key";
    const o = await open(w5); await o.page.waitForTimeout(1000);
    await o.page.evaluate(() => { location.hash = "#/tool/account"; }); await o.page.waitForTimeout(400);   // the Studio card is the Account screen on a phone
    t("L: server in key mode → no sign-in screen, the old key box stays", !(await visible(o.page, ".so-lock")) && (await visible(o.page, "#st-key")) && (await o.page.evaluate(() => window.LumevinaOwner.mode)) === "key");
    await o.ctx.close();
  }

  // ═══ M: the preview (no Supabase) ═══
  {
    const w6 = makeWorld();
    const o = await open(w6, { noConfig: true }); await o.page.waitForTimeout(600);
    t("M: the preview (nothing connected) has no sign-in and says 'demo'", !(await visible(o.page, ".so-lock")) && (await o.page.evaluate(() => window.LumevinaOwner.mode)) === "demo" && o.errors.length === 0, o.errors.join(" | "));
    await o.ctx.close();
  }

  // ═══ O: signed in as someone who isn't an owner ═══
  {
    const w7 = makeWorld(); w7.otpFor = "client@example.com"; w7.studioOwners = [OWNER];
    const o = await open(w7); await o.page.waitForSelector(".so-lock");
    await o.page.fill("input[name=email]", "client@example.com"); await o.page.click(".so-go"); await o.page.waitForSelector("input[name=code]");
    await o.page.fill("input[name=code]", "123456"); await o.page.click(".so-go"); await o.page.waitForSelector(".so-qr");
    await Promise.all([o.page.waitForNavigation({ waitUntil: "load" }), (async () => { await o.page.fill("input[name=totp]", "654321"); await o.page.click(".so-go"); })()]);
    await o.page.waitForSelector(".so-lock", { timeout: 6000 }).catch(() => {});
    await o.page.waitForTimeout(800);
    t("O: a signed-in client who isn't a studio email is told so and can sign out", /can't open Studio/.test(await text(o.page, ".so-card h1")), await text(o.page, ".so-card h1"));
    await shot(o.page, "7-not-owner");
    await o.ctx.close();
  }

  // ═══ P: the server finds a second authenticator on the account → Studio is locked for everyone ═══
  {
    const w9 = makeWorld(); w9.factor = { id: "f1", verified: true };
    const s = w9.mint(OWNER, "aal2", "sid-P");
    const ctx9 = await browser.newContext({ viewport: { width: 430, height: 900 }, storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [
      { name: "lumevina_owner_auth", value: JSON.stringify({ access: s.access_token, refresh: s.refresh_token, expiresAt: Date.now() + 3600000, email: OWNER }) },
      { name: "lumevina_studio_key", value: s.access_token } ] }] } });
    await attach(ctx9, w9);
    const pg = await ctx9.newPage();
    await pg.goto(BASE + "/dashboard.html?preview=v3", { waitUntil: "load" }); await pg.waitForTimeout(800);
    w9.freeze = "extra_factor";
    await pg.evaluate(async (FN) => { await fetch(FN + "studio", { method: "POST", headers: { "Content-Type": "application/json", "x-studio-key": localStorage.getItem("lumevina_studio_key") }, body: JSON.stringify({ action: "orders" }) }).catch(() => {}); }, SUPA + "/functions/v1/");
    await pg.waitForSelector(".so-lock", { timeout: 5000 });
    t("P: an extra authenticator found by the server shows 'Studio is locked' with a plain explanation", /Studio is locked/.test(await text(pg, ".so-card h1")) && /second authenticator/.test(await text(pg, ".so-lede")), await text(pg, ".so-card"));
    await shot(pg, "8-locked");
    await ctx9.close();
  }

  // ═══ Q: two tabs open on an expired session (single-use refresh tokens must not sign her out) ═══
  {
    const wq = makeWorld(); wq.factor = { id: "f1", verified: true }; wq.tokenDelay = 900;   // the first refresh is still in flight when the second tab starts, so both hold the old token
    const first = wq.mint(OWNER, "aal2", "sid-Q", -60);
    const ctxq = await browser.newContext({ viewport: { width: 430, height: 900 }, storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [
      { name: "lumevina_owner_auth", value: JSON.stringify({ access: first.access_token, refresh: first.refresh_token, expiresAt: Date.now() - 60000, email: OWNER }) },
      { name: "lumevina_studio_key", value: first.access_token } ] }] } });
    await attach(ctxq, wq);
    const [a, b] = await Promise.all([ctxq.newPage(), ctxq.newPage()]);
    await Promise.all([a.goto(BASE + "/dashboard.html?preview=v3", { waitUntil: "load" }), b.goto(BASE + "/checkout.html?preview=v3", { waitUntil: "load" })]);
    await a.waitForTimeout(2000);
    const refreshes = wq.authCalls.filter((c) => c.startsWith("POST /token")).length;
    t("Q: two tabs opening on an expired session refresh it once between them, and both stay signed in", refreshes === 1 && !(await visible(a, ".so-lock")) && !(await visible(b, ".so-lock")), "refreshes=" + refreshes);
    // and when one tab signs out, the other notices
    await a.evaluate(() => window.LumevinaOwner.signOut());
    await b.waitForSelector(".so-lock", { timeout: 6000 }).catch(() => {});
    t("Q: signing out in one tab sends the other tab to the sign-in too", await visible(b, ".so-lock"));
    await ctxq.close();
  }

  // ═══ N: the checkout screen, under its real strict policy ═══
  {
    const hdrs = fs.readFileSync(path.join(__dirname, "..", "..", "_headers"), "utf8");
    const m = /\/checkout\.html\s*\n\s*Content-Security-Policy:\s*([^\n]+)/.exec(hdrs);
    const csp = m ? m[1].trim() : "";
    const w8 = makeWorld();
    const ctx8 = await browser.newContext({ viewport: { width: 430, height: 900 } });
    await attach(ctx8, w8);
    await ctx8.route("**/checkout.html*", async (route) => { const r = await route.fetch(); route.fulfill({ response: r, headers: { ...r.headers(), "content-security-policy": csp } }); });
    const pg = await ctx8.newPage(); const errs = [];
    pg.on("console", (msg) => { if (/Content Security Policy|violates/i.test(msg.text())) errs.push(msg.text().slice(0, 180)); });
    pg.on("pageerror", (e) => errs.push(String(e).slice(0, 180)));
    await pg.goto(BASE + "/checkout.html?preview=v3", { waitUntil: "load" });
    await pg.waitForSelector(".so-lock", { timeout: 5000 });
    await pg.fill("input[name=email]", OWNER); await pg.click(".so-go"); await pg.waitForSelector("input[name=code]");
    await pg.fill("input[name=code]", "123456"); await pg.click(".so-go"); await pg.waitForSelector(".so-qr");
    const qrOk = await pg.evaluate(() => { const i = document.querySelector(".so-qr"); return i.complete && i.naturalWidth > 0; });
    await Promise.all([pg.waitForNavigation({ waitUntil: "load" }), (async () => { await pg.fill("input[name=totp]", "654321"); await pg.click(".so-go"); })()]);
    await pg.waitForTimeout(900);
    t("N: checkout.html under its strict CSP (" + (csp ? "applied" : "NOT FOUND") + "): sign-in works, the QR image loads, no policy violations", !!csp && qrOk && !(await visible(pg, ".so-lock")) && errs.length === 0, errs.join(" | "));
    await ctx8.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
