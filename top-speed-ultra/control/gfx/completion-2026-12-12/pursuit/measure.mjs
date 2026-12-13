import { open, close } from "../../freeway-pass4/scripts/lib.mjs";
import assert from "node:assert/strict";
const [game, tag] = process.argv.slice(2), out = "tests/out/second/" + tag;
try {
  const { page: p, errors } = await open({ game, dpr: 1, settings: { tile: "medium", style: "standard", quality: "low", start: "I-405 North" } });
  p.setDefaultTimeout(180000);
  await p.setViewportSize({ width: 375, height: 812 });
  const click = async (q) => p.locator(q).first().evaluate((b) => b.click(), null, { timeout: 30000 });
  const shot = async (key, frame = false) => {
    if (frame) await p.evaluate(() => {
      g.hold(true);
      g.paused = true;
      g.last = performance.now() - 16;
      g.hudT = 0;
      g.frame(performance.now());
      g.hold(true);
    });
    await p.waitForTimeout(frame ? 1600 : 235);
    await p.screenshot({ animations: "disabled", path: out + "-" + key + ".png" });
  };
  await p.evaluate(() => {
    window.g = window.__game;
    g.hold(true);
    g.resize();
  });
  await click('.mode-cell.pursuit > [role="radio"]');
  await click(".mp-loc");
  await p.locator(".grid .gcell").first().waitFor({ timeout: 30000 });
  console.log("start choices", await p.locator(".grid .gcell").evaluateAll((es) => es.slice(0, 3).map((e) => [e.innerText, e.offsetHeight])));
  const count = await p.locator("[data-chase]").count();
  assert.equal(count, tag === "before" ? 0 : 2);
  const boards = () => p.evaluate(() => ["tsu.bests.v2", "tsu.runs.v1", "tsu.best.survival"].map((k) => localStorage.getItem(k)));
  const startBoard = await boards();
  await shot("picker");
  if (tag === "before") {
    await click(".grid .gcell");
    await click('.mode-cell.free > [role="radio"]');
    await click(".btn.primary.go");
  } else await click("[data-chase]");
  await p.waitForFunction(() => !g.inAttract && !document.querySelector(".loadbar"));
  for (const [name, label] of [["platinum", "Platinum Triangle"], ["harbor", "Harbor Blvd"]]) {
    const state = await p.evaluate(async ({ name: name2, label: label2, tag: tag2 }) => {
      g.hold(true);
      g.skipIntro();
      if (tag2 === "before") await g.start("free", "Anaheim: " + label2, "medium", { explicitStart: true });
      g.hold(true);
      g.setCam("cockpit");
      g.fastForward(4, { throttle: 0, steer: 0, brake: 0 });
      g.paused = true;
      return { mode: g.mode, location: g.path.label, s: g.phys.s, x: g.phys.x, z: g.phys.z, time: g.pur.t, cops: g.traffic.cops.length, cars: g.traffic.cars.length, copPos: g.traffic.cops[0]?.s };
    }, { name, label, tag });
    console.log(name, state);
    assert.equal(state.mode, tag === "before" ? "free" : "survival");
    assert.equal(state.cops, tag === "before" ? 0 : 1);
    await shot(name, true);
    console.log(name, "HUD", await p.locator(".hud-heat").evaluateAll((es) => es.map((e) => e.innerText)));
    if (tag === "after" && name === "platinum") {
      const signal = await p.evaluate(() => {
        const path = g.city.graph.links[667].path(), line = path.len - 20.5;
        g.city.time = 18;
        g.placeCar(path, line - 35, 1, 16);
        g.traffic.clear();
        g.fastForward(11, { throttle: 1, steer: 0, brake: 0 });
        return { remaining: line - g.phys.s, velocity: g.phys.vx, waiting: g.streetChase.waiting, bust: g.pur.bust, over: g.over, road: g.path.label };
      });
      console.log("Katella signal with accelerator held", signal);
      await shot("signal", true);
      assert(signal.waiting && !signal.bust && !signal.over && signal.remaining >= -0.01 && signal.remaining < 2 && Math.abs(signal.velocity) < 0.1);
      const release = await p.evaluate(() => {
        g.fastForward(8.5, { throttle: 1, steer: 0, brake: 0 });
        return { speed: g.phys.vx, bust: g.pur.bust, over: g.over };
      });
      console.log("green release", release);
      assert(!release.bust && !release.over && release.speed > 1);
      await p.evaluate(() => g.endDrive());
      await click(".panel.result .btn:last-child");
      await click(".mp-loc");
      await click('[data-chase="Harbor Blvd"]');
      await p.waitForFunction(() => !g.inAttract && !document.querySelector(".loadbar"));
    }
  }
  if (tag === "after") {
    console.log("wait", await p.evaluate(() => {
      g.fastForward(32);
      return [g.over, g.pur, g.traffic.cops.length];
    }));
    await p.waitForTimeout(1300);
    await shot("result");
    const end = await p.locator(".panel.result").innerText({ timeout: 30000 });
    console.log("result", end);
    assert.match(end, /Busted/i);
    assert.match(end, /Unranked/i);
    assert.deepEqual(await boards(), startBoard);
    await click(".panel.result .primary");
    await p.waitForFunction(() => !g.over && !document.querySelector(".loadbar"));
    const replay = await p.evaluate(() => {
      g.hold(true);
      const start = g.streetChase?.route?.name;
      g.distance = 1599;
      g.fastForward(1, { throttle: 1, steer: 0, brake: 0 });
      return { start, saved: g.settings.start, over: g.over, bust: g.pur.bust, score: g.score, goal: g.streetChase?.route?.metres };
    });
    console.log("replay synthetic final metre", replay);
    assert.equal(replay.start, "Harbor Blvd");
    assert.equal(replay.saved, "I-405 North");
    assert.equal(replay.over, true);
    assert.equal(replay.score, 0);
    await p.waitForTimeout(1400);
    await shot("escape");
    assert.match(await p.locator(".panel.result").innerText({ timeout: 30000 }), /Escaped in Anaheim/i);
    assert.deepEqual(await boards(), startBoard);
    await click(".panel.result .btn:last-child");
    const fallback = await p.evaluate(async () => {
      await g.start("survival", "Anaheim: Harbor Blvd", "medium");
      g.hold(true);
      return [g.inAnaheim, g.path.label, !!g.streetChase, g.pur.on];
    });
    console.log("saved street fallback", fallback);
    assert.deepEqual(fallback, [false, "I-405 North", false, true]);
  }
  if (tag === "after") for (const seed of [23, 29, 31, 37, 41, 43, 23]) {
    const run = await p.evaluate(async (seed2) => {
      const random = Math.random;
      let n = seed2, reason = "150 s limit", pressure = 0, block = 0, maxHeat = 0;
      Math.random = () => (n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296;
      const finish = g.endRun;
      try {
        await g.start("survival", "I-405 North", "medium");
        g.hold(true);
        g.paused = true;
        g.apLane = 1;
        const m = g.findMain("I-405 North");
        g.placeCar(m, m.len * 0.12, 1, 30);
        g.traffic.reseed(seed2);
        g.traffic.fill(g.view());
        g.endRun = (r) => {
          reason = r;
          finish.call(g, r);
        };
        for (let t = 0; t < 150 && !g.over; t++) {
          g.fastForward(1 - 1e-7, {}, 52);
          const u = g.pur;
          if (u.near >= 0 && u.near < 25) pressure++;
          if (u.block > 0) block++;
          maxHeat = Math.max(maxHeat, u.heat);
        }
        return { seed: seed2, reason, time: +g.pur.t.toFixed(2), maxHeat, pressure, block, passes: g.overtakes, nearMisses: g.nearMisses, score: Math.round(g.score) };
      } finally {
        Math.random = random;
        g.endRun = finish;
      }
    }, seed);
    console.log("I-405 North", JSON.stringify(run));
  }
  console.log("errors", errors);
  assert.deepEqual(errors, []);
} finally {
  await close();
}
