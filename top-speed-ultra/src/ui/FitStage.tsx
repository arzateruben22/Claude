// The case's outfit, worn, or its character herself (Luna, 2026-12-22), on the reveal card (src/ultra/Rewards.tsx): the same turntable as the Wardrobe, after the case
// has opened. If the 3D view can't start, the card keeps the open case behind it, as before.
import { useEffect, useRef, useState } from 'react';
import type { CastId } from '../onfoot/cast';
import { change, defaults, firstFit, tierOf, type Outfit } from '../ultra/wardrobe/outfits';
import type { Stage } from './castStage';
import './wardrobe.css';

export function FitStage({ id, item }: { id:CastId; item?:Outfit }) {
  const look = item ? change(defaults(),item,firstFit(id)) : defaults();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready,setReady] = useState(false);
  useEffect(() => {
    let dead = false, stage:Stage|undefined;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // (the case's own opening is 1.2 s, rewards.css)
    const open = new Promise(done => setTimeout(done, still ? 0 : 1000));
    Promise.all([import('./castStage'),open]).then(([{castStage}]) => {
      if (dead || !canvas.current) return;
      stage = castStage(canvas.current, matchMedia('(pointer: coarse)').matches ? 'phone' : 'high');
      stage.show(id,look);
      window.__castStage = stage.state;
      setReady(true);
    }).catch(() => { /* the open case stays */ });
    return () => { dead = true; if (stage && window.__castStage === stage.state) delete window.__castStage; stage?.dispose(); };
  },[id,item]);
  return <div className={'fit-reveal'+(ready?' on':'')} data-tier={item ? tierOf(look) : 'epic'}>
    <div className="stage-box"><i aria-hidden="true"/><canvas ref={canvas} aria-hidden="true"/></div>
  </div>;
}
