import { readdirSync, readFileSync } from 'node:fs';
const d = process.argv[2], f = readdirSync(d).filter((x) => x.endsWith('.cpuprofile')).sort().pop();
const p = JSON.parse(readFileSync(d + '/' + f, 'utf8')), self = new Map(), byId = new Map(p.nodes.map((n) => [n.id, n]));
const dt = p.timeDeltas; let tot = 0;
p.samples.forEach((id, i) => { const n = byId.get(id), k = `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i]); tot += dt[i]; });
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => `${(v / tot * 100).toFixed(1)}% ${k}`).join('\n'));
