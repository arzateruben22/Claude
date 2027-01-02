// node tests/chad-rate.mjs --self-test
// Compare standing, running and the mixed corner path at equal presentation
// times. Includes repeated high-refresh and paused draws of one player step.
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
const run={x:0,y:1,run:true}
function record(tier,hz,action) {
  const driver=make(tier),bones=driver.group.getObjectByName('Tailoring').skeleton.bones
  const player=new Player(set,grid,()=>false),out=[],turn=action==='turn',idle=action==='idle'
  player.place(0,0)
  if(!idle)driver.group.userData.previousStep=player.previousStep
  const stick={x:0,y:0,run:false},seconds=idle?25:turn?6:2
  let tick=0,acc=0
  try {
    for(let i=1;i<=hz*seconds;i++){
      if(!idle){
        acc+=1/hz
        while(acc>=1/60-1e-8){
          const pause=tick<22||(tick>=195&&tick<215)||tick>=312
          const yaw=Math.max(0,Math.min(Math.PI*.5,(tick-82)*.04))
          stick.x=pause?0:Math.sin(yaw)
          stick.y=pause?0:Math.cos(yaw)
          stick.run=tick>=91&&tick<259
          player.step(turn?stick:run)
          tick++
          acc-=1/60
        }
        driver.group.position.set(player.x,player.y,player.z)
        driver.group.rotation.y=player.heading
        driver.play(player.speed>.15?'walk':'idle')
      }
      driver.update(1/hz)
      if(turn&&hz!==60&&(i===2*hz||i===4*hz)){
        for(let paused=0;paused<12;paused++)driver.update(0)
      }
      if(i%(hz/30)===0)out.push({q:bones.map(b=>b.quaternion.clone()),root:bones[0].position.clone()})
    }
    return out
  } finally { driver.dispose() }
}
function compare(a,b){
  assert.equal(a.length,b.length)
  let mm=0,peak=0,at=[]
  for(let k=0;k<a.length;k++){
    mm=Math.max(mm,b[k].root.distanceTo(a[k].root)*1000)
    for(let j=0;j<BONES.length;j++){
      const angle=b[k].q[j].angleTo(a[k].q[j])*180/Math.PI
      if(angle>peak){peak=angle;at=[k,BONES[j]]}
    }
  }
  return {mm,peak,at}
}
const passed=({mm,peak})=>mm<1&&peak<1
const errors=[]
for(const tier of ['ultra','retro'])for(const action of ['idle','run','turn']){
  const baseline=record(tier,60,action)
  for(const hz of [30,120]){
    const other=record(tier,hz,action),result=compare(baseline,other)
    console.log(tier,action,hz,result.mm.toFixed(4),'mm',result.peak.toFixed(4),'degrees',result.at)
    if(!passed(result))errors.push([tier,action,hz])
    if(process.argv.includes('--self-test')){
      other[12].root.z+=.03
      assert(!passed(compare(baseline,other)),'Did not catch a duplicated step')
    }
  }
}
assert.deepEqual(errors,[],'Motion changes with draw rate')
