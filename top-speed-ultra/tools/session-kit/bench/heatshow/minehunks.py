import re,subprocess,sys
r=subprocess.run(['git','diff','-U0','--relative','src/game/Game.ts'],capture_output=True,text=True).stdout
head,*h=re.split(r'(?m)^(?=@@ )',r)
mine=[x for x in h if not re.search('airShow|AirShow|airFrame|airAt',x)]
print(len(mine),'of',len(h),file=sys.stderr);sys.stdout.write(head+''.join(mine))
