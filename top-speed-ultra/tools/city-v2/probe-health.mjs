// Optional readback AFTER the screenshot and the timing interval. A test
// camera may cross a city or change weather between faces of one cube.
// Do not redraw or replace anything here. Read the game's own targets.
export function probeHealth() {
  const {renderer:r,probe:p,city}=window.__game, gl=r.getContext();
  const snap={on:p.stats.on,cycles:p.stats.cycles,key:p.lastKey,step:p.step,centre:p.centre?.toArray()};
  if(!p.out || !p.cube)return snap;
  // The probe keeps one floating-origin centre for six draws. A teleport
  // between shots can put it on a different street even if centre is fixed.
  if(city)snap.streetCentre=p.centre.clone().applyMatrix4(city.group.matrix.clone().invert()).toArray();
  const prior=r.getRenderTarget(), face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel();
  const cpu=new Float32Array(4*Math.max(p.out.width*p.out.height,p.cube.width*p.cube.height));
  function inspect(target,i=0){
    const {width:w,height:h}=target;
    r.setRenderTarget(target,i);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete probe framebuffer');
    // Float RGBA reads are guaranteed for a floating point color attachment
    // in WebGL 2 with EXT_color_buffer_float, including R11F_G11F_B10F.
    gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,cpu);
    const error=gl.getError();
    if(error!==gl.NO_ERROR)throw Error('Probe read failed '+error);
    let bad=0,lit=0,peak=0,first,firstRGB;
    for(let j=0;j<w*h*4;j+=4){
      const red=cpu[j],green=cpu[j+1],blue=cpu[j+2],max=Math.max(red,green,blue);
      if(!(Number.isFinite(red)&&Number.isFinite(green)&&Number.isFinite(blue))){
        bad++;
        first??=[(j/4)%w,Math.floor(j/(4*w))];
        firstRGB??=[red,green,blue].map(v=>Number.isFinite(v)?v:String(v));
      }else {if(max>.001)lit++;if(max>peak)peak=max;}
    }
    return {bad,lit,first,firstRGB,peak};
  }
  try{
    snap.map=inspect(p.out);
    // In the three-frame phone test a single face advances at each pose.
    // Check it before the filter. A bad face will otherwise go unreported
    // when the capture ends mid-cycle. Keep the existing complete cube scan.
    if(p.step>0){
      const index=p.seq[p.step-1];
      snap.latest={index,...inspect(p.cube,index)};
    }
    if(p.step===0 || snap.map.bad || snap.latest?.bad){
      snap.cube=Array.from({length:6},(_,i)=>i===snap.latest?.index?snap.latest:inspect(p.cube,i));
    }
  }finally{r.setRenderTarget(prior,face,level)}
  return snap;
}
