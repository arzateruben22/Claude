import { TONES } from '@game/onfoot/blocky/luna-body';
import { pagePaint, tilePaint, PAGE } from '@game/onfoot/blocky/luna-paint';
import { writeFileSync } from 'node:fs';
const d = new Uint8Array(PAGE.w * PAGE.h * 4); let t = performance.now(); for (const _ of pagePaint(d, TONES.skin)); console.log('page', Math.round(performance.now() - t));
t = performance.now(); const l = tilePaint(); console.log('tile', Math.round(performance.now() - t)); writeFileSync(process.argv[2] + 'page.raw', d); writeFileSync(process.argv[2] + 'tile.raw', l);
