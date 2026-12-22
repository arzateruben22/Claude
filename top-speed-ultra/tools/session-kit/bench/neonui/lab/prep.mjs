import { readFileSync, writeFileSync } from 'node:fs';
const N = '/tmp/claude-0/s/578810119474/scratchpad/neonui'; const d = JSON.parse(readFileSync(N + '/cap/std-day-chase-p.json', 'utf8'));
const m = /class="corner map"[\s\S]*?src="data:image\/png;base64,([^"]+)"/.exec(d.html); writeFileSync(N + '/lab/out/map.png', Buffer.from(m[1], 'base64'));
