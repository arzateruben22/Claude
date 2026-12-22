/* files.mjs against a stand-in for Supabase Storage. Then the two tools that make the files
   for going live, tools/seed-sql.mjs and tools/package.sh: the SQL runs on a fresh database,
   and the folders are made in a temporary place and looked at. */

import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeFiles } from "../files.mjs";
import { seedSql, sqlText } from "../../tools/seed-sql.mjs";
import { restaurant } from "../../test/shops.mjs";
import { freshDatabase } from "./pg.mjs";
import { API_VERSION } from "./stripe-stub.mjs";

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), "core-files-"));
after(() => fs.rmSync(HOME, { recursive: true, force: true }));

/* ---------- photos ---------- */

const ENV = { SUPABASE_URL: "https://storage.example/", SUPABASE_SERVICE_ROLE_KEY: "service_stub" };
const BASE = "https://storage.example/storage/v1";
const PHOTO = "cl_abc/ph_def.jpg";
const SHOWN = "gallery/ph_def.jpg";

/* answer: what the storage says to every call: a Response, a function that makes one, or an Error. */
function standIn(answer) {
  const calls = [];
  const send = async (url, request) => {
    calls.push({ url, method: request.method, headers: request.headers, body: request.body, redirect: request.redirect, signal: request.signal });
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(url) : answer.clone();
  };
  return { calls, files: makeFiles(ENV, { fetch: send }) };
}

test("no storage without its two settings", () => {
  assert.equal(makeFiles(null), null);
  assert.equal(makeFiles({ SUPABASE_URL: ENV.SUPABASE_URL }), null);
  assert.equal(makeFiles({ SUPABASE_SERVICE_ROLE_KEY: "service_stub" }), null);
});

/* The older key is a signed token, the newer one is not: storage reads the first from Authorization,
   and would refuse the second there. */
test("both kinds of key, under the name each one comes with, and each sent the way it wants", async () => {
  const older = "eyJhbGciOi.eyJyb2xlIjoi.c2lnbmVk";
  const newer = "sb_secret_stub";
  const url = { SUPABASE_URL: ENV.SUPABASE_URL };
  const cases = [
    [{ SUPABASE_SERVICE_ROLE_KEY: older }, older],
    [{ SUPABASE_SERVICE_ROLE_KEY: newer }, newer], // somebody put the new one where the old one was
    [{ SUPABASE_SECRET_KEY: newer }, newer],
    [{ SUPABASE_SECRET_KEYS: JSON.stringify({ default: newer, other: "sb_secret_other" }) }, newer],
    [{ SUPABASE_SECRET_KEYS: JSON.stringify({ photos: newer }) }, newer], // a project may give it another name
    [{ SUPABASE_SECRET_KEYS: newer }, newer],
    [{ SUPABASE_SECRET_KEYS: JSON.stringify({ default: newer }), SUPABASE_SERVICE_ROLE_KEY: older }, newer], // the older one may be switched off already
    [{ SUPABASE_SECRET_KEYS: "{}", SUPABASE_SERVICE_ROLE_KEY: older }, older],
    [{ SUPABASE_SECRET_KEYS: "not json {", SUPABASE_SERVICE_ROLE_KEY: older }, older]
  ];
  for (const [settings, key] of cases) {
    let headers = null;
    const files = makeFiles(Object.assign({}, settings, url), { fetch: async (address, request) => {
      headers = new Headers(request.headers);
      return Response.json({ Id: "1" });
    } });
    await files.put(PHOTO, new Uint8Array([1]), "image/jpeg");
    assert.deepEqual([headers.get("apikey"), headers.get("authorization")], [key, key === older ? "Bearer " + older : null], JSON.stringify(settings));
    await files.copy(PHOTO, SHOWN);
    assert.deepEqual([headers.get("apikey"), headers.has("authorization"), headers.get("content-type")], [key, key === older, "application/json"]);
  }
  for (const nothing of ["{}", "[]", "null", "{\"default\":5}", "not json"]) assert.equal(makeFiles(Object.assign({ SUPABASE_SECRET_KEYS: nothing }, url)), null, nothing);
});

test("a photo is put in the closed bucket, one that is shown in the open one", async () => {
  const { calls, files } = standIn(Response.json({ Id: "1" }));
  const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
  assert.deepEqual(await files.put(PHOTO, bytes, "image/jpeg"), { path: PHOTO });
  assert.deepEqual(await files.put(SHOWN, bytes, "image/jpeg"), { path: SHOWN });
  assert.deepEqual(calls.map((call) => [call.method, call.url]), [["POST", BASE + "/object/core-private/" + PHOTO], ["POST", BASE + "/object/core-public/" + SHOWN]]);
  assert.equal(calls[0].body, bytes);
  assert.deepEqual([calls[0].headers["Content-Type"], calls[0].headers["x-upsert"], calls[0].headers["cache-control"]], ["image/jpeg", "true", "max-age=0"]);
  assert.equal(calls[0].headers.Authorization, "Bearer service_stub");
  assert.equal(calls[0].redirect, "manual", "the key is not carried to another address");
  assert.ok(calls[0].signal instanceof AbortSignal);
});

test("an address works for five minutes. One in the open bucket needs no question", async () => {
  const { calls, files } = standIn(Response.json({ signedURL: "/object/sign/core-private/" + PHOTO + "?token=t" }));
  assert.equal(await files.url(PHOTO), BASE + "/object/sign/core-private/" + PHOTO + "?token=t");
  assert.equal(calls[0].url, BASE + "/object/sign/core-private/" + PHOTO);
  assert.deepEqual(JSON.parse(calls[0].body), { expiresIn: 300 });
  assert.equal(await files.url(SHOWN), BASE + "/object/public/core-public/" + SHOWN);
  assert.equal(calls.length, 1);
});

test("a photo that is not there has no address, and removing it is fine", async () => {
  for (const missing of [Response.json({}, { status: 404 }), Response.json({ statusCode: "404", error: "not_found" }, { status: 400 })]) {
    const { files } = standIn(missing);
    assert.equal(await files.url(PHOTO), null);
    await files.remove(PHOTO);
  }
});

test("an address that goes somewhere else is refused", async () => {
  for (const signedURL of ["https://evil.example/x", "/object/sign/core-public/x", "//evil.example", undefined, 5]) {
    const { files } = standIn(Response.json({ signedURL }));
    await assert.rejects(files.url(PHOTO), { code: "files" });
  }
});

test("copy and remove name both buckets", async () => {
  const { calls, files } = standIn(Response.json({}));
  assert.deepEqual(await files.copy(PHOTO, SHOWN), { path: SHOWN });
  assert.deepEqual([calls[0].method, calls[0].url, JSON.parse(calls[0].body)], ["POST", BASE + "/object/copy", { bucketId: "core-private", sourceKey: PHOTO, destinationKey: SHOWN, destinationBucket: "core-public" }]);
  await files.remove(SHOWN);
  assert.deepEqual([calls[1].method, calls[1].url, JSON.parse(calls[1].body)], ["DELETE", BASE + "/object/core-public", { prefixes: [SHOWN] }]);
});

test("only the paths the operations make, and only what is in them", async () => {
  const { calls, files } = standIn(Response.json({}));
  const bytes = new Uint8Array([1]);
  for (const bad of ["", null, "a.jpg", "../x/a.jpg", "a/../b.jpg", "a/b/c.jpg", "/a/b.jpg", "a/b.svg", "a/b.jpg?x", "a/b%2f.jpg", "a/b.jpg/", "a b/c.jpg"]) {
    await assert.rejects(files.put(bad, bytes, "image/jpeg"), { code: "files", status: 400 }, String(bad));
    await assert.rejects(files.url(bad), { code: "files" });
    await assert.rejects(files.remove(bad), { code: "files" });
    await assert.rejects(files.copy(PHOTO, bad), { code: "files" });
  }
  await assert.rejects(files.put(PHOTO, bytes, "image/png"), { code: "files" });
  await assert.rejects(files.put(PHOTO, bytes, "text/html"), { code: "files" });
  await assert.rejects(files.put(PHOTO, new Uint8Array(0), "image/jpeg"), { code: "files" });
  await assert.rejects(files.put(PHOTO, "text", "image/jpeg"), { code: "files" });
  assert.equal(calls.length, 0);
});

test("a failure says what and the status, never the key, the path or the storage's words", async () => {
  const bytes = new Uint8Array([1]);
  for (const [answer, status] of [[Response.json({ message: "secret words " + PHOTO }, { status: 403 }), 403], [new Response("<html>", { status: 502 }), 502], [new Error("connect service_stub " + PHOTO), 0]]) {
    const { files } = standIn(answer);
    for (const job of [() => files.put(PHOTO, bytes, "image/jpeg"), () => files.url(PHOTO), () => files.copy(PHOTO, SHOWN), () => files.remove(PHOTO)]) {
      await assert.rejects(job, (err) => {
        assert.deepEqual([err.code, err.status], ["files", status]);
        assert.equal(/service_stub|cl_abc|secret|connect/.test(err.message + JSON.stringify(err)), false, err.message);
        return true;
      });
    }
  }
});

/* ---------- the first rows of a new shop ---------- */

const OWNER = { email: "Owner@Example.com", name: "Pat O'Neil" };
const liveShop = (more) => Object.assign(JSON.parse(JSON.stringify(restaurant())), { demo: false }, more);

test("seed-sql: the shop, its owner and what is counted, and running it twice changes no count", async () => {
  const db = await freshDatabase("seed");
  try {
    const shop = liveShop();
    const counted = shop.items.filter((item) => Number.isInteger(item.stock) && !item.pool).concat((shop.pools || []).filter((pool) => Number.isInteger(pool.stock)));
    assert.ok(counted.length, "the sample restaurant counts something");
    const sql = await db.admin.reserve();
    await sql.unsafe(seedSql(shop, OWNER));
    const [first] = await sql`select id, email, name, role, active from core.staff`;
    assert.deepEqual([first.email, first.name, first.role, first.active], ["owner@example.com", "Pat O'Neil", "owner", true]);
    assert.match(first.id, /^st_[a-z2-7]{20}$/);
    const rows = await sql`select id, "left" from core.stock order by id`;
    assert.deepEqual(rows.map((row) => [row.id, row.left]), counted.map((thing) => [thing.id, thing.stock]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    assert.equal((await sql`select count(*)::int as n from core.shops where id = ${shop.id} and shop_id = ${shop.id}`)[0].n, 1);

    // A dish was sold and the owner was switched off. A second run brings back the owner only.
    await sql`update core.stock set "left" = 1 where id = ${counted[0].id}`;
    await sql`update core.staff set active = false`;
    await sql.unsafe(seedSql(shop, OWNER));
    assert.equal((await sql`select "left" from core.stock where id = ${counted[0].id}`)[0].left, 1);
    assert.deepEqual((await sql`select id, active from core.staff`).map((row) => [row.id, row.active]), [[first.id, true]]);

    // Another shop does not go into the same database.
    await assert.rejects(sql.unsafe(seedSql(liveShop({ id: "another-shop" }), OWNER)), /another shop/);
    await sql.unsafe("rollback");
    assert.equal((await sql`select count(*)::int as n from core.shops`)[0].n, 1);
    sql.release();
  } finally {
    await db.drop();
  }
});

test("seed-sql: refuses a demo, a wrong shop.js and an address that is not one", () => {
  assert.throws(() => seedSql(restaurant(), OWNER), /demo/);
  assert.throws(() => seedSql(liveShop({ tz: "Nowhere" }), OWNER), /shop\.js/);
  for (const email of ["", "nobody", "a@b", "a'@example.com", "a@example.com; drop table x"]) assert.throws(() => seedSql(liveShop(), { email, name: "Pat" }), /email/, email);
  assert.throws(() => seedSql(liveShop(), { email: "a@example.com", name: " " }), /name/);
  assert.throws(() => seedSql(liveShop(), { email: "a@example.com", name: "Pat\n-- x" }), /control/);
});

test("seed-sql: a quote is doubled and a backslash is only a backslash", () => {
  assert.equal(sqlText("O'Neil"), "'O''Neil'");
  assert.equal(sqlText("\\'); drop table x; --"), "'\\''); drop table x; --'");
});

function run(command, ...args) {
  const done = spawnSync(command, args, { encoding: "utf8" });
  return { code: done.status, out: done.stdout, err: done.stderr };
}

const seedTool = (...args) => run("node", path.join(CORE, "tools/seed-sql.mjs"), ...args);
const pack = (...args) => run("bash", path.join(CORE, "tools/package.sh"), ...args);

/* A small site next to a core, the way they are in the repository: sites/<id> and sites/core. */
let siteCount = 0;
function makeSite(shop, more = {}) {
  siteCount += 1;
  const sites = path.join(HOME, "sites" + siteCount);
  const folder = path.join(sites, "shop");
  fs.cpSync(path.join(CORE, "example"), folder, { recursive: true });
  for (const name of fs.readdirSync(folder)) {
    if (!/\.(html|js)$/.test(name)) continue;
    const file = path.join(folder, name);
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/(["'])\.\.\/(?=[a-z-]+\.js|console\/)/g, "$1../core/"));
  }
  if (shop) fs.appendFileSync(path.join(folder, "shop.js"), "\nObject.assign(window.SHOP, " + JSON.stringify(shop) + ");\n");
  for (const [name, change] of Object.entries(more)) {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof change === "function" ? change(fs.readFileSync(file, "utf8")) : change);
  }
  return folder;
}

const newOut = () => path.join(HOME, "out" + (siteCount += 1));
const LIVE = { demo: false, demoPin: null, codes: [], privacyUrl: "https://shop.example/privacy" };

test("seed-sql: writes a file only the person can read, outside git or ignored by it", () => {
  const site = makeSite(LIVE);
  const file = path.join(HOME, "seed.sql");
  const done = seedTool(site, "--email", OWNER.email, "--name", OWNER.name, "--out", file);
  assert.equal(done.code, 0, done.err);
  assert.match(fs.readFileSync(file, "utf8"), /insert into core\.staff/);
  assert.equal(fs.statSync(file).mode & 0o077, 0);
  assert.equal((done.out + done.err).toLowerCase().includes("owner@example.com"), false);

  const repo = path.join(HOME, "repo");
  fs.mkdirSync(repo);
  assert.equal(run("git", "init", "-q", repo).code, 0);
  const taken = seedTool(site, "--email", OWNER.email, "--name", "Pat", "--out", path.join(repo, "seed.sql"));
  assert.equal(taken.code, 1);
  assert.match(taken.err, /Git does not ignore/);
  assert.equal(fs.existsSync(path.join(repo, "seed.sql")), false);
  assert.equal(seedTool(site).code, 1);
  assert.match(seedTool(path.join(CORE, "example"), "--email", OWNER.email, "--name", "Pat").err, /demo/);
});

/* ---------- a folder to put online ---------- */

const everything = (folder) => fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => path.relative(folder, path.join(one.parentPath || one.path, one.name)));

test("package.sh: a demo becomes a folder that stands by itself, and every page keeps noindex", () => {
  const out = newOut();
  const done = pack(makeSite(null, { ".env": "X=1", "notes.md": "private notes" }), out);
  assert.equal(done.code, 0, done.err);
  const files = everything(out);
  for (const name of ["index.html", "owner.html", "shop.js", "core/core.js", "core/engine.js", "core/parts.js", "core/live.js"]) assert.ok(files.includes(name), name);
  assert.deepEqual(files.filter((name) => /\.md$|\.mjs$|\.sql$|(^|\/)\.|^core\/(server|test|tools|example)\//.test(name)), []);
  for (const name of files.filter((one) => one.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(out, name), "utf8");
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.equal(html.includes("../"), false, name);
  }
  assert.match(fs.readFileSync(path.join(out, "app.js"), "utf8"), /"core\/console\/console\.js"/);
  assert.match(pack(makeSite(null), out).err, /not empty/);
});

test("package.sh: a live site gets its two public settings, and the repository never sees them", () => {
  const site = makeSite(LIVE);
  for (const name of ["index.html", "owner.html"]) fs.writeFileSync(path.join(site, name), fs.readFileSync(path.join(site, name), "utf8").replace(/<p class="demo">.*<\/p>/, ""));
  const before = fs.readFileSync(path.join(site, "shop.js"), "utf8");
  const live = path.join(HOME, "live.json");
  const settings = { api: "https://functions.example/functions/v1/api", stripeKey: "pk_test_stub" };
  fs.writeFileSync(live, JSON.stringify(settings));
  const out = newOut();
  const done = pack(site, out, "--public", "--live", live);
  assert.equal(done.code, 0, done.err);
  const box = {};
  new Function("window", fs.readFileSync(path.join(out, "shop.js"), "utf8"))(box);
  assert.deepEqual(box.SHOP.live, settings);
  assert.equal(fs.readFileSync(path.join(site, "shop.js"), "utf8"), before);
  // Search engines may list the shop, never the pages that belong to one person.
  const isHidden = (name) => /noindex/.test(fs.readFileSync(path.join(out, name), "utf8"));
  assert.deepEqual([isHidden("index.html"), isHidden("owner.html"), isHidden("account.html"), isHidden("order.html"), isHidden("gift.html")], [false, true, true, true, true]);

  const wrong = [
    [Object.assign({}, settings, { api: "http://functions.example" }), /https/], [Object.assign({}, settings, { stripeKey: "sk_test_stub" }), /publishable/],
    [Object.assign({}, settings, { secret: "x" }), /only/], ["not json", /JSON/]
  ];
  for (const [value, words] of wrong) {
    fs.writeFileSync(live, typeof value === "string" ? value : JSON.stringify(value));
    const place = newOut();
    const refused = pack(site, place, "--live", live);
    assert.equal(refused.code, 1);
    assert.match(refused.err, words);
    assert.equal(fs.existsSync(place), false, "half a folder is not left behind");
  }
  fs.writeFileSync(live, JSON.stringify(settings));
  assert.match(pack(makeSite({ codes: [{ code: "SPRING", percent: 10 }], demo: false, privacyUrl: LIVE.privacyUrl }), newOut(), "--live", live).err, /discount codes/);
  assert.match(pack(makeSite(null), newOut(), "--live", live).err, /this is a demo\. .*can not be live/);
});

test("package.sh: refuses a site that is not ready or that asks for something outside its folder", () => {
  const add = (what) => (html) => html.replace("</body>", what + "</body>");
  const cases = [
    ["index.html", (html) => html.replace(/<meta name="robots"[^>]*>/, ""), /robots/],
    ["index.html", (html) => html.replace(/\$6\.50/g, "$7"), /price/],
    ["index.html", add("<img src=\"../other/photo.jpg\" alt=\"\">"), /outside the folder/],
    ["index.html", add("<img src=\"missing.jpg\" alt=\"\">"), /not there/],
    ["index.html", add("<a href=\"/about.html\">About</a>"), /top of the address/],
    ["index.html", add("<img srcset=\"a.jpg 1x, ../../b.jpg 2x\" alt=\"\">"), /outside the folder/],
    ["style.css", (css) => css + "\nbody { background: url(../../x.png); }", /outside the folder/],
    ["app.js", (js) => js + "\nfetch(\"../../secret.json\");", /outside the folder/],
    ["index.html", (html) => html.replace(/(<script defer src="shop.js"><\/script>)([\s\S]*?)(<script defer src="app.js">)/, "$2$1$3"), /shop\.js before/],
    ["app.js", (js) => js.replace("core/console/console.js", "core/parts.js"), /console\.js/]
  ];
  for (const [name, change, words] of cases) {
    const out = newOut();
    const done = pack(makeSite(null, { [name]: change }), out);
    assert.equal(done.code, 1, String(words));
    assert.match(done.err, words);
    assert.equal(fs.existsSync(out), false);
  }
  const linked = makeSite(null);
  fs.symlinkSync("/etc/hostname", path.join(linked, "name.txt"));
  assert.match(pack(linked, newOut()).err, /link to another file/);
  const noOwner = makeSite(null);
  fs.rmSync(path.join(noOwner, "owner.html"));
  fs.writeFileSync(path.join(noOwner, "index.html"), fs.readFileSync(path.join(noOwner, "index.html"), "utf8").replace(/ *<a href="owner\.html">Owner<\/a>/, ""));
  for (const name of ["account.html", "gift.html", "order.html"]) fs.writeFileSync(path.join(noOwner, name), fs.readFileSync(path.join(noOwner, name), "utf8").replace(/ *<a href="owner\.html">Owner<\/a>/, ""));
  assert.match(pack(noOwner, newOut()).err, /owner\.html/);
  assert.equal(pack(path.join(HOME, "nothing"), newOut()).code, 1);
  assert.equal(pack().code, 2);
});

/* A real shop that has not said yes to everything yet: some facts empty, some with a stand-in. */
const PREVIEW = {
  demo: false, preview: true, codes: [], phone: null, email: null, policy: null, sample: { policy: { type: "none" } },
  confirm: { prices: false, hours: true, cards: false }
};

test("a preview does not go live, by any door, and the sentence says what the shop still has to confirm", () => {
  const quiet = (html) => html.replace(/<p class="demo">.*<\/p>/, "").replace(/demo/gi, "site");
  const site = makeSite(PREVIEW, { "index.html": quiet, "owner.html": quiet });
  const live = path.join(HOME, "preview.json");
  fs.writeFileSync(live, JSON.stringify({ api: "https://functions.example/functions/v1/api", stripeKey: "pk_test_stub" }));
  const file = path.join(HOME, "preview.sql");
  const doors = {
    "--live": pack(site, newOut(), "--live", live), "--server": pack("--server", site, newOut()), "--public": pack(site, newOut(), "--public"),
    "--check": pack("--check", site), "seed-sql": seedTool(site, "--email", OWNER.email, "--name", "Pat", "--out", file)
  };
  for (const [door, done] of Object.entries(doors)) {
    assert.equal(done.code, 1, door + done.out);
    assert.match(done.err, /still has to confirm: prices, cards\./, door);
    assert.match(done.err, /stand-in for: policy\./, door);
    assert.match(done.err, /Still empty: phone, email, privacyUrl\./, door);
  }
  assert.equal(fs.existsSync(file), false);
  // To show it to the shop it may be put together, with the same sentence as a note.
  const shown = pack(site, newOut());
  assert.equal(shown.code, 0, shown.err);
  assert.match(shown.err, /NOTE .*still has to confirm: prices, cards\./);
  // Taking preview out does not make a no into a yes, and all of them are named, not only the first.
  assert.match(pack("--server", makeSite(Object.assign({}, PREVIEW, { preview: false, sample: null })), newOut()).err, /still has to confirm: prices, cards\./);
  assert.match(pack("--server", makeSite(Object.assign({}, PREVIEW, { confirm: {}, sample: null, phone: "+15550100100" })), newOut()).err, /still a preview.*Still empty/);
});

test("package.sh: a real shop without --live would show an error to everybody, so that is said here", () => {
  assert.match(pack(makeSite(LIVE), newOut()).err, /--live/);
});

test("package.sh --check: says what is missing and makes nothing", () => {
  const quiet = (html) => html.replace(/<p class="demo">.*<\/p>/, "").replace(/demo/gi, "site");
  const ready = pack("--check", makeSite(LIVE, { "index.html": quiet, "owner.html": quiet }));
  assert.equal(ready.code, 0, ready.err);
  assert.match(ready.out, /ready to go live/i);
  assert.match(ready.err, /NOTE {2}account\.html still says ".*demo/i, "a word that was forgotten is pointed out");
  assert.equal(/index\.html/.test(ready.err), false);
  assert.match(pack("--check", makeSite(Object.assign({}, LIVE, { hours: null, policy: null }))).err, /NOTE {2}Still empty in shop\.js: hours, .*policy.*nobody can pick a time/, "an answer that was forgotten is pointed out too");
  const not = pack("--check", makeSite({ demo: false, codes: [{ code: "SPRING", percent: 10 }] }));
  assert.equal(not.code, 1);
  assert.match(not.err, /privacyUrl/);
  assert.match(not.err, /discount codes/);
  assert.match(pack("--check", makeSite(null)).err, /demo/);
  assert.equal(pack("--check").code, 2);
});

test("package.sh: a site at the top of a folder full of other things takes only what is its own", () => {
  const top = path.join(HOME, "top");
  fs.cpSync(makeSite(null), top, { recursive: true });
  for (const name of fs.readdirSync(top)) {
    const file = path.join(top, name);
    if (/\.(html|js)$/.test(name)) fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/(["'])\.\.\/core\//g, "$1sites/core/"));
  }
  fs.mkdirSync(path.join(top, "sites/other"), { recursive: true });
  for (const name of ["server", "tools", "console", "kit"]) fs.cpSync(path.join(CORE, name), path.join(top, "sites/core", name), { recursive: true, filter: (from) => !from.includes("node_modules") && !from.endsWith("/test") });
  for (const name of fs.readdirSync(CORE)) if (name.endsWith(".js")) fs.copyFileSync(path.join(CORE, name), path.join(top, "sites/core", name));
  const extra = {
    "sites/other/index.html": "<html>", "private/plan.txt": "not for anyone", "everything.zip": "x", "notes.txt": "x", "sw.js": "/* clears an old worker */",
    "img/a.png": "x", "img/b.png": "x", "fonts/c.woff2": "x", "app.js": fs.readFileSync(path.join(top, "app.js"), "utf8") + "\nconst pictures = [\"img/\" + 1];\n",
    "style.css": fs.readFileSync(path.join(top, "style.css"), "utf8") + "\n@font-face { font-family: X; src: url(fonts/c.woff2); }\n"
  };
  for (const [name, text] of Object.entries(extra)) {
    fs.mkdirSync(path.dirname(path.join(top, name)), { recursive: true });
    fs.writeFileSync(path.join(top, name), text);
  }
  const own = (...args) => run("bash", path.join(top, "sites/core/tools/package.sh"), ...args);
  const out = newOut();
  const done = own(top, out);
  assert.equal(done.code, 0, done.err);
  const files = everything(out);
  assert.deepEqual(files.filter((name) => !name.startsWith("core/")).sort(),
    ["account.html", "app.js", "fonts/c.woff2", "gift.html", "img/a.png", "img/b.png", "index.html", "order.html", "owner.html", "shop.js", "style.css", "sw.js"]);
  assert.ok(files.includes("core/core.js"));
  assert.match(fs.readFileSync(path.join(out, "index.html"), "utf8"), /"core\/core\.js"/);
  assert.equal(files.some((name) => /\.(html|js)$/.test(name) && !name.startsWith("core/") && fs.readFileSync(path.join(out, name), "utf8").match(/["'(]sites\/core/)), false);
  // The same checks as for any other site.
  fs.writeFileSync(path.join(top, "gift.html"), fs.readFileSync(path.join(top, "gift.html"), "utf8").replace(/<meta name="robots"[^>]*>/, ""));
  const refused = newOut();
  assert.match(own(top, refused).err, /robots/);
  assert.equal(fs.existsSync(refused), false);
  assert.match(own(top, path.join(top, "new")).err, /inside the site/);
});

test("package.sh --server: the functions with this shop's facts, and nothing that is not needed", async () => {
  const site = makeSite(LIVE);
  const out = newOut();
  const done = pack("--server", site, out);
  assert.equal(done.code, 0, done.err);
  const files = everything(out);
  for (const name of ["config.toml", "functions/api/index.mjs", "functions/stripe-webhook/index.mjs", "functions/cron/index.mjs", "functions/_shared/start.mjs", "functions/_shared/shop.js", "functions/_shared/core/server/http.mjs"]) assert.ok(files.includes("supabase/" + name), name);
  assert.deepEqual(files.filter((name) => /demo|seed|store-local|parts|console|test|schema/.test(name)), []);
  assert.equal(fs.readFileSync(path.join(out, "supabase/functions/_shared/shop.js"), "utf8"), fs.readFileSync(path.join(site, "shop.js"), "utf8"));

  // Every file that is asked for is there.
  for (const name of files.filter((one) => /\.(mjs|js)$/.test(one))) {
    const text = fs.readFileSync(path.join(out, name), "utf8");
    for (const [, asked] of text.matchAll(/^import (?:[^"]*from )?"(\.[^"]+)";$/gm)) assert.ok(fs.existsSync(path.resolve(out, path.dirname(name), asked)), name + " asks for " + asked);
  }
  const loaded = await import(path.join(out, "supabase/functions/_shared/core/server/http.mjs"));
  assert.equal(typeof loaded.handle, "function");
  const toml = fs.readFileSync(path.join(out, "supabase/config.toml"), "utf8");
  assert.equal(toml.match(/^verify_jwt = false$/gm).length, 3);
  assert.match(pack("--server", path.join(CORE, "example"), newOut()).err, /demo/);
});

/* ---------- the README ---------- */

/* What a new Supabase project has and plain Postgres does not, as small as it can be. */
const PROJECT = `
  create schema vault; create schema cron; create schema net;
  create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(new_secret text, new_name text) returns uuid language sql as 'insert into vault.secrets (name, secret) values (new_name, new_secret) returning id';
  create function vault.update_secret(secret_id uuid, new_secret text) returns void language sql as 'update vault.secrets set secret = new_secret where id = secret_id';
  create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(text, text, text) returns bigint language sql as 'insert into cron.job values ($1, $2, $3); select 1::bigint';
  create function cron.unschedule(text) returns boolean language sql as 'delete from cron.job where jobname = $1; select true';
  create table net._http_response (id bigint, status_code int, content text, created timestamptz);
  create table net.asked (url text, body jsonb, headers jsonb, timeout_milliseconds int);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
    language sql as 'insert into net.asked values (url, body, headers, timeout_milliseconds); select 1::bigint';`;

test("README: every piece of SQL in it runs, in the order it is in, and does what it says", async () => {
  const text = fs.readFileSync(path.join(CORE, "README.md"), "utf8");
  const pieces = Array.from(text.matchAll(/```sql\n([\s\S]*?)```/g), (found) => found[1]);
  assert.equal(pieces.length, 7);
  const [secrets, clock, answers, reach, empty, stop, renew] = pieces;
  const db = await freshDatabase("readme");
  try {
    const sql = await db.admin.reserve();
    await sql.unsafe(PROJECT);
    const vault = async (name) => (await sql`select decrypted_secret from vault.decrypted_secrets where name = ${name}`)[0].decrypted_secret;
    const inBook = async () => (await sql`select rolpassword from pg_authid where rolname = 'core_app'`)[0].rolpassword;

    // The role belongs to the whole server and other tests sign in with it, so this is taken back at the end.
    await sql.unsafe("begin");
    await sql.unsafe(secrets);
    const [password, secret] = [await vault("core_app password"), await vault("core cron secret")];
    assert.match(password, /^[0-9a-f]{64}$/);
    assert.match(secret, /^[0-9a-f]{64}$/);
    assert.notEqual(password, secret);
    const hashed = await inBook();
    assert.ok(hashed);
    await sql.unsafe(renew);
    assert.notEqual(await vault("core_app password"), password);
    assert.notEqual(await inBook(), hashed);

    await sql.unsafe(clock.replace(/create extension[^\n]*\n/g, ""));
    const [job] = await sql`select * from cron.job`;
    assert.equal(job.schedule, "* * * * *");
    assert.equal(job.command.includes(secret), false, "the secret is not in the job");
    await sql.unsafe(job.command);
    const [asked] = await sql`select * from net.asked`;
    assert.deepEqual([asked.url, asked.headers["x-cron-secret"], asked.headers["Content-Type"]], ["https://PROJECT.supabase.co/functions/v1/cron", secret, "application/json"]);
    await sql.unsafe(answers);
    assert.deepEqual({ ...(await sql.unsafe(reach))[0] }, { vault: false, net: false, cron: false, public: false, visitor: false, signed_in: false });
    await sql.unsafe(stop);
    assert.equal((await sql`select * from cron.job`).length, 0);

    const shop = liveShop();
    await sql.unsafe(seedSql(shop, OWNER).replace(/^(begin|commit);$/gm, ""));
    await sql`insert into core.clients (id, shop_id, name) values ('cl_1', ${shop.id}, 'Cleo Sample')`;
    await sql.unsafe(empty);
    const left = await sql`select (select count(*)::int from core.clients) as clients, (select count(*)::int from core.staff) as staff, (select count(*)::int from core.shops) as shops, (select count(*)::int from core.stock) > 0 as stock`;
    assert.deepEqual({ ...left[0] }, { clients: 0, staff: 1, shops: 1, stock: true });
    await sql.unsafe("rollback");
    sql.release();
  } finally {
    await db.drop();
  }
});

test("README: it names every setting, and the events are the ones the adapter knows", () => {
  const text = fs.readFileSync(path.join(CORE, "README.md"), "utf8");
  const http = fs.readFileSync(path.join(CORE, "server/http.mjs"), "utf8");
  const names = Array.from(http.matchAll(/^  ([A-Z][A-Z_]+): \(?(?:text|areOrigins|isAppDatabase|isSecret)/gm), (found) => found[1]);
  assert.ok(names.length > 10);
  for (const name of names) if (!["CORE_IP_HEADER", "CORE_ENV", "STRIPE_API_BASE"].includes(name)) assert.ok(text.includes("`" + name + "`"), name);
  assert.ok(text.includes("`" + API_VERSION + "`"));
  const events = Array.from(text.matchAll(/^ {3}- `([a-z_.]+)`$/gm), (found) => found[1]);
  assert.equal(new Set(events).size, events.length);
  assert.ok(text.includes(" " + events.length + " events"), "the check says how many");
  // The object that an event carries is what the adapter reads. Every kind it reads has an event, and no event is of another kind.
  const gateway = fs.readFileSync(path.join(CORE, "server/gateway-stripe.mjs"), "utf8");
  const reads = gateway.slice(gateway.indexOf("async function idsIn("), gateway.indexOf("async function event("));
  const kinds = Array.from(reads.matchAll(/case "([a-z_]+)":/g), (found) => found[1]).sort();
  assert.ok(kinds.length >= 8);
  const kindOf = (event) => (event.startsWith("charge.dispute.") ? "dispute" : event.startsWith("customer.subscription.") ? "subscription" : event.split(".")[0]);
  assert.deepEqual([...new Set(events.map(kindOf))].sort(), kinds);
});

test("README: the commands in it are ones the tools know, and the promises of its checks hold", async () => {
  const text = fs.readFileSync(path.join(CORE, "README.md"), "utf8");
  for (const [, tool] of text.matchAll(/sites\/core\/(tools\/[\w-]+\.\w+)/g)) assert.ok(fs.existsSync(path.join(CORE, tool)), tool);
  const known = pack().err + fs.readFileSync(path.join(CORE, "tools/seed-sql.mjs"), "utf8");
  for (const line of text.matchAll(/(?:package\.sh|seed-sql\.mjs)[^`\n]*/g)) for (const [option] of line[0].matchAll(/--[a-z]+/g)) assert.ok(known.includes(option), option);
  // What it says the server answers is what the server answers.
  const says = fs.readFileSync(path.join(CORE, "server/http.mjs"), "utf8");
  for (const words of ["This server is not set up.", "Something went wrong on our side", "That shop is not here.", "CORE_DB_CA is not set"]) assert.ok(text.includes(words) && says.includes(words), words);
  // Every step has its check, and nothing in here is a key.
  const steps = text.slice(text.indexOf("## Going live"), text.indexOf("## The list, once more")).split(/^### /m).slice(1);
  assert.equal(steps.length, 12);
  for (const step of steps) assert.match(step, /\*\*Check/, step.split("\n")[0]);
  assert.equal(/[sr]k_(live|test)_[A-Za-z0-9]|whsec_[A-Za-z0-9]|sb_secret_[A-Za-z0-9]/.test(text), false);
  assert.equal(text.includes("\u2014"), false);
});
