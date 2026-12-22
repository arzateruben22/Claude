/* The room: the floor plan as a drawing, and the light that falls in it.

   Room.draw(svg, shop)       draws the walls, the bar and every table from shop.room and resources[].plan
   Room.light(canvas, shop)   -> { show(lit, ms) -> is the sun in } or null without WebGL. lit: { level: { t2: 1 }, at: ms or null }
   Room.sunUntil(shop, table, ms)   the last minute the sun is on that table, or null

   The light only says what is true: a lamp over every table that is free, the strongest over the chosen one, and the
   sun where it really is at that hour. Nothing in it moves by itself. */
(function (root) {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const TOP = 24;                 // room above the street wall for the word "Street"
  const HEAD = 95;                // how high the windows reach, in plan units
  const MINUTE = 60000;
  const LOWEST = 6 * Math.PI / 180;   // below this the buildings across the street are in the way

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

  // ---- the drawing

  function chair(plan, side, nth, of) {
    const long = 20, thin = 7, gap = 4;
    const across = side === "t" || side === "b";
    const middle = (across ? plan.x + plan.w * (nth + 1) / (of + 1) : plan.y + plan.h / 2) - long / 2;
    if (side === "l") return { x: plan.x - gap - thin, y: middle, w: thin, h: long };
    if (side === "r") return { x: plan.x + plan.w + gap, y: middle, w: thin, h: long };
    if (side === "t") return { x: middle, y: plan.y - gap - thin, w: long, h: thin };
    return { x: middle, y: plan.y + plan.h + gap, w: long, h: thin };
  }

  /* One table: its chairs, the bare outline, the cloth that is laid when it is free, and the ring of the chosen one. */
  function tableNode(plan) {
    const group = make("g", {});
    const seen = {};
    (plan.chairs || "").split("").forEach(function (side) {
      const of = plan.chairs.split(side).length - 1;
      seen[side] = (seen[side] || 0) + 1;
      group.append(box("chair", chair(plan, side, seen[side] - 1, of), 2));
    });
    const radius = plan.round ? plan.w / 2 : 3;
    const ring = { x: plan.x - 5, y: plan.y - 5, w: plan.w + 10, h: plan.h + 10 };
    group.append(box("bare", plan, radius), box("cloth", plan, radius), box("ring", ring, plan.round ? radius + 5 : 7));
    return group;
  }

  function draw(svg, shop) {
    const room = shop.room, wall = room.walls, door = room.door;
    const right = wall.x + wall.w, foot = wall.y + wall.h, hinge = door.x + door.w;
    const still = make("g", { class: "house" });
    still.append(
      make("path", { class: "wall", d: "M" + hinge + " " + wall.y + "H" + right + "V" + foot + "H" + wall.x + "V" + wall.y + "H" + door.x }),
      make("path", { class: "thin", d: "M" + door.x + " " + wall.y + "v" + door.w + "M" + hinge + " " + wall.y + "a" + door.w + " " + door.w + " 0 0 1 " + -door.w + " " + door.w })
    );
    room.windows.forEach(function (one) {
      still.append(box("glass", { x: one.x, y: wall.y - 4, w: one.w, h: 8 }), make("path", { class: "thin", d: "M" + one.x + " " + wall.y + "h" + one.w }));
    });
    room.benches.forEach(function (one) { still.append(box("bench", one, 2)); });
    room.stools.forEach(function (one) { still.append(make("circle", { class: "stool", cx: one.x, cy: one.y, r: one.r })); });
    room.marks.forEach(function (one) {
      if (one.name === "Bar") still.append(box("bar", one, 4));
      else {
        still.append(make("path", { class: "thin", d: "M" + one.x + " " + foot + "V" + one.y + "H" + right }));
        still.append(make("text", { class: "label", x: one.x + one.w / 2, y: one.y + one.h / 2 + 5, "text-anchor": "middle" }, one.name));
      }
    });
    const bar = room.marks.find(function (one) { return one.name === "Bar"; });
    if (bar) still.append(make("text", { class: "label", x: bar.x + bar.w / 2 - 3, y: bar.y - 10, "text-anchor": "middle" }, "Walk in"));
    still.append(
      make("text", { class: "label", x: door.x + 4, y: door.y + door.w + 20 }, "Door"),
      make("text", { class: "label", x: room.w / 2, y: wall.y - 15, "text-anchor": "middle" }, "Street")
    );
    const all = make("g", { class: "tables" });
    tablesOf(shop).forEach(function (one) {
      const plan = one.plan, group = tableNode(plan);
      const w = Math.max(plan.w + 8, 56), h = Math.max(plan.h + 8, 56);
      group.setAttribute("class", "table");
      group.dataset.id = one.id;
      group.append(
        make("text", { class: "time", x: plan.x + plan.w / 2, y: plan.y + plan.h / 2 + 6 }),
        make("text", { class: "label name", x: plan.x + plan.w / 2, y: plan.y + plan.h / 2 + 5, "text-anchor": "middle" }, one.name),
        box("hit", { x: plan.x + (plan.w - w) / 2, y: plan.y + (plan.h - h) / 2, w: w, h: h }, 6)
      );
      all.append(group);
    });
    svg.setAttribute("viewBox", "0 " + -TOP + " " + room.w + " " + (room.h + TOP));
    svg.replaceChildren(still, all);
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

  /* What reaches the floor: how far it slides sideways for each step into the room, and how high the sun is. */
  function sunIn(shop, ms) {
    const place = shop.light;
    if (!place || !ms) return { slide: 0, alt: 0 };
    const sun = sunAt(ms, place.lat, place.lon), turn = sun.az - place.streetFaces * Math.PI / 180;
    return sun.alt > 0.035 && Math.cos(turn) > 0.2 ? { slide: -Math.tan(turn), alt: sun.alt } : { slide: 0, alt: 0 };
  }

  function sunOn(shop, plan, ms) {
    const sun = sunIn(shop, ms);
    if (sun.alt < LOWEST) return false;
    const x = plan.x + plan.w / 2, deep = plan.y + plan.h / 2 - shop.room.walls.y;
    if (deep > HEAD / Math.tan(sun.alt)) return false;
    const glass = x - sun.slide * deep;
    return shop.room.windows.some(function (one) { return glass > one.x && glass < one.x + one.w; });
  }

  function sunUntil(shop, table, ms) {
    if (!sunOn(shop, table.plan, ms)) return null;
    let last = ms;
    while (sunOn(shop, table.plan, last + 5 * MINUTE)) last += 5 * MINUTE;
    return last;
  }

  // ---- the light

  function number(n) { return Number(n).toFixed(1); }

  function source(shop, tables) {
    const room = shop.room, wall = room.walls;
    const kitchen = room.marks.find(function (one) { return one.name === "Kitchen"; });
    const shapes = tables.map(function (one) {
      const p = one.plan;
      return "vec4(" + [p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.round ? -p.h / 2 : p.h / 2].map(number).join() + ")";
    });
    return "const int N=" + tables.length + ";uniform float uLamp[N];uniform vec2 uSun;const vec4 T[N]=vec4[N](" + shapes.join() + ");" +
      "float edge(vec2 p,vec4 t){vec2 q=p-t.xy;if(t.w<0.)return length(q)-t.z;vec2 d=abs(q)-t.zw+3.;return length(max(d,0.))+min(max(d.x,d.y),0.)-3.;}" +
      // back along the sun to the glass: is this spot of floor behind a window, a mullion or the wall?
      "float pane(vec2 p,float a,float b){float k=p.y-" + number(wall.y) + ";float x=p.x-uSun.x*k,s=1.4*(1.+k*.007),m=(a+b)*.5;" +
      "return smoothstep(a-s,a+s,x)*smoothstep(b+s,b-s,x)*mix(.4,1.,smoothstep(.7+s*.3,1.5+s*.6,abs(x-m)));}" +
      "void main(){vec2 p=vec2(uv.x*" + number(room.w) + ",uv.y*" + number(room.h + TOP) + "-" + number(TOP) + ");" +
      "float px=" + number(room.w) + "/uSize.x;" +
      "float inside=step(" + number(wall.x) + ",p.x)*step(p.x," + number(wall.x + wall.w) + ")*step(" + number(wall.y) + ",p.y)*step(p.y," + number(wall.y + wall.h) + ");" +
      "if(inside<.5){o=vec4(0.);return;}" +
      (kitchen ? "float dining=1.-step(" + number(kitchen.x) + ",p.x)*step(" + number(kitchen.y) + ",p.y);" : "float dining=1.;") +
      // floorboards, seen only where there is light on them
      "float n=floor(p.x/11.),side=fract(p.x/11.)*11.;float cut=hash(vec2(n,3.))*92.;float row=floor((p.y+cut)/92.);" +
      "float board=.9+.2*hash(vec2(n,row));float seam=min(min(side,11.-side),abs(fract((p.y+cut)/92.)*92.-.0));" +
      "board*=mix(.72,1.,smoothstep(0.,max(.7,px),seam));board*=.95+.1*noise(vec2(p.x*1.1,p.y*.05)+n*7.);" +
      "float glow=0.,core=0.,shade=1.;for(int i=0;i<N;i++){vec2 q=p-T[i].xy;q.x/=max(1.,T[i].z/27.);float d=dot(q,q);" +
      "glow+=uLamp[i]*exp(-d/5000.);core+=uLamp[i]*exp(-d/1500.);shade*=mix(1.,smoothstep(-3.,9.,edge(p-vec2(0.,1.5),T[i])),.62*min(uLamp[i],1.));}" +
      "vec3 wall=vec3(.420,.114,.180);vec3 c=wall*.58*mix(1.,board,.35);" +
      "c+=dining*board*shade*(vec3(.40,.165,.085)*glow*.42+vec3(.80,.40,.19)*core*.36);" +
      "if(uSun.y>0.){float deep=p.y-" + number(wall.y) + ",reach=" + number(HEAD) + "/tan(uSun.y);" +
      "float s=0.;" + room.windows.map(function (one) { return "s+=pane(p," + number(one.x + 2) + "," + number(one.x + one.w - 2) + ");"; }).join("") +
      "s*=smoothstep(reach+2.+reach*.03,reach-2.-reach*.03,deep);float day=smoothstep(0.,.5,uSun.y);" +
      "vec3 warm=mix(vec3(1.,.40,.15),vec3(1.,.74,.50),day);" +
      "c+=dining*(board*warm*s*.34+wall*.6*day*exp(-deep/170.));}" +
      "o=vec4(dither(c),1.);}";
  }

  function light(canvas, shop) {
    const tables = tablesOf(shop);
    if (!root.CoreKit || !root.CoreKit.gl) return null;
    const surface = root.CoreKit.gl(canvas, {
      fragment: source(shop, tables),
      values: { uLamp: tables.map(function () { return 0; }), uSun: [0, 0] }
    });
    if (!surface) return null;
    return {
      show: function (lit, ms) {
        const sun = sunIn(shop, lit.at);
        const lamp = sun.alt ? Math.max(0.12, 1 - sun.alt * 2.4) : 1;     // lamps hardly show while the sun is in
        surface.to({
          uLamp: tables.map(function (one) { return (lit.level[one.id] || 0) * lamp; }),
          uSun: [sun.slide, sun.alt]
        }, ms);
        return sun.alt > 0;
      }
    };
  }

  root.Room = { draw: draw, light: light, sunUntil: sunUntil, tableNode: tableNode, make: make };
})(window);
