// node tools/city-v2/align.mjs before parked aligned
// Never overwrite a raw capture. A retake is admissible only after failing the same
// independent pose check on its original. Other defects must be fixed separately.
import assert from 'node:assert/strict';
import {constants,copyFileSync,existsSync,mkdirSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {captures,evidence,expected,sameView} from './proof.mjs';
import {stations,lights} from './points.mjs';
import {runtime} from './survey-runtime.mjs';

export function selectPose(original,retake,pose){
  function check(row){
    sameView(pose,row);
    assert.equal(row.lane,pose.lane,row.name+' lane');
    assert(Math.abs(row.lookYaw+pose.right)<.001,row.name+' yaw');
  }
  try {check(original);return original;}
  catch(err){
    if(!retake) throw err;
    for(const field of ['name','point','id','reverse','s','right','shape','quality','actualQuality',
      'lighting','time','weather','gameBytes','gzipBytes','hash','dpr','style']){
      assert.equal(original[field],retake[field],original.name+' changed '+field);
    }
    check(retake);
    return retake;
  }
}
async function align(raw,repeat,destination){
  for(const name of [raw,repeat,destination])assert(name&&/^[a-z0-9][a-z0-9-]*$/i.test(name),'Supply three local set names');
  const final=join(evidence,destination),temp=final+'.part-'+process.pid;
  assert(!existsSync(final),'Choose a fresh output set');
  const before=captures(join(evidence,raw)), parked=captures(join(evidence,repeat),true);
  const {graph}=await runtime(),chosen=[],corrected=[];
  const hash=before.get(expected[0]).hash;
  assert.match(hash,/^[a-f0-9]{64}$/);
  for(const v of stations){
    const path=graph.links[v.id].path(v.reverse), lane=v.lane??path.lanes-1;
    const q=path.at(v.s,path.laneCenter(lane)), pose={...v,lane,x:q.x,z:q.z,heading:q.h};
    for(const name of expected.filter(n=>n.startsWith(v.point+'-'))){
      const row=before.get(name);
      assert.equal(row.hash,hash);
      assert.equal([row.point,row.lighting,row.quality,row.shape].join('-'),name);
      assert.deepEqual([row.time,row.weather],lights[row.lighting]);
      assert.deepEqual([row.id,row.reverse,row.s,row.right],[v.id,v.reverse,v.s,v.right]);
      const replacement=selectPose(row,parked.get(name),pose)!==row;
      if(replacement) corrected.push(name);
      chosen.push([name,replacement?repeat:raw]);
    }
  }
  assert.equal(chosen.length,expected.length);
  mkdirSync(temp);
  for(const [name,source] of chosen)for(const ext of ['json','png']){
    const file=name+'.'+ext;
    copyFileSync(join(evidence,source,file),join(temp,file),constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);
  }
  writeFileSync(join(temp,'provenance.txt'),JSON.stringify({hash,raw,repeat,corrected},null,2)+'\n');
  renameSync(temp,final);
  console.log(final,chosen.length,'frames,',corrected.length,'retakes');
}

if(process.argv[1]===fileURLToPath(import.meta.url))await align(...process.argv.slice(2));
