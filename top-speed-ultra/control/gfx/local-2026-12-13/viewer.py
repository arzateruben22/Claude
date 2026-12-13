"""Make a local, offline A/B review from the original browser PNGs."""
from pathlib import Path
import base64, json
root=Path('tests/out/local')
crew=Path(__file__).parent
choices=[
 ('cantina-day','Vega & Vinnie’s','South Claudina Way · day'),
 ('cantina-night','Cantina lights','South Claudina Way · night'),
 ('claudina-day','Claudina approach','South Claudina Way · looking south'),
 ('harbor-day','Harbor Boulevard','Resort district · northbound'),
 ('harbor-night','Harbor after dark','Resort district · northbound'),
 ('resort-day','Disney Way','Resort district · westbound · unsigned in game'),
 ('resort-night','Disney Way lights','Resort district · westbound · unsigned in game'),
 ('harbor-phone-day','Harbor on a phone','Portrait · 375 × 812 CSS pixels'),
 ('gallery-katella-day','West Katella','Resort corridor · westbound'),
 ('platinum-day','Platinum Triangle','East Gene Autry Way · toward State College'),
 ('gallery-stadium-day','Stadium district','East Orangewood Avenue · toward the stadium'),
 ('ballpark-night','Stadium lights','South Dupont Drive · northeast'),
 ('lot-day','Lot 57','Arrival aisle · day'),
 ('lot-night','Lot 57','Arrival aisle · night'),
 ('gallery-yard-day','Taproom & yard','East Orangewood Avenue · looking south'),
 ('lincoln-day','Downtown','East Lincoln Avenue · westbound'),
 ('freeway','Freeway trees','Retro Low on I-5 South · Ultra on CA-133 North')
]
def load(folder,mode,k):
    p=root/('final' if folder=='after' else folder)/f'{mode}-{k}.png'
    if k=='freeway':
        p=crew/folder/('15-retro-i5s.png' if mode=='retro' else '16-ultra-ca133n.png')
    return 'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()
data=[dict(title=name,note=note,**{mode:[load(folder,mode,key) for folder in ['before','after']] for mode in ['retro','ultra']}) for key,name,note in choices]
page="""<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>OC Ultra · Anaheim graphics review</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0c1015;color:#fafafa;font:16px/1.45 system-ui,sans-serif}
main{max-width:1100px;margin:auto;padding:max(22px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
header,.bar,.group,footer{display:flex;align-items:center;justify-content:space-between;gap:8px}
header{border-bottom:1px solid #33424b;padding-bottom:14px}
strong{font-weight:950;font-style:italic;letter-spacing:-1px;font-size:21px}strong span{color:#78efcf}
small,footer,p{color:#c5cfd8;font-size:14px}small{letter-spacing:.08em;text-transform:uppercase;font-size:11px;font-weight:700}
h1{margin:20px 0 0;font-size:clamp(24px,5vw,36px);line-height:1.15;letter-spacing:-.03em}
p{margin:6px 0 16px}.bar{flex-wrap:wrap;margin-bottom:12px}
button,select{height:44px;color:inherit;background:#1c2730;border:1px solid #455663;border-radius:9px;font:600 15px system-ui;padding:0 14px;min-width:44px;cursor:pointer}
button[aria-pressed=true]{background:#78efcf;color:#10212a;border-color:#78efcf}
:focus-visible{outline:3px solid #ffcb75;outline-offset:2px}
#scene{flex:1 1 275px;max-width:100%;min-width:0}
#pair{margin:auto;position:relative;isolation:isolate;overflow:hidden;background:#11161b;border-radius:10px;max-height:67vh}
img{display:block;width:100%;height:100%;object-fit:contain}
#old{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--reveal)) 0 0)}
#divider{position:absolute;top:0;bottom:0;left:var(--reveal);width:2px;transform:translateX(-50%);background:#fff;box-shadow:0 0 5px #000}
#divider:before{content:"‹  ›";font:bold 21px system-ui;display:grid;place-items:center;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:40px;height:40px;border-radius:100%;background:#101923dc;border:1px solid #fff;color:white}
input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:ew-resize;touch-action:pan-y}
#pair:focus-within{outline:3px solid #ffcb75}
footer{margin:10px auto 14px;flex-wrap:wrap}.group{gap:5px}
@media(max-width:540px){.bar>.group{width:100%}.bar>.group button{flex:1}footer{justify-content:center}button{padding:0 10px}.group button{font-size:14px}}
</style><main>
<header><strong>OC <span>ULTRA</span></strong><small>Graphics review · 13 Dec 2026</small></header>
<h1 id=title></h1><p id=note></p>
<div class=bar><select id=scene aria-label="Camera position"></select><div class=group><button id=retro>Retro Low</button><button id=ultra>Ultra</button></div></div>
<div id=pair><img id=fresh alt="Revised game view"><img id=old alt="Original game view"><div id=divider></div><input id=handle type=range min=0 max=100 value=50 aria-label="Original image percentage"></div>
<footer><div class=group><button id=prev aria-label="Previous view">←</button><button id=next aria-label="Next view">→</button></div><div class=group><button id=before>Original</button><button id=split>Split</button><button id=after>Revised</button></div></footer>
<p>Drag the divider to compare. The original is on the left. Select a view to see it at full width.</p>
<p>Matched in-game captures from headless Chromium with SwiftShader. The city uses the same camera positions in both styles. The freeway views use two different routes. Clouds may move between captures. These images measure appearance only.</p>
</main>
<script>
const views=DATA, el=id=>document.getElementById(id);
const scene=el('scene'),range=el('handle'),pair=el('pair');
let style='ultra';
views.forEach((v,i)=>scene.add(new Option(String(i+1).padStart(2,'0')+'   '+v.title,i)));
function reveal(n){
 range.value=n;pair.style.setProperty('--reveal',n+'%');el('divider').hidden=+n===100||+n===0;
 for (const [id,value] of [['before',100],['split',50],['after',0]]) el(id).setAttribute('aria-pressed',+n===value);
}
function change(){
 const v=views[scene.selectedIndex];
 for(const id of ['retro','ultra'])el(id).setAttribute('aria-pressed',id===style);
 el('title').textContent=v.title;el('note').textContent=v.note;
 el('fresh').onload=()=>{const ratio=el('fresh').naturalWidth/el('fresh').naturalHeight;pair.style.aspectRatio=ratio;pair.style.width='min(100%,'+(67*ratio)+'vh)'};
 el('fresh').src=v[style][1];el('old').src=v[style][0];reveal(+range.value);
}
for(const id of ['retro','ultra'])el(id).onclick=()=>{style=id;change()};
for(const [id,n] of [['before',100],['split',50],['after',0]])el(id).onclick=()=>reveal(n);
for(const [id,d] of [['prev',-1],['next',1]])el(id).onclick=()=>{scene.selectedIndex=(scene.selectedIndex+d+views.length)%views.length;change()};
range.oninput=()=>reveal(+range.value);scene.onchange=change;change();
</script></html>"""
out=root/'Anaheim-graphics-review.html'
out.write_text(page.replace('=DATA,','='+json.dumps(data,separators=(',',':'))+','))
print('Built',out,len(choices),'positions',out.stat().st_size,'bytes')
