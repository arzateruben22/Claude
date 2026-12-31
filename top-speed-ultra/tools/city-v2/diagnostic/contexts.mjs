// Optional Playwright init script. No runtime imports from the game.
// The stock model is installed once, and separately replayed in an isolated
// ledger per context. The second pass never issues a WebGL allocation.
// Use before navigation. Do not use this extra instrumentation for timing.
import {gpuMemInit} from '../../../tests/gpu-mem.mjs';

function install(makeModel) {
  if (window.__gpuOwners || !window.WebGL2RenderingContext) return;
  const methods=['activeTexture','bindTexture','deleteTexture','texImage2D','texStorage2D',
    'texImage3D','texStorage3D','generateMipmap','bindRenderbuffer','deleteRenderbuffer',
    'renderbufferStorage','renderbufferStorageMultisample','bindBuffer','deleteBuffer','bufferData'];
  let serial=0,errors=0,totalLost=0;
  const active=new Map(), lost=[], seen=new WeakSet();
  function describe(gl,record,top=0){
    const el=gl.canvas;
    return {id:record.id,role:record.role,attached:!!el?.isConnected,
      size:[el?.width,el?.height],...record.snap(top)};
  }
  function remove(gl,reason) {
    const r=active.get(gl);if(!r)return;
    const row=describe(gl,r);
    lost.push({reason,id:r.id,role:r.role,attached:row.attached,size:row.size,
      nTex:row.nTex,nBuf:row.nBuf,nRb:row.nRb,bytesAtLoss:row.bytes});
    if(lost.length>20)lost.shift();
    totalLost++;active.delete(gl);
  }
  function start(gl) {
    // Mock WebGL methods intentionally do nothing. GPU memory arithmetic,
    // mip rules, binding units and formats all come from gpuMemInit verbatim.
    class Replay {}
    for(const method of methods)Replay.prototype[method]=()=>{};
    const api=makeModel({WebGL2RenderingContext:Replay},()=>{});
    const view=new Replay();
    view.canvas=gl.canvas;
    view.getContextAttributes=()=>gl.getContextAttributes();
    view.isContextLost=()=>gl.isContextLost();
    const canvas=gl.canvas;
    const role=canvas?.closest?.('#onfoot-host')?'venue':canvas?.id||'canvas';
    const rec={id:++serial,role,view,snap:api.snap};
    if(!seen.has(gl)){
      seen.add(gl);
      // The canvas-only listener still hears forced loss after detachment.
      const end=()=>remove(gl,'canvas-event');
      canvas?.addEventListener?.('webglcontextlost',end,true);
      canvas?.addEventListener?.('contextlost',end,true);
    }
    active.set(gl,rec);return rec;
  }
  // Capture the original hooks first, before modifying either prototype.
  const wrappers=[];
  for(const C of [window.WebGL2RenderingContext,window.WebGLRenderingContext]) {
    if(!C)continue;
    for(const method of methods){
      const fn=C.prototype[method];
      if(typeof fn==='function')wrappers.push([C.prototype,method,fn]);
    }
  }
  for(const [proto,method,fn] of wrappers){
    proto[method]=function(...args){
      const result=fn.apply(this,args);
      try {
        if(!active.has(this) && this.isContextLost())return result;
        const r=active.get(this)??start(this);
        r.view[method](...args);
      }catch{errors++}
      return result;
    };
  }
  window.__gpuOwners={
    snap(top=0){
      const rows=[];
      for(const [gl,r] of active){
        if(gl.isContextLost()){remove(gl,'isContextLost');continue;}
        rows.push(describe(gl,r,top));
      }
      const raw=window.__gpuMem.snap(top);
      const sum=k=>rows.reduce((a,v)=>a+v[k],0);
      const live={bytes:sum('bytes'),nTex:sum('nTex'),nBuf:sum('nBuf'),nRb:sum('nRb'),
        bufferBytes:sum('bufferBytes')};
      live.total=Math.round(live.bytes/1048576*10)/10;
      const diff={};for(const k of ['nTex','nBuf','nRb','bytes'])diff[k]=raw[k]-live[k];
      return {raw,live,diff,active:rows,retired:lost.slice(),totalLost,errors};
    }
  };
}

// The second copy is lexically isolated by two window/event parameters.
// Passing a content string keeps the script self-contained in Playwright.
const stock=gpuMemInit.toString();
export const contextInit={content:`(() => {
  (${stock})();
  (${install.toString()})((window,addEventListener)=>{
    (${stock})();
    return window.__gpuMem;
  });
})();`};
