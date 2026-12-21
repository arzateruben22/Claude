import { useLayoutEffect, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { carById } from '../game/cars';
import { ITEMS } from './rules';
import { plateText, previewsFinish, selectTag, TAGS } from './finish';

/** One selected item at a time. Reuse the garage's renderer so a preview never needs a second WebGL context. */
export function FinishPreview({ game, id }: { game: Game; id: string }) {
  const i = ITEMS.find(row => row.id === id && previewsFinish(row));
  const cv = useRef<HTMLCanvasElement>(null);
  const [text, setText] = useState(plateText);
  const car = carById(game.carId);
  useLayoutEffect(() => {
    const c = cv.current;
    if (!i || !c) return;
    const w = Math.min(960, Math.round(c.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
    c.width = w; c.height = Math.round(w * 9 / 16);
    game.previewFinish(c, i.id);
    return () => game.closeReveal();
  }, [game, car, i, text]);
  if (!i) return null;
  return <div style={{ marginBlock: 8 }}>
    <canvas ref={cv} role="img" aria-label={i.name + ' preview on ' + car.name}
      style={{ display: 'block', width: '100%', maxWidth: 480, margin: 'auto', aspectRatio: '16 / 9', borderRadius: 10, background: '#030915' }} />
    {i.id === 'custom_plate' && <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBlock: 6 }}>
      Approved text
      <select value={text} onChange={e => { selectTag(e.target.value); setText(plateText()); }}
        style={{ minHeight: 44, paddingInline: 12, borderRadius: 8, background: '#102239', color: '#f6fbff', fontSize: 16 }}>
        {TAGS.map(tag => <option key={tag}>{tag}</option>)}
      </select>
    </label>}
    {i.slot === 'paint' && <small>Equipping covers your garage paint. Remove to show it again.</small>}
    {i.slot === 'light' && <small>Lights up under your car in the garage and when parked at either venue.</small>}
    {i.slot === 'garage' && <small>Lights the garage showroom when the car you drive is on the stage.</small>}
  </div>;
}
