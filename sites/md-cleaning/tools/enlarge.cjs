const tf=require('@tensorflow/tfjs');const wasm=require('@tensorflow/tfjs-backend-wasm');const fs=require('fs'),path=require('path');
const W=+process.argv[3],H=+process.argv[4];
class MultiplyBeta extends tf.layers.Layer{constructor(){super({});this.beta=0.2}call(i){return tf.mul(Array.isArray(i)?i[0]:i,this.beta)}static get className(){return 'MultiplyBeta'}}
class PixelShuffle4x extends tf.layers.Layer{constructor(){super({})}computeOutputShape(s){return [s[0],null,null,3]}call(i){return tf.depthToSpace(Array.isArray(i)?i[0]:i,4)}static get className(){return 'PixelShuffle4x'}}
tf.serialization.registerClass(MultiplyBeta);tf.serialization.registerClass(PixelShuffle4x);
(async()=>{wasm.setWasmPaths(path.join(__dirname,'node_modules/@tensorflow/tfjs-backend-wasm/dist/'));await tf.setBackend('wasm');await tf.ready();
const d='node_modules/@upscalerjs/esrgan-thick/models/x4/',j=JSON.parse(fs.readFileSync(d+'model.json'));const specs=j.weightsManifest.flatMap(m=>m.weights),data=Buffer.concat(j.weightsManifest.flatMap(m=>m.paths).map(p=>fs.readFileSync(d+p)));
const m=await tf.loadLayersModel({load:async()=>({modelTopology:j.modelTopology,weightSpecs:specs,weightData:data.buffer.slice(data.byteOffset,data.byteOffset+data.length)})});
const src=fs.readFileSync(process.argv[2]),out=Buffer.alloc(W*H*48);const S=96,P=12;const t0=Date.now();
const full=tf.tensor3d(new Uint8Array(src),[H,W,3]).toFloat().div(255);
for(let y=0;y<H;y+=S)for(let x=0;x<W;x+=S){const x0=Math.max(0,x-P),y0=Math.max(0,y-P),x1=Math.min(W,x+S+P),y1=Math.min(H,y+S+P);const r=tf.tidy(()=>m.predict(full.slice([y0,x0,0],[y1-y0,x1-x0,3]).expandDims(0)).squeeze(0).mul(255).clipByValue(0,255).round());const a=await r.data();r.dispose();const w=(x1-x0)*4;
for(let yy=y*4;yy<Math.min(H,y+S)*4;yy++)for(let xx=x*4;xx<Math.min(W,x+S)*4;xx++){const q=((yy-y0*4)*w+(xx-x0*4))*3,o=(yy*W*4+xx)*3;out[o]=a[q];out[o+1]=a[q+1];out[o+2]=a[q+2]}console.log(x,y,((Date.now()-t0)/1000).toFixed(0)+'s')}
fs.writeFileSync(process.argv[5],out);console.log('done')})()
