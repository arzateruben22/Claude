// Moving portion of cockpit-visibility.mjs. Use the real painters in Chromium
// so estimated text rectangles cannot reward a row that has no legible ink.
import { chromium } from 'playwright';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as lib from './dynamics-lib.mjs';

async function paint(plugins,qualities) {
  const code=await build({plugins,bundle:true,format:'iife',globalName:'paint',write:false,
    stdin:{resolveDir:process.cwd(), contents:`
      export * from './src/preview/car-dash';
      export {tachTextures} from './src/preview/car-gauges';`}});
  const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
  try {
    const page=await browser.newPage();
    await page.addScriptTag({content:code.outputFiles[0].text});
    return await page.evaluate(qualities=>{
      const D=window.paint;
      const masks={};
      // Mirror the painter's canvas text calls on transparent masks. Copies
      // use the same font, transforms and alignment as the live display.
      const proto=CanvasRenderingContext2D.prototype, draw=proto.fillText;
      const ink=new WeakMap();
      proto.fillText=function(...args) {
        const ctx=ink.get(this.canvas);
        if (ctx) {
          ctx.setTransform(this.getTransform());
          ctx.font=this.font;ctx.textAlign=this.textAlign;ctx.textBaseline=this.textBaseline;
          // Separate only the live speed and gear. A scale numeral can
          // have the same value, so also require the readout's position.
          const [word,x,y]=args;
          const digits=(word==='63' || word==='4') &&
            (this.canvas.width<=256 ? (x===70 || x===180) && y<100 :
              this.canvas.width===1024 && (x===512||x===650||x===708) && y>115);
          ctx.fillStyle=digits?'white':'black';
          draw.apply(ctx,args);
        }
        draw.apply(this,args);
      };
      // A fixed active route and fully lit scale isolate projection from
      // changing digit widths, RPM and blank screen states.
      const readout={...D.dashReadout(),mph:63,gear:'4',rpm:8000,rpmFrac:1,redline:true,
        tempF:75,clock:'10:24',tripMi:5.7,topMph:122,kw:315,kwMax:450,turn:'right',
        road:'I-5 North',navTo:'Katella Ave',dest:'Lot 57',destMi:3.1,nextMi:0.7};
      function pack(name,w,h,pixels){
        let data='';
        for(let i=0;i<pixels.length;i+=8192)data+=String.fromCharCode(...pixels.subarray(i,i+8192));
        masks[name]={w,h,data:btoa(data)};
      }
      function read(name,p,low,wrist=0) {
        const c=p.tex.image, w=c.width,h=c.height,mask=document.createElement('canvas');
        mask.width=w;mask.height=h;
        const ctx=mask.getContext('2d');
        ink.set(c,ctx);
        // Force the painter to update even if its wrist state is unchanged.
        p.update({...readout,wrist,topMph:0,tempF:1,mph:5},low);
        ctx.reset();
        p.update({...readout,wrist},low);
        const rgba=c.getContext('2d').getImageData(0,0,w,h).data;
        const glyph=ctx.getImageData(0,0,w,h).data;
        const pixels=new Uint8Array(w*h),vela=name.endsWith('vela');
        for(let i=0;i<pixels.length;i++){
          const x=i%w,y=Math.floor(i/w);
          const left=name.includes('screenL') || w===1024 && x<(vela?520:330);
          const right=name.includes('screenR') || w===1024 && x>(vela?770:694);
          const digits=glyph[4*i]>127;
          const bright=Math.max(rgba[4*i],rgba[4*i+1],rgba[4*i+2])>90;
          const text=glyph[4*i+3]>127;
          const ring=vela?Math.abs(Math.hypot(x-650,y-150)-96)<16 && y<143:
            Math.abs(Math.hypot(x-512,y-236)-166)<26 && y<147;
          if(text)pixels[i]|=digits?16:1;
          if(bright && (left||right)) {
            // On the Hypercar both groups move into the open half in a turn.
            // Keep counting every bright side pixel, tracking power by the lower
            // rows (left on the wide face) and navigation by the upper rows.
            const power = p.shown.layout==='stack' ? y>=140 : left;
            pixels[i]|=power?2:4;
          }
          if(w===1024 && bright && ring)pixels[i]|=8;
        }
        pack(name,w,h,pixels);
        return pixels;
      }
      // Take the printed scale directly from the tach's backlight. The
      // outer band contains redline and tick paint, with numerals within.
      function analog(quality,n) {
        const c=D.tachTextures(n).emissiveMap.image;
        const rgba=c.data??c.getContext('2d').getImageData(0,0,n,n).data;
        const pixels=new Uint8Array(n*n);
        for(let i=0;i<n*n;i++) {
          if(Math.max(rgba[4*i],rgba[4*i+1],rgba[4*i+2])<=90)continue;
          const u=(i%n+.5)/n-.5,v=(Math.floor(i/n)+.5)/n-.5;
          if(Math.abs(u)<.144 && v>.12)continue; // printed window replaced by live digits
          pixels[i]=Math.hypot(u,v)>.48*.68?8:1;
        }
        pack(quality+'analog',n,n,pixels);
      }
      for(const quality of qualities){
        const low=quality==='phone';
        analog(quality,low?512:1024);
        for (const [model,accent] of [['gt','#e89a3c'],['brio','#8fb0e0'],['corsa','#f2c230']]) {
          const r=D.rossiniDash(accent,quality),key=quality+'rossini-'+model;
          for(const turn of [-1,0,1]){
            read(key+turn+'screenL',r.left,low,turn);
            read(key+turn+'screenR',r.right,low,turn);
          }
          read(key+'tach-window',r.window,low);
        }
        read(quality+'vela',D.velaDash(quality),low);
        const hyper=D.hyperDash(quality);
        const wide=read(quality+'hyper0',hyper,low);
        for (const turn of [-1,1]) {
          const stack=read(quality+'hyper'+turn,hyper,low,turn);
          // Count the ink before projection, independent of which hands obscure it.
          // Neither group may disappear, and speed and gear must match pixel for pixel.
          for (const bit of [2,4]) {
            let before=0,after=0;
            for (let i=0;i<stack.length;i++) {
              if (wide[i]&bit) before++;
              if (stack[i]&bit) after++;
              if ((wide[i]^stack[i])&16) throw Error('Speed or gear changed in turn');
            }
            if (after < before) throw Error('Side ink lost: '+[quality,turn,bit,before,after]);
          }
        }
        read(quality+'red',D.hyperDash(quality,'red'),low);
      }
      return masks;
    },qualities);
  } finally {await browser.close()}
}

export async function turns({M,plugins,quick,project,raster,blockers,camera}) {
  const qualities=quick?['phone']:['phone','high'];
  const masks=await paint(plugins,qualities);
  for(const m of Object.values(masks))m.data=Buffer.from(m.data,'base64');
  // 4 × 4 coverage samples per CSS pixel. Rows overlap: a side label
  // contributes to both type and its panel. px is the area summed across
  // frames. Hidden includes hand, rim, hub and viewport clipping.
  const sample=4,dt=1/60;
  const read=name=>{
    const {w,h,data}=masks[name];
    return (u,v)=>data[Math.floor((1-v)*h)*w+Math.floor(u*w)]??0;
  };
  let frames=0;
  for(const car of M.CAR_IDS) for(const quality of qualities){
    const P=M.shapeFor(car),eye0=M.bodyFor(car).eye.clone().add(new THREE.Vector3(...(P.eyeNudge??[0,0,0])));
    const ck=M.buildCockpit({car,quality,body:false});ck.group.updateMatrixWorld(true);
    const roundTach=!!ck.group.getObjectByName('tach-window');
    const id='marcus-bell',driver=M.characterLook('closer',id,'m',1);
    const arm=M.buildBlockyArms({look:M.armLookOf(id,driver.look),quality,room:P.armRoom,
      rim:car==='rossini-scarlatta'?'scarlatta':'shared',roundTach});
    arm.group.position.set(...M.seatOffset(P));
    // Keep the production cadence and hysteresis for both panels. A hand
    // can reach a widget before its next scheduled redraw.
    const wrist={screenL:0,screenR:0,main:0}, dash=ck.group.userData.dash;
    const painters=roundTach ? {screenL:dash.left, screenR:dash.right} : car==='oc-hyper' ? {main:dash.main} : {};
    for(const [side,painter] of Object.entries(painters)){
      const update=painter.update;
      painter.update=(state,low)=>{
        wrist[side]=state.wrist??0;
        return update(state,low);
      };
    }
    const rows=['type','left','right','arc','digits'].map((name,i)=>({name,bit:1<<i,total:0,lost:0,worst:0}));
    const [width,height]=quality==='phone'?[375,812]:[1440,810];
    const layout=process.argv.includes('--layout') ? new Map() : null;
    const cols=roundTach?16:36,n=cols*10;
    let maxX=0,lock=0;
    for(const sign of [-1,1]) {
      const p=lib.setup(M,M.CARS.find(c=>c.id===car),.35),c=lib.ctl();
      const road=lib.makeStraight(M.Path);
      p.placeAt(road,100,0,28);
      let x=0,z=0,angle=0;
      for(let frame=1;frame<=96;frame++){
        c.steer=sign*Math.min(1,frame/30,Math.max(0,(84-frame)/24));
        c.brake=frame<28?.47:0;c.throttle=frame>40?.15:0;
        p.step(dt/2,c,road,lib.net);p.step(dt/2,c,road,lib.net);
        // PlayerCar.updateCockpit and Game.updateCamera. Suspension pitch
        // and roll are shared by the cabin and camera so cancel in body space.
        const raw=p.delta*M.SPEC.steerRatio,over=Math.abs(raw)-.39,span=M.WHEEL_MAX-.39;
        const target=over<=0?raw:Math.sign(raw)*(.39+span*Math.tanh(over/span));
        angle+=(target-angle)*(1-Math.exp(-30*dt));
        x+=(THREE.MathUtils.clamp(p.ay*.0032,-.04,.04)-x)*(1-Math.exp(-6*dt));
        z+=(THREE.MathUtils.clamp(p.ax*.0028,-.035,.03)-z)*(1-Math.exp(-6*dt));

        ck.wheel.rotation.z=angle;arm.setWheelAngle(angle,dt);
        ck.update(dt);
        if(frame%8)continue;
        frames++;maxX=Math.max(maxX,Math.abs(x));lock=Math.max(lock,Math.abs(angle));
        const eye=eye0.clone().add(new THREE.Vector3(x,0,z));
        const cam=camera(P,width,height,p.vx,quality==='phone'?59:0);
        cam.rotation.x+=.055*Math.sin(Math.PI*frame/96);
        const lens={scale:sample*height*cam.projectionMatrix.elements[5]/2,inverse:cam.quaternion.clone().invert()};
        const surfaces=[];
        function add(name,paint){
          if(layout&&!layout.has(name))layout.set(name,Array.from({length:n},()=>({total:0,visible:0})));
          surfaces.push({name,mesh:project(ck.group.getObjectByName(name),eye,lens),paint});
        }
        if(roundTach){
          add('cluster',read(quality+'analog'));
          add('tach-window',read(quality+car+'tach-window'));
          for(const side of ['screenL','screenR'])add(side,read(quality+car+wrist[side]+side));
        } else add('cluster',read(quality+(car==='vela-e'?'vela':car==='oc-hyper'?'hyper'+wrist.main:'red')));
        const xs=surfaces.flatMap(s=>[...s.mesh.x]),ys=surfaces.flatMap(s=>[...s.mesh.y]);
        const left=Math.floor(Math.min(...xs)),bottom=Math.floor(Math.min(...ys));
        const w=Math.ceil(Math.max(...xs))-left+1,h=Math.ceil(Math.max(...ys))-bottom+1;
        const grid={left,bottom,w,h,depth:new Float32Array(w*h),mask:new Uint8Array(w*h),nearest:true};
        const cells=layout?[]:null;
        for(const s of surfaces)raster(s.mesh,grid,grid.mask,layout?(u,v,i)=>{
          const y=Math.floor((1-v)*10*(roundTach?1:2));
          cells[i]=layout.get(s.name)[Math.floor(u*cols)+cols*y];
          return s.paint(u,v)|128;
        }:s.paint);
        const wheel=blockers(ck.wheel,eye,grid,lens),hands=blockers(arm.group,eye,grid,lens);
        const hidden=i=>wheel[i]||hands[i]||Math.abs(i%w+left)>=width*sample/2||
          Math.abs(Math.floor(i/w)+bottom)>=height*sample/2;
        if(cells)cells.forEach((cell,i)=>{if(cell){cell.total++;cell.visible+=!hidden(i)}});
        for(const r of rows) {
          let n=0,lost=0;
          for(let i=0;i<grid.mask.length;i++)if(grid.mask[i]&r.bit){
            n++;
            if(hidden(i))lost++;
          }
          assert(n>0,car+' empty '+r.name);
          r.total+=n;r.lost+=lost;r.worst=Math.max(r.worst,lost/n);
        }
      }
    }
    arm.dispose();
    assert.equal(rows.find(r=>r.name==='digits').lost,0,car+' '+quality+' speed or gear hidden in turn');
    const out={};
    for(const r of rows)out[r.name]={px:r.total/sample**2,hidden:r.lost/sample**2,
      pct:+(100*r.lost/r.total).toFixed(2),worst:+(100*r.worst).toFixed(2)};
    console.log('TURNS',car,quality,maxX.toFixed(3),lock.toFixed(3),JSON.stringify(out));
    if (car==='oc-hyper' && !process.argv.some(a=>a.startsWith('--base='))) {
      for(const r of rows.filter(r=>r.name==='left'||r.name==='right'))
        assert(r.worst<.40,quality+' '+r.name+' hidden in turn: '+r.worst);
    }
    if(layout)for(const [name,cells] of layout) {
      console.log(name);
      for(let y=0;y<10;y++)console.log(cells.slice(y*cols,(y+1)*cols).map(({total,visible})=>
        total?'.123456789X'[Math.round(10*visible/total)]:' ').join(''));
    }
    assert(maxX>.012 && lock>.5,'turn did not load the car');
  }
  console.log('PASS',frames,'sampled turning views');
}
