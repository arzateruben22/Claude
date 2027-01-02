import type { HarborJob } from './city-v2/HarborAhead';
import { rememberPanels } from './city-v2/PanelOrder';
import { HARBOR_SHADE, HARBOR_CONTACT } from './city-v2/HarborShade';
import { harborBuilding } from './city-v2/HarborLoader';
import { HARBOR_GATE, HARBOR_PAVING } from './city-v2/HarborPaving';
import { inHarbor,harborApproach } from './city-v2/HarborZone';
import { courtNear, padRoom } from './LotSurface';
import { roadblocks } from './Roadblocks';
import { ROOMS_GLSL } from './Rooms';
import { frontage, frontParts, planFrontage, rails, type FrontPlan } from './Frontage';
import { STEP_U } from '../CabinStep';
import { harborReturns, harborTiles } from './HarborCorners';
import { drawReturn } from './Turnaround';
import { laneGuides, medianHatch, medianLine } from './LaneGuides';
import { BAR_ROAD, isVenueRoad } from '../venue-names';
import { courtGuidePosts } from './Claudina';
import { furniture } from './Furniture';
import { drivewayAt, forecourts } from './Forecourts';
import type { Banner } from './Banners';
import * as THREE from 'three';
import { CITY_SKYLINE } from './Skyline';
import { blocks, blockParts, rampGarden, streetside } from './Blocks';
import { ballpark } from './Ballpark';
import { bigR } from './RSign';
import { Path } from '../world/Path';
import { clamp } from '../util';
import { approaches, junctionMesh, STOP, type Approach } from './Signals';
import { Link, StreetGraph, TILE, key } from './StreetGraph';
import { shoulderRow } from './RampShoulder';
import type { NeonSign, Glint } from './Neon';
import { spreadNames } from './Neon';
import { gates, lampGlints, onVenueGround } from './Cyber';
import { DAY_GLSL, DAY_SURFACE } from './DayStreet';
import { grainTexture } from './Planting';
import { KitBuilder } from './Kit';
import { plantTrees, streetLife } from './KitRules';

// paint colours already turned to linear light (the same few hundred, thousands of faces)
const LINEAR=new Map<number,[number,number,number]>();
/** three's computeVertexNormals for an indexed geometry, the same sums on the plain arrays: a street tile is built while driving */
function* vertexNormals(geo:THREE.BufferGeometry,idle:boolean) {
  const p=geo.getAttribute('position').array, ix=geo.index!.array, n=new Float32Array(p.length);
  for (let i=0;i<ix.length;i+=3) {
    if(idle && i>0 && i%18432===0)yield;
    const a=ix[i]*3, b=ix[i+1]*3, c=ix[i+2]*3;
    const cx=p[c]-p[b], cy=p[c+1]-p[b+1], cz=p[c+2]-p[b+2], ax=p[a]-p[b], ay=p[a+1]-p[b+1], az=p[a+2]-p[b+2];
    const x=cy*az-cz*ay, y=cz*ax-cx*az, z=cx*ay-cy*ax;
    n[a]+=x; n[a+1]+=y; n[a+2]+=z; n[b]+=x; n[b+1]+=y; n[b+2]+=z; n[c]+=x; n[c+1]+=y; n[c+2]+=z;
  }
  for (let i=0;i<n.length;i+=3) {
    if(idle && i%36864===0)yield;
    const k=1/(Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2])||1);
    n[i]*=k; n[i+1]*=k; n[i+2]*=k;
  }
  geo.setAttribute('normal',new THREE.BufferAttribute(n,3));
}
// Retro shares flat road corners only. In the full survey mark the
// mirror panels before welding. Identical packed attributes only, after
// lamp baking and normal quantisation. Every triangle stays in order.
function* shareRoad(g:THREE.BufferGeometry,fine:number[],full=false,idle=false) {
  if(!full && !fine.length)return;
  const a=g.attributes as Record<string,THREE.BufferAttribute>;
  const p=a.position.array as Float32Array, bits=new Uint32Array(p.buffer,p.byteOffset,p.length);
  const c=a.color.array,l=a.streetLamp.array,v=a.paving.array,s=a.skin.array,n=a.normal.array;
  const count=l.length, Index=count<=65535 ? Uint16Array : Uint32Array, remap=new Index(count);
  let size=1;
  while(size<2*count)size*=2;
  const table=new Index(size);
  if(!full)for(const i of fine)remap[i]=1;
  let next=0;
  for(let i=0;i<count;i++){
    if(idle && i>0 && !(i&4095))yield;
    const u=3*i;
    if(full || remap[i] || (p[u+1]===0 && v[i*2]>=8)){
      const h=Math.imul(bits[u],73856093)^Math.imul(bits[u+1],83492791)^Math.imul(bits[u+2],19349663);
      let k=(h^(h>>>16))&(size-1);
      while(table[k]){
        const j=table[k]-1,t=3*j;
        if(bits[u]===bits[t]&&bits[u+2]===bits[t+2]&&bits[u+1]===bits[t+1]&&
           l[i]===l[j]&&s[i]===s[j]&&v[2*i]===v[2*j]&&v[2*i+1]===v[2*j+1]&&
           c[u]===c[t]&&c[u+1]===c[t+1]&&c[u+2]===c[t+2]&&
           n[u]===n[t]&&n[u+1]===n[t+1]&&n[u+2]===n[t+2])break;
        k=(k+1)&(size-1);
      }
      if(table[k]){remap[i]=remap[table[k]-1];continue;}
      table[k]=i+1;
    }
    remap[i]=next++;
  }
  if(next===count)return;
  const ix=g.index!.array;
  if(idle)yield;
  if(full)rememberPanels(g);
  for(let i=0;i<ix.length;i++){
    if(idle && i>0 && !(i&32767))yield;
    ix[i]=remap[ix[i]];
  }
  if(idle)yield;
  // Move left before slicing. Keep typed arrays separate in the hot
  // loop so each element read or write has a single numeric type.
  for(let i=0,j=0;i<count;i++){
    if(idle && i>0 && !(i&8191))yield;
    if(remap[i]!==j)continue;
    if(i!==j){
      const u=3*i,t=3*j;
      p[t]=p[u];p[t+1]=p[u+1];p[t+2]=p[u+2];
      c[t]=c[u];c[t+1]=c[u+1];c[t+2]=c[u+2];
      n[t]=n[u];n[t+1]=n[u+1];n[t+2]=n[u+2];
      v[2*j]=v[2*i];v[2*j+1]=v[2*i+1];
      l[j]=l[i];s[j]=s[i];
    }
    j++;
  }
  for(const name of Object.keys(a)){
    const {array,itemSize,normalized}=a[name];
    g.setAttribute(name,new THREE.BufferAttribute(array.slice(0,next*itemSize),itemSize,normalized));
  }
}

// One vertex-coloured batch per occupied tile. Absolute coordinates are small (<14 km)
// and the group is translated by the floating origin when it changes.
/** Batch.code(1, SOFT + 1024 * strength): a face lit softly in its own colour after dark (a lamp in a painted recess),
 *  plain paint by day. Strength 0..2; a neon tube is far brighter (the shader's code branch). */
export const SOFT = 2048;
/** Batch.code(1, INSIDE + 1024 * strength): a sign face or letter lit from inside: by day as bright on its shaded
 *  side as paint in the sun (The Schefller's corner sign, read from both ways along the street); after dark a tube
 *  at that strength (1 a letter, about 0.3 the board behind it, so the letters stand off it). */
export const INSIDE = 8192;
const ROOM = { room: 0, nx: 0, nz: 0 };
export class Batch {
  // Append a complete static hotel shell in the ordinary lot order. Keep
  // the near indices separate. Walk the arrays to avoid a large argument
  // list and to preserve full precision before packing at tile completion.
  hotelShell(other:Batch){
    const start=this.light.length;
    this.pos=this.pos.concat(other.pos);
    this.rgb=this.rgb.concat(other.rgb);
    this.light=this.light.concat(other.light);
    this.skins=this.skins.concat(other.skins);
    this.paving=this.paving.concat(other.paving);
    for(const i of other.indices)this.indices.push(start+i);
    for(const i of other.trim)this.trim.push(start+i);
    for(const lamp of other.lamps)this.lamps.push(lamp);
  }
  harborDetail=false;
  harborPanels?:Banner[];
  private farShell=false;
  surveyed=false;
  fronts:Map<number,FrontPlan> | null = null;   // (neon pass 4, step 3) the slots of the walk that take a front
  private pos: number[] = [];
  private indices: number[] = [];
  private readonly fine:number[]=[];
  private concrete: number[] = [];
  private rgb: number[] = [];
  private light: number[] = [];
  readonly lamps: {x:number;z:number}[] = [];
  // Futuristic Anaheim: the tile's neon signs and its wet-street reflections, drawn by the district's one sign mesh
  // and one streak mesh (Neon.ts), never by the tile.
  readonly neon: NeonSign[] = [];
  readonly glints: Glint[] = [];
  // The street gates' posts, one list per gate (for the tests: every post clear of every link's paved width).
  readonly gates: {x:number;z:number}[][] = [];
  // (neon pass 3) the street kit's, the people's and the parked cars' records (Kit.ts, KitRules.ts)
  readonly kit = new KitBuilder();
  // (neon pass 4) the tile's shade trees: where they stand (Blocks.verge), and their records (KitRules.plantTrees)
  readonly trees: {x:number;z:number;h:number;n:number}[] = [];
  planted = new Float32Array(0);
  // Position along the road and signed lane coordinate. Packed into
  // four bytes per corner. Zero denotes ordinary architecture.
  private paving:number[]=[];
  // Ultra leap 4: what a corner is made of, one byte, read by day on High and Ultra only (DayStreet.ts lists them), and
  // the tile's plants for the leaf cards (Planting.ts).
  private skins:number[]=[];
  skin = 0;
  private roles:number[]=[];
  readonly plants:number[]=[];
  // A building's colours by role: its wall, its stone trim, its awning. Anything else is plain metal.
  // (each role is 60 past the last; the glazing's are window, -, door, shop window)
  facade(wall:number,trim:number,awning:number) { this.roles=[wall,trim,awning]; }
  private skinOf(colour:number) {
    if (this.skin<16) return this.skin;
    const k=this.roles.indexOf(colour);
    return this.skin+60*(k<0 ? 3 : k);
  }
  // The last panel is a shop's window (3), a door (2) or a plain window (0).
  pane(role:number) { if (this.skin>=16) this.skins.fill(this.skin+60*role,this.skins.length-4); }
  private col = new THREE.Color();
  private lastColour = -1;
  // Share corners within a panel. Adjacent panels retain their hard
  // creases, individual paint colours and per-corner illumination.
  triangle(c:number,...v:number[]) {
    const first=this.light.length;
    this.indices.push(first,first+1,first+2);
    this.face(c,v);
  }
  quad(c:number,...v:number[]) {
    const first=this.light.length;
    this.indices.push(first,first+1,first+2,first,first+2,first+3);
    this.face(c,v);
  }
  private face(c:number, v:number[]) {
    // Negative palette entries are the lit windows, lamp faces and floodlights.
    const colour=Math.abs(c);
    if (this.lastColour!==colour) {
      const known=LINEAR.get(colour);
      if (known) this.col.setRGB(known[0],known[1],known[2],THREE.LinearSRGBColorSpace);
      else { this.col.setHex(colour); if (LINEAR.size<4096) LINEAR.set(colour,[this.col.r,this.col.g,this.col.b]); }
      this.lastColour=colour;
    }
    const skin=this.skinOf(colour);
    for (let i=0;i<v.length;i+=3) {
      this.pos.push(v[i],v[i+1],v[i+2]);
      this.skins.push(skin);
      this.paving.push(0,0);
      this.rgb.push(this.col.r,this.col.g,this.col.b);
      this.light.push(c < 0 ? 255 : 0);
    }
  }
  // Reuse the spare paving coordinate on glass. Give the lintel a cool
  // reflection and the sill a dark return. Whole bays fit between the jambs.
  // Futuristic Anaheim: `cyber` tags the bays with code 7 (the spare code), and only tagged bays take the cool-white
  // office light and the sky in the glass; untagged glazing (Vega & Vinnie's, the Diamond lot's shed and compound)
  // keeps its START look exactly.
  glazing(width:number,seed:number,cyber=false) {
    const bays=Math.min(26,Math.max(1,Math.round(width/3.35)));
    const offset=1+seed%4, start=this.light.length-4;
    const lit=this.light[start]>0;
    this.pane(width===6.7 ? 2 : 0);
    for(let i=0;i<4;i++) {
      const j=start+i, k=j*3;
      if (cyber) this.paving[j*2]=7;
      this.paving[j*2+1]=(offset+(i===1 || i===2 ? bays : 0))*1024;
      this.light[j]=lit ? (i<2 ? 81 : 220) : (i<2 ? 4 : 16);
      if(i<2) {
        this.rgb[k]*=0.39;this.rgb[k+1]*=0.46;this.rgb[k+2]*=0.55;
      } else {
        this.rgb[k]+=0.09;this.rgb[k+1]+=0.14;this.rgb[k+2]+=0.18;
      }
    }
  }
  // Futuristic Anaheim (owner, 2026-12-16: "incorporate futuristic cyberpunk looking buildings and signs throughout
  // Anaheim"). Tag the last `count` corners with a light code in the spare paving coordinate. Codes 1-7 sit below
  // the road's first station (8 eighths), so the lane, kerb and glazing branches never see them: 1 a neon tube,
  // 2 a flickering tube, 3 a red aviation beacon, 4 crown structure (unlit), 5 a crown tube, 6 curtain glass. `y`
  // is the tube's phase (0..1023) or, on curtain glass, metres along the face x 128 per corner.
  code(kind:number,...y:number[]) {
    const n=Math.max(y.length,4), first=this.paving.length-2*n;
    for (let i=0;i<n;i++) { this.paving[first+2*i]=kind; this.paving[first+2*i+1]=y[i] ?? y[0] ?? 0; }
  }
  // A whole box (five faces, twenty corners) as one code.
  codeBox(kind:number,phase:number) {
    for (let i=this.paving.length-40;i<this.paving.length;i+=2) { this.paving[i]=kind; this.paving[i+1]=phase; }
  }
  // Futuristic Anaheim: a venue's own grounds (Vega & Vinnie's court and patio, the Diamond lot's car park and yard)
  // stay as they were: its plain ground corners are tagged dry (paving (0, -1)) so the night's wet look passes them
  // by, and its lamps cast no streak (Cyber.lampGlints).
  readonly dryLamps = new Set<{x:number;z:number}>();
  venue(build:()=>void) {
    const first=this.light.length, lamps=this.lamps.length;
    build();
    for (let i=first;i<this.light.length;i++) if (this.paving[2*i]===0 && this.paving[2*i+1]===0) this.paving[2*i+1]=-1;
    for (let i=lamps;i<this.lamps.length;i++) this.dryLamps.add(this.lamps[i]);
  }
  // Neon pass 2 (owner, 2026-12-20: "more HD"): a district building's plain surfaces above the ground are tagged
  // with its seed in the spare paving coordinate ((0, -2 - seed): -1 is the venues' dry ground, glazing is positive,
  // the light codes have their own x), and the shader draws the facade's detail on them: seams, ledges, conduits,
  // vents, a wash of the building's own light. The venues' buildings are never wrapped, so they keep their walls.
  walls(seed:number,build:()=>void) {
    this.skin=16+Math.abs(seed)%60; this.roles=[];
    const tag=-2-(Math.abs(seed)%2000), lists=[this.indices,this.trim], from=lists.map(l=>l.length);
    this.farShell=!!this.harborPanels;
    build();
    this.farShell=false;
    this.skin=0;
    // (by triangle: a face with any corner off the ground is the building's, every corner of it takes the tag, so the
    // tag is one value across the face; a flat piece on the ground stays ground)
    const pos=this.pos, pav=this.paving;
    for (let k=0;k<2;k++) {
      const l=lists[k];
      for (let i=from[k];i+2<l.length;i+=3) {
        const a=l[i], b=l[i+1], c=l[i+2];
        if (!(pos[3*a+1]>0.3 || pos[3*b+1]>0.3 || pos[3*c+1]>0.3)) continue;
        if (pav[2*a]===0 && pav[2*a+1]===0) pav[2*a+1]=tag;
        if (pav[2*b]===0 && pav[2*b+1]===0) pav[2*b+1]=tag;
        if (pav[2*c]===0 && pav[2*c+1]===0) pav[2*c+1]=tag;
      }
    }
  }
  private readonly trim:number[]=[];
  // Close-up trim is appended to the same index buffer as the kerb
  // strips. Beyond the existing tile range it costs no submitted faces.
  near(build:()=>void) {
    // The Retro tile already has its solid walls and four-frond far palms.
    if(this.farShell || (this.harborPanels&&this.skin===1))return;
    const saved=this.indices;
    this.indices=this.trim;
    try { build(); } finally { this.indices=saved; }
  }
  // A smooth patch shares positions and normals across its triangles.
  patch(c:number,indices:number[],v:number[],tones?:number[]) {
    const start=this.light.length;
    for (const i of indices) this.indices.push(start+i);
    this.face(c,v);
    if (tones) for(let i=0;i<tones.length;i++) for(let k=0;k<3;k++) this.rgb[3*(start+i)+k]*=tones[i];
  }
  // Map the narrow scores already used on concrete across the height of
  // the trunk. A continuous coordinate keeps old leaf scars in register.
  rings(base:number,top:number) {
    const first=this.paving.length-8;
    for (let i=0;i<4;i++) this.paving[first+2*i]=-16-Math.round((i<2 ? base : top)*36);
  }
  // Bake local shade into the last panel's four existing corners.
  tone(a:number,b:number,c:number,d:number) {
    const first=this.rgb.length-12;
    for (let i=0;i<4;i++) {
      const scale=i===0 ? a : i===1 ? b : i===2 ? c : d;
      for (let k=0;k<3;k++) this.rgb[first+3*i+k]*=scale;
    }
  }
  // Landscape uplights fall away along the shaft. Use the existing four
  // corners per side so the palm does not acquire another draw or buffer.
  uplight(base:number,top:number) {
    const last=this.light.length;
    this.light.fill(base,last-4,last-2);
    this.light.fill(top,last-2);
  }
  // The lamps' bake lights every corner near the ground, a wall's foot and a car's sill with it. These last `n` stand clear.
  clear(n:number) { for (let i=this.light.length-n;i<this.light.length;i++) if (!this.light[i]) this.light[i]=1; }
  // Sample the same palette on either side of a tile seam. The incidental
  // clear ground between mapped lawns, driveways and lots has a warmer, drier
  // cast by the ballpark. The material interpolates these colours for free.
  ground(x:number,z:number) {
    const dry = new THREE.Color(0xa39378), green = new THREE.Color(0x697846);
    const tint = new THREE.Color(), n=4, step=TILE/n;
    const first=this.light.length;
    for(let row=0;row<=n;row++) for(let col=0;col<=n;col++) {
      const a=x+col*step, b=z+row*step;
      const mix=0.45+0.17*Math.sin(a*0.013+b*0.024)+0.15*Math.cos(a*0.041-b*0.012)
        +0.15*Math.min(1,Math.max(-1,(a+6880)/900));
      tint.copy(green).lerp(dry,mix);
      this.pos.push(a,-0.1,b);this.rgb.push(tint.r,tint.g,tint.b);
      this.paving.push(0,0);this.light.push(0);this.skins.push(0);
      if(row<n&&col<n) {
        const j=first+row*(n+1)+col;
        this.indices.push(j,j+n+1,j+n+2,j,j+n+2,j+1);
      }
    }
  }
  // Flush foundation shadows and planting beds need no underground sides.
  pad(x:number,z:number,w:number,d:number,angle:number,color:number) {
    const u=Math.cos(angle)*w/2, v=-Math.sin(angle)*w/2;
    const a=Math.sin(angle)*d/2, b=Math.cos(angle)*d/2, y=-0.084;
    this.quad(color,x-u-a,y,z-v-b,x-u+a,y,z-v+b,x+u+a,y,z+v+b,x+u-a,y,z+v-b);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,angle:number,color:number,emission=255) {
    const u = Math.cos(angle)*w/2, v = -Math.sin(angle)*w/2;
    const a = Math.sin(angle)*d/2, b = Math.cos(angle)*d/2;
    const xx = [x-u-a,x-u+a,x+u+a,x+u-a], zz = [z-v-b,z-v+b,z+v+b,z+v-b];
    const lo = y-h/2, hi = y+h/2;
    for (let i=0; i<4; i++) {
      const j = (i+1)%4;
      this.quad(color,xx[i],lo,zz[i],xx[j],lo,zz[j],xx[j],hi,zz[j],xx[i],hi,zz[i]);
    }
    this.quad(color,xx[0],hi,zz[0],xx[1],hi,zz[1],xx[2],hi,zz[2],xx[3],hi,zz[3]);
    if (emission!==255) this.light.fill(emission,this.light.length-20);
  }
  // Blend the two ends of a strip using the batch's existing vertex colours.
  // Corners 0 and 3 belong to the first station, 1 and 2 to the second.
  private shade(first:number,last:number) {
    for (let i=0; i<4; i++) {
      const scale=i===0 || i===3 ? first : last;
      const j=this.rgb.length-12+i*3;
      this.rgb[j]*=scale; this.rgb[j+1]*=scale; this.rgb[j+2]*=1+0.78*(scale-1);
    }
  }
  strip(p: Path, a:number, b:number, l:number, r:number, y:number, color:number, blend?:Link, l0=l, r0=r) {
    const A = p.at(a,l0), B = p.at(a,r0), C = p.at(b,r), D = p.at(b,l);
    this.quad(color,A.x,y,A.z,D.x,y,D.z,C.x,y,C.z,B.x,y,B.z);
    if (blend) this.shade(this.grade(blend,a),this.grade(blend,b));
    // Signed station in eighths of a metre. For a walk, the second value
    // spans both outside edges. On asphalt it measures the actual lanes.
    if(y===-0.05 || y===0 || y===0.006) {
      const walk=y<0, scale=walk ? -8 : 8;
      for(let i=0;i<4;i++) {
        const j=this.paving.length-8+i*2, d=i===0 ? l0 : i===3 ? r0 : i===1 ? l : r;
        this.paving[j]=Math.round((1+(i===0||i===3 ? a : b))*scale);
        const outer=i===0 || i===3 ? Math.max(Math.abs(l0),Math.abs(r0)) : Math.max(Math.abs(l),Math.abs(r));
        this.paving[j+1]=Math.round(1024*(walk ? d/outer : (d-p.edgeL)/p.laneWidth));
      }
      // (by day: the pavement's half width; the lanes and the margin outside them, in eighths of a metre)
      this.skins.fill(this.width(p,walk,Math.max(Math.abs(l),Math.abs(r))),this.skins.length-4);
      if (l0!==l || r0!==r) for (const i of [4,1]) this.skins[this.skins.length-i]=this.width(p,walk,Math.max(Math.abs(l0),Math.abs(r0)));
    }
  }
  private width(p:Path, walk:boolean, w:number) {
    // Three bits for 1–8 lanes. Use the unused zero code for eight (DayStreet).
    return walk ? Math.min(255,Math.round((w-2.8)*8)) : (p.lanes===8 ? 0 : Math.min(7,p.lanes))*32+clamp(Math.round((w+p.edgeL)*8),0,31);
  }
  // (Ultra leap 4) a strip that carries straight on from the last one of its line shares that one's far corners: the
  // same picture from half the corners, which pays for the day's planting. `last` is the line's far corner, -1 at a break.
  private run(last:number, p:Path, a:number, b:number, l:number, r:number, y:number, color:number, l0=l, r0=r) {
    if (last<0) { this.strip(p,a,b,l,r,y,color,undefined,l0,r0); return this.light.length-3; }
    const D=p.at(b,l), C=p.at(b,r), walk=y<0, n=this.light.length, w=Math.max(Math.abs(l),Math.abs(r));
    this.indices.push(last,n,n+1,last,n+1,last+1);
    this.face(color,[D.x,y,D.z,C.x,y,C.z]);
    for (let i=0;i<2;i++) {
      const d=i ? r : l;
      this.paving[2*(n+i)]=Math.round((1+b)*(walk ? -8 : 8));
      this.paving[2*(n+i)+1]=Math.round(1024*(walk ? d/w : (d-p.edgeL)/p.laneWidth));
      this.skins[n+i]=this.width(p,walk,w);
    }
    return n;
  }
  // A venue aisle's last strip stays dry at night: its lane coordinate + 16 (the shader's fract() is unchanged).
  // (Under a lot's own asphalt it carries no lanes: the venues' plain dry ground.)
  private dry(y=0) {
    if (y) { for (let i=this.paving.length-7;i<this.paving.length;i+=2) this.paving[i]=-1; return; }
    for (let i=this.paving.length-7;i<this.paving.length;i+=2) this.paving[i]+=16*1024;
  }
  // The bevel shares the lighter shoulder tone with the freeway, even when
  // rounding a bend. Ease to the darker street mix over the next two slabs.
  private grade(road:Link,s:number) {
    const d=road.arrival ? s-road.arrival.station : road.departure!.station-s;
    return 1+0.61*Math.max(0,Math.min(1,(18-d)/14));
  }
  // Continue the existing shoulder through the camera cut. Fade the barrier
  // to street level before the junction, in the same batch as the asphalt.
  private shoulder(road:Link, id:number) {
    const join=road.arrival ?? road.departure;
    if (!join) return;
    const p=road.path(), {station}=join;
    const direction=road.arrival ? 1 : -1;
    const end=Math.min(9,road.arrival ? p.len-station-11 : station-32);
    if (end<1) return;
    for (const side of [-1,1]) {
      for (let a=-12;a<end;a+=3) {
        const b=Math.min(end,a+3);
        const s=station+direction*a, t=station+direction*b;
        if (s<0 || t<0 || s>p.len || t>p.len) continue;
        const m=p.sample((s+t)/2);
        if (key(m.x,m.z)!==id) continue;
        const A=shoulderRow(road,side,a,end), B=shoulderRow(road,side,b,end);
        this.quad(0x494c51,...A.inner,...B.inner,...B.foot,...A.foot);
        this.shade(this.grade(road,s),this.grade(road,t));
        if (side<0 ? road.openLeft : road.openRight) continue;
        this.concrete.push(this.pos.length/3);
        this.quad(0x89857e,...A.foot,...B.foot,...B.knee,...A.knee);
        // The concrete foot picks up road grime. Leave the cap sunlit.
        for (const i of [0,1]) {
          const j=this.rgb.length-12+i*3;
          this.rgb[j]*=0.58; this.rgb[j+1]*=0.60; this.rgb[j+2]*=0.63;
        }
        this.concrete.push(this.pos.length/3);
        this.quad(0xaba9a2,...A.knee,...B.knee,...B.top,...A.top);
        this.quad(0xc2bfb5,...A.top,...B.top,...B.cap,...A.cap);
        this.quad(0x95928a,...A.cap,...B.cap,...B.back,...A.back);
      }
    }
  }
  // End the stripes where two road surfaces overlap. Check the midpoint
  // too: an entire narrow ramp can be inside one 8 m street segment.
  private paint(p:Path,a:number,b:number,line:number,half:number,color:number,others:Link[],tail=line) {
    const firstStation=a, slope=tail===line ? 0 : (tail-line)/(b-a);
    const offset=(s:number)=>line+(s-firstStation)*slope;
    for (const other of others) {
      const q=other.path(), margin=other.width+8;
      const mid=p.at((a+b)/2,offset((a+b)/2));
      if (mid.x<q.minX-margin || mid.x>q.maxX+margin || mid.z<q.minZ-margin || mid.z>q.maxZ+margin) continue;
      // At a shallow merge (Chapman to CA-22 West) keep the whole taper
      // clear of the ramp, including the line of travel at either end.
      const clearance=(s:number,d:number)=>{
        const pt=p.at(s,d);
        return other.gap(pt.x,pt.z,true)-half;
      };
      const gap=(s:number)=>slope
        ? Math.min(clearance(s,offset(s)),clearance(s,line),clearance(s,tail))
        : clearance(s,line);
      const first=gap(a), last=gap(b);
      if (first<=0 && last<=0) return;
      if (first<0) a+=(b-a)*first/(first-last);
      else if (last<0) b-=(b-a)*last/(last-first);
      else if (slope ? gap((a+b)/2)<0 : other.gap(mid.x,mid.z,true)<half) return;
      // The linear estimate is conservative on a straight, less so at
      // a rounded cap or a bend. Stop short if it still falls on pavement.
      if (b-a<=0.05 || (first<0 && gap(a)<-0.12) || (last<0 && gap(b)<-0.12)) return;
    }
    const lo=offset(a), hi=offset(b);
    this.strip(p,a,b,hi-half,hi+half,0.014,color,undefined,lo-half,lo+half);
  }
  road(road:Link, id:number, graph:StreetGraph, arms=approaches(graph,road)) {
    // The one median connector owns all four ramps in its tile.
    if (road.id===17) harborReturns(this,id,graph);
    const pockets=laneGuides(this,graph,road,id,arms), centre=medianLine(road);
    const join = road.arrival ?? road.departure;
    if (join) this.shoulder(road,id);
    const p = road.path(), w = road.width;
    const crossing=(graph.cells.get(id) ?? []).filter(other=>other!==road &&
      (join || other.arrival || other.departure));
    // A parking throat branches off an otherwise continuous street.
    // Stop at its flared lip rather than erasing 20 m of approach paint.
    const setback = (node:number) => {
      const arms=graph.nodes.get(node);
      if (!arms || arms.length<=2) return 0;
      if (arms.length===3 && arms.some(a=>a!==road && a.label===road.label)) {
        const aisle=arms.find(a=>isVenueRoad(a.label));
        if (aisle && aisle!==road) return aisle.halfWidth(0)+0.2;
      }
      return 10;
    };
    const start = road.departure ? 13 : setback(road.from);
    const end = p.len - setback(road.to);
    // Leave the signal crosswalk and the stop bar clear of centre paint.
    const yellowStart=arms.some(a=>a.path!==p) ? STOP : start;
    const yellowEnd=arms.some(a=>a.path===p) ? p.len-STOP : end;
    // (repair, 2026-12-21) Where two links of one street meet at a bend their strips can stop short of each other and
    // leave a sliver of the bare ground showing (a green sliver across Lincoln at -7717, -12917, in the hero frame
    // since v80). Each end of a through street is carried 0.9 m past its node on a patch 4 mm under the road. Looks
    // only: no collider, no lane.
    if (!join && !isVenueRoad(road.label)) for (const [node, s0, s1] of [[road.from, 0, 0.6], [road.to, p.len, p.len - 0.6]] as [number, number, number][]) {
      const arms = graph.nodes.get(node);
      // (every node but a dead end: at the hero spot it is a T, the two Lincoln links' ends half a metre apart)
      if (!arms || arms.length < 2) continue;
      const e = p.sample(s0), i = p.sample(s1);
      if (key(e.x, e.z) !== id) continue;
      const dl = Math.hypot(e.x - i.x, e.z - i.z) || 1, dx = (e.x - i.x) / dl * 0.9, dz = (e.z - i.z) / dl * 0.9;
      const edge=road.halfWidth(s0), l = p.at(s0, -edge), r = p.at(s0, edge);
      // (the road's own grey less the wear its shader takes off the strips, so the patch does not read lighter by day)
      this.quad(0x424549, l.x, -0.004, l.z, r.x, -0.004, r.z, r.x + dx, -0.004, r.z + dz, l.x + dx, -0.004, l.z + dz);
    }
    const line=[-1,-1,-1,-1];
    let done=-1;
    for (let a = 0; a < p.len; a += 8) {
      const b = Math.min(p.len,a+8), m = p.sample((a+b)/2);
      if (key(m.x,m.z) !== id) continue;
      if (isVenueRoad(road.label)) {
        // Sample both ends and both knots of the entrance flare. An 8 m
        // constant-width strip used to promise a turn outside the driveable edge.
        const bar=road.label===BAR_ROAD, start=bar ? 4 : 8, end=bar ? 7.6 : 15;
        const pad=courtNear(m.x,m.z);
        for(let u=a;u<b;) {
          const v=Math.min(b,u<start ? start : u<end ? end : b);
          const lip=road.halfWidth(u), tail=road.halfWidth(v);
          // Keep the pad's markings and ground lighting above the aisle.
          const y=pad && [p.at(u,-lip),p.at(u,lip),p.at(v,-tail),p.at(v,tail)]
            .every(q=>padRoom(pad,q.x,q.z,ROOM).room>0) ? -0.07 : 0;
          this.strip(p,u,v,-tail,0,y,0x494c51,undefined,-lip,0);
          this.dry(y);
          this.strip(p,u,v,0,tail,y,0x494c51,undefined,0,lip);
          this.dry(y);
          u=v;
        }
        continue;
      }
      // Give the lamp pools a centre sample and keep the normal road surface
      // continuous at tile boundaries, including the edges of the medians.
      // Separate the blended ramp apron from a cross street by 6 mm.
      const y=join ? 0.006 : 0;
      const lip=road.halfWidth(a), tail=road.halfWidth(b);
      const go = !join && a===done;
      if (join) {
        this.strip(p,a,b,-tail,0,y,0x494c51,road,-lip,0);
        this.strip(p,a,b,0,tail,y,0x494c51,road,0,lip);
      } else {
        line[0]=this.run(go ? line[0] : -1,p,a,b,-tail,0,y,0x494c51,-lip,0);
        line[1]=this.run(go ? line[1] : -1,p,a,b,0,tail,y,0x494c51,0,lip);
      }
      // Share the actual road edge at each station. Avoid drawing the
      // concrete joints under every lane, with 6 cm of overlap for curves.
      const left=join ? w : lip, right=join ? w : tail;
      line[2]=this.run(go ? line[2] : -1,p,a,b,-right-2.8,-right+0.06,-0.05,0xb6afa1,-left-2.8,-left+0.06);
      line[3]=this.run(go ? line[3] : -1,p,a,b,right-0.06,right+2.8,-0.05,0xb6afa1,left-0.06,left+2.8);
      done=b;
      if (b <= start || a >= end) continue;
      const u = Math.max(a,start), v = Math.min(b,end);
      // Append nearby paint and kerb faces last so a shorter draw range
      // is enough for the far version. Keep ramp guides at every distance.
      const all=this.indices;
      if (!join) this.indices=this.fine;
      // The raised lip stops before each apron. Keep it off the ramp,
      // intersection pavement and median, including on divided streets.
      if (!join && u>=10 && v<=p.len-10) for (const side of road.twoWay ? [-1,1] : [1]) {
        const d=side*(road.halfWidth(u)+0.06), e=side*(road.halfWidth(v)+0.06);
        const mid=p.at((u+v)/2,(d+e)/2);
        if(drivewayAt(mid.x,mid.z,(v-u)/2+2.8)) continue;
        if(graph.near(mid.x,mid.z).some(other=>other!==road && other.gap(mid.x,mid.z,true)<(v-u)/2+0.4)) continue;
        const l=p.at(u,d),r=p.at(v,e);
        this.quad(0x837d74,l.x,-0.05,l.z,r.x,-0.05,r.z,r.x,0.052,r.z,l.x,0.052,l.z);
        this.strip(p,u,v,Math.min(e,e+side*.2),Math.max(e,e+side*.2),0.052,0xcec9b9,
          undefined,Math.min(d,d+side*.2),Math.max(d,d+side*.2));
      }
      for (const side of [-1,1]) {
        // Match Roads.markings at the seam. In particular, the wider
        // white stripe must not move sideways under a crossing car.
        const line = join ? side<0 ? join.ramp.edgeL-0.14 : join.ramp.edgeR+0.13 : side*(road.halfWidth(u)-0.38);
        const half = join ? side<0 ? 0.09 : 0.10 : 0.065;
        const paint = join ? side<0 ? 0xffdd68 : 0xfffdf4 : side<0 && !road.twoWay ? 0xe2b041 : 0xe8e5d9;
        // An overlapping street can run behind a closed concrete side
        // before the end of the apron. Continue this edge to the opening.
        const enclosed=road.arrival && v<=road.arrival.station+12 && (side<0 ? !road.openLeft : !road.openRight);
        if (enclosed) this.strip(p,u,v,line-half,line+half,0.014,paint);
        else if (road.departure && road.sign?.s!==31 && v-u>4) {
          // A gantry moved down the ramp indicates a long, shallow merge.
          // Clip at the 4 m centreline samples so both stripes emerge
          // cleanly from the cross street, including the Lincoln split.
          const mid=(u+v)/2;
          this.paint(p,u,mid,line,half,paint,crossing);
          this.paint(p,mid,v,line,half,paint,crossing);
        } else this.paint(p,u,v,line,half,paint,crossing,join ? line : side*(road.halfWidth(v)-0.38));
      }
      for (let lane=1;lane<p.lanes;lane++) {
        const offset = p.edgeL + lane * p.laneWidth;
        if (road.twoWay && lane*2 === road.lanes) {
          const lo=Math.max(u,yellowStart), hi=Math.min(v,yellowEnd);
          if (hi<=lo) continue;
          for (const j of [-centre,centre]) this.paint(p,lo,hi,j,0.07,0xefbc4e,crossing);
          if (centre>0.15 && hi-lo>=6) medianHatch(this,graph,road,(lo+hi)/2,centre);
        } else {
          // Solid pocket guide over the final approach, on the existing lane divider.
          const forward=(pockets&1) && lane===(road.twoWay ? p.lanes/2+1 : 1) && p.len-v<46;
          const reverse=(pockets&2) && lane===p.lanes/2-1 && u<46;
          const lo=reverse ? Math.max(u,STOP) : u;
          const hi=forward ? Math.min(v,p.len-STOP) : reverse ? v : Math.min(v,u+3);
          if(hi>lo) this.paint(p,lo,hi,offset,0.075,0xe9e5da,crossing);
        }
      }
      this.indices=all;
    }
  }
  addStadium() {
    const start=this.paving.length;
    // The ballpark and the big R from The Schefller's plan (Ballpark.ts, RSign.ts); Blocks.stadium is retired.
    ballpark(this); bigR(this);
    // (the R's neon keeps its code; its spare phase, -1, asks the vertex stage for the stadium's thinner haze)
    for(let i=start;i<this.paving.length;i+=2) { if (this.paving[i]===1) this.paving[i+1]=-1; else this.paving[i]=-32768; }
  }
  private bake(lo:number,hi:number){
    for (let i=lo;i<hi;i++) {
      const y = this.pos[i*3+1];
      if (y < -0.051 || y > 0.2 || this.light[i]) continue;
      const x = this.pos[i*3], z = this.pos[i*3+2];
      let glow = 0;
      for (let k=0;k<this.lamps.length;k++) {
        const lamp=this.lamps[k],dx=lamp.x-x;
        if(dx<=-22 || dx>=22)continue;
        const d2 = dx*dx + (lamp.z-z)**2;
        if (d2 < 484) glow = Math.max(glow,1-d2/484);
      }
      // A bright patch below the mast plus a softer skirt across the next
      // lane. Sample both lobes before quantisation so the 8 m road strips
      // keep their light between lamp stations. Pale concrete reflects more.
      const skirt=glow*glow;
      const bounce=y < -0.04 ? 144 : 112;
      this.light[i] = Math.round(bounce*skirt*(0.48+0.52*skirt*skirt));
    }
  }
  mesh(mat:THREE.Material) {return complete(this.meshParts(mat,false));}
  *meshParts(mat:THREE.Material,idle:boolean) {
    // Bake the lamps into the same byte as the lit windows. The night uniform
    // fades both in, with no additional lights, shadow passes or draw calls.
    if(idle){
      for(let i=0;i<this.light.length;){
        if(i)yield;
        // The road is first and has the most lamp tests. Most later
        // corners are above the ground and only need the height test.
        const end=Math.min(i+(i<8192 ? 2048 : 8192),this.light.length);
        this.bake(i,end);
        i=end;
      }
    }else this.bake(0,this.light.length);
    if(idle)yield;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    const colors=new Uint16Array(this.rgb.length);
    for(let i=0;i<colors.length;i++){
      if(idle && i>0 && !(i&32767))yield;
      colors[i]=Math.round(Math.min(1,this.rgb[i])*65535);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3,true));
    geo.setAttribute('paving',new THREE.Int16BufferAttribute(this.paving,2));
    geo.setAttribute('streetLamp',new THREE.Uint8BufferAttribute(this.light,1,true));
    geo.setAttribute('skin',new THREE.Uint8BufferAttribute(this.skins,1));
    const compact=this.surveyed && this.harborDetail;
    if(compact && this.light.length<=65535){
      const ix=new Uint16Array(this.indices.length+this.fine.length+this.trim.length);
      ix.set(this.indices);
      ix.set(this.fine,this.indices.length);
      ix.set(this.trim,this.indices.length+this.fine.length);
      geo.setIndex(new THREE.BufferAttribute(ix,1));
    }else geo.setIndex(this.indices.concat(this.fine,this.trim));
    geo.userData.trimCount=this.trim.length;
    geo.userData.farCount=this.indices.length;
    if(idle)yield;
    yield* vertexNormals(geo,idle);
    if(idle)yield;
    // Round the road-facing concrete toward its top without another bevel
    // strip. Neighbouring triangles then catch the same sky light.
    const normal=geo.getAttribute('normal');
    for (const start of this.concrete) {
      for (let i=start;i<start+4;i++) {
        const sign=normal.getY(i)<0 ? -1 : 1;
        const x=normal.getX(i), z=normal.getZ(i), y=normal.getY(i)+1.5*sign;
        const length=Math.hypot(x,y,z);
        normal.setXYZ(i,x/length,y/length,z/length);
      }
    }
    // Faces have hard edges. Quantise only after rounding the barrier caps.
    const packed=new Int8Array(normal.array.length);
    for(let i=0;i<packed.length;i++){
      if(idle && i>0 && !(i&32767))yield;
      packed[i]=Math.round(normal.array[i]*127);
    }
    geo.setAttribute('normal',new THREE.BufferAttribute(packed,3,true));
    if(idle)yield;
    if(this.harborPanels || compact)yield* shareRoad(geo,this.fine,compact,idle);
    const mesh = new THREE.Mesh(geo,mat);
    mesh.receiveShadow = true;
    if(this.surveyed) mesh.userData.harborDetail=this.harborDetail;
    mesh.userData.neon = spreadNames(this.neon);
    mesh.userData.glints = this.glints;
    mesh.userData.gates = this.gates;
    mesh.userData.plants = this.plants;
    mesh.userData.kit = this.kit.pack();
    mesh.userData.trees = this.planted;
    return mesh;
  }
}
// Immediate placement and jumping across the map must still finish this
// tick. The idle path uses exactly the same builders in the same order.
function complete<T>(job:Generator<void,T>){
  for(;;){const step=job.next();if(step.done)return step.value;}
}
export function tile(graph:StreetGraph, x:number, z:number, mat:THREE.Material, signals:Approach[],bowl=false,banners:Banner[]=[],detail=false,warm?:HarborJob) {
  if(warm){
    const mesh=warm.ready ?? complete(warm.steps!);
    signals.push(...warm.signals);
    banners.push(...warm.banners);
    return mesh;
  }
  return complete(tileParts(graph,x,z,mat,signals,bowl,banners,detail,false));
}
export function* tileParts(graph:StreetGraph, x:number, z:number, mat:THREE.Material, signals:Approach[],bowl:boolean,banners:Banner[],detail:boolean,idle:boolean) {
  const id = key(x+1,z+1), b = new Batch();
  b.harborDetail=detail;
  if(!detail&&harborBuilding&&harborTiles.has(id))b.harborPanels=banners;
  const survey=detail && !!harborBuilding && harborTiles.has(id);
  b.fronts = idle ? yield* frontParts(b,graph,id,survey,true) : planFrontage(b,graph,id,survey);
  // Remove the old procedurally added shops before allocating their props.
  for(const [k,f] of b.fronts){
    const q=f.road.path().at(f.s,f.side*(f.road.halfWidth(f.s)+5));
    if(inHarbor(q.x,q.z) || (f.wall && harborApproach(q.x,q.z)))b.fronts.delete(k);
  }
  for (const road of graph.cells.get(id) ?? []) {
    if(idle)yield;
    const arms=road.departure ? [] : approaches(graph,road);
    b.road(road,id,graph,arms);
    if (road.departure || road.arrival) rampGarden(b,road,id,graph);
    if (road.departure) {
      if (!road.sign) continue;
      const {s,offset}=road.sign;
      const p = road.path(), q = p.sample(s);
      // One warm downlight under the board, baked just like the lamps on
      // the cross street. Feed the pool to both tiles on a boundary.
      b.lamps.push(q);
      if (key(q.x,q.z) === id) {
        b.box(q.x,4.99,q.z,1.6,0.07,0.17,q.h,-0xffe4b0);
        const pole=p.at(s,offset);
        b.box(pole.x,3,pole.z,0.2,6.2,0.2,q.h,0x777e80);
        b.box(q.x,5.8,q.z,Math.abs(offset)*2,1.56,0.18,q.h,0x4d5858);
      }
      continue;
    }
    if(idle)yield;
    streetside(b,road,id,graph,banners);
    for (const a of arms) {
      const p = a.path, pt = p.at(p.len-11.24,p.edgeR-2.4);
      if (key(pt.x,pt.z) !== id) continue;
      signals.push(a); junctionMesh(b,a);
    }
  }
  for(const p of graph.returnCells.get(id) ?? []) {
    if(key(p.xs[0],p.zs[0])===id) drawReturn(b,p);
  }
  courtGuidePosts(b,id);
  forecourts(b,graph,id);
  if(idle){
    yield;
    yield* blockParts(b,id,graph,banners,true);
  }else blocks(b,id,graph,banners);
  furniture(b,graph,id);
  gates(b,graph,id);
  roadblocks(b,graph,id);
  // (neon pass 3: after the blocks, so the people take the colour of the signs round them; pass 4: and after every sign
  // has its last name, or a person or a tree would be lit in the colour of a name that is no longer there)
  // (the names settle first, so a front takes one that stands nowhere near it)
  if (b.fronts.size) spreadNames(b.neon);
  frontage(b,graph,id,b.fronts);
  rails(b,graph,id);
  spreadNames(b.neon);
  if(idle)yield;
  streetLife(b,graph,id);
  b.planted=plantTrees(b,graph,id);
  lampGlints(b,id);
  // (no streak on a venue's own ground: it stays dry at night)
  for (let i=b.glints.length-1;i>=0;i--) if (onVenueGround(b.glints[i].x,b.glints[i].z)) b.glints.splice(i,1);
  if (bowl) b.addStadium();
  // Opaque geometry fills the depth buffer before the underlying ground.
  b.ground(x,z);
  if(idle){
    yield;
    return yield* b.meshParts(mat,true);
  }
  return b.mesh(mat);
}

// The lane and slab coordinates turn with the road and stay put as the origin moves.
// Keep the draw budget and the colour pass shared with the buildings.
// The futuristic Anaheim pass (owner, 2026-12-16) adds its looks to the same material, as uniforms: wet (0..1, the
// night's freshly wet streets or the simulated rain, whichever is more, never both added), the clock and motion
// (flickering tubes and beacons; 0 with reduced motion or a stepped-down governor), extras (rooftop crowns: collapsed
// in the vertex shader when off, the first thing dropped) and the sky's colour for the glass and the wet sheen.
// dusk (0..1) is the neon's own curve: off in daylight, about 60 % at sunset, whole from twilight on (Game sets it
// from the sun's height, so it follows the live clock too).
export interface CityLook {
  wet:{value:number}; clock:{value:number}; motion:{value:number}; extras:{value:boolean}; sky:{value:THREE.Color};
  dusk:{value:number}; retro:{value:number};
  // (neon pass 2) the camera in the district's frame and the haze's colour, for the wet road's skyline reflection
  cam:{value:THREE.Vector3}; haze:{value:THREE.Color};
  mirror:{value:THREE.Texture|null}; mirrorM:{value:THREE.Matrix4}; mirrorOn:{value:number}; mirrorSpan:{value:number};
  // (repair) the player's car in the district's frame (x, z, its heading's unit vector): its tail lamps on the wet road
  car:{value:THREE.Vector4};
  // (Ultra leap 4) how much of the day's street shows: 1 by day on High and Ultra, gone by dusk, 0 in Retro
  // (neon pass 4) leaf: 1 on High and Ultra at every hour (the leaf-card palms and beds stay in after dark), 0 in Retro: 176 triangles a palm is over its budget
  readonly day:{readonly value:number}; readonly leaf:{readonly value:number}; sun:{value:THREE.Vector3};
  // (neon pass 3) the simulated rain (0..1): the people's umbrellas and how many are out
  rain:{value:number};
}
export const cityLook = (film=() => false):CityLook => { const look:CityLook = {
  wet:{value:0}, clock:{value:0}, motion:{value:1}, extras:{value:true}, sky:{value:new THREE.Color(0x9ab0c8)},
  dusk:{value:0}, retro:{value:0}, cam:{value:new THREE.Vector3()}, haze:{value:new THREE.Color(0x101830)},
  mirror:{value:null}, mirrorM:{value:new THREE.Matrix4()}, mirrorOn:{value:0}, mirrorSpan:{value:1}, car:{value:new THREE.Vector4(1e6,1e6,0,1)}, rain:{value:0},
  sun:{value:new THREE.Vector3(0.3,0.8,0.5)},
  leaf:{ get value() { return film() && look.retro.value < 0.5 ? 1 : 0; } },
  day:{ get value() { return film() && look.retro.value < 0.5 ? 1-THREE.MathUtils.smoothstep(look.dusk.value,0.02,0.5) : 0; } },
}; return look; };
export function streetMaterial(night:{value:number},ultra:{value:boolean},look:CityLook=cityLook()) {
  const mat = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  mat.onBeforeCompile = shader => {
    shader.uniforms.urbanHarbor = {get value(){return !!harborBuilding;}};
    shader.uniforms.urbanNight = night;
    shader.uniforms.urbanDetail = ultra;
    shader.uniforms.urbanWet = look.wet;
    shader.uniforms.urbanClock = look.clock;
    shader.uniforms.urbanMotion = look.motion;
    shader.uniforms.urbanExtras = look.extras;
    shader.uniforms.urbanSky = look.sky;
    shader.uniforms.urbanDusk = look.dusk;
    shader.uniforms.urbanRetro = look.retro;
    shader.uniforms.urbanBare = STEP_U.bare;
    shader.uniforms.urbanCam = look.cam;
    shader.uniforms.urbanHaze = look.haze;
    shader.uniforms.urbanMirror = look.mirror; shader.uniforms.urbanMirrorM = look.mirrorM; shader.uniforms.urbanMirrorOn = look.mirrorOn; shader.uniforms.urbanMirrorSpan = look.mirrorSpan; shader.uniforms.urbanCar = look.car;
    shader.uniforms.urbanDay = look.day; shader.uniforms.urbanLeaf = look.leaf; shader.uniforms.urbanSun = look.sun;
    shader.uniforms.urbanGrain = { get value() { return look.day.value>0 ? grainTexture() : null; } };
    shader.vertexShader = 'attribute float skin; varying float citySkin; uniform float urbanDay, urbanLeaf; attribute float streetLamp; attribute vec2 paving; varying vec4 street; varying vec3 cityPos, cityNor; uniform bool urbanExtras;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      // Beacons and crowns (codes 3-5) fold to a point when the extras are off: no fragments, no rebuild.
      if (!urbanExtras && paving.x > 2.5 && paving.x < 5.5) transformed = vec3(0.);
      street = vec4(paving.x * 0.125,paving.y * 0.0009765625,position.y,streetLamp);
      cityPos = position; cityNor = normal; citySkin = skin;
      // (by day the leaf cards stand in for the old crowns: Planting.ts)
      if (skin == 1. && urbanLeaf > 0.5) transformed = vec3(0.);`).replace(
      '#include <fog_vertex>', `#include <fog_vertex>
      #ifdef USE_FOG
        if (paving.x < -32767.0 || (paving.x == 1.0 && paving.y < -0.5)) vFogDepth = length(mvPosition.xyz) * 0.40;
      #endif`);
    shader.fragmentShader = `uniform float urbanNight; uniform bool urbanDetail; varying vec4 street; varying vec3 cityPos, cityNor;
      uniform bool urbanHarbor;
      uniform float urbanWet, urbanClock, urbanMotion, urbanDusk, urbanRetro, urbanBare; uniform vec3 urbanSky, urbanCam, urbanHaze; uniform sampler2D urbanMirror; uniform mat4 urbanMirrorM; uniform float urbanMirrorOn, urbanMirrorSpan; uniform vec4 urbanCar;
      ${CITY_SKYLINE}
      ${DAY_GLSL}
      ${ROOMS_GLSL}
      float cHash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
      float cNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(cHash(i), cHash(i + vec2(1., 0.)), f.x), mix(cHash(i + vec2(0., 1.)), cHash(i + vec2(1., 1.)), f.x), f.y); }
      // a line d metres from its centre, w wide, one pixel soft, fading out as it goes subpixel
      float cLine(float d, float w, float aa) { return (1. - smoothstep(w, w + aa, d)) * min(1., 2.5 * w / max(aa, 1e-5) + 0.12); }
      vec3 cAccent(float k) {
        return k < 0.17 ? vec3(0.0, 0.90, 1.0) : k < 0.34 ? vec3(1.0, 0.17, 0.84) : k < 0.5 ? vec3(0.60, 0.30, 1.0)
          : k < 0.67 ? vec3(1.0, 0.65, 0.20) : k < 0.84 ? vec3(0.36, 0.95, 0.82) : vec3(0.55, 0.84, 1.0);
      }
` + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float glow = street.w;
      // Neon (codes 1-5), curtain glass (6), cool-white office bays and the wet ground share these.
      float tube = 0., cool = 0., glass = 0., cyber = 0., curtain = 0., inside = 0.;
      float ground = step(street.z, 0.06) * step(-32760., street.x * 8.);
      // Ground that stays dry: the venues' own courts, patios and car parks (paving (0, -1)) and their aisles (a
      // venue road's lane coordinate + 16, Batch.venue): they keep their START look.
      float dryRoad = street.x > 0.95 && street.y > 12. ? 1. : 0.;
      if ((street.x == 0. && street.y < 0.) || dryRoad > 0.5) ground = 0.;
      vec3 wallGlow = vec3(0.), roomGlow = vec3(0.);
      vec3 harborRoom = vec3(-1.);
      float roomK = 0., wallShade = 1., leafK = 0.;
      if (street.x > 0. && street.x < 0.95) {
        float code = floor(street.x * 8. + 0.5), phase = street.y * 1.024;
        // (7: a cyber building's window bay, Batch.glazing: lit and shaded by the glazing branch below)
        if (code > 6.5) cyber = 1.;
        else if (code > 5.5) {
          glow = 0.;
          // Spandrels every 3.6 m of height and mullions every 1.5 m along the face, from the corner coordinate.
          glass = 1.;
          float rise = street.z * 0.2778, along = street.y * 5.333;
          float aa = clamp(fwidth(rise) + fwidth(along), 0.002, 0.5);
          float slab = smoothstep(0.37 - aa, 0.40 + aa, abs(fract(rise) - 0.5));
          float mull = smoothstep(0.455 - aa, 0.48 + aa, abs(fract(along) - 0.5)) * (1. - 2. * aa);
          diffuseColor.rgb *= 1. + 0.55 * slab + 0.35 * mull;
          // Each pane catches the sky a little differently (a deterministic hash per pane, fading with distance as
          // the panes become subpixel), and the glass reflects more sky higher up: by day a tower reads as glass.
          float pane = fract(sin(dot(floor(vec2(rise, along)), vec2(12.9898, 78.233))) * 43758.5453);
          curtain = (0.75 + 0.5 * pane * (1. - smoothstep(0.1, 0.4, aa))) * mix(0.8, 1.35, smoothstep(2., 30., street.z));
        } else if (code < 3.5 || code > 4.5) {
          glow = 0.;
          tube = 1.;
          // (a soft light: Batch SOFT. The Schefller's balconies in their own colours, well under a sign's tube)
          if (code < 1.5 && street.y > 7.9) { inside = 1.; tube = street.y - 8.; }
          else if (code < 1.5 && street.y > 1.9) tube = (street.y - 2.) * (urbanRetro > 0.5 ? 0.7 : 0.2);
          float t = urbanClock * urbanMotion;
          if (code > 1.5 && code < 2.5) {
            // A tube that stutters now and then: short bursts of drop-outs, steady in between (and steady, fully
            // lit, when motion is off: reduced motion or a stepped-down governor).
            float burst = step(0.86, fract(t * 0.11 + phase * 7.31));
            float n = fract(sin(floor(t * 14. + phase * 91.) * 12.9898) * 43758.5453);
            tube = urbanMotion > 0.5 ? 1. - 0.85 * burst * step(n, 0.45) : 1.;
          } else if (code > 2.5) {
            // An aviation beacon: a short red flash every 1.4 s (steady when motion is off).
            tube = urbanMotion > 0.5 ? 0.12 + 0.88 * step(0.78, fract(t * 0.714 + phase)) : 0.8;
          }
        } else glow = 0.;
      }
      #ifdef CITY_HIGH
      // Simpler wear, glazing and joint profiles for High. Keep the paint,
      // physical kerb and actual facade mesh shared between the presets.
      if (street.x > 0.95) {
        float rut = abs(abs(fract(street.y)-0.5)-0.225);
        diffuseColor.rgb *= 0.915+clamp(1.05*rut-0.047,0.,0.105);
      } else if ((street.x==0. || cyber > 0.5) && street.y>0.) {
        float pane=clamp(15.*(0.482-abs(fract(street.y)-0.5)),0.,1.);
        float blind=fract(floor(street.y)*0.618);
        diffuseColor.rgb *= (0.3+0.7*pane)*(0.9+0.2*blind);
        glow *= pane*(0.2+0.8*step(0.46,blind));
        cool = cyber * step(0.68, fract(floor(street.y)*0.371+0.21));
        glass = cyber;
        ground = 0.;
      } else if (street.x<0. && street.x>-4095.) {
        float joint=abs(fract(street.x*0.625)-0.5);
        diffuseColor.rgb *= 1.0-clamp(0.32-10.*joint,0.,0.32);
      }
      #else
      if (street.x > 0.95) {
        // Vary the two polished paths in each lane without changing the paint.
        float wheel = abs(fract(street.y)-0.5);
        float tracks = smoothstep(0.045,0.144,abs(wheel-0.225));
        diffuseColor.rgb *= 0.915 + 0.105 * tracks;
        if (urbanDetail && urbanDay < 0.999) {
          // (pass 3, item 4) filtered aggregate, not a nearest-sampled cell: two octaves of value noise, each faded
          // as it nears a pixel (fwidth)
          vec2 gq = (street.xy - vec2(0., 16. * dryRoad)) * vec2(19.,70.);
          float fw = fwidth(street.x) * 19.;
          float gA = cNoise(gq), gB = cNoise(gq * 2.7 + 5.3);
          float grain = 0.5 + (gA - 0.5) * (1. - smoothstep(0.6, 1.8, fw)) * 0.75 + (gB - 0.5) * (1. - smoothstep(0.25, 0.7, fw)) * 0.55;
          float fade = 1. - smoothstep(0.15,1.1,fwidth(street.x));
          diffuseColor.rgb *= 1. + fade * (grain - 0.5) * 0.36 * (1. - 0.6 * urbanWet) * (1. - urbanBare);
        }
      } else if ((street.x == 0. || cyber > 0.5) && street.y > 0.) {
        // Glazing uses no texture. Fade the mullions as they become subpixel.
        float aa = min(0.5, fwidth(street.y)*0.55);
        float pane = abs(fract(street.y)-0.5);
        float frame = smoothstep(0.43-aa,0.48+aa,pane)*(1.-2.*aa);
        float blind = fract(floor(street.y)*0.618);
        diffuseColor.rgb *= (1.05 - 0.78*frame) * (0.84 + 0.3*blind);
        glow *= mix((0.12 + 0.88*smoothstep(0.3,0.65,blind))*(1.-frame),0.55,2.*aa);
        // A cyber building's office bays: some burn a cool white instead of the warm interior light.
        cool = cyber * step(0.68, fract(floor(street.y)*0.371+0.21));
        glass = cyber;
        ground = 0.;
        // Neon pass 2, Ultra: a room behind each of the district's own bays within 60 m (interior mapping: the view
        // ray is carried into one box per bay and floor; no march, no texture). About a third are dark.
        float roomNear = cyber * step(urbanDay, 0.999) * (urbanDetail ? 1. : 0.) * (1. - urbanRetro) * (1. - smoothstep(55., 95., length(vViewPosition)));
        if (roomNear > 0.01) {
          vec3 wn = normalize(cityNor);
          vec2 tg = normalize(vec2(-wn.z, wn.x) + vec2(1e-5, 0.));
          vec3 ray = normalize(-vViewPosition * mat3(viewMatrix));
          vec3 rt = vec3(dot(ray.xz, tg), ray.y, max(abs(dot(ray, wn)), 0.03));
          vec2 rp = vec2(fract(street.y), fract(street.z / 3.4));
          vec2 rid = vec2(floor(street.y), floor(street.z / 3.4));
          float rh = cHash(rid + 7.), deep = 1.1 + 0.8 * cHash(rid + 3.);
          vec3 ri = 1. / (abs(rt) + 1e-4) * vec3(sign(rt.x + 1e-6), sign(rt.y + 1e-6), 1.);
          vec2 tw = (step(0., rt.xy) - rp) * ri.xy;
          float tb = deep * ri.z, th = min(min(tw.x, tw.y), tb);
          vec3 hit = vec3(rp, 0.) + rt * th;
          vec3 lc = rh < 0.45 ? vec3(1.0, 0.78, 0.52) : rh < 0.7 ? vec3(0.66, 0.84, 1.0) : rh < 0.85 ? vec3(1.0, 0.42, 0.78) : vec3(0.36, 0.95, 0.85);
          vec3 pop = cAccent(cHash(rid + 5.));
          vec3 room;
          if (th == tb) {
            // the back wall, by the room: shelves of goods (every ground floor is a shop), a doorway with light behind
            // it and a picture, a wall screen that plays, or a glass partition
            vec2 q = hit.xy;
            float kind = floor(cHash(rid + 11.) * 4.);
            room = vec3(0.30, 0.29, 0.31);
            if (rid.y < 0.5 || kind < 1.) {
              vec2 sg = q * vec2(9., 5.), si = floor(sg), sf = fract(sg);
              float item = step(0.12, sf.x) * step(sf.x, 0.88) * step(0.09, sf.y) * step(sf.y, 0.2 + 0.65 * cHash(si + rid)) * step(0.1, q.y) * step(q.y, 0.8);
              vec3 ic = 0.2 + 0.8 * vec3(cHash(si + rid + 1.), cHash(si + rid + 2.), cHash(si + rid + 3.));
              room = mix(room, ic, item);
              room *= 1. - 0.55 * step(sf.y, 0.08) * step(0.1, q.y) * step(q.y, 0.85);
              // (a shop's own strip of light over the shelves)
              room += pop * 1.6 * step(abs(q.y - 0.9), 0.02) * step(abs(q.x - 0.5), 0.42) * step(rid.y, 0.5);
            } else if (kind < 2.) {
              float door = step(abs(q.x - 0.7), 0.12) * step(q.y, 0.7);
              float pic = step(abs(q.x - 0.3), 0.16) * step(abs(q.y - 0.58), 0.13);
              room = mix(room, vec3(1.3, 1.1, 0.8), door); room = mix(room, pop * 0.9, pic);
            } else if (kind < 3.) {
              float scr = step(abs(q.x - 0.5), 0.3) * step(abs(q.y - 0.55), 0.2);
              float col = floor(q.x * 16.);
              float bars = step(fract(q.x * 16.), 0.62) * step(q.y - 0.37, 0.34 * cHash(vec2(col, rid.x + floor(urbanClock * 3. * urbanMotion))));
              room = mix(room, pop * (0.25 + 2.2 * bars), scr);
            } else room *= 0.55 + 0.7 * step(0.5, fract(q.x * 6.));
          } else if (th == tw.y) {
            // the ceiling with its light panel; the floor, with the panel's shine in it
            float panel = step(abs(hit.x - 0.5), 0.3) * step(abs(hit.z / deep - 0.45), 0.22);
            room = rt.y > 0. ? vec3(0.2) + panel * 3.2 : vec3(0.13, 0.12, 0.12) * (0.8 + 0.4 * step(0.5, fract(hit.x * 4.) ) * step(0.5, fract(hit.z * 4.))) + panel * 0.35;
          } else room = vec3(0.27, 0.26, 0.29) * (hit.y < 0.3 ? 0.6 : 1.);
          room *= 1.15 - 0.6 * hit.z / deep;
          // what stands in the room, on a plane halfway back: a desk with its screen and somebody at it, or a plant
          float tm = 0.5 * deep * ri.z;
          if (tm < th && rid.y > 0.5) {
            vec2 m = rp + rt.xy * tm;
            float fk = cHash(rid + 23.);
            if (fk < 0.62) {
              float desk = step(abs(m.x - 0.42), 0.26) * step(abs(m.y - 0.27), 0.022) + step(abs(abs(m.x - 0.42) - 0.24), 0.012) * step(m.y, 0.27);
              float mon = step(abs(m.x - 0.36), 0.085) * step(abs(m.y - 0.405), 0.065);
              float who = (step(length(m - vec2(0.62, 0.52)), 0.05) + step(abs(m.x - 0.62), 0.065) * step(m.y, 0.45) * step(0.1, m.y)) * step(0.28, fk);
              room = mix(room, vec3(0.02, 0.02, 0.03), min(1., desk + who));
              room = mix(room, pop * 2.4, mon * (1. - min(1., who)));
            } else if (fk < 0.82) {
              float plant = step(length((m - vec2(0.8, 0.44)) * vec2(1.5, 1.)), 0.11) + step(abs(m.x - 0.8), 0.03) * step(m.y, 0.3);
              room = mix(room, vec3(0.02, 0.07, 0.03), min(1., plant));
            }
          }
          float litRoom = step(0.3, cHash(rid + 19.));
          roomK = roomNear * (1. - frame);
          roomGlow = room * mix(vec3(1.), lc, 0.55) * (0.05 + 0.95 * litRoom) * roomK;
          // by day the room shows faintly behind the glass; at night it is the bay's own light (not the flat glow)
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.55 + 0.9 * min(room, vec3(1.2))), 0.5 * roomK);
          glow *= 1. - 0.85 * roomK;
        }
      } else if (street.x < 0. && street.x > -4095.) {
        // Cast concrete joints, pale lip and a narrow dark score behind the curb.
        float edge = 1. - abs(street.y);
        float joint = abs(fract(street.x*0.625)-0.5);
        float aa = max(0.006,fwidth(street.x)*0.45);
        float seam = (1.-smoothstep(0.,aa+0.007,joint)) * min(1.,0.028/aa);
        float score = 1.-smoothstep(0.001,0.007,abs(edge-0.026));
        diffuseColor.rgb *= 1.0 + 0.26*(1.-smoothstep(0.010,0.024,edge)) - 0.44*score - 0.34*seam;
      }
      // (neon pass 4, step 3) after dark the district's own shop windows are shops: the front's own bay measured as the day
      // look measures it (DayStreet.ts), then the room behind it (Rooms.ts), its frame and its mullions
      // Both the noon glass and evening spill see the same furniture.
      // Bounds cover just the three ground-floor glazed storefronts.
      bool hbMarket = cityPos.x < -7858. && cityPos.x > -7861. && cityPos.z < -8369. && cityPos.z > -8380.;
      // Only the public ground-floor glass of the inn. The south lobby
      // faces Orangewood and the corner lounge wraps both short returns.
      bool hbLounge = cityPos.x < -7909. && cityPos.x > -7924.5 && cityPos.z < -8436. && cityPos.z > -8450.;
      bool hbHall = hbLounge || (cityPos.x < -7924.3 && cityPos.x > -7989.4 && cityPos.z < -8437. && cityPos.z > -8438.);
      // The diner has taller transoms than the other ground floors.
      bool hbCafe = cityPos.x < -7822. && cityPos.x > -7852. && cityPos.z < -8427. && cityPos.z > -8453.;
      bool hbRoom = urbanHarbor && citySkin > 135.5 && ((hbCafe && cityPos.y < 3.65) ||
        (cityPos.y < 3.15 && (hbMarket || hbHall ||
        (cityPos.x < -7822. && cityPos.x > -7852. && cityPos.z <= -8453. && cityPos.z > -8474.))));
      if (citySkin > 15.5 && (cyber > 0.5 || street.x == 0. && street.y > 0.) && urbanDetail && urbanRetro < 0.5 && (hbRoom || urbanDay < 0.999) && street.x > -4095.) {
        float fadeR = (1. - smoothstep(75., 120., length(vViewPosition))) * (1. - urbanDay);
        vec3 wn = normalize(cityNor); if (dot(wn, vViewPosition * mat3(viewMatrix)) < 0.) wn = -wn;
        vec2 tg = normalize(vec2(-wn.z, wn.x) + vec2(1e-5, 0.)), q = vec2(dot(cityPos.xz, tg), cityPos.y);
        // (v120: a bay's size in metres comes from these slopes. Off the map's own numbers, thousands of metres out, two pixels
        // side by side differ by whole steps of a float: the width jumped from pixel to pixel and the goods behind the glass
        // came out as snow. Measured from the eye instead, where the numbers are small)
        vec3 ex = -dFdx(vViewPosition) * mat3(viewMatrix), ey = -dFdy(vViewPosition) * mat3(viewMatrix);
        vec2 qx = vec2(dot(ex.xz, tg), ex.y), qy = vec2(dot(ey.xz, tg), ey.y);
        vec4 pg = vec4(dFdx(street.y), dFdy(street.y), dFdx(street.w), dFdy(street.w));
        float slope = max(length(pg.xy), 1e-7), gb = street.w * 255., tv = clamp(gb > 60. ? (gb - 81.) / 139. : (gb - 4.) / 12., 0., 1.);
        float bw = clamp(length(vec2(qx.x, qy.x)) / slope, 0.7, 7.), wh = clamp(length(vec2(qx.y, qy.y)) / max(length(pg.zw) * 255. / (gb > 60. ? 139. : 12.), 1e-7), 0.4, 6.);
        vec2 p = vec2(fract(street.y) * bw, tv * wh); if (dot(pg.xy, vec2(qx.x, qy.x)) < 0.) p.x = bw - p.x;
        vec3 ray = normalize(-vViewPosition * mat3(viewMatrix)), rt = vec3(dot(ray.xz, tg), ray.y, max(-dot(ray, wn), 0.06));
        float fw = max(abs(qx.x) + abs(qy.x), abs(qx.y) + abs(qy.y)), sk = floor(citySkin + 0.5), sd = fract((sk - 136.) * 0.61803 + 0.137), side = min(p.x, bw - p.x);
        float bars = max(1. - smoothstep(0.06, 0.06 + fw, min(side, wh - p.y)), max(1. - smoothstep(0.35, 0.35 + fw, p.y), (1. - smoothstep(0.02, 0.02 + fw, abs(p.x - bw * 0.5))) * step(1.6, bw)));
        bool shopF = sk > 135.5;
        if (!shopF) bars = max(1. - smoothstep(0.05, 0.05 + fw, min(side, min(p.y, wh - p.y))), (1. - smoothstep(0.02, 0.02 + fw, abs(p.x - bw * 0.5))) * step(1.2, bw));
        // (an upper bay: an office or a flat, some dark, a blind part way down)
        float bk = cHash(vec2(floor(street.y), floor((cityPos.y - p.y) / 1.6 + 0.5) + sk));
        vec3 lampF = bk < 0.68 ? vec3(1., 0.60, 0.27) : bk < 0.87 ? vec3(0.50, 0.78, 1.) : cAccent(fract(bk * 37.));
        vec3 shop = vec3(0.);
        if (!hbRoom) shop = !shopF ? mix(rFlat(p + vec2(0., 0.5), rt, vec2(bw, wh + 0.8), bk, lampF), lampF * 0.2, step(wh * (0.35 + 0.65 * fract(bk * 9.) + step(0.4, fract(bk * 17.))), p.y)) * step(0.30, fract(bk * 5.3)) * 1.5 : rShop(p + vec2(0., 0.1), rt, bw, fract(sd + 0.13 * floor(street.y)), cAccent(fract(sd * 7.31)), 1. - smoothstep(25., 70., length(vViewPosition)));
        // The diner and reception desk share the shop ray. Rear teak
        // boards, a lit service pass and a lower foreground booth slide
        // at independent depths. No extra pass, atlas or program.
        if (hbRoom && hbHall) {
          // Use metre coordinates spanning the entire glazing run. A timber
          // wall, abstract seascapes, pendant globes and a stone desk sit
          // at four different depths. The lounge faces onto both streets.
          vec2 anchor=hbLounge ? vec2(7910.,8436.5) : vec2(7956.8,8437.6);
          vec2 org=vec2(dot(cityPos.xz+anchor,tg),cityPos.y);
          vec2 offset=rt.xy/max(rt.z,.23);
          vec2 back=org+offset*5.1, mid=org+offset*3.17, fore=org+offset*1.32;
          float aa=clamp(fw,.009,.24);
          float slat=(.5+.5*cos(back.x*32.))*(1.-smoothstep(.025,.126,aa));
          vec3 wall=vec3(.153,.063,.032)+vec3(.097,.042,.012)*slat;
          // A single framed horizon behind reception. At the outer
          // wall use a rippled curtain, a reading alcove and distant
          // vertical screens. Keep all of them on the same back plane.
          float artX=hbLounge ? (abs(wn.z)>.65?-6.22:34.) : 4.96;
          vec2 art=vec2(back.x-artX,back.y-1.88);
          float rim=rBox(art,vec2(1.81,.77));
          float curtain=smoothstep(8.,10.,abs(back.x))*(1.-smoothstep(14.,16.,abs(back.x)));
          vec3 clothH=vec3(.35,.21,.129)*(.73+.23*cos(back.x*9.)+.1*slat);
          wall=mix(wall,clothH,curtain);
          if(rim < .26) {
            wall=mix(wall,vec3(.64,.34,.113),1.-smoothstep(.0,aa,rim));
            vec3 printH=mix(vec3(.96,.364,.104),vec3(.212,.449,.47),smoothstep(-.2,.89,art.y));
            printH+=vec3(1.,.69,.22)*(1.-smoothstep(.325,.325+aa,length(art-vec2(.68,.21))));
            float wave=art.y+.12+.13*sin(2.56*art.x);
            printH=mix(vec3(.034,.115,.127)+.05*cos(art.y*15.),printH,smoothstep(-aa,aa,wave));
            wall=mix(wall,max(vec3(.008),printH),1.-smoothstep(-.087,-.087+aa,rim));
          } else {
            float wide=hbLounge?4.23:3.52;
            vec2 niche=vec2(mod(back.x+.68*wide,wide)-.5*wide,back.y-1.56);
            float inset=1.-smoothstep(.0,aa,rBox(niche,vec2(.94,1.17)));
            vec3 plaster=mix(vec3(.033,.058,.056),vec3(.237,.136,.078),smoothstep(.04,1.21,niche.y));
            plaster+=vec3(.18,.091,.037)/(1.+dot(niche,niche)*4.);
            wall=mix(wall,plaster,inset*(1.-curtain));
          }
          wall=mix(wall,vec3(.44,.269,.122),smoothstep(2.85,2.85+aa,back.y));
          float spacing=hbLounge?7.54:9.8;
          vec2 pendant=vec2(mod(mid.x+1.34,spacing)-spacing*.5,mid.y-2.38);
          if(!hbLounge && abs(mid.x)<2.8)pendant=vec2(abs(mid.x)-1.79,mid.y-2.55);
          float cable=(1.-smoothstep(.009,.009+aa,abs(pendant.x)))*step(0.,pendant.y);
          wall=mix(wall,vec3(.118,.064,.04),cable);
          wall+=vec3(1.58,.97,.41)*((1.-smoothstep(.206,.206+aa,length(pendant)))+.22/(1.+dot(pendant,pendant)*5.));
          if (!hbLounge && abs(mid.x)<3.13) {
            float cap=1.-smoothstep(.049,.049+aa,abs(mid.y-1.14));
            vec3 stone=vec3(.43,.307,.194)*(.88+.12*cNoise(mid*vec2(1.2,8.)));
            wall=mix(stone,wall,smoothstep(1.11,1.11+aa,mid.y))+vec3(.81,.47,.194)*cap;
            float key=1.-smoothstep(.0,aa,rBox(vec2(mid.x,mid.y-1.83),vec2(1.64,.47)));
            vec2 faceH=fract(vec2(mid.x*3.,mid.y*4.))-.5;
            vec3 brassH=vec3(.136,.058,.024)+vec3(.49,.27,.113)*(1.-smoothstep(.107,.134+aa*3.,length(faceH)));
            wall=mix(wall,brassH,key);
            vec2 terminal=vec2(abs(mid.x)-1.41,mid.y-1.41);
            wall=mix(wall,vec3(.016,.039,.043),1.-smoothstep(.0,aa,rBox(terminal,vec2(.363,.211))));
          }else{
            vec2 chair=vec2(mod(fore.x+1.62,3.24)-1.62,fore.y-.51);
            float seat=rBox(chair,vec2(1.065,.325))-.125;
            vec3 cloth=mix(vec3(.027,.114,.132),vec3(.112,.239,.219),smoothstep(.048,.35,chair.y));
            wall=mix(wall,cloth,1.-smoothstep(.0,aa,seat));
            float table=rBox(vec2(abs(chair.x)-1.43,fore.y-.58),vec2(.21,.031));
            wall=mix(wall,vec3(.73,.424,.132),1.-smoothstep(.0,aa,table));
          }
          // Single tall planter in the lounge, clear of reception.
          float u=fore.x-(hbLounge?(-3.1):(-4.26));
          if(abs(u)<1.26) {
            float pot=1.-smoothstep(.0,aa,rBox(vec2(u,fore.y-.315),vec2(.18+.09*fore.y,.34)));
            wall=mix(wall,vec3(.53,.34,.194),pot);
            float blade=abs(1.06-fore.y+.43*abs(u)+.2*cos(7.*u));
            float crown=length(vec2(u*.87,(fore.y-1.16)*.92));
            float fern=(1.-smoothstep(.21,.21+aa,blade))*(1.-smoothstep(.53,.53+aa,crown));
            float stem=(1.-smoothstep(.021,.021+aa,abs(u)))*step(.58,fore.y)*step(fore.y,1.19);
            wall=mix(wall,vec3(.041,.115,.044),max(fern,stem));
          }
          shop=mix(wall,urbanHaze*.41+urbanSky*.14,.08+.71*pow(max(0.,1.-rt.z),4.));
        } else if (hbRoom && hbMarket) {
          // The back coolers are deeper than the wooden produce island.
          // Warm clerestory, cool glass, an aisle in front of the doors.
          vec2 org=vec2(dot(cityPos.xz+vec2(7859.8,8374.5),tg),cityPos.y);
          vec2 slope=rt.xy/max(.28,rt.z), rear=org+4.7*slope, island=org+1.7*slope;
          float aa=clamp(fw,.01,.21);
          float frame=1.-smoothstep(.036,.04+aa,abs(mod(rear.x+.64,1.28)-.64));
          float vents=1.-smoothstep(.023,.027+aa,abs(mod(rear.y,.39)-.195));
          vec3 chill=mix(vec3(.025,.054,.048),vec3(.19,.34,.34),smoothstep(.05,2.53,rear.y));
          chill=mix(chill,vec3(.053,.076,.062),max(frame,.84*vents));
          float canopy=smoothstep(2.33,2.38+aa,rear.y);
          vec3 color=mix(chill,vec3(.59,.33,.122),canopy);
          color+=vec3(.93,.62,.26)*(1.-smoothstep(.033,.068+aa,abs(rear.y-2.47)));
          float bin=1.-smoothstep(.0,aa,rBox(vec2(mod(island.x+1.65,3.3)-1.65,island.y-.53),vec2(1.23,.53)));
          vec3 fruit=mix(vec3(.71,.16,.027),vec3(.183,.34,.056),step(.5,fract(island.x*.73)));
          shop=mix(color,mix(vec3(.17,.067,.025),fruit,smoothstep(.82,.88+aa,island.y)),bin);
        } else if (hbRoom && cityPos.z < -8453.) {
          // Sol Nuevo. Anchor the check-in desk to the actual seven-metre
          // opening. At an oblique angle the key rack moves behind the
          // lettering while the brass bell stays on the closer ledge.
          vec2 rayO = rt.xy / max(.26,rt.z);
          vec2 office = vec2(dot(cityPos.xz + vec2(7847.25,8472.85),tg),cityPos.y);
          vec2 back = office+rayO*2.64, desk = office+rayO*.68;
          float aa = clamp(fw,.008,.14);
          float plank = .12 * (1.-smoothstep(.02,.09,aa)) * (.5+.5*cos(back.x*32.));
          vec3 wall = vec3(.37,.153,.065)+vec3(.28,.154,.056)*plank;
          vec2 rack = back-vec2(.99,1.81);
          float rim = rBox(rack,vec2(1.03,.512));
          vec2 square = fract((rack+vec2(1.,.48))*vec2(4.,4.16667))-.5;
          float pin = length(square*vec2(1.28,.8));
          vec3 hooks = vec3(.088,.043,.032)+vec3(.94,.48,.12)*
             (1.-smoothstep(.088,.191+aa*4.,pin))*(1.-smoothstep(.045,.119,aa));
          wall=mix(wall,vec3(.66,.34,.14),1.-smoothstep(.02,.02+aa,rim));
          wall=mix(wall,hooks,1.-smoothstep(-.047,-.047+aa,rim));
          vec2 clock=back-vec2(-3.48,2.12);
          float rClock=length(clock);
          wall=mix(wall,vec3(.051,.043,.038),1.-smoothstep(.298,.298+aa,rClock));
          float hand=min(rBox(clock-vec2(0.,.077),vec2(.012,.087)),rBox(clock-vec2(.054,0.),vec2(.077,.014)));
          wall=mix(wall,vec3(.86,.61,.33),smoothstep(-.01,aa,hand)*(1.-smoothstep(.24,.24+aa,rClock)));
          float gold=1.-smoothstep(.044,.044+aa,abs(back.y-2.62));
          wall+=vec3(1.36,.79,.32)*(gold+.23/(1.+pow(abs(back.y-2.62)*3.,2.)));
          float trim=1.-smoothstep(.036,.036+aa,abs(desk.y-1.055));
          shop=mix(vec3(.022,.14,.112),wall,smoothstep(1.,1.+aa,desk.y));
          vec2 bell=desk-vec2(1.21,1.092);
          float dome=max(-bell.y,length(bell*vec2(1.,1.23))-.119);
          shop=mix(shop,vec3(1.09,.608,.201),max(trim,1.-smoothstep(.0,aa,dome)));
          shop=mix(shop,urbanSky*.16+urbanHaze*.32,.055+.69*pow(1.-min(1.,rt.z),4.));
        } else if (hbRoom) {
          // One continuous set of counters across all panes. Coordinates
          // are local metres, independent of each pane's UVs or sill.
          vec2 offset = rt.xy / max(.26,rt.z);
          vec2 roomH=vec2(dot(cityPos.xz+vec2(7835.,8440.),tg),cityPos.y);
          vec2 back=roomH+offset*4.35, mid=roomH+offset*2.45, fore=roomH+offset*.91;
          float aa=clamp(fw,.012,.21);
          float grain=(1.-smoothstep(.035,.102,aa))*(.5+.5*cos(back.x*30.));
          vec3 wood=vec3(.17,.068,.032)+vec3(.075,.042,.024)*grain;
          // Pass-through, framed panels, steel service counter and a
          // suspended rail in front of the warm rear wall.
          vec2 passUV=vec2(mod(back.x+4.5,9.)-4.5,back.y-1.86);
          float pass=1.-smoothstep(.0,aa,rBox(passUV,vec2(2.53,.72)));
          vec3 steel=mix(vec3(.105,.088,.065),vec3(.61,.37,.215),smoothstep(-.31,.83,passUV.y));
          float cabinet=mod(floor(back.x*1.18),7.);
          steel*=1.-.63*(1.-smoothstep(-.04,aa,abs(passUV.y+.33)-.24))*step(3.5,cabinet);
          vec3 wall=mix(wood,steel,pass);
          float panel=1.-smoothstep(.0,aa,rBox(vec2(abs(passUV.x)-3.49,passUV.y-.28),vec2(.52,.59)));
          wall=mix(wall,mix(vec3(.09,.23,.18),vec3(.54,.19,.055),step(0.,passUV.x)),panel);
          wall=mix(wall,vec3(.28,.13,.057),smoothstep(2.8,2.8+aa,back.y));
          // Opaque shaded partition below the chrome worktop. Vary the
          // pendant spacing independently from the table pitch.
          float ledge=1.-smoothstep(.026,.073+aa,abs(mid.y-1.13));
          wall=mix(vec3(.083,.038,.023),wall,smoothstep(1.,1.+aa,mid.y));
          wall+=vec3(1.08,.73,.38)*ledge;
          vec2 lamp=vec2(mod(mid.x+1.69,3.38)-1.69,mid.y-2.64);
          // The row further back hangs from a dark cord. Leave the
          // 3D lamps in front on their own spacing, under the eave.
          float wire=(1.-smoothstep(.006,.006+aa,abs(lamp.x)))*step(.08,lamp.y);
          wall=mix(wall,vec3(.037,.025,.018),wire*min(1.,.018/aa));
          float shade=1.-smoothstep(.0,aa,rBox(lamp,vec2(.246-.066*lamp.y,.095)));
          wall+=vec3(1.55,.91,.42)*(shade+.17/(1.+dot(lamp,lamp)*5.6));
          {
            // Seated profiles face into their tables. A shared neck
            // joins the jaw to the shoulder even at close range.
            float bay=floor(fore.x/2.57), ux=mod(fore.x,2.57)-1.285;
            float seat=cHash(vec2(bay,12.)), dir=mix(-1.,1.,step(.48,seat));
            float seated=step(.33,fract(seat*4.));
            float closeH=1.-smoothstep(.036,.098,aa);
            float clockH=urbanClock*urbanMotion;
            float nod=0.;
            if(seated>.5 && closeH>0. && urbanMotion>.5){
              float phase=clockH*(.97+.52*seat)+seat*37.;
              float pulse=max(0.,sin(phase));
              nod=closeH*pulse*pulse*(.5+.5*sin(3.46*phase));
            }
            // A slight lean anchored at the table and a nod. Both
            // coordinates are in booth space so the window frame can
            // occlude the customer as the camera passes.
            vec2 person=vec2(ux*dir+.65,fore.y-1.44+.13*seat);
            person.x-=(.055*nod+.065*(seat-.5))*smoothstep(-.42,.03,person.y);
            person.y+=.032*nod;
            float cutH=fract(seat*8.27+.08);
            float hair=length((person+vec2(.03,-.043))*vec2(1.,.92))-.115-.019*cutH;
            if (cutH<.29) hair=min(hair,length(person+vec2(.149,-.124))-.067);
            else if(cutH>.64)hair=min(hair,rBox(person+vec2(.108,.072),vec2(.049,.148))-.012);
            float jaw=rBox(person-vec2(.022,-.032),vec2(.087,.095));
            float neck=rBox(person+vec2(.025,.156),vec2(.065,.097));
            float faceH=min(min(jaw,neck),length(person-vec2(.105,-.03))-.037);
            float shoulder=length((person+vec2(.054,.481))*vec2(.84,.61))-.203;
            vec3 shirt=mix(vec3(.019,.072,.086),vec3(.19,.046,.018),seat);
            if(cutH>.68)shirt=vec3(.027,.128,.109);
            if(cutH<.14)shirt=vec3(.234,.145,.068);
            vec3 figure=mix(shirt,vec3(.25,.091,.038),step(faceH,.0));
            figure=mix(figure,vec3(.043,.021,.014),step(hair,.0)*step(person.x,.039+person.y*.71));
            wall=mix(wall,figure,(1.-smoothstep(-.01,aa,min(faceH,min(shoulder,hair))))*seated);
            // Warm rim light, ear and short sleeve on the near profile.
            if(seated>.5 && closeH>0.){
              float ear=length(person+vec2(.009,.017));
              float sleeve=rBox(person+vec2(-.043,.349),vec2(.064,.121))-.024;
              wall=mix(wall,shirt*1.47,(1.-smoothstep(.0,aa,sleeve))*closeH);
              wall=mix(wall,vec3(.43,.167,.076),(1.-smoothstep(.021,.021+aa,ear))*closeH);
              float rimH=(1.-smoothstep(.0,.014+aa,abs(hair)))*step(hair,.0);
              wall+=vec3(.117,.062,.032)*rimH*smoothstep(.052,.173,person.y)*closeH;
              float brow=length((person-vec2(.072,.011))*vec2(.69,1.));
              wall=mix(wall,vec3(.019,.016,.015),closeH*(1.-smoothstep(.006,.006+aa,brow)));
              vec2 elbow=person-vec2(.109,-.433);
              float cuff=rBox(elbow,vec2(.078,.045));
              wall=mix(wall,shirt,(1.-smoothstep(.0,aa,cuff))*closeH);
            }
            float booth=1.-smoothstep(.96,1.0+aa,fore.y+.093*abs(ux));
            vec3 vinyl=mix(vec3(.085,.019,.013),vec3(.45,.056,.027),smoothstep(.35,1.01,fore.y));
            vec2 cup=vec2(ux*dir+.31,fore.y-1.004);
            float table=rBox(vec2(ux,fore.y-.899),vec2(.47,.041));
            float mug=max(1.-seated,rBox(cup,vec2(.051,.088)));
            shop=mix(mix(wall,vinyl,booth),vec3(.77,.51,.29),1.-smoothstep(.0,aa,min(table,mug)));
            if(seated>.5 && closeH>0. && abs(cup.x)<.19){
              float handle=abs(length((cup-vec2(-.056,.014))*vec2(1.19,1.))-.037);
              shop=mix(shop,vec3(.89,.673,.417),closeH*(1.-smoothstep(.008,.008+aa,handle)));
              float wisp=cup.y-.087;
              if(wisp>0. && wisp<.32 && seat>.35){
                float plume=sin(wisp*20.-clockH*2.3+seat*29.);
                float steam=1.-smoothstep(.006,.045+aa,abs(cup.x-wisp*.21*plume));
                shop+=vec3(.45,.347,.226)*closeH*steam*(1.-smoothstep(.06,.32,wisp));
              }
            }
          }
          float windowF=pow(1.-min(1.,rt.z),4.);
          shop=mix(shop,urbanHaze*.43+urbanSky*.11,.05+.67*windowF);
        }
        if (hbRoom) {
          float hazeR=smoothstep(55.,99.,length(vViewPosition));
          harborRoom=mix(shop*.59+vec3(.007,.013,.019),vec3(.12,.093,.073),hazeR);
        }
        if (urbanHarbor && !shopF) {
          vec2 rangeH = abs(cityPos.xz + vec2(7879.2,8413.75));
          float blendH = 1. - smoothstep(150.,183.,max(rangeH.x,rangeH.y));
          // The horizon and the lighter sky above it in unlit glass.
          // Darkened rooms should retain both the jamb and the mullion.
          vec3 skyH = mix(vec3(.011,.012,.018),urbanHaze*.39+vec3(.024,.032,.047),smoothstep(-.08,.27,ray.y));
          shop += blendH * skyH * (.57 + 2.53 * pow(max(0.,1. - rt.z),5.));
        }
        roomGlow = mix(roomGlow, shop * (1. - bars) * 1.15, fadeR); glow *= 1. - fadeR;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.026, 0.034), fadeR);
      }
      #endif
      // Neon pass 2: the facade's detail on a district building's tagged surfaces, all analytic (sharp at any
      // resolution, fading out as it goes subpixel): panel seams, a ledge at each floor with its shadow, conduit runs,
      // vents, fans and stains by panel, rivets; after dark a line of light under some ledges and a wash of the
      // building's own colour up from the street.
      if (street.x == 0. && street.y < -0.0015 && urbanDay < 0.999) {
        float seed = fract(-street.y * 1024. * 0.61803398);
        vec3 wn = normalize(cityNor);
        vec3 accent = cAccent(fract(seed * 7.31));
        float v = cityPos.y;
        if (abs(wn.y) < 0.4) {
          // (pass 3 review repair, the wall day palette) the cyber skin's silver and obsidian stay the night identity;
          // by day each building's walls move toward a day partner by its seed: sun-faded stucco, painted brick,
          // terracotta, sage, ceramic white, kept at the skin's own lightness order (a dark skin a deeper partner)
          float pk = fract(seed * 13.7);
          vec3 dayP = pk < 0.24 ? vec3(0.80, 0.70, 0.56) : pk < 0.40 ? vec3(0.60, 0.34, 0.27) : pk < 0.58 ? vec3(0.77, 0.50, 0.36)
            : pk < 0.76 ? vec3(0.56, 0.63, 0.51) : pk < 0.9 ? vec3(0.87, 0.86, 0.82) : vec3(0.66, 0.68, 0.71);
          float lum0 = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          dayP *= clamp(0.62 + 0.9 * lum0, 0.62, 1.12);
          // (pass 4, step 4: Retro's own day, flat and full: teal, coral, cobalt, mustard, plum and ivory, side by side)
          if (urbanRetro > 0.5) dayP = pk < 0.20 ? vec3(0.10, 0.46, 0.48) : pk < 0.38 ? vec3(0.80, 0.34, 0.24) : pk < 0.52 ? vec3(0.18, 0.28, 0.62)
            : pk < 0.68 ? vec3(0.84, 0.58, 0.18) : pk < 0.80 ? vec3(0.48, 0.22, 0.48) : vec3(0.88, 0.84, 0.72);
          diffuseColor.rgb = mix(diffuseColor.rgb, dayP, mix(0.62, 0.86, urbanRetro) * (1. - urbanDusk));
          vec2 tg = normalize(vec2(-wn.z, wn.x));
          float u = dot(cityPos.xz, tg), fu = max(fwidth(u), 1e-4), fv = max(fwidth(v), 1e-4);
          float fade = 1. - smoothstep(0.2, 0.8, max(fu, fv));
          float pw = seed < 0.33 ? 1.2 : seed < 0.66 ? 1.8 : 2.4;
          vec2 pc = vec2(u / pw, v / 1.8), pf = fract(pc), pi = floor(pc);
          float sx = min(pf.x, 1. - pf.x) * pw, sy = min(pf.y, 1. - pf.y) * 1.8;
          float seam = max(cLine(sx, 0.016, fu), cLine(sy, 0.016, fv));
          float fy = fract(v / 3.6) * 3.6;
          float ledge = cLine(abs(fy - 0.07), 0.07, fv), under = smoothstep(3.25, 3.6, fy) * 0.24;
          float shade = (1. - 0.55 * seam) * (1. + 0.24 * ledge) * (1. - under) * (0.87 + 0.26 * cHash(pi + seed));
          float lightK = 0.;
          if (urbanRetro < 0.5) {
            float kit = cHash(pi * 1.37 + seed * 91.);
            vec2 q = (pf - 0.5) * vec2(pw, 1.8);
            if (kit > 0.87) {
              // a louvred vent: an inset frame and its slats
              float inR = step(abs(q.x), pw * 0.34) * step(abs(q.y), 0.56);
              float slat = smoothstep(0.35, 0.5, abs(fract(q.y * 11.) - 0.5)) * (1. - smoothstep(0.05, 0.25, fv * 11.));
              shade *= 1. - inR * (0.3 + 0.3 * slat);
              shade *= 1. + 0.2 * cLine(abs(max(abs(q.x) - pw * 0.34, abs(q.y) - 0.56)), 0.018, max(fu, fv));
            } else if (kit > 0.80) {
              // a cooling unit: a box proud of the wall with a round fan
              float bx = max(abs(q.x) - 0.42, abs(q.y + 0.2) - 0.36), r = length(q + vec2(0., 0.2));
              float box = 1. - smoothstep(0., max(fu, fv), bx);
              shade *= mix(1., 1.16 - 0.42 * cLine(abs(r - 0.24), 0.022, max(fu, fv)) - 0.3 * step(r, 0.22) * smoothstep(0.3, 0.5, abs(fract(atan(q.y + 0.2, q.x) * 1.9) - 0.5)), box);
              shade *= 1. - 0.3 * (1. - box) * (1. - smoothstep(0., 0.09, bx)) * step(q.y, 0.2);
              lightK = step(length(q - vec2(0.33, 0.08)), 0.022) * box;
            } else if (kit > 0.70) {
              // a stain down from the seam
              float run = cHash(vec2(floor(u * 9.), pi.y + seed));
              shade *= 1. - 0.2 * (1. - pf.y) * smoothstep(0.45, 1., run) * smoothstep(1., 0.6, pf.y);
            }
            // rivets at the corners of metal panels
            if (seed > 0.5) shade *= 1. - 0.3 * (1. - smoothstep(0.011, 0.011 + max(fu, fv), length(vec2(sx, sy) - 0.075))) * min(1., 0.03 / max(fu, fv));
            // conduit: a pipe up the wall in some six-metre runs, with its lit edge
            float run = floor(u / 6.4), cx = (0.15 + 0.7 * cHash(vec2(run, seed * 13.))) * 6.4, du = u - run * 6.4 - cx;
            float pipe = cLine(abs(du), 0.035, fu) * step(0.55, cHash(vec2(run, seed * 5.)));
            shade *= 1. - 0.34 * pipe + 0.5 * pipe * cLine(abs(du + 0.018), 0.008, fu);
          }
          diffuseColor.rgb *= mix(1., shade, fade);
          wallShade = mix(1., shade, fade);
          // light: a line under the ledges of some buildings, a status lamp on the units, the wash up from the street
          float strip = cLine(abs(fy - 3.5), 0.03, fv) * step(0.55, fract(seed * 3.77)) * step(3.4, v);
          wallGlow = accent * (strip * 1.5 + lightK * 2.) * urbanDusk * fade
            + accent * (diffuseColor.rgb + 0.04) * exp(-max(v, 0.) / 5.5) * 1.1 * urbanNight;
          // (repair) the signs light their own wall: a pool of a sign's colour every fourteen metres or so along the
          // face, a few metres up, and the wall's relief takes it (the seams and ledges catch it, the soffits do not)
          {
            float ci = floor(u / 14.), on2 = step(0.3, cHash(vec2(ci, seed * 53.)));
            float cx2 = (ci + 0.3 + 0.4 * cHash(vec2(ci, seed * 31.))) * 14., hy = 3. + 5. * cHash(vec2(ci, seed * 17.));
            float d2 = length(vec2((u - cx2) / 6.5, (v - hy) / 4.6));
            vec3 sc = cAccent(cHash(vec2(ci, seed * 7.)));
            float relief = 1. + 0.5 * seam * fade + 0.7 * ledge * fade - 1.2 * under;
            wallGlow += sc * (diffuseColor.rgb * 1.5 + 0.045) * on2 * exp(-d2 * d2 * 1.3) * relief * 0.95 * urbanDusk;
          }
        } else if (wn.y > 0.6 && v > 2.) {
          // a flat roof: the membrane's laps and a grid of pavers
          vec2 rc = cityPos.xz / 2.4, rf = fract(rc);
          float fr = max(fwidth(rc.x), fwidth(rc.y)) * 2.4;
          float lap = max(cLine(min(rf.x, 1. - rf.x) * 2.4, 0.02, fr), cLine(min(rf.y, 1. - rf.y) * 2.4, 0.02, fr));
          diffuseColor.rgb *= 1. - 0.22 * lap * (1. - smoothstep(0.2, 0.8, fr)) + 0.06 * (cHash(floor(rc)) - 0.5);
        }
      }
      ${HARBOR_GATE}
      ${DAY_SURFACE}
      ${HARBOR_PAVING}
      // Freshly wet ground: asphalt, paint, walks and lots go darker (grass a little less), most of all toward the
      // horizon where the sheen is. Near the car (its headlight pool) and under the street lamps' pools it stays
      // close to the dry road, so the night drive is no darker where the driver looks.
      float grass = step(diffuseColor.r + 0.015, diffuseColor.g) * step(diffuseColor.b, diffuseColor.g);
      // (repair, 2026-12-21: after dark the whole street is one dark wet surface, under the lamps and by the car too;
      // the dry look near the car is kept for the rain by day only. The car's own lamps light the road ahead, below.)
      float nightWet = urbanDusk * urbanWet;
      // (pass 4) the lane paint (Batch.paint: 14 mm over the road): retroreflective, it stays crisp on the wet street
      float paintK = step(abs(street.x), 0.00001) * step(abs(street.y), 0.00001) * step(abs(street.z - 0.014), 0.0015);
      vec3 paintC = diffuseColor.rgb;
      float wetFar = mix(mix(0.3, 1., smoothstep(12., 60., length(vViewPosition))), 1., urbanDusk);
      diffuseColor.rgb *= 1. - ground * urbanWet * (0.5 - 0.3 * grass) * wetFar * (1. - clamp(2.5 * glow, 0., 0.7) * (1. - urbanDusk));
      {
        // pale concrete, tan asphalt and dark asphalt meet in one wet tone at night: the luminance above a dark knee
        // is pressed nearly flat (the paint, far brighter, keeps its step), and the tone goes a little cool
        float L0 = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float Lc = min(L0, 0.05) + 0.09 * clamp(L0 - 0.05, 0., 0.25) + 0.55 * max(L0 - 0.30, 0.);
        vec3 pressed = mix(vec3(L0), diffuseColor.rgb, 0.6) * (Lc / max(L0, 1e-4)) * vec3(0.90, 0.97, 1.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, pressed, ground * (1. - grass) * nightWet);
        // grass and planting go to a deep blue-green after dark (the flat bright median was the day's)
        diffuseColor.rgb = mix(diffuseColor.rgb, L0 * vec3(0.16, 0.36, 0.42), ground * grass * urbanDusk * 0.85);
        // and so do the leaves of the low planting and the trees, which the uplight below then rims
        if (street.x == 0. && street.y > -0.0015 && street.y <= 0. && street.z > 0.06) {
          float leaf0 = step(diffuseColor.r + 0.015, diffuseColor.g) * step(diffuseColor.b, diffuseColor.g);
          leafK = leaf0;
          diffuseColor.rgb = mix(diffuseColor.rgb, L0 * vec3(0.20, 0.40, 0.46), leaf0 * urbanDusk * 0.8);
        }
        // a pale wall is no white card under the night's flat ambient: its top end is pressed, the signs colour it
        if (ground < 0.5 && tube < 0.5 && glass < 0.5 && street.x <= 0. && street.z > 0.06)
          diffuseColor.rgb *= mix(1., (min(L0, 0.17) + 0.22 * max(L0 - 0.17, 0.)) / max(L0, 1e-4), urbanNight);
      }
      vec3 tubePaint = diffuseColor.rgb;
      // Retro: after dark a tube is its own light, not a bright paint the night's flat ambient lifts to white.
      // (urbanRetro, not TOON: the tiles that stream in after the Retro style attached keep this material itself)
      if (urbanRetro > 0.5) diffuseColor.rgb *= 1. - 0.85 * tube * urbanDusk;`).replace('#include <lights_fragment_begin>', `// (the step out of the car: the hard shadows let go of the street as you look down at it, CabinStep.bare)
      #define getShadow(a, b, c, d, e) max(urbanBare, getShadow(a, b, c, d, e))
      #include <lights_fragment_begin>
      #undef getShadow`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      ${HARBOR_SHADE}
      reflectedLight.directDiffuse *= mix(1., citySun, urbanDay); reflectedLight.indirectDiffuse *= mix(1., cityOpen * (urbanRetro > 0.5 ? 1. : 1.4), urbanDay);   // (by day the tall walls' shade is lit by the sunny side across the street)`)
      .replace('#include <opaque_fragment>', `
      // Cool skylight separates silhouettes from the unlit stretches.
      // Preserve the paint and asphalt colour under the warm street lamps.
      vec3 spill = glow * mix(vec3(0.65,0.43,0.22), vec3(0.46,0.55,0.66), cool);
      if (street.z >= -0.051 && street.z <= 0.2) {
        // (the pools as at START on the wet road too: the shine on top is the streaks', Neon.ts)
        spill = glow * (vec3(0.53,0.35,0.17) + diffuseColor.rgb * vec3(1.25,1.01,0.76));
        // (repair) on the wet night street the lamp's pool is a tight warm ellipse a third brighter than the road
        // round it, no more: the pale pools washed the mirror out and pulsed from lamp to lamp at speed
        spill = mix(spill, glow * glow * glow * vec3(0.085, 0.052, 0.022), urbanDusk * urbanWet);
      }
      spill *= wallShade;
      outgoingLight += urbanNight * (spill + diffuseColor.rgb
        * (street.x == 0. ? vec3(0.068,0.09,0.127) : mix(vec3(0.032,0.046,0.078), vec3(0.030,0.038,0.054), urbanWet * urbanDusk * (1. - urbanRetro))));
      // The sky in the glass and on the wet ground at a grazing angle (no environment map, no extra pass).
      float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.);
      float fres = pow(1. - facing, 4.);
      float dusk = urbanDusk;
      // The wet ground's sheen is a mirror's: only toward the horizon (a fifth power), and after dark only a trace of
      // the city's glow, so the asphalt reads darker and glossy, never lifted to a grey haze. The colour on the
      // road at night comes from the streaks (Neon.ts) and the lamps' sharper pools.
      float wetFres = fres * (1. - facing);
      float sheen = glass * (0.1 + 0.5 * fres + 0.12 * curtain) * (1. - 0.6 * urbanNight) * (1. + 0.35 * curtain)
        + ground * (1. - grass) * urbanWet * wetFres * mix(0.55, 0.3, dusk);
      // Neon: painted trim by day, a tube at dusk and night. Lift dim colours (red, violet) so every tube reaches
      // about the same brightness, enough for Ultra's bloom threshold to take a soft halo and no more.
      float luma = dot(tubePaint, vec3(0.2126, 0.7152, 0.0722));
      if (urbanRetro > 0.5) {
        // Retro: a hard-edged sheen band; flat, saturated tubes (its tone map bleaches anything brighter to white).
        sheen = step(0.35, sheen) * 0.35 + step(0.7, sheen) * 0.25;
        outgoingLight += tube * tubePaint * (0.22 + 0.33 * dusk) * min(1.3, 0.5 / max(luma, 0.2));
      } else {
        outgoingLight += tube * tubePaint * (0.42 + 1.76 * dusk) * min(5., 0.62 / max(luma, 0.12));
      }
      outgoingLight = mix(outgoingLight, max(outgoingLight, tubePaint * 0.85), inside * (1. - urbanDusk));
      vec3 skyIn = urbanSky;
      if (urbanRetro > 0.5 && glass > 0.5) {
        // (pass 4, step 4) Retro's glass by day: the building's film, one flat colour and one step lighter up the wall
        vec3 film = dayFilm(cHash(vec2(floor(citySkin + 0.5), 3.)), 0.35);
        float gK = (1. - urbanDusk) * (0.30 + 0.16 * step(9., street.z) + 0.10 * step(0.5, fract((cityPos.x + cityPos.z + cityPos.y) * 0.045)));
        outgoingLight = mix(outgoingLight, film * gK, 0.72 * (1. - urbanDusk)); skyIn *= film;
      }
      outgoingLight += sheen * skyIn * (1. - urbanDay * step(16., citySkin) * glass);
      outgoingLight += dayGlow * urbanDay;
      outgoingLight += wallGlow + roomGlow * (0.10 + 0.85 * max(urbanNight, 0.6 * urbanDusk));
      if (citySkin > 15.5) {
        // (neon pass 4, step 4) the last sun warm along the walls turned to it, the street's foot in shade
        vec3 wn4 = normalize(cityNor); float w4 = max(0., dot(wn4.xz, normalize(urbanSun.xz + 1e-5))) * step(abs(wn4.y), 0.5);
        if (urbanRetro > 0.5) w4 = step(0.25, w4) * 0.7;
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.50, 0.20) * 0.92 * w4 * mix(0.35, 1., smoothstep(1.5, 6., cityPos.y)) * urbanDusk * (1. - smoothstep(0.12, 0.5, urbanNight)) * smoothstep(-0.06, 0.02, urbanSun.y);
      }
      // Neon pass 2: the trees after dark, lit from below in the street's colours (a patch of trees shares one)
      // (repair: far stronger, on the low planting too, a rim on the faces turned from the eye; Retro takes it flat)
      if (street.x == 0. && street.y > -0.0015 && street.y <= 0. && street.z > 1.6 && leafK > 0.5) {
        float leaf = 1.;
        vec3 upC = cAccent(cHash(floor(cityPos.xz / 24.) + 3.));
        float under = clamp(0.55 - 0.5 * normalize(cityNor).y, 0., 1.);
        float rimL = pow(1. - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.), 2.);
        float upK = (0.04 + 0.96 * under * under) * (0.4 + 0.6 * exp(-max(street.z - 2., 0.) / 6.)) + 0.35 * rimL * under;
        if (urbanRetro > 0.5) upK = floor(upK * 3. + 0.5) / 3. * 0.6;
        outgoingLight += urbanDusk * leaf * upC * 0.16 * upK;
      }
      // Local material response in world metres. Restrict the finish to
      // this surveyed area. The original sky and lighting own the distance.
      vec2 orange = abs(cityPos.xz - vec2(-7879.2,-8413.75));
      float coastal = urbanHarbor ? 1. - smoothstep(150.,183.,max(orange.x,orange.y)) : 0.;
      // Surface colour used to disappear with the daytime atlas. Retain
      // a low frequency wear pattern on dry paving after sundown, without
      // binding a texture at night. Work in local metres for stability.
      if (urbanDetail && urbanRetro < .5 && coastal > 0. && ground > .5 && urbanDay < .995 && abs(cityNor.y) > .72) {
        vec2 lot = cityPos.xz + vec2(7879.2,8413.75);
        float fade = (1. - smoothstep(27.,64.,length(vViewPosition))) * coastal * (1. - urbanDay);
        if (fade > .001) {
          float wear = cNoise(lot * mat2(.39,.13,-.15,.26));
          float grit = (cNoise(lot * 4.13) - .5) * (1. - smoothstep(16.,32.,length(vViewPosition)));
          float dark = .81 + .32 * wear + .23 * grit;
          // Contraction joints set out in 1.5 m squares on the motel
          // approach. Widen the filter with distance and conserve coverage.
          if (lot.x > 17.69 && lot.x < 40.25 && lot.y > -57.91 && lot.y < -42.) {
            vec2 joint = abs(fract((lot - vec2(17.69,-57.91))/1.5+.5)-.5)*1.5;
            vec2 footprint = clamp(fwidth(lot),.009,.5);
            vec2 gap = (1. - smoothstep(vec2(0.),footprint+.014,joint))*.017/(.017+footprint);
            dark *= 1. - .64 * max(gap.x,gap.y);
          }
          // Two soft-edged spills from the actual ground-floor glazing.
          // Keep the lamps at the sign separate. Cool light at the edges.
          vec2 entry = max(abs(lot - vec2(30.8,-26.2)) - vec2(.4,9.1),vec2(0.));
          vec2 lobby = max(abs(lot - vec2(31.3,-58.2)) - vec2(3.1,.4),vec2(0.));
          float pool = 1. / (1. + .12 * dot(entry,entry)) + .9 / (1. + .155 * dot(lobby,lobby));
          vec3 tint = mix(vec3(.0036,.0037,.0084),vec3(.17,.075,.025),min(1.,pool));
          float sheen = .42 + .58 * wear;
          vec3 apron = (outgoingLight + tint * sheen * (1. - urbanWet * .73)) * dark;
          outgoingLight = mix(outgoingLight,apron,fade);
        }
      }
      if (coastal > 0. && abs(cityNor.y) < .48 && street.z > .12 && glass < .5 && glow < .015) {
        float warm = 1. - smoothstep(0.1,0.81,urbanDay);
        float mask = 1. - smoothstep(11.,39.,length(vViewPosition));
        float slab = fract((street.z - .11)/3.19);
        float shade = 1. - .21 * smoothstep(.78,1.,slab);
        float tooth = 0.;
        if (urbanDetail && mask > 0. && urbanRetro < .5) {
          vec2 face = vec2(cityPos.x * .91 + cityPos.z * .86, cityPos.y);
          tooth = (cNoise(face*12.)-.5)*.15*mask;
          float stain = 1. - smoothstep(0.,.64,cityPos.y);
          shade *= 1. - stain*(.18+.08*cNoise(face*3.));
        }
        vec3 bounce = vec3(.023,.011,.004) * warm * (.4+.6*(1. - slab));
        outgoingLight = mix(outgoingLight,outgoingLight * (shade + tooth) + bounce,coastal);
      }
      ${HARBOR_CONTACT}
      // Neon pass 2: the wet road mirrors the far skyline and the sky's glow over it. No extra pass: the view ray is
      // turned over about the ground and the ring's own silhouette function (its lite copy) is read along it. Only
      // light is added, most toward the horizon; Retro takes it in flat steps.
      float mirrorK = ground * (1. - grass) * urbanWet * step(0.7, abs(normalize(cityNor).y));
      outgoingLight += paintK * paintC * nightWet * (urbanRetro > 0.5 ? 0.24 : 0.34);   // (Retro too: its lanes were lost on the dark road)
      if (mirrorK > 0.01) {
        vec3 rel = -vViewPosition * mat3(viewMatrix);
        vec3 ray = normalize(rel);
        float got = 0.;
        if (urbanMirrorOn > 0.5) {
          // The planar mirror (Mirror.ts): the lights of the street, the towers and the far city, turned over. Wet
          // asphalt is rough: each light is drawn out toward the driver (taps up the mirror image, jittered so the
          // steps never show) and broken by the grain; the puddles (slow patches) are flat and show it sharp.
          vec3 wp = cameraPosition + rel;
          vec4 q = urbanMirrorM * vec4(wp, 1.);
          vec2 uv = q.xy / max(q.w, 1e-4);
          float dcam = length(rel);
          // (pass 4: with the mirror on the road's own slope the image covers the whole frame, so nothing fades at its edges)
          float inside = step(0.01, q.w) * smoothstep(-0.06, -0.01, uv.y) * smoothstep(-0.06, -0.01, 1. - uv.y);
          if (inside > 0.001) {
            // (pass 4, step 2: rebuilt) Every tap knows how high above the road what it sees stands (the target's alpha: 1 +
            // metres, 0 the open sky). A tilt of the wet surface moves the image of a point h metres up, seen from an eye H
            // metres up, by h / (h + H) of twice the tilt, at any distance: nothing at an object's foot, nearly all of it
            // for a sign on the third floor. So the taps up and down the image are weighed each by its own height: sharp
            // where a thing meets the road, a long soft streak above, a dark gap where a dark wall stands before the sky.
            float rainK = smoothstep(0.88, 1., urbanWet), road = smoothstep(0.90, 0.96, street.x);
            float eyeH = max(facing * dcam, 0.5), vis = clamp(6. / max(dcam, 6.), 0.22, 1.);
            // where the water stands: slow pools with ragged edges, a thin film round them, worn dry crowns between
            vec2 P = cityPos.xz;
            float n1 = cNoise(P * 0.53 + 9.7), n2 = cNoise(P * 1.7 + 3.1), pn = cNoise(P * 0.16) * 0.62 + n1 * 0.27 + n2 * 0.11;
            float pud = smoothstep(0.54 - 0.12 * rainK, 0.60 - 0.12 * rainK, pn) * road;
            float dryK = smoothstep(0.46, 0.30, pn) * (1. - 0.6 * rainK);
            // the wind's crinkle on it: two neighbouring sizes of the same noise, never finer than about three pixels, so
            // it reads at every range and never sparkles; foreshortened by the view into short level dashes
            float px = max(length(vec2(dFdx(P.x), dFdx(P.y))), length(vec2(dFdy(P.x), dFdy(P.y))));
            float oct = log2(max(px * 2.2, 0.10)), o0 = floor(oct), oT = oct - o0, c0 = exp2(-o0), c1 = c0 * 0.5;
            vec2 drift0 = vec2(0.31, 0.17) * urbanClock * urbanMotion * (0.4 + 0.8 * rainK);
            vec2 crk = mix(vec2(cNoise(P * c0 + drift0), cNoise(P * c0 + 41.3 - drift0)), vec2(cNoise(P * c1 + drift0), cNoise(P * c1 + 41.3 - drift0)), oT) - 0.5;
            vec2 slow = vec2(n2, n1) - 0.5;
            // rain rings (still when motion is off)
            float ring = 0.;
            if (urbanMotion > 0.5 && rainK > 0.05) {
              vec2 rc = P * 1.3, ri = floor(rc); float rt = fract(urbanClock * (0.9 + 0.5 * cHash(ri + 3.)) + cHash(ri) * 7.);
              ring = (1. - smoothstep(0., 0.09, abs(length(rc - ri - 0.3 - 0.4 * vec2(cHash(ri + 5.), cHash(ri + 8.))) - rt * 0.42))) * (1. - rt) * rainK * (1. - smoothstep(14., 34., dcam));
            }
            // how rough: the spread of the tilts, in the image's own height
            float rough = mix(mix(0.105, 0.17, dryK), 0.030, pud) * mix(1.5, 1., road) * urbanMirrorSpan;
            float warp = mix(1., 0.55, pud) * urbanMirrorSpan;
            vec2 bend = vec2((crk.x * 0.050 + slow.x * 0.032) * vis + ring * 0.006, crk.y * 0.15 + slow.y * 0.07 + ring * 0.02) * warp;
            // (white noise, a third of a step: it hides the steps between the taps and never speckles)
            float jit = 0.34 * (cHash(gl_FragCoord.xy) - 0.5);
            float texels = float(textureSize(urbanMirror, 0).y);
            float far0 = textureLod(urbanMirror, clamp(uv - vec2(0., 1.6 * rough), 0.002, 0.998), 3.).a, up1 = far0 < 0.5 ? 0.9 : (far0 - 1.) / max(far0 - 1. + eyeH, 0.1);
            vec4 acc = vec4(0.);
            for (int k = 0; k < 9; k++) {
              float f = (float(k) - 4. + jit) / 4.5, a1 = abs(f), off = f * a1 * 2.1 * rough, stepK = max(2. * a1, 0.16) * 2.1 * rough / 4.5;
              float lod = log2(max(stepK * texels * 0.55, 1.));
              vec2 q1 = uv + vec2(0., off);
              // (bent by the height the tap before saw: taps are neighbours, and the ripple hides the rest)
              vec4 c1b = textureLod(urbanMirror, clamp(q1 + bend * up1, 0.002, 0.998), lod);
              float cov = clamp(c1b.a, 0., 1.), h = mix(14., max(c1b.a - 1., 0.), cov); up1 = h / (h + eyeH);
              float w1 = max(rough * up1, stepK * 0.62), g1 = exp(-off * off / (w1 * w1)) * stepK / (w1 * 1.7725);
              // (a white-hot core keeps its colour. 2026-12-22, the owner's reference: a DARK road with long red, magenta
              // and teal streaks. Pale light, the windows and office floors, counts for a third of a coloured tube's, or
              // the far road is their sum: a white patch)
              vec3 lit = c1b.rgb; float hi = max(lit.r, max(lit.g, lit.b)), chroma = (hi - min(lit.r, min(lit.g, lit.b))) / max(hi, 0.02);
              lit *= mix(0.10, 1.2, smoothstep(0.2, 0.75, chroma)) / (1. + 0.42 * hi);
              acc += vec4(lit, cov) * g1;
            }
            acc.a = clamp(acc.a, 0., 1.);
            // neighbouring signs blur into each other up the streak: give the mix its colour back, and let the dim part of it
            // fall away, so a streak stands on dark asphalt and not on a veil
            { float l1 = dot(acc.rgb, vec3(0.3, 0.5, 0.2)); acc.rgb = max(mix(vec3(l1), acc.rgb, 1.9), 0.) * (l1 / (l1 + 0.22)) * 1.3; }
            float fr2 = mix(0.28, 0.50, pow(1. - facing, 1.7));   // (at the horizon too: less than the lights themselves)
            // how much of it the surface gives back: whole in the water, less on the film, little on the dry crowns, and
            // everywhere cut into dashes by the crinkle
            float film = mix(mix(0.80, 0.42, dryK), 1.25, pud) * (1. + (1.1 - 0.7 * pud) * crk.y + 0.5 * slow.x) * mix(0.7, 1., road) * (1. - 0.55 * paintK);
            outgoingLight += mirrorK * inside * acc.rgb * fr2 * film * 1.9 * (0.25 + 0.75 * urbanDusk);
            // the open sky between the dark shapes: the haze's glow, most where the water stands and toward the horizon
            outgoingLight += mirrorK * inside * (1. - acc.a) * film * (mix(vec3(dot(urbanHaze, vec3(0.3, 0.5, 0.2))), urbanHaze, 0.55) * 0.75 + vec3(0.004, 0.005, 0.007)) * urbanDusk * (0.22 + 0.45 * pud + 0.35 * pow(1. - facing, 4.));
            got = inside;
          }
        }
        if (got < 0.999 && urbanDusk > 0.01) {
          float e = max(-ray.y, 0.) / max(length(ray.xz), 1e-4), ang = atan(ray.x, ray.z) / 6.2831853 + 0.5;
          // (pass 4: a view the mirror was not drawn for, the car's own rear-view glass, takes the haze's glow alone: the
          // skyline's hard bars stood in the glass like a chart)
          vec4 sk = urbanMirrorOn > 0.5 ? vec4(0.) : citySkyline(ang, e, urbanCam.xz, urbanHaze, urbanDusk, urbanNight, urbanClock, vec3(0., 1., 0.), vec3(0.), 1.);
          vec3 refl = sk.rgb + (1. - sk.a) * urbanHaze * (2.2 - 1.6 * smoothstep(0., 0.45, e));
          float graze = pow(1. - facing, 3.) * (1. - smoothstep(0.5, 1.4, e));
          // (and Ultra once the frame governor has put the mirror away: the same streaks, soft instead of stepped, so the neon
          // road stays on a phone that cannot hold the mirror)
          if (urbanRetro > 0.5 || urbanMirrorOn < 0.5) {
            // (repair) Retro: no pixel bars of the skyline. Soft vertical streaks in the sign colours, one in three
            // bearings lit, each its own length down the road, on the haze's glow, and ordered-dithered into Retro's
            // few levels (the dither, not a hard step, carries the falloff)
            // (2026-12-22, beside the owner's reference: they were fat hard bars over a pale pool. Three times as narrow and
            // brighter, cut into dashes by the water, on a dark road)
            float wob = (cNoise(vec2(cityPos.x + cityPos.z, cityPos.z - cityPos.x) * 0.9) - 0.5) * 0.9;
            float col = ang * 500. + wob * 0.6, cid = floor(col), cf = abs(fract(col) - 0.5) * 2.;
            float lit = step(0.70, cHash(vec2(cid, 3.))), len = 0.25 + 1.35 * cHash(vec2(cid, 9.));
            // (the dashes lie on the street itself, not on the glass: they come toward the car as it drives)
            lit *= smoothstep(0.40, 0.56, 0.6 * cNoise(cityPos.xz * 0.42 + 5.3) + 0.4 * cNoise(cityPos.xz * 1.3));
            // (right by the camera a metre of road is a long way on the screen: there they ran on as straight thin lines, like
            // paint. Shorter dashes, and fading out)
            float nearS = smoothstep(5., 15., length(rel));
            lit *= mix(0.45, 1., nearS) * mix(smoothstep(0.42, 0.60, cNoise(cityPos.xz * 2.9 + 11.)), 1., nearS);
            float hueR = cHash(vec2(cid, 5.));   // (the reference's own: red, magenta, teal, a little violet and amber)
            vec3 sc = hueR < 0.28 ? vec3(1.0, 0.08, 0.10) : hueR < 0.54 ? vec3(1.0, 0.12, 0.66) : hueR < 0.80 ? vec3(0.04, 0.82, 0.86) : hueR < 0.92 ? vec3(0.45, 0.22, 1.0) : vec3(1.0, 0.55, 0.16);
            float streak = lit * (1. - cf * cf) * (1. - smoothstep(0., len, e));
            refl = sc * streak * 2.4 + urbanHaze * (0.7 - 0.5 * smoothstep(0., 0.4, e));
            graze = pow(1. - facing, 1.1) * (1. - smoothstep(0.7, 2.4, e));   // (down to the car, not only the far half)
            // Without a planar mirror, project the two luminous sign
            // positions onto the viewer's wet street ray. No skyline
            // streaks through the gap between them.
            if (coastal > 0.) {
              vec2 axis = normalize(rel.xz + vec2(.00001));
              vec2 a = vec2(-7855.7,-8439.32)-urbanCam.xz;
              vec2 b = vec2(-7845.54,-8465.42)-urbanCam.xz;
              vec2 ortho = vec2(axis.y,-axis.x);
              vec2 u = abs(vec2(dot(a,ortho),dot(b,ortho)));
              vec2 v = vec2(dot(a,axis),dot(b,axis));
              vec2 response = (1. - smoothstep(vec2(0.),vec2(4.2,3.1),u)) *
                smoothstep(vec2(0.),vec2(3.),v - length(rel.xz));
              float scatter = .2 + .8 * cNoise(cityPos.xz*vec2(1.91,3.25));
              vec3 glimmer = vec3(1.1,.56,.18)*response.x + vec3(.2,.66,.58)*response.y;
              vec3 lowSky = urbanHaze * (.74 - .48*smoothstep(0.,.42,e));
              refl = mix(refl, lowSky + scatter*(glimmer + vec3(.39,.19,.066)*streak),coastal);
            }
            float dth = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) - 0.5;
            if (urbanRetro > 0.5) { refl = floor(refl * graze * 6. + 0.5 + dth * 0.9) / 6.; graze = 1.; }
            else refl *= 0.75;
          }
          outgoingLight += (1. - got) * mirrorK * urbanDusk * graze * refl * (urbanRetro > 0.5 ? 0.5 : 0.85);
        }
        // (repair) the city's light on the wet ground itself: the slow drifts of teal and magenta the haze carries,
        // strongest at a grazing angle; and the car's own tail lamps, a red pool behind it
        vec3 drift = mix(vec3(0.05, 0.42, 0.50), vec3(0.52, 0.10, 0.46), 0.5 + 0.5 * sin(cityPos.x * 0.0131 + 1.7) * cos(cityPos.z * 0.0117));
        outgoingLight += mirrorK * urbanDusk * drift * (0.004 + 0.022 * pow(1. - facing, 2.));
        vec2 dc = cityPos.xz - urbanCar.xy;
        float alongC = dot(dc, urbanCar.zw), sideC = dot(dc, vec2(-urbanCar.w, urbanCar.z));
        float tail = exp(-((alongC + 3.6) * (alongC + 3.6) / 7. + sideC * sideC / 1.5)) * smoothstep(-2.0, -2.5, alongC) * (0.7 + 0.6 * cNoise(cityPos.xz * vec2(2.3, 2.3)));
        outgoingLight += mirrorK * urbanDusk * tail * vec3(0.23, 0.012, 0.009) * (0.35 + 0.65 * pow(1. - facing, 2.));
        // the car's own low beams on the wet asphalt: a long cool pool ahead, so the road the driver looks at is no darker
        // than on the dry night (they were lost when the wet street went dark). Broken by the damp, never a white patch
        // (nothing of it behind the car: there the spread went through nought and below, and nought times an endless light is no
        // number at all, which the picture shows as black: the black dashes over the wet road five metres behind the car)
        float beam = smoothstep(2.5, 9., alongC) * (1. - smoothstep(26., 60., alongC)) * exp(-sideC * sideC / (5. + max(alongC, 0.) * 0.9)) * (0.75 + 0.5 * cNoise(cityPos.xz * vec2(0.7, 0.7)));
        outgoingLight += mirrorK * urbanDusk * beam * vec3(0.017, 0.026, 0.037);
      }
      #include <opaque_fragment>`);
  };
  return mat;
}
