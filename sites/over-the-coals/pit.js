/* The pit: a bed of oak coals, a grate over it, the roasts on the grate and the steel number that stands behind them.
   Every piece was modelled and lit once by day and once by the fire alone (tools/). This puts them back together.

     const pit = Pit.make(host, canvas);   host: the section, which carries the measures as custom properties
     pit.load(count, quiet)                that many roasts on the grate. The ones that change are laid on or lifted off
     pit.number("40")                      the digits behind it
     pit.light()                           loads the pictures and starts the fire, once
     pit.fit()                             after the page changed size
     Pit.plates(place, "40")               only the steel digits, as elements, in the size of the type round them

   The count is real: one roast for every so many pounds. Until the pictures are there, and where the script never
   runs, a still picture of the same pit stands in. Without a graphics chip the pit is put together once, without
   moving. The fire rests a few seconds after the last thing somebody did, and wakes with the next. */
(function (root) {
  "use strict";

  /* Where things lie on the two sheets, in pixels of the large ones, as finish.py laid them out. */
  const SHEET = 1480, EDGE = 8, TILE = [1280, 336], GRATE = 352, MEAT = 704, CELL = [370, 242], GROUND = 153.2;
  /* Millimetres, as the camera sees them. The style sheet has the same numbers. */
  const DOT = 1280 / 900, OPEN = 294, LEDGE = 27, HAZE = 132, DEEP = 69;
  const ROOM = 246, ROW = 98;                      // what one roast takes along the grate, and from row to row
  /* The steel digits: where each stands on its sheet, how wide its place is, how far the next one starts. In ems. */
  const EM = 660, HIGH = 591, BASE = 541, SIDE = 0.07, TIGHT = 0.05;
  const PLATES = { wide: 3266, 0: [0, 0, 698, 0.917], 1: [698, 0, 480, 0.588], 2: [1178, 0, 643, 0.835], 3: [1821, 0, 674, 0.881], 4: [2495, 0, 702, 0.924], 5: [0, 591, 676, 0.884], 6: [676, 591, 657, 0.856], 7: [1333, 591, 605, 0.777], 8: [1938, 591, 671, 0.876], 9: [2609, 591, 657, 0.856] };

  const FRAGMENT = `
uniform sampler2D uCoal,uHeat,uGrate,uGlint,uMeat,uLit,uPlate;
uniform float uS,uZoom,uHaze,uLedge,uTime,uWave;uniform vec3 uKick,uPage;
const vec3 GLOW=vec3(1.,.26,.035);
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(.41667))-.055,step(.0031308,c));}
/* How hot a coal is, and what color that is. */
vec3 fire(float e){
 vec3 c=vec3(.05,.002,0.)*clamp(e*22.,0.,1.);
 c=mix(c,vec3(.44,.030,.002),clamp((e-.045)*8.5,0.,1.));
 c=mix(c,vec3(1.,.165,.010),clamp((e-.16)*3.9,0.,1.));
 c=mix(c,vec3(1.,.40,.060),clamp((e-.42)*2.4,0.,1.));
 return mix(c,vec3(1.,.74,.32),clamp((e-.84)*1.3,0.,1.));
}
vec2 tile(vec2 mm){return (8.+fract(mm/vec2(900.,236.25))*vec2(1280.,336.))/vec2(1296.,352.);}
/* Drafts that wander over the bed. */
float breath(vec2 mm){
 return .30+1.05*noise(mm/vec2(270.,150.)+vec2(uTime*.17,-uTime*.11))+.50*noise(mm/vec2(88.,60.)+vec2(7.-uTime*.24,uTime*.33));
}
void main(){
 vec2 px=uv*uSize;float y=px.y-uHaze,s=uS*uZoom;
 vec2 at=vec2(px.x,y-uLedge)/s,bed=at-vec2(0.,${DEEP}.);
 float kick=uKick.z*exp(-pow((px.x-uKick.x)/max(uKick.y,1.),2.));
 float hot=breath(bed)+kick*.9;
 vec3 c;
 if(y<uLedge){
  float near=clamp(px.y/uHaze,0.,1.);
  vec2 w=(vec2(noise(vec2(px.x/(uS*21.),px.y/(uS*15.)+uTime*4.6)),noise(vec2(px.x/(uS*24.)+9.,px.y/(uS*17.)+uTime*4.1)))-.5)*uWave*near*near*uS*(8.+9.*kick)*step(y,0.);
  vec4 n=texture(uPlate,(px+w)/vec2(uSize.x,uHaze+uLedge));
  if(y<0.)c=uPage;
  else{
   float t=y/uLedge,k=.6*fbm(vec2(px.x/(uS*150.),y/(uS*5.)+3.))+.4*noise(vec2(px.x/(uS*420.)+7.,y/(uS*2.2)));
   c=srgb(mix(vec3(.030,.024,.020),vec3(.098,.080,.068),smoothstep(.25,.70,k))*mix(1.25,.70,t)*(1.+1.1*smoothstep(.16,.02,t))*smoothstep(1.03,.90,t));
  }
  c=lin(c*(1.-n.a)+n.rgb);
  float up=max(near*near*near,step(0.,y));
  c+=GLOW*n.a*up*(.030+.075*hot)*smoothstep(-.02,.02,1.-n.a+up);
  if(y>=0.)c+=GLOW*pow(y/uLedge,4.)*.20*hot;
 }else{
  float back=${DEEP}.-15.*noise(vec2(at.x/34.,4.)),glow=0.;
  if(at.y<back){
   float t=at.y/${DEEP}.,j=step(.965,fract(at.x/228.+.31))+step(.94,fract(at.y/60.+.18));
   c=vec3(.030,.017,.011)*(.6+.9*fbm(at/vec2(26.,14.)))*(1.-.6*min(j,1.));
   c+=GLOW*(.05+.95*t*t)*(.30+.62*fbm(at/vec2(40.,18.)+5.))*.62*hot*(1.-.55*min(j,1.));
  }else{
   vec2 u=tile(bed);
   glow=pow(textureLod(uHeat,u,0.).r,2.2)*1.5;
   c=lin(textureLod(uCoal,u,0.).rgb)*.42+fire(glow*(2.6*hot+.25));
   c*=mix(.45,1.,smoothstep(${OPEN}./uZoom,${OPEN}./uZoom-34.,at.y));
  }
  vec2 g=tile(at);vec4 bar=textureLod(uGrate,g,0.);vec2 lit=textureLod(uLit,uv,0.).rg;
  vec3 iron=lin(bar.rgb/max(bar.a,.002))*(.92-.7*lit.g)+GLOW*pow(textureLod(uGlint,g,0.).r,2.2)*.20*hot;
  iron*=smoothstep(-1.,7.,at.y);
  c=mix(c*(1.-.5*lit.g),iron,bar.a*smoothstep(0.,3.,at.y));
  c+=GLOW*.010*hot;
 }
 vec4 m=textureLod(uMeat,uv,0.);
 vec3 meat=lin(m.rgb/max(m.a,.002))*1.06+GLOW*pow(textureLod(uLit,uv,0.).r,2.2)*(.05+.30*hot);
 c=mix(c,meat,m.a);
 float d=px.y/(uS*190.)+uTime*.26,e=fbm(vec2(px.x/(uS*260.)+3.,d*.8)),k=noise(vec2(px.x/(uS*62.)+3.4*e,d*1.3+4.));
 k=pow(1.-abs(2.*k-1.),5.)*smoothstep(.40,.66,fbm(vec2(px.x/(uS*330.)+9.,d*.45)));
 k*=smoothstep(0.,uHaze*.9,px.y)*smoothstep(uSize.y*.98,uSize.y*.50,px.y);
 c=mix(c,vec3(.80,.76,.72),k*(.13+.28*kick)*(.3+.7*uWave));
 for(float i=0.;i<12.;i++){
  float t=uTime/(1.9+1.7*hash(vec2(i,1.)))+hash(vec2(i,2.)),n=floor(t);t-=n;
  if(hash(vec2(i,n+3.))>.34+uKick.z)continue;
  float x=mix(hash(vec2(i,n))*uSize.x,uKick.x+(hash(vec2(n,i))-.5)*2.*uKick.y,step(.4,uKick.z));
  vec2 p=vec2(x+sin(t*6.+i)*uS*14.+(hash(vec2(n,i+5.))-.5)*uS*120.*t,uSize.y-uS*40.-uS*150.*hash(vec2(n,i+8.))-t*(2.-t)*uSize.y*.82);
  c+=vec3(1.,.46,.11)*smoothstep(uS*2.7,uS*.5,length((px-p)*vec2(1.,.62)))*(1.-t)*(1.-t)*2.2*uWave;
 }
 o=vec4(srgb(c)+(hash(gl_FragCoord.xy)-.5)/255.*step(0.,y),1.);
}`;

  function still() {
    return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function sheet(wide, high) {
    const one = document.createElement("canvas");
    one.width = Math.max(1, Math.round(wide));
    one.height = Math.max(1, Math.round(high));
    return one;
  }

  function some(n) { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }   // 0 to 1, always the same for n

  // ---------------------------------------------------------------- where the roasts lie

  /* A few lie loose, more lie in rows, and when the grate is full the view steps back until there is room again.
     wide: how much of the grate the page shows, in millimetres. The answer is in millimetres from its back left corner. */
  function lay(n, wide) {
    const spots = [];
    const across = function (zoom) { return Math.max(1, Math.floor((wide / zoom - 26) / ROOM)); };
    const place = function (x, y, id) { spots.push({ x: x + (some(id) - 0.5) * 20, y: y + (some(id + 40) - 0.5) * 13 }); };
    const loose = Math.floor((wide - ROOM) / (ROOM * 0.9)) + 1;
    if (n <= Math.ceil(loose / 2) * 2 + Math.floor(loose / 2)) {
      for (let column = 0; spots.length < n; column += 1) {
        const x = ROOM * (0.5 + column * 0.9);
        (column % 2 ? [0.55] : [0.32, 0.80]).forEach(function (y) { if (spots.length < n) place(x, y * OPEN, spots.length); });
      }
      return { zoom: 1, spots: spots };
    }
    let zoom = 1, rows = n <= across(1) * 2 ? 2 : 3;
    while (across(zoom) * rows < n && zoom > 0.3) {
      zoom -= 0.02;
      rows = Math.max(3, Math.floor(OPEN / zoom / ROW + 0.06));
    }
    const high = OPEN / zoom, deep = (high - 34) / rows;
    for (let column = 0; spots.length < n; column += 1) {
      for (let row = 0; row < rows && spots.length < n; row += 1) {
        const y = 40 + (row + 0.52) * deep;
        const id = spots.length, slip = column % 2 ? 0.20 : -0.10;                            // no straight rows: it was laid by hand
        place(ROOM * (column + 0.5) + (row % 2 ? 26 : -8) + (some(id + 90) - 0.5) * 26, Math.min(y + slip * deep, high - 22), id);
      }
    }
    return { zoom: zoom, spots: spots };
  }

  // ---------------------------------------------------------------- the steel digits

  function widthOf(text) {
    return Array.from(text).reduce(function (sum, one) { return sum + (PLATES[one] ? PLATES[one][3] - TIGHT : 0); }, 0);
  }

  function plates(place, text) {
    const known = Array.from(text).every(function (one) { return PLATES[one]; });
    place.hidden = !known || !text;
    if (!known || place.dataset.text === text) return known;
    place.dataset.text = text;
    while (place.childElementCount > text.length) place.lastElementChild.remove();
    while (place.childElementCount < text.length) place.append(document.createElement("i"));
    Array.from(text).forEach(function (one, i) {
      const at = PLATES[one], style = place.children[i].style;
      style.setProperty("--x", (at[0] / EM).toFixed(4));
      style.setProperty("--y", (at[1] / EM).toFixed(4));
      style.setProperty("--w", (at[2] / EM).toFixed(4));
      style.setProperty("--on", at[3]);
    });
    return true;
  }

  // ---------------------------------------------------------------- the pictures

  const asked = {};
  function picture(name) {
    if (!asked[name]) {
      const image = new Image();
      image.src = new URL("img/" + name + ".webp", document.baseURI).href;
      asked[name] = image.decode().then(function () { return image; });
    }
    return asked[name];
  }

  /* Cuts the sheets up: two tiles, and the roasts with their light and shade. */
  function cut(day, fire) {
    const k = day.naturalWidth / SHEET, f = fire.naturalWidth / SHEET;
    const part = function (image, scale, x, y, w, h) {
      const one = sheet(w * scale, h * scale);
      one.getContext("2d").drawImage(image, Math.round(x * scale), Math.round(y * scale), one.width, one.height, 0, 0, one.width, one.height);
      return one;
    };
    const wide = TILE[0] + 2 * EDGE, high = TILE[1] + 2 * EDGE;
    const roasts = [];
    for (let i = 0; i < 8; i += 1) {
      const x = (i % 4) * CELL[0], y = MEAT + (i > 3 ? CELL[1] : 0);
      const own = part(day, k, x, y, CELL[0], CELL[1]), lit = part(fire, f, x, y, CELL[0], CELL[1]);
      // Red stays how brightly the fire lights the meat, solid. Green stays the shade, as see-through as it is weak.
      const shape = sheet(lit.width, lit.height), pen = lit.getContext("2d");
      shape.getContext("2d").drawImage(own, 0, 0, shape.width, shape.height);
      const a = pen.getImageData(0, 0, lit.width, lit.height), b = shape.getContext("2d").getImageData(0, 0, lit.width, lit.height).data;
      for (let p = 0; p < a.data.length; p += 4) {
        const solid = b[p + 3], shade = a.data[p + 1];
        a.data[p + 3] = Math.max(solid, shade);
        a.data[p + 1] = solid > shade ? 0 : 255;
        a.data[p + 2] = 0;
        if (solid <= shade) a.data[p] = 0;
      }
      pen.putImageData(a, 0, 0);
      roasts.push({ day: own, lit: lit });
    }
    return {
      coal: part(day, k, 0, 0, wide, high), heat: part(fire, f, 0, 0, wide, high),
      grate: part(day, k, 0, GRATE, wide, high), glint: part(fire, f, 0, GRATE, wide, high), roasts: roasts
    };
  }

  // ---------------------------------------------------------------- one pit

  function make(host, canvas) {
    const Kit = root.CoreKit, grill = canvas.parentElement;
    const meat = sheet(1, 1), lit = sheet(1, 1), feet = sheet(1, 1);
    let count = 0, digits = "", size = null, parts = null, steel = null, surface = null, tried = false, flat = false;
    let lying = [], zoom = 1, move = null, frame = 0, rest = 0, stop = null, wave = 0, kick = { x: 0, reach: 1, power: 0 }, last = 0;

    function measure() {
      const wide = grill.clientWidth, high = grill.clientHeight, scale = high / (OPEN + LEDGE);
      const box = grill.getBoundingClientRect(), number = host.querySelector(".digits");
      const at = number && number.getBoundingClientRect();
      const pad = parseFloat(root.getComputedStyle(host.querySelector(".food")).paddingLeft) || 20;    // the meat starts where the number does
      return {
        wide: wide, high: high, s: scale, haze: HAZE * scale, ledge: LEDGE * scale, all: (HAZE + LEDGE + OPEN) * scale,
        left: wide < 700 ? 6 : pad, dpr: Math.min(root.devicePixelRatio || 1, 2),
        em: number ? parseFloat(root.getComputedStyle(number).fontSize) : 0, digitsX: at ? at.left - box.left : 0, digitsY: at ? at.bottom - box.top : 0
      };
    }

    function plan(n) {
      const room = lay(n, (size.wide - size.left - Math.min(size.left, 8)) / size.s);
      return {
        zoom: room.zoom,
        spots: room.spots.map(function (at, id) { return { id: id, x: size.left + at.x * size.s * room.zoom, y: at.y * size.s * room.zoom, k: room.zoom, up: 0, a: 1 }; })
      };
    }

    // ---- the roasts, back to front, into two sheets: how they look by day, and how the fire lights them

    function paintMeat() {
      const scale = size.dpr * Math.min(1, Math.sqrt(2.2e6 / (size.wide * size.all * size.dpr * size.dpr))), soft = 0.5;
      const top = size.haze + size.ledge;
      [[meat, scale, "day"], [lit, scale * soft, "lit"]].forEach(function (one) {
        const w = Math.round(size.wide * one[1]), h = Math.round(size.all * one[1]), pen = one[0].getContext("2d");
        if (one[0].width !== w || one[0].height !== h) { one[0].width = w; one[0].height = h; } else pen.clearRect(0, 0, w, h);
        pen.imageSmoothingQuality = "high";
        lying.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (at) {
          const k = size.s * at.k / DOT * one[1], from = parts.roasts[(at.id * 3) % 8][one[2]];
          pen.globalAlpha = at.a;
          pen.drawImage(from, at.x * one[1] - CELL[0] / 2 * k, (top + at.y - at.up) * one[1] - GROUND * k, CELL[0] * k, CELL[1] * k);
        });
        pen.globalAlpha = 1;
      });
    }

    function paintFeet() {
      const high = size.haze + size.ledge, scale = size.dpr, pen = feet.getContext("2d");
      feet.width = Math.round(size.wide * scale);
      feet.height = Math.round(high * scale);
      if (!steel || !size.em || !digits) return;
      const k = steel.naturalWidth / PLATES.wide, em = size.em * scale;
      let x = size.digitsX * scale;
      const bottom = (size.haze + size.digitsY) * scale;
      pen.imageSmoothingQuality = "high";
      Array.from(digits).forEach(function (one) {
        const at = PLATES[one];
        if (!at) return;
        pen.drawImage(steel, at[0] * k, at[1] * k, at[2] * k, HIGH * k, x - SIDE * em, bottom - HIGH / EM * em, at[2] / EM * em, HIGH / EM * em);
        x += (at[3] - TIGHT) * em;
      });
    }

    function send() {
      if (surface) {
        surface.picture("uMeat", meat).picture("uLit", lit);
        surface.set({ uZoom: zoom, uKick: [kick.x, kick.reach, kick.power] });
      } else if (flat) paintFlat();
    }

    // ---- laying on and lifting off

    function step(now) {
      frame = 0;
      const t = now - move.began;
      let busy = false;
      const ease = function (v) { v = Math.min(1, Math.max(0, v)); return 1 - Math.pow(1 - v, 3); };
      zoom = move.from + (move.to - move.from) * ease(t / 340);
      lying = move.list.filter(function (one) {
        const v = (t - one.wait) / one.ms;
        if (v < 1) busy = true;
        if (one.how === "on") {                       // set down: it falls the last bit
          const u = Math.min(1, Math.max(0, v));
          Object.assign(one, one.end, { up: 74 * size.s * (1 - u * u), a: Math.min(1, u * 3) });
          if (u >= 1 && !one.done) { one.done = true; flare(one.x, one.end.k); }
        } else if (one.how === "off") {
          const u = ease(v);
          Object.assign(one, { up: 80 * size.s * u, a: 1 - u });
          return v < 1;
        } else {
          const u = ease(v);
          ["x", "y", "k"].forEach(function (name) { one[name] = one.start[name] + (one.end[name] - one.start[name]) * u; });
          one.up = Math.sin(Math.PI * u) * Math.min(26 * size.s, Math.hypot(one.end.x - one.start.x, one.end.y - one.start.y) * 0.18);
          one.a = 1;
        }
        return true;
      });
      paintMeat();
      send();
      if (busy) frame = root.requestAnimationFrame(step);
      else move = null;
    }

    function flare(x, k) {
      kick = { x: x, reach: 150 * size.s * k, power: 1 };
      wake();
    }

    function load(n, quiet) {
      const before = count;
      count = n;
      if (!parts) return;
      const next = plan(n);
      if (frame) root.cancelAnimationFrame(frame);
      frame = 0;
      if (quiet || still() || flat || (before === n && !move)) {
        move = null;
        lying = next.spots;
        zoom = next.zoom;
        paintMeat();
        send();
        return;
      }
      const here = {};
      lying.forEach(function (one) { if (one.how !== "off") here[one.id] = one; });
      let wait = 0;
      const list = next.spots.map(function (end) {
        const old = here[end.id];
        if (old) return { id: end.id, how: "move", start: { x: old.x, y: old.y, k: old.k }, end: end, wait: 0, ms: 340, x: old.x, y: old.y, k: old.k, up: 0, a: 1 };
        wait += 1;
        return Object.assign({ how: "on", end: end, wait: 40 + Math.min(wait * 38, 320), ms: 190 }, end, { a: 0 });
      });
      lying.forEach(function (one) { if (one.id >= n) list.push(Object.assign({}, one, { how: "off", wait: 0, ms: 200 })); });
      move = { began: root.performance.now(), from: zoom, to: next.zoom, list: list };
      frame = root.requestAnimationFrame(step);
      wake();
    }

    // ---- the fire: it moves while somebody is there, and then it rests

    function wake() {
      if (!surface || still()) return;
      clearTimeout(rest);
      rest = setTimeout(function () { rest = 0; }, 6500);
      if (stop) return;
      last = 0;
      stop = surface.run(function (seconds) {
        const past = last ? Math.min(0.1, seconds - last) : 0;
        last = seconds;
        wave += ((rest ? 1 : 0) - wave) * Math.min(1, past * (rest ? 3.5 : 1.6));
        kick.power *= Math.exp(-past * 2.6);
        if (!rest && wave < 0.02 && stop) { wave = 0; kick.power = 0; stop(); stop = null; }
        return { uTime: 40 + seconds * (0.25 + 0.75 * Math.min(1, wave * 1.4)), uWave: wave, uKick: [kick.x, kick.reach, kick.power] };
      });
    }

    function values() {
      return { uS: size.s, uHaze: size.haze, uLedge: size.ledge, uZoom: zoom, uTime: 40, uWave: wave, uKick: [kick.x, kick.reach, kick.power], uPage: [239 / 255, 169 / 255, 47 / 255] };
    }

    // ---- without a graphics chip: the same pieces, laid over each other once

    let bed = null;
    function paintFlat() {
      const own = flat, pen = own.getContext("2d"), dot = size.dpr, wide = size.wide, top = size.haze + size.ledge, s = size.s * zoom;
      own.width = Math.round(wide * dot);
      own.height = Math.round(size.all * dot);
      if (!bed) {
        bed = sheet(parts.coal.width, parts.coal.height);
        const ink = bed.getContext("2d", { willReadFrequently: true });
        ink.drawImage(parts.heat, 0, 0, bed.width, bed.height);
        const heat = ink.getImageData(0, 0, bed.width, bed.height).data;
        ink.drawImage(parts.coal, 0, 0);
        const all = ink.getImageData(0, 0, bed.width, bed.height), c = all.data;
        for (let p = 0; p < c.length; p += 4) {
          const e = Math.pow(heat[p] / 255, 1.25);
          c[p] = Math.min(255, c[p] * 0.75 + 330 * e);
          c[p + 1] = Math.min(255, c[p + 1] * 0.75 + 205 * e * e);
          c[p + 2] = Math.min(255, c[p + 2] * 0.75 + 70 * e * e * e);
        }
        ink.putImageData(all, 0, 0);
      }
      pen.scale(dot, dot);
      const steelTop = pen.createLinearGradient(0, size.haze, 0, top);
      steelTop.addColorStop(0, "#4B4139"); steelTop.addColorStop(0.8, "#2C241F"); steelTop.addColorStop(1, "#0F0B09");
      pen.fillStyle = steelTop;
      pen.fillRect(0, size.haze, wide, size.ledge);
      pen.save();
      pen.beginPath(); pen.rect(0, top, wide, size.all - top); pen.clip();
      const lay_ = function (from, shift) {
        const k = 900 * s / TILE[0], w = 900 * s, h = 236.25 * s, u = from.width / (TILE[0] + 2 * EDGE);
        for (let y = top + shift; y < size.all; y += h) for (let x = 0; x < wide; x += w) pen.drawImage(from, EDGE * u, EDGE * u, TILE[0] * u, TILE[1] * u, x, y, TILE[0] * k + 0.5, TILE[1] * k + 0.5);
      };
      const wall = pen.createLinearGradient(0, top, 0, top + DEEP * s);
      wall.addColorStop(0, "#1D0F0A"); wall.addColorStop(1, "#C84A14");
      pen.fillStyle = wall;
      pen.fillRect(0, top, wide, DEEP * s + 1);
      lay_(bed, DEEP * s);
      lay_(parts.grate, 0);
      pen.restore();
      pen.drawImage(meat, 0, 0, wide, size.all);
      grill.classList.add("is-laid");
    }

    // ---- what the page calls

    function fit() {
      size = measure();
      if (!parts) return;
      paintFeet();
      if (surface) { surface.picture("uPlate", feet); surface.set(values()); }
      load(count, true);
    }

    function number(text) {
      digits = text;
      if (!parts || !size) return;
      size = measure();
      paintFeet();
      if (surface) surface.picture("uPlate", feet);
    }

    /* The pictures come after the words are right. Until then, and if they never come, the still picture stands there. */
    function light(calm) {
      if (tried || !Kit) return;
      tried = true;
      size = measure();
      const small = size.s * (root.devicePixelRatio || 1) < 0.95 ? "-s" : "", plate = root.matchMedia("(max-width: 47.99em) and (max-resolution: 1.4dppx)").matches ? "-s" : "";   // the sheet the style sheet took
      Promise.all([picture("pit" + small), picture("fire" + small), picture("numbers" + plate)]).then(function (got) {
        parts = cut(got[0], got[1]);
        steel = got[2];
        host.classList.add("has-steel");
        size = measure();
        const now = plan(count);
        lying = now.spots;
        zoom = now.zoom;
        paintMeat();
        paintFeet();
        surface = calm || !Kit.gl ? null : Kit.gl(canvas, {
          fragment: FRAGMENT, dpr: 2, values: values(),
          pictures: { uCoal: parts.coal, uHeat: parts.heat, uGrate: parts.grate, uGlint: parts.glint, uMeat: meat, uLit: lit, uPlate: feet }
        });
        if (!surface) return without();
        // The graphics chip can be taken away at any time: then the pit is put together the plain way.
        canvas.addEventListener("webglcontextlost", without);
        canvas.addEventListener("webglcontextrestored", function () { if (flat) { flat.remove(); flat = false; } });
        ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"].forEach(function (name) { root.addEventListener(name, wake, { passive: true }); });
        wake();
      }).catch(function () { host.classList.add("has-still"); });
    }

    function without() {
      if (flat) return;
      flat = document.createElement("canvas");
      flat.className = "laid";
      grill.append(flat);
      paintFlat();
    }

    return { load: load, fit: fit, light: light, number: number };
  }

  root.Pit = { make: make, plates: plates, lay: lay, widthOf: widthOf, FRAGMENT: FRAGMENT };
})(typeof window !== "undefined" ? window : globalThis);
