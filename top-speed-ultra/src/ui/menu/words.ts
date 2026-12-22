// The menu's short words, in one place.
import type { MenuTab } from './nav';
export const TAB_WORD: Record<MenuTab, string> = { race: 'Race', garage: 'Garage', driver: 'Driver', rewards: 'Rewards', more: 'More' };
export const FREE_LINE = 'No clock. Take any interchange.';
/** a page's name, for the Back button that goes to it (`rewards`: the Store page is up as the Rewards tab) */
const PAGE_WORD: Record<string, string> = { start: 'Start', activities: 'Activities', goals: 'Goals', board: 'Best scores', garage: 'Garage', cast: 'Driver', profile: 'Profile', showcase: 'Showcase', store: 'Store', more: 'More', map: 'World Map', homes: 'Homes', settings: 'Settings', feedback: 'Feedback', nav: 'Go to' };
export const pageWord = (page: string, rewards = false) => (page === 'store' && rewards ? 'Rewards' : PAGE_WORD[page] ?? 'More');
