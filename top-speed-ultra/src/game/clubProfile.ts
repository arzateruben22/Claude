// Only the indexes of curated phrases persist. Private profile names and arbitrary
// strings from localStorage never appear in a shared image or a room handle.
export const ALIASES = ['Slipstream', 'Sunflare', 'Sidewinder', 'BlueShift', 'Jetstream', 'Nightfall', 'Afterglow', 'Roadrunner'];
export const CLUBS = [
  { tag:'', name:'Solo' }, { tag:'CST', name:'Coastline' },
  { tag:'APX', name:'Apex Club' }, { tag:'NIT', name:'Night Shift' }, { tag:'RLR', name:'Redline' },
];
export const COLOURS = [
  { name:'Ice', hex:'#a3ddff' }, { name:'Gold', hex:'#ffd289' }, { name:'Coral', hex:'#ff9894' },
  { name:'Mint', hex:'#8dead3' }, { name:'Lilac', hex:'#d9bbff' },
];
export type ClubProfile = { alias: number; crew: number; colour: number };
const KEY = 'tsu.club.v1';

export function clubProfile(): ClubProfile {
  const index = (v: number, n: number) => Number.isInteger(v) && v >= 0 && v < n ? v : 0;
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { alias:index(p.alias,ALIASES.length), crew:index(p.crew,CLUBS.length), colour:index(p.colour,COLOURS.length) };
  } catch { return { alias:0, crew:0, colour:0 }; }
}
export function saveClub(p: ClubProfile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; }
}
export function raceAlias(p = clubProfile()) {
  const tag = CLUBS[p.crew].tag;
  return (tag ? '[' + tag + '] ' : '') + ALIASES[p.alias];
}
