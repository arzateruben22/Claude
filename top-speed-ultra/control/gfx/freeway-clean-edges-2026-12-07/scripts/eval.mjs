// The clean-edges pass: run a page-side snippet against a frozen build and print what it returns.
//   node eval.mjs <game.html> <snippet.js>     (the snippet is the body of a function; `g` is window.__game)
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import { readFileSync } from 'node:fs';
const [game, file] = process.argv.slice(2);
const { page, errors } = await open({ game });
const r = await page.evaluate(`(() => { const g = window.__game, net = g.net; ${readFileSync(file, 'utf8')} })()`);
console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
await close();
