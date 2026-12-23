import type { CardDef } from '../../game/house';
import { ART, svgUrl } from './art';

// Keep the four original art grades in the source, with Ultra's names, colours
// and bar counts in the game. The image is a print, even for a car or jacket.
const ranks = { C: 'Common', R: 'Rare', E: 'Epic', L: 'Ultra' };
const bars = { C: 1, R: 2, E: 3, L: 4 };

export function Rank({ card }: { card: CardDef }) {
  return <span className="h-rank" data-rarity={card.r}>
    <span aria-hidden="true">{Array.from({ length: bars[card.r] }, (_, i) => <i key={i} />)}</span>
    {ranks[card.r]}
  </span>;
}

export function CardFace({ card, dim = false }: { card: CardDef; dim?: boolean }) {
  return <span className={'hcard r-' + card.r + (dim ? ' dim' : '')}>
    <span className="hcard-frame">
      <span className="hcard-art"><img src={svgUrl(ART[card.id])} alt="" draggable={false} /></span>
    </span>
  </span>;
}
