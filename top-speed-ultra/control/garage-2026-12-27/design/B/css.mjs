export const CSS = `
@font-face{font-family:"Chakra Petch";src:url(assets/chakra-petch-latin-500-normal.woff2);font-weight:500}
@font-face{font-family:"Chakra Petch";src:url(assets/chakra-petch-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:"Chakra Petch";src:url(assets/chakra-petch-latin-700-normal.woff2);font-weight:700}
@font-face{font-family:"Inter Variable";src:url(assets/inter-latin-wght-normal.woff2);font-weight:100 900}
:root{--ink:#fff;--ink2:rgba(255,255,255,.8);--ink3:#b3b6c4;--hair:rgba(255,255,255,.12);--c:#2fe6ff;--v:#8a63ff;--m:#ff3fd0;--tint:#6feaff;--good:#5dffc4;
 --neon:linear-gradient(90deg,#7af0ff 0%,#b6a6ff 52%,#ff93e4 100%);--title:"Chakra Petch","Inter Variable",sans-serif;--text:"Inter Variable",system-ui,sans-serif}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:#030308}
button{margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
p,h1,h2,h3,ul,dl,dd,dt{margin:0;padding:0;font:inherit;list-style:none}
b,strong{font-weight:inherit}
.app{position:fixed;inset:0;overflow:hidden;color:var(--ink2);font:400 15px/1.4 var(--text);-webkit-font-smoothing:antialiased;
 background:linear-gradient(rgba(255,255,255,.028) 1px,transparent 1px) 0 0/28px 28px,linear-gradient(90deg,rgba(255,255,255,.028) 1px,transparent 1px) 0 0/28px 28px,radial-gradient(72% 40% at 96% -6%,rgba(47,230,255,.22),transparent 70%),radial-gradient(84% 44% at -10% 106%,rgba(255,63,208,.22),transparent 70%),#030308}
.scroll{position:absolute;inset:56px 0 0;overflow:hidden auto;scrollbar-width:none;padding-bottom:98px;-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 106px),transparent calc(100% - 58px));mask-image:linear-gradient(180deg,#000 calc(100% - 106px),transparent calc(100% - 58px))}
.scroll::-webkit-scrollbar{display:none}

/* top bar: the page's name lives here, so it stays while you scroll */
.bar{position:absolute;z-index:6;top:0;left:0;right:0;height:56px;padding:0 20px;display:flex;align-items:center;gap:10px}
.app.scrolled .bar{background:rgba(3,3,8,.96);box-shadow:0 1px 0 var(--hair)}
.bar h1{font:700 28px/1 var(--title);color:#fff;letter-spacing:-.01em}
.bar .own{margin-left:4px;padding-left:12px;border-left:1px solid rgba(111,234,255,.5);font:600 12px/15px var(--text);color:var(--tint);white-space:nowrap}
.bar .sp{flex:1}
.bar .mini{display:flex;align-items:center;gap:9px;min-width:0}
.bar .mini img{width:30px;height:30px}
.bar .mini b{display:block;font:700 17px/1.15 var(--title);color:#fff;white-space:nowrap}
.bar .mini span{display:block;font:500 13px/1.25 var(--text);color:var(--ink3);white-space:nowrap}
.ic{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:#fff;background:rgba(12,14,24,.72);box-shadow:inset 0 0 0 1px rgba(255,255,255,.17)}
.who{flex:none;width:44px;height:44px;border-radius:50%;padding:3px;background:#05060e;box-shadow:0 0 0 2px var(--m)}
.who img{display:block;width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:50% 18%}
.backb{flex:none;display:flex;align-items:center;gap:8px;height:44px;margin-left:-6px;padding:0 6px;color:var(--tint);font:500 17px/1 var(--text)}

/* the bottom tabs, as they are */
.tabs{position:absolute;z-index:6;left:12px;right:12px;bottom:10px;height:64px;padding:4px 6px;display:flex;border-radius:20px;background:#080914;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),0 -1px 0 rgba(47,230,255,.35),0 18px 40px -12px rgba(0,0,0,.9)}
.tabs button{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:600 12px/1.2 var(--text);color:rgba(255,255,255,.7)}
.tabs button.on{color:#fff}.tabs button.on::after{content:"";position:absolute;bottom:1px;width:22px;height:3px;border-radius:2px;background:linear-gradient(90deg,#2fe6ff,#8a63ff 52%,#ff3fd0)}
.tabs .dot{position:absolute;top:4px;right:14px;width:8px;height:8px;border-radius:50%;background:var(--m)}

.seg{display:flex;height:44px;margin:0 20px;padding:3px;border-radius:12px;background:rgba(255,255,255,.055);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.seg button{flex:1;border-radius:9px;text-align:center;font:600 15px/38px var(--text);color:rgba(255,255,255,.78)}
.seg button.on{color:#fff;background:rgba(47,230,255,.15);box-shadow:inset 0 0 0 1px rgba(47,230,255,.7)}

/* ------------------------------------------------------------------ the stock: what the frame is made of says the rank.
   Its engraving counts it too: groups of one, two, three or four of the badge's own slashes */
.r-common{--p1:#8a99ab;--p2:#d9e3ee;--p3:#a3b2c3;--rk:#cad8e8;--edge:#93a7bd;--inkon:#0b0f16;--n:1;
 --metal:repeating-linear-gradient(118deg,#343c48 0,#566274 56px,#93a1b3 80px,#4d5969 100px,#323a46 180px,#667386 232px,#343c48 300px);
 --cut:repeating-linear-gradient(110deg,rgba(0,0,0,.30) 0 1px,rgba(255,255,255,.22) 1px 2px,transparent 2px 15px)}
.r-rare{--p1:#4f9cf2;--p2:#d8ecff;--p3:#6fb0f7;--rk:#79c4ff;--edge:#348cf7;--inkon:#03101f;
 --metal:repeating-linear-gradient(118deg,#123f85 0,#2a78d8 52px,#cfe8ff 76px,#3a89ea 94px,#15478f 160px,#103a7a 200px,#3f93f4 236px,#a9d3ff 250px,#2a74d0 266px,#123f85 316px);
 --cut:repeating-linear-gradient(110deg,rgba(0,10,40,.42) 0 1px,rgba(255,255,255,.34) 1px 2px,transparent 2px 5px,rgba(0,10,40,.42) 5px 6px,rgba(255,255,255,.34) 6px 7px,transparent 7px 19px)}
.r-epic{--p1:#b384ef;--p2:#f3e6ff;--p3:#c094f5;--rk:#d5acff;--edge:#b179ff;--inkon:#14041f;
 --metal:repeating-linear-gradient(118deg,#4b2388 0,#8a4fdc 44px,#eedaff 70px,#a56bf2 88px,#5a2b9e 150px,#432079 190px,#9a60e8 222px,#e3c8ff 242px,#7c45cc 262px,#4b2388 318px);
 --cut:repeating-linear-gradient(110deg,rgba(30,0,60,.42) 0 1px,rgba(255,255,255,.36) 1px 2px,transparent 2px 5px,rgba(30,0,60,.42) 5px 6px,rgba(255,255,255,.36) 6px 7px,transparent 7px 10px,rgba(30,0,60,.42) 10px 11px,rgba(255,255,255,.36) 11px 12px,transparent 12px 24px)}
.r-ultra{--p1:#6fdccb;--p2:#effffb;--p3:#b9a4f2;--rk:#85ffeb;--edge:#60e9d2;--inkon:#04181a;
 --metal:repeating-linear-gradient(118deg,#2f9c8f 0,#62d9c5 30px,#eafffa 50px,#8fe3ee 66px,#5a8fce 96px,#8a86df 116px,#d6b2fb 138px,#fdf0ff 150px,#a98ae6 168px,#4f86c4 198px,#55c9cf 226px,#dffff8 246px,#6fe2cd 262px,#2f9c8f 312px);
 --cut:repeating-linear-gradient(110deg,rgba(0,40,50,.40) 0 1px,rgba(255,255,255,.42) 1px 2px,transparent 2px 5px,rgba(0,40,50,.40) 5px 6px,rgba(255,255,255,.42) 6px 7px,transparent 7px 10px,rgba(0,40,50,.40) 10px 11px,rgba(255,255,255,.42) 11px 12px,transparent 12px 15px,rgba(0,40,50,.40) 15px 16px,rgba(255,255,255,.42) 16px 17px,transparent 17px 29px)}
.card{--w:345px;--b:8px;position:relative;border-radius:22px;padding:var(--b);background:var(--cut),var(--metal);background-size:var(--w) 2640px;background-position:right top;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),0 18px 40px rgba(0,0,0,.55)}
.in{position:relative;border-radius:14px;overflow:hidden;background:#080a13;box-shadow:0 0 0 1px rgba(0,0,0,.62)}
/* not yours yet: the same engraving, not yet foiled */
.blind{--metal:linear-gradient(#11141f,#11141f)}
.card.blind{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--edge) 62%,transparent),0 18px 40px rgba(0,0,0,.55)}
.r-ultra{--pm:#9fdcf3}
.r-ultra.blind{--cut:repeating-linear-gradient(110deg,rgba(96,233,210,.62) 0 1px,transparent 1px 5px,rgba(96,233,210,.62) 5px 6px,transparent 6px 10px,rgba(96,233,210,.62) 10px 11px,transparent 11px 15px,rgba(96,233,210,.62) 15px 16px,transparent 16px 29px)}
.r-epic.blind{--cut:repeating-linear-gradient(110deg,rgba(177,121,255,.66) 0 1px,transparent 1px 5px,rgba(177,121,255,.66) 5px 6px,transparent 6px 10px,rgba(177,121,255,.66) 10px 11px,transparent 11px 24px)}
.r-rare.blind{--cut:repeating-linear-gradient(110deg,rgba(52,140,247,.72) 0 1px,transparent 1px 5px,rgba(52,140,247,.72) 5px 6px,transparent 6px 19px)}
/* the rank's tab: the frame grows out of its corner to hold the badge */
.tabr{position:absolute;z-index:4;top:0;right:0;height:42px;padding:3px 13px 4px 24px;display:flex;align-items:center;gap:5px;border-radius:0 22px 0 0;background:#05060d;clip-path:polygon(16px 0,100% 0,100% 100%,0 100%);color:var(--inkon);font:700 17px/1 var(--title)}
.tabr::before{content:"";position:absolute;z-index:-1;inset:0 0 2px 0;border-radius:0 22px 0 0;clip-path:polygon(18.5px 0,100% 0,100% 100%,3px 100%);background:linear-gradient(110deg,var(--p1) 8%,var(--p2) 44%,var(--pm,var(--p1)) 62%,var(--p3) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.tabr img{width:34px;height:34px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}
.tabr.blind{background:color-mix(in srgb,var(--edge) 62%,transparent);color:var(--rk)}
.tabr.blind::before{inset:1px 1px 1px 0;border-radius:0 21px 0 0;clip-path:polygon(17.4px 0,100% 0,100% 100%,1.600px 100%);background:#11141f;box-shadow:none}

/* the deck: every car's card, small. The rank is its edge, the picture is the car, a tick is the one you drive */
.deck{display:flex;justify-content:space-between;margin:7px 20px 9px}
.deck button{position:relative;width:45px;height:44px;padding:0;border-radius:9px}
.deck .mc{position:absolute;inset:3px 0;padding:2px;border-radius:8px;background:var(--metal);background-size:90px 300px}
.deck .blind .mc,.deck .mc.blind{background:color-mix(in srgb,var(--edge) 55%,#11141f);}
.deck .mc i{display:block;height:100%;border-radius:6px;background:#04050c 46% 50%/auto 178%;filter:brightness(.72)}
.deck .mc.blind i{filter:brightness(.42) saturate(.6)}
.deck .on .mc{inset:0 -2px;padding:3px}.deck .on .mc i{filter:none}
.deck .drv{position:absolute;right:-3px;bottom:-1px;width:16px;height:16px;border-radius:50%;background:#030308;color:var(--c);display:grid;place-items:center}
.track{position:relative;display:flex;gap:10px;margin-left:24px;width:345px}
.track>.card{flex:0 0 345px}
.track .peek{position:absolute;top:0;height:100%;}

/* the picture */
.art{position:relative;height:200px;background:#04050c;overflow:hidden}
.art>img.car{position:absolute;left:50%;top:1px;height:218px;width:auto;transform:translateX(-50%)}
.art::before{content:"";position:absolute;z-index:1;inset:0 0 auto;height:96px;background:radial-gradient(75% 100% at 12% 0,rgba(4,5,12,.97) 45%,rgba(4,5,12,.6) 74%,transparent),linear-gradient(180deg,rgba(4,5,12,.7),transparent)}
.nm{position:absolute;z-index:2;left:14px;top:12px;right:104px}
.nm h2{font:700 28px/1 var(--title);color:#fff;letter-spacing:-.01em;white-space:nowrap}
.nm p{margin-top:5px;font:600 15px/1.2 var(--text);color:var(--rk)}
.nm p.q{font-weight:500;color:var(--ink2)}
.pill{position:absolute;z-index:3;right:10px;bottom:6px;height:44px;display:flex;align-items:center}
.pill span{display:flex;align-items:center;gap:7px;height:32px;padding:0 13px 0 11px;border-radius:16px;background:rgba(10,13,24,.9);box-shadow:inset 0 0 0 1px rgba(255,255,255,.22);font:600 13px/1 var(--text);color:#fff}
.rule{position:relative;z-index:1;height:2px;background:var(--metal);background-size:var(--w) 300px}
.blind .rule{background:color-mix(in srgb,var(--edge) 55%,transparent);height:1px}

.stats{display:flex;justify-content:space-between;padding:0 16px}
.stats div{position:relative}
.stats div+div::before{content:"";position:absolute;left:-12px;top:1px;width:1px;height:28px;background:rgba(255,255,255,.2);transform:rotate(18deg)}
.stats dd{font:700 28px/1 var(--title);color:#fff;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.stats dt{margin-top:5px;font:400 13px/1.2 var(--text);color:var(--ink3)}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;height:46px;padding:0 18px;border-radius:14px;font:600 17px/1 var(--title);color:#fff;white-space:nowrap}
.btn.fill{background:var(--neon);color:#07080f}
.btn.line{box-shadow:inset 0 0 0 1px rgba(255,255,255,.28);background:rgba(255,255,255,.05);font:600 15px/1 var(--text)}
.act{display:flex;align-items:center;gap:12px;padding:0 14px}
.drv-l{flex:1;display:flex;align-items:center;gap:9px;font:600 15px/1.25 var(--text);color:#fff}
.tick{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:rgba(47,230,255,.16);box-shadow:inset 0 0 0 1px rgba(47,230,255,.75);color:var(--c)}

.cast{display:flex;align-items:center;gap:14px;margin:14px 20px 0;height:74px;padding:0 16px 0 10px;width:353px;border-radius:16px;background:#0a0c17;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.cast img{width:48px;height:48px;border-radius:50%;object-fit:cover;object-position:50% 18%;box-shadow:0 0 0 2px #0a0c17,0 0 0 3.5px var(--c);margin:3px}
.cast small{display:block;font:400 13px/1.2 var(--text);color:var(--ink3)}.cast b{display:block;margin-top:3px;font:700 19px/1.1 var(--title);color:#fff}
.cast svg{margin-left:auto;color:var(--ink3)}
.foot{margin:14px 20px 0;font:400 13px/1.45 var(--text);color:var(--ink3)}
`;
const S=(d,w=24,sw=1.75,x='')=>`<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${x}>${d}</svg>`;
export const I={
 race:S('<path d="M6 21V4h12l-2.6 4.2L18 12.5H6"/>'),
 garage:`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="url(#nx-g)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><defs><linearGradient id="nx-g" gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="22" y2="20"><stop offset="0" stop-color="#2fe6ff"/><stop offset=".5" stop-color="#8a63ff"/><stop offset="1" stop-color="#ff3fd0"/></linearGradient></defs><path d="M3.5 20V9.6L12 4l8.5 5.6V20"/><path d="M7.5 20v-7.5h9V20M7.5 16h9"/></svg>`,
 driver:S('<circle cx="12" cy="8" r="4"/><path d="M4.8 20.5c.6-4 3.4-6 7.2-6s6.6 2 7.2 6"/>'),
 gem:S('<path d="M7 4.5h10l4 5L12 20 3 9.5z"/><path d="M3 9.5h18M8.5 9.5 12 20l3.500-10.500M7 4.500l1.500 5L12 4.500l3.500 5 1.500-5"/>'),
 more:S('<circle cx="5" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="19" cy="12" r=".9" fill="currentColor"/>'),
 sliders:S('<path d="M4 8h8M18 8h2M4 16h2M12 16h8"/><circle cx="15" cy="8" r="2.6"/><circle cx="9" cy="16" r="2.6"/>'),
 check:(w=14)=>S('<path d="m5 12.500 4.600 4.500L19 7.500"/>',w,2.6),
 chev:(w=20)=>S('<path d="m9 5 7 7-7 7"/>',w,2),
 back:(w=22)=>S('<path d="m15 5-7 7 7 7"/>',w,2.2),
 lock:(w=16)=>S('<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8.500 10.500V7.500a3.500 3.500 0 0 1 7 0v3M12 14.500v2.500"/>',w,1.9),
 replay:(w=16)=>S('<path d="M4.500 12a7.500 7.500 0 1 0 2.600-5.700"/><path d="M4 4.500v4.200h4.200"/>',w,2),
 play:(w=16)=>S('<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>',w,1.5),
 doors:(w=18)=>S('<path d="M12 20V9M12 9 5 3.500 7.500 14M12 9l7-5.500L16.500 14M7.500 20h9"/>',w,1.9),
};
export const bar=({title='Garage',back='',mini='',scrolled=false}={})=>`<header class="bar">${mini||(back?`<button class="backb">${I.back()}${back}</button>`:'')+(title?`<h1>${title}</h1><span class="own">Owner mode<br>test build</span>`:'')}<span class="sp"></span><button class="ic" aria-label="Settings">${I.sliders}</button><button class="who" aria-label="Character: Chad"><img src="assets/chad.webp" alt=""></button></header>`;
export const tabs=()=>`<nav class="tabs"><button>${I.race}Race</button><button class="on">${I.garage}Garage</button><button>${I.driver}Driver</button><button>${I.gem}Rewards</button><button>${I.more}More<i class="dot"></i></button></nav>`;
export const seg=(on=0)=>`<div class="seg"><button class="${on?'':'on'}">Cars</button><button class="${on?'on':''}" style="flex:1.5">Paint &amp; Wheels</button></div>`;
export const CARS=[['brio','Folata','common',1],['gt','Rossini GT','common',1],['vela','Vela E','rare',1],['corsa','Tempesta','epic',1],['vespera','OC Vespera','ultra',0],['rovente','Rovente','epic',1],['hyper','OC Hypercar','ultra',1]];
export const deck=(on,drv='hyper',own={})=>`<div class="deck">${CARS.map(([k,n,r,o])=>{o=own[k]??o;return `<button class="${k===on?'on':''}" aria-label="${n}"><span class="mc r-${r} ${o?'':'blind'}" style="--pic:url(car-${k}.jpg)"><i style="background-image:url(assets/car-${k}.jpg)"></i></span>${k===drv?`<span class="drv">${I.check(12)}</span>`:''}</button>`;}).join('')}</div>`;
export const rank=(r,blind)=>`<span class="tabr r-${r} ${blind?'blind':''}"><img src="assets/rank-${r}.png" alt=""><b>${r[0].toUpperCase()+r.slice(1)}</b></span>`;
export const stats=(a)=>`<dl class="stats">${a.map(([v,l])=>`<div><dd>${v}</dd><dt>${l}</dt></div>`).join('')}</dl>`;
export const page=(title,extra,body,cls='')=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><style>${CSS}${extra}</style></head><body><div class="app ${cls}">${body}</div></body></html>`;
