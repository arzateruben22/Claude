// Joining a group on foot (2026-12-27): nobody slides through the table or through anybody when you press Join.
// 1. the circle's own rules (src/onfoot/engine/circle.ts): random circles of 1 to 6, tight ones too: never closer than they
//    stood, never across the middle, you with room.
// 2. 40 joins on the real pages, 20 at each venue, groups of 2 to 4, from all sides: every 1/30 s for 3.5 s the distance
//    between any two people near the group, you too, and to the barrel table: never under the standing distance less 5 cm.
// 3. own: Join on the circle the party guest left: he comes home, and with the clock set meanwhile nobody flies.
// 4. view: whoever speaks is in the middle two thirds of the picture, upright, on its side and wide; never against your hand.
//   npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node --experimental-strip-types --no-warnings tests/join-walk.mjs [dist] [--only=rules,join,own,view] [--report]   (--report: print only, for an older build)
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {venueBrowser} from './venue-browser.mjs';
import {makeRoom,stepRound,CIRCLE} from '../src/onfoot/engine/circle.ts';
const args=process.argv.slice(2),dist=resolve(args.find(a=>!a.startsWith('--'))??'dist'),report=args.includes('--report'),only=(args.find(a=>a.startsWith('--only='))??'--only=rules,join,own,view').slice(7).split(',');
let fail=0;
const check=(name,ok,note='')=>{if(!ok)fail++;console.log(`${ok?'PASS':'FAIL'} ${name}${note?': '+note:''}`)};
const DEG=Math.PI/180,NEAR=.05;

// ---- 1. the rules
if(only.includes('rules')){
  let seed=7; const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let worst=Infinity,you=Infinity,middle=Infinity,still=0,cases=0,moved=0;
  for(let c=0;c<4000;c++){
    const n=1+Math.floor(r()*6),R=.62+r()*.9;
    // standing at least 0.62 m apart round the circle, the rest of the ring wherever it falls
    const min=2*Math.asin(Math.min(1,.31/R)),slack=2*Math.PI-n*min,need=Math.acos((R*R+(R+CIRCLE.out)**2-CIRCLE.room**2)/(2*R*(R+CIRCLE.out)));
    if(2*need+(n-1)*2*Math.asin(.3/R)>2*Math.PI) continue;   // (a full circle: no room for one more however they stand)
    const w=Array.from({length:n},()=>r()**3),W=w.reduce((a,b)=>a+b,0);let a=r()*6.28;const angles=w.map(k=>(a+=min+slack*k/W));
    const {a:yours,to}=makeRoom(R,angles,r()*6.28);cases++;
    const P=angles.map(b=>({x:Math.sin(b)*R,z:Math.cos(b)*R})),T=to.map(b=>({x:Math.sin(b)*R,z:Math.cos(b)*R})),u={x:Math.sin(yours)*(R+CIRCLE.out),z:Math.cos(yours)*(R+CIRCLE.out)};
    const gap=()=>{let d=Infinity;for(let i=0;i<n;i++)for(let j=0;j<i;j++)d=Math.min(d,Math.hypot(P[i].x-P[j].x,P[i].z-P[j].z));return d};
    const least=Math.min(gap(),CIRCLE.side);let any=true;
    for(let k=0;any&&k<400;k++){any=false;P.forEach((p,i)=>{any=stepRound(p,0,0,T[i].x,T[i].z,.75/30)||any;middle=Math.min(middle,Math.hypot(p.x,p.z)-R)});worst=Math.min(worst,gap()-least)}
    if(P.some((p,i)=>Math.hypot(p.x-T[i].x,p.z-T[i].z)>1e-6))still++;
    if(to.some((b,i)=>b!==angles[i]))moved++;
    for(const p of P)you=Math.min(you,Math.hypot(p.x-u.x,p.z-u.z));
  }
  check('the circle: nobody nearer to another than they stood (or 0.6 m), all the way',worst>-NEAR,`${cases} circles, ${moved} with someone giving way, worst ${worst.toFixed(3)} m`);
  check('the circle: always round the outside, everyone arrives',middle>-1e-6&&!still,`worst ${middle.toFixed(4)} m inside the ring, ${still} not there`);
  check('the circle: you have your room',you>CIRCLE.room-NEAR,`nearest ${you.toFixed(3)} m`);
}

// ---- 2. the pages
const browser=await venueBrowser(),errors=[];
try{
  for(const venue of only.includes('join')?['lot57','vv']:[]){
    const vv=venue==='vv',page=await browser.newPage({viewport:{width:320,height:180},deviceScaleFactor:1});
    page.setDefaultTimeout(1200000);page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{let s=55331;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)});
    await page.goto(pathToFileURL(resolve(dist,vv?'sportsbar/sportsbar.html':'onfoot/index.html')).href+'?quality=low&day=Sat&hour=21&hint=0');
    await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:500});
    const rows=await page.evaluate(async vv=>{
      if(window.__onfootError)throw Error(window.__onfootError);
      const o=__onfoot,out=[];o.freeze(true);o.hint(false);o.view('first');
      const F=vv?o.frame():null,G=(u,v)=>({x:F.O[0]+u*F.A[0]+v*F.B[0],z:F.O[1]+u*F.A[1]+v*F.B[1]});
      const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
      const all=()=>vv?o.npcs().filter(n=>n.mode==='live'&&!n.hidden).map(n=>({id:n.id,key:n.key,slot:n.slot,walking:n.walking,heading:n.heading,...G(n.u,n.v)})):o.npcs().filter(n=>n.shown).map(n=>({id:n.id,key:n.name,...n}));
      // (at the bar a guest may get up and go for their own reasons, a drink or a dance: not followed from then on)
      const off=new Set(),from=new Map();
      // the smallest distance between any two of the group, between you and anyone near, and from the group to its middle
      const measure=(ids,c)=>{const A=all(),M=ids.map(i=>A.find(n=>n.id===i)).filter(n=>n&&!off.has(n.id)&&!(vv&&(n.walking||n.slot!==from.get(n.id))&&off.add(n.id))),me=o.pos();let two=Infinity,you=Infinity,mid=Infinity;
        for(const m of M){mid=Math.min(mid,Math.hypot(m.x-c.x,m.z-c.z));for(const n of vv?M:A)if(n.id!==m.id)two=Math.min(two,Math.hypot(m.x-n.x,m.z-n.z))}
        for(const n of A)if(!/busser/.test(n.role??''))you=Math.min(you,Math.hypot(n.x-me.x,n.z-me.z));
        return {two,you,mid,M}};
      const run=(label,size,table,ids,c,go,talking)=>{
        off.clear();from.clear();for(const n of all())from.set(n.id,n.slot);const s0=measure(ids,c),did=go();if(!did)return false;
        const row={label,size,table,stood:[s0.two,s0.mid],two:Infinity,you:Infinity,mid:Infinity,moved:0,jump:0,talk:null};let last=s0;
        for(let i=1;i<=(vv?60:105);i++){o.stepFrames(1,1/30);const m=measure(ids,c);row.two=Math.min(row.two,m.two);row.mid=Math.min(row.mid,m.mid);row.you=Math.min(row.you,m.you);
          m.M.forEach(p=>{const q=s0.M.find(n=>n.id===p.id),l=last.M.find(n=>n.id===p.id);if(q&&l){row.moved=Math.max(row.moved,Math.hypot(p.x-q.x,p.z-q.z));if(p.heading!==undefined)row.jump=Math.max(row.jump,Math.abs(wrap(p.heading-l.heading)))}});
          last=m;row.end=m.you;if(row.talk===null&&talking())row.talk=+(i/30).toFixed(2)}
        out.push(row);return true};
      if(!vv){
        o.setClock('Sat',21);o.stepFrames(4,1/30);
        const groups=o.groups().filter(g=>g.active&&!g.seated);
        for(let k=0;out.length<20&&k<60;k++){
          const g=groups[k%groups.length],a=k*2.399,c={x:g.x,z:g.z},at=o.go(g.x+Math.sin(a)*(g.r+1.5),g.z+Math.cos(a)*(g.r+1.5));
          if(!at||Math.abs(Math.hypot(at.x-g.x,at.z-g.z)-g.r-1.5)>.3)continue;
          o.look(Math.atan2(g.x-at.x,g.z-at.z)*180/Math.PI,-5);o.stepFrames(20,1/30);
          const names=o.groups()[g.id].members.map(m=>m.name),ids=all().filter(n=>n.role==='regular'&&names.includes(n.name)&&Math.hypot(n.x-g.x,n.z-g.z)<g.r+.5).map(n=>n.id);
          if(ids.length!==g.members.length)continue;
          if(run(g.label,ids.length,/barrel/.test(g.label),ids,c,()=>o.joinGroup(g.id),()=>!!o.talk()?.caption)){o.go(g.x+Math.sin(a)*6,g.z+Math.cos(a)*6);o.stepFrames(30,1/30)}
        }
      }else for(let h=0;out.length<20&&h<60;h++){
        o.setClock(h%2?'Fri':'Sat',17+(h*.37)%6.5);o.stepFrames(3,1/30);
        const seen=new Set();
        for(const g of o.groups()){
          if(out.length>=20||g.size<2||g.size>4||g.present!==g.size)continue;
          const M=all().filter(n=>g.members.includes(n.key));if(M.length!==g.size||M.some(m=>m.walking))continue;
          const c={x:M.reduce((s,m)=>s+m.x,0)/M.length,z:M.reduce((s,m)=>s+m.z,0)/M.length},t=M[(h+g.id)%M.length];
          if(seen.has(g.id))continue;seen.add(g.id);
          let at=null;for(let q=0;q<16&&!at;q++){const a=(q+out.length)*2.399,p=o.go(t.x+Math.sin(a)*1.7,t.z+Math.cos(a)*1.7);if(p&&Math.abs(Math.hypot(p.x-t.x,p.z-t.z)-1.7)<.25&&all().every(n=>Math.hypot(n.x-p.x,n.z-p.z)>.6))at=p}
          if(!at)continue;
          o.stepFrames(6,1/30);
          run(`${g.kind} ${g.id} of ${g.size}`,g.size,false,M.map(m=>m.id),c,()=>{o.tapPerson(t.id);const b=document.querySelector('#radial button[data-key="join"]');if(!b)return false;b.click();return true},()=>true);
          o.closeRadial?.();
        }
      }
      return out;
    },vv);
    for(const r of rows)console.log('  ',r.label,JSON.stringify({size:r.size,stood:r.stood.map(v=>+v.toFixed(2)),two:+r.two.toFixed(2),you:+r.you.toFixed(2),youAtEnd:+r.end.toFixed(2),mid:+r.mid.toFixed(2),moved:+r.moved.toFixed(2),turnPerFrame:+(r.jump/DEG).toFixed(0),talk:r.talk}));
    const sizes=[...new Set(rows.map(r=>r.size))].sort(),talks=rows.map(r=>r.talk).filter(t=>t!==null).sort((a,b)=>a-b);
    console.log(venue,rows.length,'joins, sizes',sizes.join(' '),vv?'':`; talk starts after ${talks[0]} to ${talks.at(-1)} s, middle ${talks[talks.length>>1]} s`);
    if(report)continue;
    check(`${venue}: 20 joins, groups of ${sizes.join(', ')}`,rows.length===20&&sizes.length>=2);
    const near=rows.filter(r=>r.two<Math.min(r.stood[0],.62)-NEAR),table=rows.filter(r=>r.table&&r.mid<r.stood[1]-NEAR),you=rows.filter(r=>r.you<.5);
    check(`${venue}: nobody nearer to anyone than when they stood still`,!near.length,`smallest ${Math.min(...rows.map(r=>r.two)).toFixed(2)} m`);
    if(!vv)check(`${venue}: nobody nearer to the table`,!table.length,`smallest ${Math.min(...rows.filter(r=>r.table).map(r=>r.mid)).toFixed(2)} m from its middle (its top 0.46 m)`);
    check(`${venue}: you never within 0.5 m of anybody`,!you.length,`smallest ${Math.min(...rows.map(r=>r.you)).toFixed(2)} m`);
    check(`${venue}: whoever has room stays where they are`,rows.every(r=>r.moved<.02),`most ${Math.max(...rows.map(r=>r.moved)).toFixed(2)} m`);
    if(!vv)check(`${venue}: every join comes to a talk, within 3 s`,talks.length===rows.length&&talks.at(-1)<=3,`${talks[0]} to ${talks.at(-1)} s`);
    if(!vv)check(`${venue}: no body snaps round (under 15 degrees a frame)`,rows.every(r=>r.jump<15*DEG),`most ${(Math.max(...rows.map(r=>r.jump))/DEG).toFixed(0)}`);
    await page.close();
  }
  // ---- 3. his own circle, the clock, and the view (2026-12-27, after the code review of v119)
  // (each in a browser of its own: the software graphics process stalls after a few of these pages in one)
  const openLot=async(viewport,more='')=>{const own=await venueBrowser(),page=await own.newPage({viewport,deviceScaleFactor:1});page.setDefaultTimeout(1200000);page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{let s=55331;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)});
    await page.goto(pathToFileURL(resolve(dist,'onfoot/index.html')).href+'?quality=low&day=Sat&hour=21&hint=0'+more);
    await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:500});
    await page.evaluate(()=>{const o=__onfoot;o.freeze(true);o.hint(false);o.view('first');o.setClock('Sat',21);o.stepFrames(4,1/30);
      // the circle the party guest left: fewer in place than its party has; join it from the bearing a
      window.hisCircle=()=>{const P=o.crowd().parties;return o.groups().find(g=>g.active&&!g.seated&&g.members.length<P.find(p=>p.id===g.id).size)};
      window.partyOut=()=>{for(let i=0;i<60;i++){const s=o.social(4);const g=s.partyAt&&s.partyAt.away!=='home'?hisCircle():null;if(g&&Math.hypot(s.partyAt.x-g.x,s.partyAt.z-g.z)>6)return s.partyAt}return null};
      window.joinAt=(g,a)=>{for(let k=0;k<8;k++){const b=a+k*.7,p=o.go(g.x+Math.sin(b)*(g.r+1.5),g.z+Math.cos(b)*(g.r+1.5));if(p&&Math.abs(Math.hypot(p.x-g.x,p.z-g.z)-g.r-1.5)<.3){o.stepFrames(3,1/30);return o.joinGroup(g.id)}}return false}});
    page.done=()=>own.close();return page};
  if(only.includes('own')){
    const page=await openLot({width:320,height:180});
    const v=await page.evaluate(()=>{const o=__onfoot,out=[];
      for(let k=0;out.length<12&&k<30;k++){const w=partyOut();if(!w)continue;const g=hisCircle();if(!joinAt(g,k*2.399))continue;
        const s0=o.social(0).partyAt,far=s0?Math.hypot(s0.x-g.x,s0.z-g.z):0;let home=null;for(let i=0;i<120&&home===null;i++){o.sim(.5,false,true);if(!o.social(0).partyAt)home=i/2}
        const s=o.social(0).partyAt;out.push({far:+far.toFixed(1),home,left:s?+Math.hypot(s.x-g.x,s.z-g.z).toFixed(1):0,talk:!!o.talk()});o.go(g.x+7,g.z+7);o.sim(2,false,true)}
      return out});
    for(const r of v)console.log('   his circle',JSON.stringify(r));
    check('his circle: you join it while he dances elsewhere: he comes home, you still there',v.length===12&&v.every(r=>r.home!==null&&r.talk),`${v.filter(r=>r.home!==null).length} of ${v.length} home within 60 s, latest ${Math.max(...v.map(r=>r.home??Infinity))} s`);
    const c=await page.evaluate(()=>{const o=__onfoot,out=[];
      for(let k=0;out.length<5&&k<20;k++){const w=partyOut();if(!w)continue;const g=hisCircle();if(!joinAt(g,k*2.399))continue;o.stepFrames(45,1/30);
        const at=o.social(0).partyAt;if(!at||!o.talk())continue;const far=Math.hypot(at.x-g.x,at.z-g.z);if(far<5)continue;
        const where=()=>{const n=o.npcs().find(n=>n.id===at.id);return{x:n.x,z:n.z}};
        o.setClock('Sat',k%2?20:22);let l=where(),fast=0,top=0;for(let i=0;i<90;i++){o.stepFrames(1,1/30);const p=where(),v=Math.hypot(p.x-l.x,p.z-l.z)*30;if(v>2)fast++;top=Math.max(top,v);l=p}
        out.push({far:+far.toFixed(1),fast,top:+top.toFixed(1),end:+Math.hypot(l.x-g.x,l.z-g.z).toFixed(2),r:g.r});o.go(g.x+7,g.z+7);o.sim(2,false,true);o.setClock('Sat',21)}
      return out});
    for(const r of c)console.log('   the clock',JSON.stringify(r));
    check('the clock set during the talk: he is in his place, nobody flies round the circle',c.length===5&&c.every(r=>r.fast===0&&r.end<r.r+.3),`fastest ${Math.max(...c.map(r=>r.top))} m/s`);
    await page.done();
  }
  for(const [w,h,more] of [[406,188,''],[188,406,''],[640,270,''],[406,188,'&motion=reduced']].filter(()=>only.includes('view'))){
    const page=await openLot({width:w,height:h},more),still=!!more;
    const v=await page.evaluate(({still})=>{const o=__onfoot,lines=[];let held=null,jump=0;
      const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
      const share=(who,yaw=o.pos().yaw)=>{const n=o.npcs().find(n=>n.name===who&&n.role==='regular'),m=o.pos(),d=wrap(Math.atan2(n.x-m.x,n.z-m.z)-yaw),half=Math.tan((innerHeight>innerWidth?78:62)*Math.PI/360)*innerWidth/innerHeight;return Math.abs(d)>1.5?9:Math.abs(Math.tan(d))/half};
      const G=o.groups().filter(g=>g.active&&!g.seated&&g.members.length>1);
      for(let k=0;k<4;k++){const g=G[k%G.length];if(!joinAt(g,k*2.399))continue;let last='',at=-1,who='',before=0,first=true;
        for(let i=0;i<900;i++){const y0=o.pos().yaw;o.stepFrames(1,1/30);const t=o.talk();if(t)jump=Math.max(jump,at>=0?Math.abs(wrap(o.pos().yaw-y0)):0);
          const c=t?.caption,key=c?c.who+c.text:'';
          if(key&&key!==last){last=key;if(c.who!=='You'){who=c.who;at=i;before=share(who,y0)}else at=-1}
          if(at>=0&&i===at+(still?1:18)){lines.push({who,before:+before.toFixed(2),after:+share(who).toFixed(2)});}
          if(t?.replies&&(at<0||i>at+24))o.reply(0);   // (after the look at them has been measured)
          if(t?.stage==='done')break}
        o.go(g.x+7,g.z+7);o.stepFrames(10,1/30)}
      return{lines,jump}},{still});
    const off=v.lines.filter(l=>l.before>.667),bad=v.lines.filter(l=>l.after>.68);
    check(`the view ${w} x ${h}${still?', reduced motion':''}: whoever speaks is in the middle two thirds ${still?'at once':'within 0.6 s'}`,v.lines.length>=10&&off.length>0&&!bad.length,`${v.lines.length} lines, ${off.length} began outside, ${bad.length} stayed outside (worst ${Math.max(...v.lines.map(l=>l.after))} of the half picture)`);
    if(!still)check(`the view ${w} x ${h}: softly`,v.jump<9*DEG,`most ${(v.jump/DEG).toFixed(1)} degrees a frame`);
    if(w===406&&!still){
      const y=await page.evaluate(()=>{const o=__onfoot,g=o.groups().filter(g=>g.active&&!g.seated)[0],wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));let worst=0,lines=0,last='';if(!joinAt(g,1))return null;o.stepFrames(50,1/30);
        // your hand turns the view a little every frame: nothing else may
        for(let i=0;i<600;i++){const y0=o.pos().yaw;o.look((y0+.004)*180/Math.PI,-5);o.stepFrames(1,1/30);worst=Math.max(worst,Math.abs(wrap(o.pos().yaw-y0-.004)));const t=o.talk();if(t?.replies)o.reply(0);const c=t?.caption?.text??'';if(c&&c!==last){last=c;lines++}}
        return{worst,lines}});
      check('the view: never against your own hand',y&&y.lines>=3&&y.worst<.002,JSON.stringify(y));
    }
    await page.done();
  }
}finally{await browser.close()}
if(errors.length)check('no page errors',false,errors.slice(0,3).join(' | '));
if(!report)console.log(fail?`FAILED ${fail}`:'PASS join-walk');
process.exit(!report&&fail?1:0);
