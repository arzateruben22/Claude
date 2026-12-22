import { bundleNode } from './bundle-node.mjs'; import { execFileSync } from 'node:child_process';
const here = '/tmp/claude-0/s/578810119474/scratchpad/luna/bench/', SRC = '/home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src';
await bundleNode(here + 'paint.ts', here + 'paint.cjs', SRC); console.log(execFileSync('node', [here + 'paint.cjs', here]).toString());
execFileSync('python3', ['-c', `
from PIL import Image
h='${here}'
p=Image.frombytes('RGBA',(1024,512),open(h+'page.raw','rb').read()).convert('RGB'); p.save(h+'page.png')
t=Image.frombytes('RGBA',(256,256),open(h+'tile.raw','rb').read()); r,g,b,a=t.split(); o=Image.new('L',(1024,512))
[o.paste(c.resize((512,512)) if 0 else c,(i%4*256,0)) for i,c in enumerate([r,g,b,a])]; o.paste(r,(0,256)); o.paste(r,(256,256)); o.paste(g,(512,256)); o.paste(g,(768,256)); o.save(h+'tile.png')
`]);
