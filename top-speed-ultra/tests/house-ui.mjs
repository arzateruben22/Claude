// Node only. Render the actual studio screens and card book without WebGL.
// Supply the real SVGs through the same path parser as Vite's inlined glob.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const {outputFiles} = await build({
  stdin: {resolveDir:process.cwd(),contents:`
    export {renderToStaticMarkup as render} from 'react-dom/server.browser';
    export {createElement as h} from 'react';
    export {ART, artMap, svgUrl} from './src/ui/house/art';
    export {HouseScreens} from './src/ui/house/HouseScreens';
    export {CardBook} from './src/ui/house/CardBook';
    export {CARDS, rooms, collections} from './src/game/house/config';
    export {cardBook} from './src/game/house/cards';
  `},
  bundle:true, write:false, format:'esm', jsx:'automatic', define:{'process.env.NODE_ENV':'"production"'},
});
const {h,render,ART,artMap,svgUrl,HouseScreens,CardBook,CARDS,rooms,collections,cardBook} =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const raw = {};
for (const card of CARDS) {
  const file = 'src/game/house/art/' + card.id.replace('.', '/') + '.svg';
  raw[file] = readFileSync(file,'utf8');
}
Object.assign(ART,artMap(raw));
assert.equal(Object.keys(ART).length,80);
const view = {rooms,collections,miles:0,placed:{},...cardBook(0,[])};
const first = view.cards.find(c=>c.owned);
const panel = room => render(h(HouseScreens,{book:{view:()=>view},initialRoom:room}));
const html = panel('studio');
assert.match(html,/data-place=/);
assert.match(html,/data-room="studio"[^>]*aria-selected="true"/);
assert.match(html,/aria-label="Close decor"/);
assert.ok(html.includes(svgUrl(ART[first.id])));
assert.doesNotMatch(html,/data-remove=|Review open|Buy now/);
const tiers = {C:'Common', R:'Rare', E:'Epic', L:'Ultra'};
for (const col of collections) {
  const list = render(h(CardBook,{view,collection:col.id,selected:first.id}));
  assert.equal(list.match(/data-card=/g)?.length,10);
  for (const c of view.cards.filter(c=>c.col===col.id)) {
    const tile = list.split('data-card="' + c.id + '"')[1]?.split('</button>')[0];
    assert.ok(tile?.includes(svgUrl(ART[c.id])),c.id);
    assert.ok(tile.includes(tiers[c.r]) && tile.includes(c.owned?'Owned':'Locked'),c.name);
    assert.equal(tile.match(/<i>/g)?.length,Object.keys(tiers).indexOf(c.r)+1);
  }
}
assert.match(html,/Level 1</);
assert.match(html,/First hanging/);
assert.match(html,/5 active miles/);
assert.doesNotMatch(html,/gems|Rewards|Style Credits|Cases/i);
Object.assign(view,{miles:395,...cardBook(395,[])});
for (const [i,room] of rooms.entries()) {
  const print = view.cards[i*10+3];
  view.placed[room.id] = print.id;
  const installed = panel(room.id);
  assert.ok(installed.includes('data-remove=') && installed.includes('data-card="'+print.id+'" aria-pressed="true"'));
  assert.ok(installed.includes('On wall'));
}
assert.match(panel('studio'),/Level 80</);
Object.assign(view,cardBook(395,[],new Set(Object.values(view.placed))));
assert.match(panel('studio'),/Level 83</);
assert.match(panel('studio'),/3 of 80 displayed/);
console.log('PASS 80 print faces, 8 collections, four tiers and bar counts, locked art, welcome placement and all three installed walls');
