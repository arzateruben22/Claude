// The house's key (PROJECT_OC_HOUSE.md §4.2): Mara gives it free after your first 5 active miles. Active miles are
// progress.ts's (Auto-drive miles never count: Progress.tick returns before counting them). Slice 1 keeps the date in
// its HouseBook (localStorage 'tsu.house', keyAt); until that's merged the key is read straight from the miles, so a
// player who already has 5 has it on first load. The key scene at the shop counter plays once ('house.key').
import { KEY_MILES } from '../onfoot/venues/house/def';

export const HOUSE_SAVE = 'tsu.house', KEY_SCENE = 'house.key';

type Store = Pick<Storage, 'getItem'> | null;
const store = (): Store => { try { return localStorage; } catch { return null; } };

/** slice 1's key date if its save has one (ms since 1970), else null */
export function savedKeyAt(s: Store = store()): number | null {
  try { const v = JSON.parse(s?.getItem(HOUSE_SAVE) ?? 'null'); return typeof v?.keyAt === 'number' && v.keyAt > 0 ? v.keyAt : null; } catch { return null; }
}
/** you have the key: slice 1's keyAt, or 5 active miles */
export function hasHouseKey(activeMiles: number, s: Store = store()): boolean { return savedKeyAt(s) !== null || activeMiles >= KEY_MILES; }
/** Mara's key scene has played on this device */
export function keySceneSeen(s: Store = store()): boolean { try { return !!s?.getItem(KEY_SCENE); } catch { return false; } }
