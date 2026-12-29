// The OC Vespera's card (owner, 2026-12-27: "the ultra cars should be in rotation with the rest"): a body for
// the Tempesta, collected, never sold and never faster. Not yours: the two Ultra items that make it, each a small card that opens
// its own page in Rewards. Yours: the Tempesta's two bodies side by side, the one it wears lit; a tap changes it.
import { CASE_WAYS } from '../../store/config';
import { useEffect, useState } from 'react';
import type { Game } from '../../game/Game';
import { carById, type CarDef } from '../../game/cars';
import { ownsUltra, ultraSlot } from '../../ultra/bridge';
import { AURORA, bodyRow, type Body } from '../../ultra/atelier';
import { DONOR, VESPERA } from '../../ultra/vespera';
import { ITEMS } from '../../ultra/rules';
import { CarPicture } from '../CarPicture';
import type { CarLook } from '../../game/Game';
import { Badge } from './Frame';
import { GxIco } from './icons';
import { wrapRank } from './badges';
import aurora from './art/aurora.webp';
import crown from './art/black-crown.webp';
import paint from './art/v-paint.webp';
import turbine from './art/v-wheel.webp';
import cabin from './art/v-cabin.webp';
import doors from './art/v-doors.webp';
import rear from './art/v-rear.webp';

const PARTS = [{ id: AURORA, pic: aurora }, { id: 'aurora_shift_set', pic: crown }] as const;
export const CHANGED = 'Your collection changed. Please try again.';
/** what the wallet puts on or takes off (ultra/wallet.ts): '' takes the slot's item off */
export const wearUltra = (slot: 'body' | 'paint', item: string, done: (ok: boolean) => void) =>
  window.dispatchEvent(new CustomEvent('ocu:equip', { detail: { slot, item, expected: ultraSlot(slot), complete: done } }));

function Parts({ onReward }: { onReward: (item: string) => void }) {
  return <div className="gx-parts">{PARTS.map(({ id, pic }) => {
    const have = ownsUltra(id), rank = wrapRank(id), name = ITEMS.find((i) => i.id === id)!.name;
    return <button key={id} type="button" className={`gx-part r-${rank}${have ? '' : ' blind'}`} data-part={id} onClick={() => onReward(id)}>
      <span><img src={pic} alt="" draggable={false} /><span className="tx"><b>{name}</b><small className={have ? 'y' : ''}>{have ? <><GxIco name="check" size={13} w={2.6} />Yours</> : 'To collect'}</small></span></span><Badge rank={rank} />
    </button>;
  })}</div>;
}

/** a car's two bodies side by side, the one it wears lit; a tap changes it */
export function Wear({ game, id, on, look, wear }: { game: Game; id: Body; on: boolean; look: (body: boolean) => CarLook; wear: (body: boolean) => void }) {
  const row = bodyRow(id)!, says = `In Free Drive your ${carById(row.donor).name} wears`;
  return <div className="gx-wear"><p>{says}</p><div role="group" aria-label={says}>
    {[false, true].map((body) => <button key={+body} type="button" aria-pressed={body === on} data-wear={body ? id : row.donor} onClick={() => wear(body)}>
      <CarPicture game={game} look={look(body)} className="gx-wear-pic" /><em>{body ? row.name : 'Its own body'}{body === on && <i><GxIco name="check" size={13} w={2.6} /></i>}</em></button>)}
  </div></div>;
}
/** what you drive now, by the name on its card */
export const inNow = (game: Game) => bodyRow(game.bodyOn(game.carId))?.name ?? carById(game.carId).name;

export function VesperaFacts({ game, stats, look, onDrive, driving, onReward, onMsg }: { game: Game; stats: JSX.Element; look: (body: boolean) => CarLook; onDrive: () => void; driving: boolean; onReward: (item: string) => void; onMsg: (m: string, bad?: boolean) => void }) {
  const donor: CarDef = carById(DONOR), have = ownsUltra(VESPERA), owns = game.profile.p.vehicles.includes(DONOR), base = owns || game.ownerMode, on = game.bodyOn(DONOR) === VESPERA;
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [on]);
  const wear = (body: boolean) => {
    if (body === on || busy) return;
    setBusy(true);
    wearUltra('body', body ? VESPERA : '', (ok) => { setBusy(false); if (ok) onMsg(body ? `Your ${donor.name} wears the OC Vespera in Free Drive` : `Your ${donor.name} is back in its own body`); else onMsg(CHANGED, true); });
  };
  const needs = <p className="gx-need"><b>Needs the {donor.name}</b><span>It comes only from After Hours Cases, {CASE_WAYS}</span></p>;
  return <>
    <p className="gx-why">Drives like the {donor.name}{(have || owns) && <span><GxIco name="check" size={13} w={2.6} />{have ? 'Yours' : `${donor.name} owned`}</span>}</p>
    {stats}
    {have ? <>
      {base ? <Wear game={game} id={VESPERA} on={on} look={look} wear={wear} /> : needs}
      <div className="row gx-act">{driving ? <em className="driving"><i><GxIco name="check" size={15} w={2.6} /></i>{game.carWaits ? 'For your next drive' : 'Driving it'}</em>
        : base ? <><span className="gx-now">{game.carWaits ? 'Your next drive is in the' : 'You’re driving the'} {inNow(game)}</span><button type="button" className="gx-btn fill drive-car" aria-label="Drive the OC Vespera" onClick={onDrive}>Drive</button></>
        : <button type="button" className="gx-btn fill wide" onClick={() => onReward('')}>See After Hours Cases</button>}</div>
      {/* (under Drive, so that the button is in view on arrival at 393 x 739) */}
      {base && <p className="fine gx-where">In Pursuit the {donor.name} drives in its own body.</p>}
    </> : <>
      <h3 className="gx-sub">Collect both to unlock it</h3>
      <Parts onReward={onReward} />
      <div className="row gx-act"><button type="button" className="gx-btn fill wide" onClick={() => onReward('')}>Find them in Rewards</button></div>
      {!base && needs}
    </>}
    <h3 className="gx-h"><span>Its own look</span><i /></h3>
    <div className="gx-shot gx-tri">{[paint, turbine, cabin].map((src) => <span key={src}><img src={src} alt="" loading="lazy" draggable={false} /></span>)}</div>
    <div className="gx-tricap"><b>Black cherry</b><b>Champagne turbines</b><b>Ivory cabin</b></div>
    <div className="gx-shot gx-still"><img src={doors} alt="The OC Vespera with both doors up" loading="lazy" draggable={false} /></div>
    <div className="gx-cap"><b>Butterfly doors</b><p>Looks only: it drives like the {donor.name}</p></div>
    <div className="gx-shot gx-still rear"><img src={rear} alt="The OC Vespera from behind" loading="lazy" draggable={false} /></div>
    {have && <><h3 className="gx-h"><span>Made from</span><i /></h3><Parts onReward={onReward} /></>}
  </>;
}
