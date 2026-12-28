// The owner's own studies (OC Monarch, OC Halo), as cards at the end of the rail: the private build only. Nothing on them is
// for sale, fitted to a car or written to the save; they are looked at on the Garage's one stage.
import { useLayoutEffect, useRef } from 'react';
import type { Game } from '../../game/Game';
import type { CarId } from '../../preview/car';
import type { View } from '../../ultra/atelier';
import type { Study } from '../../ultra/hoverStudy';
import { reduced } from '../../ultra/pearl';
import { stagePixels } from '../../game/carPictures';

export const STUDIES: { id: Study; name: string; line: string }[] = typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? [
  { id: 'oc_monarch', name: 'OC Monarch', line: 'Obsidian SUV · champagne roofline and four warm lift pads.' },
  { id: 'oc_halo', name: 'OC Halo', line: 'Silver coupe · glass canopy and four ice-blue lift rings.' },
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
export function StudyFacts({ line, view, onView }: { line: string; view: View; onView: (v: View) => void }) {
  const views: [View, string][] = [['front', 'Front'], ['rear', 'Rear'], ...(reduced() ? [] : [['roller', 'Rolling road'] as [View, string]])];
  return <>
    <div className="gx-views" role="group" aria-label="View">{views.map(([v, t]) => <button key={v} type="button" className="gx-btn" aria-pressed={view === v} onClick={() => onView(v)}>{t}</button>)}</div>
    <p className="gx-say">{line} A private styling study. The body alone lifts 16 cm on the stand. No inventory or vehicle changes.</p>
  </>;
}
