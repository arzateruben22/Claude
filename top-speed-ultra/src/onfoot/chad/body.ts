import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {B} from '../people/body';
import {makeSkeleton} from '../people/skeleton';
import {frame,chin,skinSuit} from './frame';
import {chadHead} from './head';
import {Surface,type Level} from './mesh';
import {hand} from './hands';
import {trousers} from './trousers';
import {lining} from './lining';
import {jacket,sleeves,shoulderSlope} from './tailoring';

export function chadBody(q:Level) {
  const root=new T.Group(),sk=makeSkeleton(frame()),s=new Surface();
  root.name='Chad · '+q;
  jacket(s,q);
  for(const side of [1,-1]){
    sleeves(s,q,side);
    trousers(s,side,q);
    hand(s,side,q);
  }
  shoulderSlope(s);
  lining(s);
  const portrait=chadHead(q);
  portrait.position.set(0,chin-1.69,.027);
  const suit=s.finish('Suit',new T.MeshStandardMaterial({vertexColors:true,roughness:.69}));
  let geo=suit.geometry,mat=suit.material;
  skinSuit(geo);
  if(q==='far'){
    // Distant silhouette and face share one material and the last bone.
    const head=portrait.getObjectByName('Portrait') as T.Mesh<T.BufferGeometry,T.Material>;
    const h=head.geometry, count=h.attributes.position.count;
    const indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let k=0;k<count;k++){indices[k*4]=B.head;weights[k*4]=1}
    h.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
    h.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    h.translate(0,chin,.019);
    const joined=mergeGeometries([geo,h]);
    if(!joined)throw new Error('Chad distant mesh assembly failed');
    mat.dispose();mat=head.material;h.dispose();geo.dispose();geo=joined;
  }else sk.bones[B.head].add(portrait);
  const actor=new T.SkinnedMesh(geo,mat);
  actor.name='Tailoring';
  root.add(sk.root,actor);
  root.updateMatrixWorld(true);
  actor.bind(sk.skeleton);
  actor.frustumCulled=false;
  return root;
}
