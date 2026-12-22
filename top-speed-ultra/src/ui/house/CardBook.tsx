import type { HouseBook } from '../../game/house';
import { CardFace, Rank } from './Card';

export type BookView = ReturnType<HouseBook['view']>;
export type Print = BookView['cards'][number];

export function CardBook({ view, collection, selected, placed, onCollection, onCard }: {
  view: BookView; collection: string; selected: string; placed?: string;
  onCollection: (id: string) => void; onCard: (id: string) => void;
}) {
  const found = view.cards.filter(c => c.owned);
  const cards = collection === 'owned' ? found : view.cards.filter(c => c.col === collection);
  return (
    <section className="h-book" aria-label="Prints">
      <div className="h-series">
        <select aria-label="Print collection" value={collection} onChange={e => onCollection(e.currentTarget.value)}>
          <option value="owned">All owned · {found.length}</option>
          {view.collections.map(c => {
            const n = found.filter(x => x.col === c.id).length;
            return <option key={c.id} value={c.id}>{c.name} · {n}/{view.cards.filter(x => x.col === c.id).length}</option>;
          })}
        </select>
        <span>{found.length} / {view.cards.length} prints</span>
      </div>
      <div key={collection} className="h-scroll">
        <div className="h-cards">
          {cards.map(c =>
            <button key={c.id} type="button" className="h-tile" data-card={c.id} aria-pressed={selected === c.id}
              data-owned={c.owned} onClick={() => onCard(c.id)}>
              <CardFace card={c} dim={!c.owned} />
              <span className="h-name">{c.name}</span>
              <Rank card={c} />
              <span className="h-tag" data-placed={placed === c.id}>
                {placed === c.id ? 'On wall' : c.owned ? 'Owned' : 'Locked'}
              </span>
            </button>)}
        </div>
        <p className="h-fine">Each print adds a level when you collect it and another the first time you hang it. {view.displayed} of {view.cards.length} displayed.</p>
      </div>
    </section>
  );
}
