// a look round the staging: stills only, driven from a command file so the page needn't be loaded again
import { parked, log } from './h-stage.mjs'; import { tick } from '../lib.mjs'; import { readFileSync, existsSync, rmSync } from 'node:fs';
const { page, errors, browser } = await parked({ seconds: 5, time: (process.argv[2] ?? 'sunset').split('-')[0], settings: process.argv[2]?.includes('chad') ? { character: 'chad', presentation: 'm', packTest: true } : {} });
await page.screenshot({ path: 'tools/video-pack/out/try-0-' + (process.argv[2]) + '.jpg', type: 'jpeg' }); log('READY');
const F = process.argv[3] ?? '/tmp/h-cmd.mjs';
for (;;) { if (existsSync(F)) { const s = readFileSync(F, 'utf8'); rmSync(F); try { const r = await (Object.getPrototypeOf(async () => {}).constructor('page', 'tick', 'log', s))(page, tick, log); log('OK', JSON.stringify(r)); } catch (e) { log('ERR', String(e).slice(0, 500)); } if (s.includes('QUIT')) break; } await new Promise((r) => setTimeout(r, 300)); }
log(errors); await browser.close();
