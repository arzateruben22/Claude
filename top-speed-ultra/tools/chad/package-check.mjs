// After npm run build, from top-speed-ultra
// node --experimental-vm-modules tools/chad/package-check.mjs [dist] [--self-test]
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Script,SourceTextModule} from 'node:vm'
import {join} from 'node:path'

const dist=process.argv.slice(2).find(arg=>!arg.startsWith('--'))||'dist'
const digest=buffer=>createHash('sha256').update(buffer).digest('hex')
const game=readFileSync(join(dist,'top-speed-ultra.html'),'utf8')
const scripts=[...game.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
assert.equal(scripts.length,3,'Expected one module registry and two modules')
for(const [,tag,body] of scripts){
  if(tag.includes('module'))new SourceTextModule(body)
  else new Script(body)
}
assert(!game.includes('__VITE_PRELOAD__'),'Unresolved Vite placeholder')
console.log('Parsed all three folded scripts',digest(game))

// A duplicated or missing optional driver can leave the game on fallback.
const actors=readdirSync(join(dist,'assets')).filter(name=>/^actor-[\w-]+\.js$/.test(name))
assert.equal(actors.length,1,'Expected one optional driver file')
const actor=actors[0],code=readFileSync(join(dist,'assets',actor),'utf8')
function verifyActor(js){
  for(const word of ['realDriver','recoverHeight(','phaseStep(','finalSwing(','get riseTime','recovery(',
    'remember(','repeat(','this.drawn','this.clock','elevation(','this.surface','this.direction']){
    assert(js.includes(word),'Missing driver export or stride method '+word)
  }
}
verifyActor(code)
const load='globalThis.__tsuChunks.load('+JSON.stringify(actor)+')'
const hooks=[
  'globalThis.__tsuChunks.def('+JSON.stringify(actor)+',',
  load,'__realChad','__chadState','__chadLowMemory','./od-chad/',
  '.driverStride.recoverHeight(','.driverStride.phaseStep(','.driverStride.finalSwing(',
  '.recent[','.remember(','.repeat(','.footHeight','.elevation(','.ground.rise(',
  'chadPatches','|chad-soles','chadOcclusion','uChadSoles'
]
function integration(html){
  for(const token of hooks)assert(html.includes(token),'Missing packaged call or shader '+token)
}
integration(game)
console.log('Found opt-in driver, load and fallback hooks, foot solver, controller history, pose replay, pavement contacts and lamp contacts',actor,digest(code))

const maps=['card.webp','portrait-lite.webp','portrait.webp','surface-lite.webp','surface.webp']
const shipped=join(dist,'od-chad')
assert.deepEqual(readdirSync(shipped).sort(),maps)
function verify(filename,image){
  assert(image.length>0&&image.equals(readFileSync(join('public','od-chad',filename))),'Different file '+filename)
}
let total=0
for(const filename of maps){
  const image=readFileSync(join(shipped,filename))
  verify(filename,image)
  console.log(filename,image.length,digest(image))
  total+=image.length
}
console.log('Five identical WebP files including card',total,'bytes')
if(process.argv.includes('--self-test')){
  assert.throws(()=>integration(game.replaceAll(load,'')),/Missing packaged call/)
  assert.throws(()=>integration(game.replaceAll('.recent[','')),/Missing packaged call/)
  assert.throws(()=>verifyActor(code.replaceAll('this.drawn','')),/Missing driver export/)
  assert.throws(()=>integration(game.replaceAll('.footHeight','')),/Missing packaged call/)
  assert.throws(()=>verifyActor(code.replaceAll('elevation(','')),/Missing driver export/)
  const changed=readFileSync(join(shipped,'portrait.webp'))
  changed[changed.length-1]^=1
  assert.throws(()=>verify('portrait.webp',changed),/Different file portrait/)
  console.log('Caught a missing driver request, deleted controller history, missing pose cache, disconnected foot height, absent elevation solver and changed portrait byte in memory.')
}
