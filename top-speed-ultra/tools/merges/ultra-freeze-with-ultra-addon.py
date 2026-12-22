# The hand merge of claude/ultra-freeze-2026-12-21 and claude/ultra-addon-2026-12-21 (tried 2026-12-22 against 7c0839e68).
# After `git merge` stops, run it in top-speed-ultra/: it settles Game.ts, App.tsx and render/budget.ts, keeping both sides
# (PROJECT_OC_PROGRESS.md is settled by hand: keep both entries). It asserts how many conflicts it finds, so it fails
# loudly if either branch has moved. Then: tsc, npm run build, node tests/ultra-loss.mjs (its two "add-on" cases run).
import re
def blocks(f,res):
    s=open(f).read(); it=iter(res); n=0
    def one(m):
        nonlocal n; n+=1; r=next(it); a,b=m.group(1),m.group(2)
        return a if r=='ours' else b if r=='theirs' else r(a,b) if callable(r) else r
    s=re.sub(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n',one,s,flags=re.S); assert n==len(res),(f,n); open(f,'w').write(s)
def tail(b): return ''.join(b.splitlines(True)[1:])
LOST="""    this.ctxLost = true; this.losses++;
    this.dropStill();
    const answered = this.gfx === 'ok';                         // (lost again before the last one was read: its note stays)
    this.gfx = 'lost';
    if (!this.over && !this.onFoot) this.setPaused(true);       // (nothing moves while it is lost, so the rest need no pause)
"""
NOTE="""      const trying = tryRunning();
      if (this.dev.phone) markLean();
      this.lossNote = `${q.label} needed more graphics memory than this ${this.dev.phone ? 'phone' : 'device'} gave it, so ${trying ? 'your free Ultra try ends here and ' : ''}the game comes back on Retro Low.${trying || !ultraAllowed() ? ' Nothing was charged.' : ` You can pick Ultra again in Settings${this.dev.phone ? '; it will run a lighter version' : ''}.`}`;
"""
blocks('src/game/Game.ts',[
 lambda a,b:a+tail(b),
 'theirs',
 LOST, NOTE,
 lambda a,b:"    this.publish();\n"+b,
 lambda a,b:a+b,
])
blocks('src/game/render/budget.ts',['ours'])
blocks('src/ui/App.tsx',[lambda a,b:a+tail(b),lambda a,b:b+a,lambda a,b:b.replace(" setScreen('menu');","")])
s=open('src/ui/App.tsx').read()
# the add-on's own copy of the page-away listeners (ours also hears visibilitychange)
s,n=re.subn(r"  useEffect\(\(\) => \{\n    const go = \(\) => leaveGpuRisk\(true\), back = \(\) => leaveGpuRisk\(false\);\n.*?\n  \}, \[\]\);\n","",s,flags=re.S); assert n==1
open('src/ui/App.tsx','w').write(s)
