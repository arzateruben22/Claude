// Server-side rendering fixture for the collection groups. Never reaches the game or the network.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import assert from 'node:assert/strict';

const src=await readFile('src/ultra/ShowcasePanel.tsx','utf8');
const {outputFiles}=await build({
  stdin:{contents:src+'\nexport {Inventory};',loader:'tsx',resolveDir:resolve('src/ultra')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react'],
  loader:{'.css':'empty','.webp':'dataurl'},define:{'import.meta.env':'{}'},
});
const test={};
new Function('module','require',outputFiles[0].text)(test,createRequire(import.meta.url));
const render=card=>renderToStaticMarkup(createElement(test.exports.Inventory,{card}));
const card={cars:['rossini-gt'],wraps:['archive_blue_hour'],outfits:['aurora_shift_set'],badges:['archive_steel']};
const html=render(card);
for(const label of ['Car','Wrap','Outfit','Badge'])assert.ok(html.includes('1</b> '+label+'</summary>'),label);
for(const rank of ['Common','Rare','Ultra']) {
  assert.ok(html.includes('data-rank="'+rank.toLowerCase()+'"'));
  assert.ok(html.includes('>'+rank+'</span>'));
}
assert.equal((html.match(/data-rank=/g)||[]).length,3);
const epic=render({...card,badges:['archive_orchid'],wraps:['starter_wrap','cn_free_1']});
assert.ok(epic.includes('data-rank="epic"') && epic.includes('>Epic</span>'));
assert.equal((epic.match(/data-rank=/g)||[]).length,2);
assert.ok(epic.includes('2</b> Wraps</summary>'));
console.log('PASS expanded Showcase collection, all four rank labels, unranked items, singular and plural headings');
