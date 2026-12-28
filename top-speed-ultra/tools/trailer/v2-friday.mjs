// Friday Night in OC. Every generator is evaluated as standalone source by walk.mjs.
// Shoot vertical all the way through. Eyelines stay on the same side of the door.
const portrait = { size: '1080x1920', dpr: 2, promo: true, quality: 'ultra', car: 'rossini-scarlatta' };
const chad = { ...portrait, settings: { character: 'chad', packTest: true }, time: 'night' };
const bar = {
  venue: 'stoppage', crowd: 1,
  hide: '#hud, .hud, .panel, .toast, #toast, #stick, #actions, #place, #credit, #fade, #idCard, #chatBox, [data-passport], #caption, #chips',
};
const street = {
  ...portrait, cam: 'chase', hud: false, warm: 0, settle: 30,
  hide: '.hud, .tbar, .hud-assists, [class*="toast"], .notices, .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt, .venue-park, .street-prompt, .pintro, .tag-hud, .tag-result',
  // One night for the whole film: the bar's own clock says Friday 21:00, so the streets are dark too.
  time: 'night',
  weather: 'clear', density: 'light', mode: 'pursuit', street: 'Anaheim: Harbor Blvd',
};
// Keep the moving cars on the game's sky reflection. A live local probe
// intermittently blackens both vehicles under software WebGL.
const skyReflection = "(g) => { g.probeOff = true; return { skyReflection: true }; }";
export const FRIDAY = [
  { id: 'fr-door', ...chad, time: 'sunset', frames: 135, seed: 3304,
    onfoot: { ...bar, run: function* (w) {
      const h = w.h, ask = () => w.note(h.say('Do you know who I am?', 'guard').reply);
      const p = (u,v,y) => { const [x,z] = w.at(u,v); return [x,y,z]; };
      const guard = w.at(9.4,17.035);
      w.clock('Thu',16.95);
      w.stand(w.at(9.55,18.76),guard);
      w.track.chad = 'me'; w.track.guard = () => guard;
      const angles = [
        [21, [p(10.20,18.70,1.44),p(9.48,17.09,1.43)], [p(10.04,18.37,1.49),p(9.46,17.09,1.47)]],
        [36, [p(10.25,17.45,1.40),p(9.59,18.67,1.47)], [p(10.05,17.72,1.46),p(9.59,18.67,1.54)]],
        [57, [p(9.84,18.27,1.52),p(9.46,17.10,1.53)], [p(9.79,18.18,1.54),p(9.46,17.10,1.54)]],
        [21, [p(9.78,17.65,1.50),p(9.54,18.67,1.60)], [p(9.75,17.73,1.51),p(9.54,18.67,1.61)]],
      ];
      // The bar's camera sees from 5 cm to 2.6 km, so the far hills share one depth step with the towers and tear
      // into stripes. Nothing stands within 30 cm of this lens: start there. The game's file stays as it is.
      let top = h.yourCarGroup(), eye; while (top.parent) top = top.parent;
      top.traverse(o => { if (o.isMesh) { const old = o.onBeforeRender;
        o.onBeforeRender = function (r,sc,c,...z) { if (c.isPerspectiveCamera && c.far > 2000) eye = c; return old.call(this,r,sc,c,...z); }; } });
      const near = v => { if (!eye) throw Error('no camera'); eye.near = v; eye.updateProjectionMatrix(); };
      w.lens(...angles[0][1]); w.ready(); yield { skip: 12 };
      ask(); yield { skip: 55, pace: 2 };
      let f = 0;
      for (const [n,a,b] of angles) {
        w.lens(...a); w.ready();
        near(n === 36 || f === 114 ? 0.3 : 0.05);     // only on Chad: the guard's own angles keep the hands near the lens
        for (let i = 0; i < n; ++i, ++f) {
          if (f === 67) ask();
          w.push(a,b,i/(n-1));
          yield {};
        }
      }
    } }, note: 'He expects the guard to know him.' },

  { id: 'fr-fans', ...chad, frames: 120, seed: 3305,
    onfoot: { ...bar, run: function* (w) {
      const h = w.h;
      w.friday(); h.view('third');
      if (!h.fanStage(5)) throw Error('no space for the fan club');
      w.track.chad = 'me'; w.ready(); yield { skip: 12 };
      const mark = w.me(), forward = w.by(4,0,0), facing = w.headings();
      const candidates = h.fanEligible().map(q => ({ id: q.id, p: [q.x,q.z], seated: q.seated }));
      // Pick a clear sightline from the same nearest four guests the game will consider.
      let best;
      for (const du of [0,1.1,-1.1]) for (const dv of [0,1.1,-1.1]) {
        const pos = h.go(mark[0]+du,mark[1]+dv);
        if (!pos) continue;
        const from = [pos.x,pos.z];
        const nearest = candidates.map(c => ({ ...c, d: w.dist(c.p,from) })).sort((a,b) => a.d-b.d);
        for (const {id,p,d,seated} of nearest.slice(0,4)) {
          if (d < 2 || d > 9 || !facing.has(id)) continue;
          const dx = (from[0]-p[0])/d, dz = (from[1]-p[1])/d;
          const angle = Math.abs(w.turn(Math.atan2(dx,dz)-facing.get(id)));
          const cost = Math.max(0,angle-1.4)*3 + Math.max(0,0.6-angle) + (seated ? 1 : 0)
            + d*0.05 + Math.hypot(du,dv)*0.136;
          if (!best || best.cost > cost) best = {id,p,from,dx,dz,cost};
        }
      }
      if (!best) throw Error('no close-up with a view of Chad');
      const {id,p,from,dx,dz} = best;
      h.go(...from); w.face(forward); w.ready(); yield { skip: 4 };
      w.track.fan = id;
      const close = (d,slide) => [
        [p[0]+dx*d-dz*slide,1.59,p[1]+dz*d+dx*slide],
        [p[0]-dz*0.06,1.50,p[1]+dx*0.06],
      ];
      w.clear(close(1.39,0.14)[0],p,0.45,[id]);
      w.lens(...close(1.39,0.14)); w.ready(); yield { skip: 4 };
      w.note('watch '+h.fanPress()); yield { skip: 7 };
      for (let f=0; f<42; ++f) {
        w.push(close(1.39,0.14),close(1.12,-0.03),f/41);
        yield { pace: 0.47 };
      }
      h.view('first');
      const fans = h.fans().fans;
      w.note('selected '+id+', club '+fans.map(f => f.id).join(', '));
      const clear = eye => fans.every(fan => {
        const x = fan.x, z = fan.z, u = (fan.place?.x ?? x)-x, v = (fan.place?.z ?? z)-z;
        const t = Math.min(1,Math.max(0,((eye[0]-x)*u+(eye[2]-z)*v)/Math.max(1e-6,u*u+v*v)));
        return w.dist([x+u*t,z+v*t],eye)>1;
      });
      const wide = d => [w.by(-d,0,1.78),w.by(3,0,1.30)];
      const back = [1.3,1,0.65].find(d => clear(wide(d)[0]) && w.seen(wide(d)[0],w.by(1,0,1.45))) ?? 0.6;
      const a = wide(back), b = wide(back-0.32);
      w.clear(a[0],w.by(0.4,0,1.45),0.5,fans.map(f => f.id));
      w.lens(...a); w.ready();
      for (let f=0; f<78; ++f) {
        w.push(a,b,f/77);
        yield { pace: f<42 ? 2 : 1 };
      }
      w.note('phones '+h.fans().phones+', flashes '+h.fans().flashesDrawn);
    } }, note: 'One fan recognises him. Now they all do.' },

  // The photograph itself: what her phone saw. One frame of it is printed at 8.23 s.
  { id: 'fr-print', ...chad, frames: 4, seed: 3306,
    onfoot: { ...bar, run: function* (w) {
      const h = w.h;
      w.friday(); h.view('third');
      if (!h.fanStage(5)) throw Error('no space for the fan club');
      w.track.chad = 'me'; w.ready(); yield { skip: 12 };
      const phone = [w.by(1.42,0.30,1.62),w.by(0,0.02,1.43)];
      w.lens(...phone); w.ready();
      w.note('press '+h.fanPress());
      yield { skip: 14 };
      for (let f=0; f<4; ++f) { w.lens(...phone); yield { pace: 0.5 }; }    // (the others reach him right after)
    } }, note: 'Her picture of him.' },

  { id: 'fr-goal', ...chad, frames: 182, seed: 3310,
    onfoot: { ...bar, run: function* (w) {
      const h = w.h;
      // Friday of week 51. Account for pre-roll to put the fixture goal on the downbeat.
      // The evening's featured match has finished. Follow the 21:00 broadcast.
      const fixture = h.tv('Fri',51).fixtures.find(x => x.ko%1440===1260 && x.home==='CGS' && x.away==='HBL');
      const goal = fixture?.events.find(e => e.kind==='goal' && e.team==='HBL' && e.score[1]===2);
      if (!goal) throw Error('No matching Friday fixture');
      const from = (goal.t%1440-(82+15+3)/1800)/60;
      const p = (u,v,y) => { const [x,z] = w.at(u,v); return [x,y,z]; };
      w.friday(from);
      w.stand(w.at(25.35,6.25),w.at(30,6.35)); w.track.chad = 'me';
      w.supporters('HBL',from);
      const crowd = [p(27,9.7,2.12),p(22.6,7.7,1.36)];
      const pose = [w.by(1.85,-0.28,1.36),w.by(0,-0.04,1.39)];
      const screen = [p(25.95,8.67,2.13),p(29.74,9.65,2.41)];
      const cheer = [p(27.6,6.64,2.34),p(23.5,6.3,1.17)];
      const deadpan = [w.by(1.17,-0.09,1.56),w.by(0,0,1.59)];
      w.clear(crowd[0],w.at(25.4,8.9),0.34);
      w.clear(pose[0],w.me(),0.67);
      w.clear(screen[0],w.at(26.6,8.85),0.32);
      w.lens(...crowd); w.ready(); yield { skip: 15 };
      const shot = function* (n,a,b,pressAt=-1) {
        w.lens(...a); w.ready();
        for (let i=0; i<n; ++i) {
          if (i === pressAt) w.note('glasses '+h.fanPress());
          w.push(a,b,i/(n-1));
          yield {};
        }
      };
      // The first frame after a skip can come back cleared: one frame more, which the cut leaves out.
      yield* shot(34,crowd,[p(26.52,9.14,1.93),p(22.6,7.3,1.41)],24);    // he works the shades; the heart eyes come on in the next angle
      yield* shot(48,pose,[w.by(1.27,0.02,1.46),w.by(0,0,1.58)]);
      // Send the fans back before they walk into the lens. His pose drops with it.
      w.note('back '+h.fanPress());
      w.lens(...screen); w.ready(); yield { skip: 24 };
      const live = h.tv();
      const game = live.fixtures.find(x => x.id===fixture.id);
      if (!game || live.big!==fixture.channel ||
          live.now.T<goal.t || (live.now.T-goal.t)*60>1.5 ||
          String(game.score)!==String(goal.score))
        throw Error('The TV cut missed the goal');
      w.note('goal '+JSON.stringify(game.score));
      yield* shot(34,screen,[p(26.34,9.03,2.22),p(29.74,9.65,2.43)]);
      yield* shot(39,cheer,[p(27.05,6.28,2.14),p(23.5,6.24,1.27)]);
      yield* shot(27,deadpan,[w.by(1.08,-0.04,1.57),w.by(0,0,1.59)]);
    } }, note: 'He takes the applause. Look up.' },

  { id: 'fr-siren', ...street, frames: 30, seed: 3311, clock: 2, pace: 0.74,
    at: { city: [-6597,-9306,-2.95], s: 42, v: 0 }, drive: { stand: true }, unit: { back: -37, v: 16 },
    rig: { on: 'city', keys: [
      { f: 0, at: [-6586.6,3.65,-9340.8], look: [-6615.8,2.5,-9343.6], fov: 54 },
      { f: 29, at: [-6586.6,3.4,-9341.3], look: [-6615.8,2.35,-9343], fov: 54 },
    ] }, note: 'A siren outside Vega & Vinnie’s' },

  { id: 'fr-wing', ...chad, frames: 45, seed: 3315,
    onfoot: { ...bar, run: function* (w) {
      const h = w.h, stick = { x: 0, y: 1, run: true };
      w.friday();
      const car = h.lotWorld().driver, door = h.yourCar().door;
      let nx = Math.sin(car.face), nz = Math.cos(car.face);
      if ((door.x-car.x)*nz-(door.z-car.z)*nx < 0) { nx *= -1; nz *= -1; }
      const p = (ahead,left,y) => {
        const x = door.x+nx*ahead+nz*left, z = door.z+nz*ahead-nx*left;
        return y == null ? [x,z] : [x,y,z];
      };
      w.stand(p(-3.9,0),p(2,0));
      w.track.chad = 'me';
      const a = [p(3.0,1.62,1.22),p(-1.3,-0.30,1.38)];
      const b = [p(1.95,1.30,1.26),p(-0.25,-0.30,1.34)];
      w.clear(a[0],w.me(),0.68);
      // The bar's warm light on his face and the red door: two of the venue's own lamps, copied for this shot only.
      const group = h.yourCarGroup(), scene = group.parent;
      let lamp; scene.traverse(o => { if (o.isPointLight && !lamp) lamp = o; });
      if (!lamp) for (let s = scene; s; s = s.parent) s.traverse(o => { if (o.isPointLight && !lamp) lamp = o; });
      if (!lamp) throw Error('no lamp to copy');
      const light = (ahead,left,y,colour,power) => {
        const [x,z] = p(ahead,left), l = lamp.clone();
        // the car's own frame is the game's, turned: put the lamp down by its distance from the car
        l.position.copy(group.position); l.position.x += x-car.x; l.position.z += z-car.z; l.position.y += y;
        l.color.set(colour); l.intensity = power; l.distance = 9; l.decay = 2; l.visible = true; l.castShadow = false;
        group.parent.add(l);
      };
      light(1.5,2.3,2.3,'#ffc78a',26);
      light(-2.6,1.9,2.4,'#ffb36b',14);
      // The bar's camera sees from 5 cm to 2.6 km, so the far hills share one depth step with the towers and tear
      // into stripes. Nothing stands within 30 cm of this lens: start there. The game's file stays as it is.
      let top = h.yourCarGroup(), eye; while (top.parent) top = top.parent;
      top.traverse(o => { if (o.isMesh) { const old = o.onBeforeRender;
        o.onBeforeRender = function (r,sc,c,...z) { if (c.isPerspectiveCamera && c.far > 2000) eye = c; return old.call(this,r,sc,c,...z); }; } });
      const near = v => { if (!eye) throw Error('no camera'); eye.near = v; eye.updateProjectionMatrix(); };
      // The street map's parking surface lies 8 mm over the lot's own asphalt and hides its lamp light up to one
      // straight edge in front of the car. For this shot it goes just under the asphalt.
      let laid = 0; top.traverse(o => { if (o.name === 'near-roads') { o.position.y -= 0.014; o.updateMatrixWorld(true); laid++; } });
      // The lamp light and the asphalt share one height and flicker at the foot of the frame: 4 mm apart they don't.
      top.traverse(o => { if (o.name === 'lot-pools') { o.position.y += 0.004; o.updateMatrixWorld(true); laid++; } });
      if (laid < 2) throw Error('no near-roads or lot-pools');
      w.lens(...a); w.ready(); yield { skip: 20 };
      yield { skip: 12, pace: 1.2, stick };
      near(0.3);
      let there = false;
      for (let f=0; f<45; ++f) {
        w.push(a,b,f/44);
        // At the open door he turns to the seat and steps in after it.
        if (w.dist(w.me(),p(0,0)) < 0.55) there = true;
        if (there) w.face([car.x,car.z]);
        yield { stick: there ? { x: 0, y: 0.7 } : stick };
      }
      w.note('door distance '+w.dist(w.me(),p(0,0)).toFixed(2));
    } }, note: 'The door opens as he gets close.' },

  { id: 'fr-run', ...street, page: skyReflection, frames: 45, seed: 3313, clock: 2, pace: 1.12, tiles: [-7910,-9512],
    at: { city: [-7910,-9560,0], s: 69, lane: 2, v: 16 }, unit: { back: 9, lane: 1, v: 16 },
    rig: { on: 'car', keys: [
      { f: 0, at: [-3.45,2.55,-24.1], look: [-1.92,2.18,4], fov: 38 },
      { f: 44, at: [-2.72,1.57,-20.3], look: [-1.84,1.88,4], fov: 40 },
    ] }, note: 'The chase lasts just long enough to look serious' },
  { id: 'fr-photo', ...street, page: skyReflection, frames: 90, seed: 3314, clock: 6, pace: 0.72, tiles: [-7910,-9478],
    at: { city: [-7910,-9560,0], s: 117, lane: 2, v: 16 }, unit: { back: 6.5, lane: 1, v: 16 },
    lamps: [[0,0.22],[89,0.22]],     // the low lens sits in the beams: at full they turn the wet street grey
    rig: { on: 'car', keys: [
      { f: 0, at: [0.76,0.75,11.72], look: [-1.39,1.47,-4], fov: 46 },
      { f: 64, at: [-0.11,0.94,10.50], look: [-1.39,1.41,-4], fov: 46 },
      { f: 89, at: [-0.19,1.02,10.46], look: [-1.39,1.44,-4], fov: 46 },
    ] }, note: 'The officers want a picture too' },
];
