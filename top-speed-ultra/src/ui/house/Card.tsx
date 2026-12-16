// A card as every house screen draws it: the art (or its placeholder) inside a frame that says its rarity. The frame
// carries the rarity three ways, so colour is never the only cue: its colour (steel, azure, violet, gold), its build
// (Common one hairline, Rare a double line, Epic cut corners, Legendary a double gold frame with corner studs) and a
// lettered tag (C, R, E, L). Text sits on solid plates, never on the art (4.5:1, checked by tests/house-ui.mjs).
import type { CrateKind, Family, Rarity } from './types';
import { RARITY_NAME } from './oddsView';
import { useArt, svgUrl } from './art';

export function FamilyGlyph({ fam }: { fam: Family }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className="h-glyph" viewBox="0 0 48 48" aria-hidden="true">
      {fam === 'decor' && <><path {...p} d="M17 10h14l5 13H12z" /><path {...p} d="M24 23v14M16 38h16" /></>}
      {fam === 'outfit' && <path {...p} d="M18 9 9 14l4 9 4-2v18h14V21l4 2 4-9-9-5c-1 3-3.5 5-6 5s-5-2-6-5z" />}
      {fam === 'poster' && <><rect {...p} x="10" y="8" width="28" height="32" rx="1.5" /><path {...p} d="m13 34 8-10 6 7 4-4 4 7" /><circle {...p} cx="30" cy="16" r="3" /></>}
      {fam === 'emote' && <path {...p} d="M17 27V13a2.5 2.5 0 0 1 5 0v10m0-2V10a2.5 2.5 0 0 1 5 0v11m0-1v-7a2.5 2.5 0 0 1 5 0v14c0 7-4 12-11 12-5 0-8-3-10-7l-4-8a2.5 2.5 0 0 1 4.5-2l3.5 5" />}
      {fam === 'frame' && <path {...p} d="M10 18v-8h8M30 10h8v8M38 30v8h-8M18 38h-8v-8M17 17h14v14H17z" />}
    </svg>
  );
}

export interface CardFaceProps {
  id: string; name: string; r: Rarity; fam: Family;
  size?: 's' | 'm' | 'l';
  /** 0 = not found: the art is dimmed and the tag reads the rarity only */
  lvl?: number;
  dim?: boolean;
  /** show the name plate under the frame */
  named?: boolean;
}

/** the card's frame and art; the caller gives the accessible name (it is decoration plus visible text) */
export function CardFace({ id, name, r, fam, size = 'm', lvl = 1, dim = false, named = true }: CardFaceProps) {
  const art = useArt(id);
  return (
    <span className={`hcard r-${r} s-${size}${dim ? ' dim' : ''}`} data-rarity={r}>
      <span className="hcard-frame">
        <span className="hcard-art">
          {art ? <img src={svgUrl(art)} alt="" draggable={false} /> : (
            <span className="hcard-ph"><FamilyGlyph fam={fam} /><b>{name}</b></span>
          )}
        </span>
        <span className="hcard-tag" aria-hidden="true">{r}</span>
        {lvl > 0 && <span className="hcard-lvl" aria-hidden="true">Lv {lvl}</span>}
      </span>
      {named && <span className="hcard-name"><b>{name}</b><i>{RARITY_NAME[r]}</i></span>}
    </span>
  );
}

/** a back for a card not yet revealed: the same for every rarity, so nothing hints at what is coming */
export function CardBack({ size = 'l' }: { size?: 's' | 'm' | 'l' }) {
  return (
    <span className={`hcard back s-${size}`} aria-hidden="true">
      <span className="hcard-frame"><span className="hcard-art"><span className="hcard-backface"><svg viewBox="0 0 48 48"><path d="M24 6 40 15v18L24 42 8 33V15z" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M24 14v20M15 19l18 10M33 19 15 29" stroke="currentColor" strokeWidth="1.2" opacity=".6" /></svg></span></span></span>
    </span>
  );
}

const CRATE_COLOURS: Record<CrateKind, [string, string, string]> = {
  //          body       shade      emblem
  mara:      ['#c99a62', '#8e6638', '#f1dfb8'],
  road:      ['#b97b46', '#7c4f2a', '#ffd34d'],
  chrome:    ['#cfd8e3', '#7d8999', '#ffffff'],
  heat:      ['#2c3954', '#18203a', '#ff5a4a'],
  boulevard: ['#6c3f8f', '#41235a', '#ffd38a'],
  weekly:    ['#2f8f86', '#1b5c56', '#d8fff7'],
  legend:    ['#e1b043', '#93681a', '#fff3c4'],
};
/** our own crate glyphs: a box with a lid and an emblem per kind */
export function CrateIcon({ kind, size = 56 }: { kind: CrateKind; size?: number }) {
  const [body, shade, mark] = CRATE_COLOURS[kind];
  return (
    <svg className={`h-crate-ico k-${kind}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M8 24h48v30a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill={body} />
      <path d="M8 24h48v6H8z" fill={shade} opacity=".55" />
      <path d="M5 15a3 3 0 0 1 3-3h48a3 3 0 0 1 3 3v9H5z" fill={body} />
      <path d="M5 21h54v3H5z" fill={shade} />
      {kind === 'mara' && <><path d="M28 12h8v45h-8z" fill={mark} opacity=".9" /><path d="M28 24h8" stroke={shade} strokeWidth="1.5" /></>}
      {kind === 'road' && <><path d="M32 30v5M32 40v5M32 50v4" stroke={mark} strokeWidth="3" strokeLinecap="round" /><path d="M14 30l-2 24M50 30l2 24" stroke="#fff" strokeWidth="2" opacity=".75" /></>}
      {kind === 'chrome' && <><path d="M16 54 40 26M26 54l20-24" stroke={mark} strokeWidth="3" opacity=".8" /><path d="M8 24h48" stroke="#fff" strokeWidth="1" /></>}
      {kind === 'heat' && <><rect x="18" y="6" width="13" height="6" rx="2" fill="#ff5a4a" /><rect x="33" y="6" width="13" height="6" rx="2" fill="#4f8dff" /><path d="M18 40h28" stroke={mark} strokeWidth="3" strokeLinecap="round" /></>}
      {kind === 'boulevard' && <><path d="M10 31q22 10 44 0" stroke="#2a1838" strokeWidth="1.5" fill="none" />{[16, 24, 32, 40, 48].map((x, i) => <circle key={x} cx={x} cy={33 + (i === 2 ? 2.4 : i % 2 ? 1.6 : 0)} r="2.6" fill={mark} />)}</>}
      {kind === 'weekly' && <><rect x="21" y="32" width="22" height="18" rx="2" fill={mark} /><path d="M21 37h22" stroke={shade} strokeWidth="2" /><text x="32" y="48.5" textAnchor="middle" fontSize="10" fontWeight="700" fill={shade} fontFamily="system-ui, sans-serif">7</text></>}
      {kind === 'legend' && <path d="m32 29 3.6 7.4 8.1 1.2-5.9 5.7 1.4 8.1L32 47.6l-7.2 3.8 1.4-8.1-5.9-5.7 8.1-1.2z" fill={mark} stroke={shade} strokeWidth="1.2" />}
    </svg>
  );
}

/** the rarity's word with its letter, for tables and lists */
export function RarityChip({ r }: { r: Rarity }) {
  return <span className={`h-rchip r-${r}`}><i aria-hidden="true">{r}</i>{RARITY_NAME[r]}</span>;
}
