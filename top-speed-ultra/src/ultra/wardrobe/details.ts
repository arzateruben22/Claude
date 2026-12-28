// What an outfit adds to the figure's blocks, piece by piece, so any top goes with any bottom and any shoes. The ladder
// (owner, 2026-12-22): a common is a real garment; a rare adds layers, ribs, zips and pockets; an epic is a full look with
// hardware and a second and third material; an ultra adds embroidery, stones and parts that move.
import * as T from 'three';
import type { Layout } from '../../onfoot/blocky/figure';
import type { MeshBuild } from '../../onfoot/blocky/geo';
import type { Look } from '../../onfoot/blocky/spec';
import { B } from '../../onfoot/people/body';
import type { Slot } from './outfits';
import { Kit } from './parts';
import { crownBottom, crownShoes, crownTop, museBottom, museShoes, museTop } from './crown';
import { groveTop, pierTop } from './coast';
import { santaBottom, santaGloves, santaShoes, santaTop } from './santa';
import { tideBottom, tideShoes, tideTop } from './tide';
import { bomberTop, cargoBottom, highTops, motoTop, teeTop } from './street';
import { dressShoes, plumBottom, plumTop, raceGloves, raceShoes, raceTop, trackBottom } from './projects';

const SLOT:Record<number,Slot> = {};
for (const b of [B.hips,B.spine,B.chest,B.armL,B.armR,B.foreL,B.foreR]) SLOT[b] = 'top';
for (const b of [B.thighL,B.thighR,B.shinL,B.shinR]) SLOT[b] = 'bottom';
for (const b of [B.footL,B.footR]) SLOT[b] = 'shoes';
for (const b of [B.handL,B.handR,B.fingL,B.fingR,B.thumbL,B.thumbR]) SLOT[b] = 'gloves';

export function details(m:MeshBuild, l:Look, y:Layout, lod:number, armAngle:number, bag:boolean, hands=false) {
  if (!l.pieces) return;
  // The blocks already built: each of the outfit's colours, on the part of the body it dresses, is one of its cloths. The
  // head, bare skin and hair stay as they are.
  const dyes = (l.fabrics ?? []).map(([c,fab,edge,slot]) => { const a = new T.Color(c), e = edge === undefined ? null : new T.Color(edge); return {a,e,fab,slot}; });
  for (let v=0; v<m.verts; v++) {
    const r=m.col[v*3], g=m.col[v*3+1], b=m.col[v*3+2], part = SLOT[m.bone[v]];
    const hit = part && dyes.find(({a,e,slot}) => {
      if (slot !== part) return false;
      const f = e ? Math.max(0,Math.min(1,(g-a.g)/((e.g-a.g)||1))) : 0;
      return Math.abs(a.r+(e?(e.r-a.r)*f:0)-r)+Math.abs(a.g+(e?(e.g-a.g)*f:0)-g)+Math.abs(a.b+(e?(e.b-a.b)*f:0)-b) < 1e-4;
    });
    m.cloth[v*2] = hit ? hit.fab : 0; m.cloth[v*2+1] = 0;
  }
  const k = new Kit(m,y,lod,armAngle,!!l.sculpt), {top,bottom,shoes,gloves} = l.pieces;
  switch (bottom) {
    case 'onyx_trousers': crownBottom(k); break;
    case 'muse_wrap_skirt_tights': museBottom(k); break;
    case 'prism_cargo': cargoBottom(k); break;
    case 'plum_dress_trousers': plumBottom(k); break;
    case 'graphite_track_pants': trackBottom(k); break;
    case 'santa_ana_trousers': case 'muse_santa_ana_wrap': santaBottom(k,bottom.startsWith('muse')); break;
    case 'high_tide_trousers': case 'muse_high_tide_skirt': tideBottom(k,bottom.startsWith('muse')); break;
  }
  switch (shoes) {
    case 'black_ivory_low_tops': crownShoes(k); break;
    case 'muse_ruby_knee_boots': museShoes(k); break;
    case 'prism_high_tops': highTops(k); break;
    case 'onyx_dress_shoes': dressShoes(k); break;
    case 'pearl_low_tops': raceShoes(k); break;
    case 'santa_ana_boots': case 'muse_santa_ana_boots': santaShoes(k); break;
    case 'high_tide_shoes': case 'muse_high_tide_shoes': tideShoes(k); break;
  }
  const skirted = /skirt|wrap/.test(bottom ?? '');
  switch (top) {
    case 'black_crown_bomber': crownTop(k); break;
    case 'muse_ivory_jacket': museTop(k,bag,bottom==='muse_wrap_skirt_tights'); break;
    case 'ivory_tee_steel_wave': teeTop(k); break;
    case 'navy_bomber_cobalt_wave': bomberTop(k); break;
    case 'prism_moto': motoTop(k); break;
    case 'plum_double_breasted': plumTop(k); break;
    case 'silver_race_jacket': raceTop(k); break;
    case 'orange_grove_tee': case 'muse_orange_grove_tee': groveTop(k,top.startsWith('muse'),skirted); break;
    case 'pier_club_jacket': case 'muse_pier_club_jacket': pierTop(k,top.startsWith('muse'),skirted); break;
    case 'santa_ana_coat': case 'muse_santa_ana_coat': santaTop(k,top.startsWith('muse'),bag,skirted); break;
    case 'high_tide_coat': case 'muse_high_tide_jacket': tideTop(k,top.startsWith('muse')); break;
  }
  // (the sculpted hands have their gloves' trims with them: onfoot/blocky/figure-hands.ts)
  if (hands || l.sculpt) return;
  if (gloves === 'santa_ana_gloves') santaGloves(k); else if (gloves) raceGloves(k);
}
