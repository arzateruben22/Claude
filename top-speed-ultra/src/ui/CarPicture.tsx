// A car on the menu: its picture, and the live car over it (owner, 2026-12-21: "make sure they look HD on the main menu as
// well too when navigating between cars"; owner-refs/briefs/menu-cars-hd-2026-12-21.md). Three parts, for any menu:
//
//   <CarPicture>  the car's picture on a card: one <img>, sharp at a phone's full resolution from its first frame. It shows
//                 what Game.carPicture gives: the car's own picture, or the shipped one of the same car until its own is
//                 made, and swaps only to an image that is already decoded. A car that is repainted or re-wheeled on its
//                 card keeps the look it had until the new one's picture is there, never the shipped picture's factory
//                 paint in between. Never a canvas: iPhone Safari's canvas memory is small, and past it the cards had no
//                 car in them (owner, v88; v92).
//   <LiveCar>     the live car for the one card in the middle, once it has settled: a canvas over the picture that the
//                 showroom's stage draws into. It is empty, and holds no memory, until the live car is drawn, which then
//                 takes over from the picture in a short cross-fade (Game.openReveal).
//   <CarView>     the two together, in a card's stage.
//
// The card's own CSS says how big it is; both parts keep the car's true shape inside it (16:9, `object-fit: contain`).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Game, CarLook } from '../game/Game';
import { decodedImage, freeCanvas, stagePixels } from '../game/carPictures';
import { GxIco } from './garage/icons';

// what a card shows. `own`: the picture of the very look asked for; `real`: of a look this car was asked for in (its own then),
// not the shipped one standing in
interface Shown { src: string; own: boolean; who: string; real: boolean }
const asShown = (p: { src: string; own: boolean; who: string }): Shown => ({ ...p, real: p.own });

/** `near`: how many cards it is from the middle one (0 the middle): the next on each side are made first. `strict`: only
 *  this very look will do (a product card that names it): nothing until it is made */
export function CarPicture({ game, look, near = 9, className = 'car-still', strict = false }: { game: Game; look: CarLook; near?: number; className?: string; strict?: boolean }) {
  const now = useRef(look); now.current = look;
  const key = game.pictureKey(look);
  const [shown, show] = useState(() => asShown(game.carPicture(look, near))), up = useRef(shown); up.current = shown;
  useEffect(() => {
    let gone = false, want = '';
    const done = game.wantPicture(now.current);   // (its picture is made only while a card still wants it)
    const next = () => {
      const p = game.carPicture(now.current, near);
      // the same car in a look whose picture is still to be made: the look it had stays up
      if (!p.own && up.current.real && up.current.who === p.who) { want = ''; show((was) => (was.own ? { ...was, own: false } : was)); return; }
      if (p.src === want) return;
      want = p.src;
      const put = () => { if (!gone && want === p.src) show((was) => (was.src === p.src && was.own === p.own ? was : asShown(p))); };
      if (p.src === up.current.src) put();
      else void decodedImage(p.src).then(put, () => { if (want === p.src) want = ''; });   // (it did not load: asked again as the next one lands)
    };
    next();
    const off = game.onShowroomStill(next);
    return () => { gone = true; off(); done(); };
  }, [game, key, near]);
  // data-ready: the car's own picture is on the card, loaded (the loading screen and the suite read it)
  const img = useRef<HTMLImageElement>(null);
  const mark = () => { const i = img.current; if (!i) return; if (shown.own && i.complete && i.naturalWidth) i.dataset.ready = '1'; else delete i.dataset.ready; };
  useEffect(mark, [shown]);
  if (!shown.src || (strict && !shown.own)) return null;   // (a car with no shipped picture: nothing until its own is made)
  return <img ref={img} className={className} src={shown.src} alt="" decoding="sync" draggable={false} data-own={shown.own ? '1' : '0'}
    onLoad={mark} onError={() => show(asShown(game.carPicture(now.current, near)))} />;
}

const OPEN_MS = 220, LIVE_WAIT_MS = 700;   // (a card the player only passes opens nothing; with the car's own picture up, its live car waits until the player rests on it)
const REVEAL_SEEN = 'tsu.founderReveal';
/** the live car on the stage, over its picture. One at a time: the card in the middle, or the Paint tab's car. A new paint
 *  repaints it live (Game.setRevealPaint). `reveal`: the Founder Edition's stage, which plays its reveal the first time on
 *  this device (the car turns on its table while its lights wake) and is still after that, or with reduced motion.
 *  `butterfly`: a button that opens its butterfly doors ('coach': the OC Halo's, hinged at the front); `turns`: one that shows it from behind */
export function LiveCar({ game, look, label, reveal = false, butterfly = false, turns = false }: { game: Game; look: CarLook; label: string; reveal?: boolean; butterfly?: boolean | 'coach'; turns?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef(look), was = useRef('');
  now.current = look;
  const [open, setOpen] = useState(false), wanted = useRef(false);   // (its doors, or the car turned round)
  const [box, setBox] = useState('');   // (the card's size, once it has changed: a phone turned on its side)
  useEffect(() => {
    const cv = ref.current; if (!cv || typeof ResizeObserver !== 'function') return;
    let last = '';
    const ro = new ResizeObserver(() => { const b = `${cv.clientWidth}x${cv.clientHeight}`; if (last && b !== last) setBox(b); last = b; });
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const cv = ref.current; if (!cv) return;
    // (another car or another shape of card: nothing of the last one over the picture. The same car on other wheels keeps the
    // live car it has until the re-wheeled one has drawn, 2026-12-02)
    if (was.current !== look.car + box) freeCanvas(cv);
    was.current = look.car + box;
    game.warmFullModel();
    let seen = true;
    if (reveal) try { seen = localStorage.getItem(REVEAL_SEEN) === '1'; } catch { /* a convenience */ }
    const id = window.setTimeout(() => {
      const css = getComputedStyle(cv);
      let w = parseFloat(css.width) || cv.clientWidth, h = parseFloat(css.height) || cv.clientHeight;
      // (a card that crops the 16:9 picture to its own shape, the garage's: the live car is drawn 16:9 too and cropped the same,
      // or it changes size as it takes over from the picture)
      if (css.objectFit === 'cover') { w = Math.max(w, h * 16 / 9); h = 2 * Math.floor(w * 9 / 32 + 0.01); }   // (whole, even points: garage.css)
      game.openReveal(cv, reveal && !seen, { ...now.current, reveal, butterfly: !!butterfly, wait: LIVE_WAIT_MS, over: stagePixels(w, h) });
      if (wanted.current) if (butterfly) game.showDoors(true); else game.showBack(true);
      if (!seen) try { localStorage.setItem(REVEAL_SEEN, '1'); } catch { /* a convenience */ }
    }, reveal ? 60 : OPEN_MS);
    return () => { window.clearTimeout(id); game.closeReveal(); };
  }, [game, look.car, look.body, look.rim, reveal, butterfly, box]);
  // (its canvas memory handed back as the card goes: iOS counts a canvas until it is collected)
  useLayoutEffect(() => { const cv = ref.current; return () => freeCanvas(cv); }, []);
  useEffect(() => { game.setRevealPaint(look.paint, now.current.look ?? null); }, [game, look.paint, look.look?.id]);
  const what = butterfly === 'coach' ? 'doors' : 'butterfly doors';
  return <>
    <canvas ref={ref} className="car-live" width={0} height={0} role="img" aria-label={label} />
    {(butterfly || turns) && <button type="button" className={'gx-pill ' + (butterfly ? 'car-doors' : 'car-back')} aria-pressed={open}
      aria-label={butterfly ? (open ? `Close both ${what}` : `Open both ${what}`) : open ? 'See the front' : 'See the back'}
      onClick={() => { wanted.current = !open; setOpen(!open); if (butterfly) game.showDoors(!open); else game.showBack(!open); }}>
      <span><GxIco name={butterfly ? 'doors' : 'turn'} />{butterfly ? (open ? 'Close doors' : 'Open doors') : open ? 'Front' : 'Back'}</span>
    </button>}
  </>;
}

/** a card's car: its picture, and with `live` the live car over it (the same <img> stays under it, so the card never has a
 *  gap when the live car comes or goes) */
export function CarView({ game, look, near = 0, live = false, reveal = false, butterfly = false, turns = false, label = '' }: { game: Game; look: CarLook; near?: number; live?: boolean; reveal?: boolean; butterfly?: boolean | 'coach'; turns?: boolean; label?: string }) {
  return <>
    <CarPicture game={game} look={look} near={near} className={live ? 'car-under' : 'car-still'} />
    {live && <LiveCar key={reveal ? 'reveal' : 'car'} game={game} look={look} reveal={reveal} butterfly={butterfly} turns={turns} label={label} />}
  </>;
}
