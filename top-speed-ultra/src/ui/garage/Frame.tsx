// The Garage's collector's card: one frame on four stocks. What the frame is made of, how many slashes are cut in it and the
// badge plate in its corner say the rank; foil on it means it is yours, a card you don't have is the same frame engraved only
// (garage.css). Every car, every body and the colour on the paint stage wear it.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import common from '../../ultra/ranks/common.webp';
import rare from '../../ultra/ranks/rare.webp';
import epic from '../../ultra/ranks/epic.webp';
import ultra from '../../ultra/ranks/ultra.webp';
import type { Rank } from '../../ultra/Rarity';
import { rankName } from './badges';

const PIC: Record<Rank, string> = { common, rare, epic, ultra };
export const Badge = ({ rank, alt = '' }: { rank: Rank; alt?: string }) => <img className="gx-pip" src={PIC[rank]} alt={alt} draggable={false} />;

// a card seen locked this session and yours the next time it is looked at: its foil runs down once
const locked = new Set<string>();
/** true for the moment a card becomes yours, once: it was seen locked before, or the game says that it is new (`fresh`) */
export function useFoil(id: string, yours: boolean, shown: boolean, fresh = false) {
  const [run, setRun] = useState(false);
  useEffect(() => { if (!yours) locked.add(id); }, [id, yours]);
  useEffect(() => {
    if (!yours || !shown || !(locked.delete(id) || fresh)) return;
    setRun(true);
    const t = window.setTimeout(() => setRun(false), 900);
    return () => window.clearTimeout(t);
  }, [id, yours, shown]);   // eslint-disable-line react-hooks/exhaustive-deps
  return run;
}

export function Frame({ rank, yours, foiling = false, onBadge, children }: { rank: Rank | null; yours: boolean; foiling?: boolean; onBadge?: () => void; children: ReactNode }) {
  const plate = rank && <><Badge rank={rank} /><b>{rankName(rank)}</b></>;
  return <>
    <span className="gx-metal" aria-hidden="true">{foiling && <i className="gx-foil"><i /></i>}{yours && <i className="gx-sheen" />}</span>
    {rank && (onBadge ? <button type="button" className="gx-tab" onClick={onBadge} aria-label={`${rankName(rank)}. What the badges mean`}><span>{plate}</span></button> : <span className="gx-tab"><span>{plate}</span></span>)}
    <div className="gx-in">{children}</div>
  </>;
}
