import { useEffect, useRef, useState } from 'react';
import { openPrivateClub, type Invitation } from '../net/privateClub';
import { BAYS, PHRASES, REASONS, type Report } from '../net/clubRules';
import { ClubMile } from './ClubMile';
import { ghostTime } from '../game/ghostFile';
import { LOT57_NAME } from '../game/venue-names';

type Session = NonNullable<Awaited<ReturnType<typeof openPrivateClub>>>;
type Lists = Awaited<ReturnType<Session['lists']>>;
type Driver = ReturnType<Session['people']>[number];
const pages = ['Drivers','Friends','Chat','Times'] as const;

export default function PrivateClub() {
  // Supplied by the test runner for this page only. No public sign-in or saved credential.
  const invite = (window as Window & {__clubFixture?: Invitation}).__clubFixture;
  const room = useRef<Session | null>(null), generation = useRef(0);
  const [busy,setBusy] = useState(false), [message,say] = useState('');
  const [lists,setLists] = useState<Lists | null>(null);
  const [page,select] = useState<typeof pages[number]>('Drivers');
  const [phrase,setPhrase] = useState(PHRASES[0]), [bay,setBay] = useState(0);
  const [reporting,report] = useState(''), [reason,setReason] = useState<Report>('safety');
  const club = room.current;
  function close() {
    generation.current++;
    room.current?.leave();
    room.current = null;
  }
  useEffect(()=>close,[]);
  function leave(note: string) {
    close();
    select('Drivers'); setBay(0); report(''); setLists(null); setBusy(false); say(note);
  }
  async function connect() {
    if (!invite || busy) return;
    setBusy(true);
    say('Checking invite…');
    const visit = ++generation.current;
    const current = ()=>generation.current === visit;
    const failed = ()=>{ if (current()) leave('Room unavailable. Check your invite and try again.'); };
    try {
      const c = await openPrivateClub(invite,failed);
      if (!current()) { c?.leave(); return; }
      if (!c) return failed();
      room.current = c;
      say('');
      async function poll(session: Session) {
        if (!current()) return;
        try {
          await session.refresh();
          const snapshot = await session.lists();
          if (!current()) return;
          setLists(snapshot); setBusy(false);
          window.setTimeout(()=>poll(session),500);
        } catch { failed(); }
      }
      void poll(c);
    } catch { failed(); }
  }
  if (!club || !lists) return <div className="private-club">
    <h3>{LOT57_NAME} · Local test</h3>
    <p>Private invite for ages 13+. Preset names and phrases only. No voice.</p>
    <button type="button" className="club-go" disabled={!invite || busy} onClick={connect}>Join private room</button>
    <p role="status">{!invite ? 'Test invite required.' : message}</p>
  </div>;
  const people = club.people(), lines = club.messages(), nearby = people.filter(p=>p.nearby).length;
  async function act(action: unknown, note: string) {
    try {
      await action;
      if (room.current === club) { report(''); say(note); }
    } catch {
      if (room.current === club) leave('Action failed. Room closed for safety.');
    }
  }
  function row(p: Pick<Driver,'alias'|'sid'|'report'|'block'>, detail: string, key=p.sid) {
    return <div className="club-person" key={key} role="group" aria-label={p.alias}>
      <p><strong>{p.alias}</strong> · {detail}</p>
      <div className="club-actions">
        <button type="button" onClick={()=>report(reporting === key ? '' : key)}>Report</button>
        <button type="button" onClick={()=>act(p.block(),'Driver blocked in both directions.')}>Block</button>
      </div>
      {reporting === key && <>
        <label>Reason<select value={reason} onChange={e=>setReason(e.target.value as Report)}>
          {REASONS.map(r=><option key={r} value={r}>{r}</option>)}
        </select></label>
        <button type="button" onClick={()=>act(p.report(reason),'Report saved for local review.')}>Send report</button>
      </>}
    </div>;
  }
  return <div className="private-club">
    <h3>{LOT57_NAME} · Local test</h3>
    <style>{'.private-club .club-person,.private-club > div:not(.club-actions) {display:grid;gap:8px}.private-club .club-person {padding:10px;background:#101d30;border-left:3px solid #8bd6ff}.private-club .club-person p {color:#f6fbff}'}</style>
    <p>{club.alias} · {nearby} nearby · {people.length+1} in the lot</p>
    <button type="button" onClick={()=>leave('Left the room.')}>Leave room</button>
    <label>Parking spot<select value={bay} onChange={e=>{
      const index = Number(e.target.value); setBay(index); club.move(index); say('');
    }}>{BAYS.map((b,i)=><option key={i} value={i}>{b.label}</option>)}</select></label>
    <div className="club-actions">{pages.map(tab=>
      <button type="button" key={tab} aria-pressed={page === tab} className={page === tab ? 'club-go' : ''}
        onClick={()=>{ select(tab); report(''); say(''); }}>{tab}
        {tab === 'Friends' && lists.incoming.length > 0 ? ' ('+lists.incoming.length+')' : ''}
      </button>)}</div>
    <p role="status">{message}</p>
    {page === 'Drivers' && (people.length ? people.map(p=><div key={p.sid}>
      {row(p,p.nearby ? 'Nearby' : 'Out of range')}
      {![...lists.incoming,...lists.outgoing,...lists.friends].some(r=>r.sid===p.sid) &&
        <button type="button" onClick={()=>act(p.request(),'Request sent.')}>Add friend</button>}
    </div>) : <p>Waiting for invited drivers.</p>)}
    {page === 'Friends' && <>
      {lists.incoming.map(p=><div key={p.sid}>{row(p,'Friend request')}
        <div className="club-actions">
          <button type="button" onClick={()=>act(p.request(),'Friend added.')}>Accept</button>
          <button type="button" onClick={()=>act(p.remove(),'Request declined.')}>Decline</button>
        </div>
      </div>)}
      {[...lists.outgoing,...lists.friends].map(p=><div key={p.sid}>
        {row(p,lists.outgoing.includes(p) ? 'Pending' : 'Friend')}
        <button type="button" onClick={()=>act(p.remove(),'Removed.')}>{lists.outgoing.includes(p) ? 'Cancel request' : 'Remove friend'}</button>
      </div>)}
      {!lists.incoming.length && !lists.outgoing.length && !lists.friends.length && <p>Add a driver. Both players must agree.</p>}
    </>}
    {page === 'Chat' && <>
      <label>Phrase for drivers within 65 ft<select value={phrase} onChange={e=>setPhrase(e.target.value)}>
        {PHRASES.map(t=><option key={t}>{t}</option>)}
      </select></label>
      <button type="button" disabled={!nearby || !club.inPlace()} onClick={()=>say(club.send(phrase) ? 'Phrase sent.' : 'Wait a moment.')}>Send phrase</button>
      {lines.map((m,i)=>row(m,m.text,m.sid+'-'+i))}
    </>}
    {page === 'Times' && <>
      <p>Test standings · 405 mile in the GT. Only verified test results appear here.</p>
      {club.mile && <><ClubMile mile={club.mile}/><p><strong>Other drivers</strong></p></>}
      {lists.board.map((p,i)=>row(p,'#'+(i+1)+' · '+ghostTime(p.ms)))}
      {!lists.board.length && <p>No results yet.</p>}
    </>}
  </div>;
}
