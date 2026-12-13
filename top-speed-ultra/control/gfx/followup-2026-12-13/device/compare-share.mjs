import { build } from 'esbuild';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const fixture = readFileSync('ios-app/assets/icon-1024.png');
const file = new File([fixture],'oc-ultra-photo.png',{type:'image/png'});
for (const before of [true,false]){
  const contents=before ? execFileSync('git',['show','2fdea01:top-speed-ultra/src/ui/runCard.ts'],{encoding:'utf8'}) : readFileSync('src/ui/runCard.ts','utf8');
  const b = await build({
    stdin:{contents,resolveDir:process.cwd()+'/src/ui',loader:'ts'},write:false,bundle:true,globalName:'cards',
    format:'iife',platform:'browser',jsx:'automatic',loader:{'.webp':'dataurl'},
    define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"',__IOS_APP__:'true'}
  });
  let sent=0,clicked=0;
  class FileReader {
    async readAsDataURL(file) {
      this.result = 'data:image/png;base64,'+Buffer.from(await file.arrayBuffer()).toString('base64');
      this.onload();
    }
  }
  const c={EventTarget,Event,URL,Blob,File,FileReader,TextEncoder,TextDecoder,Uint8Array,console,
    navigator:{canShare:()=>false},document:{createElement() {return {click(){clicked++},remove(){}}},body:{appendChild(){}}},setTimeout(){}};
  c.window=c;
  c.webkit={messageHandlers:{ocShare:{postMessage({kind,base64}){
    sent++;assert.equal(kind,'photo');assert(fixture.equals(Buffer.from(base64,'base64')));return Promise.resolve('shared');
  }}}};
  vm.createContext(c);
  vm.runInContext(b.outputFiles[0].text,c);
  const response=await c.cards.shareFile(file);
  console.log({before,response,sent,clicked,bytes:file.size});
  assert.deepEqual([response,sent,clicked],before?['saved',0,1]:['shared',1,0]);
}
