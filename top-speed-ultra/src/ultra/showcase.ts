// Only the catalogue ids cross the card boundary. No profile text, alias, local run history or spend.
import { IOS_APP } from '../platform';
import { CARS } from '../game/cars';
import { ITEMS } from './rules';
import { showcaseChannel } from './channel';

export type Card = { cars: string[]; wraps: string[]; outfits: string[]; badges: string[] };
export type StyleEntry = { car: string; wrap: string };
const cosmetics = { wraps: 'paint', outfits: 'outfit', badges: 'award' } as const;
export const names = { cars: 'Cars', wraps: 'Wraps', outfits: 'Outfits', badges: 'Badges' };
export const category = (group: keyof Card, count: number) => count === 1 ? names[group].slice(0,-1) : names[group];
export const groups = Object.keys(names) as (keyof Card)[];
const defs = new Map(ITEMS.map(i => [i.id, i]));
// Private garages show every local unlock. Only these have server-side ownership checks.
export const shareableCar = (id:string) => ['rossini-gt','oc-hyper','rossini-scarlatta'].includes(id);
export const carFor = (id: string) => CARS.find(c => c.id === id);
export const reward = (id: string) => defs.get(id);
export const wrapFor = (id: string) => reward(id)?.slot === 'paint' ? reward(id) : undefined;
export const wrapLabel = (id?: string) => id === '' ? 'No wrap' : (id && wrapFor(id)?.name) || 'Wrap unrecorded';
export function runLabel(r: { model?: string; car?: string; tune?: string; wrap?: string }) {
  const car = CARS.find(c => c.id === r.model || c.name === r.car)?.name || (r.tune ? 'OC Hypercar' : 'Car unrecorded');
  return car + ' · ' + wrapLabel(r.wrap);
}
function validIds(raw: unknown, key: keyof Card): string[] {
  if (!Array.isArray(raw)) throw new Error('Missing inventory');
  return [...new Set(raw.filter(id => typeof id === 'string' &&
    (key === 'cars' ? !!carFor(id) : reward(id)?.slot === cosmetics[key])))];
}
export function collection(cars: string[], owned: string[]): Card {
  return { cars: validIds(cars,'cars'), wraps: validIds(owned,'wraps'), outfits: validIds(owned,'outfits'), badges: validIds(owned,'badges') };
}
function sanitize(card: Card): Card {
  return { cars: validIds(card.cars,'cars').filter(shareableCar), wraps: validIds(card.wraps,'wraps'),
    outfits: validIds(card.outfits,'outfits'), badges: validIds(card.badges,'badges') };
}

// Only the operator's configured HTTPS game host can receive profile links. Don't copy
// the current page URL, which can contain owner flags or an authentication callback.
export function gameHost(raw?: string) {
  if (!raw || raw.length > 180 || !/^https:\/\//i.test(raw) || /[\s?#\\]/.test(raw)) return '';
  try {
    const u = new URL(raw);
    return u.username || u.password || !u.hostname.includes('.') || u.protocol !== 'https:' ? '' : u.href;
  } catch { return ''; }
}
export const cardHost = gameHost(import.meta.env.VITE_OC_GAME_URL);
// Photo exports can use the iPhone listing. Profile tokens always go to the
// game itself. With no configured address a photo carries no link at all: the
// owner's private preview URL must never be printed into shared images, and the
// App Store app never links out to a claude.ai page (review 2026-12-16).
const photoLink = (IOS_APP && gameHost(import.meta.env.VITE_OC_IOS_GAME_URL)) || cardHost;
export const gameLink = IOS_APP && /^https:\/\/([^/]+\.)?claude\.ai\//i.test(photoLink) ? '' : photoLink;
const valid = (t: string) => typeof t === 'string' && /^[0-9a-f]{48}$/.test(t);
export function cardToken(hash: string) {
  const token = hash.startsWith('#showcase=') ? hash.slice(10) : '';
  return valid(token) ? token : '';
}
function connected() {
  const c = showcaseChannel();
  if (!c?.connected()) throw new Error('Account required');
  return c;
}
export async function publish(car: string, wrap: string, listed = false) {
  if (!cardHost || !shareableCar(car) || (wrap !== '' && !wrapFor(wrap))) throw new Error('Unavailable');
  const data = await connected().invoke<{token:string;card:Card}>({op:'publish',car,wrap,listed});
  if (!valid(data.token)) throw new Error('Invalid link');
  return { url: cardHost + '#showcase=' + data.token, card: sanitize(data.card) };
}
export async function loadCard(token: string) {
  const c = showcaseChannel();
  if (!valid(token) || !c) throw new Error('Unavailable');
  return sanitize((await c.invoke<{card:Card}>({ op:'public', token })).card);
}
export async function revoke() {
  if (!(await connected().invoke<{ok:boolean}>({op:'revoke'})).ok) throw new Error('Revoke failed');
}
export async function styles() {
  const {entries} = await connected().invoke<{entries: StyleEntry[]}>({op:'board'});
  return entries.filter(e => e && shareableCar(e.car) && (e.wrap === '' || wrapFor(e.wrap)))
    .slice(0,50).map(({car,wrap})=>({car,wrap}));
}
