import { useLayoutEffect, useRef, useState } from 'react';
import { gameLink } from '../ultra/showcase';
import type { Game } from '../game/Game';
import type { PhotoRig } from '../game/photo';
import { loadMark, shareImage } from './runCard';
import { photoResult } from '../ultra/events';
import './photo.css';

const filters = { Original: 'none', Sunset: 'sepia(0.6)', Noir: 'grayscale(1)' };
type Look = keyof typeof filters;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// A canvas copy only at shutter time. No readback, new GL context or preserved framebuffer in play.
async function takePhoto(game: Game, look: Look) {
  const mark = await loadMark();
  const source = game.photoFrame(), c = document.createElement('canvas');
  const scale = Math.min(1, 1920 / Math.max(source.width, source.height));
  const w = c.width = Math.round(source.width * scale), h = c.height = Math.round(source.height * scale);
  const ctx = c.getContext('2d')!;
  const native = typeof ctx.filter === 'string';
  ctx.filter = filters[look]; ctx.drawImage(source, 0, 0, w, h); ctx.filter = 'none';
  if (!native && look !== 'Original') {
    // Older WebKit has CSS filters but no canvas filter. Apply the same colour matrix on export.
    const pic = ctx.getImageData(0, 0, w, h), d = pic.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (look === 'Noir') d[i] = d[i + 1] = d[i + 2] = .2126 * r + .7152 * g + .0722 * b;
      else {
        d[i] = .4 * r + .6 * (.393 * r + .769 * g + .189 * b);
        d[i + 1] = .4 * g + .6 * (.349 * r + .686 * g + .168 * b);
        d[i + 2] = .4 * b + .6 * (.272 * r + .534 * g + .131 * b);
      }
    }
    ctx.putImageData(pic, 0, 0);
  }
  // Keep the link in the pixels too, for saved PNGs and share sheets that discard the URL.
  const size = Math.min(w * .033, h * .047);
  const u = Math.min(w * .2, h * .32), y = h - 2.05 * size;
  const shade = ctx.createLinearGradient(0, h - u, 0, h);
  shade.addColorStop(0, 'transparent'); shade.addColorStop(1, '#050713e6');
  ctx.fillStyle = shade; ctx.fillRect(0, h - u, w, u);
  if (mark) ctx.drawImage(mark, u * .15, y - u * .31, u, u * 171 / 480);
  ctx.font = '600 ' + size + 'px sans-serif'; ctx.fillStyle = '#e8f5ff';
  // (no link printed unless the build names the game's address: showcase.ts gameLink)
  if (gameLink) ctx.fillText(gameLink, u * .15, h - size * .54, w - u * .3);
  ctx.fillStyle = 'white'; ctx.font = 'italic 900 ' + u * .26 + 'px sans-serif';
  ctx.fillText(mark ? 'ULTRA' : 'OC ULTRA', u * (mark ? 1.17 : .15), y);
  const result = await shareImage(c, 'oc-ultra-photo.png');
  photoResult(result);
  return result;
}

export function PhotoMode({ game }: { game: Game }) {
  const [rig, open] = useState<PhotoRig | null>(null);
  const [look, choose] = useState<Look>('Original'), [pan, setPan] = useState(false);
  const [note, say] = useState(''), [busy, saving] = useState(false);
  const drag = useRef({ x: 0, y: 0 });
  const launch = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!rig) return;
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      e.preventDefault(); e.stopImmediatePropagation(); open(null);
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      game.photoMode(false);
      requestAnimationFrame(() => launch.current?.focus());
    };
  }, [game, rig]);
  useLayoutEffect(() => {
    if (!rig) return;
    const style = game.renderer.domElement.style, prev = style.filter;
    style.filter = filters[look];
    return () => { style.filter = prev; };
  }, [game, rig, look]);
  if (!rig) return <button className="photo-launch" ref={launch} onClick={() => {
    setPan(false); choose('Original'); say(''); open(game.photoMode(true)); void loadMark();
  }}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/>
    </svg>Photo mode
  </button>;
  const move = (x: number, y: number) => {
    if (pan) { rig.slide = clamp(rig.slide - x * .018, -12, 12); rig.lift = clamp(rig.lift + y * .018, -4, 8); }
    else { rig.azimuth -= x * .012; rig.height = clamp(rig.height + y * .021, .25, 12); }
  };
  const save = async () => {
    saving(true); say('Saving…');
    try { say(({ shared: 'Shared', saved: 'Photo saved', declined: 'Cancelled', failed: 'Could not save' })[await takePhoto(game, look)]); }
    catch { say('Could not save'); } finally { saving(false); }
  };
  return <section className="photo-mode" role="dialog" aria-label="Photo mode">
    <header><button autoFocus onClick={() => open(null)}>Back</button><span role="status">{note || 'Drag or use arrows'}</span>
      <button className="shutter" disabled={busy} onClick={save}>Share photo</button></header>
    <div className="photo-pad" tabIndex={0} role="group" aria-label="Camera. Drag or use arrow keys."
      onKeyDown={(e) => {
        if (!e.key.startsWith('Arrow')) return;
        e.preventDefault(); move(e.key === 'ArrowLeft' ? -12 : e.key === 'ArrowRight' ? 12 : 0, e.key === 'ArrowUp' ? 12 : e.key === 'ArrowDown' ? -12 : 0);
      }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        move(e.clientX - drag.current.x, e.clientY - drag.current.y);
        drag.current = { x: e.clientX, y: e.clientY };
      }}/>
    <footer>
      <div>
        <button aria-pressed={!pan} onClick={() => setPan(false)}>Orbit</button>
        <button aria-pressed={pan} onClick={() => setPan(true)}>Pan</button>
        <label>Distance<input type="range" min="2" max="20" step=".1" defaultValue={rig.distance} onChange={(e) => { rig.distance = e.target.valueAsNumber; }}/></label>
      </div>
      <div>{(Object.keys(filters) as Look[]).map((key) => <button key={key} aria-pressed={look === key} onClick={() => choose(key)}>{key}</button>)}</div>
    </footer>
  </section>;
}
