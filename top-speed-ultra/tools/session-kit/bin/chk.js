const fs=require('fs');const AF=Object.getPrototypeOf(async function(){}).constructor;
for(const f of process.argv.slice(2)){try{new AF('agent','pipeline','parallel','phase','log','args','budget','workflow',fs.readFileSync(f,'utf8').replace('export const meta','const meta'));console.log('ok',f.split('/').pop())}catch(e){console.log('SYNTAX',f.split('/').pop(),e.message)}}
