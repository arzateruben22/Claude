import {BufferGeometry,type Material,Mesh} from 'three';
import {panelMask} from './PanelOrder';
import {Batch,tileParts} from '../StreetMesh';
import type {Approach} from '../Signals';
import type {Banner} from '../Banners';
import {TILE,type StreetGraph} from '../StreetGraph';
import {harborTiles} from '../HarborCorners';
import {prepareHotel} from './HarborLoader';

export interface HarborJob {
  steps?:Generator<void,Mesh>;
  signals:Approach[];
  banners:Banner[];
  ready?:Mesh;
  returning?:boolean;
}

// Idle work never puts a tile in the scene or uploads a buffer. Only one
// expanded batch can exist. The other jobs contain just the packed result.
// At 200 mph and 30 Hz the next 160 m row arrives in about 54 frames.
export class HarborAhead {
  private readonly jobs=new Map<number,HarborJob>();
  private readonly queue:number[]=[];
  private centre=NaN;
  private current?:HarborJob;
  private hotel=false;

  constructor(private graph:StreetGraph,private mat:Material,
    private bounds:(id:number,g:BufferGeometry)=>Generator<void,unknown>){}
  private *build(id:number,signals:Approach[],banners:Banner[]){
    const j=Math.round(id/1000),i=id-j*1000;
    const mesh=yield* tileParts(this.graph,i*TILE,j*TILE,this.mat,signals,false,banners,true,true);
    yield;
    yield* this.bounds(id,mesh.geometry);
    return mesh;
  }
  take(id:number) {
    if(!harborTiles.has(id))return;
    const job=this.jobs.get(id);
    this.jobs.delete(id);
    this.centre=NaN;
    if(job===this.current)this.current=undefined;
    return job;
  }
  // A turn just outside the active window needs the exact same cell.
  // Keep the immutable arrays in the same four standby slots. Replacing
  // the geometry wrapper lets the old one dispose its GL buffers and
  // listeners normally. The live mirror and draw range are not cached.
  remember(id:number,mesh:Mesh,signals:Approach[],banners:Banner[]|undefined,cx:number,cz:number){
    if(!mesh.userData.harborDetail || !harborTiles.has(id))return;
    if(this.jobs.size>=4){
      const distance=(key:number)=>{
        const z=Math.round(key/1000),x=key-z*1000;
        return Math.max(Math.abs(x-cx),Math.abs(z-cz));
      };
      let far=id;
      for(const key of this.jobs.keys())if(distance(key)>distance(far))far=key;
      if(far===id)return;
      this.drop(far,this.jobs.get(far)!);
    }
    const old=mesh.geometry,g=new BufferGeometry();
    for(const name in old.attributes)g.setAttribute(name,old.getAttribute(name));
    g.setIndex(old.index);
    g.userData={...old.userData};
    const mask=panelMask.get(old);
    if(mask)panelMask.set(g,mask);
    const ready=new Mesh(g,this.mat);
    ready.receiveShadow=true;
    ready.userData={...mesh.userData};
    delete ready.userData.shine;
    this.jobs.set(id,{signals,banners:banners??[],ready,returning:true});
    this.centre=NaN;
    return g;
  }
  private drop(id:number,job:HarborJob){
    if(this.current===job)this.current=undefined;
    job.ready?.geometry.dispose();
    this.jobs.delete(id);
  }
  // Recompute only at a window change. A tile that just left the ring
  // is eligible immediately, including on an in-range U-turn. Keep the
  // closest four by row, then in the live queue's x-major order.
  private refresh(cx:number,cz:number,wanted:Set<number>){
    const distance=(key:number)=>{
      const z=Math.round(key/1000),x=key-z*1000;
      return Math.max(Math.abs(x-cx),Math.abs(z-cz));
    };
    this.centre=cx+cz*1000;
    this.queue.length=0;
    for(const id of harborTiles)if(!wanted.has(id))this.queue.push(id);
    this.queue.sort((a,b)=>distance(a)-distance(b) || a-b);
    if(this.queue.length>4)this.queue.length=4;
    for(const [id,job] of this.jobs){
      const i=this.queue.indexOf(id);
      if(i>=0){
        this.queue.splice(i,1);
      }else this.drop(id,job);
    }
    if(!this.jobs.has(-53050)){
      this.hotel=!this.queue.includes(-53050);
      if(this.hotel)prepareHotel?.(this.graph,Batch,false);
    }
  }
  private begin(id:number){
    const signals:Approach[]=[],banners:Banner[]=[];
    this.current={steps:this.build(id,signals,banners),signals,banners};
    this.jobs.set(id,this.current);
  }
  advance(cx:number,cz:number,wanted:Set<number>){
    if(this.centre!==cx+cz*1000)this.refresh(cx,cz,wanted);
    if(!this.current && !this.queue.length)return;
    // The shorter north approach gives about 96 free ticks through
    // its second row at 30 Hz. Check the 8 ms target in groups of three
    // small operations so a coarse clock does not defer an entire row.
    const deadline=performance.now()+8;
    for(let i=0;i<18;i++){
      if(!this.hotel){
        this.hotel=!prepareHotel?.(this.graph,Batch,true);
      }else{
        if(!this.current && this.queue.length)this.begin(this.queue.shift()!);
        if(!this.current)return;
        const step=this.current.steps!.next();
        if(step.done){
          this.current.ready=step.value;
          this.current.steps=undefined;
          this.current=undefined;
          return;
        }
      }
      if(i%3===2 && performance.now()>=deadline)return;
    }
  }
  dispose(){
    prepareHotel?.(this.graph,Batch,false);
    for(const job of this.jobs.values())job.ready?.geometry.dispose();
    this.current=undefined;this.jobs.clear();this.queue.length=0;
  }
}
