// Direction C, "the car's own instrument panel": writes the static mock-ups (one file a screen)
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const D = '/tmp/claude-0/s/578810119474/scratchpad/sun/garage/designs/C/';
const N = JSON.parse(readFileSync(D + 'work/numbers.json', 'utf8'));
const S = (p, w = 24, sw = 1.75, extra = '') => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
const I = {
  race: '<path d="M6 21V4h12l-2.6 4.2L18 12.5H6"/>', garage: '<path d="M3.5 20V9.6L12 4l8.5 5.6V20"/><path d="M7.5 20v-7.5h9V20M7.5 16h9"/>', driver: '<circle cx="12" cy="8" r="4"/><path d="M4.8 20.5c.6-4 3.4-6 7.2-6s6.6 2 7.2 6"/>',
  gem: '<path d="M7 4.5h10l4 5L12 20 3 9.5z"/><path d="M3 9.5h18M8.5 9.5 12 20l3.500-10.500M7 4.500l1.500 5L12 4.500l3.500 5 1.500-5"/>', more: '<circle cx="5" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="19" cy="12" r=".9" fill="currentColor"/>',
  sliders: '<path d="M4 8h8M18 8h2M4 16h2M12 16h8"/><circle cx="15" cy="8" r="2.6"/><circle cx="9" cy="16" r="2.6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.500 10.500V7.500a3.500 3.500 0 0 1 7 0v3"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', chev: '<path d="m9 5 7 7-7 7"/>', chevl: '<path d="m15 5-7 7 7 7"/>',
  flame: '<path d="M12 2.800c.6 3.600 5.600 5.600 5.600 11a5.600 5.600 0 0 1-11.200 0c0-2.400 1.200-3.900 2.400-5 .2 1.600.9 2.400 1.700 2.700C10.200 8.300 10.700 5.300 12 2.800z"/>',
  play: '<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>', replay: '<path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500"/><path d="M4.500 4v4h4"/>',
  door: '<path d="M4 19.500h9.500V12L4 14.500z"/><path d="M13.500 12C13 7 15.500 4 20 3.500"/><path d="m17.300 2.600 2.900.8-1.200 2.700"/>',
};
const RANKS = { common: ['Common', '#cad8e8'], rare: ['Rare', '#79c4ff'], epic: ['Epic', '#d5acff'], ultra: ['Ultra', '#85ffeb'] };
const rank = (r, s = 22) => `<span class="rank" style="color:${RANKS[r][1]}"><img src="assets/rank-${r}.webp" width="${s}" height="${s}" alt="">${RANKS[r][0]}</span>`;
const pip = (r, s = 20) => `<img class="pip" src="assets/rank-${r}.webp" width="${s}" height="${s}" alt="${RANKS[r][0]}">`;
const fmt = (n) => n.toLocaleString('en-US');

/* ------------------------------------------------------------------ the shell: the game's own tokens (kit.css) */
const CSS = `
@font-face{font-family:"Chakra Petch";font-weight:500;src:url(assets/fonts/chakra-petch-latin-500-normal.woff2)}
@font-face{font-family:"Chakra Petch";font-weight:600;src:url(assets/fonts/chakra-petch-latin-600-normal.woff2)}
@font-face{font-family:"Chakra Petch";font-weight:700;src:url(assets/fonts/chakra-petch-latin-700-normal.woff2)}
@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(assets/fonts/inter-latin-wght-normal.woff2)}
:root{--ink:#fff;--ink2:rgba(255,255,255,.78);--ink3:rgba(255,255,255,.7);--hair:rgba(255,255,255,.1);--hair2:rgba(255,255,255,.17);--c:#2fe6ff;--v:#8a63ff;--m:#ff3fd0;--tint:#6feaff;--good:#5dffc4;--warn:#ffc457;
 --neon:linear-gradient(90deg,#2fe6ff,#8a63ff 52%,#ff3fd0);--ice:#5eb8ff;--ice2:#a6dcff;--t:"Chakra Petch","Inter Variable",sans-serif;--u:"Inter Variable",system-ui,sans-serif}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:#030308}
body{width:393px;margin:0 auto;color:var(--ink2);font:400 15px/1.4 var(--u);-webkit-font-smoothing:antialiased;overflow-x:hidden}
button{all:unset;box-sizing:border-box;cursor:pointer;display:block}
button:focus-visible{outline:2px solid var(--c);outline-offset:2px;border-radius:8px}
p,h1,h2,h3,ul{margin:0;padding:0;font:inherit;list-style:none}img{display:block}b{font-weight:600;color:#fff}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ground{position:fixed;inset:0;z-index:-1;background:linear-gradient(rgba(255,255,255,.028) 1px,transparent 1px) 0 0/28px 28px,linear-gradient(90deg,rgba(255,255,255,.028) 1px,transparent 1px) 0 0/28px 28px,radial-gradient(72% 40% at 96% -6%,rgba(47,230,255,.2),transparent 70%),radial-gradient(84% 44% at -10% 106%,rgba(255,63,208,.2),transparent 70%),#030308}
/* the top bar: the page's name, and once the page moves the car's own */
.bar{position:fixed;z-index:6;top:0;left:0;right:0;height:56px;display:flex;align-items:center;gap:10px;padding:0 20px}
.bar::before{content:"";position:absolute;inset:0;z-index:-1;background:#030308;box-shadow:0 1px 0 var(--hair);opacity:0}
.scrolled .bar::before{opacity:1}
.bar .ttl{flex:1;min-width:0;position:relative;height:44px}
.bar .big,.bar .car{position:absolute;inset:0;display:flex;align-items:center}
.bar .big{gap:12px;font:700 30px/1 var(--t);color:#fff;letter-spacing:-.01em}
.bar .big small{font:500 12px/1.25 var(--u);color:var(--ink3);letter-spacing:0;padding-left:12px;border-left:1px solid var(--hair2)}
.bar .car{opacity:0;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px}
.bar .car b{font:700 20px/1 var(--t)}
.scrolled .bar .big{opacity:0}.scrolled .bar .car{opacity:1}
.ic{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:#fff;background:rgba(12,14,24,.72);box-shadow:inset 0 0 0 1px var(--hair2)}
.who{width:44px;height:44px;padding:3px;border-radius:50%;overflow:hidden;background:#05060e;box-shadow:0 0 0 2px var(--m),0 0 14px rgba(255,63,208,.45)}
.who img{width:100%;height:100%;object-fit:cover;object-position:50% 18%;border-radius:50%}
.tabs{position:fixed;z-index:8;left:12px;right:12px;bottom:10px;height:64px;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;align-items:center;padding:0 6px;border-radius:20px;background:#080914;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),0 -1px 0 rgba(47,230,255,.35),0 18px 40px -12px rgba(0,0,0,.9)}
.tabs button{position:relative;display:grid;justify-items:center;align-content:center;gap:4px;min-height:56px;color:var(--ink3);font:600 12px/1 var(--u)}
.tabs .on{color:#fff}.tabs .on svg{stroke:url(#nx-g)}
.tabs .on::before{content:"";position:absolute;left:50%;top:2px;width:52px;height:40px;margin-left:-26px;background:radial-gradient(50% 50%,rgba(138,99,255,.4),transparent)}
.tabs .on::after{content:"";position:absolute;left:50%;bottom:3px;width:22px;height:3px;margin-left:-11px;border-radius:2px;background:var(--neon)}
.dot{position:absolute;top:4px;right:18px;width:8px;height:8px;border-radius:50%;background:var(--m)}
.fade{position:fixed;z-index:5;left:0;right:0;bottom:0;height:130px;pointer-events:none;background:linear-gradient(180deg,transparent,rgba(3,3,8,.94) 46%,#030308)}
main{padding:60px 0 118px}
/* telltales: the panel's small lamps. Always a word beside the light */
.tell{display:inline-flex;align-items:center;gap:8px;font:600 14px/1.2 var(--u);color:#fff}
.lamp{flex:none;width:9px;height:9px;border-radius:50%;background:#1a1d2a;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}
.lamp.g{background:#5dffc4;box-shadow:0 0 0 3px rgba(93,255,196,.16),0 0 10px rgba(93,255,196,.7)}
.lamp.a{background:#ffc457;box-shadow:0 0 0 3px rgba(255,196,87,.16)}
.seg{display:grid;grid-template-columns:1fr 1.42fr;margin:0 20px;padding:3px;border-radius:12px;background:rgba(255,255,255,.055);box-shadow:inset 0 0 0 1px var(--hair)}
.seg button{height:44px;text-align:center;font:600 15px/44px var(--u);color:var(--ink2);border-radius:9px}
.seg .on{color:#fff;background:rgba(47,230,255,.13);box-shadow:inset 0 0 0 1px rgba(47,230,255,.7)}
.btn{display:flex;min-width:0;align-items:center;justify-content:center;gap:8px;height:48px;padding:0 18px;border-radius:12px;font:600 16px/1 var(--u);color:#fff;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px var(--hair2)}
.btn.fill{color:#04121a;background:linear-gradient(90deg,#7af0ff,#b6a6ff 52%,#ff93e4);box-shadow:none}
/* the car on its stage, edge to edge; its name on the stage's foot */
.stage{position:relative;height:226px;margin-top:10px;overflow:hidden;background:#04050a}
.stage img.shot{position:absolute;left:0;top:-20px;width:393px;height:221px}
.stage::after{content:"";position:absolute;inset:54% 0 0;background:linear-gradient(180deg,transparent,rgba(4,5,10,.82) 46%,#04050a 78%)}
.stage .on-foot{position:absolute;z-index:2;left:20px;right:20px;bottom:6px}.stage .nm{display:flex;align-items:center;justify-content:space-between}
.stage .tell{height:24px;margin-bottom:0}
.stage h2{font:700 30px/1.02 var(--t);color:#fff;letter-spacing:-.005em}
.stage .sub{display:flex;align-items:center;gap:10px;margin-top:6px;min-height:24px}
.plate-s{padding:5px 9px 3px;border-radius:4px;font:700 12px/1.1 var(--t);letter-spacing:.05em;color:#10141a;background:linear-gradient(180deg,#e3e8ee,#a9b1bb);text-transform:none}
.rank{display:inline-flex;align-items:center;gap:6px;font:700 13px/1 var(--u);letter-spacing:.02em}
.top-btn{position:absolute;z-index:3;top:2px;right:16px;height:44px;display:flex;align-items:center}
.top-btn span.f{display:flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:18px;color:#fff;font:600 14px/1 var(--u);background:rgba(10,12,22,.86);box-shadow:inset 0 0 0 1px var(--hair2)}
.top-btn.on span.f{color:#04121a;background:#a6ecf6;box-shadow:none}
/* the shift gate: every car's face in one row; the light under one is the car on show, the green lamp the car you drive */
.gate{display:flex;gap:4px;padding:6px 20px 0}
.gate button{position:relative;flex:0 0 47px;height:44px}
.gate i{display:block;width:47px;height:32px;margin-top:4px;overflow:hidden;border-radius:4px 4px 0 0;background:#05060b}
.gate i img{width:47px;height:32px;opacity:.82;filter:brightness(1.12)}
.gate .on i img{opacity:1}
.gate button::after{content:"";position:absolute;left:0;right:0;top:38px;height:2px;background:rgba(255,255,255,.18)}
.gate .on::after{height:3px;background:var(--neon);border-radius:2px}
.gate .pip{position:absolute;right:-4px;top:-5px;width:20px;height:20px}
.gate .lamp{position:absolute;left:4px;top:8px;width:8px;height:8px;z-index:1;box-shadow:0 0 0 2px #05060b,0 0 8px 2px rgba(93,255,196,.6)}
.now{display:flex;justify-content:center;margin:6px 20px 0}.now .tell{font-size:14px;font-weight:500;color:var(--ink2)}
.act{display:flex;align-items:center;gap:10px;margin:12px 20px 0}
.act .tell{flex:1;height:48px}
.act .btn{flex:1}
/* the panel: one piece of black glass, its instruments set into it, parted by engraved lines */
.panel{margin-top:14px;background:linear-gradient(180deg,#0a0c14,#06070d 30%);box-shadow:0 -1px 0 rgba(255,255,255,.13)}
.panel>section{position:relative;padding:22px 20px}
.panel>section+section{box-shadow:0 -1px 0 rgba(255,255,255,.09),inset 0 1px 0 rgba(0,0,0,.9)}
h3{font:600 18px/1.2 var(--t);color:#fff}
.fine{font:400 13px/1.45 var(--u);color:var(--ink3)}
/* readings: a pointer on an engraved scale, the same scale for every car */
.reads{display:grid;grid-template-columns:1.12fr .84fr 1.04fr;gap:18px;padding-top:4px}
.reads b{display:block;font:700 28px/1 var(--t);font-variant-numeric:tabular-nums}
.reads b small{font:500 14px/1 var(--u);color:var(--ink3);margin-left:4px}
.reads span{display:block;margin-top:6px;font:400 14px/1 var(--u);color:var(--ink3)}
.reads svg{display:block;margin-top:10px;width:100%;height:14px;overflow:visible}
.knob{display:grid;grid-template-columns:1fr 1fr;margin-top:22px;border-radius:12px;background:#030409;box-shadow:inset 0 0 0 1px var(--hair2)}
.knob button{min-height:58px;padding:11px 14px 10px;border-radius:12px;color:var(--ink3);font:400 13px/1.3 var(--u)}
.knob b{display:block;font:600 16px/1.2 var(--t);color:var(--ink2)}
.knob .on{color:var(--ink2);background:rgba(94,184,255,.14);box-shadow:inset 0 0 0 1px var(--ice)}
.knob .on b{color:#fff}
.switch{flex:none;position:relative;width:52px;height:32px;border-radius:16px;background:linear-gradient(90deg,#ff8a2a,#ff3fb4 58%,#59b0ff)}
.switch::after{content:"";position:absolute;right:3px;top:3px;width:26px;height:26px;border-radius:50%;background:#fff}
.castrow{display:flex;align-items:center;gap:14px;width:100%}
.castrow .who{width:48px;height:48px;box-shadow:0 0 0 2px var(--c)}
`;
const head = (title, extra = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=393,viewport-fit=cover"><title>${title}</title><style>${CSS}${extra}</style>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="nx-g" gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="22" y2="20"><stop offset="0" stop-color="#2fe6ff"/><stop offset=".5" stop-color="#8a63ff"/><stop offset="1" stop-color="#ff3fd0"/></linearGradient></defs></svg><div class="ground"></div>`;
const bar = (car, state) => `<header class="bar"><div class="ttl"><h1 class="big">Garage<small>Owner mode<br>test build</small></h1><p class="car" aria-hidden="true"><b>${car}</b><span class="tell" style="font-size:13px">${state}</span></p></div>
<button class="ic" aria-label="Settings">${S(I.sliders)}</button><button class="who" aria-label="Character: Chad"><img src="assets/chad.webp" alt=""></button></header>`;
const tabs = `<div class="fade"></div><nav class="tabs" aria-label="Main menu"><button>${S(I.race)}Race</button><button class="on" aria-current="page">${S(I.garage)}Garage</button><button>${S(I.driver)}Driver</button><button>${S(I.gem)}Rewards</button><button>${S(I.more)}More<i class="dot"></i></button></nav>
<script>const s=()=>document.documentElement.classList.toggle('scrolled',scrollY>(window.SCROLL_AT||40));addEventListener('scroll',s,{passive:true});s()</script>`;
const seg = (t) => `<div class="seg" role="group" aria-label="Garage"><button class="${t ? '' : 'on'}" aria-pressed="${!t}">Cars</button><button class="${t ? 'on' : ''}" aria-pressed="${!!t}">Paint &amp; Wheels</button></div>`;

/* every car, slowest first; the Vespera beside the car it goes on */
const CARS = [['rossini-brio', 'Folata'], ['rossini-gt', 'Rossini GT'], ['vela-e', 'Vela E'], ['rossini-corsa', 'Tempesta', 'epic'], ['oc_vespera', 'OC Vespera', 'ultra'], ['rossini-scarlatta', 'Rovente'], ['oc-hyper', 'OC Hypercar']];
const gate = (at, driving) => `<div class="gate" role="group" aria-label="Every car">${CARS.map(([id, name, r]) => `<button class="${id === at ? 'on' : ''}" aria-label="${name}${id === driving ? ', driving it' : ''}"><i><img src="assets/tile-${id}.jpg" alt=""></i>${r ? pip(r) : ''}${id === driving ? '<span class="lamp g"></span>' : ''}</button>`).join('')}</div>`;

/* the speed dial: 0 to 420, the same for every car. Blocks of 10 mph; past 150 the Founder Edition's burn */
const CX = 196.5, CY = 203, R = 141, MAX = 420, ang = (m) => Math.PI * (1 - m / MAX), P = (m, r) => [CX + Math.cos(ang(m)) * r, CY - Math.sin(ang(m)) * r].map((v) => v.toFixed(2)).join(' ');
const mixc = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
function dial(top, { fire = false, label = 'Top speed' } = {}) {
  let s = '';
  const neon = (k) => (k < 0.52 ? mixc('#2fe6ff', '#8a63ff', k / 0.52) : mixc('#8a63ff', '#ff3fd0', (k - 0.52) / 0.48));
  for (let m = 0; m < MAX; m += 10) {
    const lit = m < top - 1, end = Math.min(m + 8.4, lit ? Math.max(top, m + 2) : 999), burning = fire && m >= 150;
    if (burning && lit) continue;
    const col = !lit ? 'rgba(255,255,255,.13)' : fire ? mixc('#2f7fd0', '#d9f1ff', m / 150) : neon(m / top);
    s += `<path d="M${P(m + 1, R)}A${R} ${R} 0 0 1 ${P(end, R)}L${P(end, R + 9)}A${R + 9} ${R + 9} 0 0 0 ${P(m + 1, R + 9)}Z" fill="${col}"/>`;
  }
  for (let m = 0; m <= 400; m += 10) { const big = m % 50 === 0; s += `<path d="M${P(m, R - 5)}L${P(m, R - (big ? 17 : 10))}" stroke="#fff" stroke-opacity="${big ? 0.85 : 0.34}" stroke-width="${big ? 1.6 : 1}"/>`; }
  for (const m of [0, 100, 200, 300, 400]) s += `<text x="${P(m, R - (m === 400 ? 39 : 32)).split(' ')[0]}" y="${+P(m, R - 32).split(' ')[1] + 5}" text-anchor="middle" font="" style="font:600 14px var(--t)" fill="rgba(255,255,255,.78)">${m}</text>`;
  if (fire) { const [x, y] = P(150, R - 32).split(' ').map(Number); s += `<text x="${x + 3}" y="${y + 6}" text-anchor="middle" style="font:700 14px var(--t)" fill="#ff9a3c">150</text><path d="M${P(150, R - 4)}L${P(150, R - 19)}" stroke="#ff9a3c" stroke-width="2.4"/>`; }
  // the needle, at the top speed
  const a = ang(top), n = (r, off) => `${(CX + Math.cos(a) * r - Math.sin(a) * off).toFixed(2)} ${(CY - Math.sin(a) * r - Math.cos(a) * off).toFixed(2)}`;
  s += `<path d="M${n(R - 21, 1.2)}L${n(R + 11, 2.7)}L${n(R + 11, -2.7)}L${n(R - 21, -1.2)}Z" fill="#fff"/>`;
  return `<svg class="dial" viewBox="0 0 393 214" width="393" height="214" role="img" aria-label="${label} ${top} mph${fire ? '. Past 150 mph it runs on fire' : ''}">${s}</svg>`;
}
const cluster = (id, { fire = false, note = '' } = {}) => { const n = N[id]; return `<div class="cluster${fire ? ' hot' : ''}">${dial(n.topMph, { fire })}${fire ? '<img class="fire" src="assets/fire-ring.png" width="393" height="214" alt="">' : ''}<div class="mid" aria-hidden="true"><b>${n.topMph}</b><span>mph top speed</span></div></div>`; };
const CLUSTER_CSS = `.cluster{position:relative;height:214px;margin:-34px -20px 0}.cluster.hot{margin-top:-6px}.cluster>*{position:absolute;left:0;top:0}.cluster .mid{left:0;right:0;top:124px;text-align:center}.cluster .mid b{display:block;font:700 64px/.9 var(--t);letter-spacing:-.02em;font-variant-numeric:tabular-nums}.cluster .mid span{display:block;margin-top:6px;font:500 15px/1 var(--u);color:var(--ink2)}`;
// a pointer on a scale: k 0..1
const scale = (k, col = '#fff') => { let t = ''; for (let i = 0; i <= 20; i++) t += `<path d="M${i * 5} ${i % 5 ? 5 : 2}V9" stroke="#fff" stroke-opacity="${i % 5 ? 0.28 : 0.6}" vector-effect="non-scaling-stroke"/>`; return `<svg viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true">${t}<rect x="0" y="11" width="${(k * 100).toFixed(1)}" height="2.500" fill="${col}"/><rect x="${(k * 100 - 1).toFixed(1)}" y="0" width="2" height="13.500" fill="#fff"/></svg>`; };
const reads = (id, col) => { const n = N[id]; return `<div class="reads"><div><b>${fmt(n.hp)}<small>hp</small></b><span>Power</span>${scale(n.hp / 3500, col)}</div><div><b>${n.zeroSixty}<small>s</small></b><span>0 to 60 mph</span>${scale((3 - n.zeroSixty) / 2, col)}</div><div><b>${fmt(n.kg)}<small>kg</small></b><span>Weight</span>${scale((n.kg - 1000) / 1400, col)}</div></div>`; };
const castRow = `<section style="padding:16px 20px"><button class="castrow" aria-label="Character: Chad. Choose a character"><span class="who"><img src="assets/chad.webp" alt=""></span><span style="flex:1"><span style="display:block;font:400 14px/1.2 var(--u);color:var(--ink3)">Who drives</span><b style="font:700 20px/1.2 var(--t)">Chad</b></span><span style="color:var(--ink3)">${S(I.chev, 22)}</span></button></section>`;
const foot = `<p class="fine" style="padding:16px 20px 0">0 cash · 0.0 active miles · cars open by miles (the Tempesta from After Hours Cases), cash buys looks · nothing here costs real money</p>`;

/* ================================================================== 1. the Founder Edition */
const lights = (mine) => { let s = ''; for (let i = 0; i < 333; i++) { const x = (i % 37) * 9.61, y = Math.floor(i / 37) * 9.61, me = i + 1 === mine; s += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="7" height="7" rx="1" fill="${me ? '#fff' : '#5eb8ff'}" fill-opacity="${me ? 1 : 0.62}"/>`; } return `<svg viewBox="0 0 353 84" width="353" height="84" role="img" aria-label="333 lights, one for each car made">${s}</svg>`; };
const founder = head('OC Hypercar Founder Edition', CLUSTER_CSS + `
.sill{padding:0!important}
.sill .row{position:relative;display:flex;align-items:center;gap:12px;height:132px;padding:0 20px;background:linear-gradient(180deg,rgba(6,7,12,.2),transparent 40%,rgba(94,184,255,.12)),url(assets/carbon.png) 0 0/132px,#08090e}
.sill .row::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:#c5e9ff;box-shadow:0 0 5px #5eb8ff,0 -4px 24px 1px rgba(94,184,255,.6)}
.sill .crest{flex:none;width:128px;height:128px;margin:0 -8px 0 -14px}
.sill .plq{width:235px;height:58.75px;border-radius:4px;box-shadow:0 0 0 1px rgba(0,0,0,.7),0 8px 16px rgba(0,0,0,.85)}
.sill dl{display:grid;grid-template-columns:171px 1fr;gap:12px;margin:0;padding:16px 20px 20px}
.sill dt{font:600 18px/1.2 var(--t);color:#fff}.sill dd{margin:4px 0 0;font:400 14px/1.4 var(--u)}
.film{display:flex;height:98px;overflow:hidden;background:#000}
.film i{position:relative;flex:1;overflow:hidden;font-style:normal}
.film i+i{box-shadow:-1px 0 0 rgba(255,255,255,.22)}
.film img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.film i::after{content:"";position:absolute;inset:50% 0 0;background:linear-gradient(180deg,transparent,rgba(3,4,9,.9) 78%)}
.film span{z-index:1;position:absolute;left:12px;bottom:8px;font:600 14px/1 var(--t);color:#fff}
.film i:first-child span{left:20px}
.strip{padding:12px 20px 18px}
.strip p{display:grid;grid-template-columns:repeat(36,1fr);gap:2.5px}.strip p i{height:7px;border-radius:1px;background:#a6dcff}.strip p i.r{background:#ff6a48}
.strip .s{display:block;position:relative;height:14px;margin-top:8px;font:500 13px/14px var(--t);color:var(--ink3)}.strip .s span{position:absolute}
.duo{display:grid;grid-template-columns:1fr 1fr;padding:0!important}
.duo figure{margin:0;position:relative;height:180px;overflow:hidden}.duo figure+figure{box-shadow:-1px 0 0 rgba(255,255,255,.22)}
.duo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.duo figcaption{position:absolute;left:0;right:0;bottom:0;padding:30px 14px 11px 14px;background:linear-gradient(180deg,transparent,rgba(3,4,9,.94) 46%)}
.duo figure:last-child img{height:158px;object-position:62% 0}.duo figure:first-child img{height:180px;width:270px;left:-6px;top:-24px;max-width:none}
.duo figure:first-child figcaption{padding-left:20px}
.duo b{display:block;font:600 17px/1.2 var(--t)}
.split{display:flex;align-items:center;justify-content:space-between;gap:16px}
`) + bar('OC Hypercar', '<span class="lamp g"></span>Driving it') + `
<main>${seg(0)}
<div class="stage"><img class="shot" src="assets/founder.png" alt="The OC Hypercar Founder Edition on its stage"><button class="top-btn"><span class="f">${S(I.replay, 18, 2)}Replay reveal</span></button>
 <div class="on-foot"><div class="nm"><h2>OC Hypercar</h2><p class="tell"><span class="lamp g"></span>Driving it</p></div><p class="sub"><span class="plate-s">Founder Edition</span></p></div></div>
${gate('oc-hyper', 'oc-hyper')}
<div class="panel">
<section class="sill"><div class="row"><img class="crest" src="assets/emblem-test.png" alt="Your 1 of 1 emblem"><img class="plq" src="assets/plaque-test.png" alt="Founder Edition plate, No. 0000, TEST"></div>
 <dl><div><dt>1 of 1 emblem</dt><dd>On your steering wheel, grown from your number: no two the same</dd></div><div><dt>Your number</dt><dd>On door sill and console. Only the Store’s server gives a real one</dd></div></dl></section>
<section style="padding-top:18px">${cluster('oc-hyper', { fire: true })}
 <div class="split" style="margin-top:12px"><p><b style="font:600 18px/1.3 var(--t)">Past 150 mph it runs on fire</b><br>Hotter the faster you go<span class="fine" style="display:block;margin-top:2px">The switch is in Settings, Graphics, too</span></p><button class="switch" role="switch" aria-checked="true" aria-label="Founder flames"></button></div></section>
<section>${reads('oc-hyper', '#5eb8ff')}
 <div class="knob" role="radiogroup" aria-label="Which tune the dials show"><button class="on" role="radio" aria-checked="true"><b>Free Drive</b>Unleashed: all-wheel drive, fan downforce</button><button role="radio" aria-checked="false"><b>Pursuit</b>Its race tune, at the Tempesta’s level</button></div></section>
<section style="padding:18px 20px 14px"><div class="split"><div><h3>Its lights wake in a sweep</h3><p style="margin-top:2px">When you choose it, and on the start line</p></div><button class="ic" aria-label="Play the light sweep" style="color:#a6dcff">${S(I.play, 20)}</button></div></section>
<div class="film" aria-hidden="true">${[['nose', 'Nose'], ['sill', 'Sills'], ['tail', 'Tail bar']].map(([i, n]) => `<i><img src="assets/w-${i}.png" alt=""><span>${n}</span></i>`).join('')}</div>
<div class="strip" aria-hidden="true"><p>${Array.from({ length: 36 }, (_, i) => `<i${i >= 27 ? ' class="r"' : ''}></i>`).join('')}</p><p class="s"><span style="left:0">0 s</span><span style="left:50%">0.6</span><span style="left:75%">0.9</span><span style="right:0">1.2 s</span></p></div>
<section class="duo"><figure><img src="assets/m-founder-haunch.png" alt=""><figcaption><b>Glacier Silver</b><span class="fine">Paint, on this car only</span></figcaption></figure><figure><img src="assets/m-founder-lamp.png" alt=""><figcaption><b>Founder Ice</b><span class="fine">Lights, on this car only</span></figcaption></figure></section>
<section style="padding:20px 20px 18px"><div style="display:flex;align-items:flex-end;gap:14px;margin-bottom:16px"><b style="font:700 64px/.76 var(--t);letter-spacing:-.02em">333</b><p style="font:400 15px/1.3 var(--u)">made, ever, in the Store.<br>A real number lights its lamp.</p></div>${lights(0)}</section>
${castRow}</div>${foot}</main><script>window.SCROLL_AT=150</script>` + tabs;
writeFileSync(D + '1-founder.html', founder);

/* ================================================================== 2. the OC Vespera, a body for the Tempesta */
const VESP_CSS = CLUSTER_CSS + `
.wear{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
.wear button{position:relative;height:132px;border-radius:12px;overflow:hidden;background:#04050a;box-shadow:inset 0 0 0 1px var(--hair2)}
.wear img.c{position:absolute;width:212px;left:-22px;top:-8px;height:auto;opacity:.6}
.wear .on img.c{opacity:1}
.wear span.l{position:absolute;left:0;right:0;bottom:0;padding:30px 12px 11px;background:linear-gradient(180deg,transparent,#04050a 62%);font:600 15px/1.2 var(--u);color:var(--ink2);display:flex;align-items:center;gap:8px}
.wear .on span.l{color:#fff}
.wear .on::after{content:"";position:absolute;inset:0;border-radius:12px;box-shadow:inset 0 0 0 2px var(--c)}
.need{margin:14px -20px -22px}
.need button{display:flex;align-items:center;gap:12px;width:100%;min-height:70px;padding:9px 20px;box-shadow:0 -1px 0 rgba(255,255,255,.09)}
.need .p{flex:none;width:62px;height:50px;border-radius:8px;overflow:hidden;position:relative;background:#0b0d16}
.need .p img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.need .tx{flex:1;min-width:0}.need .tx b{font:600 17px/1.25 var(--t);display:flex;align-items:center;gap:9px}
.need .tx span.w{display:block;margin-top:3px;font:400 14px/1.25 var(--u);color:var(--ink2)}
.trio{display:grid;grid-template-columns:1fr 1fr 1fr;padding:0!important}
.trio figure{margin:0;position:relative;height:150px;overflow:hidden}.trio figure+figure{box-shadow:-1px 0 0 rgba(255,255,255,.22)}
.trio img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.trio figcaption{position:absolute;left:0;right:0;bottom:0;padding:44px 8px 11px 12px;background:linear-gradient(180deg,transparent,rgba(3,4,9,.9) 62%);font:600 14px/1.2 var(--t);color:#fff}
.trio figure:first-child figcaption{padding-left:20px}
`;
const vespStage = (img, doors, state) => `<div class="stage"><img class="shot" src="assets/${img}.png" alt="The OC Vespera on the showroom stage"><button class="top-btn${doors ? ' on' : ''}" aria-pressed="${doors}"><span class="f">${doors ? 'Close doors' : 'Open doors'}</span></button>
 <div class="on-foot"><div class="nm"><h2>OC Vespera</h2><p class="tell">${state}</p></div><p class="sub">${rank('ultra', 24)}<span style="font:400 15px/1 var(--u);color:var(--ink2)">A body for the Tempesta. Drives like it</span></p></div></div>`;
const vespBase = `<section style="padding-top:18px">${cluster('rossini-corsa')}<h3 style="margin-top:14px;text-align:center">Drives like the Tempesta</h3><p style="margin-top:2px;text-align:center">A body changes the looks only</p></section>
<section>${reads('rossini-corsa', '#8a63ff')}</section>
<section class="trio"><figure><img src="assets/m-vespera-nose.png" alt="" style="object-position:34% 0"><figcaption>Black cherry paint</figcaption></figure><figure><img src="assets/m-vespera-wheel.png" alt=""><figcaption>Champagne turbines</figcaption></figure><figure><img src="assets/m-vespera-cabin.png" alt="" style="object-position:62% 0"><figcaption>Ivory<br>cabin</figcaption></figure></section>${castRow}</div>${foot}</main><script>window.SCROLL_AT=150</script>` + tabs;
const need = (img, name, r, got, how) => `<button><span class="p"><img src="assets/${img}" alt=""></span><span class="tx"><b>${name}${rank(r, 20)}</b><span class="w">${how}</span></span>${got ? `<span class="tell" style="font-size:13px"><span class="lamp g"></span>Yours</span>` : `<span style="color:var(--ink3)">${S(I.chev, 20)}</span>`}</button>`;
writeFileSync(D + '2a-vespera-not-owned.html', head('OC Vespera, not collected', VESP_CSS) + bar('OC Vespera', `${S(I.lock, 14, 2)}Not yours yet`) + `<main>${seg(0)}${vespStage('vespera', false, `${S(I.lock, 16, 2)}Not yours yet`)}${gate('oc_vespera', 'oc-hyper')}
<p class="now"><span class="tell"><span class="lamp g"></span>You drive the OC Hypercar</span></p>
<div class="act"><button class="btn fill">See Aurora in Rewards</button></div>
<div class="panel"><section><h3>Collect Aurora and Black Crown</h3><p style="margin-top:3px">Then this body is yours. It goes on the Tempesta.</p>
<div class="need">${need('m-aurora-haunch.png', 'Aurora', 'ultra', false, 'Pearl wrap. From After Hours Cases, or 1,500 gems')}${need('black-crown.webp', 'Black Crown', 'ultra', true, 'Outfit')}${need('car-rossini-corsa.webp', 'Tempesta', 'epic', false, 'The car it goes on. From After Hours Cases only')}</div></section>
${vespBase}`);
writeFileSync(D + '2b-vespera-owned.html', head('OC Vespera, yours and on the Tempesta', VESP_CSS) + bar('OC Vespera', '<span class="lamp g"></span>Driving it, on your Tempesta') + `<main>${seg(0)}${vespStage('vespera-doors', true, '<span class="lamp g"></span>Driving it')}${gate('oc_vespera', 'oc_vespera')}
<div class="panel"><section><h3>Your Tempesta wears the Vespera</h3><p style="margin-top:3px">Yours: collected with Aurora and Black Crown.</p>
<div class="wear" role="radiogroup" aria-label="The body your Tempesta wears"><button role="radio" aria-checked="false"><img class="c" src="assets/car-rossini-corsa.webp" alt=""><span class="l">Its own body</span></button><button class="on" role="radio" aria-checked="true"><img class="c" src="assets/car-oc_vespera.webp" alt=""><span class="l"><span class="lamp g"></span>OC Vespera</span></button></div>
<button class="btn" style="margin-top:12px;width:100%">Take the Vespera off</button></section>
${vespBase}`);

/* ================================================================== 3. Paint & Wheels: every colour in one picker */
const COL = [
  ['Glacier Silver', '#c8d3e8', 'founder', 1], ['Ice Blue', '#9cc8ff', '', 1], ['Platinum', '#e6e8ea', '', 1], ['Titanium', '#7d828a', '', 1], ['Midnight', '#111a33', '', 1], ['Obsidian', '#0e1116', '', 1],
  ['Marina Teal', '#1b8a8f', 'rare', 1], ['Diamond Amber', '#d98a1c', 'rare', 1], ['Vega Night', '#1f2f7a', 'rare', 1], ['Aurora', '', 'ultra', 0],
  ['Obsidian', '#0b0c0f', 'epic', 0, '#b4532a'], ['Glacier', '#f4f7fa', 'epic', 0, '#2a86e8'], ['Afterglow', '#3a1670', 'epic', 0, '#d9be8c'], ['Evergreen', '#0a5c3c', 'epic', 0, '#c6cacf'], ['Solar Flare', '#c4561c', 'epic', 0, '#0a0a0c'],
];
const chip = ([n, hex, r, own, cal], on, tryIt) => `<button class="chip${tryIt ? ' try' : ''}${on ? ' fit' : ''}" role="radio" aria-checked="${!!tryIt}" aria-label="${n}"><span class="pn">${hex ? `<i style="background-color:${hex}"></i>` : '<img src="assets/chip-aurora.png" alt="">'}${cal ? `<em style="background:${cal}"></em>` : ''}${own ? '' : `<u>${S(I.lock, 14, 2.2)}</u>`}</span>${r && r !== 'founder' ? pip(r, 24) : ''}${on ? '<span class="lamp g"></span>' : ''}<b>${n}</b></button>`;
writeFileSync(D + '3-paint.html', head('Paint & Wheels', `
main{padding-bottom:112px}
.stick{position:sticky;top:56px;z-index:4;background:#04050a;box-shadow:0 1px 0 rgba(255,255,255,.13)}
.stick .stage{margin-top:10px}
.stick .stage{height:182px}.stick .stage img.shot{top:-27px}
.offer{display:flex;align-items:center;gap:14px;padding:4px 20px 14px}
.offer p{flex:1;font:400 14px/1.35 var(--u)}
.filt{display:grid;grid-template-columns:auto auto auto;margin:14px 20px 0;padding:3px;border-radius:12px;background:rgba(255,255,255,.055);box-shadow:inset 0 0 0 1px var(--hair)}
.filt button{height:44px;text-align:center;font:600 15px/44px var(--u);color:var(--ink2);border-radius:9px}
.filt button small{font:500 14px/1 var(--t);color:var(--ink3);margin-left:4px}
.filt .on{color:#fff;background:rgba(255,255,255,.12)}
.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:12px 8px;padding:18px 20px 0}
.chip{position:relative;min-width:0}
.pn{position:relative;display:block;height:48px;border-radius:7px;overflow:hidden;background:#090b12}
.pn i,.pn img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pn i{background-image:url(assets/chip-light.png),url(assets/chip-shade.png);background-size:cover;background-position:center;background-blend-mode:screen,multiply}
.pn em{position:absolute;left:7px;bottom:0;width:18px;height:5px;border-radius:2px 2px 0 0}
.pn u{position:absolute;right:4px;bottom:4px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:rgba(4,5,10,.86);color:#fff}
.chip .pip{position:absolute;left:-8px;top:-9px;width:24px;height:24px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.8))}
.chip>.lamp{position:absolute;right:7px;top:7px;z-index:1;width:10px;height:10px;box-shadow:0 0 0 3px #04050a}
.chip b{display:block;margin-top:7px;min-height:29px;font:600 12px/1.2 var(--u);color:var(--ink2)}
.try .pn{box-shadow:0 0 0 2px #04050a,0 0 0 4px var(--c)}.try b,.fit b{color:#fff}
.col-t{padding:14px 20px 0;font:400 14px/1.3 var(--u)}.col-t b{font:600 16px/1.3 var(--t);margin-right:4px}
.key{display:grid;gap:9px;margin:22px 20px 0;padding-top:16px;box-shadow:0 -1px 0 rgba(255,255,255,.12)}
.key p{display:flex;align-items:center;gap:12px;font:400 14px/1.3 var(--u)}.key .rank{flex:none;width:76px}
.rims{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px 20px 0}
.rims button{position:relative;height:150px;border-radius:12px;overflow:hidden;background:#04050a;box-shadow:inset 0 0 0 1px var(--hair2)}
.rims img{filter:brightness(1.7);position:absolute;left:0;top:-32px;width:100%;height:176px;object-fit:cover}
.rims span{position:absolute;left:0;right:0;bottom:0;padding:34px 12px 10px;background:linear-gradient(180deg,transparent,#04050a 56%);font:400 13px/1.25 var(--u);color:var(--ink2)}
.rims b{display:flex;align-items:center;gap:7px;font:600 16px/1.3 var(--t)}
.rims .on::after{content:"";position:absolute;inset:0;border-radius:12px;box-shadow:inset 0 0 0 2px var(--c)}
`) + bar('OC Hypercar', '<span class="lamp a"></span>Trying Aurora') + `<main>${seg(1)}
<div class="stick"><div class="stage"><img class="shot" src="assets/founder-aurora.png" alt="The OC Hypercar in Aurora, tried on"><button class="top-btn"><span class="f">Take it off</span></button>
 <div class="on-foot" style="bottom:6px"><div class="nm"><h2>Aurora</h2><p>${rank('ultra', 24)}</p></div></div></div>
 <div class="offer"><p><b>Trying it on your OC Hypercar.</b><br>1,500 gems, 500 Style Credits or After Hours Cases</p><button class="btn fill">Get it</button></div></div>
<div class="filt" role="radiogroup" aria-label="Which colours"><button class="on" role="radio" aria-checked="true">All <small>15</small></button><button role="radio" aria-checked="false">Mine <small>9</small></button><button role="radio" aria-checked="false">Collections <small>6</small></button></div>
<div role="radiogroup" aria-label="Paint for the OC Hypercar"><div class="grid">${COL.slice(0, 10).map((c, i) => chip(c, i === 0, c[0] === 'Aurora')).join('')}</div>
<p class="col-t"><b>Founders Collection</b> with calipers to match</p><div class="grid" style="padding-top:12px">${COL.slice(10).map((c) => chip(c)).join('')}</div></div>
<div class="key">${`<p>${rank('rare', 24)}Earned with cash, or at a venue</p><p>${rank('epic', 24)}The Founders Collection, in the Store</p><p>${rank('ultra', 24)}After Hours Cases</p>`}</div>
<h3 style="padding:26px 20px 0">Wheels</h3>
<div class="rims" role="radiogroup" aria-label="Wheels"><button class="on" role="radio" aria-checked="true"><img src="assets/rim-multi.png" alt=""><span><b><i class="lamp g"></i>Split Five</b>Factory. Five spokes forking to ten</span></button><button role="radio" aria-checked="false"><img src="assets/rim-aero.png" alt=""><span><b>Aero Disc</b>A dished cover with turbine slots</span></button></div>
${foot}</main><script>window.SCROLL_AT=110</script>` + tabs);
