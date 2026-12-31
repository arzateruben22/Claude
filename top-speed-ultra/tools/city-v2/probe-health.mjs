// Optional readback AFTER the screenshot and the timing interval. A test
// camera may cross a city or change weather between faces of one cube.
// Do not redraw or replace anything here. Read the game's own targets.
export function probeHealth() {
  const {renderer:r,probe:p}=window.__game, gl=r.getContext();
  const snap={on:p.stats.on,cycles:p.stats.cycles,key:p.lastKey,step:p.step,centre:p.centre?.toArray()};
  if(!p.out || !p.cube)return snap;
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
    let bad=0,lit=0,peak=0,first;
    for(let j=0;j<w*h*4;j+=4){
      const max=Math.max(cpu[j],cpu[j+1],cpu[j+2]);
      if(!Number.isFinite(max)){
        bad++;
        first??=[(j/4)%w,Math.floor(j/(4*w))];
      }else {if(max>.001)lit++;if(max>peak)peak=max;}
    }
    return {bad,lit,first,peak};
  }
  try{
    snap.map=inspect(p.out);
    if(p.step===0 || snap.map.bad)snap.cube=Array.from({length:6},(_,i)=>inspect(p.cube,i));
  }finally{r.setRenderTarget(prior,face,level)}
  return snap;
}
