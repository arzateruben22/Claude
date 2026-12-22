// What the driver sees of an outfit: the trims on the sleeves and gloves at the wheel (blocky/arms.ts lays them on its own
// blocks). The same colours and order as the figure's sleeves in crown.ts, street.ts and projects.ts, kept thin: nothing
// here stands more than 7 mm off the cloth, so no trim reaches the dials.
/** part: 'fore' is metres back from the wrist, 'arm' metres up from the elbow; grow: how far it stands off the cloth */
export interface Trim { part: 'fore' | 'arm'; from: number; to: number; grow: number; color: number; metal?: boolean; studs?: boolean }
const t = (part: Trim['part'], from: number, to: number, grow: number, color: number, o: Partial<Trim> = {}): Trim => ({ part, from, to, grow, color, ...o });
const TRIMS: Record<string, Trim[]> = {
  // a deep ivory cuff between two platinum lines, platinum studs on it
  black_crown_bomber: [t('fore', 0.05, 0.008, 0.004, 0xf3e4c7), t('fore', 0.055, 0.0485, 0.0062, 0xdfe5ee, { metal: true }), t('fore', 0.03, 0.03, 0.004, 0xf4f7ff, { metal: true, studs: true })],
  // ruby cuffs, gold lines, pearl studs
  muse_ivory_jacket: [t('fore', 0.052, 0.01, 0.0045, 0x8a1029), t('fore', 0.057, 0.0495, 0.0066, 0xe2b04c, { metal: true }), t('fore', 0.03, 0.03, 0.0045, 0xf7efe2, { metal: true, studs: true })],
  // the film cuff, the buckled strap and the quilted elbow's edge
  prism_moto: [t('fore', 0.034, 0.006, 0.0042, 0xb56cf0), t('fore', 0.0385, 0.034, 0.0052, 0x7f9cf5), t('fore', 0.105, 0.09, 0.0036, 0x15121f), t('fore', 0.0975, 0.0975, 0.0036, 0xc9ced8, { metal: true, studs: true }), t('arm', 0.05, 0.066, 0.0036, 0xa93bff)],
  navy_bomber_cobalt_wave: [t('fore', 0.024, 0.017, 0.0048, 0x2860ff), t('arm', 0.03, 0.066, 0.0034, 0x2860ff), t('arm', 0.071, 0.077, 0.0034, 0xbfd6ff)],
  plum_double_breasted: [t('fore', 0.046, 0.012, 0.0034, 0x6a2350), t('fore', 0.05, 0.0445, 0.005, 0xe0a98c, { metal: true }), t('fore', 0.027, 0.027, 0.0034, 0xffd9c2, { metal: true, studs: true })],
  silver_race_jacket: [t('fore', 0.036, 0.006, 0.0036, 0x23252e), t('fore', 0.041, 0.036, 0.0046, 0xa6ecff), t('fore', 0.12, 0.09, 0.0034, 0x23252e), t('arm', 0.03, 0.066, 0.0034, 0x23252e), t('arm', 0.071, 0.076, 0.0034, 0xa6ecff)],
  // the club stripes on the knitted cuff
  pier_club_jacket: [t('fore', 0.034, 0.004, 0.0036, 0x103d2f), t('fore', 0.029, 0.0225, 0.0048, 0xe5a92f), t('fore', 0.016, 0.0095, 0.0048, 0xe5a92f), t('fore', 0.12, 0.035, 0.0026, 0xf2e6cd)],
  muse_pier_club_jacket: [t('fore', 0.034, 0.004, 0.0036, 0x1d3f63), t('fore', 0.029, 0.0225, 0.0048, 0xf0c04e), t('fore', 0.016, 0.0095, 0.0048, 0xf0c04e)],
  // the leather bracer and its two buckled straps
  santa_ana_coat: [t('fore', 0.115, 0.012, 0.0036, 0x4a2c1a), t('fore', 0.098, 0.084, 0.0052, 0x24150c), t('fore', 0.044, 0.03, 0.0052, 0x24150c), t('fore', 0.091, 0.091, 0.0052, 0xdcae5c, { metal: true, studs: true }), t('fore', 0.037, 0.037, 0.0052, 0xdcae5c, { metal: true, studs: true })],
  muse_santa_ana_coat: [t('fore', 0.115, 0.012, 0.0036, 0x4a2c1a), t('fore', 0.098, 0.084, 0.0052, 0x24150c), t('fore', 0.044, 0.03, 0.0052, 0x24150c), t('fore', 0.091, 0.091, 0.0052, 0xdcae5c, { metal: true, studs: true }), t('fore', 0.037, 0.037, 0.0052, 0xdcae5c, { metal: true, studs: true })],
  // a deep satin cuff under a gold line, stones on it
  high_tide_coat: [t('fore', 0.066, 0.012, 0.004, 0x0f6f78), t('fore', 0.072, 0.064, 0.0062, 0xe9bb62, { metal: true }), t('fore', 0.038, 0.038, 0.004, 0x9ff5e8, { metal: true, studs: true }), t('fore', 0.012, 0.002, 0.0026, 0xfdf6ec)],
  muse_high_tide_jacket: [t('fore', 0.066, 0.012, 0.004, 0xf1ece4), t('fore', 0.072, 0.064, 0.0062, 0xe9bb62, { metal: true }), t('fore', 0.038, 0.038, 0.004, 0x9ff5e8, { metal: true, studs: true })],
};
export const sleeveTrims = (top?: string): Trim[] | undefined => top ? TRIMS[top] : undefined;
