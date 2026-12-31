// node tests/city-v2-words.mjs [--staging] [--break-name|--break-age]
// A positive list makes a newly invented or misspelled name fail closed.
// Reads the actual string literals sent to the stroke builder and the legends
// on each surveyed finish. The hand-lettered Cometa script needs visual QA.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parseArgs} from 'node:util';
const flag={type:'boolean'};
const {values:v}=parseArgs({options:{staging:flag,'break-name':flag,'break-age':flag}});
const root=v.staging?'tools/city-v2/staging':'src/game/anaheim/city-v2';
const filenames=readdirSync(root).filter(k=>k.endsWith('.ts'));
const sources=filenames.map(k=>readFileSync(root+'/'+k,'utf8')).join('\n');
const names=['DINER','SOL NUEVO','MOTEL','OFFICE','MIRAMAR INN','TACOS EL FARO',
  'MOONRISE DONUTS','NARANJA MARKET','PIXEL PIER ARCADE','HARBOR PLAZA'];
const drawn=[];
for(const [,arg] of sources.matchAll(/(?<!function )\bletters\(\s*[^,]+,\s*([^,]+),/g)){
  if(arg==='style.legend')continue;
  assert.match(arg,/^'[A-Z ]+'$/,'Review computed sign text: '+arg);
  drawn.push(arg.slice(1,-1));
}
for(const [,finish] of sources.matchAll(/^\s*\d+:\[([^\]]+)\],/gm)){
  const args=finish.split(',');
  if(args.length<6)continue;
  assert.match(args[5],/^'[A-Z ]+'$/);
  drawn.push(args[5].slice(1,-1));
}
if(v['break-name'])drawn.push('COMETTA');
if(v['break-age'])drawn.push('BEER');
const glyphs=new Set([...sources.matchAll(/\b([A-Z]):'\d/g)].map(m=>m[1]));
for(const text of drawn){
  assert(!/\b(?:beer|alcohol|pub|taproom|cocktails?|lager|liqueur|brew\w*|wine|vape|tobacco|cigar\w*|smok\w*|casino|poker|bet|coming soon|multiplayer|live weather)\b/i.test(text),'Age or claim violation: '+text);
  assert(names.includes(text),'Unapproved wording: '+text);
  for(const letter of text)assert(letter===' '||glyphs.has(letter),'Missing glyph '+letter+' on '+text);
}
assert.deepEqual(new Set(drawn),new Set(names),'Missing approved sign');
assert(sources.includes("'Cometa Diner'")&&sources.includes("'Sol Nuevo Motel'"));
console.log(v.staging?'Staging':'Runtime',new Set(drawn).size,'distinct Harbor legends. Cometa script and Diamond review separate.');
