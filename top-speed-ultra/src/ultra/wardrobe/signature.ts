// Only two fixed, local GLBs from the owner's art kit. Both contain packed
// float3 positions and normals (Muse also uses u16 indices). Bake their rigid
// parts into the existing head's draw, including the cloth's reverse faces.
import * as T from 'three';
import { B } from '../../onfoot/people/body';
import type { MeshBuild, V3 } from '../../onfoot/blocky/geo';
import type { Layout } from '../../onfoot/blocky/figure';
import type { Look } from '../../onfoot/blocky/spec';
import { FAB } from './cloth';
import { tideCrown } from './tide';
import crown from './black-crown.glb?url';
import bow from './muse-bow.glb?url';

interface Model {
  nodes:{name:string; mesh:number; translation?:V3; rotation?:[number,number,number,number]}[];
  meshes:{primitives:{attributes:{POSITION:number; NORMAL:number}; indices?:number; material:number}[]}[];
  materials:{doubleSided?:boolean; pbrMetallicRoughness:{baseColorFactor:number[]; roughnessFactor:number}}[];
  accessors:{bufferView:number; count:number}[];
  bufferViews:{byteOffset:number}[];
}
function decode(buff:ArrayBuffer) {
  const len = new DataView(buff).getUint32(12,true);
  const model:Model = JSON.parse(new TextDecoder().decode(new Uint8Array(buff,20,len)));
  const offset = (index:number) => 28 + len + (model.bufferViews[model.accessors[index].bufferView].byteOffset || 0);
  const attr = (i:number) => new T.BufferAttribute(new Float32Array(buff,offset(i),model.accessors[i].count*3),3);
  const index = (i:number) => new T.BufferAttribute(new Uint16Array(buff,offset(i),model.accessors[i].count),1);
  return {model,attr,index};
}
const models = new Map<string,ReturnType<typeof decode>>();
// Development server URLs only. Every production build inlines these bytes.
for (const url of [bow,crown]) if (!url.startsWith('data:') && typeof window !== 'undefined') {
  void fetch(url).then(r=>r.arrayBuffer()).then(b=>models.set(url,decode(b))).catch(()=>{});
}
function source(url:string) {
  if (!models.has(url) && url.startsWith('data:')) {
    const raw = atob(url.slice(url.indexOf(',')+1));
    models.set(url,decode(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer));
  }
  return models.get(url);
}

// The crowd's far budget includes the prop. Collapse sub-pixel bevels in
// GLB space per material. Keep each original node's pivot and vertex colour.
const distant = new WeakMap<object,Map<number,T.BufferGeometry>>();
function farGeometry(part:object, geom:T.BufferGeometry, cell:number) {
  const kept = distant.get(part) ?? new Map<number,T.BufferGeometry>(), cached = kept.get(cell);
  distant.set(part,kept);
  if (cached) return cached;
  const p = geom.attributes.position, bins = new Map<string,number>();
  const remap:number[] = [], xyz:number[] = [], faces:number[] = [];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const key = [x,y,z].map(v=>Math.round(v/cell)).join(',');
    if (!bins.has(key)) { bins.set(key,xyz.length/3); xyz.push(x,y,z); }
    remap.push(bins.get(key)!);
  }
  const mapped = (i:number) => remap[geom.index ? geom.index.getX(i) : i];
  for(let i=0;i<(geom.index?.count ?? p.count);i+=3) {
    const a=mapped(i), b=mapped(i+1), c=mapped(i+2);
    if(a!==b && b!==c && a!==c) faces.push(a,b,c);
  }
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  out.setIndex(faces);
  out.computeVertexNormals();
  kept.set(cell,out);
  return out;
}

const ease = (p:number) => p*p*(3-2*p);
const pulse = (p:number) => p>0 && p<1 ? Math.sin(Math.PI*p)**2 : 0;
export function pose(ms:number) {
  const t = Math.min(1200, Math.max(0,ms));
  return {
    spread:0.18*(1-ease(Math.min(t/840,1))),
    crown:0.32*ease(Math.max(0,1-Math.abs(t-1020)/180)),
    lift:pulse(t/1200), pin:pulse((t-420)/360),
  };
}
// Hair or cap socket in head widths relative to the top of each hairstyle.
// The front tie sits above the bangs. The tails drape behind the left edge.
const sockets:Record<Look['id']|'luna',[number,number]> = {
  'jas-cruz':[-0.21,0.02], 'mateo-reyes':[-0.03,0.11], 'marcus-bell':[-0.02,0.04],
  'danny-tran':[-0.06,0.21], 'kate-morgan':[-0.06,0.06], 'leila-farahani':[-0.08,0.14],
  chad:[-0.06,0.11], chadaline:[-0.06,0.14], luna:[-0.06,0.14],
};
export function signature(m:MeshBuild, l:Look, y:Layout, preview:boolean, lod:number) {
  const tide = l.pieces?.top;
  if (tide === 'high_tide_coat' || tide === 'muse_high_tide_jacket') return tideCrown(m,y,lod,tide !== 'high_tide_coat',preview,l.sculpt,(l.id as string) === 'luna');
  const muse = l.pieces?.top === 'muse_ivory_jacket';
  if (!muse && l.pieces?.top !== 'black_crown_bomber') return;
  const data = source(muse ? bow : crown);
  if (!data) return;
  const { model, attr, index } = data;
  const start = m.idx.length, vert = m.verts, w = y.W;
  // (a sculpted head's hair, Chad's, may lie lower than a block head's top: the crown goes by the hair, as it did over his quiff)
  let peak = l.sculpt ? 0 : y.H;
  for (let i=1;i<m.pos.length;i+=3) peak = Math.max(peak,m.pos[i]);
  const [dy,dz] = sockets[l.id];
  const origin = new T.Vector3(0, peak + (muse ? dy*w : l.id === 'marcus-bell' ? -0.05*w : (l.id as string) === 'luna' ? -0.12*w : 0), muse ? dz*w : 0);
  const ranges:{from:number; end:number; name:string; pivot:T.Vector3}[] = [];
  for (const node of model.nodes) {
    // In a venue, keep the fitted pin and loops. The long ends are for the
    // private display only, away from furniture, nearby players and labels.
    if (!preview && node.name.startsWith('Tail')) continue;
    const from = m.verts;
    const pivot = origin.clone().addScaledVector(new T.Vector3(...(node.translation ?? [0,0,0] as V3)),w);
    const matrix = new T.Matrix4().compose(pivot,new T.Quaternion(...(node.rotation ?? [0,0,0,1])),new T.Vector3(w,w,w));
    for (const part of model.meshes[node.mesh].primitives) {
      const g = new T.BufferGeometry(), base = m.idx.length;
      g.setAttribute('position',attr(part.attributes.POSITION));
      g.setAttribute('normal',attr(part.attributes.NORMAL));
      if (part.indices !== undefined) g.setIndex(index(part.indices));
      const material = model.materials[part.material], pbr = material.pbrMetallicRoughness;
      // (Luna's own hair and lace skirt take most of her budgets: hers is drawn plainer away from the camera)
      const her = (l.id as string) === 'luna', soft = muse && node.name !== 'Crown_Pin';
      const shape = lod===2 ? farGeometry(part,g,her ? (muse ? 0.26 : 0.28) : muse ? 0.14 : 0.065) : lod===1 ? farGeometry(part,g,her ? (soft ? 0.16 : 0.12) : l.sculpt ? (soft ? 0.09 : 0.03) : soft ? 0.06 : 0.012) : g;
      const cut = m.verts;
      m.geo(B.head,shape,matrix,new T.Color().fromArray(pbr.baseColorFactor).getHex(),pbr.roughnessFactor);
      m.tag(cut, muse && node.name !== 'Crown_Pin' ? FAB.satin : FAB.metal);
      // The closed pin has its own rear faces. The single-sheet satin
      // needs explicit back faces at all three distances.
      if (material.doubleSided && (lod===0 || node.name !== 'Crown_Pin')) {
        const end = m.idx.length;
        for(let i=base;i<end;i+=3) m.idx.push(m.idx[i+2],m.idx[i+1],m.idx[i]);
      }
    }
    ranges.push({from,end:m.verts,name:node.name,pivot});
  }
  const pos = preview ? m.pos.slice(vert*3) : [], col = preview ? m.col.slice(vert*3) : [];
  return {
    start, effect:muse?'muse':'classic',
    reveal(g:T.BufferGeometry,ms:number) {
      if (!preview) return;
      const {spread,crown,lift,pin} = pose(ms), a=g.attributes.position, c=g.attributes.color;
      for(const part of ranges) {
        const yaw = part.name.startsWith('Plate') ? Number(part.name.slice(-1))*Math.PI/2 : 0;
        const angle = -(part.name === 'Tail_Long' ? 4 : part.name === 'Tail_Short' ? 3 : 0)*lift*Math.PI/180;
        const glint = !muse ? crown : part.name === 'Crown_Pin' ? pin*0.36 : 0;
        const x0=part.pivot.x, y0=part.pivot.y, sn=Math.sin(angle), cs=Math.cos(angle);
        const dx=muse ? 0 : Math.sin(yaw)*spread*w, dz=muse ? 0 : Math.cos(yaw)*spread*w;
        for(let i=part.from;i<part.end;i++) {
          const k=(i-vert)*3, x=pos[k]-x0, yy=pos[k+1]-y0;
          a.setXYZ(i,x0+x*cs-yy*sn+dx,y0+x*sn+yy*cs,pos[k+2]+dz);
          c.setXYZ(i,col[k]+glint,col[k+1]+glint,col[k+2]+glint);
        }
      }
      a.needsUpdate = c.needsUpdate = true;
    },
  };
}
