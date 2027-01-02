// node tests/chad-kerb.mjs --self-test [--all-rates]
// Full clothed actor, actual Player and WalkGrid. Two approaches vary which
// foot is in flight. Measure the skinned sole vertices, not an ankle proxy.
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {load} from './chad-load.mjs'
const {make,B,Player,WalkGrid,ColliderSet}=await load(`
  export {B} from './src/onfoot/people/body';
  export {Player} from './src/onfoot/lot57/player';
  export {WalkGrid} from './src/onfoot/lot57/walkgrid';
  export {ColliderSet} from './src/onfoot/lot57/collide';
`)
const tiers=['ultra','retro']
const hzList=process.argv.includes('--all-rates')?[30,60,120]:[60]
const set=new ColliderSet()
const feet=[B.footL,B.footR],shins=[B.shinL,B.shinR]
function contactPoints(mesh){
  const {position,skinIndex}=mesh.geometry.attributes,points=[new Map(),new Map()]
  for(let i=0;i<position.count;i++){
    const side=feet.indexOf(skinIndex.getX(i))
    if(side<0||position.getY(i)>.012)continue
    const xyz=new Vector3().fromBufferAttribute(position,i)
    points[side].set(xyz.toArray().map(n=>n.toFixed(4)).join(','),i)
  }
  assert(points.every(foot=>foot.size>=15),'Sole data missing')
  return points.map(foot=>Array.from(foot.values()))
}
function exercise(tier,mode,hz,jog,offset){
  const heading=mode==='diag'?.44:0
  const extra=Math.round(offset*60/(jog?3:1.4)/Math.cos(heading))
  const actor=make(tier),group=actor.group,mesh=group.getObjectByName('Tailoring')
  const points=contactPoints(mesh),bones=mesh.skeleton.bones,v=new Vector3()
  const grid=new WalkGrid(-10,-8.4,10,10)
  grid.region.fill(1)
  grid.free.fill(1)
  if(mode!=='flat')for(let j=0;j<grid.nz;j++){
    if(mode==='down'?j<20:j>=20)grid.raised.fill(1,j*grid.nx,(j+1)*grid.nx)
  }
  assert.equal(grid.height(0,1.59),mode==='down'?.15:0)
  assert.equal(grid.height(0,1.61),mode==='up'||mode==='diag'?.15:0)
  const player=new Player(set,grid,()=>false)
  player.place(0,-offset)
  player.heading=player.yaw=heading
  group.userData.previousStep=player.previousStep
  group.userData.footHeight=player.ground.bind(player)
  const row={tier,mode,hz,offset,jog,vertices:points[0].length,knee:0,hipRate:0,sinkMm:0}
  const last=[null,null]
  let tick=0,priorHip
  try{
    for(let frame=0;frame<(3+extra/60)*hz;frame++){
      while(tick<Math.floor(frame*60/hz)){
        const move=tick>=12&&tick<extra+(jog?67:125)
        player.step({x:0,y:move?(jog?1:.8):0,run:move&&jog})
        tick++
      }
      group.position.set(player.x,player.y,player.z)
      group.rotation.y=player.heading
      group.userData.floor=player.ground(player.x,player.z)
      actor.play(player.speed>.15?'walk':'idle')
      actor.update(frame===0?0:1/hz)
      group.updateMatrixWorld(true)
      const hip=bones[B.hips].getWorldPosition(v).y
      // Duplicate draws at 120 Hz share a single 60 Hz controller tick.
      // Measure displacement per elapsed controller time, retaining every
      // displayed pose for heel penetration and knee orientation.
      if(frame)row.hipRate=Math.max(row.hipRate,Math.abs(hip-priorHip)*Math.min(hz,60))
      priorHip=hip
      for(let side=0;side<2;side++){
        for(const i of points[side]){
          mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
          row.sinkMm=Math.max(row.sinkMm,1000*(grid.height(v.x,v.z)-v.y))
        }
        const shin=bones[shins[side]].quaternion
        if(last[side])row.knee=Math.max(row.knee,last[side].angleTo(shin)*180/Math.PI)
        last[side]=shin.clone()
      }
    }
    assert(player.z>1.8,'Did not reach the other side')
    return row
  }finally{actor.dispose()}
}
function verify(row){
  assert(row.sinkMm<10,'Sole inside step')
  assert(row.hipRate<2,'Sudden vertical hip motion')
  assert(row.knee<90,'Knee inversion')
}
const failed=[]
let n=0
for(const hz of hzList)for(const offset of [0,3])for(const tier of tiers){
  for(const mode of ['up','down','diag','flat'])for(const jog of [true,false]){
    const row=exercise(tier,mode,hz,jog,offset)
    console.log(JSON.stringify(row,(_,v)=>typeof v==='number'?Number(v.toFixed(4)):v))
    try{verify(row)}catch(e){failed.push({...row,reason:e.message})}
    if(n++===0&&process.argv.includes('--self-test')){
      assert.throws(()=>verify({...row,sinkMm:150}),/Sole/)
      assert.throws(()=>verify({...row,hipRate:7}),/hip/)
      assert.throws(()=>verify({...row,knee:180}),/Knee/)
      console.log('Caught buried shoe, hip drop and inverted knee.')
    }
  }
}
console.log('Failed',failed.length,'of',n)
assert.deepEqual(failed,[])
