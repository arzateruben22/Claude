/// <reference types="vite/client" />
// The card art: src/game/house/art/<collection>/<card>.svg (240 x 240 viewBox, full bleed; drawn by the art agents),
// folded into the bundle as text. A card's id is "<collection>.<card>", so art/tyre-shop/hubcap-clock.svg is
// tyre-shop.hubcap-clock. A card without a file shows the placeholder (its rarity tile with its name, Card.tsx).
// The art is drawn as an <img> from a data: URL, not inlined into the page: each SVG keeps its own ids (two cards'
// gradients can't collide) and nothing in a file can run.
import { createContext, useContext } from 'react';

const RAW = import.meta.glob('../../game/house/art/*/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** card id -> SVG text, from the glob's paths */
export function artMap(raw: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [p, svg] of Object.entries(raw)) {
    const m = /\/art\/([^/]+)\/([^/]+)\.svg$/.exec(p);
    if (m && typeof svg === 'string' && /<svg[\s>]/.test(svg)) out[`${m[1]}.${m[2]}`] = svg;
  }
  return out;
}
export const ART: Readonly<Record<string, string>> = artMap(RAW);

/** the art the screens draw from; the preview page adds its sample art through this */
export const ArtContext = createContext<Readonly<Record<string, string>>>(ART);
export const useArt = (id: string): string | undefined => useContext(ArtContext)[id];
export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
