// Deterministic metric diagrams, independent of browser cameras or screenshots.
import {hero,round,xy} from './survey-source.mjs';
const f=x=>round(x,2),fmt=x=>round(x,3);
const ink='#102d3b',gray='#526d74',aqua='#00796e',amber='#af4b14',blue='#295acb',rose='#bd3556',paper='#f7f8f4';
const rect=(x,y,w,h,fill,rx=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>';
const txt=(x,y,s,size=17,fill=ink,bold=false,align='start')=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" font-size="'+size+'" font-weight="'+(bold?700:400)+'" text-anchor="'+align+'">'+s+'</text>';
const dot=([x,y],r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
function line(pts,col,w,fill='none',closed=false,dash='') {
  return '<path d="M'+pts.map(q=>q.map(f).join(' ')).join('L')+(closed?'Z':'')+'" stroke="'+col+'" stroke-width="'+w+'" fill="'+fill+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>';
}
const head=(id,title,sub,h)=>'<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="'+h+'" viewBox="0 0 1440 '+h+'" font-family="DejaVu Sans, sans-serif" stroke-linejoin="round"><title>'+title+'</title>'+
 rect(0,0,1440,h,paper)+txt(48,43,'OC ULTRA     /     HARBOR     /     SURVEY '+id,16,aqua,true)+
 rect(1204,22,186,36,ink,18)+txt(1297,46,'CANDIDATE',16,paper,true,'middle')+
 txt(46,100,title,43,ink,true)+txt(48,138,sub,20,gray);
const foot=y=>txt(46,y,'© OpenStreetMap contributors · Overture Maps Foundation · TomTom · Microsoft ML Buildings · ODbL 1.0',15,gray)+
 txt(46,y+24,'Esri Community Maps · CC BY 4.0     /     USGS 3DEP     /     Game projection and modified geometry. See SOURCES.md.',15,gray)+'</svg>\n';
const legend=(x,y,c,s,dash='')=>line([[x,y-6],[x+36,y-6]],c,4,'none',false,dash)+txt(x+46,y,s,17,ink,true);
export function overlay(c,zoom=false) {
  const {runs,detail,lots,inventory,kerbs,j,controls}=c;
  const k=zoom?19:4,v=([x,z])=>[f(720+(x-hero.x)*k),f(817+(z-hero.z)*k)];
  const source=x=>v(x.map(n=>n/10));
  const pane=(p,...a)=>line(p.map(v),...a);
  const ring=(p,col,w,fill,dash='')=>pane(p,col,w,fill,true,dash);
  const worst=Math.max(...runs.map(r=>r.error)),worstCut=Math.max(...kerbs.ramps.map(r=>r.error));
  const title=zoom?'The four crossings':'South Harbor × West Orangewood';
  const sub=zoom?'Mapped crossing and control points against the game’s actual paint. Ramp lips match the four mapped points.':
    '300 m of Harbor. Each road is sampled in both directions of comparison at intervals of 0.25 m or less.';
  const s=[head(zoom?'02':'01',title,sub,1580),
    legend(48,183,aqua,zoom?'Mapped crossings':'Mapped axes and lots'),
    legend(390,183,blue,zoom?'Game stripes':'Game axes and lots','8 5'),
    legend(700,183,amber,zoom?'Signal control':'Service access'),
    legend(1035,183,rose,zoom?'Ramp marker':'Bus stop'),
    '<clipPath id="frame"><rect x="80" y="217" width="1280" height="1200" rx="8"/></clipPath>',
    '<g clip-path="url(#frame)">',rect(80,217,1280,1200,'#ebefe9')];
  const grid=zoom?5:25;
  for(let i=-7;i<=7;i++){
    const x=720+i*k*grid,z=817+i*k*grid;
    s.push(line([[x,217],[x,1417]],'#d5ded7',1),line([[80,z],[1360,z]],'#d5ded7',1));
  }
  for(const i of inventory) s.push(ring(i.p,'#b1c1bc',1,'#d8e2de'));
  for(const r of runs.filter(r=>!r.reverse)){
    const side=d=>r.run.map((p,i)=>{
      const a=Math.min(i*2,r.path.len),q=r.path.at(a,d*r.link.halfWidth(a));
      return [q.x,q.z];
    });
    s.push(ring([...side(-1),...side(1).reverse()],'#becbcf',1,'#cfdade'));
  }
  for(const w of detail.walk) s.push(pane(w.p,'#a1afa4',zoom?3:1.3));
  for(const q of c.survey.driveways) s.push(pane(xy(q.p),amber,zoom?3:1.8,'none',false,'5 4'));
  for(const q of c.survey.bus)s.push(dot(source(q),5,rose));
  for(const r of runs.filter(r=>!r.reverse)){
    s.push(pane(r.ref,aqua,zoom?3:2.5),pane(r.run,blue,zoom?2.8:2,'none',false,'8 5'));
  }
  for(const {p,q,row} of lots){
    s.push(ring(p,aqua,3,'#c8e4db'),ring(q,blue,1.8,'none','7 5'));
    const [x,y]=source([row.x,row.z]);
    if(!zoom&&x>105&&x<1335&&y>226&&y<1407) s.push(rect(x-22,y-11,44,22,'#f8fcf8',4),txt(x,y+5,row.id,14,ink,true,'middle'));
  }
  for(const [, ...p] of j.crosswalks) s.push(pane(xy(p),aqua,zoom?3.8:1.5));
  for(const {a,p,bar,bars,arm} of controls) {
    const at=(s,d)=>{const t=p.at(s,d);return [t.x,t.z];};
    for(const [u,t,l,r] of [bar,...bars]) s.push(ring([at(u,l),at(t,l),at(t,r),at(u,r)],'none',0,blue));
    if(zoom) {
      s.push(dot(source(a.cross),7,aqua),dot(source(a.control),7,amber),dot(v(at(arm.mast.s,arm.mast.d)),5,ink));
    }
  }
  const xz=([x,,z])=>[x,z];
  for(const p of kerbs.aprons) s.push(ring(p.map(xz),'#564e41',1.4,'#c6b8a3'));
  for(const p of kerbs.tiles)s.push(ring(p.map(xz),'#926113',1,'#ffd04f'));
  for(const q of j.ramps) {
    const p=source(q.point);
    s.push(dot(p,zoom?8:3.6,rose),dot(p,zoom?3.8:1.6,paper));
  }
  if(zoom) {
    for(const {a,deltaWalk,deltaLine} of controls) {
      const [x,y]=({10:[1218,846],12:[542,321],15:[879,1294],18:[231,1020]})[a.id];
      s.push(rect(x-110,y-45,220,90,paper,8),txt(x,y-17,'Link '+a.id+'   /   '+a.bearing+'°',17,ink,true,'middle'),
        txt(x,y+7,'Walk  '+fmt(deltaWalk)+' m',16,aqua,false,'middle'),txt(x,y+29,'Bar  '+fmt(deltaLine)+' m',16,amber,false,'middle'));
    }
  }
  s.push('</g>',rect(99,238,49,83,paper,4),txt(124,264,'N',17,ink,true,'middle'),
    line([[124,274],[113,305],[124,299],[135,305]],ink,1,ink,true));
  const scale=zoom?5:25;
  s.push(rect(1174,1350,164,47,paper,5),txt(1256,1371,scale+' m',15,ink,true,'middle'),rect(1256-scale*k/2,1381,scale*k,4,ink));
  const cap=zoom?'Peak mapped ramp error  '+fmt(worstCut)+' m     /     Continuous kerb accuracy remains unverified.':
    'Peak road error  '+fmt(worst)+' m     /     Blue dashes overlap the source where the two align.';
  s.push(txt(80,1461,cap,21,ink,true),foot(1517));
  return s.join('\n');
}
export function frontages(c) {
  const s=[head('03','Frontage fit by lot','Each panel uses its own scale. Errors in metres compare corners to the nearest edge in both directions.',1940),
    legend(50,182,aqua,'Published outline'),legend(403,182,blue,'New contour','8 5'),legend(760,182,amber,'Previous fitted box'),legend(1090,182,rose,'Entry estimate')];
  for(const [i,{row,p,q,old,door,error,oldError}] of c.lots.entries()){
    const x=44+340*(i%4), y=214+268*Math.floor(i/4);
    const span=k=>Math.max(...p.concat(old).map(pt=>Math.abs(pt[k]-(k?row.z:row.x)/10)));
    const m=Math.min(140/span(0),79/span(1));
    const v=([a,b])=>[x+164+(a-row.x/10)*m,y+122+(b-row.z/10)*m];
    const draw=(points,color,w,fill='none',dash='')=>line(points.map(v),color,w,fill,true,dash);
    s.push(rect(x,y,328,256,'#e7efeb',9),txt(x+17,y+28,'Lot '+row.id,19,ink,true),
      txt(x+311,y+28,row.h/10+' m  '+row.heightSource,14,gray,false,'end'),
      draw(p,aqua,3.2,'#c5e1d6'),draw(old,amber,1.7),draw(q,blue,1.8,'none','6 4'),dot(v(door),4,rose),
      txt(x+17,y+232,'Box  '+fmt(oldError),16,amber,true),txt(x+311,y+232,'Ring  '+fmt(error),16,blue,true,'end'));
  }
  s.push(foot(1866));
  return s.join('\n');
}
