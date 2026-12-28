// Original, static artwork. It lives only in the menu and uses no WebGL textures.
import {memo} from 'react';

function Palm({x,y,h,lean}:{x:number;y:number;h:number;lean:number}){
  return <g transform={`translate(${x} ${y}) scale(${h/100}) skewX(${lean})`} fill="#09142c">
    <path d="M-4 0Q1-66 -1-99L1-99Q4-56 4 0Z"/>
    <g transform="translate(0 -98)">
      {[-7,32,66,107,153,191,225,269].map((r,i)=>
        <path key={r} transform={`rotate(${r}) scale(${i%2 ? .77 : 1})`}
          d="M0 0Q19-21 38 3L25-3L26 0L19-4L21-1L12-4L14-1L7-2Z"/>)}
    </g>
  </g>;
}

export const NightDrive=memo(function NightDrive(){
  return <svg className="ur-coast" viewBox="0 0 840 240" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="ur-sky" x2="0" y2="1">
        <stop stopColor="#10224d"/><stop offset=".33" stopColor="#36549d"/>
        <stop offset=".52" stopColor="#865da8"/><stop offset=".68" stopColor="#ff9068"/>
        <stop offset=".9" stopColor="#171d40"/>
      </linearGradient>
      <linearGradient id="ur-sun" x2="0" y2="1"><stop stopColor="#fff3bc"/><stop offset="1" stopColor="#ff7755"/></linearGradient>
      <pattern id="ur-lights" width="14" height="10" patternUnits="userSpaceOnUse">
        <path stroke="#6a98c9" strokeWidth="1.6" d="M0 2h3m2 0h3M5 7h3"/><path stroke="#ffd7a1" strokeWidth="1.4" d="M0 7h3M10 2h3"/>
      </pattern>
    </defs>
    <path fill="url(#ur-sky)" d="M0 0h840v240H0z"/>
    <circle cx="551" cy="147" r="42" fill="url(#ur-sun)"/>
    <path fill="#ffe1d4" opacity=".32" d="M250 93l204-8-26 4 68 1-181 5zm311-14 127-6-13 3 33 2zm93 37 103-6 83 3-186 6zm-248 7 108-4 44 2z"/>
    <path fill="#584477" d="M0 150l331-10 62 4 54-12 41 19 30-5 28 7 64-24 35 8 45-18 70 22 80-21v120H0z"/>
    <path fill="#27294f" d="M0 168l430-10 62 8 73-9 58-11 26 7 72-9 119 10v86H0z"/>
    {Array.from({length:48},(_,i)=>{
      const h=11+(i*37)%27+(i%11===1?23:0);
      return <g key={i} transform={`translate(${240+i*13} ${194-h})`}>
        <path fill="#101e3d" d={`M0 0h12v${h}H0z`}/>
        <path fill="url(#ur-lights)" opacity={i%3===0 ? .74 : .46} d={`M2 3h9v${h-6}H2z`}/>
      </g>;
    })}
    <path fill="#08142b" d="M0 178L558 188 840 176V240H0z"/>
    <path fill="#182849" d="M412 240q380-45 114-54 342 5 129 54Z"/>
    <g fill="none" strokeLinecap="round">
      <path stroke="#6b94d9" strokeWidth="1.4" d="M446 240q355-45 91-54M685 240q167-38-63-50"/>
      <path stroke="#ff8ca8" strokeWidth="3" d="M486 242q290-39 100-53"/>
      <path stroke="#ffc7a0" strokeWidth="1.2" d="M536 239q228-35 26-52"/>
      <path stroke="#91eeff" strokeWidth="3.3" d="M628 244q143-35 3-49"/>
    </g>
    <Palm x={476} y={198} h={83} lean={7}/><Palm x={503} y={194} h={55} lean={-5}/>
    <Palm x={796} y={195} h={129} lean={-1}/><Palm x={760} y={191} h={87} lean={-5}/>
    <Palm x={832} y={194} h={102} lean={7}/>
  </svg>;
});

export function ClubCrest(){
  return <svg className="ur-crest" viewBox="0 0 80 80" fill="none" aria-hidden="true" focusable="false">
    <defs><linearGradient id="ur-gold" x2=".42" y2="1">
      <stop stopColor="#ffd684"/><stop offset=".34" stopColor="#fff4d1"/><stop offset=".55" stopColor="#b87c32"/><stop offset=".78" stopColor="#ffde8d"/><stop offset="1" stopColor="#fca649"/>
    </linearGradient></defs>
    <g stroke="url(#ur-gold)" strokeWidth="2.5">
      <path d="M40 6 69 18 66 48 59 58 40 73 21 58 14 48 11 18Z" fill="#251f29"/>
      <path d="M40 11 64 21 61 47 55 55 40 67 25 55 19 47 16 21Z" strokeWidth="1"/>
    </g>
    <path fill="url(#ur-gold)" d="M22 27 33 34 40 21 47 34 58 27 53 45H27ZM27 48H53L51 52H29Z"/>
    <path fill="#fff1c2" d="m40 54 3 3-3 3-3-3zM40 14l2 2-2 2-2-2z"/>
  </svg>;
}

// The small balance icon has a 92 px texture. Draw the same cut in vectors for the wallet's face and the gem packs, so its facets
// stay sharp at phone pixel ratios: one symbol (RewardArt.tsx RewardDefs), used everywhere the gem is drawn large.
export const GemPaints=()=><>
      <linearGradient id="ur-edge" x2=".4" y2="1">
        <stop stopColor="#f9ffff"/><stop offset=".22" stopColor="#88f8ff"/><stop offset=".5" stopColor="#009bfb"/>
        <stop offset=".82" stopColor="#004ada"/><stop offset="1" stopColor="#20d5ff"/>
      </linearGradient>
      <linearGradient id="ur-face" x1=".2" y1="0" x2=".85" y2="1">
        <stop stopColor="#9ffbff"/><stop offset=".23" stopColor="#2187e7"/><stop offset=".46" stopColor="#0a48a1"/>
        <stop offset=".78" stopColor="#39beff"/><stop offset="1" stopColor="#dcffff"/>
      </linearGradient>
      <linearGradient id="ur-silver" x2=".25" y2="1">
        <stop stopColor="#fff"/><stop offset=".43" stopColor="#9dc6e9"/><stop offset=".54" stopColor="#fff"/><stop offset="1" stopColor="#e1fbff"/>
      </linearGradient>
</>;
export const GemFaces=()=><>
    <path d="M52 4h8l48 47v10l-48 47h-8L4 61V51z" fill="url(#ur-edge)" stroke="#69d8ff" strokeWidth=".75"/>
    <path fill="#ecffff" d="M5 51 52 4 34 32ZM60 4 84 28 65 19 52 4Z"/>
    <path fill="#36dfff" d="M5 51 34 32 18 49l-3 14Z"/>
    <path fill="#0860cb" d="m52 4-9 19-21 16 13-7ZM60 4l5 15 18 12Z"/>
    <path fill="#86faff" d="m56 7-15 16 16-4 15 6Z"/>
    <path fill="#073278" d="m60 4 47 47-13 3-10-26Z"/>
    <path fill="#338bff" d="m84 28 7 21 16 2Z"/>
    <path fill="#bfffff" d="M107 51 96 61 74 28 98 54ZM4 61l29 30-18-28Z"/>
    <path fill="#042577" d="M4 61 25 74 52 108 36 93ZM108 61 83 80 60 108 94 74Z"/>
    <path fill="#047aea" d="m12 58 15 3 18 27-13-5ZM83 80l10-29 9 16Z"/>
    <path fill="#85eeff" d="M16 58 56 99 35 86ZM60 98l35-34-7 13Z"/>
    <path fill="#113b93" d="m31 78 27 11 25-10-27 20Z"/>
    <path fill="#00a9f4" d="m52 108-19-25 23 16 27-19-23 28Z"/>
    <path fill="#ccfbff" d="M56 99 82 80 60 96l-4 11-6-13Z"/>
    <path fill="#d3ffff" d="m21 45 19-22 17-7 24 14 13 23-19 26-20 9-26-17-11-17Z"/>
    <path fill="url(#ur-face)" stroke="#63eaff" strokeWidth="1.3" d="m25 45 18-20 17-4 25 21 5 15-18 23-19 5-25-15-8-15Z"/>
    <path fill="#d3ffff" opacity=".24" d="m20 55 22-30 18-4 11 9-44 38ZM49 82l38-34 3 9-18 23-19 5Z"/>
    <path fill="#032e70" opacity=".74" d="M52 43h10L45 69H35Zm16 0h10L61 69H51Z"/>
    <path fill="url(#ur-silver)" d="M51 41h10L44 67H34Zm16 0h10L60 67H50Z"/>
    <path fill="white" d="m29 13 1.8 12L44 27l-13 2-2 13-2-13-12-2 12-2Zm56 52 1 6 7 1-7 1-1 7-1-7-7-1 7-1Z"/>
</>;
export const WalletGem=()=><svg className="ur-jewel" viewBox="0 0 112 112" aria-hidden="true" focusable="false"><use href="#rw-gem"/></svg>;
