/* The two motion helpers in Chromium: node sites/core/test/kit-browser.mjs
   Real pixels, because the point of kit/gl.js is what ends up on the screen. */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = new URL("../kit/", import.meta.url);
const files = ["gl.js", "move.js"].map((name) => readFileSync(new URL(name, here), "utf8"));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let passed = 0;

async function open(options) {
  const context = await browser.newContext({ viewport: { width: 400, height: 300 }, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    // Reading pixels back is slow, and Chromium says so. Only this test does it.
    if (["error", "warning"].includes(message.type()) && !/ReadPixels/.test(message.text())) errors.push(message.text());
  });
  await page.setContent('<canvas id="c" style="width:200px;height:100px;display:block"></canvas><p id="a">one</p>');
  for (const content of files) await page.addScriptTag({ content });
  // The colour at a point of the canvas, in CSS pixels from the top left.
  await page.evaluate(() => {
    window.at = (s, x, y) => {
      const copy = s.copy(200, 100);
      return [...copy.getContext("2d").getImageData(x, y, 1, 1).data];
    };
    // Frames, not milliseconds: on a busy machine a frame can take as long as it likes.
    window.pass = async (count) => { for (let i = 0; i < count; i += 1) await new Promise((done) => requestAnimationFrame(done)); };
    window.until = async (isSo) => {
      const end = performance.now() + 20000;
      while (!isSo() && performance.now() < end) await pass(1);
    };
    window.isDrawn = () => document.getElementById("c").classList.contains("is-drawn");
  });
  return { page, errors, close: () => context.close() };
}

async function test(name, options, fn, expectErrors) {
  const tab = await open(options);
  try {
    await fn(tab.page, tab.errors);
    if (!expectErrors) assert.deepEqual(tab.errors, [], "errors on the page");
    passed += 1;
    console.log("ok   " + name);
  } catch (error) {
    process.exitCode = 1;
    console.log("FAIL " + name + "\n     " + error.message.split("\n").slice(0, 6).join("\n     "));
  } finally {
    await tab.close();
  }
}

const near = (a, b, by = 6) => a.every((v, i) => Math.abs(v - b[i]) <= by);

await test("uv starts at the top left, sizes are CSS pixels, the class says it was drawn", { deviceScaleFactor: 2 }, async (page) => {
  const out = await page.evaluate(async () => {
    const canvas = document.getElementById("c");
    const s = CoreKit.gl(canvas, { fragment: "void main(){o=vec4(uv.x,uv.y,uSize.x/255.,1.);}" });
    await until(isDrawn);
    return { left: at(s, 1, 1), right: at(s, 198, 98), w: canvas.width, drawn: canvas.classList.contains("is-drawn") };
  });
  assert.ok(near(out.left, [0, 0, 200, 255]), "top left " + out.left);
  assert.ok(near(out.right, [253, 251, 200, 255]), "bottom right " + out.right);
  assert.equal(out.w, 400);
  assert.equal(out.drawn, true);
});

await test("a picture stands the right way up, and is sent again after it changed", {}, async (page) => {
  const out = await page.evaluate(async () => {
    const picture = document.createElement("canvas");
    picture.width = picture.height = 2;
    const pen = picture.getContext("2d");
    pen.fillStyle = "#f00"; pen.fillRect(0, 0, 2, 1);
    pen.fillStyle = "#00f"; pen.fillRect(0, 1, 2, 1);
    const s = CoreKit.gl(document.getElementById("c"), {
      fragment: "uniform sampler2D uPic;void main(){o=texture(uPic,uv);}", pictures: { uPic: picture }
    });
    await until(isDrawn);
    const first = [at(s, 100, 3), at(s, 100, 96)];
    pen.fillStyle = "#0f0"; pen.fillRect(0, 0, 2, 2);
    s.picture("uPic", picture);
    await pass(2);
    return { first, then: at(s, 100, 50) };
  });
  assert.ok(near(out.first[0], [255, 0, 0, 255]), "top " + out.first[0]);
  assert.ok(near(out.first[1], [0, 0, 255, 255]), "bottom " + out.first[1]);
  assert.ok(near(out.then, [0, 255, 0, 255]), "after the change " + out.then);
});

await test("to() eases, ends exactly, and a new one takes over from where it is", {}, async (page) => {
  const out = await page.evaluate(async () => {
    const s = CoreKit.gl(document.getElementById("c"), { fragment: "uniform float uV;void main(){o=vec4(vec3(uV),1.);}", values: { uV: 0 } });
    const first = s.to({ uV: 1 }, 4000, (t) => t);
    await until(() => at(s, 10, 10)[0] > 40);
    const middle = at(s, 10, 10)[0];
    const second = s.to({ uV: 0.5 }, 100);
    const cut = await first;
    const done = await second;
    await pass(2);
    return { middle, cut, done, end: at(s, 10, 10)[0] };
  });
  assert.ok(out.middle > 40 && out.middle < 230, "half way " + out.middle);
  assert.equal(out.cut, false);
  assert.equal(out.done, true);
  assert.ok(Math.abs(out.end - 128) <= 2, "end " + out.end);
});

await test("less motion: to() jumps, run() draws one still frame, ease() ends at once, swap() just swaps", { reducedMotion: "reduce" }, async (page) => {
  const out = await page.evaluate(async () => {
    const s = CoreKit.gl(document.getElementById("c"), { fragment: "uniform float uV;void main(){o=vec4(vec3(uV),1.);}", values: { uV: 0 } });
    const jumped = await s.to({ uV: 1 }, 5000);
    await pass(2);
    const value = at(s, 10, 10)[0];
    let calls = 0;
    s.run(() => { calls += 1; return {}; });
    await pass(10);
    const eased = [];
    CoreKit.ease(5000, (t) => eased.push(t));
    const swapped = await CoreKit.swap(() => { document.getElementById("a").textContent = "two"; });
    return { jumped, value, calls, eased, swapped, text: document.getElementById("a").textContent, still: CoreKit.still() };
  });
  assert.deepEqual([out.jumped, out.value, out.calls, out.eased, out.swapped, out.text, out.still], [true, 255, 1, [1], false, "two", true]);
});

await test("run() draws every frame, and stops when told and when off screen", {}, async (page) => {
  const out = await page.evaluate(async () => {
    const s = CoreKit.gl(document.getElementById("c"), { fragment: "void main(){o=vec4(1.);}" });
    let calls = 0;
    const stop = s.run(() => { calls += 1; });
    await until(() => calls >= 4);
    const moving = calls;
    document.body.style.paddingTop = "3000px";
    // The browser says that it left the screen a frame or more later: ten frames without a call mean that it did.
    let away = -1;
    for (let tries = 0; away !== calls && tries < 50; tries += 1) { away = calls; await pass(10); }
    const stillAway = calls;
    document.body.style.paddingTop = "0";
    await until(() => calls > stillAway);
    const back = calls;
    stop();
    await pass(2);
    const end = calls;
    await pass(10);
    return { moving, away, stillAway, back, end, last: calls };
  });
  assert.ok(out.moving >= 4, "frames " + out.moving);
  assert.equal(out.away, out.stillAway);
  assert.ok(out.back > out.stillAway, "comes back");
  assert.equal(out.end, out.last);
});

await test("the graphics chip is taken away and comes back", {}, async (page, errors) => {
  const out = await page.evaluate(async () => {
    const canvas = document.getElementById("c");
    const s = CoreKit.gl(canvas, { fragment: "uniform float uV;void main(){o=vec4(uV,0.,0.,1.);}", values: { uV: 1 } });
    await until(isDrawn);
    const ext = canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    ext.loseContext();
    await until(() => !isDrawn());
    const gone = canvas.classList.contains("is-drawn");
    s.set({ uV: 0.5 });
    ext.restoreContext();
    await until(isDrawn);
    const back = { drawn: canvas.classList.contains("is-drawn"), colour: at(s, 10, 10)[0] };
    s.destroy(); s.destroy();
    return { gone, back };
  });
  assert.equal(out.gone, false);
  assert.equal(out.back.drawn, true);
  assert.ok(Math.abs(out.back.colour - 128) <= 2, "colour " + out.back.colour);
  errors.length = 0;                          // Chromium writes a line about the lost context by itself
});

await test("a broken shader gives null and one warning, not an exception", {}, async (page, errors) => {
  const out = await page.evaluate(() => CoreKit.gl(document.getElementById("c"), { fragment: "void main(){o=nope;}" }));
  assert.equal(out, null);
  assert.equal(errors.length, 1);
}, true);

await test("swap() carries, clears its names, and shows a mistake in change()", {}, async (page, errors) => {
  const out = await page.evaluate(async () => {
    const p = document.getElementById("a");
    const moved = await CoreKit.swap(() => { p.textContent = "two"; }, [["word", p, () => p]]);
    const name = p.style.viewTransitionName;
    // Two at once: both changes happen.
    const one = CoreKit.swap(() => { p.textContent += " three"; });
    const two = CoreKit.swap(() => { p.textContent += " four"; });
    await Promise.all([one, two]);
    const text = p.textContent;
    await CoreKit.swap(() => { throw new Error("my own mistake"); }).catch(() => {});
    return { moved, name, text };
  });
  assert.deepEqual([out.moved, out.name, out.text], [true, "", "two three four"]);
  const said = () => errors.some((line) => line.includes("my own mistake"));
  for (let i = 0; i < 200 && !said(); i += 1) await page.evaluate(() => pass(1));
  assert.ok(said(), "the mistake is on the console");
}, true);

await test("curve() is the CSS curve", {}, async (page) => {
  const out = await page.evaluate(() => {
    const ease = CoreKit.curve(0.25, 0.1, 0.25, 1);
    const line = CoreKit.curve(0, 0, 1, 1);
    return [ease(0), ease(0.5), ease(1), line(0.3)];
  });
  assert.ok(Math.abs(out[1] - 0.8024) < 0.001, "ease at half " + out[1]);
  assert.ok(Math.abs(out[3] - 0.3) < 0.001);
  assert.deepEqual([out[0], out[2]], [0, 1]);
});

await browser.close();
console.log(passed + " passed");
