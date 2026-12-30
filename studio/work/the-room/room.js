/* The room: a picture of the dining room from above, lit by the page.

   Room.draw(svg, shop)       puts a place to tap over every table, with room for the time on its cloth
   Room.light(canvas, shop)   -> { show(lit, ms) -> is the sun in, near(id) }   lit: { level: { t2: 1 }, at: ms or null,
                              hush: true when the rest of the room should step back }
   Room.sunUntil(shop, table, ms)   the last minute the sun is on that table, or null
   Room.spot(plan)            where the top of a table is in the picture: { x, y, w, h }

   The room was modelled once (tools/room.py) and photographed lamp by lamp: one picture with only the bar and the
   kitchen lit, one with only the light from the street, and one for the lamp on each table. Light adds up, so the page
   can switch every lamp by itself. It only says what is true: a lamp on every table that is free, the strongest on the
   chosen one, the sky of that hour in the windows, and the sun where it really is. Nothing in it moves by itself.
   Without WebGL there is one still picture, and a table that is taken is covered with shade. */
(function (root) {
  "use strict";

  const NS = "http://www.w3.org/2000/svg", MINUTE = 60000;
  const VIEW = { x: -16, y: -45, w: 392, h: 570 };       // what the picture shows, in units of the plan, on the floor
  const EYE = 800, MIDDLE = [180, 250];                  // how high the camera hung, and over which spot
  const TOP = 42.6, CUT = 85.7;                          // how high a table is, and where the walls are cut
  const GLASS = [36, 131];                               // from the sill to the head of a window
  const LOWEST = 6 * Math.PI / 180;                      // below this the buildings across the street are in the way
  /* sheet */ const SHEET = {"room":[1254,3457],"base":0.527625,"street":[0.516049,0.8],"s":{"room":0.1,"lamp":0.1,"far":0.12,"street":0.1},"lamps":[{"id":"t1","at":[39.0,-20.0,125.0,125.0],"uv":[0.0,0.527625,0.318979,0.115707],"far":[0.516461,0.000439,0.160494,0.249123]},{"id":"t2","at":[124.0,-20.0,125.0,125.0],"uv":[0.318979,0.527625,0.318979,0.115707],"far":[0.677778,0.000439,0.160494,0.249123]},{"id":"t3","at":[209.0,-20.0,125.0,125.0],"uv":[0.637959,0.527625,0.318979,0.115707],"far":[0.839095,0.000439,0.160494,0.249123]},{"id":"t4","at":[-11.0,80.0,125.0,125.0],"uv":[0.0,0.643332,0.318979,0.115707],"far":[0.516461,0.250439,0.160494,0.249123]},{"id":"t5","at":[-11.0,145.0,125.0,125.0],"uv":[0.318979,0.643332,0.318979,0.115707],"far":[0.677778,0.250439,0.160494,0.249123]},{"id":"t6","at":[-11.0,215.0,125.0,125.0],"uv":[0.637959,0.643332,0.318979,0.115707],"far":[0.839095,0.250439,0.160494,0.249123]},{"id":"t7","at":[-11.0,280.0,125.0,125.0],"uv":[0.0,0.75904,0.318979,0.115707],"far":[0.516461,0.500439,0.160494,0.249123]},{"id":"t8","at":[99.0,80.0,130.0,130.0],"uv":[0.318979,0.75904,0.331738,0.120625],"far":[0.677778,0.500439,0.160494,0.249123]},{"id":"t9","at":[99.0,175.0,130.0,130.0],"uv":[0.650718,0.75904,0.331738,0.120336],"far":[0.839095,0.500439,0.160494,0.249123]},{"id":"t10","at":[99.0,275.0,130.0,130.0],"uv":[0.0,0.879664,0.331738,0.120336],"far":[0.516461,0.750439,0.160494,0.249123]},{"id":"t11","at":[-11.0,385.0,190.0,130.0],"uv":[0.331738,0.879664,0.484848,0.120336],"far":[0.677778,0.750439,0.160494,0.249123]}]}; /* end */

  function make(tag, attrs, words) {
    const node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (name) { node.setAttribute(name, attrs[name]); });
    if (words) node.textContent = words;
    return node;
  }
  function box(className, r, radius) {
    return make("rect", { class: className, x: r.x, y: r.y, width: r.w, height: r.h, rx: radius || 0 });
  }
  function tablesOf(shop) {
    return shop.resources.filter(function (one) { return one.kind === "table" && one.plan; });
  }

  /* A thing that stands higher looks larger and further out. */
  function seen(x, y, high) {
    const k = EYE / (EYE - high);
    return [MIDDLE[0] + (x - MIDDLE[0]) * k, MIDDLE[1] + (y - MIDDLE[1]) * k];
  }
  function spot(plan) {
    const a = seen(plan.x, plan.y, TOP), b = seen(plan.x + plan.w, plan.y + plan.h, TOP);
    return { x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1] };
  }
  function n1(v) { return Math.round(v * 10) / 10; }

  // ---- what lies over the picture

  function draw(svg, shop) {
    const all = make("g", { class: "tables" });
    tablesOf(shop).forEach(function (one) {
      const s = spot(one.plan), round = one.plan.round, cx = n1(s.x + s.w / 2), cy = n1(s.y + s.h / 2);
      const rect = { x: n1(s.x), y: n1(s.y), w: n1(s.w), h: n1(s.h) };
      const w = Math.max(s.w + 8, 60), h = Math.max(s.h + 8, 60), low = one.plan.w > 90 ? 6 : 13;
      const group = make("g", { class: "table" });
      group.dataset.id = one.id;
      group.append(
        box("shade", { x: rect.x - 1, y: rect.y - 1, w: rect.w + 2, h: rect.h + 2 }, round ? rect.w / 2 + 1 : 2),
        box("bare", rect, round ? rect.w / 2 : 2),
        box("ring", { x: n1(rect.x - 5), y: n1(rect.y - 5), w: n1(rect.w + 10), h: n1(rect.h + 10) }, round ? n1(rect.w / 2 + 5) : 6),
        box("slip", { x: cx - 18.5, y: n1(cy + low - 14.5), w: 37, h: 19 }, 1.5),
        make("text", { class: "time", x: cx, y: cy + low }),
        make("text", { class: "name", x: cx, y: cy + low - 1 }, one.name),
        box("hit", { x: n1(cx - w / 2), y: n1(cy - h / 2), w: n1(w), h: n1(h) }, 6)
      );
      all.append(group);
    });
    svg.setAttribute("viewBox", [VIEW.x, VIEW.y, VIEW.w, VIEW.h].join(" "));
    const bar = make("g", { class: "walk-in" });
    shop.room.marks.forEach(function (one) {
      if (one.name === "Bar") bar.append(make("text", { class: "label", x: one.x + one.w / 2 - 9, y: one.y - 20, "text-anchor": "middle" }, "Walk in"));
    });
    svg.replaceChildren(bar, all);
  }

  // ---- the sun

  /* Direction (clockwise from north) and height, in radians. Good to about half a degree, which is a minute or two of light. */
  function sunAt(ms, lat, lon) {
    const r = Math.PI / 180, d = ms / 86400000 + 2440587.5 - 2451545;
    const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = 23.439 * r;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
    const H = (18.697374558 + 24.06570982441908 * d) * 15 * r + lon * r - ra, p = lat * r;
    return {
      alt: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)),
      az: Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(H))
    };
  }

  /* slide: how far the light moves sideways for each step into the room. climb: how much higher it was, a step earlier. */
  function sunIn(shop, ms) {
    const place = shop.light;
    if (!place || !ms) return { slide: 0, climb: 0, alt: -1 };
    const sun = sunAt(ms, place.lat, place.lon), turn = sun.az - place.streetFaces * Math.PI / 180;
    const comes = sun.alt > 0.035 && Math.cos(turn) > 0.2;
    return { slide: comes ? -Math.tan(turn) : 0, climb: comes ? Math.tan(sun.alt) / Math.cos(turn) : 0, alt: sun.alt };
  }

  function sunOn(shop, plan, ms) {
    const sun = sunIn(shop, ms);
    if (!sun.climb || sun.alt < LOWEST) return false;
    const deep = plan.y + plan.h / 2 - shop.room.walls.y, x = plan.x + plan.w / 2 - sun.slide * deep, high = TOP + sun.climb * deep;
    return high > GLASS[0] && high < GLASS[1] && shop.room.windows.some(function (one) { return x > one.x && x < one.x + one.w; });
  }

  function sunUntil(shop, table, ms) {
    if (!sunOn(shop, table.plan, ms)) return null;
    let last = ms;
    while (sunOn(shop, table.plan, last + 5 * MINUTE)) last += 5 * MINUTE;
    return last;
  }

  /* The light of the sky in the windows, from its height in degrees: day, dusk, night with a lamp down the street. */
  const SKY = [[-18, [.016, .013, .017]], [-10, [.020, .028, .090]], [-5, [.055, .100, .270]], [0, [.42, .40, .52]], [7, [1.5, 1.32, 1.18]], [30, [2.6, 2.5, 2.35]]];
  function sky(alt) {
    const d = alt * 180 / Math.PI;
    if (d <= SKY[0][0]) return SKY[0][1];
    for (let i = 1; i < SKY.length; i += 1) {
      if (d < SKY[i][0]) { const k = (d - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]); return SKY[i][1].map(function (v, j) { return SKY[i - 1][1][j] * Math.pow(v / SKY[i - 1][1][j], k); }); }
    }
    return SKY[SKY.length - 1][1];
  }

  // ---- adding the light up

  function f(v) { return Number(v).toFixed(4); }
  function v4(list) { return "vec4(" + list.map(f).join() + ")"; }

  function source(shop) {
    const N = SHEET.lamps.length, room = shop.room, wall = room.walls;
    const cut = function (x0, y0, x1, y1) { const a = seen(x0, y0, CUT), b = seen(x1, y1, CUT); return "a=max(a,rect(p," + v4([a[0], a[1], b[0], b[1]]) + ",px));"; };
    const holes = room.windows.concat([room.door]).map(function (one) { return cut(one.x, wall.y - room.deep, one.x + one.w, wall.y + 4); }).join("");
    return "const int N=" + N + ";uniform sampler2D uRoom,uMore,uStuff;uniform float uLamp[N];uniform vec3 uSky,uSun,uTint;uniform float uHouse,uEv,uKnown;" +
      "const vec4 P[N]=vec4[N](" + SHEET.lamps.map(function (one) { return v4(one.at); }).join() + ");" +
      "const vec4 S[N]=vec4[N](" + SHEET.lamps.map(function (one) { return v4(one.uv); }).join() + ");" +
      "const vec4 F[N]=vec4[N](" + SHEET.lamps.map(function (one) { return v4(one.far); }).join() + ");" +
      "float rect(vec2 p,vec4 r,float e){vec2 d=min(p-r.xy,r.zw-p)/e+.5;return clamp(min(d.x,d.y),0.,1.);}" +
      // how light is written in the pictures: dark parts get most of the room
      "vec3 lit(vec3 c,float s){vec3 y=min(pow(c,vec3(2.4)),vec3(.9935));return s*y/(1.-y);}" +
      // AgX: the curve that keeps a lit lamp from turning into a white hole
      "vec3 film(vec3 x){x=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*x;" +
      "x=(clamp(log2(max(x,vec3(1e-10))),-12.47393,4.026069)+12.47393)/16.5;vec3 b=x*x,q=b*b;" +
      "x=15.5*q*b-40.14*q*x+31.96*q-6.868*b*x+.4298*b+.1191*x-.00232;float l=pow(max(dot(x,vec3(.2126,.7152,.0722)),0.),1.18);x=pow(max(x,vec3(0.)),vec3(1.18));x=l+1.16*(x-l);" +
      "return clamp(mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*x,0.,1.);}" +
      "vec4 stuff(vec2 p,float k){vec2 q=(p-vec2(" + f(VIEW.x) + "," + f(VIEW.y) + "))/vec2(" + f(VIEW.w) + "," + f(VIEW.h) + ");return textureLod(uStuff,vec2((q.x+k)*.5,q.y),0.);}" +
      "vec2 seen(vec3 a){return vec2(180.,250.)+(a.xy-vec2(180.,250.))*" + f(EYE) + "/(" + f(EYE) + "-a.z);}" +
      "void main(){vec2 p=vec2(" + f(VIEW.x) + "," + f(VIEW.y) + ")+uv*vec2(" + f(VIEW.w) + "," + f(VIEW.h) + ");float px=" + f(VIEW.w) + "/(uSize.x*uDpr);" +
      "float a=0.;" + cut(wall.x, wall.y, wall.x + wall.w, wall.y + wall.h) + holes +
      "if(a<=0.){o=vec4(0.);return;}" +
      "float lod=max(0.,log2(" + f(SHEET.room[0]) + "/(uSize.x*uDpr))-.35),lom=max(0.,lod-1.);" +
      "vec3 c=uHouse*lit(textureLod(uRoom,uv*vec2(1.," + f(SHEET.base) + "),lod).rgb," + f(SHEET.s.room) + ");" +
      "c+=uSky*lit(textureLod(uMore,uv*vec2(" + f(SHEET.street[0]) + "," + f(SHEET.street[1]) + "),lom).rgb," + f(SHEET.s.street) + ");" +
      "for(int i=0;i<N;i++){float k=uLamp[i];if(k<.002)continue;" +
      // a filament that is only just warm is orange
      "vec3 w=k*mix(vec3(1.,.52,.22),vec3(1.),smoothstep(0.,.75,k))*uTint;vec2 q=(p-P[i].xy)/P[i].zw;vec2 e=min(q,1.-q)*P[i].zw/16.;float s=smoothstep(0.,1.,min(e.x,e.y));" +
      "if(s<1.)c+=(1.-s)*w*lit(textureLod(uMore,F[i].xy+uv*F[i].zw,0.).rgb," + f(SHEET.s.far) + ");" +
      "if(s>0.)c+=s*w*lit(textureLod(uRoom,S[i].xy+q*S[i].zw,lod).rgb," + f(SHEET.s.lamp) + ");}" +
      "if(uSun.z*uKnown>0.){float z=stuff(p,1.).r*" + f(CUT) + ";vec2 g=vec2(180.,250.)+(p-vec2(180.,250.))*(" + f(EYE) + "-z)/" + f(EYE) + ";float deep=g.y-" + f(wall.y) + ",x=g.x-uSun.x*deep,h=z+uSun.y*deep,s=0.,b=.5+deep*.012;" +
      room.windows.map(function (one) { return "s+=smoothstep(-b,b,x-" + f(one.x + 1) + ")*smoothstep(-b,b," + f(one.x + one.w - 1) + "-x)*mix(.35,1.,smoothstep(.6+b*.4,.8+b,abs(x-" + f(one.x + one.w / 2) + ")));"; }).join("") +
      "s*=smoothstep(-b,b,h-" + f(GLASS[0]) + ")*smoothstep(-b,b," + f(GLASS[1]) + "-h);" +
      "if(s>.01&&deep>0.)for(int i=1;i<=18;i++){float k=float(i)*3.2;vec3 t=vec3(g.x-uSun.x*k,g.y-k,z+uSun.y*k);if(t.z>" + f(CUT) + "||t.y<" + f(wall.y) + ")break;s*=1.-smoothstep(1.,5.+k*.06,stuff(seen(t),1.).r*" + f(CUT) + "-t.z);}" +
      "vec3 m=pow(stuff(p,0.).rgb,vec3(2.2));c+=m*s*uKnown*uSun.z*mix(vec3(1.,.46,.18),vec3(1.,.80,.58),smoothstep(.10,.55,uSun.z*.3));}" +
      "o=vec4(dither(film(c*exp2(uEv))),1.)*a;}";
  }

  function picture(src) {
    return new Promise(function (done, fail) { const img = new Image(); img.decoding = "async"; img.onload = function () { done(img); }; img.onerror = fail; img.src = src; });
  }
  function less() { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }

  function light(canvas, shop) {
    const place = canvas.parentNode.parentNode, ids = SHEET.lamps.map(function (one) { return one.id; });
    let surface = null, goal = null, now = null, stop = null, close = null, sunny = false;

    function still() {
      if (place.classList.contains("is-still")) return;
      const img = new Image();
      img.className = "still"; img.alt = ""; img.src = "img/still.webp";
      canvas.before(img);
      place.classList.add("is-still", "is-lit");
    }

    function want(lit) {
      const sun = sunIn(shop, lit.at), day = Math.max(0, Math.min(1, (sun.alt * 180 / Math.PI + 1) / 12));
      return {
        uLamp: ids.map(function (id) { return (lit.level[id] || 0) * (id === close && lit.level[id] ? 1.3 : 1); }), uSky: sky(sun.alt), uHouse: lit.hush ? .6 : 1,
        uSun: [sun.slide, sun.climb, sun.climb && sun.alt >= LOWEST ? 5.2 * Math.sin(sun.alt) + .25 : 0], uTint: [1, 1, 1], uEv: .42 - 1.15 * day
      };
    }

    /* Every lamp has its own moment: the ones that go out go at once, the ones that come on follow one another. */
    function go(next, ms) {
      if (!surface) return;
      if (stop) { stop(); stop = null; }
      const from = now, to = next;
      if (!from || !ms || less()) { now = to; surface.set(to); return; }
      let nth = 0;
      const wait = to.uLamp.map(function (v, i) { return v > from.uLamp[i] + .02 && from.uLamp[i] < .02 ? 55 * nth++ : 0; });
      const whole = ms + 55 * nth, began = performance.now();
      function part(t) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3); }
      function between(a, b, k) { return Array.isArray(b) ? b.map(function (v, i) { return a[i] + (v - a[i]) * k; }) : a + (b - a) * k; }
      stop = surface.run(function () {
        const t = performance.now() - began, k = part(t / whole), at = {};
        Object.keys(to).forEach(function (name) { at[name] = between(from[name], to[name], k); });
        at.uLamp = to.uLamp.map(function (v, i) { const c = part((t - wait[i]) / ms); return from.uLamp[i] + (v - from.uLamp[i]) * (v > from.uLamp[i] ? c * c : c); });
        at.uSun = [to.uSun[0], to.uSun[1], from.uSun[2] ? between(from.uSun[2], to.uSun[2], k) : to.uSun[2] * k];
        now = at;
        if (t >= whole && stop) { stop(); stop = null; now = to; }
        return at;
      });
    }

    if (!root.CoreKit || !root.CoreKit.gl || !document.createElement("canvas").getContext("webgl2")) still();
    else Promise.all([picture("img/room.webp"), picture("img/more.webp")]).then(function (both) {
      if (!canvas.isConnected) return;
      surface = root.CoreKit.gl(canvas, { fragment: source(shop), mips: true, values: { uLamp: ids.map(function () { return 0; }), uSun: [0, 0, 0], uKnown: 0 }, pictures: { uRoom: both[0], uMore: both[1] } });
      if (!surface) return still();
      place.classList.add("is-lit");
      const first = goal || want({ level: {}, at: null });
      now = Object.assign({}, first, { uLamp: ids.map(function () { return 0; }) });
      surface.set(now);
      if (sunny) stuff();
      go(first, 700);
    }, still);

    let asked = false;
    function stuff() {                                   // what everything is made of and how high it is: only needed when the sun is in
      if (asked || !surface) return;
      asked = true;
      picture("img/stuff.webp").then(function (img) {    // no sun before it is here: without it the shader has no floor to lay the light on
        surface.picture("uStuff", img);
        surface.to({ uKnown: 1 }, 400);
      }, function () {});
    }

    let last = null;
    return {
      show: function (lit, ms) {
        last = lit; goal = want(lit); sunny = goal.uSun[2] > 0;
        if (sunny) stuff();
        go(goal, ms);
        return sunny;
      },
      /* The lamp under the pointer burns a little brighter. */
      near: function (id) {
        if (close === id || !last) return;
        close = id; goal = want(last); go(goal, 220);
      }
    };
  }

  root.Room = { draw: draw, light: light, sunUntil: sunUntil, spot: spot, view: VIEW, make: make };
})(window);
