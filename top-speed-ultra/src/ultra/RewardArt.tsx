// The Rewards pages' own pictures (owner, 2026-12-23: "more aesthetic and organized ... icons / badges where best fit").
// One family: line icons on a 24 grid with one stroke, medals and gem piles as vectors, the menu's own cut-out cars in each wrap's
// colour, and the outfits as the Wardrobe shows them. Nothing here moves and nothing here decides anything (rules.ts does).
import {memo,type CSSProperties} from 'react';
import {RIDES,RIDE_AS} from '../ui/menu/art/rides';
import {OC_MARK} from '../preview/oc-mark';
import closed from './after-hours-closed.webp';
import lunaFace from '../ui/assets/cast/luna.webp';
import {HALO,LUNA,TEMPESTA,type Goal,type Item} from './rules';
import {OUTFIT_PICS} from './outfitPics';
import {GemFaces,GemPaints} from './WalletArt';

const PATHS={
  // the five parts of Rewards
  tonight:<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7ZM17 4v4M15 6h4"/>,
  projects:<path d="M14.5 5.5 18.5 9.5 9 19l-5 1 1-5zM12.5 7.5l4 4M16 4l1.2-1.2a1.5 1.5 0 0 1 2.1 0l1.9 1.9a1.5 1.5 0 0 1 0 2.1L20 8"/>,
  cases:<path d="M4 8h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8ZM8.5 8V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V8M2.5 13h7M14.5 13h7M9.5 11.5h5v3h-5z"/>,
  pass:<path d="M3 6.5h18v3.7a1.9 1.9 0 0 0 0 3.6v3.7H3v-3.7a1.9 1.9 0 0 0 0-3.6zM12 9.2l.9 1.8 2 .3-1.45 1.4.35 2L12 13.75l-1.8.95.35-2-1.45-1.4 2-.3z"/>,
  wallet:<path d="M18 7V5.5A1.5 1.5 0 0 0 16.5 4H5a2 2 0 0 0 0 4h14.5A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5H5.5A2.5 2.5 0 0 1 3 17.5V6M21 12h-4a2 2 0 0 0 0 4h4"/>,
  // what a reward is
  paint:<path d="M4.2 17.5H3.5a1 1 0 0 1-1-1v-3.2c0-1.3.8-2.1 2.2-2.4l2.8-.6L10.3 7a3 3 0 0 1 2.3-1h2.6a3.6 3.6 0 0 1 3 1.6l1.7 2.6c1.1.5 1.6 1.3 1.6 2.5v3.8a1 1 0 0 1-1 1h-.7M9 17.5h6.4M7.5 10.3h12M13.3 6v4.3M6.6 15a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8ZM17.8 15a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Z"/>,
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
  chev:<path d="m9 5.5 6.5 6.5L9 18.5"/>,
  pin:<path d="M9 3.5h6M10 3.5v6L6.5 13v2h11v-2L14 9.5v-6M12 15v6"/>,
  down:<path d="M12 4.5v14.5M6 13l6 6 6-6"/>,
  check:<path d="m5 12.8 4.5 4.5L19 7.5"/>,
  gift:<path d="M3.5 8.5h17v4h-17zM5 12.5h14v8H5zM12 8.5v12M12 8.5C9 8.5 7 7.5 7 5.7 7 4.5 7.9 3.5 9.1 3.5 11 3.5 12 6 12 8.5ZM12 8.5c3 0 5-1 5-2.8 0-1.2-.9-2.2-2.1-2.2C13 3.5 12 6 12 8.5Z"/>,
  crown:<path d="M4 17.5 3 8l5 3.8L12 5l4 6.8L21 8l-1 9.5zM5 20.5h14"/>,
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
    <linearGradient id="rw-metal" x2=".7" y2="1"><stop stopColor="#fff"/><stop offset=".3" stopColor="#aab3ca"/><stop offset=".5" stopColor="#f3f6ff"/><stop offset=".72" stopColor="#717a96"/><stop offset="1" stopColor="#d5dbec"/></linearGradient>
    <linearGradient id="rw-neon" x2="1" y2="1"><stop stopColor="#2fe6ff"/><stop offset=".5" stopColor="#8a63ff"/><stop offset="1" stopColor="#ff3fd0"/></linearGradient>
    <radialGradient id="rw-pool"><stop stopColor="#4fd2ff" stopOpacity=".6"/><stop offset="1" stopColor="#4fd2ff" stopOpacity="0"/></radialGradient>
    <linearGradient id="rw-box" x2="0" y2="1"><stop stopColor="#4a5470"/><stop offset=".14" stopColor="#272e45"/><stop offset="1" stopColor="#0d101d"/></linearGradient>
    <linearGradient id="rw-lid" x2="0" y2="1"><stop stopColor="#5b6684"/><stop offset=".2" stopColor="#1c2236"/><stop offset="1" stopColor="#0a0d18"/></linearGradient>
    <linearGradient id="rw-coast" x2="1" y2=".4"><stop stopColor="#2dd3ea"/><stop offset=".55" stopColor="#ffdaa0"/><stop offset="1" stopColor="#49d9cc"/></linearGradient>
    <linearGradient id="rw-sky" x2="0" y2="1"><stop stopColor="#2b4fb4"/><stop offset=".4" stopColor="#8d5fd0"/><stop offset=".72" stopColor="#ff8f86"/><stop offset="1" stopColor="#ffd08a"/></linearGradient>
    <linearGradient id="rw-sea" x2="0" y2="1"><stop stopColor="#7c4fb8"/><stop offset="1" stopColor="#1c1a52"/></linearGradient>
    <GemPaints/>
    <symbol id="rw-gem" viewBox="0 0 112 112"><GemFaces/></symbol>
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
// What is struck on the face: every badge in the game has its own picture, from its own name.
const waves='M18 40c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 7-3 3.5 3 7 3';
const FACES:Record<string,string>={
  'Balboa Varsity':'M25 20v24M25 20h9a5.8 5.8 0 0 1 0 11.6H25M34 31.600h1.500a6.200 6.200 0 0 1 0 12.400H25M22 20h3M22 44h3',
  'Foam Line':waves+'M22 30a3.500 3.500 0 1 0 0-.1M32 26a4.500 4.500 0 1 0 0-.1M43 31a2.500 2.500 0 1 0 0-.1',
  'Catalina Silver':waves+'M20 33l8-11 5 6 4-4 8 9M20 33h25',
  'Sandbar':'M18 34c6-6 11-8 15-8s9 3 13 8M18 40h9M31 40h15M23 46h18M33 26v-8l7 4-7 3',
  'Oceanfront':waves+'M18 46c3.5 0 3.500-3 7-3s3.500 3 7 3 3.500-3 7-3 3.500 3 7 3M24 32a8 8 0 0 1 16 0ZM32 18v2.500M20.500 23l2 1.800M43.500 23l-2 1.800',
  'Pier Wave':'M18 26h28M22 26v13M31 26v11M40 26v13M22 21v5M31 21v5M40 21v5'+waves.replace('40c','44c'),
  'Cypress':'M32 46V36M32 18c5 6 7 11 7 15 0 3-3 4.500-7 4.500s-7-1.500-7-4.500c0-4 2-9 7-15ZM22 46h20M32 24v7M20 41c2-2 4-2 5 0M39 41c1-2 3-2 5 0',
  'Orchard':'M32 26a9.500 9.500 0 1 0 .1 0M32 26c0-3 1-5 3-7M34 22c3-4 7-4 10-3-1 4-5 6-10 3',
  'Last Light':'M28 44l1.500-18h5L36 44ZM27.500 26h9M29.500 26v-5h5v5M32 21v-3M25 23l-7-2.500M25 25.500 18 28M39 23l7-2.500M39 25.500l7 2.500M23 44h18M29 35h6',
  'Dune Mirror':'M17 33h30M19 33c4-8 9-9 13-3 3-4 8-4 13 3M40 21a3 3 0 1 0 .1 0M22 38h20M26 42.500h12M30 47h4',
  'Canyon':'M18 21h8l2 9 3 5-1 9M46 21h-7l-2 7-4 4M18 30h9M37 30h9M18 38h11M35 38h11',
  'Sandstone':'M20 44V30c0-7 5-10 12-10s12 3 12 10v14h-7V34c0-3-2-5-5-5s-5 2-5 5v10ZM20 36h7M37 36h7',
  'Crew Album':'M20 25h20v19H20ZM25 25v-5h20v19h-5M20 39l6-6 5 5 4-3 5 4M34 30h.1',
  'Highway':'M26 20 19 45M38 20l7 25M32 21v5M32 31v5M32 41v4',
  'Pier Sunset':'M22 31a10 10 0 0 1 20 0M17 31h30M22 31v13M32 31v13M42 31v13M22 38h20',
  'Bonfire':'M32 18c1 6 8 8 8 15a8 8 0 0 1-16 0c0-4 3-6 4-9 2 1 3 2 3 4 1-3 2-6 1-10ZM22 46l20-4M42 46l-20-4',
  'Bluff View':'M18 44h28M18 44V28h12l4 6 2 10M24 28v-8M24 20c-4 0-5 3-5 4h10c0-1-1-4-5-4M42 24a3.500 3.500 0 1 0 .1 0',
  'Faded Indigo':'M21 21h22v15l-11 9-11-9ZM21 27h22M25 31c5 3 9 3 14 0',
  'Laguna Saddle':'M24 21c-6 14-1 23 8 23s14-9 8-23l-4 1c4 10 2 17-4 17s-8-7-4-17ZM23 30h.1M41 30h.1M26 38h.1M38 38h.1',
  'Low Five':'M25 45V33l-4-5M25 34V22M30 32V19M35 32V20M40 34V24M40 32v6c0 4-2 7-5 7H25',
  'Palm Court':'M33 46c0-8-.5-13-2-18M31 28c-4-4-9-3-11 1M31 28c-1-5-6-8-10-6M31 28c1-6 7-8 11-5M31 28c5-3 10-1 11 4M24 46h16',
  'Westbound':'M46 32H19M28 23l-9 9 9 9M38 25h5M38 39h5',
  'Beach House':'M18 32l14-12 14 12M23 29v15h18V29M29 44v-8h6v8M37 23v-3h3v5',
  'Boardwalk Blue':'M26 19h12L46 45H18ZM24.500 25h15M22.500 31h19M20.500 38h23M32 19v26',
  'Coral Cove':'M32 46V32M32 38c-8 0-9-6-9-11M32 34c7 0 9-5 9-10M23 32c-4 0-5-3-5-5M41 30c4 0 5-3 5-5M32 32V20M28 46h8',
  'Pier Lean':'M17 27h30M23 27l-3 18M33 27l-3 18M43 27l-3 18M21.500 36h20M39 27l3-8M44 21l-4-3',
  'Afterglow':'M17 38h30M24 38a8 8 0 0 1 16 0M22 44h20M32 20v5M20 25l3.500 3.500M44 25 40.500 28.500',
  'Paddleboard':'M27 18c4 4 5 9 5 14s-1 10-5 14c-4-4-5-9-5-14s1-10 5-14ZM41 18v20M41 38c-3 1-3 6 0 8 3-2 3-7 0-8M38 18h6',
  'Golden Hour':'M23 19h18M23 45h18M25 19c0 7 3 10 7 13 4-3 7-6 7-13M25 45c0-7 3-10 7-13 4 3 7 6 7 13M29 42h6',
  'California Nights':'M43 36.500A12 12 0 1 1 28.500 20.500a9.500 9.500 0 0 0 14.500 16ZM41 18.500l1.300 3 3.200.3-2.400 2.100.7 3.100-2.800-1.600-2.700 1.600.7-3.100-2.400-2.100 3.100-.3Z',
  'Steel':'M32 18l12 7v14l-12 7-12-7V25ZM32 26.500a5.500 5.500 0 1 0 .1 0',
  'Orchid':'M32 30c-6-3-5-11 0-12 5 1 6 9 0 12ZM32 31c-3-6-12-4-12 1 2 5 10 5 12-1ZM32 31c3-6 12-4 12 1-2 5-10 5-12-1ZM32 33c-5 3-5 10-1 13M32 33c5 3 5 10 1 13M32 31h.1',
};
function Medal({id,name}:{id:string;name:string}){
  const h=seed(id),shape=SHAPES[h%SHAPES.length],ring=(h>>>5)%4;
  const face=<path d={FACES[name.replace(/ badge$/,'')]??FACES.Steel}/>;
  return <svg className="ra-medal" viewBox="0 0 64 64" aria-hidden="true" focusable="false" strokeLinejoin="round" strokeLinecap="round">
    <path d={shape} fill="url(#rw-metal)"/>
    <g transform="translate(32 32) scale(.87) translate(-32 -32)"><path d={shape} fill="var(--c)"/><path d={shape} fill="url(#rw-shade)"/></g>
    {ring===3?null:<g transform="translate(32 32) scale(.73) translate(-32 -32)"><path d={shape} fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth={ring===2?2.6:1.6} strokeDasharray={ring===1?'.1 4.6':undefined}/></g>}
    {ring===2&&<g transform="translate(32 32) scale(.65) translate(-32 -32)"><path d={shape} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2"/></g>}
    <g fill="none" stroke="#02030a" strokeOpacity=".5" strokeWidth="4.4">{face}</g>
    <g fill="none" stroke="#fff" strokeWidth="2.3">{face}</g>
    <path d="M9 24C13 13 21 7 32 6.5 43 7 51 13 55 24 41 17.5 23 17.5 9 24Z" fill="url(#rw-gloss)" opacity=".62"/>
  </svg>;
}

// The menu's own cut-out cars (ui/menu/art, from behind), painted the way the home page paints them: a wrap goes on the car you drive,
// so a wrap is shown on that car. Every wrap has the same finish in the game and only its colour differs, so its colour is what
// the picture shows, on the car and as a ball of the paint: no stripe or pattern is drawn that the car would not have.
const rideOf=(car:string)=>{const id=RIDE_AS[car]??car;return RIDES[id]?.paint?id:'rossini-gt';};
const RIDE_VARS=['--ride-own','--ride-corsa'] as const;
let own='rossini-gt';
/** The two paint masks, once for the whole page (each is a picture): set on the Rewards panel. */
export function rideMasks(car:string):CSSProperties{
  own=rideOf(car);
  return {[RIDE_VARS[0]]:`url(${RIDES[own].paint})`,[RIDE_VARS[1]]:`url(${RIDES['rossini-corsa'].paint})`} as CSSProperties;
}
function Ride({car,paint}:{car?:'rossini-corsa'|'oc_vespera'|'oc_halo';paint?:string}){
  const r=RIDES[car??own];
  return <span className="ra-ride" style={{'--ar':r.w/r.h,'--m':r.paint?`var(${RIDE_VARS[car?1:0]})`:undefined,'--p':paint} as CSSProperties}>
    <img src={r.pic} alt="" width={r.w} height={r.h} decoding="async"/>{r.paint&&<><i/><i className="ra-gloss"/></>}</span>;
}
const AURORA='linear-gradient(112deg,#54f0d6,#6fb4ff 38%,#c58bff 66%,#ff9ad5)';
// The two plates as the car wears them (finish.ts plateMaterial).
function Plate({coast}:{coast:boolean}){
  return <svg className="ra-plate" viewBox="0 0 96 40" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="94" height="38" rx="5" fill={coast?'url(#rw-coast)':'url(#rw-metal)'}/><rect x="5" y="5" width="86" height="30" rx="3" fill={coast?'#092035':'#d4ebff'}/>
    <g transform="translate(26 12) scale(.046)" fill={coast?'#e5f6ff':'#0c2151'}>{OC_MARK.map((m,k)=><path key={k} d={'M'+m.join(' ')+'Z'}/>)}</g>
    <path d="M9.500 20h.1M86.500 20h.1" stroke="#8397ac" strokeWidth="3.4" strokeLinecap="round"/><path d="M5 5h86v9Q48 20 5 14Z" fill="#fff" opacity=".12"/>
  </svg>;
}
const outfitIcon=(id:string):RwIcon=>/tee/.test(id)?'tee':/jacket|bomber/.test(id)?'jacket':'suit';
const SLOTS:Record<string,RwIcon>={plate:'plate',light:'light',garage:'garage',arrival:'arrival',body:'body',car:'car',key:'key',emote:'emote',phone:'phone',exhaust:'exhaust',doors:'doors',home:'home',theme:'theme',paint:'paint',award:'award'};
export const slotIcon=(i:Pick<Item,'id'|'slot'>):RwIcon=>i.slot==='outfit'?outfitIcon(i.id):SLOTS[i.slot]??'star';
/** The plain word for a kind of reward. */
export const slotName=(i:Pick<Item,'slot'>)=>({paint:'Wrap',award:'Badge',outfit:'Outfit',plate:'Plate frame',light:'Underglow',garage:'Garage lighting',arrival:'Arrival',body:'Car look',car:'Car',key:'Place key',character:'Character',emote:'Animation'} as Record<string,string>)[i.slot]??i.slot[0].toUpperCase()+i.slot.slice(1);
/** "Sunset Pier wrap" where the line under it already says Wrap. */
export const shortName=(i:Pick<Item,'name'|'slot'>)=>i.slot==='paint'||i.slot==='award'?i.name.replace(/ (wrap|badge)$/,''):i.name;

/** One reward's picture: the car in its colour, its medal, the outfit worn, the plate, or its kind's icon in its own colour. */
export const ItemArt=memo(function ItemArt({i}:{i:Item}){
  const pic=OUTFIT_PICS[i.id];
  const [kind,art]:[string,JSX.Element]=
    i.id===TEMPESTA.item?['ride',<Ride car="rossini-corsa" paint={i.hex}/>]:
    i.id===LUNA.item?['face',<img className="ra-face" src={lunaFace} alt="" width="320" height="400" decoding="async"/>]:
    i.id===HALO.item?['ride',<Ride car="oc_halo"/>]:
    i.id==='oc_vespera'?['ride',<Ride car="oc_vespera"/>]:
    i.id==='aurora_wrap'?['ride',<><Ride paint={AURORA}/><i className="ra-ball" style={{background:AURORA}}/></>]:
    i.slot==='paint'?['ride',<><Ride paint={i.hex}/><i className="ra-ball"/></>]:
    i.slot==='light'?['glow',<Ride paint="#59607a"/>]:
    i.slot==='garage'?['beams',<Ride paint="#59607a"/>]:
    i.slot==='award'?['medal',<Medal id={i.id} name={i.name}/>]:
    i.slot==='plate'?['plate',<Plate coast={i.id==='coastal_plate_frame'}/>]:
    pic?['fit',<img className="ra-fit" src={pic} alt="" width="144" height="144" decoding="async"/>]:
    ['icon',<Rw name={slotIcon(i)} size={24}/>];
  return <span className="ra" data-kind={kind} style={{'--c':i.hex} as CSSProperties}>{art}</span>;
});

// The gem packs, all from the one gem of the wallet: a few loose, a heap, an open tray, a full strongbox, one that spills over.
// Each row: across, down, width, turn; back to front.
type G=[number,number,number,number];
const PILES:{back?:JSX.Element;gems:G[];front?:JSX.Element;spill?:G[]}[]=[
  {gems:[[62,72,34,-16],[101,74,30,18],[82,60,46,4]]},
  {gems:[[55,54,30,-24],[106,52,32,20],[81,40,42,-4],[34,78,32,-12],[127,80,30,16],[62,74,44,8],[99,76,46,-9]]},
  {gems:[[44,54,32,-20],[118,54,32,16],[70,42,38,8],[96,38,42,-10],[28,68,30,12],[134,68,30,-14],[56,66,42,-6],[84,62,46,6],[112,68,40,14]],
   front:<><path d="M8 72h144l-9 30a5 5 0 0 1-5 3.500H22a5 5 0 0 1-5-3.500Z" fill="url(#rw-box)"/><path d="M8 72h144l-1.500 5H9.500Z" fill="#66718f"/><path d="M16 94.500h128" stroke="#2fe6ff" strokeWidth="1.800"/></>},
  {back:<><path d="M22 6h116a6 6 0 0 1 6 5l6 47H10l6-47a6 6 0 0 1 6-5Z" fill="url(#rw-lid)"/><path d="M25 12h110l5 40H20Z" fill="#080b16"/><path d="M25 12h110" stroke="#2fe6ff" strokeWidth="1.600"/></>,
   gems:[[38,44,34,-18],[72,34,40,10],[108,36,38,-8],[126,48,32,20],[24,60,30,8],[52,54,42,-12],[90,48,46,4],[136,62,28,-10],[70,64,38,14],[112,62,42,-14],[34,68,34,-6]],
   front:<><path d="M5 66h150v38a6 6 0 0 1-6 6H11a6 6 0 0 1-6-6Z" fill="url(#rw-box)"/><path d="M5 66h150v5H5Z" fill="#66718f"/><path d="M5 98h150" stroke="#2fe6ff" strokeWidth="1.800"/><path d="M68 66h24v15l-5 5H73l-5-5Z" fill="#aeb8d0"/><path d="m77 71-4 9h4l4-9Zm7 0-4 9h4l4-9Z" fill="#0b46b4"/></>},
  {back:<><path d="M30 2h100a6 6 0 0 1 6 5l6 49H18l6-49a6 6 0 0 1 6-5Z" fill="url(#rw-lid)"/><path d="M33 8h94l5 42H28Z" fill="#080b16"/><path d="M33 8h94" stroke="#2fe6ff" strokeWidth="1.600"/></>,
   gems:[[80,18,38,6],[54,28,38,-16],[108,28,38,14],[34,44,36,10],[128,46,34,-18],[80,40,48,-6],[56,54,42,18],[106,54,44,-10],[28,62,32,-24],[134,62,30,12],[80,62,40,8]],
   front:<><path d="M14 66h132v34a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6Z" fill="url(#rw-box)"/><path d="M14 66h132v5H14Z" fill="#66718f"/><path d="M14 95h132" stroke="#2fe6ff" strokeWidth="1.800"/><path d="M68 66h24v15l-5 5H73l-5-5Z" fill="#aeb8d0"/><path d="m77 71-4 9h4l4-9Zm7 0-4 9h4l4-9Z" fill="#0b46b4"/></>,
   spill:[[24,76,32,-14],[134,78,34,20],[8,98,28,12],[36,98,34,22],[122,100,32,-16],[151,98,26,8],[52,106,20,-8],[106,107,20,10]]},
];
const Gems=({at}:{at:G[]})=><>{at.map(([x,y,w,r],k)=><use key={k} href="#rw-gem" x={x-w/2} y={y-w/2} width={w} height={w} transform={'rotate('+r+' '+x+' '+y+')'}/>)}</>;
export const GemPile=memo(function GemPile({size}:{size:number}){
  const p=PILES[Math.max(0,Math.min(PILES.length-1,size))];
  return <svg className="ra-gems" viewBox="-6 0 172 116" aria-hidden="true" focusable="false">
    <ellipse cx="80" cy="102" rx={size?84:56} ry="11" fill="url(#rw-pool)"/>
    {p.back}<Gems at={p.gems}/>{p.front}{p.spill&&<Gems at={p.spill}/>}
  </svg>;
});
/** The season's emblem: a crest with the coast at dusk, and the player's level on a plate under it (none before the first). */
export function SeasonEmblem({level}:{level:number}){
  const palm='c.5-9 .3-16-1.500-22M0-22c-3.500-3.500-8-3-9.500.5M0-22c-1.500-4.500-6-6.500-9.500-4.500M0-22c1-5 5.500-7 9-4.500M0-22c4.500-2.500 8.500-.5 9.500 3.500';
  return <span className="ra-emblem" aria-hidden="true"><svg viewBox="0 0 96 104" focusable="false">
    <clipPath id="rw-crest"><path d="M48 10 85 22v33c0 18-14 30-37 39.500C25 85 11 73 11 55V22Z"/></clipPath>
    <path d="M48 3 91 17v38c0 22-17 36-43 46C22 91 5 77 5 55V17Z" fill="#0b0d1c" stroke="url(#rw-neon)" strokeWidth="3"/>
    <g clipPath="url(#rw-crest)">
      <path d="M8 6h80v56H8z" fill="url(#rw-sky)"/><circle cx="48" cy="52" r="17" fill="#fff0bd"/><path d="M8 60h80v40H8z" fill="url(#rw-sea)"/>
      <path d="M30 65h36M35 71h26M40 77h16" stroke="#ffd9a6" strokeWidth="2.200" strokeLinecap="round" opacity=".85"/>
      <g fill="none" stroke="#241a4d" strokeWidth="3" strokeLinecap="round"><path d={'M23 66'+palm.replace(/M0-22/g,'M21.500 44')}/><path d={'M76 66'+palm.replace(/M0-22/g,'M74.500 44')}/></g>
      <path d="M48 6 88 20v14C62 26 34 26 8 34V20Z" fill="#fff" opacity=".14"/>
    </g>
    {level>0&&<path d="M29 72h38a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H29a4 4 0 0 1-4-4V76a4 4 0 0 1 4-4Z" fill="#0b0d1c" stroke="url(#rw-neon)" strokeWidth="2.400"/>}
  </svg>{level>0&&<b>{level}</b>}</span>;
}
export const CaseArt=()=><img className="ra-case" src={closed} alt=""/>;
/** Ten cases, two stacks of five. */
export const CaseStack=({n}:{n:1|10})=><span className="ra-stack" data-n={n}>{Array.from({length:n},(_,k)=><img key={k} src={closed} alt="" style={n===1?undefined:{left:k%2*46+'%',top:58-Math.floor(k/2)*14.5+k%2*4+'%'}}/>)}</span>;
