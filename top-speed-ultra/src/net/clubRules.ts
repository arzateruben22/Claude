// Only virtual parking bays and curated text can cross the test room boundary.
export const ROOM = 'lot57', CAP = 16, RADIUS = 20;
export const BAYS = [
  { label: 'Entrance', x: 0, z: 0 },
  { label: 'Photo row', x: 12, z: 16 },
  { label: 'Back row', x: 24, z: 32 },
];
export const PHRASES = ['Hello!', 'Nice car!', 'Meet at the lot?', 'Good race!', 'See you later!'];
export const REASONS = ['abuse', 'safety', 'spam'] as const;
export type Report = typeof REASONS[number];
export type Entry = {
  sid: string; alias: number; mutual: boolean; incoming?: boolean; outgoing?: boolean; mileMs?: number;
};
export type Snapshot = {
  rows: Entry[];
  present: { sid: string; alias: number; bay: number }[];
  lines: { sid: string; text: string }[];
  hidden: string[];
};
