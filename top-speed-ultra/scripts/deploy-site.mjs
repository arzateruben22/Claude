// Deploy the public website (PROJECT_OC_WEBSITE.md): copy dist/site/ (npm run site) into a checkout of the deploy repo
// (the PUBLIC repo that holds only the built site, e.g. github.com/<org>/ocultra), commit, and print the push command.
// It never pushes by itself.
//   node scripts/deploy-site.mjs <path-to-deploy-checkout>              deploy dist/site as a new commit
//   node scripts/deploy-site.mjs <path-to-deploy-checkout> --rollback   put the previous build back (a new commit that
//                                                                       reverts the latest one; no force-push needed)
//   add --branch=<name> if the deploy repo's Pages branch isn't main
// The checkout's whole tree is replaced by dist/site (only .git stays; a CNAME already in the deploy repo is kept when
// this build has none, so a custom domain set in the Pages settings survives a deploy).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const SITE = join(ROOT, 'dist', 'site');
const die = (msg) => { console.error(`deploy-site: ${msg}`); process.exit(1); };
const target = process.argv.slice(2).find((a) => !a.startsWith('--'));
const rollback = process.argv.includes('--rollback');
const branch = process.argv.find((a) => a.startsWith('--branch='))?.slice(9) || 'main';
if (!target) die('usage: node scripts/deploy-site.mjs <path-to-deploy-checkout> [--rollback] [--branch=main]');
const dir = resolve(target);
const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

if (!existsSync(dir)) die(`${dir} does not exist (clone the deploy repo there first)`);
let top = '';
try { top = git('rev-parse', '--show-toplevel'); } catch { die(`${dir} is not a git checkout (clone the deploy repo there first)`); }
// never deploy into the source repo itself (its Pages site is the client's website)
const srcTop = execFileSync('git', ['-C', ROOT, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
if (resolve(top) === resolve(srcTop)) die('that path is inside the game\'s source repo; give a checkout of the separate public deploy repo');
if (resolve(top) !== dir) die(`give the deploy checkout's top folder (${top}), not a folder inside it`);
let remote = '';
try { remote = git('remote', 'get-url', 'origin'); } catch { /* no remote yet: fine for a dry run */ }
const srcRemote = (() => { try { return execFileSync('git', ['-C', ROOT, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
const repoName = (u) => u.replace(/\.git$/, '').split(/[/:]/).slice(-2).join('/').toLowerCase();
if (remote && srcRemote && repoName(remote) === repoName(srcRemote)) die(`the checkout's origin (${remote}) is the source repo; give the public deploy repo`);
if (git('status', '--porcelain')) die(`${dir} has uncommitted changes; commit or clean them first`);
const cur = git('rev-parse', '--abbrev-ref', 'HEAD');
if (cur !== branch) die(`${dir} is on branch ${cur}, not ${branch} (the branch Pages serves; --branch= to change)`);
const pushCmd = `git -C ${JSON.stringify(dir)} push origin ${branch}`;

if (rollback) {
  const n = Number(git('rev-list', '--count', 'HEAD'));
  if (n < 2) die('there is no earlier build to roll back to');
  const last = git('log', '-1', '--format=%h %s');
  const id = (() => { try { return git('config', 'user.email') ? [] : null; } catch { return null; } })() ?? ['-c', 'user.name=OC Ultra deploy', '-c', 'user.email=deploy@invalid'];
  git(...id, 'revert', '--no-edit', 'HEAD');
  console.log(`deploy-site: rolled back "${last}" with a revert commit (${git('rev-parse', '--short', 'HEAD')}).`);
  console.log(`Push it (the live site follows in about a minute on GitHub Pages):\n  ${pushCmd}`);
  process.exit(0);
}

if (!existsSync(join(SITE, 'index.html'))) die('dist/site/index.html is missing: run `npm run site` first');
const build = JSON.parse(readFileSync(join(SITE, 'build.json'), 'utf8'));
const keepCname = !existsSync(join(SITE, 'CNAME')) && existsSync(join(dir, 'CNAME'));
const cname = keepCname ? readFileSync(join(dir, 'CNAME')) : null;
for (const f of readdirSync(dir)) if (f !== '.git') rmSync(join(dir, f), { recursive: true, force: true });
cpSync(SITE, dir, { recursive: true });
if (cname) (await import('node:fs')).writeFileSync(join(dir, 'CNAME'), cname);
git('add', '-A');
if (!git('status', '--porcelain')) { console.log('deploy-site: the deploy repo already holds this exact build; nothing to commit.'); process.exit(0); }
const who = (() => { try { return git('config', 'user.email') ? [] : null; } catch { return null; } })() ?? ['-c', 'user.name=OC Ultra deploy', '-c', 'user.email=deploy@invalid'];   // the checkout's own identity, if it has one
git(...who, 'commit', '-q', '-m', `Deploy OC Ultra ${build.source} (${build.built})`);
console.log(`deploy-site: committed ${git('rev-parse', '--short', 'HEAD')} "${git('log', '-1', '--format=%s')}" in ${dir}${keepCname ? ' (kept its CNAME)' : ''}.`);
console.log(`Push it:\n  ${pushCmd}`);
console.log('Roll back later: node scripts/deploy-site.mjs <same path> --rollback, then push.');
