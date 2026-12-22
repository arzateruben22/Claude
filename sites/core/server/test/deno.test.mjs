/* The three functions as they go live: packed by tools/package.sh and started by Deno, which is what
   Supabase runs them with. Everything else in this folder runs the same code in Node, so this file
   looks at what can only go wrong here: the packed folder, npm:postgres and its encrypted line to the
   database under Deno, reading the environment, and answering through Deno.serve.

   It needs a deno program: the path in CORE_DENO, or "deno" on the path. Without one the test says
   that it was skipped. The first run fetches npm:postgres from the npm registry.

     CORE_DENO=/path/to/deno node --test sites/core/server/test/deno.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { start, STUB_KEYS } from "./harness-pg.mjs";
import { makePapers, openDoor } from "./tls.mjs";
import { barber } from "../../test/shops.mjs";
import { seedSql } from "../../tools/seed-sql.mjs";

const PACK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../tools/package.sh");
const SITE = "https://shop.example";
const DAY = 24 * 60 * 60 * 1000;

function findDeno() {
  const program = process.env.CORE_DENO || "deno";
  const asked = spawnSync(program, ["--version"], { encoding: "utf8" });
  if (!asked.error && asked.status === 0) return program;
  if (process.env.CORE_DENO) throw new Error("CORE_DENO does not lead to a deno program");
  return null;
}

const deno = findDeno();

const freePort = () => new Promise((resolve) => {
  const server = net.createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

/* One function in a program of its own, the way the platform runs it. */
async function run(folder, name, env) {
  const port = await freePort();
  const child = spawn(deno, ["run", "--allow-net", "--allow-env", "--allow-read", "--allow-sys", "--no-lock", "--no-check", path.join(folder, "supabase/functions", name, "index.mjs")],
    { cwd: folder, env: Object.assign({}, process.env, env, { DENO_SERVE_ADDRESS: "tcp:127.0.0.1:" + port, NO_COLOR: "1", DENO_NO_UPDATE_CHECK: "1" }) });
  const made = { log: "", stop: () => child.kill("SIGKILL") };
  await new Promise((resolve, reject) => {
    const hear = (data) => {
      made.log += data;
      if (/listening/i.test(made.log)) resolve();
    };
    child.stdout.on("data", hear);
    child.stderr.on("data", hear);
    child.on("exit", () => reject(new Error(name + " did not start: " + made.log)));
  });
  made.post = async (body, headers) => {
    const response = await fetch("http://127.0.0.1:" + port + "/functions/v1/" + name, { method: "POST", headers: Object.assign({ "content-type": "application/json", "cf-connecting-ip": "198.51.100.7" }, headers), body });
    return { status: response.status, body: await response.json() };
  };
  return made;
}

test("the three functions, packed and started by Deno: a booking, Stripe's event, the clock, and the database's certificate", { skip: !deno && "there is no deno here. Set CORE_DENO to its path", timeout: 90 * 1000 }, async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "core-deno-"));
  const clearUp = [() => fs.rmSync(home, { recursive: true, force: true })];
  t.after(async () => {
    for (const step of clearUp.reverse()) await step();
  });

  // The functions go by the real clock, so this rig does too.
  const shop = Object.assign(JSON.parse(JSON.stringify(barber())), { demo: false, demoPin: null, codes: [], privacyUrl: SITE + "/privacy" });
  const rig = await start(barber(), { at: new Date().toLocaleString("sv", { timeZone: shop.tz }).slice(0, 16) });
  await rig.db.clear();
  const sql = await rig.db.admin.reserve();
  await sql.unsafe(seedSql(shop, { email: "owner@example.com", name: "Pat O'Neil" }));
  sql.release();

  const site = path.join(home, "site");
  const folder = path.join(home, "functions");
  fs.mkdirSync(site);
  fs.writeFileSync(path.join(site, "shop.js"), "window.SHOP = " + JSON.stringify(shop) + ";\n");
  const packed = spawnSync("bash", [PACK, "--server", site, folder], { encoding: "utf8" });
  assert.equal(packed.status, 0, packed.stderr);

  const papers = makePapers(home);
  const door = papers ? await openDoor(papers.here) : null;
  if (door) clearUp.push(door.close);
  const env = {
    CORE_SHOP_ID: shop.id, CORE_SITE_URL: SITE, CORE_ALLOWED_ORIGINS: SITE, CORE_DB_URL: "postgres://core_app@localhost:" + (door ? door.port : 54329) + "/" + rig.db.name,
    CORE_LINK_KEY: "stub-link-key-0123456789-abcdefghij", CORE_CRON_SECRET: "stub-cron-secret-0123456789-abcdef",
    STRIPE_SECRET_KEY: STUB_KEYS.secretKey, STRIPE_PUBLISHABLE_KEY: STUB_KEYS.publishableKey, STRIPE_WEBHOOK_SECRET: STUB_KEYS.webhookSecret,
    CORE_ENV: "test", STRIPE_API_BASE: rig.stub.url
  };
  if (papers) env.CORE_DB_CA = papers.ca;
  const running = await Promise.all([
    run(folder, "api", env), run(folder, "stripe-webhook", env), run(folder, "cron", env),
    run(folder, "cron", Object.assign({}, env, papers ? { CORE_DB_CA: papers.otherCa } : {})), run(folder, "api", Object.assign({}, env, { CORE_LINK_KEY: "short" }))
  ]);
  const [api, hook, clock, strange, bare] = running;
  clearUp.push(() => running.forEach((one) => one.stop()));

  const call = async (op, args) => {
    const answer = await api.post(JSON.stringify({ op, args, shop: shop.id }));
    assert.equal(answer.body.ok, true, op + ": " + JSON.stringify(answer.body) + api.log);
    return answer.body;
  };
  const lines = [{ id: "cut" }];
  let slot = null;
  for (let i = 1; i < 9 && !slot; i += 1) slot = (await call("slots.day", { lines, date: new Date(Date.now() + DAY * i).toISOString().slice(0, 10) })).slots[0];
  const made = await call("book.start", { lines, slot: { start: slot.start, resourceId: slot.resourceId }, client: rig.someone(), agreed: true, idem: rig.idem() });
  assert.equal(made.booking.status, "pending");

  // The customer pays at Stripe, and Stripe tells the second function.
  const status = async () => (await rig.db.admin`select status from core.bookings`)[0].status;
  const [payment] = await rig.db.admin`select intent_id from core.payments`;
  rig.stub.confirm(payment.intent_id, "pm_card_visa");
  const event = rig.stub.signedEvent("payment_intent.succeeded", payment.intent_id);
  assert.deepEqual(await hook.post(event.body, { "stripe-signature": "t=1,v1=0" }), { status: 400, body: { ok: false } });
  assert.equal(await status(), "pending");
  assert.deepEqual(await hook.post(event.body, { "stripe-signature": event.signature }), { status: 200, body: { ok: true } }, hook.log);
  assert.equal(await status(), "confirmed");

  const secret = { "x-cron-secret": env.CORE_CRON_SECRET };
  const swept = await clock.post("{}", secret);
  assert.deepEqual([swept.status, swept.body.ok, swept.body.failed], [200, true, 0], clock.log);
  assert.deepEqual(await clock.post("{}"), { status: 400, body: { ok: false } });

  // Deno checks the certificate too. One that somebody else signed is refused, and the log says why.
  if (papers) {
    assert.equal((await strange.post("{}", secret)).status, 500);
    assert.match(strange.log, /certificate|UnknownIssuer/i);
  }
  // A setting that is too short closes the whole function. Its name is in the log and nowhere else.
  const shut = await bare.post("{}");
  assert.deepEqual([shut.status, shut.body.error.message], [500, "This server is not set up."]);
  assert.match(bare.log, /CORE_LINK_KEY/);
  assert.equal(JSON.stringify(shut.body).includes("CORE_"), false);
});
