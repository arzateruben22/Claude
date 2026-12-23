export type Rarity = 'C' | 'R' | 'E' | 'L';
export type RoomId = 'studio' | 'garage' | 'terrace';
export type Family = 'decor' | 'outfit' | 'poster' | 'emote' | 'frame';
export interface CardDef { id: string; name: string; col: string; fam: Family; r: Rarity }
export type Layout = Partial<Record<RoomId, string>>;
