// Browser test: Evelyn's longer forms on a phone (Dec 8 2026). Follow-ups open only when they apply, "None" clears the
// other choices, details on file are filled in, a client under 18 gets the guardian's signature, the progress bar moves,
// "Finish later" keeps answers on the phone, her try-it preview saves nothing, and what the page sends passes the
// server's own check (form-requests.ts checkResponse). Then Studio: the preview, the editor round trip, her review box.
//   NODE_PATH=/opt/node22/lib/node_modules node scripts/app-tests/visit-forms-logic.js [path/to/lumevina] [shots-dir]
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const SHOTS = process.argv[3] || null;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json" };
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? "  → " + extra : "")); } };

(async () => {
  /* the drafts, and the server's own check, bundled for node */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vf-"));
  fs.writeFileSync(path.join(tmp, "dump.mjs"), `import { FACIAL_FORMS } from ${JSON.stringify(path.join(ROOT, "scripts/forms/facial-forms.mjs"))};\nlet more = []; try { more = (await import(${JSON.stringify(path.join(ROOT, "scripts/forms/more-forms.mjs"))})).MORE_FORMS; } catch (e) {}\nconsole.log(JSON.stringify([...FACIAL_FORMS, ...more]));`);
  const DRAFTS = JSON.parse(cp.execFileSync("node", [path.join(tmp, "dump.mjs")]).toString());
  const esb = cp.execSync("ls -d " + path.join(os.homedir(), ".npm/_npx/*/node_modules/esbuild") + " | head -1").toString().trim();
  await require(esb).build({ entryPoints: [path.join(ROOT, "server/functions/_shared/form-requests.ts")], bundle: true, platform: "node", format: "esm", outfile: path.join(tmp, "fr.mjs"), logLevel: "error",
    plugins: [{ name: "stub-npm", setup(b) { b.onResolve({ filter: /^npm:/ }, () => ({ path: "stub", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {}; export const createClient = () => ({});" })); } }] });
  globalThis.Deno = { env: { get: () => "" } };
  const { checkResponse } = await import(path.join(tmp, "fr.mjs"));
  const form = (id) => DRAFTS.find((f) => f.id === id);
  const STORED = { deposits: {}, forms: DRAFTS.map(({ services, ...f }) => f), formsFor: {}, added: [], enhancements: [], at: "2026-12-08T00:00:00.000Z", services: {} };
  let LAST = null, REQ = null;
  const wire = async (ctx, studio) => {
    await ctx.route(/^https:\/\/lumevina\.com\//, (r) => { let p = decodeURIComponent(new URL(r.request().url()).pathname); if (p === "/") p = "/index.html";
      try { return r.fulfill({ status: 200, contentType: types[path.extname(p)] || "application/octet-stream", body: fs.readFileSync(path.join(ROOT, p)) }); } catch (e) { return r.fulfill({ status: 404, body: "" }); } });
    await ctx.route(/rest\/v1\/site_settings\?key=eq\.service_settings/, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify([{ value: STORED }]) }));
    await ctx.route(/functions\/v1\/book$/, (r) => { const b = JSON.parse(r.request().postData() || "{}");
      const reply = (j) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(j) });
      if (b.action === "form_request_get") return reply(REQ);
      if (b.action === "form_request_submit") { LAST = b.response; return reply({ saved: true }); }
      return reply({}); });
    if (studio) await ctx.addInitScript(() => { try { localStorage.setItem("lumevina_studio_key", "test"); } catch (e) {} });
  };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["iPhone 14"], deviceScaleFactor: SHOTS ? 2 : 1 }); await wire(ctx, false);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const shown = (id) => p.evaluate((id) => { const n = document.getElementById("vf-" + id) || document.querySelector('input[name="vf-' + id + '"]'); const q = n && n.closest(".vf-q"); return !!q && !q.hidden; }, id);
  const pick = (id, value) => p.evaluate(([id, value]) => { const i = [...document.querySelectorAll('input[name="vf-' + id + '"]')].find((x) => x.value === value); i.click(); }, [id, value]);
  const pickedOf = (id) => p.evaluate((id) => [...document.querySelectorAll('input[name="vf-' + id + '"]:checked')].map((x) => x.value), id);
  const type = (id, v) => p.fill("#vf-" + id, v);
  const draw = async (sel) => { const c = await p.$(sel); await c.scrollIntoViewIfNeeded(); const b = await c.boundingBox(); await p.mouse.move(b.x + 20, b.y + 30); await p.mouse.down(); await p.mouse.move(b.x + 120, b.y + 50, { steps: 5 }); await p.mouse.move(b.x + 200, b.y + 25, { steps: 5 }); await p.mouse.up(); };

  /* ── 1) Waxing, sent from her Studio, for a 16-year-old ── */
  REQ = { items: [{ token: "a".repeat(32), form: form("form_waxing"), form_title: "Waxing Consent & Intake", for_date: "2026-12-10", previous: null }], name: "Maya Lopez", email: "maya@example.com", note: null,
    profile: { phone: "8185550100", dob: "2010-03-04" }, visit: { date: "2026-12-10", services: ["Brazilian Wax", "Underarm Wax"] } };
  await p.goto("https://lumevina.com/#form=" + "b".repeat(32), { waitUntil: "load" }); await p.waitForTimeout(2500);
  ok("waxing: the form opens", await p.isVisible(".vf-modal .vf-title"));
  ok("waxing: the visit it's for is shown", /Thursday, December 10: Brazilian Wax, Underarm Wax/.test(await p.textContent(".vf-visit")), await p.textContent(".vf-visit").catch(() => ""));
  ok("waxing: name, birthday and areas are filled in from their file", (await p.inputValue("#vf-name")) === "Maya Lopez" && (await p.inputValue("#vf-dob")) === "2010-03-04" && (await p.inputValue("#vf-wx_areas")) === "Brazilian Wax, Underarm Wax");
  ok("waxing: marked as on file", await p.evaluate(() => document.getElementById("vf-name").closest(".vf-q").classList.contains("is-file")));
  ok("waxing: the allergy follow-up is hidden until it applies", !(await shown("wx_allergy_d")));
  await pick("wx_allergy", "Yes");
  ok("waxing: “Yes” opens the follow-up", await shown("wx_allergy_d"));
  await pick("wx_allergy", "None");
  ok("waxing: “None” closes it again", !(await shown("wx_allergy_d")));
  const isoNote = () => p.evaluate(() => { const h = [...document.querySelectorAll(".vf-sec-h")].find((x) => x.textContent === "About isotretinoin"); return !!h && !h.closest(".vf-q").hidden; });
  ok("waxing: the isotretinoin note is hidden for most clients", !(await isoNote()));
  await pick("wx_iso", "I stopped within the past six months");
  ok("waxing: stopping recently shows the six-month note and asks for the last dose", (await isoNote()) && (await shown("wx_iso_last")));
  await pick("wx_iso", "No");
  ok("waxing: “No” hides both", !(await isoNote()) && !(await shown("wx_iso_last")));
  await pick("wx_health", "Diabetes"); await pick("wx_health", "Slow healing");
  await pick("wx_health", "None");
  ok("waxing: “None” clears the other choices", JSON.stringify(await pickedOf("wx_health")) === '["None"]', JSON.stringify(await pickedOf("wx_health")));
  await pick("wx_health", "Diabetes");
  ok("waxing: another choice clears “None”", JSON.stringify(await pickedOf("wx_health")) === '["Diabetes"]', JSON.stringify(await pickedOf("wx_health")));
  ok("waxing: “Diabetes” asks for a little more", await shown("wx_health_d"));
  const prog1 = await p.textContent(".vf-progress-t");
  ok("waxing: a 16-year-old gets the parent or guardian box", await p.evaluate(() => !document.querySelector(".vf-guardian").hidden));
  ok("waxing: the guardian statement names the client", /wax the areas listed for Maya Lopez/.test(await p.textContent(".vf-guardian")));
  if (SHOTS) { await p.evaluate(() => document.querySelector(".vf-modal").scrollTo(0, 0)); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, "wax-top.png") }); }
  await pick("wx_actives", "No"); await pick("wx_skin", "No"); await type("wx_last", "About 4 weeks ago"); await pick("wx_proc", "No"); await pick("wx_meds", "None");
  await type("wx_health_d", "Type 1, well controlled");
  await pick("appt_style", "I’d love to chat");
  ok("waxing: the progress bar moves as they answer", prog1 !== (await p.textContent(".vf-progress-t")), prog1 + " → " + (await p.textContent(".vf-progress-t")));
  await p.check("#vf-wx_agree");
  await draw(".vf-sign:not(.vf-guardian) canvas");
  await p.click(".vf-go"); await p.waitForTimeout(300);
  ok("waxing: it won't send without the guardian", LAST === null && /parent or guardian/i.test(await p.textContent(".vf-msg")), await p.textContent(".vf-msg"));
  await p.fill('.vf-guardian input[aria-label="Parent or guardian\'s full name"]', "Ana Lopez");
  await p.fill('.vf-guardian input[aria-label="Relationship to the client"]', "Mother");
  await draw(".vf-guardian canvas");
  if (SHOTS) { await (await p.$(".vf-guardian")).scrollIntoViewIfNeeded(); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, "wax-guardian.png") }); }
  await p.click(".vf-go"); await p.waitForTimeout(600);
  ok("waxing: sent", !!LAST, await p.textContent(".vf-msg").catch(() => ""));
  ok("waxing: skipped follow-ups aren't sent", LAST && !("wx_allergy_d" in LAST.answers) && !("wx_iso_last" in LAST.answers) && "wx_health_d" in LAST.answers, LAST && Object.keys(LAST.answers).join(","));
  ok("waxing: her own questions never reach the client", LAST && !("p_wx_notes" in LAST.answers));
  ok("waxing: the guardian's name, relationship and signature are sent", LAST && LAST.guardian && LAST.guardian.name === "Ana Lopez" && /^data:image\/png/.test(LAST.guardian.signature_png));
  const c1 = LAST && checkResponse(form("form_waxing"), LAST, "2026-12-10");
  ok("server: accepts it", c1 && !c1.reason, JSON.stringify(c1 && c1.reason));
  ok("server: flags under 18 first, and diabetes", c1 && c1.flags && c1.flags[0].id === "_minor" && /Ana Lopez \(Mother\)/.test(c1.flags[0].label) && c1.flags.some((f) => f.id === "wx_health"), JSON.stringify(c1 && c1.flags));
  const noG = LAST && checkResponse(form("form_waxing"), { ...LAST, guardian: null }, "2026-12-10");
  ok("server: refuses a minor's form without the guardian", noG && noG.reason === "guardian");
  const adult = LAST && checkResponse(form("form_waxing"), { ...LAST, answers: { ...LAST.answers, dob: "1990-01-01" }, guardian: null }, "2026-12-10");
  ok("server: an adult needs no guardian", adult && !adult.reason && !adult.flags.some((f) => f.id === "_minor"));
  const sneaky = LAST && checkResponse(form("form_waxing"), { ...LAST, answers: { ...LAST.answers, wx_allergy_d: "should be dropped" } }, "2026-12-10");
  ok("server: drops an answer to a follow-up that didn't apply", sneaky && !("wx_allergy_d" in sneaky.answers));
  const missing = LAST && checkResponse(form("form_waxing"), { ...LAST, answers: { ...LAST.answers, wx_allergy: "Yes" } }, "2026-12-10");
  ok("server: a follow-up that applies is required", missing && missing.reason === "required" && missing.question === "wx_allergy_d", JSON.stringify(missing));

  /* ── 2) First Visit Facial: Finish later keeps their answers on the phone ── */
  LAST = null;
  REQ = { items: [{ token: "c".repeat(32), form: form("form_first_facial"), form_title: "First Visit Facial", for_date: "2026-12-11", previous: null }], name: "Jordan Kim", email: "jordan@example.com", note: null,
    profile: { phone: "", dob: null }, visit: { date: "2026-12-11", services: ["First Visit Facial"] } };
  await p.goto("https://lumevina.com/?x=2#form=" + "d".repeat(32), { waitUntil: "load" }); await p.waitForTimeout(2500);
  ok("first visit: opens with its welcome", /Let’s get to know your skin/.test(await p.textContent(".vf-modal")));
  ok("first visit: the condition details stay hidden at first", !(await shown("conditions_d")));
  await pick("conditions", "Rosacea");
  ok("first visit: picking a condition asks for details", await shown("conditions_d"));
  await type("concern_top", "Redness on my cheeks");
  ok("first visit: the isotretinoin date is hidden until they take it", !(await shown("iso_last")));
  await pick("meds", "Isotretinoin (Accutane)");
  ok("first visit: picking isotretinoin asks when they last took it", await shown("iso_last"));
  await p.click("text=Finish later"); await p.waitForTimeout(300);
  await p.goto("https://lumevina.com/?x=3#form=" + "d".repeat(32), { waitUntil: "load" }); await p.waitForTimeout(2500);
  ok("first visit: reopening the link brings their answers back", (await p.inputValue("#vf-concern_top")) === "Redness on my cheeks" && (await pickedOf("conditions")).includes("Rosacea"));
  ok("first visit: …with a welcome-back line", /pick up where you left off/.test(await p.textContent(".vf-modal")));
  ok("first visit: the robe size will show on her appointment screen", form("form_first_facial").questions.find((q) => q.id === "robe").appt === "Robe");
  ok("first visit: her provider section never shows to the client", !(await p.$("#vf-p_observed")));
  if (SHOTS) { const n = await p.$("#vf-conditions"); await p.evaluate(() => { const q = document.querySelector('input[name="vf-conditions"]').closest(".vf-q"); q.scrollIntoView(); }); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, "first-visit-conditions.png") }); }

  /* ── 2b) Monthly acne check-in: fresh questions, the routine on file, her planned steps in place, a decline ── */
  if (form("form_acne_monthly")) {
    LAST = null;
    const steps = [{ id: "enh-acne-cleanse", group: "acne", name: "Cleansing and hydration", price: 0, desc: "Purpose: clears away oil.", risks: "Irritation can happen.", aftercare: "" },
      { id: "enh-acne-extract", group: "acne", name: "Gentle manual extractions", price: 0, desc: "Purpose: clears clogged pores.", risks: "Pressure or tenderness.", aftercare: "" }];
    REQ = { items: [{ token: "e".repeat(32), form: form("form_acne_monthly"), form_title: "Monthly", for_date: "2026-12-12", addons: steps,
      previous: { answers: { m_breakouts: "Worse", routine_am: "Face Reality cleanser, mornings", dob: "1999-05-05" }, signed_at: "2026-11-12T18:00:00Z" } }],
      name: "Ari Chen", email: "ari@example.com", note: "Areas: cheeks and chin.", profile: { phone: "", dob: "1999-05-05" }, visit: { date: "2026-12-12", services: ["Monthly Acne Treatment"] } };
    await p.goto("https://lumevina.com/?x=4#form=" + "f".repeat(32), { waitUntil: "load" }); await p.waitForTimeout(2500);
    ok("acne monthly: last month's breakout answer is NOT filled in (asked fresh)", (await pickedOf("m_breakouts")).length === 0);
    ok("acne monthly: the routine on file IS filled in to confirm", (await p.inputValue("#vf-routine_am")) === "Face Reality cleanser, mornings");
    const order = await p.evaluate(() => { const plan = [...document.querySelectorAll(".vf-sec-h")].find((x) => x.textContent === "Your plan for this visit").closest(".vf-q");
      const cards = document.querySelector(".vf-addons"), dec = document.querySelector('input[name="vf-v_decision"]').closest(".vf-q");
      return plan.nextElementSibling === cards && !!(cards.compareDocumentPosition(dec) & Node.DOCUMENT_POSITION_FOLLOWING); });
    ok("acne monthly: the planned steps sit right under “Your plan for this visit”, before the decision", order);
    ok("acne monthly: steps read as a plan (agree or skip, included)", /Steps planned for this visit/.test(await p.textContent(".vf-addons")) && /Skip this step/.test(await p.textContent(".vf-addons")) && /Included/.test(await p.textContent(".vf-addons")));
    if (SHOTS) { await (await p.$(".vf-addons")).scrollIntoViewIfNeeded(); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, "acne-steps.png") }); }
    await pick("m_breakouts", "About the same"); await pick("m_feel", "Stinging or burning"); await type("m_feel_d", "Night cream, two days, gone now");
    await pick("m_follow", "Most days"); await pick("m_prod", "No"); await pick("m_changes", "None of these"); await type("m_actives", "BP wash yesterday"); await pick("m_skin", "No");
    await type("routine_pm", "Face Reality cleanser, nights");
    await p.evaluate(() => { document.querySelectorAll(".vf-addon").forEach((c) => c.querySelectorAll('input[type="radio"]')[1].click()); });
    await pick("v_decision", "I decline treatment today");
    ok("acne monthly: a decline offers a note", await shown("v_decline"));
    await p.check("#vf-v_accurate"); await p.fill('.vf-sign input[type="text"]', "Ari Chen");
    await p.click(".vf-go"); await p.waitForTimeout(600);
    ok("acne monthly: a decline can still be sent", !!LAST, await p.textContent(".vf-msg").catch(() => ""));
    const c2 = LAST && checkResponse(form("form_acne_monthly"), LAST, "2026-12-12");
    ok("server: a decline and stinging reach her as flags", c2 && !c2.reason && c2.flags.some((f) => f.id === "v_decision") && c2.flags.some((f) => f.id === "m_feel"), JSON.stringify(c2 && (c2.reason || c2.flags.map((f) => f.id))));
  }
  /* ── 2c) A consultation: online and in person show different sections ── */
  if (form("form_personal_consult")) {
    REQ = { items: [{ token: "1".repeat(32), form: form("form_personal_consult"), form_title: "Consult", previous: null }], name: "Sam Ortiz", email: "sam@example.com", note: null, profile: {}, visit: { date: "2026-12-14", services: [] } };
    await p.goto("https://lumevina.com/?x=5#form=" + "2".repeat(32), { waitUntil: "load" }); await p.waitForTimeout(2500);
    const sec = (t) => p.evaluate((t) => { const h = [...document.querySelectorAll(".vf-sec-h")].find((x) => x.textContent === t); return !!h && !h.closest(".vf-q").hidden; }, t);
    ok("consult: nothing about photos or testing until they say how they're meeting", !(await sec("Skin photos")) && !(await sec("In-person product testing")));
    await pick("c_mode", "Online");
    ok("consult: online shows the photo instructions and the online acknowledgment, not product testing", (await sec("Skin photos")) && (await sec("Online consultation")) && !(await sec("In-person product testing")));
    await pick("c_mode", "In person");
    ok("consult: in person shows product testing and chart photos instead", (await sec("In-person product testing")) && (await shown("photo_consent")) && !(await sec("Skin photos")));
    await pick("n_concerns", "Melasma or previously diagnosed pigmentation concerns");
    ok("consult: a pigmentation concern opens its own follow-ups", (await shown("n_pig_when")) && !(await shown("n_tight")));
  }

  /* ── 3) Her try-it preview: nothing is saved, she sees what would be flagged ── */
  LAST = null;
  const pv = await ctx.newPage(); pv.on("pageerror", (e) => errs.push("preview " + e.message));
  await pv.goto("https://lumevina.com/#formpreview=form_dermaplaning", { waitUntil: "load" }); await pv.waitForTimeout(3000);
  ok("preview: her draft opens as a client sees it", /Preview/.test(await pv.textContent(".vf-kick")) && /Dermaplaning/.test(await pv.textContent(".vf-title")));
  await pv.evaluate(() => { [...document.querySelectorAll('input[type="radio"][value="no"]')].forEach((x) => x.click()); const y = document.querySelector('input[name="vf-dp_iso"][value="yes"]'); y.click(); });
  await pv.fill("#vf-dp_iso_d", "Stopped in October"); await pv.check("#vf-agree_terms"); await pv.fill('.vf-sign input[type="text"]', "Test Client");
  await pv.click(".vf-go"); await pv.waitForTimeout(400);
  ok("preview: shows what would reach her, saves nothing", /What you'd see/.test(await pv.textContent(".vf-title")) && /isotretinoin/i.test(await pv.textContent(".vf-preview-flags")) && LAST === null);
  if (SHOTS) await pv.screenshot({ path: path.join(SHOTS, "preview-result.png") });

  /* ── 4) Studio: her preview, the editor keeps every rule, her review box ── */
  const sc = await browser.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }); await wire(sc, true);
  let SAVED = null, REVIEW = null;
  await sc.route(/functions\/v1\/studio$/, (r) => { const b = JSON.parse(r.request().postData() || "{}");
    const reply = (j) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(j) });
    if (b.action === "service_settings_set") { SAVED = b.value; return reply({ value: b.value }); }
    if (b.action === "form_review") { REVIEW = b; return reply({ id: b.id, reviewed_at: new Date().toISOString(), review_note: b.note, review_decision: b.decision, staff_answers: b.staff }); }
    if (b.action === "form_responses") return reply({ responses: [{ id: "11111111-2222-3333-4444-555555555555", form_id: "form_waxing", form_title: "Waxing Consent & Intake", name: "Maya Lopez", email: "maya@example.com",
      signed_at: "2026-12-09T18:00:00Z", for_date: "2026-12-10", questions: form("form_waxing").questions, answers: c1 ? c1.answers : {}, flags: c1 ? c1.flags : null, guardian: c1 ? c1.guardian : null, signed_name: "Maya Lopez" }] });
    return reply({}); });
  const st = await sc.newPage(); st.on("pageerror", (e) => errs.push("studio " + e.message));
  await st.goto("https://lumevina.com/dashboard.html#/tool/forms", { waitUntil: "load" }); await st.waitForTimeout(3500);
  const rows = await st.evaluate(() => [...document.querySelectorAll(".ss-form-row strong")].map((x) => x.textContent));
  ok("studio: every draft is in her forms list", DRAFTS.every((d) => rows.includes(d.title)), rows.join(" | "));
  await st.evaluate(() => { const r = [...document.querySelectorAll(".ss-form-row")].find((x) => /Waxing/.test(x.textContent)); [...r.querySelectorAll("button")].find((b) => b.textContent === "Preview").click(); });
  await st.waitForTimeout(300);
  const fp = await st.textContent(".fp-box");
  ok("studio preview: follow-ups say when they show", /Only if “Any known allergies/.test(fp));
  ok("studio preview: her own fields are listed separately", /Only you see this/.test(fp) && /parent or guardian confirmed present/i.test(fp));
  ok("studio preview: the guardian statement is shown", /If they're under 18/.test(fp));
  ok("studio preview: a Try it as a client button", !!(await st.$(".fp-try")));
  if (SHOTS) await st.screenshot({ path: path.join(SHOTS, "studio-preview.png") });
  await st.evaluate(() => { document.querySelector(".fp-x").click(); });
  await st.evaluate(() => { const r = [...document.querySelectorAll(".ss-form-row")].find((x) => /Waxing/.test(x.textContent)); [...r.querySelectorAll("button")].find((b) => b.textContent === "Edit").click(); });
  await st.waitForTimeout(400);
  ok("studio editor: a follow-up shows its rule", /Shows when “Any known allergies/.test(await st.textContent(".ss-qs")));
  await st.evaluate(() => { [...document.querySelectorAll("button")].find((b) => b.textContent === "Save form").click(); }); await st.waitForTimeout(800);
  const sw = SAVED && SAVED.forms.find((f) => f.id === "form_waxing"), dw = form("form_waxing");
  ok("studio editor: saving keeps every follow-up, choice rule, prefill and her own fields", sw && dw.questions.every((q) => { const s = sw.questions.find((x) => x.id === q.id);
    return s && JSON.stringify(s.when) === JSON.stringify(q.when) && JSON.stringify(s.exclusive) === JSON.stringify(q.exclusive) && s.prefill === q.prefill && !!s.staff === !!q.staff && JSON.stringify(s.appt) === JSON.stringify(q.appt); }),
    sw ? JSON.stringify(dw.questions.filter((q) => { const s = sw.questions.find((x) => x.id === q.id); return !s || JSON.stringify(s.when) !== JSON.stringify(q.when) || JSON.stringify(s.appt) !== JSON.stringify(q.appt); }).map((q) => q.id)) : "not saved");
  ok("studio editor: …and the guardian statement", sw && sw.guardian === dw.guardian);
  await st.waitForTimeout(500);
  await st.evaluate(() => { const d = document.querySelector(".ss-res details"); if (d) d.open = true; });
  ok("studio review: the guardian shows on the signed form", /Ana Lopez \(Mother\)/.test(await st.textContent(".ss-res").catch(() => "")));
  await st.evaluate(() => { const r = document.querySelector(".ss-res .sf-rev"); r.querySelector('input[value="proceed"]').click(); r.querySelector('input[type="radio"][value="yes"]').click(); r.querySelector("textarea:last-of-type").value = "Mom present."; [...r.querySelectorAll("button")].pop().click(); });
  await st.waitForTimeout(500);
  ok("studio review: saves her decision and her own fields", REVIEW && REVIEW.decision === "proceed" && REVIEW.staff && REVIEW.staff.p_guardian_here === "yes", JSON.stringify(REVIEW));
  if (SHOTS) { await (await st.$(".ss-res .sf-rev")).scrollIntoViewIfNeeded(); await st.screenshot({ path: path.join(SHOTS, "studio-review.png") }); }

  ok("no page errors", !errs.length, errs.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
