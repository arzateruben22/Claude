// A car on the menu: its picture, and the live car over it (owner, 2026-12-21: "make sure they look HD on the main menu as
// well too when navigating between cars"; owner-refs/briefs/menu-cars-hd-2026-12-21.md). Three parts, for any menu:
//
//   <CarPicture>  the car's picture on a card: one <img>, sharp at a phone's full resolution from its first frame. It shows
//                 what Game.carPicture gives: the car's own picture, or the shipped one of the same car until its own is
//                 made, and swaps only to an image that is already decoded. Never a canvas: iPhone Safari's canvas memory
//                 is small, and past it the cards had no car in them (owner, v88; v92).
//   <LiveCar>     the live car for the one card in the middle, once it has settled: a canvas over the picture that the
//                 showroom's stage draws into. It is empty, and holds no memory, until the live car is drawn, which then
//                 takes over from the picture in a short cross-fade (Game.openReveal).
//   <CarView>     the two together, in a card's stage.
//
// The card's own CSS says how big it is; both parts keep the car's true shape inside it (16:9, `object-fit: contain`).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Game, CarLook } from '../game/Game';
import { decodedImage, freeCanvas, stagePixels } from '../game/carPictures';

/** `near`: how many cards it is from the middle one (0 the middle): the next on each side are made first. `strict`: only
 *  this very look will do (a product card that names it): nothing until it is made */
export function CarPicture({ game, look, near = 9, className = 'car-still', strict = false }: { game: Game; look: CarLook; near?: number; className?: string; strict?: boolean }) {
  const now = useRef(look); now.current = look;
  const key = game.pictureKey(look);
  const [shown, show] = useState(() => game.carPicture(look, near));
  useEffect(() => {
    let gone = false, want = '';
    const next = () => {
      const p = game.carPicture(now.current, near);
      if (p.src === want) return;
      want = p.src;
      const put = () => { if (!gone && want === p.src) show((was) => (was.src === p.src && was.own === p.own ? was : p)); };
      void decodedImage(p.src).then(put, () => { if (want === p.src) want = ''; });   // (it did not load: asked again as the next one lands)
    };
    next();
    const off = game.onShowroomStill(next);
    return () => { gone = true; off(); };
  }, [game, key, near]);
  if (!shown.src || (strict && !shown.own)) return null;   // (a car with no shipped picture: nothing until its own is made)
  // (data-ready: the car's own picture is on the card, loaded; the loading screen and the suite read it)
  return <img className={className} src={shown.src} alt="" decoding="sync" draggable={false} data-own={shown.own ? '1' : '0'}
    onLoad={(e) => { const i = e.currentTarget; if (i.dataset.own === '1' && i.naturalWidth) i.dataset.ready = '1'; else delete i.dataset.ready; }}
    onError={() => show(game.carPicture(now.current, near))} />;
}

const LIVE_AFTER_MS = 500, ASKED_AFTER_MS = 220;   // (a picture is up already: the live car waits for the player to rest on it)
const REVEAL_SEEN = 'tsu.founderReveal';
/** the live car on the stage, over its picture. One at a time: the card in the middle, or the Paint tab's car. A new paint
 *  repaints it live (Game.setRevealPaint). `reveal`: the Founder Edition's stage, which plays its reveal the first time on
 *  this device (the car turns on its table while its lights wake) and is still after that, or with reduced motion */
export function LiveCar({ game, look, label, reveal = false }: { game: Game; look: CarLook; label: string; reveal?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef(look), was = useRef('');
  now.current = look;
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
    let seen = true;
    if (reveal) try { seen = localStorage.getItem(REVEAL_SEEN) === '1'; } catch { /* a convenience */ }
    const id = window.setTimeout(() => {
      const css = getComputedStyle(cv);
      game.openReveal(cv, reveal && !seen, { ...now.current, reveal, over: stagePixels(parseFloat(css.width) || cv.clientWidth, parseFloat(css.height) || cv.clientHeight) });
      if (!seen) try { localStorage.setItem(REVEAL_SEEN, '1'); } catch { /* a convenience */ }
    }, !seen ? 60 : game.carPicture(now.current, 0).own ? LIVE_AFTER_MS : ASKED_AFTER_MS);
    return () => { window.clearTimeout(id); game.closeReveal(); };
  }, [game, look.car, look.rim, reveal, box]);
  // (its canvas memory handed back as the card goes: iOS counts a canvas until it is collected)
  useLayoutEffect(() => { const cv = ref.current; return () => freeCanvas(cv); }, []);
  useEffect(() => { game.setRevealPaint(look.paint, now.current.look ?? null); }, [game, look.paint, look.look?.id]);
  return <canvas ref={ref} className="car-live" width={0} height={0} role="img" aria-label={label} />;
}

/** a card's car: its picture, and with `live` the live car over it (the same <img> stays under it, so the card never has a
 *  gap when the live car comes or goes) */
export function CarView({ game, look, near = 0, live = false, reveal = false, label = '' }: { game: Game; look: CarLook; near?: number; live?: boolean; reveal?: boolean; label?: string }) {
  return <>
    <CarPicture game={game} look={look} near={near} className={live ? 'car-under' : 'car-still'} />
    {live && <LiveCar key={reveal ? 'reveal' : 'car'} game={game} look={look} reveal={reveal} label={label} />}
  </>;
}
