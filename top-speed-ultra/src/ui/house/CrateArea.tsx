// The crate area (PROJECT_OC_HOUSE.md section 6.2): Mara's Box, the slots on the bench, the porch and the mailbox.
//   - Slots: 2 at house level 1, 3 at 3, 4 at 5, 5 at 7. A crate unlocks only in a slot.
//   - The bench works through the slots by itself, oldest first, one crate at a time, while you are away. A finished
//     crate waits, ready, until you open it.
//   - The porch holds 3 more. When slots and porch are full the drive cycle waits: "Bench full: your next crate waits
//     for room" (never a countdown, never "you're losing").
//   - The mailbox holds every other crate, without limit, for good; they move up as room frees.
//   - Mara's Box: one card every 4 hours, opened at once; up to 3 wait.
// Every crate, wherever it is, has its Odds button. No timer here is ever a reason to pay: slice 3 sells nothing.
import type { CrateKind, CrateSource, HeldCrateView, HouseView } from './types';
import { crateInfo, PORCH, SLOT_OPENS_AT, MAX_SLOTS } from './catalog';
import { CrateIcon } from './Card';
import { left, clock, unlockTime, day } from './format';

const FROM: Record<CrateSource, string> = {
  drive: 'from driving', heat: 'from a Heat 4 chase', venue: 'from the daily venue goal', rung: 'from a passport rung',
  weekly: 'from the weekly challenge', livedin: 'from a lived-in week', season: 'from the Season Road', welcome: 'welcome back',
};

export interface CrateActions {
  odds: (crate: CrateKind, held?: HeldCrateView) => void;
  open: (c: HeldCrateView) => void;
  openMara: () => void;
}

export function CrateArea({ view, act }: { view: HouseView; act: CrateActions }) {
  const { slots, porch, mailbox } = view.crates;
  const working = slots.find((c) => c.state === 'unlocking');
  const queue = slots.filter((c) => c.state === 'sealed');
  const ready = slots.filter((c) => c.state === 'ready');
  const nextUp = queue[0];
  let status: string;
  if (working) status = `The bench is opening your ${crateInfo(working.crate).name}: ready in ${left(working.until - view.now)}, at ${clock(working.until, view.now)}.${nextUp ? ` Then your ${crateInfo(nextUp.crate).name}.` : ''}`;
  else if (ready.length && ready.length === slots.length) status = `Everything on the bench is ready. Open a crate to make room for the next.`;
  else if (!slots.length) status = 'The bench is empty. Driving earns a crate every 15 active miles.';
  else status = 'The bench starts on your next crate by itself.';
  const positions = Array.from({ length: MAX_SLOTS }, (_, i) => i);

  return (
    <div className="h-crates">
      <div className="h-col">
        <MaraBox view={view} act={act} />
        <section className="h-sec h-bench" aria-labelledby="h-bench-h">
          <div className="h-sec-head">
            <h3 id="h-bench-h">The bench</h3>
            <span className="h-count">{slots.length} of {view.slots} slots</span>
          </div>
          <p className="h-status" role="status">{status}</p>
          <p className="h-fine">It works through your slots by itself, oldest first, one crate at a time, while you're away.</p>
          {view.driveWaiting && (
            <div className="h-wait" role="note">
              <b>Bench full: your next crate waits for room</b>
              <span>Your miles still pay cash and Road Points. The next drive crate comes when a slot or the porch has room. Nothing is taken away.</span>
            </div>
          )}
          <ol className="h-slots">
            {positions.map((i) => {
              const c = slots[i];
              if (c) return <CrateRow key={c.uid} c={c} view={view} act={act} where={c === nextUp ? 'next' : 'slot'} />;
              if (i < view.slots) return <li key={`e${i}`} className="h-crate empty"><span className="h-slotno" aria-hidden="true">{i + 1}</span><p>Empty slot</p></li>;
              return <li key={`l${i}`} className="h-crate locked"><span className="h-slotno" aria-hidden="true">{i + 1}</span><p>Slot {i + 1} opens at house level {SLOT_OPENS_AT[i]}</p></li>;
            })}
          </ol>
        </section>
      </div>
      <div className="h-col">
        <section className="h-sec h-porch" aria-labelledby="h-porch-h">
          <div className="h-sec-head">
            <h3 id="h-porch-h">The porch</h3>
            <span className="h-count">{porch.length} of {PORCH}</span>
          </div>
          <p className="h-fine">Holds {PORCH} more crates. Each moves onto the bench when a slot frees up.</p>
          <ol className="h-slots porch">
            {Array.from({ length: PORCH }, (_, i) => porch[i]
              ? <CrateRow key={porch[i].uid} c={porch[i]} view={view} act={act} where="porch" />
              : <li key={`p${i}`} className="h-crate empty"><p>Empty</p></li>)}
          </ol>
        </section>
        <section className="h-sec h-mailbox" id="h-mailbox" aria-labelledby="h-mail-h">
          <div className="h-sec-head">
            <h3 id="h-mail-h">The mailbox</h3>
            <span className="h-count">{mailbox.length ? `${mailbox.length} waiting` : 'Empty'}</span>
          </div>
          {mailbox.length ? <>
            <p className="h-fine">Heat, Boulevard, Weekly and Season crates wait here for good, and move up to the porch and the bench as room frees, oldest first.</p>
            <ol className="h-slots mail">{mailbox.map((c) => <CrateRow key={c.uid} c={c} view={view} act={act} where="mail" />)}</ol>
          </> : (
            <div className="h-empty">
              <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true"><path d="M8 18a12 12 0 0 1 24 0v26H8z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 6h24a12 12 0 0 1 12 12v26H32" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M14 28h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M44 18V8h8v5h-8" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
              <p><b>Nothing in the mailbox.</b></p>
              <p className="h-fine">Crates from a Heat 4 chase, the daily venue goal, the weekly challenge and the Season Road land here when the bench and porch are full, and wait for good. Nothing in it is ever lost.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function MaraBox({ view, act }: { view: HouseView; act: CrateActions }) {
  const m = view.maraBox;
  return (
    <section className="h-sec h-mara" aria-labelledby="h-mara-h">
      <CrateIcon kind="mara" size={56} />
      <div className="h-mara-body">
        <h3 id="h-mara-h">Mara's Box</h3>
        <p className="h-sub">One card, opened at once. Mara leaves one every 4 hours; up to {m.max} wait.</p>
        <p className="h-mara-held"><b>{m.held}</b> waiting{m.held >= m.max ? ` (that's all ${m.max})` : ''}{m.nextAt != null && m.held < m.max ? ` · the next at ${clock(m.nextAt, view.now)}` : ''}</p>
        {m.held >= m.max && <p className="h-fine">The next comes 4 hours after you open one. Twelve hours of boxes wait for you, so a night's sleep loses nothing.</p>}
      </div>
      <div className="h-acts">
        <button type="button" className="btn slim" aria-label="Odds for Mara's Box" onClick={() => act.odds('mara')}>Odds</button>
        {m.held > 0 && <button type="button" className="btn primary slim" onClick={act.openMara}>Open</button>}
      </div>
    </section>
  );
}

function CrateRow({ c, view, act, where }: { c: HeldCrateView; view: HouseView; act: CrateActions; where: 'slot' | 'next' | 'porch' | 'mail' }) {
  const info = crateInfo(c.crate);
  const total = info.mins * 60000;
  const done = c.state === 'unlocking' ? Math.max(0, Math.min(1, 1 - (c.until - view.now) / total)) : 0;
  let state: string;
  if (c.state === 'ready') state = 'Ready to open';
  else if (c.state === 'unlocking') state = `On the bench: ${left(c.until - view.now)} left`;
  else if (where === 'next') state = `Next on the bench · ${unlockTime(info.mins)} to unlock`;
  else if (where === 'slot') state = `Waiting for the bench · ${unlockTime(info.mins)} to unlock`;
  else if (where === 'porch') state = `On the porch · ${unlockTime(info.mins)} to unlock`;
  else state = `In the mailbox · ${unlockTime(info.mins)} to unlock`;
  return (
    <li className={`h-crate s-${c.state} w-${where}`}>
      <CrateIcon kind={c.crate} size={48} />
      <div className="h-crate-body">
        <p className="h-crate-name">{info.name}</p>
        <p className="h-crate-meta">{info.draws === 1 ? '1 card' : `${info.draws} cards`} · {FROM[c.src]} · {day(c.earnedAt)}</p>
        <p className="h-crate-state">{state}</p>
        {c.state === 'unlocking' && <span className="h-bar" aria-hidden="true"><i style={{ width: `${(100 * done).toFixed(1)}%` }} /></span>}
      </div>
      <div className="h-acts">
        <button type="button" className="btn slim" aria-label={`Odds for the ${info.name}`} onClick={() => act.odds(c.crate, c)}>Odds</button>
        {c.state === 'ready' && <button type="button" className="btn primary slim" aria-label={`Open the ${info.name}`} onClick={() => act.open(c)}>Open</button>}
      </div>
    </li>
  );
}
