// node tests/chat-replies.mjs: the typed chat's topics and comebacks (owner, 2026-12-15: an insult gets "that just sounds
// like a hater talking, am I right guys?", a swear gets "get a load of this guy"; never a swear back)
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(path.join(tmpdir(), 'chat-'));
const out = path.join(dir, 'chat.mjs');
await build({ stdin: { contents: "export * from './src/onfoot/venues/sportsbar/chat'; export { TYPED } from './src/onfoot/lot57/talk';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const C = await import(pathToFileURL(out).href);
let bad = 0; const ok = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) bad++; };
const cases = { 'you look dumb': 'insult', 'this place is trash': 'insult', 'shut up': 'insult', 'fuck you': 'rude', 'what the shit': 'rude', 'thanks man': 'thanks', 'nice car': 'car', 'Hey there!': 'greeting', 'you are cool': 'compliment', 'what time is it?': 'question', 'see ya': 'goodbye' };
for (const [t, want] of Object.entries(cases)) { const b = C.bucketOf(C.maskLine(t).text); ok(b === want, `"${t}" -> ${b} (want ${want})`); }
const bar = new C.Replies(), lot = new C.Replies(C.TYPED);
ok(/hater/i.test(bar.pick('you look dumb').line) && /hater/i.test(lot.pick('you look dumb').line), 'an insult: "…a hater talking. Am I right, guys?" at both venues');
ok(/get a load of this guy/i.test(bar.pick(C.maskLine('fuck you').text).line) && /get a load of this guy/i.test(lot.pick(C.maskLine('fuck you').text).line), 'a swear: "Get a load of this guy." at both venues');
const every = [...Object.values(C.TYPED).flat(), ...['insult', 'rude', 'car', 'thanks'].flatMap((b) => { const r = new C.Replies(); return Array.from({ length: 8 }, () => r.pick(b === 'rude' ? '***' : b === 'insult' ? 'you suck' : b === 'car' ? 'my car' : 'thanks').line); })];
ok(every.every((l) => C.maskLine(l).masked === 0), `no comeback swears (${every.length} lines checked)`);
ok(['insult', 'rude', 'car', 'thanks'].every((b) => C.TYPED[b]?.length >= 4), 'Diamond Boulevard has its own lines for each new topic');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
