// The World Map (U4 in PROJECT_OC_UI_TARGET.md; the style library's 03 MAP_NAVIGATION, ULTRA: a dark map with the
// roads lit in the accent). A full-screen canvas drawn from the real network (OpenStreetMap via Overture, ODbL):
// every freeway and, zoomed in, every ramp; the route shields; the cities; you and your planned route while driving;
// and our own places. Drag (or one finger) pans, the wheel or a pinch zooms. The list on the side does only what
// exists: navigate to a freeway or a place while driving; on the menu, start on a freeway or at a real exit.
// Houses and characters are roadmap and say so. It opens from the menu's rail and the pause screen, so the game is on
// the menu or paused while it is up.
import { STREETS_CLOSED } from '../game/streets-open';
import driveData from '../data/anaheim/drive.json?raw';
import { HOUSE_NAME, FORECOURT } from '../onfoot/venues/house/def';
import { HOMES, homeById, homeXZ } from '../game/homes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import type { Path } from '../game/world/Path';
import { STARTS } from '../game/settings';
import { Ico } from './Icons';
import { BAR_NAME } from '../onfoot/venues/sportsbar/brand';
import { LOT_START } from '../onfoot/lot57/coords';
import { BAR_AISLE, LOT57_NAME } from '../game/venue-names';

// the network's projection (tools/oc-network/common.py): metres east (x) and south (z) of 33.72 N, 117.83 W
const LAT0 = 33.72, LON0 = -117.83, KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 110574;
const proj = (lat: number, lon: number): [number, number] => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
// city centres (public coordinates), for orientation only; nothing here claims a boundary. The first eight are the
// largest and show at every zoom; the rest only when there is room
const CITIES: [string, number, number][] = [
  ['Anaheim', 33.8366, -117.9143], ['Santa Ana', 33.7455, -117.8677], ['Irvine', 33.6846, -117.8265], ['Huntington Beach', 33.6595, -117.9988],
  ['Garden Grove', 33.7743, -117.938], ['Fullerton', 33.8704, -117.9242], ['Costa Mesa', 33.6411, -117.9187], ['Mission Viejo', 33.6, -117.672],
  ['Orange', 33.7879, -117.8531], ['Newport Beach', 33.6189, -117.9289], ['Westminster', 33.7513, -117.994], ['Lake Forest', 33.647, -117.6892],
  ['Tustin', 33.7459, -117.8262], ['Yorba Linda', 33.8886, -117.8131], ['San Clemente', 33.427, -117.612], ['Laguna Beach', 33.5427, -117.7854],
  ['Brea', 33.9167, -117.9001], ['Placentia', 33.8722, -117.8703], ['Dana Point', 33.4669, -117.6981],
];
// our own places (fictional), at their real spots
const OTHER_HOMES = HOMES.filter(h => h.id !== 'orangewood');
const PLACES = [
  { id: 'lot57', name: LOT57_NAME, blurb: 'Our own taproom and yard on Orangewood Avenue, Anaheim. Park in the lot and get out.', ...LOT_START },
  { id: 'stoppage', name: BAR_NAME, blurb: 'Our own sports bar and cantina on South Claudina Way, Anaheim. Park in the court and get out.', ...BAR_AISLE },
  { id: 'orangewood', name: HOUSE_NAME, blurb: 'Your studio above the tire shop on South Dupont Drive.', ...FORECOURT },
].filter((p) => !STREETS_CLOSED || p.id === 'stoppage');

type Tab = 'freeways' | 'places';
interface View { cx: number; cz: number; mpp: number }      // centre (world metres) and metres per CSS pixel
interface Props {
  game: Game; driving: boolean; navTarget: string | null;
  back: string; onClose: () => void; onNavigate: (label: string | null) => void;
  onStartFreeway: (label: string) => void; onStartExit: (key: string) => void;
  onGoTo?: () => void;  // while driving: the Go to card (a place, or a freeway and direction), the pause screen's old "Go to a freeway"
  focusHome?: string;   // open on the Places tab, centred on this home (the Lifestyle panel's "On the map")
}

// the page's tokens, so the map takes the atmosphere and the look on screen
function tokens() {
  const css = getComputedStyle(document.querySelector('.overlay.worldmap') ?? document.documentElement), v = (n: string, d: string) => css.getPropertyValue(n).trim() || d;
  return { void: v('--void', '#030915'), night: v('--night-2', '#0c1320'), ink: v('--ink', '#f6fbff'), dim: v('--dim', '#b9c6d8'), faint: v('--faint', '#8c9bb2'),
    ice: v('--ice', '#408cff'), cyan: v('--cyan', '#8bd6ff'), hi: v('--ice-hi', '#bfe4ff'), deep: v('--ice-deep', '#1f6fd6'), ember: v('--ember', '#ee1e0a') };
}
const hexA = (hex: string, a: number) => (/^#[0-9a-f]{6}$/i.test(hex) ? `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})` : hex);
const routeNo = (label: string) => /^(?:I|CA)-(\d+)/.exec(label)?.[1] ?? label;

function bounds(paths: Path[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of paths) { x0 = Math.min(x0, p.minX); x1 = Math.max(x1, p.maxX); z0 = Math.min(z0, p.minZ); z1 = Math.max(z1, p.maxZ); }
  return { x0, x1, z0, z1 };
}
// the part of the screen the map is seen in: left of the side list on a wide screen, above the sheet on a phone
function region(w: number, h: number) { const top = 84; return w > 760 ? { x: 70, y: top, w: w - 360 - 70, h: h - top } : { x: 0, y: top, w, h: h * 0.54 - top }; }   // clear of the title, the zoom buttons and the list
// a view that fits the bounds into that part of the screen, centred in it
function fit(b: { x0: number; x1: number; z0: number; z1: number }, w: number, h: number, pad = 48): View {
  const r = region(w, h), mpp = Math.max((b.x1 - b.x0) / Math.max(1, r.w - pad * 2), (b.z1 - b.z0) / Math.max(1, r.h - pad * 2), 2);
  return { cx: (b.x0 + b.x1) / 2 - (r.x + r.w / 2 - w / 2) * mpp, cz: (b.z0 + b.z1) / 2 - (r.y + r.h / 2 - h / 2) * mpp, mpp };
}

// The two Orangewood pins share a block. Keep their 44 px touch targets
// separate, including when Lifestyle opens the map directly on the studio.
function placeView(p: typeof PLACES[number], w: number, h: number): View {
  const r = region(w, h);
  const nearest = Math.min(800, ...PLACES.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.z - p.z)));
  const mpp = Math.max(1.2, Math.min(6, nearest / 56));
  return { cx: p.x - (r.x + r.w / 2 - w / 2) * mpp, cz: p.z - (r.y + r.h / 2 - h / 2) * mpp, mpp };
}

// Use the same baked decimetre centre lines as StreetGraph. A close map
// can be entirely inside the freeway ring. Build only while zoomed in.
function streetLines() {
  const streets = new Path2D(), avenues = new Path2D();
  const { roads }: { roads: number[][] } = JSON.parse(driveData);
  for (const row of roads) {
    const line = Math.abs(row[1]) >= 2 ? avenues : streets;
    line.moveTo(row[2] / 10, row[3] / 10);
    for (let i = 4; i < row.length; i += 2) line.lineTo(row[i] / 10, row[i + 1] / 10);
  }
  return { streets, avenues };
}

export function WorldMap({ game, driving, navTarget, back, onClose, onNavigate, onStartFreeway, onStartExit, onGoTo, focusHome }: Props) {
  const cv = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null);
  const fh = focusHome ? homeById(focusHome) : undefined, fxz = fh ? homeXZ(fh) : null;
  const [tab, setTab] = useState<Tab>(fh ? 'places' : 'freeways');
  const [place, setPlace] = useState<string | null>(fh?.id === 'orangewood' ? HOUSE_NAME : null);   // a venue picked on the Places tab (navigate there while driving)
  const [sel, setSel] = useState<string | null>(navTarget ?? (driving ? game.path.label || null : null));
  const [view, setView] = useState<View | null>(fxz ? { cx: fxz.x, cz: fxz.z, mpp: 14 } : null);
  const close = !!view && view.mpp <= 8;
  const roads = useMemo(() => close ? streetLines() : null, [close]);
  const owned = game.profile.p.homes, home = game.profile.p.home;
  const mains = game.net.mains, all = useMemo(() => bounds(mains), [mains]);
  const exits = useMemo(() => (sel ? game.exitsFor(sel) : []), [game, sel]);

  // the first view: you and the freeways around you while driving, the whole county on the menu
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    const destination = PLACES.find(p => p.id === focusHome);
    if (destination) setView(placeView(destination, w, h));
    else if (driving) setView({ cx: game.phys.x, cz: game.phys.z, mpp: 18 });
    else if (!focusHome) setView(fit(all, w, h));
  }, [all, driving, game, focusHome]);

  // pan and zoom: pointer drag, a two-finger pinch, the wheel; zoom keeps the point under the cursor still
  const pts = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef(0);
  const zoomAt = useCallback((f: number, sx: number, sy: number) => {
    setView((v) => {
      if (!v || !wrap.current) return v;
      const w = wrap.current.clientWidth, h = wrap.current.clientHeight, mpp = Math.min(160, Math.max(1.2, v.mpp * f));
      const wx = v.cx + (sx - w / 2) * v.mpp, wz = v.cz + (sy - h / 2) * v.mpp;
      return { cx: wx - (sx - w / 2) * mpp, cz: wz - (sy - h / 2) * mpp, mpp };
    });
  }, []);
  const pickPlace = (p:typeof PLACES[number]) => {
    const el=wrap.current;
    if (!el) return;
    setView(placeView(p, el.clientWidth, el.clientHeight));
    setPlace(p.name); setTab('places');
  };
  const tap=useRef<{x:number;y:number}|null>(null);
  const onDown = (e: React.PointerEvent) => {
    tap.current=pts.current.size===0 ? {x:e.clientX,y:e.clientY} : null;
    (e.target as Element).setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch.current = 0; };
  const onMove = (e: React.PointerEvent) => {
    const prev = pts.current.get(e.pointerId); if (!prev) return;
    if (tap.current && Math.hypot(e.clientX-tap.current.x,e.clientY-tap.current.y)>6) tap.current=null;
    const all2 = [...pts.current.entries()];
    if (all2.length >= 2) {
      const [a, b] = all2.map(([id, p]) => (id === e.pointerId ? { x: e.clientX, y: e.clientY } : p));
      const d = Math.hypot(a.x - b.x, a.y - b.y), r = wrap.current!.getBoundingClientRect();
      if (pinch.current > 0) zoomAt(pinch.current / d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      pinch.current = d;
    } else {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      setView((v) => (v ? { ...v, cx: v.cx - dx * v.mpp, cz: v.cz - dy * v.mpp } : v));
    }
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onUp = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId); pinch.current = 0;
    const el=wrap.current;
    if (e.type==='pointerup' && tap.current && view && el) {
      const r=el.getBoundingClientRect();
      const x=e.clientX-r.left-r.width/2, y=e.clientY-r.top-r.height/2;
      let radius=22, selected:typeof PLACES[number]|undefined;
      for (const p of PLACES) {
        const d=Math.hypot(x-(p.x-view.cx)/view.mpp,y-(p.z-view.cz)/view.mpp);
        if(d<=radius) { radius=d; selected=p; }
      }
      if (selected) pickPlace(selected);
    }
    tap.current=null;
  };
  const onWheel = (e: React.WheelEvent) => { const r = wrap.current!.getBoundingClientRect(); zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };

  // pick a freeway: select it and frame it
  const frame = (paths: Path[]) => { const el = wrap.current; if (el && paths.length) setView(fit(bounds(paths), el.clientWidth, el.clientHeight, 40)); };
  const pickFreeway = (label: string) => { setSel(label); frame(mains.filter((m) => m.label === label)); };

  // draw whenever the view, the selection or the size changes
  useEffect(() => {
    const c = cv.current, el = wrap.current; if (!c || !el || !view) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); if (!g) return;
    const T = tokens(), k = 1 / view.mpp;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = (x: number) => w / 2 + (x - view.cx) * k, sy = (z: number) => h / 2 + (z - view.cz) * k;
    const vis = (p: Path, m = 0) => !(p.maxX < view.cx - (w / 2 + m) * view.mpp || p.minX > view.cx + (w / 2 + m) * view.mpp || p.maxZ < view.cz - (h / 2 + m) * view.mpp || p.minZ > view.cz + (h / 2 + m) * view.mpp);
    // the ground: the menus' night, a faint kilometre grid
    const bg = g.createRadialGradient(w * 0.55, h * 0.45, 10, w * 0.55, h * 0.45, Math.max(w, h) * 0.8);
    bg.addColorStop(0, T.night); bg.addColorStop(1, T.void); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const km = view.mpp > 40 ? 5000 : 1000; g.strokeStyle = hexA(T.ice, 0.06); g.lineWidth = 1; g.beginPath();
    for (let x = Math.floor((view.cx - (w / 2) * view.mpp) / km) * km; x < view.cx + (w / 2) * view.mpp; x += km) { g.moveTo(sx(x), 0); g.lineTo(sx(x), h); }
    for (let z = Math.floor((view.cz - (h / 2) * view.mpp) / km) * km; z < view.cz + (h / 2) * view.mpp; z += km) { g.moveTo(0, sy(z)); g.lineTo(w, sy(z)); }
    g.stroke();
    if (roads) {
      g.save();
      g.translate(sx(0), sy(0)); g.scale(k, k);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = hexA(T.dim, 0.32); g.lineWidth = Math.max(3, view.mpp); g.stroke(roads.streets);
      g.strokeStyle = hexA(T.hi, 0.44); g.lineWidth = Math.max(6, view.mpp * 1.5); g.stroke(roads.avenues);
      g.restore();
    }
    // a path as a polyline, skipping points closer than ~2 px
    const line = (p: Path, from = 0, to = p.n - 1) => {
      const stride = Math.max(1, Math.round((2 * view.mpp) / Math.max(0.5, p.len / Math.max(1, p.n - 1))));
      g.beginPath(); g.moveTo(sx(p.xs[from]), sy(p.zs[from]));
      for (let i = from + stride; i < to; i += stride) g.lineTo(sx(p.xs[i]), sy(p.zs[i]));
      g.lineTo(sx(p.xs[to]), sy(p.zs[to])); g.stroke();
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    // ramps, zoomed in
    if (view.mpp < 14) { g.strokeStyle = hexA(T.dim, 0.35); g.lineWidth = 1; for (const p of game.net.paths) if (!p.main && vis(p)) line(p); }
    // the freeways: a wide glow in the accent, then the line
    const width = view.mpp > 60 ? 1.4 : view.mpp > 20 ? 2 : 3;
    g.strokeStyle = hexA(T.ice, 0.22); g.lineWidth = width * 3.2; for (const p of mains) if (vis(p)) line(p);
    g.strokeStyle = hexA(T.hi, 0.85); g.lineWidth = width; for (const p of mains) if (vis(p)) line(p);
    // the selected freeway in the selection colour
    if (sel) { g.strokeStyle = T.cyan; g.lineWidth = width + 2; for (const p of mains) if (p.label === sel && vis(p)) line(p); }
    // your route while driving: the path you are on and every hand-off still to make
    if (driving) {
      g.strokeStyle = T.ice; g.lineWidth = width + 3; g.globalAlpha = 0.95;
      for (const p of [game.path, ...game.route.map((j) => j.to)]) if (vis(p)) line(p);
      g.globalAlpha = 1;
    }
    // the selected freeway's exits, zoomed in: a dot and the sign's text
    if (sel && view.mpp < 16) {
      const p = mains.find((m) => m.label === sel), pt = { x: 0, y: 0, z: 0, h: 0 };
      if (p) for (const e of exits) { p.at(e.s, 0, pt); const x = sx(pt.x), y = sy(pt.z); if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue; g.fillStyle = T.cyan; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); if (view.mpp < 7) { g.fillStyle = T.dim; g.font = '500 11px system-ui, sans-serif'; g.fillText(e.text, x + 7, y + 4); } }
    }
    // labels never overlap: each takes a box, and a later one that would overlap is left out (shields first, then
    // the places, then the cities from the largest)
    const boxes: [number, number, number, number][] = [];
    const free = (x0: number, y0: number, x1: number, y1: number) => { if (boxes.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b)) return false; boxes.push([x0, y0, x1, y1]); return true; };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const pl of PLACES) { const X = sx(pl.x), Y = sy(pl.z); free(X - 9, Y - 9, X + 9, Y + 9); }
    for (const hm of OTHER_HOMES) { const q = homeXZ(hm), X = sx(q.x), Y = sy(q.z); free(X - 7, Y - 8, X + 7, Y + 6); }
    // route shields: one per route, at the point of it nearest the middle of the view
    const done = new Set<string>();
    for (const p of mains) {
      const key = p.route ?? p.label; if (done.has(key) || !vis(p)) continue;
      let bi = -1, bd = Infinity; for (let i = 0; i < p.n; i += 20) { const d = (p.xs[i] - view.cx) ** 2 + (p.zs[i] - view.cz) ** 2; if (d < bd) { bd = d; bi = i; } }
      if (bi < 0) continue; const X = sx(p.xs[bi]), Y = sy(p.zs[bi]); if (X < 16 || Y < 12 || X > w - 16 || Y > h - 12 || !free(X - 16, Y - 11, X + 16, Y + 11)) continue;
      done.add(key); const inter = p.label.startsWith('I-'), no = routeNo(p.label);
      g.fillStyle = inter ? '#1d4f9c' : '#f4f4ee'; g.beginPath(); g.roundRect(X - 14, Y - 9, 28, 18, inter ? [4, 4, 9, 9] : [9, 9, 4, 4]); g.fill();
      if (inter) { g.fillStyle = '#c8102e'; g.fillRect(X - 12, Y - 8, 24, 4); }
      g.fillStyle = inter ? '#ffffff' : '#111111'; g.font = '700 11px system-ui, sans-serif'; g.fillText(no, X, Y + 1.5);
    }
    // our places: a ring, and the name where it fits
    for (const pl of PLACES) {
      const X = sx(pl.x), Y = sy(pl.z); if (X < 0 || Y < 0 || X > w || Y > h) continue;
      g.strokeStyle = T.cyan; g.lineWidth = 2; g.beginPath(); g.arc(X, Y, 7, 0, Math.PI * 2); g.stroke();
      g.font = '600 12px system-ui, sans-serif'; const tw = g.measureText(pl.name).width;
      if (free(X + 9, Y - 8, X + 13 + tw, Y + 8)) { g.fillStyle = T.ink; g.textAlign = 'left'; g.fillText(pl.name, X + 11, Y); g.textAlign = 'center'; }
    }
    // homes (Lifestyle): a small house, filled in the accent if it's yours (the one you live in ringed), outlined if not;
    // the names of yours, or of any when zoomed in, where they fit
    for (const hm of OTHER_HOMES) {
      const q = homeXZ(hm), X = sx(q.x), Y = sy(q.z); if (X < 0 || Y < 0 || X > w || Y > h) continue;
      const mine = owned.includes(hm.id);
      g.beginPath(); g.moveTo(X - 6, Y - 1); g.lineTo(X, Y - 7); g.lineTo(X + 6, Y - 1); g.lineTo(X + 4.5, Y - 1); g.lineTo(X + 4.5, Y + 5); g.lineTo(X - 4.5, Y + 5); g.lineTo(X - 4.5, Y - 1); g.closePath();
      if (mine) { g.fillStyle = T.cyan; g.fill(); } else { g.strokeStyle = hexA(T.dim, 0.9); g.lineWidth = 1.5; g.stroke(); }
      if (hm.id === home) { g.strokeStyle = T.cyan; g.lineWidth = 1.5; g.beginPath(); g.arc(X, Y - 1, 10, 0, Math.PI * 2); g.stroke(); }
      if (!mine && view.mpp > 20 && hm.id !== focusHome) continue;
      g.font = '600 11px system-ui, sans-serif'; const tw = g.measureText(hm.name).width;
      if (free(X + 9, Y - 8, X + 13 + tw, Y + 6)) { g.fillStyle = mine ? T.ink : hexA(T.dim, 0.95); g.textAlign = 'left'; g.fillText(hm.name, X + 11, Y - 1); g.textAlign = 'center'; }
    }
    // cities, quiet: the eight largest at any zoom, the rest when zoomed in, none over another label
    g.font = `500 ${view.mpp > 60 ? 10 : 12}px var(--f-mono, monospace)`;
    CITIES.forEach(([name, lat, lon], i) => {
      if (i >= 8 && view.mpp > 45) return;
      const [x, z] = proj(lat, lon), X = sx(x), Y = sy(z), txt = name.toUpperCase().split('').join(' '), tw = g.measureText(txt).width;
      if (X < tw / 2 || Y < 8 || X > w - tw / 2 || Y > h - 8 || !free(X - tw / 2 - 3, Y - 8, X + tw / 2 + 3, Y + 8)) return;
      g.fillStyle = hexA(T.dim, 0.75); g.fillText(txt, X, Y);
    });
    // you: an arrow along your heading
    if (driving) {
      const X = sx(game.phys.x), Y = sy(game.phys.z), a = Math.atan2(Math.cos(game.phys.psi), Math.sin(game.phys.psi));
      g.save(); g.translate(X, Y); g.rotate(a);
      g.fillStyle = hexA(T.ice, 0.3); g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = T.ink; g.strokeStyle = T.deep; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 0); g.lineTo(-7, 7); g.lineTo(-3, 0); g.lineTo(-7, -7); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }, [view, sel, exits, driving, game, mains, roads]);
  // redraw on resize
  useEffect(() => { const r = () => setView((v) => (v ? { ...v } : v)); addEventListener('resize', r); return () => removeEventListener('resize', r); }, []);

  const startable = STARTS.some((s) => s.label === sel);
  return (
    <div className="overlay worldmap" role="dialog" aria-label="World map">
      <div className="wm-canvas" ref={wrap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        <canvas ref={cv} role="img" aria-label={`Map of Orange County's freeways${sel ? `, ${sel} selected` : ''}${driving ? ', with your position and route' : ''}`} />
      </div>
      <header className="wm-head">
        <h2>World Map</h2>
        <p className="fine">Roads: OpenStreetMap contributors via Overture Maps (ODbL)</p>
      </header>
      <div className="wm-zoom" role="group" aria-label="Zoom">
        <button type="button" className="tbtn" aria-label="Zoom in" onClick={() => wrap.current && zoomAt(0.7, wrap.current.clientWidth / 2, wrap.current.clientHeight / 2)}>+</button>
        <button type="button" className="tbtn" aria-label="Zoom out" onClick={() => wrap.current && zoomAt(1.45, wrap.current.clientWidth / 2, wrap.current.clientHeight / 2)}>−</button>
        <button type="button" className="tbtn" onClick={() => { const el = wrap.current; if (!el) return; setView(driving ? { cx: game.phys.x, cz: game.phys.z, mpp: 18 } : fit(all, el.clientWidth, el.clientHeight)); }}>{driving ? 'You' : 'All'}</button>
      </div>
      <aside className="wm-side">
        <div className="seg wm-tabs" role="group" aria-label="Show">
          {(['freeways', 'places'] as Tab[]).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'freeways' ? 'Freeways' : 'Places'}</button>)}
        </div>
        <div className="wm-list">
          {tab === 'freeways' && <>
            {mains.map((m) => (
              <button key={m.label} type="button" className={'wm-item' + (sel === m.label ? ' on' : '')} onClick={() => pickFreeway(m.label)}>
                <span className={'shield ' + (m.label.startsWith('I-') ? 'i' : 'ca')}>{routeNo(m.label)}</span><b>{m.label.split(' ')[1]}</b><small>{(m.len / 1609.344).toFixed(1)} mi</small>
              </button>
            ))}
          </>}
          {tab === 'places' && <>
            {PLACES.map((p) => <button key={p.id} type="button" className="wm-item place" aria-pressed={place===p.name} onClick={() => pickPlace(p)}><b>{p.name}</b><small>{p.blurb}</small></button>)}
            {[...OTHER_HOMES].sort((a, b) => Number(owned.includes(b.id)) - Number(owned.includes(a.id))).map((hm) => {
              const q = homeXZ(hm), mine = owned.includes(hm.id);
              return <button key={hm.id} type="button" className={'wm-item place' + (focusHome === hm.id ? ' on' : '')} onClick={() => setView({ cx: q.x, cz: q.z, mpp: 8 })}>
                <b>{hm.name}{hm.id === home ? ' · home' : ''}</b><small>{hm.area} · {mine ? 'yours' : `${hm.price.toLocaleString()} cash, Homes`}</small>
              </button>;
            })}
            <div className="wm-item place off" aria-disabled="true"><b>Characters</b><small>Roadmap</small></div>
          </>}
        </div>
        <div className="wm-act">
          {tab === 'freeways' && sel && driving && (navTarget === sel
            ? <button type="button" className="btn" onClick={() => onNavigate(null)}>Clear route</button>
            : <button type="button" className="btn primary" onClick={() => onNavigate(sel)}>Navigate to {sel}</button>)}
          {tab === 'freeways' && sel && !driving && startable && <button type="button" className="btn primary" onClick={() => onStartFreeway(sel)}>Start on {sel}</button>}
          {tab === 'freeways' && sel && !driving && exits.length > 0 && (
            <details className="wm-exits"><summary>Start at an exit ({exits.length})</summary>
              {exits.map((e) => <button key={e.key} type="button" className="wm-exit" onClick={() => onStartExit(e.key)}>{e.text}<small>{e.mi.toFixed(1)} mi</small></button>)}
            </details>
          )}
          {tab === 'places' && place && !driving && <button type="button" className="btn primary" onClick={() => onStartFreeway('Anaheim: '+place)}>Start at {place}</button>}
          {tab === 'places' && place && driving && (navTarget === place
            ? <button type="button" className="btn" onClick={() => onNavigate(null)}>Clear route</button>
            : <button type="button" className="btn primary" onClick={() => onNavigate(place)}>Navigate to {place}</button>)}
          {tab === 'places' && fh && fh.id !== 'orangewood' && fxz && owned.includes(fh.id) && !driving && (() => { const ex = game.nearestExit(fxz.x, fxz.z); return ex && <button type="button" className="btn primary" onClick={() => onStartExit(ex.exit.key)}>Start from {fh.name}</button>; })()}
          {driving && onGoTo && <button type="button" className="btn wm-goto" onClick={onGoTo}><Ico name="nav" />Go to a freeway</button>}
          <button type="button" className="btn" onClick={onClose}>Back to {back}</button>
        </div>
      </aside>
    </div>
  );
}
