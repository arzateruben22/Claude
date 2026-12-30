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

// two jets and two helicopters over the drive, in ink (owner, 2026-12-29: "a few helicopters and jets, nothing too crazy"). Our own shapes
const Jet = ({ at }: { at: string }) => <svg className={`comic-air ${at}`} viewBox="0 0 120 70">
  <path className="fire" d="M50 46 L40 68 L54 56 L60 69 L66 56 L80 68 L70 46Z" />
  <path d="M60 2 L66 20 L70 28 L114 48 L113 54 L74 48 L72 52 L80 60 L66 57 L60 53 L54 57 L40 60 L48 52 L46 48 L7 54 L6 48 L50 28 L54 20Z" /><path className="glint" d="M60 11 L63 22 L60 28 L57 22Z M72 33 L98 46 L74 42Z" />
</svg>;
const Heli = ({ at }: { at: string }) => <svg className={`comic-air ${at}`} viewBox="0 0 130 64">
  <path d="M4 9 L62 6 L122 10 L122 14 L66 12 L66 18 C80 18 88 26 90 34 C90 42 82 46 70 46 L46 46 C38 45 34 40 32 35 L10 30 L4 18 L10 17 L15 25 L36 26 C42 20 50 18 60 18 L60 12 L4 13Z M44 46 L48 46 L45 54 L41 54Z M70 46 L74 46 L76 54 L72 54Z M34 53 L86 53 L91 49 L92 53 L87 58 L34 58Z" /><path className="glint" d="M70 22 C78 23 84 29 85 35 L70 35Z M54 23 L66 22 L66 34 L52 34Z" />
</svg>;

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
        <div className="comic-sky"><Jet at="j1" /><Jet at="j2" /><Heli at="h1" /><Heli at="h2" /></div>
        <div className="comic-who"><div ref={who} /></div>
        <div className="comic-facts"><p><b>No brakes</b><i>225 mph</i><span>minimum</span></p></div>
        <picture><source media="(orientation: landscape)" srcSet={wide} /><img className="comic-art" src={upright} alt="" /></picture>
        <h2 className="comic-title"><span>Unstoppable</span> <span>Heat</span></h2>
        <div className="comic-shout"><img src={bubble} alt="" /><p>They've cut <br />my brakes!!</p></div>
      </div>
    </div>
  );
}
