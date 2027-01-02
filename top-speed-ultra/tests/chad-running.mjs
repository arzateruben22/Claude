// node tests/chad-running.mjs --self-test
// Measure the dressed rig from world transforms after the controller settles.
// A complete stride starts each time the left foot overtakes the right.
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {load} from './chad-load.mjs'
const {make,Player,WalkGrid,ColliderSet}=await load(`
  export {Player} from './src/onfoot/lot57/player';
  export {WalkGrid} from './src/onfoot/lot57/walkgrid';
  export {ColliderSet} from './src/onfoot/lot57/collide';
`)
const deg=180/Math.PI
function measure(tier,running){
  const actor=make(tier),g=actor.group,sk=g.getObjectByName('Tailoring').skeleton
  const grid=new WalkGrid(-15,-10,15,45)
  grid.region.fill(1)
  grid.free.fill(1)
  const player=new Player(new ColliderSet(),grid,()=>false)
  player.place(0,0)
  if(running){
    g.userData.previousStep=player.previousStep
    g.userData.footHeight=player.ground.bind(player)
  }
  const point=name=>new Vector3().setFromMatrixPosition(sk.getBoneByName(name).matrixWorld)
  const sides=['L','R'].map(s=>({s,sole:0,high:-Infinity,inward:Infinity,bent:180,open:0}))
  const passes=[],turns=[]
  let prior
  try{
    for(let frame=0;frame<=300;frame++){
      if(running){
        player.step({x:0,y:1,run:true})
        g.position.set(player.x,player.y,player.z)
        g.rotation.y=player.heading
        g.userData.floor=player.ground(player.x,player.z)
      }else g.position.z+=1.3/60
      actor.play('walk')
      actor.update(1/60)
      if(frame<104)continue
      g.updateMatrixWorld(true)
      const lead=point('footL').z-point('footR').z
      if(prior<0&&lead>=0)passes.push(frame-lead/(lead-prior))
      prior=lead
      const axis=point('armL').sub(point('armR'))
      turns.push(Math.atan2(-axis.z,axis.x)*deg)
      for(const side of sides){
        const {s}=side,foot=sk.getBoneByName('foot'+s)
        const direction=new Vector3(0,0,1).applyQuaternion(foot.getWorldQuaternion(new Quaternion()))
        side.sole=Math.max(side.sole,Math.asin(-direction.y)*deg)
        const hand=point('hand'+s),elbow=point('fore'+s),shoulder=point('arm'+s)
        const angle=shoulder.sub(elbow).angleTo(hand.clone().sub(elbow))*deg
        side.bent=Math.min(side.bent,angle)
        side.open=Math.max(side.open,angle)
        const height=point('fing'+s).y-point('neck').y
        if(height>side.high){
          side.high=height
          side.inward=Math.abs(hand.x-point('chest').x)
        }
      }
    }
  }finally{actor.dispose()}
  assert(passes.length>=3,'Insufficient complete strides')
  const period=(passes.at(-1)-passes[0])/(passes.length-1)
  return {tier,running,period,cadence:120/period,turn:Math.max(...turns)-Math.min(...turns),sides}
}
function verify({running,period,cadence,turn,sides}){
  assert(turn>15&&turn<26,'Shoulder rotation lost')
  if(running){
    assert(period>=35&&period<=38&&cadence>=3.15&&cadence<=3.43,'Run cadence')
    for(const {sole,high,inward,bent,open} of sides){
      assert(sole>57&&sole<67,'Sole recovery')
      assert(Math.abs(high)<.08&&inward<.16,'Hand drive')
      assert(bent>55&&bent<90&&open>90&&open<130,'Elbow travel')
    }
  }else{
    assert(cadence>=1.62&&cadence<=1.72,'Walk cadence')
    for(const {high,bent,open} of sides)assert(high<-.5&&bent>120&&open<175,'Walk swing')
  }
}
for(const tier of ['ultra','retro'])for(const running of [true,false]){
  const row=measure(tier,running)
  verify(row)
  console.log(JSON.stringify(row,(_,v)=>typeof v==='number'?Number(v.toFixed(4)):v))
  if(process.argv.includes('--self-test')){
    assert.throws(()=>verify({...row,cadence:.5}),/cadence/)
    assert.throws(()=>verify({...row,turn:0}),/Shoulder/)
    if(running){
      for(const [bad,what] of [[{sole:20},/Sole/],[{high:-.3},/Hand/],[{open:70},/Elbow/]]){
        const copy=structuredClone(row)
        Object.assign(copy.sides[1],bad)
        assert.throws(()=>verify(copy),what)
      }
    }
    console.log(tier,running?'Caught slow cadence, fixed shoulders, low sole, low hand and locked elbow.':'Caught slow walking and frozen shoulders.')
  }
}
