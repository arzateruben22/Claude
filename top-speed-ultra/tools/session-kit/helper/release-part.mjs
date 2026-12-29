// One machine's share of the release tests, so that a release run is split over several machines and its failures come sorted.
//   node release-part.mjs <part> <parts> --at=<commit or origin branch> [--jobs=file] [--only=a,b] [--list] [--lanes=3] [--nobuild]
// It makes (or updates) the work folder `next` at that commit, builds the game there (main, on foot, sports bar, the V&V link), splits
// the pages for the live links, and runs its share of release-jobs.txt: three at a time, then those marked `alone`. What fails is run
// again by itself; what fails twice is run on the version before (work folder `release`, built by setup.sh), unless marked `new` or it can't run there:
//   PASS · FLAKY (passed the second time) · OLD (the version before fails it too, the same way) · MORE (the version before fails it too, but
//   this one also fails something it doesn't: read both logs) · NEW (only this version fails it, or the version before can't run it) ·
//   NOT RUN (the test stopped at once because a file it needs isn't on this machine: it says nothing about the game)
// Logs and summary.txt / summary.json: <scratchpad>/parts/part-<part>/. On a helper machine only: it checks out the `next` folder hard.
import { spawn, execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, openSync, closeSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const A = process.argv.slice(2), flag = (k, d) => A.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const [part, parts] = A.filter((a) => !a.startsWith('--')).map(Number), G = '/home/user/Claude', S = '/tmp/claude-0/s/578810119474/scratchpad', W = `${G}/.claude/worktrees`;
const here = path.dirname(fileURLToPath(import.meta.url)), sh = (c, o = {}) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...o }).trim();
const NEW = `${W}/next/top-speed-ultra`, OLD = `${W}/release/top-speed-ultra`, OUT = `${S}/parts/part-${part}`, lanes = +flag('lanes', 3);
const at = flag('at', 'origin/claude/pursuit-one'), only = flag('only', '')?.split(',').filter(Boolean);
const clock = () => new Date().toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }) + ' PT';

// the list, and the split: the longest first, each to the machine with the least so far (one marked alone counts for all its lanes)
const read = (f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => { const [, name, s, flags, cmd] = l.match(/^([^|]*)\|([^|]*)\|([^|]*)\|(.*)$/).map((x) => x.trim()); return { name, s: +s, alone: /alone/.test(flags), fresh: /new/.test(flags), cmd }; });
const share = (jobs) => {
  const load = Array(parts).fill(0), mine = [];
  for (const j of [...jobs].sort((a, b) => (b.alone ? b.s * lanes : b.s) - (a.alone ? a.s * lanes : a.s) || a.name.localeCompare(b.name))) {
    const k = load.indexOf(Math.min(...load)); load[k] += j.alone ? j.s * lanes : j.s; if (k === part - 1) mine.push(j);
  }
  return { mine, load };
};
const listFile = flag('jobs', path.join(here, 'release-jobs.txt'));
if (A.includes('--list')) { const { mine, load } = share(read(listFile)); console.log(mine.map((j) => `${j.name} ${j.s}s${j.alone ? ' alone' : ''}`).join('\n')); console.log('lane minutes a machine:', load.map((x) => (x / 60).toFixed(0)).join(' ')); process.exit(); }

mkdirSync(OUT, { recursive: true });
if (!A.includes('--nobuild')) {
  if (at.startsWith('origin/')) sh(`git -C ${G} fetch -q origin ${at.slice(7)}:refs/remotes/${at}`);
  if (!existsSync(`${W}/next`)) sh(`git -C ${G} worktree add -q --detach ${W}/next ${at}`);
  sh(`git -C ${W}/next checkout -q -f --detach ${at}`);
  for (const w of ['next', 'release']) if (existsSync(`${W}/${w}`)) sh(`git -C ${W}/${w} sparse-checkout add top-speed-ultra/control/gfx/freeway-pass4/scripts top-speed-ultra/control/gfx/followup-2026-12-13/cabin 2>/dev/null || true`);   // lib.mjs, which about 23 tests import, and the lens that cockpit-reach.mjs reads
  if (!existsSync(`${NEW}/node_modules`)) symlinkSync(`${G}/top-speed-ultra/node_modules`, `${NEW}/node_modules`);
  const sha = sh(`git -C ${W}/next rev-parse HEAD`), mark = `${NEW}/dist/BUILT`;
  if (!existsSync(mark) || readFileSync(mark, 'utf8') !== sha) {
    const b = (c, env = {}) => { try { return sh(c, { cwd: NEW, env: { ...process.env, ...env } }); } catch (e) { console.log(`NO BUILD: ${c}\n${(e.stdout ?? '').slice(-3000)}\n${(e.stderr ?? '').slice(-3000)}`); process.exit(2); } };
    rmSync(`${NEW}/dist`, { recursive: true, force: true });
    b('npm run build', { VITE_START_VENUE: 'stoppage' }); sh(`mv dist/artifact.html ${OUT}/vv-artifact.html`, { cwd: NEW });
    // (the last one replaces dist/top-speed-ultra.html, the tests' page, by the same game with the demo checkout; the artifact pages never have it)
    b('npm run build'); b('npm run build:test'); b('npx vite build --config src/onfoot/vite.config.ts'); b('npx vite build --config src/onfoot/vite.sportsbar.config.ts'); sh(`mv ${OUT}/vv-artifact.html dist/vv-artifact.html`, { cwd: NEW });
    for (const [f, d] of [['artifact.html', 'main'], ['vv-artifact.html', 'vv']]) { rmSync(`${S}/parts/live/${d}`, { recursive: true, force: true }); sh(`node tools/three-file-page/split.mjs dist/${f} ${S}/parts/live/${d}`, { cwd: NEW }); }
    writeFileSync(mark, sha);
  }
  console.log(`built ${sha.slice(0, 9)} at ${clock()}`);
}
const list = existsSync(`${NEW}/tools/session-kit/helper/release-jobs.txt`) && !A.some((a) => a.startsWith('--jobs=')) ? `${NEW}/tools/session-kit/helper/release-jobs.txt` : listFile;
let { mine } = share(read(list)); if (only.length) mine = read(list).filter((j) => only.includes(j.name));

const run = (j, tag = '', R = NEW) => new Promise((done) => {
  const f = `${OUT}/${j.name}${tag}.log`, fd = openSync(f, 'w'), t = Date.now();
  const env = { ...process.env, GAME_HTML: `${R}/dist/top-speed-ultra.html`, R, TOP: OUT, LIVE: `${S}/parts/live`, N: 'node --experimental-strip-types --no-warnings' };
  const p = spawn('timeout', ['3000', 'bash', '-c', j.cmd], { cwd: R, env, stdio: ['ignore', fd, fd] });
  p.on('close', (code) => { closeSync(fd); done({ code, s: Math.round((Date.now() - t) / 1000), f }); });
});
// can the version before run it at all? Not when it lacks the test itself, and not the V&V page or the split pages: only the new version has those built
const comparable = (j) => !/\$LIVE|vv-artifact/.test(j.cmd) && (j.cmd.match(/(?:tests|tools)\/[\w./-]+\.mjs/g) ?? []).every((f) => existsSync(`${OLD}/${f}`)) && existsSync(`${OLD}/dist/top-speed-ultra.html`);
const rows = [];
// what a log says failed (the last lines when it names nothing), and which failures the version before doesn't have: numbers left out, since they move from run to run
const lines = (f) => readFileSync(f, 'utf8').split('\n').filter((l) => l.trim() && !/^\s+at /.test(l)).map((l) => l.trim().slice(0, 300));
const failing = (f) => { const all = lines(f), k = all.indexOf('FAIL'); return all.filter((l, i) => (k >= 0 && i > k) || /^(FAIL(ED)?\b.|not ok|✖|✗)/.test(l) || /^\S*Error\b/.test(l)); };   // (a bare FAIL has its list below it)
const show = (f) => { const l = failing(f); return (l.length ? [...new Set([...l.slice(0, 12), ...lines(f).slice(-2)])] : lines(f).slice(-6)).join('\n'); };
const bare = (l) => l.replace(/[\d.,:%-]+/g, '#').slice(0, 60), extra = (now, before) => { const had = new Set(failing(before).map(bare)); return failing(now).filter((l) => !had.has(bare(l))); };
const noFile = (f) => /ERR_MODULE_NOT_FOUND|Cannot find (module|package)/.test(readFileSync(f, 'utf8'));
const first = async (j) => { const r = await run(j); rows.push({ name: j.name, job: j, ...r }); console.log(`${clock()} ${j.name}: ${r.code ? 'failed, will run again' : 'pass'} (${r.s} s)`); };
const queue = mine.filter((j) => !j.alone); await Promise.all(Array.from({ length: lanes }, async () => { while (queue.length) await first(queue.shift()); }));
for (const j of mine.filter((x) => x.alone)) await first(j);
for (const r of rows) {
  if (!r.code) { r.verdict = 'PASS'; continue; }
  const again = await run(r.job, '.again'); r.again = again;
  if (!again.code) { r.verdict = 'FLAKY'; continue; }
  if (noFile(again.f)) { r.verdict = 'NOT RUN'; continue; }
  if (r.job.fresh || !comparable(r.job)) { r.verdict = 'NEW'; continue; }   // can't be looked up: count it as ours, never as an old miss
  const old = await run(r.job, '.before', OLD); r.old = old; r.more = old.code ? extra(again.f, old.f) : []; r.verdict = !old.code ? 'NEW' : r.more.length ? 'MORE' : 'OLD';
}
const count = (v) => rows.filter((r) => r.verdict === v).length;
const text = [`part ${part} of ${parts} at ${sh(`git -C ${W}/next log --oneline -1`)} · ${clock()}`, `PASS ${count('PASS')} · FLAKY ${count('FLAKY')} · OLD ${count('OLD')} · MORE ${count('MORE')} · NEW ${count('NEW')}${count('NOT RUN') ? ` · NOT RUN ${count('NOT RUN')}` : ''}`,
  ...rows.map((r) => `${r.verdict.padEnd(5)} ${r.name} ${r.s} s`), ...rows.filter((r) => r.verdict !== 'PASS').map((r) => `\n### ${r.verdict} ${r.name}: ${r.job.cmd}\n-- now (${path.basename((r.again ?? r).f)}):\n${show((r.again ?? r).f)}${r.more?.length ? `\n-- not in the version before:\n${r.more.join('\n')}` : ''}${r.old ? `\n-- the version before:\n${show(r.old.f)}` : ''}${r.verdict === 'FLAKY' ? `\n-- the first time:\n${show(r.f)}` : ''}`)].join('\n');
writeFileSync(`${OUT}/summary.txt`, text + '\n'); writeFileSync(`${OUT}/summary.json`, JSON.stringify(rows.map(({ job, ...r }) => ({ ...r, cmd: job.cmd })), null, 1)); console.log(text); console.log('PART_DONE');
