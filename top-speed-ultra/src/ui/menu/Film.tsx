// The street as a film (owner, 2026-12-28: "a cinematic multi angle pov driving through the neon streets at night"; "And the menu
// cinematic scene!!!"). Five shots of the player's own car on the avenue at night in the rain, each a camera on a move of its own, one
// cut to the next: behind it, at the front wheel, ahead of it, from the next lane as it goes by, and on a crane coming down.
//
// Every frame was drawn by the game itself (tools/menu-film.mjs, menu-film.py): its street, its car, its reflections. Nothing is
// drawn on the graphics chip here, and no script runs per frame: a shot is one moving picture (an animated WebP that plays once),
// with a window in it where the car's paint is, and the paint's colour stands behind the picture. So any paint shows at once.
//
// It never holds the menu up. The pictures are files of their own (film/<car>-<shot>.webp beside the page), asked for only once the
// menu is up and seen, one shot ahead of the one playing; until the first is there, today's still stands in, and it stays if they
// can't be had. Only the shot on screen is decoded, with the next one joining it just before its cut.
import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { FILM, FILM_FPS, FILM_SHOTS } from './art/film';

export type FilmState = 'none' | 'loading' | 'playing' | 'failed';
const START_MS = 350;       // after the menu is first seen, before the first picture is asked for: the menu's own first work comes first
const AHEAD_MS = 420;       // how long before its cut the next shot is decoded
const KEEP = 2;             // the cars whose pictures stay in memory (the one chosen, and the one before it)

// a shot's bytes, kept per car; a page opened from a disk can't fetch them, so there the address itself is used
const local = typeof location !== 'undefined' && location.protocol === 'file:';
const addr = (car: string, shot: string) => new URL(`film/${car}-${shot}.webp`, document.baseURI).href;
const kept = new Map<string, Map<string, Promise<Blob | string>>>();
function bytes(car: string, shot: string): Promise<Blob | string> {
  let of = kept.get(car); kept.delete(car);
  if (!of) of = new Map();
  kept.set(car, of);                                                  // (the newest last)
  for (const k of kept.keys()) { if (kept.size <= KEEP) break; kept.delete(k); }
  let p = of.get(shot);
  if (!p) {
    p = local ? Promise.resolve(addr(car, shot)) : fetch(addr(car, shot)).then((r) => { if (!r.ok) throw Error(String(r.status)); return r.blob(); });
    p.catch(() => of!.delete(shot));                                  // (asked again another time)
    of.set(shot, p);
  }
  return p;
}
let plays = 0, begun = false;
/** the shot, decoded and at its first frame: each showing is a picture of its own (a new address), so it starts from the top */
async function reel(car: string, shot: string): Promise<{ img: HTMLImageElement; done: () => void }> {
  const b = await bytes(car, shot), url = typeof b === 'string' ? `${b}?${++plays}` : URL.createObjectURL(b);
  const img = new Image(); img.alt = ''; img.className = 'nx-clip'; img.decoding = 'sync'; img.dataset.car = car; img.src = url;
  const done = () => { if (typeof b !== 'string') URL.revokeObjectURL(url); };
  try { await img.decode(); } catch (e) { done(); throw e; }
  return { img, done };
}

/** what stands behind the picture, seen through its window: the paint's colour, and a little of its finish (a metal one runs
 *  from light to dark across the car, a chrome one more so; a flat lacquer is the colour alone). The shots were drawn in each
 *  car's own lacquer: a finish changes the colour that comes through, not what the lacquer mirrors */
export function coatOf(hex: number, finish?: { metalness: number; roughness: number } | null): string {
  const rgb = [hex >> 16 & 255, hex >> 8 & 255, hex & 255], to = (k: number) => `rgb(${rgb.map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(' ')})`;
  const m = finish ? Math.min(1, Math.max(0, (finish.metalness - 0.2) / 0.7)) : 0;
  return m > 0 ? `linear-gradient(100deg, ${to(-0.18 * m)} 30%, ${to(0.1 + 0.32 * m)} 70%, ${to(0.06 * m)} 100%)` : to(0);
}

/** `wide`: the car's name is a long one (the OC Hypercar's), and reaches under where the car stands in the shots from beside it (kit.css) */
export function Film({ car, coat, wide, live, onState }: { car: string; coat: CSSProperties['background']; wide?: boolean; live: boolean; onState: (s: FilmState) => void }) {
  const box = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), say = useRef(onState); say.current = onState;
  const cuts = FILM[car];
  useEffect(() => {
    const el = box.current, into = host.current;
    if (!cuts || !el || !into) { say.current('none'); return; }
    if (!live) { say.current('loading'); return; }
    let on = true, timer = 0, shown: { img: HTMLImageElement; done: () => void } | null = null, first = true;
    const stop = () => { on = false; clearTimeout(timer); shown?.done(); shown = null; into.replaceChildren(); delete el.dataset.on; delete el.dataset.shot; };
    const fail = () => { if (!on) return; stop(); say.current('failed'); };
    const show = (i: number, next: { img: HTMLImageElement; done: () => void }) => {
      const shot = FILM_SHOTS[i], ms = cuts[shot].n * 1000 / FILM_FPS, began = performance.now(), j = (i + 1) % FILM_SHOTS.length;
      into.replaceChildren(next.img); shown?.done(); shown = next;      // the cut
      el.dataset.shot = shot;
      if (first) { first = false; el.dataset.on = begun ? 'again' : ''; begun = true; say.current('playing'); }   // (the page's first comes up slowly over the still; another car's, or a return, quickly)
      bytes(car, FILM_SHOTS[j]).catch(() => {});                       // (the next one's bytes, while this one plays)
      timer = window.setTimeout(() => {
        reel(car, FILM_SHOTS[j]).then((r) => {
          if (!on) { r.done(); return; }
          timer = window.setTimeout(() => show(j, r), Math.max(0, began + ms - performance.now()));
        }, fail);
      }, Math.max(0, ms - AHEAD_MS));
    };
    say.current('loading');
    timer = window.setTimeout(() => { reel(car, FILM_SHOTS[0]).then((r) => { if (on) show(0, r); else r.done(); }, fail); }, begun ? 0 : START_MS);
    return stop;
  }, [car, live, cuts]);
  if (!cuts) return null;
  return (
    <div className="nx-film" ref={box} data-film-car={car} data-wide={wide || undefined}>
      <div className="nx-frame"><i className="nx-coat" style={{ background: coat }} /><div className="nx-reel" ref={host} /></div>
    </div>
  );
}
