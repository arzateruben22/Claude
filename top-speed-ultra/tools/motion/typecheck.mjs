// Supplement the game's tsconfig.game.json, which excludes src/onfoot.
// From top-speed-ultra at a committed revision, run
// node tools/motion/typecheck.mjs [original-revision]
import ts from 'typescript';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
const before=process.argv[2]??'55addddc679ca500d1060b7f3c93c81a285117d2';
if(!/^[0-9a-f]{7,40}$/i.test(before))throw Error('Expected an original commit');
const files=execFileSync('git',['diff','--relative','--diff-filter=AM','--name-only',before,'--','src/onfoot'],{encoding:'utf8'})
  .split('\n').filter(file=>file.endsWith('.ts'));
files.push('tools/motion/studio/studio.ts','tools/motion/studio/touch.ts');
const config=ts.getParsedCommandLineOfConfigFile(resolve('tsconfig.json'),{},ts.sys);
const roots=[...files,...config.fileNames.filter(file=>file.endsWith('.d.ts'))];
const program=ts.createProgram(roots,config.options);
const diagnostics=[...config.errors,...program.getOptionsDiagnostics(),...program.getGlobalDiagnostics()];
for(const file of files){
  const source=program.getSourceFile(file);
  if(!source)throw Error(file);
  console.log('check',file);
  diagnostics.push(...program.getSyntacticDiagnostics(source),...program.getSemanticDiagnostics(source));
}
if(diagnostics.length)console.error(ts.formatDiagnostics(diagnostics,{getCanonicalFileName:f=>f,getCurrentDirectory:()=>process.cwd(),getNewLine:()=>'\n'}));
console.log('diagnostics',diagnostics.length);
if(diagnostics.length)process.exitCode=1;
