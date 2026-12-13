import { useEffect, useRef, useState } from 'react';
import { ghostTime, MILE } from '../game/ghostFile';
import type { MileView, Move, openPrivateClub } from '../net/privateClub';

type Mile = NonNullable<NonNullable<Awaited<ReturnType<typeof openPrivateClub>>>['mile']>;
const pedals = ['Left','Right','Brake','Gas'];
const keys = ['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'];

// A private instrument view of the signed host's car. The arrow stays
// fixed while the five lanes move with the car's position and heading.
function Instruments({view,tick}:{view?:MileView; tick:number}) {
  const line = (d:number) => view?.road.map((x,i)=>[150+(x+d)*(8.5-.5*i),143-i*24].join(',')).join(' ');
  const cue = Math.min(132,Math.max(-132,(view?.ahead ?? 0)*14));
  return <>
    <p className="mile-times"><b>{view?.mph ?? 0} mph</b>{view?.left ?? Math.ceil(MILE)} m left<b>{ghostTime(Math.round(tick/.12))}</b></p>
    <svg viewBox="0 0 300 166" width="100%" role="img" aria-label="405 North driving guide">
      <rect width="300" height="166" fill="#0d192a"/>
      {view ? <>
        <polygon fill="#253850" points={line(-9.15)+' '+line(9.15)?.split(' ').reverse().join(' ')}/>
        {[-9.15,-5.49,-1.83,1.83,5.49,9.15].map(d=>
          <polyline key={d} fill="none" stroke={d===-9.15?'#ffcc6a':'#e8f1ff'} points={line(d)}
            strokeDasharray={Math.abs(d)<9?'7 11':undefined} strokeDashoffset={-view.left*1.2}/>)}
        <path d="M150 22V125" stroke="#84eadf" strokeDasharray="2 3"/>
        <path d="M150 117l8 18 -8 -3 -8 3Z" fill="#84eadf" stroke="#061127"/>
        <path d="M18 152H282M150 145V159" stroke="#6e829c" strokeWidth="2"/>
        <circle cx={150+cue} cy="152" r="6" fill="#84eadf"/>
      </> : <text x="150" y="86" fill="#cbebff" textAnchor="middle">Hold Gas or ↑ to start</text>}
    </svg>
  </>;
}

export function ClubMile({mile}:{mile:Mile}) {
  const [ready,arm] = useState(false), [result,say] = useState('');
  return ready ? <Drive mile={mile} end={note=>{ arm(false); say(note); }}/> : <>
    {result && <p role="status">{result}</p>}
    <button className="club-go" type="button" onClick={()=>arm(true)}>Drive test mile</button>
  </>;
}

function Drive({mile,end}:{mile:Mile; end:(note:string)=>void}) {
  const panel = useRef<HTMLDivElement>(null);
  const [frame,show] = useState<{view?:MileView; tick:number}>({tick:0});
  const [held,press] = useState<number[]>([]);
  const controls = useRef(new Map<string,number>());
  const live = useRef(true), busy = useRef(false), id = useRef('');
  const timer = useRef(0);

  function stop() {
    live.current = false;
    clearTimeout(timer.current);
    controls.current.clear();
    if (id.current) void mile.cancel(id.current);
    id.current = '';
  }
  function move(key:string, index:number) {
    const down = controls.current;
    if (index === -1) down.delete(key);
    else down.set(key,index);
    press([...down.values()]);
    if (index === 3 && !busy.current) void start();
  }
  async function start() {
    busy.current = true;
    try {
      const run = await mile.start();
      if (!live.current) return void mile.cancel(run);
      id.current = run;
      const began = performance.now();
      let tick = 0;
      // One request in flight. Sample independently every 50 ms, with
      // 30 ms of clock margin. Bound the backlog even if the host stalls.
      let queue: Move[] = [], sending = false, sampled = 0;
      async function sample() {
        if (!live.current) return;
        try {
          if (queue.length >= 10) throw Error('Late input');
          const keys = [...controls.current.values()];
          queue.push([keys.includes(3)?1000:0,keys.includes(2)?1000:0,
            (Number(keys.includes(1))-Number(keys.includes(0)))*450]);
          timer.current = window.setTimeout(sample,began+30+(++sampled+1)*50-performance.now());
          if (sending) return;
          sending = true;
          const batch = queue;
          queue = [];
          const reply = await mile.input(run,tick,batch);
          if (!live.current) return;
          if ('ms' in reply) {
            id.current = '';
            stop();
            end('Your test mile · '+ghostTime(reply.ms)+' · Server timed');
          } else {
            tick = reply.tick;
            show(reply);
            sending = false;
          }
        } catch {
          if (live.current) { stop(); end('Run ended. Stay on the road and keep the room connected.'); }
        }
      }
      timer.current = window.setTimeout(sample,80);
    } catch {
      if (live.current) { stop(); end('Start unavailable. Wait a moment and retry.'); }
    }
  }
  useEffect(()=>{
    live.current = true;
    panel.current?.scrollIntoView({block:'center',behavior:'instant'});
    function key(e:KeyboardEvent) {
      const i = keys.indexOf(e.key);
      if (i === -1 || !live.current) return;
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) move(e.key,e.type==='keydown'?i:-1);
    }
    function cancel() {
      if (live.current) { stop(); end('Test mile closed.'); }
    }
    window.addEventListener('keydown',key,true);
    window.addEventListener('keyup',key,true);
    window.addEventListener('blur',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{
      stop();
      window.removeEventListener('keydown',key,true);
      window.removeEventListener('keyup',key,true);
      window.removeEventListener('blur',cancel);
      document.removeEventListener('visibilitychange',cancel);
    };
  },[]);
  return <div ref={panel} role="group" aria-label="Drive test mile" style={{display:'grid',gap:8}}>
    <p>Hold Gas to start. Steer toward the dot. Stay between the solid lines.</p>
    <Instruments {...frame}/>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:6}}>
      {pedals.map((name,i)=><button type="button" key={name} aria-pressed={held.includes(i)}
        className={held.includes(i)?'club-go':''} style={{touchAction:'none',minHeight:64,padding:0,userSelect:'none'}}
        onContextMenu={e=>e.preventDefault()}
        onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); move(String(e.pointerId),i); }}
        onLostPointerCapture={e=>move(String(e.pointerId),-1)}>{name}</button>)}
    </div>
    <button type="button" onClick={()=>{ stop(); end('Test mile closed.'); }}>Close test mile</button>
  </div>;
}
