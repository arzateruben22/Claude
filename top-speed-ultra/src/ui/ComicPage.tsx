// Unstoppable Heat begins (owner, 2026-12-29): the drive freezes into a comic page. The owner's own page art
// (owner-refs/images/vv-heat6-2026-12-29/) lies over three panels: the frame the drive stopped on, in ink and dots; the driver
// being played, shouting; and what has changed. It is up as long as the game stands still (Game.comicT) and takes no touches,
// so Pause works under it. With reduced motion it is simply there, and then not.
import { useLayoutEffect, useRef } from 'react';
import { inkDrive, inkDriver } from './comicInk';
import upright from './assets/heat/comic-portrait.webp';
import wide from './assets/heat/comic-landscape.webp';
import bubble from './assets/heat/shout-bubble.webp';
import './comicPage.css';

// the drivers as they look here: one brow up, wide eyes, calm all the same (owner, 2026-12-29; made by tools/comic-faces.py)
const FACES = import.meta.glob('./assets/heat/faces/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const comicFace = (id: string) => FACES[`./assets/heat/faces/${id}.webp`] ?? '';

export interface Comic { shot: HTMLCanvasElement; secs: number }

// the pictures, read and ready before the page is wanted (Heat 5 has begun): nothing is decoded as the frame freezes
const drivers = new Map<string, HTMLCanvasElement>(), kept: HTMLImageElement[] = [];
const picture = (src: string) => { const i = new Image(); i.src = src; kept.push(i); return i.decode().then(() => i); };
export function warmComic(portrait: string) {
  if (!kept.length) for (const s of [upright, wide, bubble]) void picture(s).catch(() => undefined);
  if (drivers.has(portrait)) return;
  const c = document.createElement('canvas'); drivers.set(portrait, c);
  void picture(portrait).then((i) => { c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d')?.drawImage(i, 0, 0); inkDriver(c); c.dispatchEvent(new Event('ready')); }, () => drivers.delete(portrait));
}

export function ComicPage({ comic, portrait }: { comic: Comic; portrait: string }) {
  const drive = useRef<HTMLDivElement>(null), who = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { inkDrive(comic.shot); drive.current?.replaceChildren(comic.shot); }, [comic]);
  useLayoutEffect(() => {
    warmComic(portrait); const from = drivers.get(portrait)!, c = document.createElement('canvas');
    const draw = () => { c.width = from.width; c.height = from.height; c.getContext('2d')?.drawImage(from, 0, 0); };
    draw(); from.addEventListener('ready', draw); who.current?.replaceChildren(c);
    return () => from.removeEventListener('ready', draw);
  }, [portrait]);
  return (
    <div className="comic" style={{ '--secs': `${comic.secs}s` } as React.CSSProperties}>
      <p className="comic-sr" role="status">They've cut my brakes!! Unstoppable Heat. No brakes. 225 miles an hour minimum.</p>
      <div className="comic-page" aria-hidden="true">
        <div className="comic-drive" ref={drive} />
        <div className="comic-who"><div ref={who} /></div>
        <div className="comic-facts"><p><b>No brakes</b><i>225 mph</i><span>minimum</span></p></div>
        <picture><source media="(orientation: landscape)" srcSet={wide} /><img className="comic-art" src={upright} alt="" /></picture>
        <h2 className="comic-title"><span>Unstoppable</span> <span>Heat</span></h2>
        <div className="comic-shout"><img src={bubble} alt="" /><p>They've cut <br />my brakes!!</p></div>
      </div>
    </div>
  );
}
