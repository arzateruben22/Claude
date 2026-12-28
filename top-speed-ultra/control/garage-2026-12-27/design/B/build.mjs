import { writeFileSync, existsSync } from 'node:fs';
import { page,bar,tabs,seg,deck,rank,stats,I,CARS } from './css.mjs';
const D='/tmp/claude-0/s/578810119474/scratchpad/sun/garage/designs/B/';
const chad=`<button class="cast"><img src="assets/chad.webp" alt=""><span><small>Character</small><b>Chad</b></span>${I.chev()}</button>`;
const foot=`<p class="foot">12,480 cash · 214.6 active miles · cars open by miles (the Tempesta from After Hours Cases), cash buys looks · nothing here costs real money</p>`;
const peeks=(l,r)=>`<div class="card r-${l[0]} ${l[1]?'':'blind'} pk" style="left:-355px"></div><div class="card r-${r?.[0]} ${r?.[1]?'':'blind'} pk" style="left:355px;${r?'':'display:none'}"></div>`;
const PK=`.track .pk{position:absolute;top:0;width:345px;height:560px}.track .pk::after{content:"";position:absolute;inset:8px;border-radius:14px;background:#080a13}.track .pk{filter:brightness(.62)}`;

// ---------------------------------------------------------------- 1. the Founder Edition
const F=`${PK}
.hero{position:relative;height:62px}
.hero .em{position:absolute;z-index:3;left:8px;top:-52px;width:116px;height:116px;border-radius:50%;background:radial-gradient(circle,#04050c 58%,rgba(4,5,12,.6) 66%,transparent 70%)}
.hero .em img{width:100%;height:100%;display:block}
.plate{position:absolute;left:132px;right:12px;top:10px;height:50px;border-radius:7px;background:url(assets/plate.jpg) center/100% 100%;box-shadow:0 1px 0 rgba(255,255,255,.25),0 6px 14px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.75),inset 0 -1px 0 rgba(0,0,0,.4),inset 0 0 0 3px transparent;padding:7px 0 0 14px;color:#121417;text-shadow:0 1px 0 rgba(255,255,255,.55)}
.plate::before{content:"";position:absolute;inset:3px;border-radius:5px;border:1px solid rgba(20,24,28,.45)}
.plate small{display:block;font:600 12px/1 var(--text)}
.plate b{display:block;margin-top:5px;font:700 19px/1 var(--title);letter-spacing:.03em;white-space:nowrap}
.tunes{display:flex;margin:0 14px;padding-top:14px;border-top:1px solid var(--hair)}
.tunes div{flex:1;position:relative}.tunes div+div{padding-left:20px;flex:1.12}
.tunes div+div::before{content:"";position:absolute;left:2px;top:2px;width:1px;height:36px;background:rgba(255,255,255,.2);transform:rotate(18deg)}
.tunes small{display:block;font:400 13px/1.2 var(--text);color:var(--ink3)}
.tunes b{display:block;margin:2px 0 2px;font:700 17px/1.15 var(--title);color:#fff}
.tunes span{display:block;font:400 13px/1.3 var(--text);color:var(--ink2)}
/* the back of the card: seven facts, each one shown */
.only{display:flex;align-items:center;gap:12px;margin:26px 14px 12px}
.only h3{font:700 22px/1.1 var(--title);color:#fff}.only i{flex:1;height:2px;background:var(--metal);background-size:345px 300px}
.shot{position:relative;overflow:hidden;background:#04050c}
.cap{padding:11px 14px 0}
.cap b{display:block;font:600 17px/1.2 var(--title);color:#fff}
.cap p{margin-top:3px;font:400 13px/1.38 var(--text);color:var(--ink2)}
.cap a{color:var(--tint);font-weight:600;white-space:nowrap}
.fire{height:150px}
.fire div{position:absolute;top:0;bottom:0;width:140px;background-size:cover;background-position:50% 60%}
.fire div:nth-child(1){left:-9px;clip-path:polygon(0 0,100% 0,calc(100% - 28px) 100%,0 100%)}
.fire div:nth-child(2){left:105px;width:138px;clip-path:polygon(28px 0,100% 0,calc(100% - 28px) 100%,0 100%)}
.fire div:nth-child(3){left:217px;width:122px;clip-path:polygon(28px 0,100% 0,100% 100%,0 100%)}
.fire span{position:absolute;top:10px;font:700 17px/1 var(--title);color:#fff;text-shadow:0 1px 6px #000}
.fire span em{font:600 12px/1 var(--text);margin-left:3px}
.two{display:flex;margin-top:18px}
.two>div{flex:1;min-width:0}
.pair{position:relative;height:116px;margin-top:16px;background:#04050c;overflow:hidden}
.pair>div{position:absolute;top:0;bottom:0;background-repeat:no-repeat}
.pair>div:nth-child(1){left:0;width:180px;clip-path:polygon(0 0,100% 0,calc(100% - 26px) 100%,0 100%)}
.pair>div:nth-child(2){right:0;width:172px;clip-path:polygon(26px 0,100% 0,100% 100%,0 100%)}
.caps{display:flex}.caps .cap{flex:1;padding-right:6px}.caps .cap+.cap{padding-left:6px;padding-right:12px}
.wake{height:118px;margin-top:16px}
.wake div{position:absolute;top:0;bottom:0;width:104px;background-repeat:no-repeat}
.wake .pill{right:8px;bottom:4px}
.made{display:flex;align-items:center;gap:14px;margin:20px 14px 0;padding:14px 0 16px;border-top:1px solid var(--hair)}
.made b{font:700 64px/.8 var(--title);letter-spacing:-.03em;background:var(--metal);background-size:345px 300px;-webkit-background-clip:text;background-clip:text;color:transparent}
.made p{font:600 17px/1.25 var(--title);color:#fff}.made p span{display:block;margin-top:2px;font:400 13px/1.3 var(--text);color:var(--ink2)}
`;
const wake=existsSync(D+'assets/wake-0.jpg');
const founder=`<div class="scroll"><div style="height:2px"></div>${seg(0)}${deck('hyper','hyper')}
<div class="track">${peeks(['epic',1],null)}
<article class="card r-ultra">${rank('ultra')}<div class="in">
 <div class="art"><img class="car" src="assets/hyper.jpg" alt=""><div class="nm"><h2>OC Hypercar</h2><p>Founder Edition</p></div><button class="pill"><span>${I.replay()}Replay reveal</span></button></div>
 <div class="rule"></div>
 <div class="hero"><div class="em"><img src="assets/emblem.png" alt="Your 1 of 1 emblem"></div><div class="plate"><small>Founder Edition</small><b>No. 0000 · TEST</b></div></div>
 <div style="height:16px"></div>
 ${stats([['3,220','hp'],['1.6','0–60 s'],['402','top mph'],['1,690','kg']])}
 <div style="height:12px"></div>
 <div class="act"><span class="drv-l"><span class="tick">${I.check(15)}</span>Driving it</span><button class="btn line">Paint &amp; Wheels</button></div>
 <div style="height:12px"></div>
 <div class="tunes"><div><small>Free Drive</small><b>Unleashed</b><span>AWD, fan downforce</span></div><div><small>Pursuit</small><b>Race tune</b><span>At the Tempesta’s level</span></div></div>

 <div class="only"><h3>Only on this car</h3><i></i></div>
 <div class="shot fire"><div style="background-image:url(assets/fire-155.jpg)"></div><div style="background-image:url(assets/fire-200.jpg)"></div><div style="background-image:url(assets/fire-260.jpg)"></div><span style="left:14px">155</span><span style="left:140px">200</span><span style="left:252px">260<em>mph</em></span></div>
 <div class="cap"><b>Past 150 mph it runs on fire</b><p>Hotter the faster you go. <a>Settings, Graphics ›</a></p></div>
 <div class="shot wake">${[0,1,2,3].map(i=>`<div class="w${i}"></div>`).join('')}<button class="pill"><span>${I.play(14)}Play</span></button></div>
 <div class="cap"><b>Founder Ice lights</b><p>They wake in a sweep when you choose it and on the start line</p></div>
 <div class="pair"><div class="whl"></div><div class="sill"><span></span></div></div>
 <div class="caps"><div class="cap"><b>1 of 1 emblem</b><p>On the wheel, grown from your number: no two are the same</p></div><div class="cap"><b>Your number</b><p>On the sill and console. Only the store’s server gives a real one</p></div></div>
 <div class="pair last"><div class="silver"></div><div class="n333"><b>333</b></div></div>
 <div class="caps"><div class="cap"><b>Glacier Silver</b><p>A paint no other car can wear</p></div><div class="cap"><b>Ever made</b><p>Numbered 1 to 333 in the Store</p></div></div>
 <div style="height:18px"></div>
</div></article></div>
${chad}${foot}<div style="height:14px"></div></div>`;
const FX=`
.whl{background:url(assets/wheel-emblem.jpg) 50% 46%/204px auto}
.n333{background:#080a13}.n333 b{position:absolute;left:34px;top:26px;font:700 70px/.9 var(--title);letter-spacing:-.03em;background:var(--metal);background-size:300px 300px;background-position:-40px 0;-webkit-background-clip:text;background-clip:text;color:transparent}
.silver{background-image:url(assets/hyper.jpg);background-size:1000px auto;background-position:-395px -238px}
.ice{background-image:url(assets/hyper.jpg);background-size:1150px auto;background-position:-160px -240px}
.sill{background:linear-gradient(180deg,#0b0d12 0,#14171e 46%,#05060a 47%,#0a0c12 100%)}
.sill span{position:absolute;left:-90px;right:0;top:28px;height:62px;background:url(assets/plaque.png) right 10px center/auto 100% no-repeat;transform:rotate(-2deg)}
${[0,1,2,3].map(i=>`.w${i}{left:${-8+i*82}px;width:110px;clip-path:polygon(26px 0,100% 0,calc(100% - 26px) 100%,0 100%);background-image:url(assets/${wake?`wake-${[0,1,2,5][i]}`:'hyper'}.jpg);background-size:760px auto;background-position:${-(82-8+i*82)}px -185px}`).join('\n')}
`;
const minib=`<div class="mini"><img src="assets/rank-ultra.png" alt="Ultra"><p><b>OC Hypercar</b><span>Driving it</span></p></div>`;
writeFileSync(D+'1-founder.html',page('Garage · OC Hypercar Founder Edition',F+FX,bar()+founder+tabs()));
writeFileSync(D+'1-founder-scrolled.html',page('Garage · OC Hypercar Founder Edition, scrolled',F+FX,bar({title:'',mini:minib})+founder+tabs()+'<script>document.querySelector(".scroll").scrollTop=1e5</script>','scrolled'));
export { D,PK,chad,foot,peeks };

// ---------------------------------------------------------------- 2. the OC Vespera
const V=`${PK}
.why span{display:flex;align-items:center;gap:5px;color:var(--good);font-weight:600}
.why{display:flex;justify-content:space-between;margin:0 14px;font:500 13px/1.3 var(--text);color:var(--ink2)}
.need{display:flex;align-items:center;gap:0;margin:0 14px}
.need h3{font:700 17px/1.2 var(--title);color:#fff}
.slots{display:flex;align-items:stretch;margin:9px 14px 0;gap:22px;position:relative}
.slots::after{content:"+";position:absolute;left:50%;top:50%;transform:translate(-50%,-54%);font:600 22px/1 var(--title);color:var(--ink3)}
.slot{position:relative;flex:1 1 0;min-width:0;height:76px;padding:3px;border-radius:12px;background:var(--cut),var(--metal);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--edge) 62%,transparent)}
.slot>span{position:relative;display:flex;height:100%;border-radius:9px;overflow:hidden;background:#080a13}
.slot .pic{flex:none;width:54px;background-size:cover;background-position:50% 50%}
.slot .tx{padding:9px 4px 0 9px;min-width:0}
.slot b{display:block;font:600 15px/1.15 var(--text);color:#fff;white-space:nowrap}
.slot small{display:flex;align-items:center;gap:4px;margin-top:5px;font:500 13px/1.2 var(--text);color:var(--ink3);white-space:nowrap}
.slot small.y{color:var(--good)}
.slot .bd{position:absolute;z-index:2;right:-7px;top:-9px;width:28px;height:28px;filter:drop-shadow(0 1px 2px #000)}
.wear{margin:0 14px}
.wear p{display:flex;justify-content:space-between;font:600 15px/1.2 var(--text);color:#fff}
.wear p span{display:flex;align-items:center;gap:5px;color:var(--c);font-size:13px}
.wear .sw{display:flex;gap:8px;margin-top:9px}
.wear button{position:relative;flex:1;height:78px;border-radius:12px;overflow:hidden;background:#04050c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}
.wear button i{position:absolute;inset:0 0 22px;background-size:118% auto;background-position:46% 46%;filter:brightness(.6)}
.wear button em{position:absolute;left:10px;right:8px;bottom:7px;font:600 13px/1.1 var(--text);font-style:normal;color:var(--ink2)}
.wear button em u{float:right;text-decoration:none;color:var(--tint)}
.wear button.on{box-shadow:0 0 0 2px var(--c)}.wear button.on i{filter:none}.wear button.on em{color:#fff}
.wear button .tick{position:absolute;right:7px;bottom:5px;width:20px;height:20px;background:#04202a}
.only{display:flex;align-items:center;gap:12px;margin:34px 14px 12px}
.only h3{font:700 22px/1.1 var(--title);color:#fff}.only i{flex:1;height:2px;background:var(--metal);background-size:345px 300px}
.shot{position:relative;overflow:hidden;background:#04050c}
.cap{padding:11px 14px 0}.cap b{display:block;font:600 17px/1.2 var(--title);color:#fff}.cap p{margin-top:3px;font:400 13px/1.38 var(--text);color:var(--ink2)}
.tri{height:120px}.tri div{position:absolute;top:0;bottom:0;background-repeat:no-repeat;background-image:url(assets/vespera.jpg)}
.tri div:nth-child(1){left:0;width:122px;clip-path:polygon(0 0,100% 0,calc(100% - 24px) 100%,0 100%);background-size:900px auto;background-position:-560px -205px}
.tri div:nth-child(2){left:102px;width:130px;clip-path:polygon(24px 0,100% 0,calc(100% - 24px) 100%,0 100%);background-size:1150px auto;background-position:-548px -290px}
.tri div:nth-child(3){left:212px;width:117px;clip-path:polygon(24px 0,100% 0,100% 100%,0 100%);background-size:1250px auto;background-position:-628px -188px}
.tcap{display:flex;padding:10px 12px 0 14px;gap:10px}.slot small{font-size:13px}.tcap b{flex:1;font:600 15px/1.2 var(--title);color:#fff}
`;
const minv=(s)=>`<div class="mini"><img src="assets/rank-ultra.png" alt="Ultra"><p><b>OC Vespera</b><span>${s}</span></p></div>`;
const slot=(r,have,pic,n)=>`<button class="slot r-${r} ${have?'':'blind'}"><span><i class="pic" style="background-image:url(assets/${pic})"></i><span class="tx"><b>${n}</b><small class="${have?'y':''}">${have?I.check(13)+'Yours':'To collect'}</small></span></span><img class="bd" src="assets/rank-${r}.png" alt="${r}"></button>`;
const own=(o)=>`<div class="scroll"><div style="height:2px"></div>${seg(0)}${deck('vespera','hyper',{vespera:o})}
<div class="track">${peeks(['epic',1],['epic',1])}
<article class="card r-ultra ${o?'':'blind'}">${rank('ultra',!o)}<div class="in">
 <div class="art"><img class="car" src="assets/vespera.jpg" alt=""><div class="nm"><h2>OC Vespera</h2><p class="q">A body for the Tempesta</p></div><button class="pill"><span>${I.doors()}Open doors</span></button></div>
 <div class="rule"></div>
 <div style="height:11px"></div>
 <p class="why">Drives like the Tempesta<span>${I.check(13)}${o?'Yours':'Tempesta owned'}</span></p><div style="height:9px"></div>
 ${stats([['1,360','hp'],['2.4','0–60 s'],['286','top mph'],['1,410','kg']])}
 <div style="height:13px"></div>
 ${o?`<div class="wear"><p>Your Tempesta wears<span>${I.check(14)}Equipped</span></p><div class="sw"><button><i style="background-image:url(assets/car-corsa.jpg)"></i><em>Its own body</em></button><button class="on"><i style="background-image:url(assets/car-vespera.jpg)"></i><em>OC Vespera</em><span class="tick">${I.check(13)}</span></button></div></div>
 <div style="height:12px"></div>
 <div class="act"><span class="drv-l" style="font-weight:500;color:var(--ink2);font-size:13px">You’re driving the<br>OC Hypercar</span><button class="btn fill" style="width:164px">Drive</button></div>`
 :`<div class="need"><h3>Collect both to unlock it</h3></div><div class="slots">${slot('ultra',0,'panel-aurora.png','Aurora')}${slot('ultra',0,'black-crown.webp','Black<br>Crown')}</div>
 <div style="height:12px"></div><div class="act"><button class="btn fill" style="flex:1">Find them in Rewards</button></div>`}
 <div class="only"><h3>Its own look</h3><i></i></div>
 <div class="shot tri"><div></div><div></div><div></div></div>
 <div class="tcap"><b>Black<br>cherry</b><b style="padding-left:6px">Champagne<br>turbines</b><b style="padding-left:10px">Ivory<br>cabin</b></div>
 <div class="shot" style="height:170px;margin-top:18px"><img src="assets/vespera-doors.jpg" alt="" style="position:absolute;width:390px;left:-44px;top:-32px"></div>
 <div class="cap"><b>Butterfly doors</b><p>Looks only: it drives like the Tempesta</p></div>
 ${o?`<div class="only"><h3>Made from</h3><i></i></div><div class="slots">${slot('ultra',1,'panel-aurora.png','Aurora')}${slot('ultra',1,'black-crown.webp','Black<br>Crown')}</div>`:''}
 <div style="height:18px"></div>
</div></article></div>
${chad}${foot}<div style="height:14px"></div></div>`;
writeFileSync(D+'2a-vespera-not-owned.html',page('Garage · OC Vespera, not owned',V,bar()+own(0)+tabs()));
writeFileSync(D+'2c-vespera-owned-scrolled.html',page('Garage · OC Vespera, scrolled',V,bar({title:'',mini:minv('On your Tempesta')})+own(1)+tabs(),'scrolled'));
writeFileSync(D+'2b-vespera-owned.html',page('Garage · OC Vespera, owned',V,bar()+own(1)+tabs()));

// ---------------------------------------------------------------- 3. every colour in one tray
const PA=[['Glacier Silver','c8d3e8','ultra',1,'worn'],['Ice Blue','9cc8ff','common',1],['Platinum','e6e8ea','common',1],['Titanium','7d828a','common',1],['Midnight','111a33','common',1],['Obsidian','0e1116','common',1],['Marina Teal','1b8a8f','rare',1],['Diamond Amber','d98a1c','rare',0],['Vega Night','1f2f7a','rare',0],
 ['Obsidian satin','0B0C0F','epic',0,'','B4532A','satin'],['Glacier','F4F7FA','epic',0,'','2A86E8'],['Afterglow','3A1670','epic',0,'','D9BE8C'],['Evergreen','0A5C3C','epic',0,'','C6CACF'],['Solar Flare','C4561C','epic',0,'','0A0A0C'],['Aurora','aurora','ultra',0,'try']];
const P=`
.pin{position:sticky;top:0;z-index:5;padding:0 20px 0;background:#030308}
.pin .card{--w:353px;width:353px}
.pin .art{height:180px}.pin .art>img.car{height:206px;top:-4px}
.try{position:absolute;z-index:3;left:14px;bottom:10px;display:flex;align-items:center;gap:7px;height:30px;padding:0 12px 0 10px;border-radius:15px;background:rgba(4,20,26,.92);box-shadow:inset 0 0 0 1.500px var(--c);color:#fff;font:600 13px/1 var(--text)}
.try i{width:8px;height:8px;border-radius:50%;background:var(--c)}
.get{display:flex;align-items:center;gap:12px;padding:9px 10px 9px 14px}
.get p{flex:1;font:400 13px/1.35 var(--text);color:var(--ink2)}.get p b{display:flex;align-items:center;gap:6px;margin-bottom:2px;font:600 15px/1.2 var(--text);color:#fff}
.get p b svg{color:var(--rk)}
.get .btn{height:46px}
.ph{display:flex;align-items:center;justify-content:space-between;margin:0 20px;height:50px}.pin .ph{height:54px;padding-bottom:4px}
.ph h3{font:700 22px/1 var(--title);color:#fff}
.fl{display:flex;gap:2px;height:44px;align-items:center}
.fl button{height:34px;padding:0 11px;border-radius:17px;font:600 13px/34px var(--text);color:var(--ink2);white-space:nowrap}
.fl button span{color:var(--ink3);font-weight:500;margin-left:4px}
.fl button.on{background:rgba(255,255,255,.14);color:#fff}
.tray{display:grid;grid-template-columns:repeat(5,1fr);gap:10px 6px;margin:8px 20px 0}
.pc{position:relative;height:79px;padding:2.5px;border-radius:12px;background:var(--cut),var(--metal);background-size:auto,140px 200px;background-position:0 0,0 0}
.pc.r-common{padding:2.5px;background:var(--metal);background-size:300px 200px;background-position:-120px 0}
.pc.blind{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--edge) 70%,transparent)}
.pc>span{position:relative;display:block;height:100%;border-radius:9px;overflow:hidden;background:#080a13}
.pc .pt{position:absolute;inset:0 0 auto;height:43px;background-size:cover;background-blend-mode:normal,multiply;background-position:50% 30%}
.pc .nm2{position:absolute;left:0;right:0;top:43px;bottom:0;display:grid;place-items:center;text-align:center;font:600 12px/13px var(--text);color:#fff;letter-spacing:-.01em}
.pc .nm2 s{text-decoration:none;font-weight:500;color:var(--ink3)}
.pc .bd{position:absolute;z-index:2;right:-5px;top:-7px;width:26px;height:26px;filter:drop-shadow(0 1px 2px #000)}
.pc .lk{position:absolute;left:3px;top:25px;width:17px;height:17px;border-radius:50%;background:rgba(5,6,12,.86);color:#fff;display:grid;place-items:center}
.pc .cl{position:absolute;right:5px;top:35px;width:15px;height:5px;transform:skewX(-20deg);border-radius:1px;box-shadow:0 0 0 1px rgba(255,255,255,.55)}
.pc .wn{position:absolute;z-index:2;left:-4px;top:-4px;width:21px;height:21px;border-radius:50%;background:var(--c);color:#041018;display:grid;place-items:center;box-shadow:0 0 0 2px #030308}
.pc.try1::after{content:"";position:absolute;inset:-4px;border-radius:15px;border:2px solid var(--c)}
.wh{display:flex;gap:10px;margin:0 20px}
.wh button{flex:1;display:flex;align-items:center;gap:10px;height:72px;padding:0 10px;border-radius:14px;background:#0a0c17;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}
.wh button.on{box-shadow:0 0 0 2px var(--c)}
.wh svg{flex:none;width:48px;height:48px}.wh b{display:block;font:600 15px/1.15 var(--text);color:#fff}.wh small{display:block;margin-top:2px;font:400 12px/1.25 var(--text);color:var(--ink3)}
.tyre{fill:#050608;stroke:#2a2e38;stroke-width:1.500}.lip{fill:none;stroke:#c9d2de;stroke-width:1.200}.spoke{stroke:#d6dde8;fill:none;stroke-linecap:round}.hub{fill:#3a414d;stroke:#d6dde8}.disc{fill:#59616e}.slot2{fill:none;stroke:#0a0c12;stroke-width:2}
`;
const chip=([n,h,r,o,st,cal,fin])=>`<button class="pc r-${r} ${o?'':'blind'} ${st==='try'?'try1':''}" aria-label="${n}">${r==='common'?'':`<img class="bd" src="assets/rank-${r}.png" alt="${r}">`}${st==='worn'?`<i class="wn">${I.check(13)}</i>`:''}<span><i class="pt" style="background-image:${h==='aurora'?'url(assets/panel-aurora.png)':`url(assets/panel-${fin==='satin'?'satin':'s'}.png),url(assets/panel-d.png)`};background-color:#${h==='aurora'?'000':h}"></i>${o?'':`<i class="lk">${I.lock(11)}</i>`}${cal?`<i class="cl" style="background:#${cal}"></i>`:''}<b class="nm2">${n.replace(' satin','<br><s>Satin</s>').replace(' ','<br>')}</b></span></button>`;
const rim=(st)=>{const n=10;const pts=(a,r)=>(20+Math.sin(a)*r).toFixed(2)+' '+(20-Math.cos(a)*r).toFixed(2);const sp=st==='aero'?'':Array.from({length:n},(_,k)=>{const base=Math.floor(k/2)/(n/2)*Math.PI*2,s=k%2?1:-1;return `<path class="spoke" stroke-width="1.400" d="M${pts(base+s*.05,6)} L${pts(base+s*.17,15.5)}"/>`;}).join('');
 return `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.500" class="tyre"/><circle cx="20" cy="20" r="16" class="lip"/>${st==='aero'?'<circle cx="20" cy="20" r="15" class="disc"/>'+[0,1,2,3,4].map(k=>{const a=k/5*Math.PI*2+.3;return `<path class="slot2" d="M${pts(a,7)} Q${pts(a+.3,11)} ${pts(a+.55,13.5)}"/>`;}).join(''):''}${sp}<circle cx="20" cy="20" r="${st==='aero'?4:5}" class="hub"/></svg>`;};
const paint=`<div class="scroll"><div style="height:2px"></div>${seg(1)}<div style="height:9px"></div>
<div class="pin"><article class="card r-ultra blind">${rank('ultra',1)}<div class="in"><div class="art"><img class="car" src="assets/hyper-aurora.jpg" alt=""><div class="nm"><h2>Aurora</h2><p class="q">on the OC Hypercar</p></div><span class="try"><i></i>Trying it on</span></div><div class="rule"></div>
<div class="get"><p><b>${I.lock(16)}Not yours yet</b>In After Hours Cases,<br>or 1,500 gems</p><button class="btn fill">Get Aurora</button></div></div></article>
<div class="ph" style="margin:0"><h3>Paint</h3><div class="fl"><button class="on">All<span>15</span></button><button>Mine<span>7</span></button><button>Collection<span>6</span></button></div></div></div>
<div class="tray">${PA.map(chip).join('')}</div>
<p class="foot" style="margin-top:22px">Only a try: your car keeps Glacier Silver. Looks only.</p>
<div class="ph"><h3>Wheels</h3></div><div class="wh"><button class="on">${rim('multi')}<span><b>Split Five</b><small>Factory</small></span></button><button>${rim('aero')}<span><b>Aero Disc</b><small>Turbine slots</small></span></button></div>
<div style="height:20px"></div></div>`;
writeFileSync(D+'3-paint.html',page('Garage · Paint & Wheels, trying Aurora',P,bar()+paint+tabs()));

// ---------------------------------------------------------------- 4. what the badges mean: the four stocks, yours and not yet
const Y=`.sys{padding:0 20px;display:grid;grid-template-columns:1fr 1fr;gap:0 13px}
.sys .card{--w:170px;--b:6px;border-radius:17px;height:98px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}.sys .card.blind{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--edge) 62%,transparent)}
.sys .in{border-radius:11px;height:100%}.sys .tabr{height:31px;font-size:13px;padding:2px 11px 4px 19px;border-radius:0 17px 0 0;clip-path:polygon(12px 0,100% 0,100% 100%,0 100%)}.sys .tabr::before{clip-path:polygon(14px 0,100% 0,100% 100%,2.500px 100%);border-radius:0 17px 0 0}.sys .tabr.blind::before{clip-path:polygon(13px 0,100% 0,100% 100%,1.500px 100%);border-radius:0 16px 0 0}.sys .tabr img{width:25px;height:25px}
.sys .in img{position:absolute;left:50%;transform:translateX(-50%);height:91px;top:-4px}
.sys .in::after{content:"";position:absolute;inset:44% 0 0;background:linear-gradient(180deg,transparent,rgba(4,5,12,.92) 62%)}
.sys b.n{position:absolute;z-index:2;left:10px;bottom:20px;font:700 15px/1 var(--title);color:#fff}.sys .s{position:absolute;z-index:2;left:10px;bottom:6px;font:500 12px/1 var(--text);color:var(--ink2)}
.sys h4{margin:2px 0 8px;font:600 13px/1 var(--text);color:var(--ink3)}
.sys p{grid-column:1/3;margin:7px 0 12px;font:400 13px/1.3 var(--text);color:var(--ink2)}.sys p b{font-weight:600;color:var(--rk)}`;
const mini=(r,k,n,s,o)=>`<div class="card r-${r} ${o?'':'blind'}">${rank(r,!o)}<div class="in"><img src="assets/car-${k}.jpg" alt=""><b class="n">${n}</b><span class="s">${s}</span></div></div>`;
const rule=(r,t)=>`<p class="r-${r}"><b>${r[0].toUpperCase()+r.slice(1)}</b> ${t}</p>`;
writeFileSync(D+'4-system.html',page('What the badges mean',Y,bar({title:'',mini:`<button class="backb">${I.back()}Garage</button>`})+`<div class="scroll"><h2 style="margin:0 20px 10px;font:700 28px/1.1 var(--title);color:#fff">What the badges mean</h2><div class="sys"><h4>Yours: foiled</h4><h4>Not yet: engraved</h4>
${mini('common','brio','Folata','In your garage',1)}${mini('common','brio','Folata','Opens at 50 mi',0)}${rule('common','Comes with the car, or opens as you drive')}
${mini('rare','vela','Vela E','In your garage',1)}${mini('rare','vela','Vela E','Opens at 300 mi',0)}${rule('rare','Earned: with cash, at a venue, or by 300 miles')}
${mini('epic','corsa','Tempesta','In your garage',1)}${mini('epic','corsa','Tempesta','After Hours Cases',0)}${rule('epic','Packs, collections, and Epic case items')}
${mini('ultra','vespera','OC Vespera','On your Tempesta',1)}${mini('ultra','vespera','OC Vespera','Aurora + Black Crown',0)}${rule('ultra','Numbered, an Ultra case item, or made from two')}</div></div>`+tabs()));
