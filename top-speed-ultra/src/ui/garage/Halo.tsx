// The OC Halo's card (owner, 2026-12-23: from cases and directly; "it starts at the starter car's speed, then gets the Vela E's
// speed once they've earned that car. Nobody waits, and nobody pays for speed."). Its figures are the car's it drives as for this
// player now (ultra/haloDrive.ts); nothing here says what it could do later but whose speed that is. Not yours: the two ways to
// get it, every figure from the rules, and its page in Rewards, where each purchase and open shows the full odds first.
import type { Game } from '../../game/Game';
import { carById } from '../../game/cars';
import { CAR_MILES } from '../../game/progress';
import { ownsUltra } from '../../ultra/bridge';
import { haloCar, haloSpeed } from '../../ultra/haloDrive';
import { epicChance } from '../../ultra/LunaGate';
import { HALO, item, price } from '../../ultra/rules';
import { wallet } from '../../ultra/wallet';
import { inNow } from './Vespera';
import { GxIco } from './icons';

export function HaloFacts({ game, stats, onDrive, driving, onReward }: { game: Game; stats: JSX.Element; onDrive: () => void; driving: boolean; onReward: (item: string) => void }) {
  const v = game.profile.p.vehicles, have = ownsUltra(HALO.item), now = carById(haloCar(v)).name, gate = v.includes(HALO.after) ? null : game.progress.carGate(HALO.after);
  const say = haloSpeed(v, (id) => carById(id).name, CAR_MILES);
  return <>
    <p className="gx-why">{say.now}{have && <span><GxIco name="check" size={13} w={2.6} />Yours</span>}</p>
    {stats}
    {have ? <div className="row gx-act">{driving ? <em className="driving"><i><GxIco name="check" size={15} w={2.6} /></i>{game.carWaits ? 'For your next drive' : 'Driving it'}</em>
      : <><span className="gx-now">{game.carWaits ? 'Your next drive is in the' : 'You’re driving the'} {inNow(game)}</span><button type="button" className="gx-btn fill drive-car" aria-label="Drive the OC Halo" onClick={onDrive}>Drive</button></>}</div>
      : <>
        <p className="gx-need" data-halo="case"><b>After Hours Cases</b><span>Epic, tier 3 of 4. {epicChance(HALO.item)}.</span></p>
        <p className="gx-need" data-halo="direct"><b>Or directly</b><span>{price(wallet(), HALO.item)} gems, or {item(HALO.item).credits} Style Credits</span></p>
        <div className="row gx-act"><button type="button" className="gx-btn fill wide" onClick={() => onReward(HALO.item)}>Ways to get it</button></div>
      </>}
    <p className="gx-need" data-halo="speed"><b>{say.head}</b><span>{say.next}{gate && ` You have ${Math.floor(gate.have)} of ${gate.need}.`}</span></p>
    <p className="fine gx-where">Looks only. In Pursuit you drive the {now} in its own body.</p>
    <p className="gx-say">It floats: no wheels, four ice-blue lift rings, and it settles on its skids when you park. Liquid silver under one glass canopy, with a cockpit of its own: a white room and one line of light.</p>
  </>;
}
