// The street as a film (owner, 2026-12-28: "a cinematic multi angle pov driving through the neon streets at night"; "And the menu
// cinematic scene!!!"). Five shots of the player's own car on the avenue at night in the rain, each a camera on a move of its own, one
// cut to the next: behind it, at the front wheel, on a crane coming down, ahead of it, and from the next lane as it goes by. No two
// shots that follow each other are from the same side of the car, the last and the first included, so the film goes round with a cut
// like any other.
//
// Every frame was drawn by the game itself (tools/menu-film.mjs, menu-film.py): its street, its car, its reflections. Nothing is
// drawn on the graphics chip here, and no script runs per frame: a shot is one moving picture (an animated WebP that plays once),
// with a window in it where the car's paint is, and the paint's colour stands behind the picture. So any paint shows at once.
//
// It never holds the menu up. The pictures are files of their own (film/<car>-<shot>.webp beside the page), asked for only once the
// menu is up and seen, one after another in the order they play; until it can run, today's still stands in, and it stays if they
// can't be had. It begins only when the shots still on their way will be there before their cuts at the speed the first ones came
// (a slow line waits for more of them, a fast one or the app for the first alone), so no shot stands frozen at its last picture
// waiting for the next. Only the shot on screen is decoded, with the next one joining it just before its cut.
//
// Another car chosen: the film goes at once and that car's still stands, its street driving by, for CARD_MS and as long as its first
// shot takes; then the film cuts in (no dissolve: the still and the first shot are two different pictures). The other car's shot is
// not kept up meanwhile: the game builds the new car inside the tap and in the frames after it, which can hold the page for seconds
// on a slow machine, and a held shot stands frozen there under the new car's name, where the still's street keeps moving.
import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { FILM, FILM_FPS, FILM_SHOTS, type FilmCut, type FilmShot } from './art/film';

export type FilmState = 'none' | 'loading' | 'playing' | 'failed';
const START_MS = 350;       // after the menu is first seen, before the first picture is asked for: the menu's own first work comes first
const AHEAD_MS = 420;       // how long before its cut the next shot is decoded
const SPARE_MS = 400;       // how much sooner than its cut a shot still on its way must be due, for the film to begin
const CARD_MS = 450;        // another car chosen: how long its still stands before its film may cut in
const KEEP = 2;             // the cars whose pictures stay in memory (the one chosen, and the one before it)

// a shot's bytes, kept per car; a page opened from a disk can't fetch them, so there the address itself is used
const local = typeof location !== 'undefined' && location.protocol === 'file:';
const addr = (car: string, shot: string) => new URL(`film/${car}-${shot}.webp`, document.baseURI).href;
type Got = Blob | string;
/** a car's pictures: those here or on their way (`here`: which have come), and the run that is fetching the rest (its bytes so far, since when) */
type Store = { got: Map<FilmShot, Promise<Got>>; here: Set<FilmShot>; run: { stop: AbortController; bytes: number; t0: number } | null };
const kept = new Map<string, Store>();
/** every shot of the car asked for, one after another in the order they play (the first is there soonest), but those already had */
function fetchAll(car: string): Store {
  let of = kept.get(car); kept.delete(car);
  if (!of) of = { got: new Map(), here: new Set(), run: null };
  kept.set(car, of);                                                  // (the newest last)
  for (const [k, o] of kept) { if (kept.size <= KEEP) break; o.run?.stop.abort(); kept.delete(k); }
  if (of.run || FILM_SHOTS.every((s) => of.got.has(s))) return of;
  const st = of, run = { stop: new AbortController(), bytes: 0, t0: performance.now() }; st.run = run;
  let before: Promise<unknown> = Promise.resolve();
  for (const shot of FILM_SHOTS) {
    if (st.got.has(shot)) continue;
    const p: Promise<Got> = local ? Promise.resolve(addr(car, shot)) : before.then(() => fetch(addr(car, shot), { signal: run.stop.signal })).then((r) => { if (!r.ok) throw Error(String(r.status)); return r.blob(); }).then((b) => { run.bytes += b.size; return b; });
    p.then(() => st.here.add(shot), () => { if (st.got.get(shot) === p) st.got.delete(shot); });   // (one that failed is asked for again another time)
    st.got.set(shot, p); before = p;
  }
  before.then(() => {}, () => {}).then(() => { if (st.run === run) st.run = null; });
  return st;
}
/** the car's pictures not yet here are let go (it is no longer the one chosen, or the film can't be seen); what came stays */
function letGo(car: string) { const of = kept.get(car); if (!of?.run) return; of.run.stop.abort(); of.run = null; for (const s of FILM_SHOTS) if (!of.here.has(s)) of.got.delete(s); }
/** with shots 0 to `had` here: will each one after them be here before its cut, at the speed this run has had? */
function keepsUp(of: Store, cuts: Record<FilmShot, FilmCut>, had: number): boolean {
  const run = of.run; if (!run || local) return true;                  // (nothing on its way)
  if (!run.bytes) return false;                                         // (how fast is not known yet: one more first)
  const rate = run.bytes / Math.max(1, performance.now() - run.t0);    // bytes a ms
  let due = 0, toCome = 0;
  for (let k = 0; k < FILM_SHOTS.length; k++) {
    if (k > had) { toCome += cuts[FILM_SHOTS[k]].kb * 1024; if (toCome / rate > due - AHEAD_MS - SPARE_MS) return false; }
    due += cuts[FILM_SHOTS[k]].n * 1000 / FILM_FPS;
  }
  return true;
}
let plays = 0, begun = false;
type Reel = { img: HTMLImageElement; done: () => void };
/** the shot, decoded and at its first frame: each showing is a picture of its own (a new address), so it starts from the top */
async function reel(car: string, shot: FilmShot): Promise<Reel> {
  const b = await fetchAll(car).got.get(shot)!, url = typeof b === 'string' ? `${b}?${++plays}` : URL.createObjectURL(b);
  const img = new Image(); img.alt = ''; img.className = 'nx-clip'; img.decoding = 'sync'; img.dataset.car = car; img.src = url;
  const done = () => { if (typeof b !== 'string') URL.revokeObjectURL(url); };
  try { await img.decode(); } catch (e) { done(); throw e; }
  return { img, done };
}

/** what stands behind the picture, seen through its window: the paint's colour, curved (the window is the paint's share of the
 *  light as a screen shows it, where a paint twice as dark gives back less than half: fitted against the game's own picture of
 *  five paints, tools/menu-film.py `window` and `curve`, which this must stay alike), and a little of its finish (a metal one runs
 *  from light to dark across the car, a chrome one more so; a flat lacquer is the colour alone). The shots were drawn in each
 *  car's own lacquer: a finish changes the colour that comes through, not what the lacquer mirrors */
export function coatOf(hex: number, finish?: { metalness: number; roughness: number } | null): string {
  const lin = [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map((v) => (v / 255) ** 1.3), top = Math.max(...lin), rgb = lin.map((v) => (v + (top - v) * 0.06) * 255);
  const to = (k: number) => `rgb(${rgb.map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join(' ')})`;
  const m = finish ? Math.min(1, Math.max(0, (finish.metalness - 0.2) / 0.7)) : 0;
  return m > 0 ? `linear-gradient(100deg, ${to(-0.18 * m)} 30%, ${to(0.1 + 0.32 * m)} 70%, ${to(0.06 * m)} 100%)` : to(0);
}

/** `wide`: the car's name is a long one (the OC Hypercar's), and reaches under where the car stands in the shots from beside it (kit.css) */
export function Film({ car, coat, wide, live, onState }: { car: string; coat: CSSProperties['background']; wide?: boolean; live: boolean; onState: (s: FilmState) => void }) {
  const box = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), paint = useRef<HTMLElement>(null), say = useRef(onState); say.current = onState;
  // what is on screen, and the paint behind it
  const shown = useRef<(Reel & { car: string }) | null>(null), coatNow = useRef(coat); coatNow.current = coat;
  const cuts = FILM[car];
  const clear = () => { const el = box.current; shown.current?.done(); shown.current = null; host.current?.replaceChildren(); if (el) { delete el.dataset.on; delete el.dataset.shot; } };
  useEffect(() => { if (paint.current && (!shown.current || shown.current.car === car)) paint.current.style.background = String(coat); }, [coat, car]);
  useEffect(() => clear, []);                                           // (Home left: nothing kept)
  useEffect(() => {
    const el = box.current, into = host.current;
    if (!cuts || !el || !into) { clear(); say.current('none'); return; }
    if (!live) { clear(); say.current('loading'); return; }
    let on = true, timer = 0, first = true;
    const stop = () => { on = false; clearTimeout(timer); letGo(car); };
    const fail = () => { if (!on) return; stop(); clear(); say.current('failed'); };
    const show = (i: number, next: Reel) => {
      const shot = FILM_SHOTS[i], ms = cuts[shot].n * 1000 / FILM_FPS, began = performance.now(), j = (i + 1) % FILM_SHOTS.length;
      into.replaceChildren(next.img); shown.current?.done(); shown.current = { ...next, car };      // the cut
      if (paint.current) paint.current.style.background = String(coatNow.current);
      el.dataset.shot = shot;
      if (first) { first = false; if (el.dataset.on === undefined) el.dataset.on = other ? 'cut' : begun ? 'again' : ''; begun = true; say.current('playing'); }   // (the page's first comes up slowly over the still; a return, quickly; another car's is a cut)
      timer = window.setTimeout(() => {
        reel(car, FILM_SHOTS[j]).then((r) => {
          if (!on) { r.done(); return; }
          timer = window.setTimeout(() => show(j, r), Math.max(0, began + ms - performance.now()));
        }, fail);
      }, Math.max(0, ms - AHEAD_MS));
    };
    // a shot is up (another car's): it goes now, and this car's still stands until its own first shot cuts in
    const other = !!shown.current; if (other) clear();
    say.current('loading');
    timer = window.setTimeout(async () => {
      try {
        const of = fetchAll(car);
        // the first shot, and as many more as it takes for the rest to be here before their cuts
        for (let i = 0; i < FILM_SHOTS.length; i++) { await of.got.get(FILM_SHOTS[i]); if (!on) return; if (keepsUp(of, cuts, i)) break; }
        const r = await reel(car, FILM_SHOTS[0]);
        if (on) show(0, r); else r.done();
      } catch { fail(); }
    }, other ? CARD_MS : begun ? 0 : START_MS);
    return stop;
  }, [car, live, cuts]);
  if (!cuts) return null;
  return (
    <div className="nx-film" ref={box} data-film-car={car} data-wide={wide || undefined}>
      <div className="nx-frame"><i className="nx-coat" ref={paint} /><div className="nx-reel" ref={host} /></div>
    </div>
  );
}
