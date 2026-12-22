// The player, the turntable and the cockpit use the same fitted blocks. Never
// edit a shared Look (the crowd and staff wear their own unmodified clothes).
import type { Look } from '../../onfoot/blocky/spec';
import { resolve, type Selection } from './outfits';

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
  switch (pieces.top) {
    case 'ivory_tee_steel_wave':
      l.top = {kind:'tee', color:0xf7ebd8, sleeve:'short'}; l.outer = null;
      break;
    case 'navy_bomber_cobalt_wave':
      l.top = {kind:'tee', color:0xf5f6fa, sleeve:'short'};
      l.outer = {kind:'bomber', color:0x11204a, sleeve:'long', rib:0x0d1733, zip:0xbdc9d8};
      break;
    case 'prism_moto':
      l.top = {kind:'tee', color:0x12111b, sleeve:'short'};
      l.outer = {kind:'bomber', color:0x221d32, sleeve:'long', rib:0x12111b, zip:0xcd74ff};
      break;
    case 'black_crown_bomber':
      l.top = {kind:'tee', color:0x141417, sleeve:'short'};
      l.outer = {kind:'bomber', color:0x24232c, sleeve:'long', rib:0x141417, zip:0xc6cad2};
      // details.ts draws the fitted V chain and pendant over the collar.
      // (Chad keeps his own, the diamond one)
      if (!l.acc.watch?.diamonds) l.acc.watch = {side:'L', band:0xd3d8e2, face:0xfbfdff};
      break;
    case 'muse_ivory_jacket':
      l.top = {kind:'tank', color:0x770e24, sleeve:'none'};
      l.outer = {kind:'blazer', color:0xf4dec9, sleeve:'long', cuff:0xe8bd78};
      break;
    case 'plum_double_breasted':
      l.top = {kind:'shirt', color:0x0c0b0f, sleeve:'long'};
      l.outer = {kind:'blazer', color:0x391f33, sleeve:'long', pockets:'hips', cuff:0x241320};
      break;
    case 'silver_race_jacket':
      l.top = {kind:'tee', color:0x202129, sleeve:'short'};
      l.outer = {kind:'bomber', color:0xdde1e4, sleeve:'long', rib:0x8d959e, zip:0x202129};
      break;
  }
  switch (pieces.bottom) {
    case 'prism_cargo': l.bottom = {kind:'cargo',color:0x211e2e}; break;
    case 'onyx_trousers': l.bottom = {kind:'trousers',color:0x1c1c24}; break;
    case 'muse_wrap_skirt_tights': l.bottom = {kind:'trousers',color:0x3b1722}; break;
    case 'plum_dress_trousers': l.bottom = {kind:'trousers',color:0x301a2b}; break;
    case 'graphite_track_pants': l.bottom = {kind:'trousers',color:0x202129}; break;
  }
  switch (pieces.shoes) {
    case 'prism_high_tops': l.shoes = {kind:'chunky',color:0x211b31,sole:0x922bed,laces:0xcd74ff}; break;
    case 'black_ivory_low_tops': l.shoes = {kind:'sneakers',color:0x141417,sole:0xf3e4c7,laces:0xf3e4c7}; break;
    case 'muse_ruby_knee_boots': l.shoes = {kind:'sneakers',color:0x770e24,sole:0x2c0b18}; break;
    case 'onyx_dress_shoes': l.shoes = {kind:'oxfords',color:0x161519,sole:0x0c0b0f}; break;
    case 'pearl_low_tops': l.shoes = {kind:'sneakers',color:0xdde1e4,sole:0x202129,laces:0xffffff}; break;
  }
  if (pieces.gloves) { l.gloves = 0x202129; l.acc.rings = undefined; }
  return l;
}
