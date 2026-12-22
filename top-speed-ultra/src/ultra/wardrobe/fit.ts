// The player, the turntable and the cockpit use the same fitted blocks. Never
// edit a shared Look (the crowd and staff wear their own unmodified clothes).
import type { Look } from '../../onfoot/blocky/spec';
import { resolve, type Selection } from './outfits';
import { FAB } from './cloth';

export function fitted(base:Look, selection?:Selection):Look {
  const pieces = selection && resolve(base.id,selection,true);
  if (!pieces || !Object.keys(pieces).length) return base;
  const l = {...base, acc:{...base.acc}, pieces};
  if (pieces.top || pieces.bottom) {
    // A one-piece dress cannot retain just the upper or lower half.
    if (base.top.kind === 'dress') {
      l.skirt = undefined;
      l.bottom = {kind:'trousers',color:0x25232b};
      l.outer = null; l.top = {kind:'tee', color:0xf7ebd8, sleeve:'short'};
    }
    if (pieces.top) l.acc.pocketSquare = undefined;
  }
  const fab:NonNullable<Look['fabrics']> = []; l.fabrics = fab;
  // The plain blocks under each piece. Its fronts, collars, cuffs, hems and
  // everything that hangs are cut in crown.ts, street.ts and projects.ts.
  const coat = (color:number, fabric:number, o:Partial<NonNullable<Look['outer']>>={}) => {
    l.outer = {kind:'coat', color, sleeve:'long', ...o}; fab.push([color,fabric,o.edge,'top']);
  };
  const tee = (color:number, fabric:number=FAB.cotton) => { l.top = {kind:'tee',color,sleeve:'short'}; fab.push([color,fabric,undefined,'top']); };
  switch (pieces.top) {
    case 'ivory_tee_steel_wave': tee(0xf7ebd8); l.outer = null; break;
    case 'navy_bomber_cobalt_wave': tee(0xf5f6fa); coat(0x14285c,FAB.nylon,{edge:0x2b4a96,puff:0.01,rib:0x0d1733}); break;
    case 'prism_moto': tee(0x12111b); coat(0x241d38,FAB.leather,{edge:0x54427e,puff:0.006}); break;
    case 'black_crown_bomber':
      tee(0x5a586b,FAB.brocade); coat(0x1d1c27,FAB.velvet,{edge:0x55525f,puff:0.006,cuff:0xf3e4c7});
      // (Chad keeps his own, the diamond one)
      if (!l.acc.watch?.diamonds) l.acc.watch = undefined;
      l.acc.fitBand = undefined; l.acc.bangle = undefined;
      break;
    case 'muse_ivory_jacket': tee(0x8a1029,FAB.brocade); coat(0xf4e6d2,FAB.wool,{edge:0xffffff,puff:0.004}); l.acc.fitBand = undefined; l.acc.hoops = undefined; l.acc.studs = undefined; break;
    case 'plum_double_breasted': l.top = {kind:'shirt',color:0xf2e6e4,sleeve:'long'}; coat(0x43223c,FAB.wool,{edge:0x7d4a70,cuff:0xf2e6e4}); break;
    case 'orange_grove_tee': tee(0xf4efe0); l.outer = null; break;
    case 'muse_orange_grove_tee': tee(0x8fc3e4); l.outer = null; break;
    case 'pier_club_jacket': tee(0xc9ccd0); coat(0x17523f,FAB.rib,{edge:0x3f8f73,puff:0.004,sleeves:0xf2e6cd}); break;
    case 'muse_pier_club_jacket': tee(0xf0c04e); coat(0xf2e6cd,FAB.wool,{edge:0xffffff,puff:0.008}); break;
    case 'santa_ana_coat': case 'muse_santa_ana_coat': { const muse = pieces.top !== 'santa_ana_coat'; tee(0x2d2622); coat(muse?0x9c3f22:0xb98a56,FAB.wool,{edge:muse?0xd57a50:0xe0b982,puff:0.006}); l.acc.watch = l.acc.fitBand = l.acc.bangle = undefined; break; }
    case 'high_tide_coat': case 'muse_high_tide_jacket': { const muse = pieces.top !== 'high_tide_coat'; tee(0x083e4c,FAB.satin); coat(muse?0x0f6f78:0xf1ece4,muse?FAB.velvet:FAB.wool,{edge:muse?0x3fb0b0:0xffffff,puff:0.004});
      if (!l.acc.watch?.diamonds) l.acc.watch = undefined;
      l.acc.fitBand = l.acc.bangle = l.acc.hoops = l.acc.studs = undefined; break; }
    case 'silver_race_jacket': tee(0x202129); coat(0xd3d9de,FAB.nylon,{edge:0xffffff,puff:0.004,rib:0x202129}); break;
  }
  const legs = (kind:'trousers'|'cargo', color:number, fabric:number, edge:number) => { l.bottom = {kind,color,edge,rough:0.7}; fab.push([color,fabric,edge,'bottom']); };
  switch (pieces.bottom) {
    case 'prism_cargo': legs('trousers',0x221e31,FAB.tech,0x4a4168); break;
    case 'onyx_trousers': legs('trousers',0x1b1a23,FAB.wool,0x4b4957); break;
    case 'muse_wrap_skirt_tights': legs('trousers',0x3b1722,FAB.satin,0x5c2a38); break;
    case 'plum_dress_trousers': legs('trousers',0x371c31,FAB.wool,0x6d4162); break;
    case 'graphite_track_pants': legs('trousers',0x24262f,FAB.nylon,0x4d515f); break;
  }
  const muse = (p?:string) => !!p?.startsWith('muse');
  switch (pieces.bottom) {
    case 'santa_ana_trousers': case 'muse_santa_ana_wrap': legs('trousers',muse(pieces.bottom)?0x2f2a30:0x3c3230,FAB.tech,0x6b5a52); break;
    case 'high_tide_trousers': legs('trousers',0xe6dfd4,FAB.wool,0xffffff); break;
    case 'muse_high_tide_skirt': legs('trousers',0x083e4c,FAB.satin,0x2b8a90); break;
  }
  const feet = (kind:NonNullable<Look['shoes']>['kind'], color:number, sole:number, fabric:number, edge:number, laces?:number) => {
    l.shoes = {kind,color,sole,laces,edge,rough:0.4}; fab.push([color,fabric,edge,'shoes']);
  };
  switch (pieces.shoes) {
    case 'prism_high_tops': feet('chunky',0x251d38,0x8f2bec,FAB.leather,0x5a468a,0xe6c4ff); break;
    case 'black_ivory_low_tops': feet('sneakers',0x19181f,0xf3e4c7,FAB.leather,0x55525f,0xf3e4c7); break;
    case 'muse_ruby_knee_boots': feet('sneakers',0x8a1029,0x2c0b18,FAB.leather,0xc22745); break;
    case 'onyx_dress_shoes': feet('oxfords',0x19171d,0x0c0b0f,FAB.leather,0x5b5664); break;
    case 'pearl_low_tops': feet('sneakers',0xe6eaed,0x202129,FAB.leather,0xffffff,0x202129); break;
  }
  switch (pieces.shoes) {
    case 'santa_ana_boots': case 'muse_santa_ana_boots': feet('chunky',0x4a2c1a,muse(pieces.shoes)?0xe39a3a:0xc9803a,FAB.leather,0x87583a); break;
    case 'high_tide_shoes': case 'muse_high_tide_shoes': feet('sneakers',0xf1ece4,muse(pieces.shoes)?0xcf9b45:0x0c4a55,FAB.leather,0xffffff); break;
  }
  if (pieces.gloves === 'santa_ana_gloves') { l.gloves = 0x35221a; fab.push([0x35221a,FAB.leather,undefined,'gloves']); l.acc.rings = undefined; }
  else if (pieces.gloves) { l.gloves = 0x202129; fab.push([0x202129,FAB.leather,undefined,'gloves']); l.acc.rings = undefined; }
  return l;
}
