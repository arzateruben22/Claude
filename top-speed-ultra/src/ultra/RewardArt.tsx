// The Rewards pages' own pictures (owner, 2026-12-23: "more aesthetic and organized ... icons / badges where best fit").
// One family: line icons on a 24 grid with one stroke, and small painted pieces (medals, wraps, gems) tinted by the item's own
// colour. All vectors, so they stay sharp on a phone; nothing here moves and nothing here decides anything (rules.ts does).
import {memo,type CSSProperties} from 'react';
import tempestaPic from '../ui/assets/cars/rossini-corsa.webp';
import vesperaPic from '../ui/assets/cars/oc_vespera.webp';
import closed from './after-hours-closed.webp';
import {TEMPESTA,type Goal,type Item} from './rules';

const PATHS={
  // the five parts of Rewards
  tonight:<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7ZM17 4v4M15 6h4"/>,
  projects:<path d="M14.5 5.5 18.5 9.5 9 19l-5 1 1-5zM12.5 7.5l4 4M16 4l1.2-1.2a1.5 1.5 0 0 1 2.1 0l1.9 1.9a1.5 1.5 0 0 1 0 2.1L20 8"/>,
  cases:<path d="M4 8h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8ZM8.5 8V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V8M2.5 13h7M14.5 13h7M9.5 11.5h5v3h-5z"/>,
  pass:<path d="M3 6.5h18v3.7a1.9 1.9 0 0 0 0 3.6v3.7H3v-3.7a1.9 1.9 0 0 0 0-3.6zM12 9.2l.9 1.8 2 .3-1.45 1.4.35 2L12 13.75l-1.8.95.35-2-1.45-1.4 2-.3z"/>,
  wallet:<path d="M18 7V5.5A1.5 1.5 0 0 0 16.5 4H5a2 2 0 0 0 0 4h14.5A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5H5.5A2.5 2.5 0 0 1 3 17.5V6M21 12h-4a2 2 0 0 0 0 4h4"/>,
  // what a reward is
  paint:<path d="M2.5 15.5c0-2 1-2.8 3-3.2l3-.7 2.7-2.6A5 5 0 0 1 14.6 7.5c2 0 3.2.6 4.3 2l1.3 1.7c1 .5 1.3 1.3 1.3 2.5v1.8h-2.3M9.3 15.5h5.2M2.5 15.5h2M8.5 11.6h9.5"/>,
  award:<path d="M12 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM12 6.2l.9 1.85 2 .3-1.45 1.4.35 2L12 10.8l-1.8.95.35-2-1.45-1.4 2-.3zM8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7"/>,
  tee:<path d="M8.5 4 3 7l2 4.2 2.2-.9V20h9.6v-9.7l2.2.9L21 7l-5.5-3a3.6 3.6 0 0 1-7 0Z"/>,
  jacket:<path d="M8.5 3.5 4.5 6 3 17h3l.8-5V20.5h10.4V12l.8 5h3L19.5 6l-4-2.5L12 7.5zM12 7.5v13M9 15h1M14 15h1"/>,
  suit:<path d="M8.5 3.5 4.5 6 3 20.5h18L19.5 6l-4-2.5L12 11zM8.5 3.5 7 9.5l2.5 1L8.8 12l3.2 4 3.2-4-.7-1.5 2.5-1-1.5-6M12 16v4.5M12 11v5"/>,
  plate:<path d="M4 6.5h16A1.5 1.5 0 0 1 21.5 8v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5ZM9.3 10a2 2 0 0 0-2 2 2 2 0 0 0 4 0 2 2 0 0 0-2-2ZM16.6 10.6a2 2 0 1 0 0 2.8"/>,
  light:<path d="M3 12.8c0-1.6.8-2.4 2.5-2.8l2.7-.6 2.3-2.2a4.5 4.5 0 0 1 3.1-1.2c1.9 0 3.1.5 4.1 1.9l1.2 1.6c1.3.4 2.1 1.2 2.1 2.5v1.3zM4.5 16.5 3 20M9.5 16.5 9 20.5M14.5 16.5l.5 4M19.5 16.5 21 20"/>,
  garage:<path d="M12 2.5V6M5.5 12a6.5 6.5 0 0 1 13 0zM10 12a2 2 0 0 0 4 0M12 17v3.5M6.5 16 5 19M17.5 16l1.5 3"/>,
  arrival:<path d="M5 21V4M5 4.5c4-2 7 2 13.5 0v8.5c-6.5 2-9.5-2-13.5 0"/>,
  body:<path d="M3 15.5 4.5 11l4-1.2 3-3h5l3.5 3.2 1.5 1.5v4H3ZM7.5 13.2a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6ZM16.8 13.2a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6Z"/>,
  car:<path d="M4 12.5 6 7.5A2 2 0 0 1 7.9 6h8.2A2 2 0 0 1 18 7.5l2 5V19h-3v-2H7v2H4zM4 12.5h16M7 14.8h2M15 14.8h2"/>,
  key:<path d="M7.5 8.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM11.5 12.5H21.5V16M17.5 12.5V15M7.5 12.5h.01"/>,
  emote:<path d="M13.5 3a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM5 10l4.5-1.2L13 11l-2 4 3.5 2.5L13 21.5M9 8.8 8 15l-4 4.5M13 11l3 1.5 4-2.5"/>,
  phone:<path d="M8 2.5h8A1.5 1.5 0 0 1 17.5 4v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5ZM10.5 18.5h3"/>,
  exhaust:<path d="M3 9h11a4 4 0 1 1 0 6H3zM17 10.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Z"/>,
  doors:<path d="M4 20V9l6-5v7h6.5l3.5 9zM10 11v9M13 14.5h2"/>,
  home:<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5.5h4V20"/>,
  theme:<path d="M12 6.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM12 2.5v4M5.5 13h13M12 6.5c-4 4-4 9 0 13M12 6.5c4 4 4 9 0 13"/>,
  // states and labels
  lock:<path d="M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5ZM8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2"/>,
  down:<path d="M12 4.5v14.5M6 13l6 6 6-6"/>,
  check:<path d="m5 12.8 4.5 4.5L19 7.5"/>,
  gift:<path d="M3.5 8.5h17v4h-17zM5 12.5h14v8H5zM12 8.5v12M12 8.5C9 8.5 7 7.5 7 5.7 7 4.5 7.9 3.5 9.1 3.5 11 3.5 12 6 12 8.5ZM12 8.5c3 0 5-1 5-2.8 0-1.2-.9-2.2-2.1-2.2C13 3.5 12 6 12 8.5Z"/>,
  crown:<path d="M4 17.5 3 8l5 3.8L12 5l4 6.8L21 8l-1 9.5zM5 20.5h14"/>,
  crownlock:<path d="M5 9.5 4.5 3.5l4 2.5L12 2.5 15.5 6l4-2.5-.5 6M7.5 12.5h9A1.5 1.5 0 0 1 18 14v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20v-6a1.5 1.5 0 0 1 1.5-1.5ZM12 16v2"/>,
  calendar:<path d="M4.5 5.5h15A1.5 1.5 0 0 1 21 7v12a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19V7a1.5 1.5 0 0 1 1.5-1.5ZM3 10h18M8 3v4.5M16 3v4.5M8 14.5h3"/>,
  gem:<path d="M7 4.5h10l4 5L12 20 3 9.5zM3 9.5h18M8.5 9.5 12 20l3.5-10.5M8.5 9.5 12 4.5l3.5 5"/>,
  info:<path d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 11v5.5M12 7.7h.01"/>,
  dice:<path d="M6 3.5h12A2.5 2.5 0 0 1 20.5 6v12a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V6A2.5 2.5 0 0 1 6 3.5ZM8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>,
  star:<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>,
  // the ten weekly goals
  road:<path d="M8.5 3.5 4 20.5M15.5 3.5 20 20.5M12 4v3M12 10.5v3M12 17v3.5"/>,
  shield:<path d="m12 3 7.5 2.5V11c0 5-3 8-7.5 10-4.5-2-7.5-5-7.5-10V5.5zM8.5 12l2.5 2.5L15.5 9.5"/>,
  flame:<path d="M12 21c-4 0-6.5-2.7-6.5-6.3 0-3 1.8-4.7 3-6.7.5 1.2 1 2 2 2.5C10.5 7 11.5 4.5 14 3c0 3.5 4.5 5.5 4.5 11 0 4.2-2.7 7-6.5 7ZM12 21c-1.7 0-2.7-1.2-2.7-2.8 0-1.7 1.4-2.5 2.7-4.2 1.3 1.7 2.7 2.5 2.7 4.2C14.7 19.8 13.7 21 12 21Z"/>,
  escape:<path d="M3 8h9M2.5 12H9M3 16h9M13.5 6l6 6-6 6"/>,
  exit:<path d="M7 21V11a4 4 0 0 1 4-4h8.5M15.5 3l4 4-4 4"/>,
  mug:<path d="M5 8.5h10.5V19a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19zM15.5 10.5H18a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-2.5M5 8.5a2.5 2.5 0 0 1 3-3.5 3 3 0 0 1 5.2 0 2.2 2.2 0 0 1 2.3 3.5M8.5 12v5M12 12v5"/>,
  door:<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17M14.5 12v1.5"/>,
  target:<path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.7a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6ZM12 12h.01"/>,
  ball:<path d="M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM11 10.7l1.2-.7v4"/>,
  camera:<path d="M4.5 7.5h3L9 5h6l1.5 2.5h3A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5ZM12 10a3.3 3.3 0 1 1 0 6.6A3.3 3.3 0 0 1 12 10Z"/>,
};
export type RwIcon=keyof typeof PATHS;
export function Rw({name,size=20}:{name:RwIcon;size?:number}){
  return <svg className="rw" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{PATHS[name]}</svg>;
}
export const GOAL_ICON:Record<Goal,RwIcon>={miles:'road',clean:'shield',heat:'flame',escape:'escape',exit:'exit',lot57:'mug',stoppage:'door',darts:'target',pool:'ball',photo:'camera'};

/** The shared gradients and the one cut gem, once per open Rewards page. */
export function RewardDefs(){
  return <svg className="rw-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="rw-gloss" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".72"/><stop offset=".45" stopColor="#fff" stopOpacity=".12"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
    <linearGradient id="rw-shade" x2="0" y2="1"><stop offset=".35" stopColor="#02030a" stopOpacity="0"/><stop offset="1" stopColor="#02030a" stopOpacity=".62"/></linearGradient>
    <linearGradient id="rw-glass" x2="1" y2="1"><stop stopColor="#7d93b8"/><stop offset=".3" stopColor="#1b2338"/><stop offset="1" stopColor="#070914"/></linearGradient>
    <linearGradient id="rw-metal" x2=".7" y2="1"><stop stopColor="#fff"/><stop offset=".3" stopColor="#aab3ca"/><stop offset=".5" stopColor="#f3f6ff"/><stop offset=".72" stopColor="#717a96"/><stop offset="1" stopColor="#d5dbec"/></linearGradient>
    <linearGradient id="rw-neon" x2="1" y2="1"><stop stopColor="#2fe6ff"/><stop offset=".5" stopColor="#8a63ff"/><stop offset="1" stopColor="#ff3fd0"/></linearGradient>
    <radialGradient id="rw-floor"><stop stopColor="#fff" stopOpacity=".34"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
    <radialGradient id="rw-pool"><stop stopColor="#4fd2ff" stopOpacity=".6"/><stop offset="1" stopColor="#4fd2ff" stopOpacity="0"/></radialGradient>
    <linearGradient id="rw-gem-a" x2="1" y2="1"><stop stopColor="#c9fbff"/><stop offset=".45" stopColor="#35c8ff"/><stop offset="1" stopColor="#1466ec"/></linearGradient>
    <symbol id="rw-gem" viewBox="0 0 40 40">
      <path d="M12.5 4h15L38 15 20 38 2 15z" fill="#0b46b4"/>
      <path d="M2 15 12.5 4 13 15z" fill="#9df3ff"/><path d="M12.5 4h15L20 9.5z" fill="#e6feff"/><path d="M27.5 4 38 15H27z" fill="#2f9bff"/>
      <path d="M12.5 4 20 9.5 13 15z" fill="#5fdcff"/><path d="M27.5 4 20 9.5 27 15z" fill="#4bbcff"/>
      <path d="M13 15 20 9.5 27 15z" fill="#b8f6ff"/>
      <path d="M2 15h11l7 23z" fill="#23b3fb"/><path d="M13 15h14l-7 23z" fill="url(#rw-gem-a)"/><path d="M27 15h11L20 38z" fill="#0d55d2"/>
      <path d="M13 15h5l1.5 17z" fill="#fff" opacity=".34"/>
      <path d="M12.5 4h15L38 15 20 38 2 15z" fill="none" stroke="#bdf6ff" strokeOpacity=".75" strokeWidth=".9" strokeLinejoin="round"/>
    </symbol>
  </defs></svg>;
}

// A stable number from an id: the same badge always has the same shape and ring, on every device and in every season.
function seed(id:string){let h=2166136261;for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619)>>>0;h^=h>>>13;return h>>>0;}
const poly=(n:number,r:number,turn=0,inner=r)=>Array.from({length:inner===r?n:n*2},(_,i)=>{
  const m=inner===r?n:n*2,a=(i/m)*2*Math.PI-Math.PI/2+turn,q=i%2&&inner!==r?inner:r;
  return (32+q*Math.cos(a)).toFixed(1)+' '+(32+q*Math.sin(a)).toFixed(1);
}).join('L');
const SHAPES=[
  'M32 4a28 28 0 1 1 0 56 28 28 0 0 1 0-56Z',
  'M'+poly(6,29)+'Z',
  'M32 3 57 11V32C57 46 47 55 32 61 17 55 7 46 7 32V11Z',
  'M'+poly(8,29.5,Math.PI/8)+'Z',
  'M'+poly(14,29.5,0,25.5)+'Z',
  'M32 3 61 32 32 61 3 32Z',
];
// What is struck on the face: read from the badge's own name where it says, else by the same stable rule.
const FACES:[RegExp,JSX.Element][]=[
  [/wave|foam|shore|break|cove|jetty|surf|paddle|salt|sea|ferry|ocean|pacific|navy|dock|marina|laguna|catalina|balboa|newport|fog/i,<path key="w" d="M18 38c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3 3.5 3 7 3M18 30.5c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3 3.5 3 7 3"/>],
  [/sun|light|glow|hour|golden|dune|sand|horizon|copper|bonfire/i,<path key="s" d="M22 37a10 10 0 0 1 20 0M17 37h30M22 42h20M32 19v4M20.5 24l2.5 2.5M43.5 24 41 26.5"/>],
  [/palm|orchard|aloe|cypress|club|court|beach/i,<path key="p" d="M33 46c0-8-.5-13-2-18M31 28c-4-4-9-3-11 1M31 28c-1-5-6-8-10-6M31 28c1-6 7-8 11-5M31 28c5-3 10-1 11 4M24 46h16"/>],
  [/moon|night|indigo|venice|west|california/i,<path key="m" d="M42 36.5A12 12 0 1 1 28 21.5a9.5 9.5 0 0 0 14 15ZM40 20v5M37.5 22.5h5"/>],
  [/road|highway|westbound|overlook|canyon|bluff|roof|skyline|crew|low five/i,<path key="r" d="m17 42 9.5-15 5 7 4-5.5L46.5 42zM23.5 32l3 2.5 2.5-2"/>],
];
function Medal({id,name}:{id:string;name:string}){
  const h=seed(id),shape=SHAPES[h%SHAPES.length],ring=(h>>>5)%4;
  const face=(FACES.find(([r])=>r.test(name))??FACES[(h>>>9)%FACES.length])[1];
  return <svg className="ra-medal" viewBox="0 0 64 64" aria-hidden="true" focusable="false" strokeLinejoin="round" strokeLinecap="round">
    <path d={shape} fill="url(#rw-metal)"/>
    <g transform="translate(32 32) scale(.87) translate(-32 -32)"><path d={shape} fill="var(--c)"/><path d={shape} fill="url(#rw-shade)"/></g>
    {ring===3?null:<g transform="translate(32 32) scale(.73) translate(-32 -32)"><path d={shape} fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth={ring===2?2.6:1.6} strokeDasharray={ring===1?'.1 4.6':undefined}/></g>}
    {ring===2&&<g transform="translate(32 32) scale(.65) translate(-32 -32)"><path d={shape} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2"/></g>}
    <g fill="none" stroke="#02030a" strokeOpacity=".5" strokeWidth="4.6">{face}</g>
    <g fill="none" stroke="#fff" strokeWidth="2.5">{face}</g>
    <path d="M9 24C13 13 21 7 32 6.5 43 7 51 13 55 24 41 17.5 23 17.5 9 24Z" fill="url(#rw-gloss)" opacity=".62"/>
  </svg>;
}

// A low mid-engine shape that is no car in the game: a wrap goes on the car you drive, and this only shows its colour.
const SHELL='M3.2 33.6C3 31 4 29.6 7.2 28.7 15 26.3 24 24.2 33.5 22.7 40 18.3 47 15.8 55 15.5 64 15.2 72 17 79.5 20.2L98 21.2C100.8 21.5 101.6 22.7 101.8 25L102.8 32.5C103 35 101.9 36.6 99.5 36.7H93.3A10 10 0 0 0 73.3 36.7H32.2A10 10 0 0 0 12.2 36.7H7C4.5 36.6 3.4 35.5 3.2 33.6Z';
const SPOKES=[0,72,144,216,288];
function Wrap(){
  const wheel=(x:number)=><g transform={'translate('+x+' 36.7)'}><circle r="8.6" fill="#05060c"/><circle r="6.3" fill="#1a1e2d" stroke="#d3daea"/>
    {SPOKES.map(a=><path key={a} d="M0-1.6-1.2-5.9H1.2Z" transform={'rotate('+a+')'} fill="#c3cbdf"/>)}<circle r="1.5" fill="#e4e9f6"/></g>;
  return <svg className="ra-wrap" viewBox="1 11 104 40" aria-hidden="true" focusable="false">
    <ellipse cx="53" cy="45.3" rx="51" ry="4" fill="url(#rw-floor)"/><path d="M12 28h83v10H12z" fill="#05060c"/>
    <path d="M86 21 100.5 18.7 101.5 19.9 95 21.2Z" fill="var(--c)"/>
    <path d={SHELL} fill="var(--c)"/><path d={SHELL} fill="url(#rw-shade)"/><path d={SHELL} fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth=".7"/>
    <path d="M37 22.7C42.5 19.2 48.5 17.4 55 17.2 60 17.1 64 17.5 68 18.7L63.5 23.6C55 23.9 45 23.7 37 22.7Z" fill="url(#rw-glass)"/><path d="M70.5 19.3 78 21.6 70 23.2 66.5 23.5Z" fill="#070914"/>
    <path d="M34 27.5C46 26 57 25.7 66 25.8 80 25.9 92 24.9 101 23.6 92 27 78 28 64 27.9 52 27.9 42 28.3 34 29.5Z" fill="#fff" opacity=".5"/>
    <path d="M14 26.6C20 25 27 23.7 33.8 22.9 40.5 18.6 47 16.5 55 16.2 63 16 71 17.6 78 20.6" fill="none" stroke="#fff" strokeOpacity=".8" strokeLinecap="round"/>
    <path d="M61 28.2 72.5 26.8 70 33.2 65 32.6Z" fill="#05060c" opacity=".82"/><path d="M40.5 24.2 38.5 33.5H60" fill="none" stroke="#02030a" strokeOpacity=".45" strokeWidth=".9"/>
    <path d="M6.5 30 14.5 27.6 12.5 29.6 6 31.4Z" fill="#effcff"/><path d="M96 23.6 101.5 23.9 101.9 25.7 96.5 25.3Z" fill="#ff4b6a"/>
    {wheel(22.2)}{wheel(83.3)}
  </svg>;
}
const outfitIcon=(id:string):RwIcon=>/tee/.test(id)?'tee':/jacket|bomber/.test(id)?'jacket':'suit';
const SLOTS:Record<string,RwIcon>={plate:'plate',light:'light',garage:'garage',arrival:'arrival',body:'body',car:'car',key:'key',emote:'emote',phone:'phone',exhaust:'exhaust',doors:'doors',home:'home',theme:'theme',paint:'paint',award:'award'};
export const slotIcon=(i:Pick<Item,'id'|'slot'>):RwIcon=>i.slot==='outfit'?outfitIcon(i.id):SLOTS[i.slot]??'star';
/** The plain word for a kind of reward. */
export const slotName=(i:Pick<Item,'slot'>)=>({paint:'Wrap',award:'Badge',outfit:'Outfit',plate:'Plate frame',light:'Underglow',garage:'Garage lighting',arrival:'Arrival',body:'Car look',car:'Car',key:'Place key',emote:'Animation'} as Record<string,string>)[i.slot]??i.slot[0].toUpperCase()+i.slot.slice(1);
/** "Sunset Pier wrap" where the line under it already says Wrap. */
export const shortName=(i:Pick<Item,'name'|'slot'>)=>i.slot==='paint'||i.slot==='award'?i.name.replace(/ (wrap|badge)$/,''):i.name;

/** One reward's picture: its car, its medal, its wrap, or its kind's icon in its own colour. */
export const ItemArt=memo(function ItemArt({i}:{i:Item}){
  const style={'--c':i.hex} as CSSProperties;
  if(i.id===TEMPESTA.item||i.id==='oc_vespera')return <span className="ra ra-photo" style={style}><img src={i.id==='oc_vespera'?vesperaPic:tempestaPic} alt="" loading="lazy" decoding="async"/></span>;
  return <span className={'ra'+(i.slot==='paint'||i.slot==='award'?'':' ra-duo')} data-slot={i.slot} style={style}>
    {i.slot==='paint'?<Wrap/>:i.slot==='award'?<Medal id={i.id} name={i.name}/>:<Rw name={slotIcon(i)} size={24}/>}
  </span>;
});

// Gems in a heap, front row first: how many stand in each row. Each pack takes more of them than the one before.
const HEAPS=[[1],[3],[3,2],[4,3,1],[5,4,2,1],[6,5,4,2,1]];
export const GemPile=memo(function GemPile({size}:{size:number}){
  const rows=HEAPS[Math.max(0,Math.min(HEAPS.length-1,size))],wide=rows[0],w=wide*14+14,box=Math.max(76,w+6,(40+(rows.length-1)*13)/.74);
  return <svg className="ra-gems" viewBox={[-box/2,8-box*.74,box,box*.74].join(' ')} aria-hidden="true" focusable="false">
    <ellipse cy="0" rx={w/2+4} ry="6" fill="url(#rw-pool)"/>
    {rows.map((n,r)=>Array.from({length:n},(_,k)=>{
      const turn=((r*5+k*7)%5-2)*6,lift=((r+k*3)%3)*1.6,x=(k-(n-1)/2)*14;
      return <use key={r+'/'+k} href="#rw-gem" x={x-12} y={-25-r*13-lift} width="24" height="24" transform={'rotate('+turn+' '+x+' '+(-13-r*13-lift)+')'}/>;
    })).reverse()}
  </svg>;
});
/** The season's emblem: a crest with the player's level in it. */
export function SeasonEmblem({level}:{level:number}){
  return <span className="ra-emblem" aria-hidden="true"><svg viewBox="0 0 96 104" focusable="false">
    <path d="M48 3 91 17v38c0 22-17 36-43 46C22 91 5 77 5 55V17Z" fill="#0b0d1c" stroke="url(#rw-neon)" strokeWidth="3"/>
    <path d="M48 11 84 22.5V55c0 17.5-13 29.5-36 38.5C25 84.5 12 72.5 12 55V22.5Z" fill="#15112f"/>
    <path d="M20 60a28 28 0 0 1 56 0Z" fill="url(#rw-neon)" opacity=".5"/>
    <path d="M14 60h68M17 67.5h62M23 75h50M32 82.5h32" stroke="url(#rw-neon)" strokeWidth="2" opacity=".8"/>
    <path d="M22 60c1-9-.3-14.5-2.2-19M19.8 41c-3-2.5-6-2-7.5.5M19.8 41c1-4 5-6 8-4M19.8 41c3.5-1.5 6.5 0 7.5 3M19.8 41c-1.5-3-4-4.5-7-3.8M74 60c-1-9 .3-14.5 2.2-19M76.2 41c3-2.5 6-2 7.5.5M76.2 41c-1-4-5-6-8-4M76.2 41c-3.5-1.5-6.5 0-7.5 3M76.2 41c1.5-3 4-4.5 7-3.8" fill="none" stroke="#04050c" strokeWidth="2.4" strokeLinecap="round"/>
    <path d="M48 11 84 22.5V34C60 27 36 27 12 34V22.5Z" fill="#fff" opacity=".09"/>
  </svg><b>{level}</b></span>;
}
export const CaseArt=()=><span className="ra ra-case"><img src={closed} alt=""/></span>;
