import subprocess,re
d=subprocess.run(['git','diff','-U2','--relative','tests/regression.mjs'],capture_output=True,text=True).stdout
head,*h=re.split(r'(?m)^(?=@@ )',d)
mine=[x for x in h if 'Neon HUD' in x or 'k.conics' in x or 'dark glass' in x]
print(len(mine),'of',len(h))
p=subprocess.run(['git','apply','--cached','--recount','--relative' if 0 else '--directory=top-speed-ultra','-'],input=head+''.join(mine),text=True,capture_output=True,cwd=subprocess.run(['git','rev-parse','--show-toplevel'],capture_output=True,text=True).stdout.strip()); print(p.stderr)
