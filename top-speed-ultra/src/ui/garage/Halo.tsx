// The OC Halo's card: a floating body for the Vela E, beside it in the one row of cars, as the OC Vespera is beside the Tempesta.
// Until players can get it (ultra/garageBuild.ts HALO_OPEN) it is in the owner's test build alone, where it is tried on and
// nothing is saved, sold or owned. After that it is worn from the collection, as the Vespera is.
import type { CarLook, Game } from '../../game/Game';
import { carById } from '../../game/cars';
import { ownsUltra } from '../../ultra/bridge';
import { bodyRow, canStudy, type Body } from '../../ultra/atelier';
import { HALO_OPEN } from '../../ultra/garageBuild';
import { VESPERA } from '../../ultra/vespera';
import { CHANGED, inNow, Wear, wearUltra } from './Vespera';
import { GxIco } from './icons';

/** its card's id and whether it is yours; null: this build, or this player, has no such card */
export function haloCard(owner: boolean): { id: Body; donor: string; yours: boolean } | null {
  return typeof __HALO__ !== 'undefined' && __HALO__ && (HALO_OPEN || canStudy(owner)) ? { id: 'oc_halo', donor: bodyRow('oc_halo')!.donor, yours: !HALO_OPEN || ownsUltra('oc_halo') } : null;
}
/** put a car's body on, or ('') take it off: from the collection, or in the owner's test build on this device alone */
export function wearBody(game: Game, body: Body | '', was: Body | '', done: (ok: boolean) => void) {
  if (HALO_OPEN || body === VESPERA || was === VESPERA) wearUltra('body', body, done);
  else done(game.tryBody(body) === body);
}

export function HaloFacts({ game, id, stats, look, onDrive, yours, driving, onReward, onMsg }: { game: Game; id: Body; stats: JSX.Element; look: (body: boolean) => CarLook; onDrive: () => void; yours: boolean; driving: boolean; onReward: (item: string) => void; onMsg: (m: string, bad?: boolean) => void }) {
  const row = bodyRow(id)!, donor = carById(row.donor), on = game.bodyOn(row.donor) === id;
  const wear = (body: boolean) => { if (body !== on) wearBody(game, body ? id : '', on ? id : '', (ok) => onMsg(!ok ? CHANGED : body ? `Your ${donor.name} wears the ${row.name} in Free Drive` : `Your ${donor.name} is back in its own body`, !ok)); };
  return <>
    <p className="gx-why">Drives like the {donor.name}{HALO_OPEN && yours && <span><GxIco name="check" size={13} w={2.6} />Yours</span>}</p>
    {stats}
    {yours && <Wear game={game} id={id} on={on} look={look} wear={wear} />}
    <div className="row gx-act">{!yours ? <button type="button" className="gx-btn fill wide" onClick={() => onReward(id)}>Find it in Rewards</button>
      : driving ? <em className="driving"><i><GxIco name="check" size={15} w={2.6} /></i>{game.carWaits ? 'For your next drive' : 'Driving it'}</em>
      : <><span className="gx-now">{game.carWaits ? 'Your next drive is in the' : 'You\u2019re driving the'} {inNow(game)}</span><button type="button" className="gx-btn fill drive-car" aria-label={`Drive the ${row.name}`} onClick={onDrive}>Drive</button></>}</div>
    {yours && <p className="fine gx-where">In Pursuit the {donor.name} drives in its own body.</p>}
    <p className="gx-say">It floats: no wheels, four ice-blue lift rings, and it settles on its skids when you park. Liquid silver under one glass canopy, with a cockpit of its own: a white room and one line of light. Looks only.</p>
  </>;
}
