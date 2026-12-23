// Render the real outfit controls without a browser or the on-foot build.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const {outputFiles:[js]} = await build({
  platform:'node', bundle:true, format:'cjs', write:false, loader:{'.webp':'dataurl','.css':'empty'}, jsx:'automatic',
  stdin:{resolveDir:process.cwd(), contents:`
    import {renderToStaticMarkup} from 'react-dom/server';
    import {createElement} from 'react';
    import {Wardrobe} from './src/ui/Wardrobe';
    import {rankOf} from './src/ultra/Rarity';
    import {change,defaults,IDS} from './src/ultra/wardrobe/outfits';
    export * from './src/ultra/returnRoute';
    export const rank=i=>rankOf(IDS[i]);
    export const markup=IDS.map(key=>renderToStaticMarkup(createElement(Wardrobe,{
      id:'jas-cruz',locked:false,selection:change(defaults(),key,'muse')
    })));
  `},
});
const mod={};
new Function('module','require',js.text)(mod,createRequire(import.meta.url));
const {markup,rememberReward,returnToRewards,takeRewardRoute}=mod.exports;
assert.equal(markup.length,10);
for (const [i,html] of markup.entries()) {
  const tiers=Array.from(html.matchAll(/data-rank="([a-z]+)"/g),m=>m[1]);
  const ranks=['common','rare','epic','ultra'];
  assert.deepEqual(tiers,i<8?[...'common rare epic ultra'.split(' ').flatMap(r=>[r,r]),mod.exports.rank(i)]:'common rare epic ultra'.split(' ').flatMap(r=>[r,r]));
  assert(html.includes('Preview only'));
  assert(html.includes('Not owned yet'));
}
const route={tab:'Cases',item:'aurora_shift_set',scroll:218,from:1};
assert.equal(returnToRewards(),false);
rememberReward(route);
assert.equal(returnToRewards(),true);
assert.deepEqual(takeRewardRoute(),route);
assert(!returnToRewards());
console.log('PASS all 10 outfit cards and active labels, project tiers absent, exact preview return route consumed once');
