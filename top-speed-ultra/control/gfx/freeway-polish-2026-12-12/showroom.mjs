// Start as a menu car picture is being made. Reopen the menu and ask for it again.
import { open, close } from '../freeway-pass4/scripts/lib.mjs';
import assert from 'node:assert/strict';
try {
  const { page, errors } = await open({ game: process.argv[2], dpr: 1 });
  const result = await page.evaluate(async () => {
    const g = window.__game;
    g.hold(true);
    const ask = () => g.showroomStill('rossini-gt', 0x852419, true);
    // Also queue a second car so the test covers work that has not started.
    g.showroomStill('rossini-corsa', 0x224166);
    ask();
    if (!g.stillJob) g.renderStills();
    const job = g.stillJob, before = g.showroomQueue;
    if (!job || before < 2) throw Error(JSON.stringify({before, job:!!job, bench:g.benchQ, wait:g.stillHold-performance.now(), rv:!!g.rv}));
    let disposed = 0;
    const dispose = job.stage.dispose.bind(job.stage);
    job.stage.dispose = () => { disposed++; dispose(); };
    await g.start('free');
    const driving = g.showroomQueue;
    g.quitToMenu();
    let picture = ask();
    for (let i = 0; i < 100 && !picture; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      g.renderStills();
      picture = ask();
    }
    const cached = !!picture && picture === ask();
    const pixels = picture?.getContext('2d').getImageData(0, 0, picture.width, picture.height).data;
    const lit = pixels?.some((v, i) => i % 4 !== 3 && v > 80);
    return { before, driving, disposed, cached, lit };
  });
  console.log(result, errors);
  assert.equal(result.driving, 0);
  assert.equal(result.disposed, 1);
  assert.ok(result.lit && result.cached);
  assert.deepEqual(errors, []);
} finally {
  await close();
}
