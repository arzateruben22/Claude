import re
p='src/ui/App.tsx'; s=open(p).read()
i=s.index("// the header's settings gear"); j=s.index("\n}\n",i)+3; print(s[i:j]); s=s[:i]+s[j:]
i=s.index("  const wideMenu = useMedia"); j=s.index("\n",i)+1; s=s[:i]+s[j:]
i=s.index("  // the garage and Bests cover the whole menu on a phone: the scene"); j=s.index("\n",i)+1; s=s[:i]+s[j:]
i=s.index("const [, setPrefersLight]") if "const [, setPrefersLight]" in s else s.index("  const [prefersLight"); 
j=s.index("  const theme = 'dark'"); print(s[i-200:j]); s=s[:i]+s[j:]
open(p,'w').write(s)
p='src/main.tsx'; s=open(p).read()
s=s.replace("import { IOS_APP, routeExternalLinks }","// the neon menu (2026-12-22, look B): the kit, then the skin over every older page\nimport './ui/menu/kit.css';\nimport './ui/menu/skin.css';\nimport { IOS_APP, routeExternalLinks }"); open(p,'w').write(s)
