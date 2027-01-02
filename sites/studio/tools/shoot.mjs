/* Takes every picture the showcase uses, from the built copy, so that what stands on the wall is what opens.

     bash sites/studio/build.sh --no-pictures
     node sites/studio/tools/shoot.mjs                 everything
     node sites/studio/tools/shoot.mjs the-room route  these sites only
     node sites/studio/tools/shoot.mjs behind both     the pictures of the second section only (behind-5: one of them)
     bash sites/studio/build.sh

   It stops with a list when a site throws an error or a picture came out as one flat color. Look at every strip
   and slice afterwards: strip in work.js says where the phone picture is cut, slice where the 1024 wide one is. */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const studio = path.resolve(here, "..");
const dist = process.env.STUDIO_OUT || path.join(studio, "dist");
const shots = path.join(studio, "shots");
fs.mkdirSync(shots, { recursive: true });

globalThis.window = globalThis;
require(path.join(dist, "work.js")); // the built one: a public copy lists other sites
require(path.join(studio, "links.js"));
const { STUDIO, STUDIO_LINKS: links } = globalThis;

const asked = process.argv.slice(2);
const everything = asked.length === 0;
const wantsBehind = everything || asked.some((word) => /^behind(-\d+)?$/.test(word));
const wantsBoth = everything || asked.includes("both");
const sites = links.styles.filter((s) => s.pages.length && (everything || asked.includes(s.id)));

const TYPES = { html: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json", webmanifest: "application/manifest+json", svg: "image/svg+xml",
  png: "image/png", jpg: "image/jpeg", webp: "image/webp", woff2: "font/woff2", mp4: "video/mp4" };
const server = http.createServer((ask, answer) => {
  let file = path.join(dist, decodeURIComponent(ask.url.split("?")[0]));
  if (!file.startsWith(dist)) { answer.writeHead(403); return answer.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  fs.readFile(file, (err, data) => {
    if (err) { answer.writeHead(404); return answer.end(); }
    answer.writeHead(200, { "content-type": TYPES[path.extname(file).slice(1)] || "application/octet-stream" });
    answer.end(data);
  });
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}/`;

const problems = [];
const browser = await chromium.launch();
const context = async (width, height, scale) => {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/Los_Angeles", locale: "en-US",
    hasTouch: width < 700, isMobile: width < 700 });
  c.setDefaultTimeout(90000);
  await c.route("**/*", (route) => (route.request().url().startsWith(base) || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort()));
  return c;
};
const watch = (page, name) => page.on("pageerror", (e) => problems.push(`${name}: ${e.message.slice(0, 200)}`));
const go = async (page, address) => {
  await page.goto("about:blank"); // the same address again, with a # in it, would not load anything
  const answer = await page.goto(base + address, { waitUntil: "load" });
  if (!answer || !answer.ok()) throw new Error(`${address} is not in ${dist}. Build it first`);
};
const settle = async (page) => {
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && i.src; }).map((i) => i.decode().catch(() => {})));
  });
  await page.waitForTimeout(1500);
};

/* The browser writes WebP itself, so nothing else has to be installed. */
const desk = await (await browser.newContext()).newPage();
const crop = (png, cuts) => desk.evaluate(async ({ data, cuts: list }) => {
  const image = new Image();
  image.src = "data:image/png;base64," + data;
  await image.decode();
  const answers = [];
  for (const [x, y, w, h, quality] of list) {
    const canvas = document.createElement("canvas");
    canvas.width = w || image.width; canvas.height = h || image.height;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    pen.drawImage(image, -x, -Math.max(0, Math.min(y, image.height - canvas.height)));
    const small = document.createElement("canvas");
    small.width = small.height = 24;
    const look = small.getContext("2d");
    look.drawImage(canvas, 0, 0, 24, 24);
    const dots = look.getImageData(0, 0, 24, 24).data;
    let spread = 0;
    for (let i = 4; i < dots.length; i += 4) spread = Math.max(spread, Math.abs(dots[i] - dots[0]) + Math.abs(dots[i + 1] - dots[1]) + Math.abs(dots[i + 2] - dots[2]));
    answers.push({ flat: spread < 12, url: canvas.toDataURL("image/webp", quality || 0.8) });
  }
  return answers;
}, { data: png.toString("base64"), cuts });
const save = (name, picture) => {
  if (picture.flat) problems.push(`${name}: one flat color`);
  fs.writeFileSync(path.join(shots, name + ".webp"), Buffer.from(picture.url.split(",")[1], "base64"));
};

// ---------------------------------------------------------------- the first screens

const SIZES = [[390, 844, 2], [768, 1024, 1.5], [1024, 720, 1.5], [1440, 900, 1]];
for (const [width, height, scale] of SIZES) {
  for (const site of sites) {
    const c = await context(width, height, scale); // a new one each time: three sites may share one shop
    const page = await c.newPage();
    watch(page, `${site.id} at ${width}`);
    try {
      await go(page, links.open(site, "site"));
      await settle(page);
      const png = await page.screenshot();
      const cuts = [[0, 0]];
      if (width === 1024) cuts.push([site.slice * scale, 0, 120 * scale, 720 * scale]);
      const [whole, part] = await crop(png, cuts);
      if (width !== 1024) save(`${site.id}-${width}`, whole); // of the 1024 wide one only the slice is used
      if (part) save(`${site.id}-slice`, part);
      console.log(`${site.id} ${width}`);
    } catch (err) {
      problems.push(`${site.id} at ${width}: ${err.message.split("\n")[0]}`);
    }
    await c.close();
  }
}

// ---------------------------------------------------------------- one visit, seen from both sides

const signedIn = async (page) => {
  await page.waitForFunction(() => { const c = document.querySelector("#console"); return c && c.getAttribute("data-stage") && c.getAttribute("data-stage") !== "opening"; });
  await page.waitForTimeout(800);
  const pin = page.locator("#k-pin");
  if (await pin.count()) { await pin.fill(await page.evaluate(() => String(window.SHOP.demoPin))); await pin.press("Enter"); }
  await page.waitForFunction(() => document.querySelector("#console").getAttribute("data-stage") === "open");
  await settle(page);
};

if (wantsBoth) await (async () => {
  const style = links.find("timetable");
  const TALL = 624;                                         // both pictures are this tall on a computer
  const c = await context(390, TALL, 2);
  const page = await c.newPage();
  watch(page, "both, the website");
  await go(page, links.open(style, "site"));
  await settle(page);
  const button = page.getByRole("button", { name: /^Take / }).first();
  const say = (await button.innerText()).trim();
  const box = await button.boundingBox(), top = Math.max(0, Math.round(box.y + box.height + 16 - TALL)); // the button is the last thing in it
  const [site] = await crop(await page.screenshot({ fullPage: true, clip: { x: 0, y: top, width: 390, height: TALL } }), [[0, 0]]);
  save("both-site-390", site);
  const booked = await page.evaluate(async (text) => {
    const core = Core.init(window.SHOP);
    await core.ready();
    const lines = [{ id: "haircut" }];
    const [, time, who] = /^Take ([\d:]+) with (\w+)/.exec(text);
    const person = core.shop.resources.find((r) => r.name === who);
    const list = (await core.slots({ lines, date: core.time.today(), resourceId: person.id })).slots;
    const slot = list.find((s) => s.resourceId === person.id && core.time.label(s.start, "time").startsWith(time));
    if (!slot) return { error: "that time is not in the list" };
    const got = await core.book.start({ lines, slot, client: { name: "Marcus Webb", email: "marcus@example.com", phone: "(714) 555-0142" }, agreed: true, idem: core.idem() });
    if (!got.ok) return { error: got.error.message };
    if (got.payment) {
      const place = document.body.appendChild(document.createElement("div"));
      await core.pay.mount(place, got.payment, {});
      const paid = await core.pay.confirm();
      if (!paid.ok) return { error: paid.error.message };
    }
    return { time };
  }, say);
  if (booked.error) problems.push(`both: ${booked.error}`);
  const owner = await c.newPage();
  watch(owner, "both, the shop's side");
  const day = async (width, height) => {
    await owner.setViewportSize({ width, height });
    await go(owner, links.open(style, "owner", "today"));
    await signedIn(owner);
    // On a full day the visit stands lower: the list is moved up until it is over the bar with the button.
    await owner.getByText("Marcus Webb").first().evaluate((e, tall) => { const down = e.getBoundingClientRect().bottom - (tall - 200); if (down > 0) { let box = e.parentElement; while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement; (box || document.scrollingElement).scrollBy(0, down); } }, height);
    await owner.waitForTimeout(300);
    const row = await owner.getByText("Marcus Webb").first().boundingBox();
    if (!row || row.y + row.height > height) problems.push(`both: Marcus is not on the first screen at ${width}`);
    const [picture] = await crop(await owner.screenshot(), [[0, 0]]);
    save(`both-owner-${width}`, picture);
    return row ? Math.round(row.y + row.height / 2) : 0;
  };
  const phone = await day(390, 608);
  const wide = await day(834, 624);
  fs.writeFileSync(path.join(shots, "both.json"), JSON.stringify({ time: booked.time || "", site: Math.round(box.y - top + box.height / 2), owner: wide, phone }) + "\n");
  console.log("both", say, booked.time);
  await c.close();
})().catch((err) => problems.push(`both: ${err.message.split("\n")[0]}`));

// ---------------------------------------------------------------- the screens behind the sentence

if (wantsBehind) {
  let n = 0;
  for (const piece of STUDIO.behind) {
    if (typeof piece === "string") continue;
    n += 1;
    if (n === 1) continue; // the visit seen from both sides
    if (!everything && !asked.includes("behind") && !asked.includes("behind-" + n)) continue;
    const style = links.find(piece.id);
    for (const [width, height] of [[390, 608], [834, 624]]) {
      const name = `behind-${n}-${width}`;
      fs.rmSync(path.join(shots, name + ".webp"), { force: true });
      if (!links.pageOf(style, "owner")) continue;
      const c = await context(width, height, 2);
      const page = await c.newPage();
      watch(page, name);
      try {
        await go(page, links.open(style, "owner", piece.screen));
        await signedIn(page);
        if (links.isAbout(piece.screen)) {
          const { tables, now } = await page.evaluate(() => {
            const key = Object.keys(localStorage).find((k) => k.startsWith("core:" + window.SHOP.id + ":v") && /:v\d+$/.test(k));
            return { tables: JSON.parse(localStorage.getItem(key)).tables, now: Core.init(window.SHOP).time.now() };
          });
          const id = links.about(piece.screen, tables, now);
          await page.evaluate((to) => { location.hash = to; }, "#/" + piece.screen + "/" + id);
          await settle(page);
        }
        const text = await page.evaluate(() => document.querySelector("#console").innerText);
        if (/did not load|Not here|isn.t here any more|Something went wrong|Nobody has a plan yet/.test(text) || !(await page.evaluate((s) => location.hash.startsWith("#/" + s), piece.screen))) { console.log(`${piece.say}: ${piece.screen} has nothing to show yet, stays a word`); await c.close(); break; }
        const [picture] = await crop(await page.screenshot(), [[0, 0]]);
        save(name, picture);
        console.log(name, piece.say);
      } catch (err) {
        problems.push(`${name}: ${err.message.split("\n")[0]}`);
      }
      await c.close();
    }
  }
}

await browser.close();
server.close();
if (problems.length) { console.error("\nLook at these:\n  " + problems.join("\n  ")); process.exit(1); }
