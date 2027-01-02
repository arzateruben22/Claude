// node tests/chad-reversal.mjs --self-test
// The Part 3 Player reversal path, using Chad's actual dressed skeleton.
// The only mock is an unobstructed flat patch under the player's feet.
import assert from 'node:assert/strict'
import {load} from './chad-load.mjs'
const {make,Player,BONES}=await load(`
  export {Player} from './src/onfoot/lot57/player';
  export {BONES} from './src/onfoot/people/body';
`)
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
}
const set={query:()=>[],clearance:()=>9,ray:()=>1}
const delayed=new Map([[28,4],[83,3],[125,4],[164,3],[193,4],[215,4],[269,3]])

function run(tier,drop,reverse=92,end=300) {
  const driver=make(tier),player=new Player(set,grid,()=>false),out=[]
  const bones=driver.group.getObjectByName('Tailoring').skeleton.bones
  assert.deepEqual(bones.map(b=>b.name),BONES)
  player.place(0,0)
  driver.group.userData.previousStep=player.previousStep
  const stick={x:0,y:0,run:false}
  try {
    let tick=0
    while(tick<end) {
      const block=drop?(delayed.get(tick)||1):1
      for(let i=0;i<block;i++,tick++) {
        const rest=tick<12||(tick>=198&&tick<216)||tick>=255
        stick.x=!rest&&tick>=165&&tick<200?1:0
        stick.y=rest||stick.x?0:tick>=reverse?-1:tick<44?.68:1
        stick.run=tick>=44&&tick<200
        player.step(stick)
      }
      driver.group.position.set(player.x,player.y,player.z)
      driver.group.rotation.y=player.heading
      driver.play(player.speed>.15?'walk':'idle')
      driver.update(block/60)
      out[tick]={q:bones.map(b=>b.quaternion.clone()),root:bones[0].position.clone()}
    }
    return out
  } finally { driver.dispose() }
}
function measure(a,b,start,peak) {
  peak.mm=Math.max(peak.mm,a.root.distanceTo(b.root)*1000)
  for(let j=start;j<BONES.length;j++) {
    const angle=a.q[j].angleTo(b.q[j])*180/Math.PI
    if(angle>peak.degrees){peak.degrees=angle;peak.bone=BONES[j]}
  }
}
function compare(full,slow) {
  const drift={mm:0,degrees:0}
  let pairs=0
  for(let i=1;i<full.length;i++)if(slow[i]){
    pairs++
    measure(full[i],slow[i],0,drift)
  }
  assert.equal(pairs,282,'Unexpected number of covered draw pairs')
  assert(drift.mm<1&&drift.degrees<1,'Pose changed after a missed draw')
  return drift
}
function bounds(steady) {
  const peak={mm:0,degrees:0}
  // Bone zero compensates for the controller yaw. Include its translation
  // in this limit, and all rotations in the comparison across draw rates.
  for(const trace of steady)for(let i=2;i<trace.length;i++)measure(trace[i],trace[i-1],1,peak)
  assert(peak.mm<24&&peak.degrees<24,'Reversal caused a jump')
  return peak
}
for(const tier of ['ultra','retro']) {
  const full=run(tier,false),slow=run(tier,true),steady=[full]
  for(let when=79;when<=103;when+=3)steady.push(run(tier,false,when,170))
  const peak=bounds(steady),drift=compare(full,slow)
  console.log(tier,'ten reversals, 60 Hz peaks',peak.mm.toFixed(3),'mm',peak.degrees.toFixed(3),'degrees',peak.bone)
  console.log(tier,'seven delayed draws',drift.mm.toFixed(3),'mm',drift.degrees.toFixed(5),'degrees')
  if(process.argv.includes('--self-test')) {
    slow[168].root.y+=.05
    assert.throws(()=>compare(full,slow),/missed draw/)
    full[186].q[BONES.indexOf('shinR')].setFromAxisAngle({x:1,y:0,z:0},Math.PI)
    assert.throws(()=>bounds(steady),/Reversal/)
    console.log('Caught a displaced root and snapped knee in memory.')
  }
}
