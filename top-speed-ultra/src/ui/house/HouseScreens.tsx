import { useId, useLayoutEffect, useState } from 'react';
import type { HouseBook, RoomId } from '../../game/house';
import { CardBook, type BookView, type Print } from './CardBook';
import { CardFace, Rank } from './Card';
import { Dialog, Tabs } from './Dialog';

function forRoom(view: BookView, room: RoomId) {
  return view.cards.find(c => c.id === view.placed[room] && c.owned) ?? view.cards.find(c => c.owned) ?? view.cards[0];
}

function Locked({ card, miles }: { card: Print; miles: number }) {
  return <>
    <p>{card.requirement}</p>
    <p className="h-fine">
      {card.miles === undefined
        ? 'Rewards → Cases · 1¢ per gem for comparison. Pack rates vary.'
        : Math.floor(miles) + ' active miles driven'}
    </p>
  </>;
}

// The studio edits only wall placements. Cases, their review screens and
// purchases stay in Rewards, with one ledger and no automatic trip to a menu.
export function HouseScreens({ book, initialRoom, onClose }: {
  book: HouseBook; initialRoom: RoomId; onClose: () => void;
}) {
  const idBase = useId();
  const [view, setView] = useState(() => book.view());
  const [room, setRoom] = useState(initialRoom);
  const [selected, setSelected] = useState(() => forRoom(view, initialRoom).id);
  const [collection, setCollection] = useState(() => forRoom(view, initialRoom).col);
  const [error, setError] = useState(false);
  useLayoutEffect(() => book.subscribe(() => setView(book.view())), [book]);
  const card = view.cards.find(c => c.id === selected) ?? forRoom(view, room);
  const placed = view.placed[room], onWall = placed === card.id;
  const roomName = view.rooms.find(r => r.id === room)!.name;
  const choose = (id: string) => { setError(false); setSelected(id); };
  const changeRoom = (id: RoomId) => {
    const print = forRoom(view, id);
    setRoom(id);
    choose(print.id);
    setCollection(print.col);
  };
  const changeCollection = (id: string) => {
    const matching = view.cards.filter(c => id === 'owned' ? c.owned : c.col === id);
    setCollection(id);
    choose((matching.find(c => c.id === placed) ?? matching.find(c => c.owned) ?? matching[0]).id);
  };
  const next = view.cards.filter(c => !c.owned && c.miles !== undefined)
    .sort((a, b) => a.miles! - b.miles!)[0];
  const apply = () => setError(!book.place(room, onWall ? null : card.id));
  return (
    <Dialog onClose={onClose}>
      <header className="h-head">
        <div>
          <p className="h-label">Wall art · Level {view.level}</p>
          <h2>Orangewood Studio</h2>
        </div>
        <button type="button" className="h-close" aria-label="Close decor" onClick={onClose}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </header>
      <Tabs tabs={view.rooms} value={room} onChange={changeRoom} idBase={idBase} />
      <div role="tabpanel" className="h-panel" id={idBase + '-panel'} aria-labelledby={idBase + '-' + room}>
        <section className="h-preview" aria-label="Selected print">
          <CardFace card={card} />
          <div className="h-preview-copy" aria-live="polite">
            <Rank card={card} />
            <h3>{card.name}</h3>
            {card.owned ? <>
              <p className="h-fine">{onWall ? 'On the ' + roomName.toLowerCase() + ' wall' : 'Owned print'}</p>
              <button type="button" className="h-apply" data-place={!onWall || undefined} data-remove={onWall || undefined} onClick={apply}>
                {onWall ? 'Remove print' : placed ? 'Replace print' : 'Place print'}
              </button>
            </> : <Locked card={card} miles={view.miles} />}
            {error && <p role="alert">Couldn’t save this wall. Try again.</p>}
          </div>
          {next && <p className="h-next">
            <span className="h-label">Next driving reward</span>
            <strong>{next.name}</strong>
            {Math.floor(view.miles)} / {next.miles} active miles
            <progress value={view.miles} max={next.miles} aria-label="Active miles to the next print" />
          </p>}
        </section>
        <CardBook view={view} collection={collection} selected={card.id} placed={placed}
          onCollection={changeCollection} onCard={choose} />
      </div>
    </Dialog>
  );
}
