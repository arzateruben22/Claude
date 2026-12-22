import { bundleNode } from './bundle-node.mjs';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const here = '/tmp/claude-0/s/578810119474/scratchpad/luna/bench/', SRC = '/home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src';
const [,, name, ...a] = process.argv, sets = JSON.parse((await import('node:fs')).readFileSync(here + 'sets.json', 'utf8'));
const jobs = name.split(',').map((n) => ({ ...sets[n], out: here + n + '.png' }));
if (!a.includes('nobundle')) await bundleNode(here + 'soft.ts', here + 'soft.cjs', SRC); writeFileSync(here + 'job.json', JSON.stringify(jobs));
console.log(execFileSync('node', [here + 'soft.cjs', here + 'job.json'], { maxBuffer: 1e8 }).toString().trim());
