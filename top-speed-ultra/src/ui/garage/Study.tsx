// The owner's own studies (the OC Monarch), as cards at the end of the rail: the private build only. Nothing on them is
// for sale or written to the save; they are looked at on the Garage's one stage, and driven as a try-on that lasts until the
// page closes (atelier.ts tryBody).
import { useLayoutEffect, useRef, useState } from 'react';
import type { Game } from '../../game/Game';
import type { CarId } from '../../preview/car';
import { bodyRow, triedBody, type View } from '../../ultra/atelier';
import { carById } from '../../game/cars';
import type { Study } from '../../ultra/hoverStudy';
import { reduced } from '../../ultra/pearl';
import { stagePixels } from '../../game/carPictures';

export const STUDIES: { id: Study; name: string; line: string }[] = typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? [
  { id: 'oc_monarch', name: 'OC Monarch', line: 'Obsidian SUV · champagne roofline and four warm lift pads.' },
] : [];

export function StudyStage({ game, study, view, name }: { game: Game; study: Study; view: View; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const cv = ref.current; if (!cv) return;
    [cv.width, cv.height] = stagePixels(cv.clientWidth, cv.clientHeight);
    game.seedStage(cv);
    game.openStudy(cv, game.carId as CarId, study, view);
    return () => game.closeReveal();
  }, [game, study, view]);
  return <canvas ref={ref} className="car-live" role="img" aria-label={`${name}, ${view}`} />;
}
export function StudyFacts({ game, study, line, view, onView, onMsg }: { game: Game; study: Study; onMsg: (m: string) => void; line: string; view: View; onView: (v: View) => void }) {
  const views: [View, string][] = [['front', 'Front'], ['rear', 'Rear'], ...(reduced() ? [] : [['roller', 'Rolling road'] as [View, string]])];
  const [on, setOn] = useState(triedBody() === study), row = typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? bodyRow(study) : null;
  const wear = () => {
    const now = game.tryBody(on ? '' : study) === study; setOn(now);
    if (now && row) { game.chooseOwnerCar(row.donor); game.takeCar(); }
    onMsg(now && row ? `On your ${carById(row.donor).name} until you close the page` : 'Taken off');
  };
  return <>
    <div className="gx-views" role="group" aria-label="View">{views.map(([v, t]) => <button key={v} type="button" className="gx-btn" aria-pressed={view === v} onClick={() => onView(v)}>{t}</button>)}</div>
    <p className="gx-say">{line} Only in this test build: not for sale, not in any case.</p>
    {row && <div className="row gx-act"><button type="button" className={on ? 'gx-btn' : 'gx-btn fill'} aria-pressed={on} onClick={wear}>{on ? 'Take it off' : `Try it on the ${carById(row.donor).name}`}</button></div>}
  </>;
}
