// Menus, settings, pause and results around the game, plus the HUD, the corner map and the touch controls.
// Phone first: big targets, one column, no keyboard needed anywhere.
//
// The main menu is one persistent glass sheet (owner, 2026-10-16: "more seamless, a finer luxury feel"): the sheet,
// the wordmark and the Drive dock stay put, and only what the sheet shows changes, the old content fading out where it
// stood while the new fades in. Opened from the pause screen, the same panels show as a card over the paused drive.

import { feet } from './units';
import { CloudAccount } from '../ultra/Account';
import { VenueTitle, HANDOFF } from './VenueTitle';
import { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo, lazy, Suspense } from 'react';
import { TEST_RIDE } from '../game/testRide';
import { AURORA, bodyName, bodyRow } from '../ultra/atelier';
import { VESPERA } from '../ultra/vespera';
import { ownsUltra } from '../ultra/bridge';
import { GaragePanel } from './garage/Garage';
import { land } from './garage/landing';
import garageMap from './assets/loading-oc.webp';
// the mode cards' pictures (owner, 2026-12-17): composed from real in-game captures, control/gfx/banners-2026-12-21/
// one 840 x 350 file each (the desktop card's 2x width; a 1x copy would only add bytes to the single-file build)
import bannerFree from './assets/banner-free.webp';
import bannerPursuit from './assets/banner-pursuit.webp';
import { LoadingScreen } from './LoadingScreen';
import type { CSSProperties, ReactNode, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Game, Result, CORNER_PX, type Graphics3D } from '../game/Game';
import type { Hud as HudData } from '../game/Game';
import { shareRunCard } from './runCard';
import { pursuitResult } from './pursuitResult';
import { ComicPage, comicFace, warmComic, type Comic } from './ComicPage';
import './pursuitResult.css';
import { PhotoMode } from './PhotoMode';
import { ActivityChooser, ActivityHUD, type ActivityHandle } from './Activities';
import { TagHud, type TagHandle } from './TagHud';
import { StartPicker, ExitList, GoToList, type StartPart } from './StartPicker';
import { Club, type ClubDrive } from './Club';
import { raceAlias } from '../game/clubProfile';
import { formatReport, copyText } from './feedback';
import { Settings, loadSettings, saveSettings, isFirstRun, loadBench, presetFor, ownerFromHash, ownerTestBuild, ownerAllowed, QUALITY, MODES, STARTS, CITY_STARTS, Mode, PROFILES, profileOf, DIFFICULTY, FREE_DRIVE_ONLINE, graphicsOf, graphicsPatch, retroOn } from '../game/settings';
import type { Tile, Difficulty } from '../game/settings';
import { bestOf, driftBest } from '../game/bests';
import { board } from '../game/records';
import { AVATARS, ACHIEVEMENTS, ROUTES_ALL, levelOf, xpFor } from '../game/profile';
import { watchUltraPreview } from '../ultra/bridge';
import { returnToRewards, openRewards } from '../ultra/returnRoute';
import { isOutfit, type Outfit } from '../ultra/wardrobe/outfits';
import { HYPERCAR_MYSTERY, MYSTERY_NAME, isMystery } from '../game/mystery';
import { MysteryCar } from './MysteryCar';
import { CastPicker, PORTRAITS } from './CastPicker';
import { closestCharacter } from '../onfoot/cast';
import { SKINS } from '../game/drivers';
import { playableCharacter, packOffer } from '../game/castPack';
import { carById, garageCars, paintForEdition } from '../game/cars';
import { CAR_MILES } from '../game/progress';
import { HypercarProgress, ProgressStrip, RunProgressLine, VenueMembership, tempestaLine } from './progress';
import { HALO, LUNA, TEMPESTA } from '../ultra/rules';
import { rememberReward } from '../ultra/returnRoute';
import { HUD, HudHandle } from './HUD';
import { Touch } from './Touch';
import { onTurn, useScreenHold, useTurnTip } from './turn';
import { Store } from './Store';
import { GEMS_ON, COPS_SOON, DRIVE_TOOL, SHOW_COMING_SOON, IOS_APP } from '../platform';
import { adHooks } from '../ads/hooks';
import { TabBar, useMenuCover } from './menu/Shell';
import { StreetHero, CarFigures, RoadRings } from './menu/Home';
import { MorePage } from './menu/More';
import { DriverRows } from './menu/Driver';
import { NxIco } from './menu/icons';
import splashPic from './menu/art/splash.webp';
import { tabOf, tabOnTrail, TAB_PANEL, type MenuTab } from './menu/nav';
import { stepTo, usePhoneBack, type Stop } from './menu/trail';
import { FREE_LINE, pageWord } from './menu/words';
// the app build's garage (src/platform.ts): a pack's car shows only when it is yours or on sale, not as a locked
// coming-soon entry (App Review rejects placeholders); SHOW_COMING_SOON puts it back
const appCar = (c: { id: string; pack?: string | null }, owned: string[]) => SHOW_COMING_SOON || !c.pack || owned.includes(c.id) || packOffer().onSale;
import { Seg } from './controls';
import { SettingsPanel } from './Settings';
import { applyGlass, clearGlass } from './chatGlass';
import { Showcase } from '../ultra/ShowcasePanel';
import { cardToken, runLabel } from '../ultra/showcase';
import { BestsRecords, BestsCard, fmtScore } from './BestsCard';
import { storeReturnPending } from '../store/payments';
import { equippedPaint } from '../store/locker';
import { wornLook } from './garage/colors';
import { chipCss } from './garage/chips';
import { CarPicture } from './CarPicture';
import { OcLockup } from './Mark';
import {ProfileMedal} from '../ultra/Rewards';
import {returnToRewards as returnAfterPreview, forgetReward} from '../ultra/returnRoute';
import { Ico } from './Icons';
import { Homes } from './Homes';
import { takeGpuRisk, leaveGpuRisk, leanUltra } from '../game/render/budget';
import { graphicsFor, ultraAllowed, ultraFit, tryRunning, tryUsed, tryLeft, tryResult, stopTry, spendTry, noteCrash, tellOnce, testLock, setTestLock } from '../store/ultra';
import { onStoreChange } from '../store/bus';
import { ageState } from '../store/account';
import { UltraSheet, UltraEnd, clock } from './UltraSheet';
import type { Job } from '../game/story';
import { WorldMap } from './WorldMap';
import { RadioCard } from './RadioCard';
import { Notices } from './Notices';
import { StreetPrompt } from './StreetPrompt';
import { powerTip, powerTipDone, POWER_TIP_MS } from './powerTips';
import { NoticeQueue, type Prio, type Tone } from './noticeQueue';
import { Messages, unreadCount } from './Messages';
import { RadialMenu, RadialPick } from './RadialMenu';
import { DeviceTest, beginDeviceTest, prepareDeviceTest } from './DeviceTest';
import { PerfOverlay } from './PerfOverlay';
import type { ReactElement } from 'react';
import { BAR_NAME } from '../onfoot/venues/sportsbar/brand';
import { LOT57_NAME } from '../game/venue-names';
import { STREETS_CLOSED } from '../game/streets-open';
import { STUDIO_NAME } from '../game/venues';

type Screen = 'loading' | 'menu' | 'playing' | 'paused' | 'over' | 'foot';   // foot: walking a venue (its own page is up)
type Panel = null | 'showcase' | 'settings' | 'start' | 'activities' | 'nav' | 'board' | 'profile' | 'cast' | 'garage' | 'feedback' | 'store' | 'map' | 'homes' | 'goals' | 'more';

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// the owner's test build turns owner mode on at every load (settings.ts ownerTestBuild); the Settings row and the garage say so
const TEST_BUILD = ownerTestBuild();
// Proximity chat (early), step 1: its own lazy chunk with src/net/, loaded only when owner mode and Settings > Testing >
// "Proximity chat (early)" are on and a Free Drive runs (off: no chunk run, no channel opened)
const ProximityChat = lazy(() => import('./ProximityChat'));
// the iPhone app's ads (src/ads/, PROJECT_OC_ADS.md): their own lazy chunk and React root beside this App; a web build has
// neither (a module-level statement here rather than in main.tsx: main.tsx's own dynamic import reordered the web build's modules)
if (IOS_APP) void import('../ads/mount').then((m) => m.mountAds());
// the line under the hero: what the score is (Free Drive has no clock)
// the face on the comic page: the character being played, or the one nearest the old look
const driverFace = (s: Settings) => comicFace(playableCharacter(s)?.id ?? closestCharacter(s.presentation, SKINS[Math.max(0, Math.min(SKINS.length - 1, s.skin))]));
const FASTEST = 'The heat rises fast, to Heat 5 in about a minute, faster for daring driving: spikes, roadblocks, a helicopter. Hold Heat 5: with a unit close behind, every second is worth more. Near misses score. Your Fastest Minute is your best 60 s average speed.';
const TILE_BRIEF: Record<Tile, string> = {
  free: 'No clock. Take any interchange.',
  easy: FASTEST, medium: FASTEST, extreme: FASTEST,
};
// the four tiles' road icons: open road for Free Drive, then one, two and three lanes of traffic
function TileIcon({ id }: { id: Tile }) {
  return (
    <svg className="tile-ico" viewBox="0 0 64 40" width="64" height="40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M14 38 27 4M50 38 37 4" /><path d="M32 36v-5M32 24v-5M32 12V8" strokeDasharray="0" />
      {id !== 'free' && <rect x="29" y="14" width="6" height="8" rx="1.5" fill="currentColor" stroke="none" opacity="0.9" />}
      {(id === 'medium' || id === 'extreme') && <rect x="21" y="24" width="6" height="8" rx="1.5" fill="currentColor" stroke="none" opacity="0.9" />}
      {id === 'extreme' && <><rect x="38" y="22" width="6" height="8" rx="1.5" fill="currentColor" stroke="none" opacity="0.9" /><rect x="26" y="8" width="5" height="6" rx="1.2" fill="currentColor" stroke="none" opacity="0.9" /></>}
    </svg>
  );
}
// Pursuit's tile: a badge (our own: a shield with a star; the owner's menu mockup, 2026-12-06)
function BadgeIcon() {
  return (
    <svg className="tile-ico badge" viewBox="0 0 64 40" width="64" height="40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M32 2 46 7v12c0 9-6 15-14 19C24 34 18 28 18 19V7z" />
      <path d="M32 11.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor" stroke="none" />
    </svg>
  );
}
// The menu's route chip (owner, 2026-12-09, owner-refs/briefs/menu-style-2026-12-09.md): the start road's number on a
// route marker we draw ourselves, generic: an interstate's red-and-blue shield for an I- road, a green state-route
// spade for a CA- one. No real sign artwork, only the shapes and the number.
function RouteShield({ road }: { road: string }) {
  if (road.startsWith('Anaheim:')) return <svg className="route-shield" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path fill="#187158" stroke="white" d="M2 2h28v28H2z"/><path fill="none" stroke="white" strokeWidth="2.5" d="M10 4v24M22 4v24M4 16h24"/></svg>;
  const m = /^(I|CA|SR)-?(\d+)/i.exec(road), inter = !m || m[1].toUpperCase() === 'I', num = m ? m[2] : '';
  const fs = num.length >= 3 ? 10.5 : 12.5;
  return inter ? (
    <svg className="route-shield" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <path d="M16 1.5c4 1.8 8.5 2 12.5 0 1.6 2.4 2.2 5 2 8-.4 10-6.4 16.6-14.5 21-8.1-4.4-14.1-11-14.5-21-.2-3 .4-5.6 2-8 4 2 8.5 1.8 12.5 0z" fill="#fff" />
      <path d="M16 3.4c3.6 1.6 7.7 1.8 11.4.3.9 1.6 1.3 3.4 1.4 5.3H3.2c.1-1.9.5-3.7 1.4-5.3 3.7 1.5 7.8 1.3 11.4-.3z" fill="#c8202c" />
      <path d="M3.2 10.2h25.6c-.6 8.6-5.9 14.4-12.8 18.4C9.1 24.6 3.8 18.8 3.2 10.2z" fill="#1d4fa8" />
      <text x="16" y="21.6" textAnchor="middle" fill="#fff" fontSize={fs} fontWeight="700" fontFamily="system-ui, sans-serif">{num}</text>
    </svg>
  ) : (
    <svg className="route-shield" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <path d="M6 3h20c0 3 1.5 4.5 3.5 4.5-.3 9.5-5.5 17-13.5 22C8 24.5 2.8 17 2.5 7.5 4.5 7.5 6 6 6 3z" fill="#fff" />
      <path d="M7.3 4.6h17.4c.4 2.6 1.9 4.1 3.6 4.5-.7 8.2-5.3 14.6-12.3 19-7-4.4-11.6-10.8-12.3-19 1.7-.4 3.2-1.9 3.6-4.5z" fill="#1f7a3e" />
      <text x="16" y="20.5" textAnchor="middle" fill="#fff" fontSize={fs} fontWeight="700" fontFamily="system-ui, sans-serif">{num}</text>
    </svg>
  );
}
// room the economy lane (claude/economy) fills: the menu's Road Points widget
export interface AppSlots { roadPoints?: ReactElement | null }
// `?perf` in the address: the performance overlay for this visit (not saved); `?bench=1` lets the first-run graphics
// check run in an automated browser too (it never runs on its own under automation: SwiftShader's frames say nothing
// about a real device)
const QUERY = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
const DEVICE_TEST = DRIVE_TOOL && prepareDeviceTest();
const PERF_URL = QUERY.has('perf');
const BENCH_URL = QUERY.get('bench') === '1';
// straight to a venue's door at load: ?venue=stoppage (or lot57), or a build made with VITE_START_VENUE (Game.jumpToVenue)
declare const __START_VENUE__: string;
const START_VENUE = QUERY.get('venue') || (typeof __START_VENUE__ !== 'undefined' ? __START_VENUE__ : '');
const DIRECT_LINK = !DEVICE_TEST && (START_VENUE === 'stoppage' || (START_VENUE === 'lot57' && !STREETS_CLOSED));
const STILLS_MAX_MS = 6000;   // the loading screen waits at most this long for the menu's car pictures
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// our own venues in the Go to sheet (src/game/venues.ts; the World Map's Places tab lists them too)
const VENUE_LIST = [{ name: LOT57_NAME, blurb: 'Taproom and yard · Orangewood Ave, Anaheim' }, { name: BAR_NAME, blurb: 'Sports bar & cantina · South Claudina Way' },
  { name: STUDIO_NAME, blurb: 'Your home · South Dupont Drive' }].filter((v) => !STREETS_CLOSED || v.name === BAR_NAME);
const LEAVE_MS = 380;      // the loading screen's fade into the menu (styles.css: .loading-screen.leaving)
const IDLE_MS = 4000;      // the Minimal HUD tucks the top bar and a desktop's road map away after this long without input (the sky camera stays)
// keys that only drive (throttle, brake, steering, handbrake, look back, shifts): pressing them isn't asking for the HUD
const DRIVING_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftRight', 'KeyV', 'KeyQ', 'KeyE']);
// the condensed HUD's three layouts (HUD_POV_SPEC 2): a phone upright ('pp': one compact cluster across the top), a
// phone on its side ('pl') and a desktop ('desk', the reference layout). A narrow window with a mouse takes the phone's.
type HudLayout = 'pp' | 'pl' | 'desk';
// the round map's size for each, by the Corner size setting (Small, Medium, Large)
const MAP_PX: Record<HudLayout, number[]> = { pp: [96, 112, 128], pl: [80, 88, 104], desk: CORNER_PX };
// the Ultra skin on an upright phone: the mockup's map (about 88 px), so its chrome bezel and the ABS | TCS bar fit the HUD's 12.5 % cover budget
const ULTRA_PP_MAP = [76, 88, 104];
// and on a short upright phone (under 760 px: the claude.ai app's 715 px view), a little smaller, so the HUD's cover stays
// inside the owner's 12.5 % budget with the View button under Pause (2026-11-24; at 88 px it read 12.8 %)
const ULTRA_PP_MAP_SHORT = [68, 76, 92];
const SHORT_PP = 760;
// leaving a drive (the end card, the menu): its alerts and tips go with it; an unlock or a reward it earned stays
const keepAfterDrive = (n: { prio: Prio; icon?: string }) => !n.icon && (n.prio === 'result' || n.prio === 'reward');   // (not a power-up's first-time words: they are for the drive)
const HINT_RADIAL = 'tsu.hint.radial';   // the one-time "Hold Pause for the quick menu" toast on a touch screen
// the new HUD (2026-11-23) on a phone keeps Pause, View (since 2026-11-24) and Auto-drive in the top bar: a one-time hint, the first drive,
// says where Go to went and what else the hold-Pause quick menu holds (Camera, Go to, Radio, Garage); it is
// also the old "Hold Pause for the quick menu" hint, so that one is marked seen with it
const HINT_RETRO_TBAR = 'tsu.hint.retrotbar';
const RETRO_HINT_MS = 4000;

// (outside the component: React may run a first render twice, and only the first finds the breaker's mark)
const bootNote = { current: '' };
export function App({ slots }: { slots?: AppSlots } = {}) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const hud = useRef<HudHandle>(null);
  const activityHud = useRef<ActivityHandle>(null);
  const tagHud = useRef<TagHandle>(null);
  // Cops & Robbers (the menu's third card; a Free Drive in Anaheim with a round on): picked here, not saved
  const [tagPick, setTagPick] = useState(false);
  const tagPickRef = useRef(false); tagPickRef.current = tagPick;
  const [tagOn, setTagOn] = useState(false);
  const lastHud = useRef<HudData | null>(null);                        // the latest readouts, for the pause screen
  const mapRef = useRef<HTMLCanvasElement>(null);
  // Where the player is, told by the game (Game.stage) and by nothing else: until 2026-12-22 this file also guessed it, and
  // "Resume" on the menu put the driving controls over the menu's self-driving car. 'loading' until the game is ready.
  const [stage, setScreen] = useState<Screen>('loading');
  // Cops & Robbers from the menu's card: the menu stays up, with its bar, until the seat is ready (the game is already
  // preparing the drive under it; if that fails the game says 'menu' and the wait ends)
  const [tagWait, setTagWait] = useState(false);
  const screen: Screen = tagWait ? 'menu' : stage;
  // a second line, not the rule: if the two ever differ, the game's answer goes on screen within a second
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = game.current?.stage;
      if (s) setScreen((was) => { if (was === 'loading' || was === s) return was; console.warn(`screen ${was}, game ${s}: corrected`); return s; });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  // One title covers a direct landing from the first paint until CabinStep
  // presents the first walking frame. Street arrivals never enter this state.
  const [directTitle, setDirectTitle] = useState(DIRECT_LINK);
  const [linkDriving, setLinkDriving] = useState(false);
  const [linkTime, setLinkTime] = useState(0);
  useEffect(() => {
    if (!directTitle || linkDriving) return;
    const t0 = performance.now(), id = window.setInterval(() => setLinkTime((performance.now() - t0) / 1000), 150);
    return () => window.clearInterval(id);
  }, [directTitle, linkDriving]);
  const [, redraw] = useState(0);
  const [panel, setPanelState] = useState<Panel>(() => (storeReturnPending() ? 'store' : null));   // back from Stripe or a sign-in link
  const [mapHome, setMapHome] = useState<string | undefined>(undefined);   // the World Map opened from Lifestyle, on a home
  const [busy, setBusy] = useState(true);
  // Cops & Robbers from the menu: one tap, and the menu stays up (its card says so) until the seat is ready, so there is
  // no second screen on the way in. The city still has to be built once
  const [loadingText, setLoadingText] = useState('Starting the engine');
  // (owner, 2026-12-29: "Make sure the loading screen is matching") a drive from the menu to Vega & Vinnie's loads behind the place's own picture
  const [toVV, setToVV] = useState(false);
  // the loading bar's share done (0..1) while the game measures its work (the build, the warm-up); null: it runs on its own
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  // the crash-loop breaker (render/budget.ts): a phone whose last page died on High or Ultra (no event; the viewer
  // reloaded it) starts on Retro Low, saved, and is told why once the menu is up
  const [bootShown, setBootShown] = useState('');
  // `saved` is what the player chose, and what is kept; `settings`, everywhere below, is what may be drawn: the same, with
  // Ultra as Retro Low for somebody who doesn't own it (store/ultra.ts graphicsFor). So a purchase applies at once
  const [saved, setSettings] = useState<Settings>(() => {
    const s = loadSettings(), risk = takeGpuRisk(), wasTry = !!risk && tryUsed() && !tryResult() && !ultraAllowed();
    if (risk) noteCrash(false);                                   // (the second time, this device isn't offered the add-on)
    if (risk && !ultraAllowed()) {
      if (!wasTry) return s;
      bootNote.current = tryLeft() > 0 ? 'The game closed during your free Ultra try, so it is back on Retro Low. The time you had left is kept. Nothing was charged.'
        : 'Your free Ultra try ran this phone short of graphics memory, so it ends here and the game is on Retro Low. Nothing was charged.';
      const next = { ...s, ...graphicsPatch('retro') }; saveSettings(next); return next;
    }
    if (!risk || !(risk.quality === 'high' || risk.quality === 'ultra')) return s;   // (the mark says what it died on: the crash can lose the saved setting)
    const next = { ...s, ...graphicsPatch('retro') };
    saveSettings(next);
    bootNote.current = `The game closed on ${risk.quality === 'ultra' ? 'Ultra' : 'High'} last time (this phone ran short of graphics memory), so it started on Retro Low. You can pick Ultra again in Settings${leanUltra() ? '; it will run a lighter version' : ''}.`;
    return next;
  });
  const [gate, setGate] = useState(0);                                // counts what can lock or unlock Ultra
  const settings = useMemo(() => graphicsFor(saved), [saved, gate]);
  // the one sheet about the Ultra add-on, over whatever opened it, and the card at the end of its free try
  const [ultraOpen, setUltraOpen] = useState(false), [ultraEnd, setUltraEnd] = useState(false);
  // (a page put away by the player is not a page that ran out: the breaker's mark says which)
  useEffect(() => {
    const go = () => leaveGpuRisk(true), back = () => leaveGpuRisk(false), seen = () => leaveGpuRisk(document.hidden);
    addEventListener('pagehide', go); addEventListener('pageshow', back); document.addEventListener('visibilitychange', seen);
    return () => { removeEventListener('pagehide', go); removeEventListener('pageshow', back); document.removeEventListener('visibilitychange', seen); };
  }, []);
  // the menu's tile: Free Drive, or Easy / Medium / Extreme (timed runs, Speed Survival's rules); saved with the settings
  // (the owner's test ride of the loop track is a Pursuit whatever is picked there: nothing of the pick changes)
  const tile: Tile = TEST_RIDE && game.current?.testRide ? 'medium' : settings.tile;
  // Pursuit's starting heat the last time it was picked (the Pursuit tile goes back to it)
  const lastHeat = useRef<Difficulty>('medium');
  // (one Pursuit, the owner 2026-12-01: a save that picked Easy or Extreme opens on it)
  useEffect(() => { if (tile === 'easy' || tile === 'extreme') update({ tile: 'medium' }); }, [tile]);
  const mode: Mode = tile === 'free' ? 'free' : 'survival';
  const [result, setResult] = useState<Result | null>(null);
  const ridden = TEST_RIDE && !!result?.testRide;                 // (the owner's test ride: its card claims nothing)
  const chase = pursuitResult(ridden ? null : result);
  // every pop-up notice goes through one queue: one on screen at a time, by priority (noticeQueue.ts, Notices.tsx)
  const notices = useMemo(() => new NoticeQueue(), []);
  const [hudOn, setHudOn] = useState(true);
  // Pursuit's intro (game/pursuitIntro.ts): which part is up; the HUD and the controls wait under it
  const [introUi, setIntroUi] = useState<'full' | 'still' | 'flash' | 'hud' | 'off'>('off');
  const [gfx, setGfx] = useState<Graphics3D>('ok');                   // the 3D context (Game.context3D): the "Graphics reset" card
  const [gfxNote, setGfxNote] = useState('');                         // what the game did about a loss (a step down)
  const [error, setError] = useState('');
  const [boardMode, setBoardMode] = useState<Mode>('survival');
  const [navTarget, setNavTarget] = useState<string | null>(null);
  const [exitRoad, setExitRoadState] = useState<string | null>(null);    // the Start panel: which carriageway's exits are listed
  const [comic, setComic] = useState<Comic | null>(null);            // Unstoppable Heat's comic page, while it is up
  const [radioOpen, setRadioOpen] = useState(false);                  // the radio card beside the controls while driving
  // Auto-drive (Game.setAutoDrive): offered with a route in Free Drive, and whether it drives; from the HUD's readouts,
  // set only when one of them changes
  const [autoDrive, setAutoDrive] = useState({ offer: false, on: false });
  // manual gearbox hold in force (Game.holdManual): the touch paddles show only then; a tap on the HUD's gear starts one
  const [manualOn, setManualOn] = useState(false);
  // the venues (Game.arriveVenue, getOut, drive): on a venue's ramp, its name for the prompt; parked there, its name
  const [venueUi, setVenueUi] = useState({ prompt: '', parked: '', note: '' });
  const [streetUi, setStreetUi] = useState<HudData['streetPrompt']>(null);
  const promptAt = useRef(0);       // when one was tapped: Auto-drive's key takes its place then, and a double tap mustn't press that too
  const promptSeen = useRef('');   // the street prompt last shown in full (StreetPrompt.tsx); '' when the next one is news
  const getOutRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);                   // the pause screen's Resume: the keyboard lands on it
  const [trail, setTrailState] = useState<Stop<Panel>[]>([]);           // the pages that lead back from this one (menu/trail.ts)
  const [storeTab, setStoreTab] = useState<MenuTab>('rewards'), [storeSeq, setStoreSeq] = useState(0);      // the Store page counts as the tab it was opened from
  useEffect(() => { if (panel !== 'store') setStoreTab('rewards'); }, [panel]);
  const [scrolled, setScrolled] = useState(false);                    // a menu page has moved under the top bar
  const [setSec, setSetSec] = useState('graphics');                  // the Settings rail's current section
  // the radial quick menu (U3): held open from the Pause button or Tab; holdT is the 300 ms timer, held says it opened
  const [radial, setRadial] = useState<{ x: number; y: number } | null>(null);
  const holdT = useRef(0), held = useRef(false);
  const [report, setReport] = useState('');                           // the Feedback panel's text
  const [entering, setEntering] = useState(false);                    // the sheet's new content is fading in
  const [loadShown, setLoadShown] = useState(true);                   // the loading screen, kept up while it fades out
  const [, rerender] = useState(0);                                   // the garage changed the car: the atmosphere follows
  const reportRef = useRef<HTMLTextAreaElement>(null);
  const settingsRef = useRef(saved);                                  // (the choice, not the picture: update() saves it)
  settingsRef.current = saved;
  // the graphics check (Game.benchmark): its progress while it runs, and how to stop it
  const [bench, setBench] = useState<null | { i: number; n: number; label: string; manual: boolean }>(null);
  // (owner, 2026-12-02, with a picture of the check's card over the menu: "is there a way to just fully load graphics in
  // the loading screen instead of the home menu?") a first visit's graphics check runs behind the loading screen as its
  // last step: the loading screen stays up until the check ends or is skipped, and says what it is doing
  const [benchBoot, setBenchBoot] = useState(() => !DEVICE_TEST && !DIRECT_LINK && isFirstRun() && !loadBench() && !settingsRef.current.qualityChosen && (!navigator.webdriver || BENCH_URL));
  // and the menu's car pictures (each car's showroom still, the owner's menu mockup of 2026-12-06) are built behind it too,
  // after the check, at most STILLS_MAX_MS; {ready, total} while they build. (Not under automation: the suite's pages don't
  // wait on pictures; `?stills=1` asks for it there.)
  const [stillsBoot, setStillsBoot] = useState<null | { ready: number; total: number }>(() => (!DEVICE_TEST && !DIRECT_LINK && (!navigator.webdriver || QUERY.get('stills') === '1') ? { ready: 0, total: 0 } : null));
  const benchCancel = useRef<{ cancelled: boolean } | null>(null);

  // the sheet: its scroll area and the content in it
  const sheetScroll = useRef<HTMLDivElement>(null), sheetBody = useRef<HTMLDivElement>(null);
  const switched = useRef(false);
  const panelNow = useRef<Panel>(null), roadNow = useRef<string | null>(null);
  panelNow.current = panel; roadNow.current = exitRoad;
  // every change of what the sheet shows goes through here, so the new content fades in (outside the menu there is no
  // sheet and this is a plain state change). The old content goes the moment the new is there: a copy of it used to fade out
  // on top, and on an iPhone that was busy building the garage's car it stayed, two pages in one (the owner, 2026-12-23)
  const fade = useCallback(() => {
    switched.current = true;
    if (sheetBody.current && !reducedMotion()) setEntering(true);
  }, []);
  const trailNow = useRef<Stop<Panel>[]>([]), scrollTo = useRef(0);
  const setTrail = (t: Stop<Panel>[]) => { trailNow.current = t; setTrailState(t); };
  // `back`: a step back along the trail
  const setPanel = useCallback((p: Panel, back = false) => {
    const previous=panelNow.current;
    if((p===null||back)&&previous==='garage'&&returnAfterPreview())p='store';
    // Any other destination than the preview (garage or fitting), its way back to the Store, or the menu between them
    // drops a pending Rewards return: left through a dock link, a later garage close must not jump to the Store
    // (review 2026-12-16).
    else if(p!==null&&p!=='garage'&&p!=='cast'&&p!=='store')forgetReward();
    // (the Garage's own card or colour, left for the Store, Rewards or Goals: any other way on, and it opens on the car you drive again)
    if(p!=='garage'&&p!=='store'&&p!=='goals')land(null);
    if(p!==previous){
      // A fitting or garage preview has one transition. Avoid flashing
      // the underlying menu or replaying its entrance on the return trip.
      const preview=(v:Panel)=>v==='garage'||v==='cast';
      if((preview(p)&&previous==='store')||(preview(previous)&&p==='store'))switched.current=true;
      else fade();
      panelNow.current=p;
    }
    const was=trailNow.current, y=sheetScroll.current?.scrollTop??0, on=was.find((s)=>s.page===p);
    scrollTo.current=back&&on?on.y:0;
    // On from the Garage to the Store or Rewards, the Garage is the page behind it, even where a preview came from the Store:
    // cutting the trail back to that one lost the Garage, and Back went to Race (cross-check, 2026-12-27).
    setTrail(previous==='garage'&&p==='store'&&!back?[...was.filter((s)=>s.page!=='store'&&s.page!=='garage'),{page:'garage',y}]:stepTo(was,previous,y,p));
    setPanelState(p);
  }, [fade]);
  const setExitRoad = useCallback((r: string | null) => { if (r !== roadNow.current) { fade(); roadNow.current = r; } setExitRoadState(r); }, [fade]);
  // the start picker's open part, and how far it was scrolled, while its exit list (or the activities) is up
  const startPart = useRef<StartPart | null>(null), startY = useRef(0), backTo = useRef('');
  const leaveExits = () => { backTo.current = exitRoad ?? ''; scrollTo.current = startY.current; setExitRoad(null); };
  const [wardrobeFrom, setWardrobeFrom] = useState<{panel:Panel; item:Outfit} | null>(null);
  // Rewards' "See her in the Character menu" (Luna): the picker opens on her, and closing it goes back to Rewards
  const [castFrom, setCastFrom] = useState<Panel>(null);
  useEffect(() => watchUltraPreview(item => {
    if (LUNA.on && item === LUNA.item) { setCastFrom(panelNow.current); setPanel('cast'); return; }
    if (!isOutfit(item)) return;
    setWardrobeFrom({panel:panelNow.current, item});
    setPanel('cast');
  }),[setPanel]);
  useEffect(() => { if (panel !== 'cast') { setWardrobeFrom(null); setCastFrom(null); } },[panel]);
  // A preview is a detour. Equip, Cancel, Back and Escape all restore the
  // same Rewards tab, item and scroll position if it supplied the outfit.
  const wardrobeRoute = panel === 'cast' ? wardrobeFrom : null;
  const closeSheet = () => {
    if (panelNow.current === 'map') setMapHome(undefined);
    if (panel === 'cast' && castFrom) { setPanel(returnToRewards() ? 'store' : castFrom, true); return; }
    if (wardrobeRoute) setPanel(returnToRewards() ? 'store' : wardrobeRoute.panel, true);
    else setPanel(trailNow.current[trailNow.current.length - 1]?.page ?? null, true);
  };
  // Escape and the phone's own Back: first out of a page inside the page (a case or review in Rewards, the Wardrobe)
  // Before that, the checkout, then the Ultra sheet: they lie over the page (2026-12-22: Escape closed the store under its
  // checkout, and the phone's Back moved the page under the Ultra sheet). A payment on its way stays.
  const closeTop = () => {
    const pay = document.querySelector('.store-sheet');
    if (pay) { if (!pay.querySelector('[data-paying]')) pay.querySelector<HTMLButtonElement>('[data-sheet-close]')?.click(); return true; }
    if (ultraOpen) setUltraOpen(false);
    return ultraOpen;
  };
  const stepBack = () => {
    if (closeTop()) return;
    if (panel === 'start' && exitRoad) { leaveExits(); return; }       // the exit list goes back to the freeways
    const inner = panel === 'store' ? '[data-ultra-back]' : panel === 'cast' ? '.sheet-body .crumb-back' : '', up = inner && document.querySelector<HTMLButtonElement>(inner);
    if (up) up.click(); else closeSheet();
  };

  // (kind: good / bad / info; the priority follows from it unless given: noticeQueue.ts prioOf)
  const toast = useCallback((text: string, kind = 'info', prio?: Prio, ms?: number) => {
    notices.push(text, (kind === 'good' || kind === 'bad' ? kind : 'info') as Tone, { prio, ms });
  }, [notices]);
  useEffect(() => { (window as unknown as { __notices?: NoticeQueue }).__notices = notices; }, [notices]);
  // the store sheet and its checkout (and Rewards, inside it) are over the menu: notices wait under them rather than
  // cover the product name and the price or catch the taps meant for the sheet (review 2026-12-21), and show when it goes
  // Direct links enter through the real street lot and staged walk.
  const goVenue = (g: Game, handoff?: { from: number; shown: () => void }) => {
    void g.jumpToVenue(START_VENUE, handoff).then(ok => {
      if (ok) return;
      handoff?.shown();
      // A returning guest without membership landed successfully. Leave the
      // membership prompt and Drive on available at their parked car.
      if (g.venue()?.phase === 'parked') return;
      toast('Could not open that venue from here. Use Go to on the map', 'info');
    }, e => {
      handoff?.shown();
      toast(`Could not open that venue. ${String((e as Error)?.message ?? e).slice(0, 120)}`, 'bad');
    });
  };
  // No residual menu loading fade when the driver returns to the bay.
  const linkShown = () => { setLoadShown(false); setDirectTitle(false); };

  const update = (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next); saveSettings(next); game.current?.updateSettings(next);     // (the game asks store/ultra.ts too)
  };
  // Ultra bought, restored, refunded or signed out of, or the free try begun or over: the picture follows at once, in place
  useEffect(() => onStoreChange(() => {
    setGate((n) => n + 1);
    const g = game.current;
    if (g && g.graphics !== graphicsOf(graphicsFor(settingsRef.current))) g.updateSettings(settingsRef.current);
  }), []);
  // (the HUD's ABS | TCS switches left on 2026-11-24: ABS is always on, TCS follows the handling, settings.ts assistsFor)

  useEffect(() => {
    if (!host.current || game.current) return;
    let g: Game;
    try {
      g = new Game(host.current, settings, {
        hud: (h) => { lastHud.current = h; if ((h.pursuit?.held ?? 0) > 25) warmComic(driverFace(settingsRef.current)); hud.current?.set(h); activityHud.current?.update(g.activity ?? g.nearbyActivity); { const tv = g.tagState(); tagHud.current?.update(tv); setTagOn((o) => (o === !!tv ? o : !!tv)); } setManualOn((m) => (m === !h.auto ? m : !h.auto)); setAutoDrive((a) => (a.offer === h.autoOffer && a.on === h.autoOn ? a : { offer: h.autoOffer, on: h.autoOn }));
          if (game.current?.inAnaheim && !h.dest) setNavTarget(null);
          setStreetUi((v) => { const n = h.streetPrompt; return (!v && !n) || (v && n && v.id === n.id && v.label === n.label && v.sub === n.sub) ? v : n; });
          if (promptSeen.current && promptSeen.current.startsWith('exit') === !!game.current?.inAnaheim) promptSeen.current = '';   // (on the streets the last exit is old news, and off them the way back)
          setVenueUi((v) => (v.prompt === h.venuePrompt && v.parked === h.parked && v.note === h.parkedNote ? v : { prompt: h.venuePrompt, parked: h.parked, note: h.parkedNote })); },
        toast: (text, kind, prio) => toast(text, kind, prio),
        comic: (shot, secs) => setComic(shot ? { shot, secs } : null),
        power: (id) => {
          if (game.current?.testRide) return false;         // (the test ride leaves nothing behind, a first time included)
          const t = powerTip(id, matchMedia('(pointer: coarse)').matches);
          if (t) notices.push(t.text, 'info', { prio: 'result', ms: POWER_TIP_MS, icon: t.icon, color: t.color, gone: (shown) => powerTipDone(id, shown) });
          return !!t;
        },
        over: (r) => { notices.clear(keepAfterDrive); setResult(r); },
        stage: (s) => setScreen(s),
        loading: (on, text, progress) => { if (text) setLoadingText(text); setLoadProgress((was) => (!on ? was : progress !== undefined ? Math.max(0, Math.min(1, progress)) : null)); setBusy(on); },
        graphics: (state, note) => { setGfx(state); setGfxNote(note); },
        settings: (p) => update(p),
        tryOver: () => {
          // one quiet card, once, over the drive that goes on; nothing is offered where Ultra ran slow, or to a child
          if (tryResult() === 'ran' && ageState() !== 'under13') { if (tellOnce()) setUltraEnd(true); }
          else toast('Your free Ultra try is over \u00b7 back on Retro Low', 'info', 'tip');
        },
        hudToggle: (on) => setHudOn(on),
        intro: (phase) => setIntroUi(phase),
        corner: (c) => update({ corner: c }),
        foot: () => { setRadial(null); setRadioOpen(false); setPanel(null); },
      });
    } catch (e) {
      setError('This game needs WebGL 2, and this browser or device has it turned off. ' + String((e as Error).message || ''));
      return;
    }
    game.current = g;
    if (IOS_APP) adHooks.store = () => setPanel('store');            // (the full-screen ad's "Remove ads" link: the store over the results)
    (window as unknown as { __game: Game }).__game = g;
    // the cast's budget check (tests/regression.mjs 'cast'): the people builder loads only when asked
    // the suite's way to change a setting the way Settings does (the App's state, the save and the game together), for a
    // change a player makes with a choice too heavy for a software-rendered test (leaving Retro Low for Ultra)
    (window as unknown as { __updateSettings: (p: Partial<Settings>) => void }).__updateSettings = (p) => update(p);
    // (test builds only) the free Ultra try and the lock, for the suite: the same calls the game makes
    if (ownerAllowed()) (window as unknown as { __ultra: unknown }).__ultra = { state: () => ({ allowed: ultraAllowed(), lock: testLock(), trying: tryRunning(), left: tryLeft(), result: tryResult(), fit: ultraFit() }),
      lock: setTestLock, spend: (s: number, heavy?: boolean) => { const r = spendTry(s, heavy); if (r === 'over') g.tryEnded(); return r; } };
    (window as unknown as { __castBudget: () => Promise<unknown> }).__castBudget = (pack?: boolean) => import('./castStage').then((m) => m.castBudget([2, 1, 0], pack === true));
    (window as unknown as { __castInfo: () => Promise<unknown> }).__castInfo = () => import('./castStage').then((m) => { let s = {}; try { s = JSON.parse(localStorage.getItem('tsu.settings') ?? '{}') ?? {}; } catch { /* no save */ } return m.castInfo(s); });
    g.init().then(() => {
      if (DRIVE_TOOL && DEVICE_TEST) {
        void beginDeviceTest(g, settings).catch(e => setError(String(e)));
        return;
      }
      if (bootNote.current) setBootShown(bootNote.current);
      if (DIRECT_LINK) {
        setLinkDriving(true);
        goVenue(g, { from: HANDOFF, shown: linkShown });
      } else if (START_VENUE) goVenue(g);
    }, (e) => setError(String(e)));
    return () => { g.dispose(); game.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { game.current?.setMapCanvas(mapRef.current); });
  // parked at a venue: the keyboard lands on Get out
  // (and the route is done: the Go to button stops showing one)
  useEffect(() => { if (venueUi.parked) { setNavTarget(null); getOutRef.current?.focus({ preventScroll: true }); } }, [venueUi.parked]);
  // the pause screen (and back on it from a card): the keyboard lands on Resume, so Enter carries on driving (Esc too, input.ts)
  useEffect(() => { if (screen === 'paused' && !panel) resumeRef.current?.focus({ preventScroll: true }); }, [screen, panel]);
  // owner mode from an open page's address: #owner on, #owner=0 off (settings.ts reads it at load)
  useEffect(() => {
    const h = () => { const o = ownerFromHash(); if (o !== null) update({ owner: o }); };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadingOn = (screen === 'loading' || (busy && !tagWait) || benchBoot || !!stillsBoot) && !error;
  // Start an explicitly requested portrait after boot, ahead of picker shader setup.
  useEffect(() => {
    const preview = (window as Window & { __realChad?: string }).__realChad;
    if (!loadShown && !loadingOn && screen === 'menu' && settings.character === 'chad' && (preview === 'ultra' || preview === 'retro'))
      void import('./castStage').catch(() => {});
  }, [loadShown, loadingOn, screen, settings.character]);
  // the menu's car pictures: once the menu is up (under the loading screen) and the graphics check is done, wait until every
  // card shows its car's own picture (CarPicture marks it data-ready: the shipped ones at once, a repainted car's when it is
  // made) or STILLS_MAX_MS, whichever comes first
  useEffect(() => {
    if (!stillsBoot || benchBoot || screen !== 'menu' || busy || error) return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const pics = [...document.querySelectorAll<HTMLElement>('.mp-car .car-still')], ready = pics.filter((c) => c.dataset.ready === '1').length;
      if ((pics.length > 0 && ready === pics.length) || performance.now() - t0 > STILLS_MAX_MS) { window.clearInterval(id); setStillsBoot(null); return; }
      setStillsBoot((s) => (s && (s.ready !== ready || s.total !== pics.length) ? { ready, total: pics.length } : s));
    }, 150);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!stillsBoot, benchBoot, screen, busy, error]);
  // the loading screen fades into the menu (and into the drive): it stays up, fading, a moment after loading ends
  useEffect(() => {
    if (loadingOn) { setLoadShown(true); return; }
    const t = setTimeout(() => setLoadShown(false), reducedMotion() ? 0 : LEAVE_MS);
    return () => clearTimeout(t);
  }, [loadingOn]);

  const inMenu = screen === 'menu' && !directTitle && (!busy || tagWait) && !error;
  // the menu has its own picture, so the live freeway behind it isn't drawn (not while the graphics check measures it)
  useMenuCover(game, screen === 'menu' && !error && !loadingOn && !bench && !benchBoot);
  // in a drive the queue rations rewards and tips (noticeQueue.ts quiet)
  useEffect(() => { notices.quiet = !inMenu; }, [notices, inMenu]);
  // The graphics check: on this device's first run it starts on its own on the menu (about 5 s, Skip on its card); Settings
  // runs it again. Run on its own it only measures: the preset stays (Retro Low for a new player, owner 2026-11-16) and
  // the pick is saved for the governor and Settings' hint. Asked for from Settings, the player asked for its pick
  const runBench = useCallback(async (manual: boolean) => {
    const g = game.current;
    if (!g || g.benchRunning() || !g.inAttract) return;
    const cancel = { cancelled: false }; benchCancel.current = cancel;
    setBench({ i: 0, n: 6, label: '', manual });
    const r = await g.benchmark((i, n, label) => setBench({ i, n, label, manual }), cancel);
    benchCancel.current = null; setBench(null);
    if (!r) return;
    if (r.inconclusive) { toast("Graphics check: it couldn't tell on this screen. Your settings stay as they are", 'info'); return; }
    const what = `${QUALITY[r.quality].label}${r.scale < 1 ? ` at ${Math.round(r.scale * 100)}% resolution` : ''}${r.target === 30 ? ', a steady 30 fps' : ''}`;
    if (manual && graphicsOf(r) === 'ultra' && !ultraAllowed()) { setGate((n) => n + 1); toast(`Graphics check: this device can run ${what} \u00b7 Ultra is an add-on, in Settings under Graphics`, 'info'); return; }
    if (manual) { update({ ...graphicsPatch(graphicsOf(r)), qualityChosen: false }); toast(`Graphics check: ${what}`, 'info'); return; }
    const now = settingsRef.current, cur = presetFor(now).label;
    toast(`Graphics check: this device can run ${what}. ${now.qualityChosen ? 'Your own choice stays' : `${cur} stays; Settings > Graphics has the rest`}`, 'info');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);
  const skipBench = () => {
    if (benchCancel.current) benchCancel.current.cancelled = true;
    if (bench && !bench.manual) game.current?.skipBenchmark();
    setBench(null);
  };
  const benchAsked = useRef(false);
  useEffect(() => {
    if (!inMenu || benchAsked.current) return;
    benchAsked.current = true;
    if (benchBoot) void runBench(false).finally(() => setBenchBoot(false));
  }, [inMenu, runBench]);
  usePhoneBack(ultraOpen || (inMenu && trail.length > 0), stepBack);
  const [visitor, setVisitor] = useState('');
  useEffect(() => {
    if (!inMenu) return;
    const open = () => {
      const token = cardToken(location.hash);
      if (!token) return;
      setVisitor(token); setPanel('showcase');
      // A card token must stay out of feedback, account callbacks and photos.
      try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* embedded viewer */ }
    };
    open();
    addEventListener('hashchange', open);
    return () => removeEventListener('hashchange', open);
  }, [inMenu]);
  useEffect(() => { if (!inMenu) setEntering(false); }, [inMenu]);
  // a switch starts at the top of the sheet; if the control that made it went with the old content, focus moves to
  // the new content so the keyboard carries on from there
  const view = (panel ?? 'home') + (panel === 'start' ? ':' + (exitRoad ?? '') : '');
  useLayoutEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    const box = sheetScroll.current;
    if (box) box.scrollTop = scrollTo.current;
    scrollTo.current = 0;
    // an exit list opens with the chosen exit in the middle; back from one, the focus is on the button that opened it
    const lit = box?.querySelector('[data-exit][aria-current]'), from = backTo.current && box?.querySelector<HTMLElement>(`[data-exits="${backTo.current}"]`);
    backTo.current = '';
    if (box && lit) { const r = lit.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += r.top + r.height / 2 - b.top - box.clientHeight / 2; }
    if (from) { from.focus({ preventScroll: true }); return; }
    const a = document.activeElement;
    if (!a || a === document.body) sheetBody.current?.focus({ preventScroll: true });
  }, [view]);

  useEffect(()=>{
    // Rewards shows an item on your car: the Garage opens on that very card, or with that colour on the car
    const off=watchUltraPreview(id=>{
      if(id===AURORA)land({color:id});else if(id===VESPERA||id===HALO.item)land({card:id});else if(id===TEMPESTA.item)land({card:TEMPESTA.car});else return;
      setPanel('garage');
    });
    const crewClosed=()=>{if(returnToRewards())setPanel('store');};
    window.addEventListener('ocu:crew-closed',crewClosed);
    return ()=>{off();window.removeEventListener('ocu:crew-closed',crewClosed);};
  },[setPanel]);
  // Restart and Drive again repeat the trip without overwriting the player's saved start or exit.
  const clubTrip = useRef<ClubDrive>();
  const drive = (t: Tile = tile, club: ClubDrive | undefined = clubTrip.current, activity?: string, tag = false) => {
    if (tagWait) return;
    if (t !== 'free' || tag) stopTry();                             // the free Ultra try is for Free Drive; what is left is kept
    setUltraEnd(false);
    const fromMenu = tag && screen === 'menu';
    if (activity || tag) club = undefined;
    clubTrip.current = club; promptSeen.current = '';
    if (t !== settingsRef.current.tile) update({ tile: t }); setPanel(null); setResult(null); setNavTarget(null);
    if (fromMenu) setTagWait(true);
    if (club || activity) game.current?.setErrand(null);
    // (Cops & Robbers lands on the Platinum Triangle's streets, the menu's "start at" landing, then the round starts in the drive)
    setToVV(!tag && !activity && (club?.start ?? settings.start).includes(BAR_NAME));
    const going = game.current?.start(t === 'free' || tag ? 'free' : 'survival', tag ? 'Anaheim: Platinum Triangle' : club?.start ?? settings.start, t === 'free' || tag ? null : t, { intro: true, explicitStart: !!club || !!activity || tag, ghost: club?.ghost, activity, tag });
    if (fromMenu) void Promise.resolve(going).finally(() => setTagWait(false));
    if (activity || tag) return;
    // the new HUD on a phone (hud-layout.css): View and Go to left the top bar for the quick menu; say so once
    if (layout !== 'desk') {
      let seen = true;
      try { seen = localStorage.getItem(HINT_RETRO_TBAR) === '1'; if (!seen) { localStorage.setItem(HINT_RETRO_TBAR, '1'); localStorage.setItem(HINT_RADIAL, '1'); } } catch { /* storage off: no hint */ }
      // (beside the instruments, out of the windscreen: notices.css data-spot="side"; and not at all while navigation, the
      // next turn or THRUST's plate is up, as before 2026-12-21: those get that space first)
      if (!seen) setTimeout(() => {
        if (document.querySelector('.hud-plate :is(.hud-nav, .hud-next, .hud-thr):not([hidden])')) return;
        notices.push('Hold Pause for Camera, Go to, Radio and Garage', 'info', { prio: 'tip', ms: RETRO_HINT_MS, spot: 'side' });
      }, 2600);
    }
    // the quick menu is the way to the radio and the garage on a phone: say once how to open it
    if (coarse) {
      let seen = true;
      try { seen = localStorage.getItem(HINT_RADIAL) === '1'; if (!seen) localStorage.setItem(HINT_RADIAL, '1'); } catch { /* storage off: no hint */ }
      if (!seen) setTimeout(() => toast('Hold Pause for the quick menu'), 2600);
    }
  };
  // the owner's test ride of the loop track (Settings > Testing; game/testRide.ts): a drive under way ends as Main menu ends it, the
  // saved choices stay as they are, and Restart and Ride again are test rides too, until the menu
  const rideLoop = () => {
    if (!TEST_RIDE || tagWait) return;
    if (screen !== 'menu') toMenu(); else { stopTry(); setPanel(null); }
    game.current?.rideLoop();
  };
  const startActivity = (id: string) => drive('free', undefined, id);
  // Cops & Robbers: in place on an Anaheim street (no loading, the drive goes on), else the menu's landing
  const startTagHere = () => {
    if (game.current?.startTag()) { setPanel(null); if (screen === 'paused') resume(); return; }
    drive('free', undefined, undefined, true);
  };
  const resume = () => { setPanel(null); game.current?.setPaused(false); };
  const openFeedback = () => { if (game.current) setReport(formatReport(game.current.report())); setPanel('feedback'); };
  const toMenu = () => { stopTry(); setUltraEnd(false); notices.clear(keepAfterDrive); clubTrip.current = undefined; setPanel(null); setResult(null); game.current?.quitToMenu(); };
  // the sheet about Ultra (UltraSheet.tsx). Opening it from Ultra's side of Settings > Graphics is the player choosing Ultra:
  // that is saved, so owning it applies at once
  const wantUltra = () => { if (graphicsOf(settingsRef.current) !== 'ultra') update(graphicsPatch('ultra')); };
  const ultraDrive = () => { setUltraOpen(false); if (screen === 'menu') drive('free', undefined); else resume(); };
  // (and through Pursuit's intro: the instruments, and the message line with them, are not up yet)
  const introUp = screen === 'playing' && introUi !== 'off' && introUi !== 'hud';
  useEffect(() => { notices.hold(panel === 'store' || ultraOpen || introUp); }, [notices, panel, ultraOpen, introUp]);
  // the try says that it has begun, and when its last seconds come; between the two there is only the drive
  const trying = tryRunning();
  useEffect(() => {
    if (!trying || screen !== 'playing' || busy) return;
    toast(`Ultra free try \u00b7 ${clock(tryLeft())} of driving`, 'info', 'tip', 4500);
    let last = tryLeft() <= 15;
    const id = window.setInterval(() => { if (!last && tryLeft() <= 15) { last = true; toast('15 seconds of Ultra left', 'info', 'tip', 4000); } }, 500);
    return () => window.clearInterval(id);
  }, [trying, screen, busy, toast]);
  const navigate = (label: string | null) => {
    if (game.current?.navigateTo(label)) setNavTarget(label);
    setPanel(null);
    if (screen === 'paused') resume();
  };
  const openBoard = () => { setBoardMode(mode === 'free' ? 'survival' : mode); setPanel('board'); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && closeTop()) { e.stopImmediatePropagation(); return; }
      if (e.code==='Escape' && panel==='store' && document.querySelector('[data-ultra-back]')) { stepBack(); e.stopImmediatePropagation(); return; }
      if (e.code === 'Escape' && panel) { stepBack(); e.stopPropagation(); }
      // Enter drives from the menu, unless it is pressing a focused control (that control gets it)
      const t = e.target as HTMLElement | null;
      if (e.code === 'Enter' && screen === 'menu' && !panel && !(t && t.closest?.('button, a, input, textarea, select, [role="radio"]'))) drive(undefined, undefined, undefined, tagPickRef.current);
      // hold Tab while driving for the quick menu (released, the menu picks or cancels)
      if (e.code === 'Tab' && screen === 'playing' && !panel && !e.repeat && !radial) { e.preventDefault(); clearTimeout(holdT.current); holdT.current = window.setTimeout(() => setRadial({ x: innerWidth / 2, y: innerHeight / 2 }), 300); }
    };
    // a quick Tab (let go before the quick menu opens) still moves focus, through the HUD's controls while driving
    const ku = (e: KeyboardEvent) => {
      if (e.code !== 'Tab') return;
      const pending = holdT.current && !radial && screen === 'playing' && !panel;
      clearTimeout(holdT.current); holdT.current = 0;
      if (pending) focusHudControl(e.shiftKey ? -1 : 1);
    };
    addEventListener('keyup', ku, true);
    addEventListener('keydown', k, true);
    return () => { removeEventListener('keydown', k, true); removeEventListener('keyup', ku, true); };
  });

  const playing = screen === 'playing';
  // the adaptive HUD (U1): in Minimal, true once a drive has gone IDLE_MS without a tap, mouse move, key or pad button
  const idle = useIdle(playing && settings.hudStyle === 'minimal', () => game.current?.input.padAt ?? 0);
  const layout = useHudLayout();
  useScreenHold(settings.screen, playing);
  useTurnTip(notices, () => game.current?.input ?? null, coarse && playing && mode === 'free' && layout === 'pp' && settings.screen !== 'vertical' && !panel && !radial && !radioOpen);
  useEffect(() => onTurn(() => setRadial(null)), []);   // the quick menu opens round the old screen's middle
  const short = useShortView();
  const mapPx = layout === 'pp' && !retroOn(settings) ? (short ? ULTRA_PP_MAP_SHORT : ULTRA_PP_MAP) : MAP_PX[layout];
  const cornerPx = mapPx[settings.cornerSize] ?? mapPx[1];
  const appRef = useRef<HTMLDivElement>(null);
  const vis = useVisibleInsets(appRef);
  const starts = mode === 'free' ? [...CITY_STARTS, ...STARTS] : STARTS;
  const start = starts.find((s) => s.label === settings.start) ?? STARTS[0];
  // "start at your exit": the key names the carriageway; the exit list gives its sign text
  const exitRoadOf = settings.exit.split(' @ ')[0];
  const myExit = settings.exit ? game.current?.exitsFor(exitRoadOf).find((e) => e.key === settings.exit) ?? null : null;
  const castNow = playableCharacter(settings);   // (a pack character only while the pack is unlocked)
  const car = carById(game.current?.carId ?? 'rossini-gt');
  // the drive HUD's chips under the speed: the driving profile the handling slider sits on (settings.ts PROFILES, or
  // Custom between them) and the assists the physics runs at every setting (ABS and traction control). While the
  // hypercar is driven the HUD adds its tune's chip from the run itself (Game.hud.tune, cars.ts tuneFor): Unleashed in
  // Free Drive, its race tune in Speed Survival
  const prof0 = profileOf(settings.handling);
  const chips = [prof0 === 'custom' ? 'Custom' : prof0 === 'sim' ? 'Sim' : PROFILES[prof0].label, 'ABS', 'TCS'];
  // the atmosphere follows the car (owner, 2026-10-21): styles.css re-points the tokens by <html data-car>
  useEffect(() => { document.documentElement.dataset.car = car.id; }, [car.id]);
  // and the driver signs the human elements (the ability ring, the Driver row, the avatar) with their colour
  useEffect(() => { document.documentElement.dataset.driver = settings.driver; }, [settings.driver]);
  // and the look: the interface's art direction from the owner's style library (styles.css :root[data-look])
  useEffect(() => { document.documentElement.dataset.look = settings.look; }, [settings.look]);
  // the theme (owner, 2026-11-18): Midnight (dark) or Velocity (light), Auto following the device's prefers-color-scheme;
  // Dark for a new player since 2026-12-06 (owner: "make the default color dark mode"; settings.ts SETTINGS_V 7);
  // styles.css re-points the menu's and Settings' tokens by <html data-theme> (the in-drive HUD keeps its own)
  const theme = 'dark' as const;   // (2026-12-22: the neon menu is one dark look; the saved theme is kept, unused)
  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.dataset.themeMode = settings.theme; }, [theme, settings.theme]);
  // the chat boxes' glass (chatGlass.ts): this device's "Clear glass" choice on the page from the start (the switch itself, in
  // Settings and on the walking pages, puts it on the page when it moves)
  useEffect(() => applyGlass(clearGlass()), []);
  // the menu's live scene follows it: a night freeway behind Midnight, a day one behind Velocity (Game.setMenuTime)
  useEffect(() => { game.current?.setMenuTime(theme === 'dark' ? 'night' : 'day', screen === 'loading'); }, [theme, screen]);

  // the panels: what each shows, and how wide it is when it is a card over the pause screen
  const panelView = (): { cls: string; body: ReactNode } | null => {
    switch (panel) {
      case 'activities': return game.current ? {
        cls: 'wide', body: <ActivityChooser game={game.current} onStart={startActivity} onTag={COPS_SOON ? undefined : startTagHere} onBack={closeSheet} />,
      } : null;
      case 'start': return {
        cls: 'wide', body: exitRoad
          ? <ExitList road={exitRoad} exits={game.current?.exitsFor(exitRoad) ?? []} chosen={settings.exit} onExit={(key) => { update({ exit: key }); setExitRoad(null); setPanel(null); }} />
          : <StartPicker free={mode === 'free'} mains={game.current?.mainsLabels ?? []} start={start} exit={myExit && { road: exitRoadOf, text: myExit.text }}
            part={startPart.current} onPart={(p) => { startPart.current = p; }}
            onStart={(label) => { update({ start: label, exit: '' }); setPanel(null); }}
            onRoad={(label) => { startPart.current = 'freeways'; startY.current = sheetScroll.current?.scrollTop ?? 0; setExitRoad(label); }}
            onActivities={() => { startPart.current = 'places'; setPanel('activities'); }} onChase={(label) => drive(tile, { start: label })} />,
      };
      case 'nav': return {
        cls: 'wide', body: <>
          <h2>Go to</h2>
          {game.current?.inAnaheim
            ? <p className="fine">Follow the map and turn arrows to a green entrance or a venue. Tap Park when you arrive. Auto-drive is available on the freeway. If no street route connects, Go to starts you on a freeway entrance instead.</p>
            : <p className="fine">Follow the blue chevrons to your exit. Take the wheel on Anaheim streets, follow the map into the lot and tap Park.</p>}
          {/* The same destination stays selected from the freeway to its parking aisle. */}
          <GoToList places={VENUE_LIST} mains={game.current?.mainsLabels ?? []} target={navTarget} onGo={navigate} />
          <div className="row">
            {navTarget && <button className="btn" onClick={() => navigate(null)}>Clear route</button>}
            <button className="btn" onClick={closeSheet}>{from ? `Back to ${backWord}` : 'Back'}</button>
          </div>
        </>,
      };
      case 'feedback': return {
        cls: 'narrow', body: <>
          <h2>Feedback</h2>
          <p className="fine">This report is about your device and this drive, nothing personal, and the game never sends it anywhere. Copy it, add what you saw, and send it to us wherever you got the game.</p>
          <textarea ref={reportRef} className="report" readOnly value={report} rows={10} aria-label="Feedback report" />
          <div className="row">
            <button className="btn primary" onClick={() => void copyText(report, reportRef.current).then((ok) => toast(ok ? 'Copied' : 'Select the text and copy it', ok ? 'good' : 'info', 'result'))}>Copy</button>
            {typeof navigator.share === 'function' && <button className="btn" onClick={() => navigator.share({ title: 'OC Ultra feedback', text: report }).catch(() => { /* cancelled */ })}>Share</button>}
            {!inMenu && <button className="btn" onClick={closeSheet}>{from ? `Back to ${backWord}` : 'Back'}</button>}
          </div>
        </>,
      };
      case 'profile': return game.current ? { cls: 'profile', body: <ProfilePanel game={game.current} onShowcase={() => { setVisitor(''); setPanel('showcase'); }} onClub={(trip) => drive('free', trip)} onGoals={() => setPanel('goals')} onJob={(j) => {
        // a story job: set the tile (and the freeway) up on the menu, ready to Start run
        if (j.kind === 'drive' || j.kind === 'errand') update({ start: j.road, exit: '', tile: 'free' });
        else update({ tile: j.kind === 'survival' ? 'medium' : 'free' });
        game.current?.setErrand(j.kind === 'errand' ? j : null);   // an errand rides on the next Free Drive
        setPanel(null);
      }} /> } : null;
      case 'cast': return { cls: 'wide cast', body: <><CastPicker settings={settings} update={update} preview={wardrobeFrom?.item} who={castFrom ? LUNA.character : undefined} onStore={() => { setStoreTab('more'); setPanel('store'); }} onRewards={(item) => { rememberReward({ tab: 'Cases', item, from: 0, scroll: 0 }); returnToRewards(); setPanel('store'); }} onClose={closeSheet} />
        {screen === 'menu' && !wardrobeFrom && !castFrom && game.current && <DriverRows game={game.current} onProfile={() => setPanel('profile')} onGoals={() => setPanel('goals')} onBoard={openBoard} onShowcase={() => { setVisitor(''); setPanel('showcase'); }} />}</> };
      case 'more': return { cls: 'nx-more', body: <MorePage items={GEMS_ON ? moreItems : moreItems.filter((m) => m.key !== 'store')} onSettings={() => { if (setSec === 'credits') setSetSec('graphics'); setPanel('settings'); }} onCredits={() => { setSetSec('credits'); setPanel('settings'); }} /> };
      case 'garage': return game.current ? { cls: 'profile garage', body: <GaragePanel game={game.current} cars={garageCars(game.current.ownerMode, game.current.profile.p.vehicles).filter((c) => !IOS_APP || game.current!.ownerMode || appCar(c, game.current!.profile.p.vehicles))} settings={settings} update={update} testBuild={TEST_BUILD} onClose={closeSheet} onPick={() => rerender((n) => n + 1)} onCharacter={() => setPanel('cast')} onStore={() => { setStoreTab('more'); setPanel('store'); }} onGoals={() => setPanel('goals')} /> } : null;
      case 'goals': return game.current ? { cls: 'profile', body: <><h2>Goals and passport</h2><ProgressStrip game={game.current} /></> } : null;
      // (the Driver panel is gone: owner, 2026-12-07, "remove it"; the look is the character, the abilities Pursuit's pickups)
      // (owner, 2026-12-02, with a screenshot of the old screen: "Make it more interesting and simple") the garage's night
      // look: four records as big numbers, then your top runs in Pursuit or Free Drive, one line of fine print, Done
      case 'board': return {
        cls: 'garage bests', body: <>
          <div className="garage-map" aria-hidden="true"><img src={garageMap} alt="" /></div>
          <h2 className="bests-title">Bests</h2>
          <BestsRecords />
          <div className="bests-runs">
            <Seg label="Mode" value={boardMode} options={['survival', 'free'] as Mode[]} labels={(m) => MODES[m].label} onChange={setBoardMode} />
            <Board runs={board(boardMode)} mode={boardMode} highlight={0} title={false} />
          </div>
          <p className="fine bests-foot">Saved on this device</p>
        </>,
      };
      case 'showcase': return game.current ? { cls: 'profile', body: <Showcase game={game.current} settings={settings} token={visitor} back={closeSheet} /> } : null;
      case 'settings': return {
        cls: 'wide settings', body: <SettingsPanel game={game.current} settings={settings} update={update} sec={setSec} setSec={setSetSec} onDone={closeSheet} onFeedback={openFeedback} onRide={rideLoop}
          inMenu={screen === 'menu'} benching={!!bench} runBench={() => void runBench(true)} coarse={coarse} testBuild={TEST_BUILD}
          onUltra={() => { wantUltra(); if (!tryRunning()) setUltraOpen(true); }} onRetro={() => { stopTry(); update(graphicsPatch('retro')); }} />,
      };
      default: return null;
    }
  };

  // The main menu (owner, 2026-11-18 "01 / Midnight Performance"; restyled 2026-12-09, see `home` below). The rest of the
  // menu (World Map, Lifestyle, the Store, Feedback, Profile) is in the overflow beside Settings; Garage and Bests are the
  // top bar's on a desktop and the tab bar's on a phone; the character is the bar's profile button.
  const onUnleashed = !!car.race && mode === 'free';   // (the OC Hypercar and the Rossini Scarlatta: cars.ts hasRaceTune)
  const brd = onUnleashed ? 'unleashed' : 'open';
  const dbest = driftBest(brd), pbKind = tile === 'free' ? 'drift' : 'minute';
  const pb = tile === 'free' ? dbest : bestOf(brd, tile);
  const tileKeys = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest?.('.heat-pick')) return;      // the heat radios have their own arrows
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    // the three modes (Free Drive, Pursuit at its last starting heat, Cops & Robbers)
    const n = COPS_SOON ? 2 : 3, at = tagPick ? 2 : tile === 'free' ? 0 : 1, to = (at + step + n) % n;
    setTagPick(to === 2);
    update({ tile: to === 1 ? lastHeat.current : 'free' });
    e.currentTarget.querySelectorAll<HTMLElement>(':scope > :is(.mode-cell, .tag-cell) > [role="radio"]')[to]?.focus();
  };
  const unreadN = game.current ? unreadCount(game.current.profile, levelOf(game.current.profile.p.xp)) : 0;
  // The Race tab in the owner's style of 2026-12-09 (owner-refs/briefs/menu-style-2026-12-09.md, two refs): the route chip
  // under the bar (a drawn route marker, the start road; it opens the start picker), the chosen car's name very large over
  // the live scene (a tap opens the garage), the cars side by side with slashes between, the chosen one checked and
  // underlined, two slanted mode cards, one Offline | Online switch under them, and a brushed-metal START RUN or START
  // PURSUIT. The profile (the character) and the settings gear are in the bar. The lines that explain a run stay for
  // screen readers (and on a desktop, the line under the modes).
  const pursuitOn = tile !== 'free' && !tagPick;
  const roadLabel = myExit ? exitRoadOf : start.label;
  const home = (
    <div className="mp-home" data-tile={tagPick ? 'tag' : pursuitOn ? 'pursuit' : 'free'}>
      <button type="button" className="mp-loc" onClick={() => { setExitRoadState(null); roadNow.current = null; startPart.current = null; setPanel('start'); }} aria-label={`Start on ${myExit ? exitRoadOf + ' ' + myExit.text : start.label}. Change`}>
        <RouteShield road={roadLabel} /><span><b>{roadLabel}</b><small>{myExit ? `${myExit.text} exit` : start.blurb}</small></span><em aria-hidden="true">›</em>
      </button>
      <StreetHero game={game.current} car={car} paints={settings.paints} on={!loadShown && panel === null} />
      <div className="mp-hero">
        <p className="nx-eyebrow">Your car</p>
        {/* the chosen car's name, large; it is the way to the garage (paints, wheels, the car's numbers) */}
        <h2 className="mp-h"><button type="button" className="mp-carline" onClick={() => setPanel('garage')} aria-label={`Garage: ${game.current?.carName ?? car.name}, paints and wheels`}><b>{game.current?.carName ?? car.name}</b></button></h2>
        <CarFigures car={car} />
        <p className="mp-brief" id="run-brief">{TILE_BRIEF[tile]}</p>
      </div>
      {game.current && <section className="mp-carpick" aria-labelledby="mp-cars-h">
        <p className="mp-label" id="mp-cars-h">Choose your car</p>
        <MenuCars game={game.current} paints={settings.paints} onPick={() => rerender((n) => n + 1)} onLocked={(id) => { land({ card: id }); setPanel('garage'); }} />
      </section>}
      <section className="mp-modes" aria-labelledby="mp-modes-h">
        <p className="mp-label" id="mp-modes-h">Choose your mode</p>
        <div className="modes two" role="radiogroup" aria-label="Mode" onKeyDown={tileKeys}>
          {(['free', 'pursuit'] as const).map((t, i) => {
            const on = !tagPick && (t === 'free' ? tile === 'free' : tile !== 'free');
            return (
            <div key={t} className={'mode-cell has-pic' + (on ? ' on' : '') + (t === 'free' ? ' free' : ' pursuit')} data-tile={t}>
              {/* the card's picture (decoration; the label says what it is): night Anaheim from the game itself */}
              <span className="mode-pic" aria-hidden="true"><img alt="" width={840} height={350} decoding="async"
                src={t === 'free' ? bannerFree : bannerPursuit} /></span>
              <button type="button" className="mode" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} aria-describedby={t === 'free' ? 'run-brief' : 'mode-line'}
                onClick={() => { setTagPick(false); update({ tile: t === 'free' ? 'free' : lastHeat.current }); }}>
                {t === 'free' ? <TileIcon id="free" /> : <BadgeIcon />}
                <span className="mode-text"><i>{String(i + 1).padStart(2, '0')}</i><b>{t === 'free' ? 'Free Drive' : 'Pursuit'}</b>
                  <span>{t === 'free' ? FREE_LINE : 'Escape the cops'}</span></span>
                {on && <svg className="mode-check" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>}
              </button>
              {/* (one Pursuit, Temple Run style: no starting-heat picker; the owner, 2026-12-01) */}
              {t === 'pursuit' && <p className="heat-one">Heat 5 in about a minute. Hold it.</p>}
            </div>
            );
          })}
          {/* the third mode (2026-12-21): Cops & Robbers, a 90 s round of tag for a bag of cash against the computer in
              Anaheim. A tap plays it at once (the arrow keys only select it, Enter plays). Its own wide card under the two (a .tag-cell, so the two modes' cards keep their own rules) */}
          {COPS_SOON ? SHOW_COMING_SOON && <div className="tag-cell soon" data-tile="tag" role="note" aria-label="Cops & Robbers: coming soon">
            <span className="tag-pic" aria-hidden="true"><img src={splashPic} alt="" width={600} height={255} decoding="async" /></span>
            <span className="tag-static" aria-hidden="true"><i /></span>
            <span className="tag-soon" aria-hidden="true"><b>Cops &amp; Robbers</b><em>Coming soon</em></span>
          </div> : <div className={'tag-cell' + (tagPick ? ' on' : '')} data-tile="tag">
            <span className="tag-pic" aria-hidden="true"><img src={splashPic} alt="" width={600} height={255} decoding="async" /></span>
            <button type="button" className="mode" role="radio" aria-checked={tagPick} tabIndex={tagPick ? 0 : -1} aria-describedby="tag-line"
              aria-busy={tagWait}
              onClick={() => { setTagPick(true); if (tile !== 'free') update({ tile: 'free' }); drive('free', undefined, undefined, true); }}>
              <svg className="tag-ico" viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
                <path d="M8 3h8l-2.2 4h-3.6zM9.5 8h5c3.2 2.4 5.5 6 5.5 9.2 0 2.6-2 3.8-4.5 3.8h-7C6 21 4 19.8 4 17.2 4 14 6.3 10.4 9.5 8z" fill="currentColor" />
                <path d="M12 11v7M14 12.4c-.6-.6-1.3-.8-2-.8-1.2 0-2 .6-2 1.5 0 2 4 1 4 3 0 .9-.8 1.5-2 1.5-.8 0-1.6-.3-2.1-.9" stroke="#0b0f1a" strokeWidth="1.5" fill="none" />
              </svg>
              <span className="mode-text"><i>03</i><b>Cops &amp; Robbers</b><span>{tagWait ? 'Getting your seat ready' : 'Got the bag? Run. No bag? Splash them till it pops.'}</span></span>
              <span className="tag-sub">{tagWait ? <span className="tag-wait" style={{ '--k': loadProgress ?? 0 } as CSSProperties} /> : 'Tap to play · vs the computer'}</span>
            </button>
          </div>}
        </div>
        {/* the connection, one switch under both modes (owner, 2026-12-09). Offline is the game; Online is the live-servers
            work, not built in either mode, so it says so and cannot be picked (multiplayer is roadmap only) */}
        {/* (owner, 2026-12-21: off for Pursuit, a solo scored run; "Leave it on for the free drive", whose online is next) */}
        {!pursuitOn && !tagPick && <div className="mp-net">
          <div className="net" role="group" aria-label={`${pursuitOn ? 'Pursuit' : 'Free Drive'} connection`}>
            <button type="button" aria-pressed="true">Offline</button>
            {SHOW_COMING_SOON && <button type="button" className="soon" aria-pressed="false" aria-disabled="true" title={`${FREE_DRIVE_ONLINE.label}: ${FREE_DRIVE_ONLINE.note}`} onClick={() => toast(`Online ${pursuitOn ? 'Pursuit' : 'Free Drive'}: ${FREE_DRIVE_ONLINE.note}`)}>Online</button>}
            {SHOW_COMING_SOON && <small>Online: {FREE_DRIVE_ONLINE.note}</small>}
          </div>
        </div>}
        {/* Free Drive runs light traffic with no picker (owner, 2026-11-24); Pursuit says what its run is */}
        {pursuitOn && <div className="mp-brief mode-line" id="mode-line">{DIFFICULTY[tile as Difficulty].line}</div>}
        {tagPick && <div className="mp-brief mode-line" id="tag-line">Anaheim's Platinum Triangle. The Robber banks cash while moving; three splashes of paint pop the bag loose, and whoever grabs it runs. Most cash at 0:00 wins.</div>}
      </section>
      <div className="mp-go">
        <button type="button" disabled={tagWait} className={'btn primary go' + (pursuitOn ? ' pursuit' : tagPick ? ' tag' : '')} onClick={() => drive(undefined, undefined, undefined, tagPick)}><span>{pursuitOn ? 'Start pursuit' : tagPick ? 'Play' : 'Start run'}</span></button>
        <div className="mp-side">
          <button type="button" className="mp-pb" onClick={openBoard} aria-label={`${tile === 'free' ? 'Best drift' : 'Personal best'} ${pb > 0 ? fmtScore(pbKind, pb) : 'none yet'}. Open Bests`}>
            <small>{tile === 'free' ? 'Best drift' : 'Personal best'}</small><b>{pb > 0 ? fmtScore(pbKind, pb) : '—'}</b>
          </button>
          {/* the economy lane's Road Points widget (progress.tsx HypercarProgress): a tap opens Goals and passport */}
          <div className="mp-slot" data-slot="road-points">{slots?.roadPoints ?? (game.current ? <HypercarProgress game={game.current} compact onOpen={() => setPanel('goals')} /> : null)}{game.current && !HYPERCAR_MYSTERY && !game.current.hypercarFrom && <RoadRings game={game.current} />}</div>
        </div>
      </div>
      {/* (owner, 2026-12-21: "get rid of the freeway text at the bottom ... from the home page") the map credit line that
          closed the home page is gone from here. The credit itself stays in the game, as the map data's licence (ODbL)
          requires: Settings > Credits (Settings.tsx Credits, in every build since), the World Map's header, the shared
          run card and both venue pages. */}
    </div>
  );
  // the five tabs (menu/Shell.tsx): a tab opens its page with nothing to go back to
  const openTab = (t: MenuTab) => {
    forgetReward();   // (a preview from Rewards ends here: a tab goes where it says, never back to Rewards)
    if (t === tabOf(panel) && panel === TAB_PANEL[t] && t !== 'rewards') { setTrail([]); sheetScroll.current?.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); return; }
    if (t === 'rewards') { if (GEMS_ON) openRewards(); setStoreTab('rewards'); setStoreSeq((n) => n + 1); }
    setScrolled(false); setExitRoadState(null); roadNow.current = null; setPanel(TAB_PANEL[t] as Panel); setTrail([]);
  };
  // Back, on every page a page or a shortcut opened, says where it goes (menu/trail.ts)
  const from = trail.length ? trail[trail.length - 1].page : null;
  const backWord = from ? pageWord(from, storeTab === 'rewards') : inMenu ? 'Race' : IOS_APP && screen === 'over' ? 'Results' : 'Paused';
  // the top bar's overflow: every screen that is not on the front page
  // Run the bar (src/game/bar): from the menu, or from Tonight's sheet inside Vega & Vinnie's; and the drive in the Rovente it is played for
  // (drawn again as the bar closes: its cash on the menu)
  const roventeDrive = () => { if (game.current?.takeBarRide()) drive('free', undefined); };
  const moreItems: { key: string; node: ReactNode }[] = [
    ...(screen === 'menu' ? [{ key: 'bar', node: <button type="button" data-bar-open onClick={() => { setPanel(null); game.current?.openBar(roventeDrive, () => redraw((n) => n + 1)); }}><Ico name="career" />Run the Bar<small>Serve, grow it, take cash home</small></button> }] : []),
    ...(screen === 'menu' && game.current?.barRides ? [{ key: 'ride', node: <button type="button" data-bar-ride onClick={roventeDrive}><Ico name="go" />Drive the Rovente<small>One drive, won in the bar</small></button> }] : []),
    { key: 'profile', node: <button type="button" onClick={() => { setPanel('profile'); }}><Ico name="driver" />Profile{unreadN > 0 && <small className="new">{unreadN} new</small>}</button> },
    { key: 'map', node: <button type="button" onClick={() => { setPanel('map'); }}><Ico name="map" />World Map</button> },
    { key: 'homes', node: <button type="button" onClick={() => { setPanel('homes'); }}><Ico name="home" />Homes</button> },
    // the economy's goals and venue passport (progress.tsx ProgressStrip), and the cast's character picker (CastPicker.tsx)
    { key: 'goals', node: <button type="button" data-goals onClick={() => { setPanel('goals'); }}><Ico name="career" />Goals</button> },
    { key: 'cast', node: <button type="button" className="cast-pick-btn" onClick={() => { setPanel('cast'); }}>{castNow ? <img className="ico-portrait" src={PORTRAITS[castNow.id]} alt="" width={22} height={28} /> : <Ico name="driver" />}Character<small>{castNow ? castNow.name : 'Choose'}</small></button> },
    { key: 'store', node: <><button type="button" className="store-open" aria-label="Store" onClick={() => { setStoreTab('more'); setPanel('store'); }}><Ico name="store" /><span><small>Optional</small><b>Store</b><span>{HYPERCAR_MYSTERY ? 'Chad Pack · Ultra graphics' : 'OC Hypercar · Founders package'}</span></span></button>
      <details className="store-how"><summary>How it works</summary><p>{HYPERCAR_MYSTERY ? 'The Chad Pack (Chad and the Rovente), the Founders package (five finishes with matching calipers) and Ultra graphics.' : IOS_APP ? 'The OC Hypercar, the Founders package (five finishes with matching calipers) and Ultra graphics.' : 'OC Hypercar · Founders package. The OC Hypercar, as a numbered Founder Edition or the regular car, and the Founders package: five finishes with matching calipers.'} Every freeway, every mode and every car you can earn stays free.</p></details></> },
    { key: 'feedback', node: <button type="button" onClick={() => { openFeedback(); }}><Ico name="chat" />Feedback</button> },
    { key: 'loop', node: <a href="https://claude.ai/artifact/FDj9Q6S961SLYBg1hMaqd1" target="_blank" rel="noopener noreferrer"><Ico name="go" />Loop Lab<small>Coming soon · try an early look</small></a> },  ];
  if (!pursuitOn) moreItems.unshift({ key: 'activities', node:
    <button type="button" data-activities onClick={() => { setPanel('activities'); }}><Ico name="focus" />Anaheim activities</button> });
  // (the app build shows no coming-soon tiles: src/platform.ts SHOW_COMING_SOON; folded away in a web build)
  if (!SHOW_COMING_SOON) moreItems.pop();
  const pv = panelView();   // (after moreItems: the More page is drawn from it)
  // the road map turned on in the drive: past 100 mph a phone's map stands aside (hud-layout.css, data-fast), so say when it comes
  const showMap = () => {
    game.current?.setCorner('map');
    if (layout !== 'desk' && appRef.current?.querySelector('.hud[data-fast]')) toast('Map on. It shows under 90 mph', 'info', 'result');   // (the answer to your own tap: a tip would be dropped within 20 s of another)
  };

  return (
    <div ref={appRef} className={'app' + (idle ? ' hud-idle' : '') + (settings.hudStyle === 'minimal' ? ' hud-min' : '')} data-hud={layout} data-intro={playing && introUi !== 'off' ? introUi : undefined} data-skin={retroOn(settings) ? 'retro' : 'ultra'}
      style={{ '--map': `${cornerPx}px`, '--vis-t': `${vis.t}px`, '--vis-r': `${vis.r}px`, '--vis-b': `${vis.b}px`, '--vis-l': `${vis.l}px` } as CSSProperties}>
      <div className="stage" ref={host} />
      <HUD ref={hud} showFps={settings.showFps} visible={playing && hudOn} chips={chips} onAbility={() => game.current?.useAbility()} onThrust={(on) => game.current?.input.setThrust('touch', on)}
        queue={notices} assists={null} onGear={() => game.current?.holdManual()} />
      {/* Unstoppable Heat begins: over the drive, never over the pause screen or the results */}
      {playing && comic && <ComicPage comic={comic} portrait={driverFace(settings)} />}
      {playing && mode === 'free' && !busy && gfx === 'ok' && !panel && game.current && !tagOn &&
        <ActivityHUD ref={activityHud} game={game.current} say={(t) => toast(t, 'info', 'result', 2000)} />}
      {playing && mode === 'free' && !busy && gfx === 'ok' && !panel && game.current &&
        <TagHud ref={tagHud} game={game.current} touch={coarse || settings.showTouch} />}
      {/* the corner window: the road map is a round dial (the compass is its rim, HUD.tsx); the sky camera keeps its
          square frame and says it is a live view. A tap goes from one to the other; off is in Settings > HUD & Map. */}
      {playing && settings.corner !== 'off' && (
        <button type="button" className={'corner ' + settings.corner} style={{ width: cornerPx, height: cornerPx }} onClick={() => { if (settings.corner === 'map') game.current?.setCorner('sky'); else showMap(); }}
          aria-label={settings.corner === 'map' ? 'Road map. Tap for the sky camera.' : 'Sky camera. Tap for the road map.'}>
          {/* the road map and the sky camera both draw into this canvas (Game.drawMap, Game.renderSky) */}
          <canvas ref={mapRef} />
          {settings.corner === 'sky' && <span className="corner-tag">Sky cam</span>}
        </button>
      )}
      {/* the controls: on a phone (the new HUD, hud-layout.css) Pause, View under it (2026-11-24), Auto-drive under that when offered (Map stands
          where the map was while the window is off; Go to is in the hold-Pause quick menu), each named by its
          hidden label; on a desktop a labelled rail with View, Go to and Radio too */}
      {playing && (
        <div className="tbar">
          {/* the rail's grid (a desktop: labelled rows, icons in two or three columns on a short window; styles.css) */}
          <div className="tbar-in">
          <button type="button" className="tbtn view" title="View" onClick={() => game.current?.cycleCam()}><Ico name="camera" /><span className="tlabel">View</span></button>
          {settings.corner === 'off' && <button type="button" className="tbtn mapbtn" title="Map" onClick={showMap}><Ico name="map" /><span className="tlabel">Map</span></button>}
          <button type="button" className={'tbtn goto' + (navTarget ? ' on' : '')} title="Go to" onClick={() => setPanel('nav')}><Ico name="nav" /><span className="tlabel">Go to</span></button>
          {/* with a route in Free Drive: Auto-drive drives it; steering or braking hands the car back (Game.setAutoDrive) */}
          {autoDrive.offer && (
            <button type="button" className={'tbtn auto' + (autoDrive.on ? ' on' : '')} aria-pressed={autoDrive.on} title="Auto-drive the route. Gas to go faster, steer or brake to take over."
              onClick={(e) => {
                const g = game.current; if (!g || performance.now() - promptAt.current < 600) return;
                g.setAutoDrive(!g.autoDriving); setAutoDrive({ offer: g.autoDriveOffered, on: g.autoDriving });
                if (e.detail > 0) e.currentTarget.blur();   // a tap or click: Space (the handbrake) mustn't press it again
              }}>
              <Ico name="auto" /><span className="tlabel">Auto-drive</span><b className="tcap" aria-hidden="true">Auto</b>
            </button>
          )}
          <button type="button" className={'tbtn radio' + (radioOpen ? ' on' : '')} title="Radio" aria-expanded={radioOpen} onClick={() => setRadioOpen((o) => !o)}><Ico name="radio" /><span className="tlabel">Radio</span></button>
          {/* Pause never tucks away. Its name stays "Pause". Tap to pause; hold for the radial quick menu (U3). */}
          <button type="button" className="tbtn menu" aria-haspopup="menu" title="Tap to pause; hold for the quick menu"
            onPointerDown={() => { held.current = false; clearTimeout(holdT.current); holdT.current = window.setTimeout(() => { held.current = true; setRadial({ x: innerWidth / 2, y: innerHeight / 2 }); }, 300); }}
            onPointerUp={() => clearTimeout(holdT.current)} onPointerLeave={() => { if (!held.current) clearTimeout(holdT.current); }}
            onClick={() => { if (!held.current) game.current?.setPaused(true); held.current = false; }}>
            <Ico name="pause" /><span className="tlabel">Pause</span>
          </button>
          </div>
        </div>
      )}
      {playing && radial && (
        <RadialMenu at={radial} auto={autoDrive.offer ? autoDrive.on : null} onCancel={() => setRadial(null)} onPick={(p: RadialPick) => {
          setRadial(null); const g = game.current; if (!g) return;
          if (p === 'auto') { g.setAutoDrive(!g.autoDriving); setAutoDrive({ offer: g.autoDriveOffered, on: g.autoDriving }); return; }
          if (p === 'camera') { g.cycleCam(); return; }
          if (p === 'radio') { setRadioOpen(true); return; }
          if (p === 'nav') { setPanel('nav'); return; }
          g.setPaused(true); setPanel(p);
        }} />
      )}
      {ownerAllowed() && settings.owner && settings.chat && mode === 'free' && (playing || screen === 'paused') && game.current && (
        <Suspense fallback={null}><ProximityChat game={game.current} settings={settings} visible={playing} coarse={coarse} /></Suspense>
      )}
      {playing && radioOpen && game.current && <RadioCard game={game.current} settings={settings} update={update} onClose={() => setRadioOpen(false)} />}
      {DRIVE_TOOL && DEVICE_TEST && game.current?.deviceRun && <DeviceTest game={game.current} />}
      {!DEVICE_TEST && (settings.showPerf || PERF_URL) && screen !== 'foot' && game.current && <PerfOverlay game={game.current} />}
      {bench && bench.manual && (
        <div className="bench-card" role="status" aria-live="polite">
          <b>Checking graphics on this device</b>
          <span>{bench.label ? `Trying ${bench.label}` : 'Starting'} · about 5 s</span>
          <i className="bench-bar" aria-hidden="true"><i style={{ width: `${Math.round(((bench.i + 0.5) / bench.n) * 100)}%` }} /></i>
          <button type="button" className="btn" onClick={skipBench}>Skip</button>
        </div>
      )}
      {/* At a venue lot, Park replaces the pedals with Get out and Drive on. */}
      {playing && venueUi.prompt && !venueUi.parked && (
        <StreetPrompt key={venueUi.prompt} id={venueUi.prompt} kind="park" sub="Park at" label={venueUi.prompt} onPress={() => game.current?.arriveVenue()} />
      )}
      {/* Anaheim's streets: the exit ahead on the freeway, or the way back to an entrance (tap to route) */}
      {playing && streetUi && !venueUi.prompt && !venueUi.parked && (
        <StreetPrompt key={streetUi.id} {...streetUi} seen={promptSeen} onPress={() => { promptAt.current = performance.now(); game.current?.takeStreetPrompt(); }} />
      )}
      {playing && venueUi.parked && (
        <div className="venue-park" role="group" aria-label={`Parked at ${venueUi.parked}`}>
          <p className="venue-note">{venueUi.note}</p>
          {game.current && <VenueMembership game={game.current} venue={game.current.venue()?.id ?? ''} onChange={() => rerender((n) => n + 1)} />}
          <button type="button" className="btn primary getout" ref={getOutRef} onClick={() => void game.current?.getOut()}>Get out</button>
          <button type="button" className="btn driveon" onClick={() => void game.current?.drive()}>Drive on</button>
        </div>
      )}
      {playing && !venueUi.parked && (coarse || settings.showTouch) && game.current && (
        <Touch onHint={(t) => toast(t, 'info', 'result', 3000)} input={game.current.input} manual={manualOn} onShift={(d) => game.current?.pushAction(d > 0 ? 'shiftUp' : 'shiftDown')} />
      )}

      {/* Pursuit's intro: the lights at the screen's edges, and the whole screen a skip target while a shot is up (the
          game ends it on any key, tap or click); a retry's flash lets the taps through to the controls */}
      {playing && introUi !== 'off' && (
        <div className={'pintro ' + introUi} data-pintro={introUi} aria-hidden={introUi === 'flash'}>
          <i className="pintro-l" /><i className="pintro-r" />
          {introUi !== 'flash' && <span className="pintro-skip">{coarse ? 'Tap to skip' : 'Press any key to skip'}</span>}
        </div>
      )}
      {error && <div className="overlay center"><div className="panel narrow"><Brand /><p>{error}</p></div></div>}
      {directTitle && !error && <VenueTitle taproom={START_VENUE === 'lot57'}
        progress={linkDriving ? 0.08 + (HANDOFF - 0.08) * (loadProgress ?? 0) : 0.08 * (1 - Math.exp(-linkTime / 3))}
        text={linkDriving ? 'Parking out front…' : linkTime < 2.5 ? 'Finding South Claudina Way…' : 'Waking up Anaheim…'} />}

      {inMenu && (
        <div className="overlay menu themed nx" id="nx" {...(panel === 'store' || panel === 'homes' || panel === 'map' ? { inert: '' } : {})} data-panel={panel ?? 'home'} data-scrolled={scrolled ? 1 : 0}>
          <header className="mp-bar">
            <Brand hero />
            {/* (owner, 2026-12-01, the garage on an iPhone: the bar names the screen; styles.css shows it on a phone only) */}
            <div className="nx-top">
              {/* (owner, 2026-12-29) "in the main menu, it should display how much cash you have"; a tap shows what it buys */}
              {game.current && <button type="button" className="mp-cash" onClick={() => setPanel('homes')} aria-label={`${Math.floor(game.current.profile.p.credits).toLocaleString('en-US')} cash. See the homes it buys`}><i aria-hidden="true" /><b data-menu-cash>{Math.floor(game.current.profile.p.credits).toLocaleString('en-US')}</b></button>}
              <button type="button" className="mp-ic" aria-label="Settings" aria-current={panel === 'settings' ? 'page' : undefined} onClick={() => (panel === 'settings' ? closeSheet() : setPanel('settings'))}><NxIco name="sliders" /></button>
              {/* the profile button is the character (owner, 2026-12-07 "a new character display icon on the main menu";
                  2026-12-09 the new style puts it top right, and it pops in): the portrait, Tyrone by default; a tap opens
                  the character picker */}
              <button type="button" className="mp-who" onClick={() => setPanel('cast')} aria-current={panel === 'cast' ? 'page' : undefined} aria-label={`Character: ${castNow ? castNow.name : 'none chosen'}. Choose a character`}>
                <span className="mp-who-face" aria-hidden="true">{castNow ? <img src={PORTRAITS[castNow.id]} alt="" width={44} height={44} /> : <Ico name="driver" />}</span>
                <span className="mp-who-text"><small>Character</small><b>{castNow ? castNow.name : 'Choose'}</b></span>
              </button>
            </div>
          </header>
          <div className={'sheet ' + (pv ? 'sub' : 'home')}>
            <div className="sheet-main">
              <div className="sheet-scroll" ref={sheetScroll} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}>
                <div className={'sheet-body' + (entering ? ' enter' : '')} key={view} ref={sheetBody} tabIndex={-1}
                  onAnimationEnd={(e) => { if (e.target === e.currentTarget) setEntering(false); }}>
                  {pv ? <>
                    {panel !== 'settings' && !wardrobeRoute && trail.length > 0 && (panel === 'start' && exitRoad
                      ? <button type="button" className="back" aria-label="Back to Start" onClick={() => { setScrolled(false); leaveExits(); }}><Chevron left />Start</button>
                      : <button type="button" className="back" aria-label={`Back to ${backWord}`} onClick={() => { setScrolled(false); closeSheet(); }}><Chevron left />{backWord}</button>)}
                    <div className={'panel in-sheet ' + pv.cls}>{pv.body}</div>
                  </> : home}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === 'paused' && gfx === 'ok' && !panel && (() => {
        // The pause screen, in the Midnight / Velocity design of the menu and Settings (owner, 2026-11-22: "make sure the new
        // menu looks like this too when we're playing"): the run line, RESUME as the one big action, MAP, STORE and SETTINGS as
        // tiles, then RESTART and END DRIVE (in every mode it ends the run and shows the end card, whose Main menu goes on to
        // the menu). The Phone and the Radio tiles went (the owner, 5:30 PM): the story's messages are in PROFILE on
        // the menu, and the radio stays on the drive's radio button, the B key and Settings > Sound. Settings opened from here
        // is the menu's own component (SettingsPanel), over this paused drive.
        return (
          <div className="overlay center themed pause-ov">
            {game.current && <PhotoMode game={game.current} />}
            <div className="panel narrow paused" role="dialog" aria-labelledby="pause-title">
              <div className="panel-head"><OcLockup size="md" /><p className="eyebrow">{game.current?.tagState() ? 'Cops & Robbers' : tile === 'free' ? 'Free Drive' : DIFFICULTY[tile].label}</p></div>
              <h2 id="pause-title">Paused</h2>
              {/* what left the driving HUD: the time the sky shows, the temperature and where it comes from, the handling
                  chips, the run's numbers */}
              <div className="pause-info">
                {lastHud.current && <p className="pause-clock">{`${lastHud.current.clock} · ${lastHud.current.tempF}° · ${lastHud.current.tempNote}`}</p>}
                <p className="pause-chips">{chips.join(' · ')}</p>
                {lastHud.current && <p className="pause-run">{runLine(lastHud.current)}</p>}
              </div>
              <button className="btn primary pause-resume" ref={resumeRef} onClick={resume}>Resume</button>
              <div className="pause-tiles" role="group" aria-label="While you drive">
                <button type="button" className="btn ptile" aria-label="World map" onClick={() => setPanel('map')}><Ico name="map" /><span>Map</span></button>
                <button type="button" className="btn ptile" onClick={() => setPanel('store')}><Ico name="store" /><span>Store</span></button>
                <button type="button" className="btn ptile" onClick={() => setPanel('settings')}><Ico name="settings" /><span>Settings</span></button>
              </div>
              <div className="pause-more" role="group" aria-label="More">
                <button type="button" className="btn slim" onClick={() => TEST_RIDE && game.current?.testRide ? rideLoop() : game.current?.tagState() ? startTagHere() : drive(tile, clubTrip.current, game.current?.activity?.phase==='complete' ? undefined : game.current?.activity?.route.id)}>Restart</button>
                {/* END DRIVE ends the run through the game's own ending in every mode, so the end card shows and its score is filed;
                    the card's Main menu goes on to the menu */}
                <button type="button" className="btn slim" onClick={() => game.current?.endDrive()}>End drive</button>
              </div>
              {/* on an Anaheim street in Free Drive: a round of Cops & Robbers from right here (no loading, the drive goes on) */}
              {!COPS_SOON && mode === 'free' && game.current?.tagHere && !game.current.tagState() &&
                <button type="button" className="btn slim pause-tag" data-tag-here onClick={startTagHere}>Cops &amp; Robbers here</button>}
            </div>
          </div>
        );
      })()}

      {screen === 'over' && result && (
        <div className="overlay center">
          <div className={'panel narrow result' + (chase ? ' pursuit-result' : '')}>
            <div className="panel-head"><OcLockup size="md" /><p className="eyebrow">{result.bests?.diff ? (result.bests.diff === 'medium' ? 'Pursuit' : `Pursuit · ${DIFFICULTY[result.bests.diff].label}`) : MODES[result.mode].label}</p></div>
            <h2>{IOS_APP && result.adContinued ? `${result.reason} · continued with an ad` : result.reason}</h2>
            {result.streetGoal ? <>
              <div className="big">{feet(Math.min(result.streetGoal, result.distance)).toLocaleString('en-US')}<small>of {feet(result.streetGoal).toLocaleString('en-US')} ft</small></div>
              <p className="muted">Anaheim · Unranked · {result.road}</p>
            </> : <>
            {chase && (
              <dl className="chase-highlights" aria-label="Pursuit highlights">
                <div className="chase-time"><dt>Escaped</dt><dd>{chase.elapsed} <span>at Heat {chase.heat}</span></dd></div>
                <div><dt>Peak combo</dt><dd>×{chase.combo}</dd></div>
                <div><dt>Tails lost</dt><dd>{chase.evaded}</dd></div>
                <div><dt>Run goals</dt><dd>{chase.goals}/3
                  <span className="chase-ticks" aria-hidden="true">{[1, 2, 3].map(n => <i key={n} className={n <= chase.goals ? 'done' : ''} />)}</span>
                </dd></div>
                <div className="chase-target" id="pursuit-next">
                  <dt>{chase.complete ? 'Stretch goal' : 'Next target'}</dt><dd>{chase.target}</dd>
                </div>
              </dl>
            )}
            {/* The board's value, rank and gap stay above the points and the full stats. */}
            {result.bests && !ridden && <BestsCard rb={result.bests} car={result.car} onShare={(line) => void copyText(line, null).then((ok) => toast(ok ? 'Copied. Paste it to share' : 'Could not copy', ok ? 'good' : 'info', 'result'))} />}
            <div className="big">{result.score.toLocaleString()}<small>points</small></div>
            {ridden ? <p className="muted" id="test-ride">Loop ride · nothing is saved</p> : result.newBest ? <p className="good">New personal best</p> : <p className="muted">Best {result.best.toLocaleString()}</p>}
            </>}
            <dl className="stats">
              <div><dt>Distance</dt><dd>{(result.distance / 1609.344).toFixed(2)} mi</dd></div>
              <div><dt>Top speed</dt><dd>{Math.round(result.top * 2.236936)} mph</dd></div>
              {result.mode === 'free' && result.bestClean !== undefined && <div><dt>Longest clean drive</dt><dd>{(Math.floor(result.bestClean * 100) / 100).toFixed(2)} mi</dd></div>}
              {result.mode === 'survival' && <>
                {!!result.streetGoal && result.pursuit && <div><dt>Time</dt><dd>{Math.floor(result.pursuit.time / 60)}:{String(Math.floor(result.pursuit.time % 60)).padStart(2, '0')} at Heat {result.pursuit.heat}</dd></div>}
                {!result.streetGoal && <>
                  <div><dt>Near misses</dt><dd>{result.nearMisses}</dd></div>
                  <div><dt>Clean passes</dt><dd>{result.overtakes}</dd></div>
                </>}
                <div><dt>Collisions</dt><dd>{result.collisions}</dd></div>
              </>}
            </dl>
            {result.found && (
              <ul className="jobs-done" aria-label="Found on the road">
                <li><b>Found on the road</b><span>{[result.found.gems && `+${result.found.gems} Ultra Gem${result.found.gems === 1 ? '' : 's'}`, result.found.cash && `+${result.found.cash.toLocaleString()} cash`].filter(Boolean).join(' · ')}</span></li>
              </ul>
            )}
            {result.jobs && result.jobs.length > 0 && (
              <ul className="jobs-done" aria-label="Jobs done">
                {result.jobs.map((j) => <li key={j.from + j.job}><b>Job done for {j.from}</b><span>{j.job} · +{j.credits.toLocaleString()} cash</span></li>)}
              </ul>
            )}
            {!ridden && <RunProgressLine result={result} />}
            {!result.streetGoal && !ridden && <Board runs={result.board.runs} mode={result.mode} highlight={result.board.rank} />}
            <div className="row">
              <button className="btn primary" aria-describedby={chase ? 'pursuit-next' : undefined} onClick={() => ridden ? rideLoop() : drive(result.bests?.diff ?? 'free')}>{ridden ? 'Ride again' : 'Drive again'}</button>
              {!result.streetGoal && !ridden && <button className="btn" onClick={() => void shareRunCard(result, raceAlias()).then((r) => toast({ shared: 'Shared', saved: 'Run card saved', declined: 'Not saved', failed: 'Could not save the card' }[r], r === 'failed' ? 'bad' : r === 'declined' ? 'info' : 'good', 'result'))}>Share run</button>}
              <button className="btn" onClick={toMenu}>Main menu</button>
            </div>
          </div>
        </div>
      )}

      {/* away from the main menu (pause, results) a panel is a card of its own over the paused drive */}
      {!inMenu && pv && <div className="overlay center themed"><div className={'panel ' + pv.cls}>{pv.body}</div></div>}
      {panel === 'store' && game.current && <Store key={storeSeq} game={game.current} onClose={closeSheet} back={backWord} onUltra={() => setUltraOpen(true)} onGarage={(l) => { land(l); setPanel('garage'); }} />}
      {inMenu && !loadingOn && panel !== 'settings' && panel !== 'map' && <TabBar panel={panel} tab={tabOnTrail(panel, trail.map((s) => s.page), storeTab === 'rewards')} onTab={openTab} fresh={unreadN > 0} />}
      {ultraOpen && game.current && <UltraSheet game={game.current} from={screen === 'menu' ? 'menu' : tile === 'free' ? 'free' : 'pursuit'} onWant={wantUltra} onDrive={ultraDrive} onClose={() => setUltraOpen(false)} />}
      {ultraEnd && playing && <UltraEnd onNo={() => setUltraEnd(false)} onSee={() => { setUltraEnd(false); game.current?.setPaused(true); setUltraOpen(true); }} />}
      {/* the World Map fills the screen over the menu or the paused drive (WorldMap.tsx) */}
      {panel === 'map' && game.current && (
        <WorldMap game={game.current} driving={screen !== 'menu'} navTarget={navTarget} focusHome={mapHome} back={backWord} onClose={closeSheet}
          onNavigate={(l) => navigate(l)}
          onGoTo={() => { setMapHome(undefined); setPanel('nav'); }}
          onStartFreeway={(l) => { update({ start: l, exit: '', ...(l.startsWith('Anaheim: ') ? { tile: 'free' as const } : {}) }); setPanel(null); }}
          onStartExit={(k) => { update({ exit: k }); setMapHome(undefined); setPanel(null); }} />
      )}

      {panel === 'homes' && game.current && (
        <Homes game={game.current} back={backWord} onClose={closeSheet}
          onStart={(k) => { update({ exit: k }); setPanel(null); }}
          onMap={(h) => { setMapHome(h.id); setPanel('map'); }} />
      )}

      {/* last, so it lies over the menu while it fades into it; it lets taps through as it goes */}
      {(loadingOn || loadShown) && !directTitle && !error && (
        toVV ? <div className={'overlay loading-screen vv' + (loadingOn ? '' : ' leaving')} aria-hidden={loadingOn ? undefined : true}><VenueTitle taproom={false} progress={loadProgress ?? 0} text={loadingText} /><div className="loadbar" hidden /></div> :
        <LoadingScreen leaving={!loadingOn}
          // (the last steps: loading fills the bar to 85 %, the first visit's graphics check to 95 % (no Skip, owner
          // 2026-12-06: "let the graphics fully render before the user can play"), the menu's car pictures the rest)
          // (owner, 2026-12-06: "just say loading": the last steps read Loading, not what they are doing)
          text={(benchBoot && bench) || (stillsBoot && screen === 'menu' && !busy && !benchBoot) ? 'Loading' : loadingText}
          progress={benchBoot && bench ? 0.85 + 0.1 * Math.min(1, (bench.i + 0.5) / Math.max(1, bench.n))
            : stillsBoot && screen === 'menu' && !busy && !benchBoot ? 0.95 + 0.05 * (stillsBoot.total ? stillsBoot.ready / stillsBoot.total : 0)
            : !benchBoot && !stillsBoot ? loadProgress : loadProgress === null ? null : loadProgress * 0.85}
          tuning={benchBoot && !!bench} />
      )}
      {bootShown && gfx === 'ok' && <div className="overlay center"><div className="panel narrow" role="alertdialog" aria-label="Started on Retro Low"><h2>Started on Retro Low</h2><p>{bootShown}</p><button className="btn primary" onClick={() => setBootShown('')}>OK</button></div></div>}
      {/* the one notice (toasts, hints, results): over the menu and the drive, under a lost-context card */}
      <Notices queue={notices} place={inMenu ? 'menu' : 'drive'} quiet={playing} />
      {/* (over everything, the pause screen and a "Preparing Ultra" sheet too: a loss mid-switch must be seen) */}
{/* (a walk has its own page and context: this waits until the player is back at the car) */}
      {gfx !== 'ok' && screen !== 'foot' && (
        <div className="overlay center gfx-ov"><div className="panel narrow" role="alertdialog" aria-label="Graphics reset">
          <h2>Graphics reset</h2>
          <p>{gfx === 'back' ? 'The 3D picture is back.' : gfx === 'stuck' ? 'The 3D picture did not come back. Reload to carry on: your progress is saved.' : 'The phone or browser dropped the 3D picture. Bringing it back…'}</p>
          {gfxNote && <p>{gfxNote}</p>}
          {gfx === 'back' && <button className="btn primary" onClick={() => { setPanel(null); setUltraOpen(false); game.current?.resumeGraphics(); }}>{screen === 'playing' || screen === 'paused' ? 'Resume' : 'OK'}</button>}
          {gfx === 'stuck' && <button className="btn primary" onClick={() => location.reload()}>Reload the game</button>}
        </div></div>
      )}
    </div>
  );
}

// The Minimal HUD's clock (U1): while `active`, returns true once IDLE_MS pass without a tap, a mouse or pen move, a key
// or a pad button, and false again on the next one. Driving doesn't count (the pedals, the steering rail, the driving
// keys, the pad's triggers), or a driver would never see the road clear. A keyboard user on a control of the bar keeps
// it up, and any wake re-arms the clock.
function useIdle(active: boolean, padAt: () => number) {
  const [idle, setIdle] = useState(false);
  const padRef = useRef(padAt);
  padRef.current = padAt;
  useEffect(() => {
    setIdle(false);
    if (!active) return;
    let timer = 0, pad = padRef.current();
    const sleep = () => {
      const a = document.activeElement;
      if (a instanceof HTMLElement && a.closest('.tbar, .corner, .hud-ability') && a.matches(':focus-visible')) { arm(); return; }
      setIdle(true);
    };
    const arm = () => { clearTimeout(timer); timer = window.setTimeout(sleep, IDLE_MS); };
    const wake = () => { setIdle(false); arm(); };
    const onMove = (e: PointerEvent) => { if (e.pointerType !== 'touch') wake(); };
    const onDown = (e: PointerEvent) => { if (!(e.target instanceof Element && e.target.closest('.touch'))) wake(); };
    const onKey = (e: KeyboardEvent) => { if (!DRIVING_KEYS.has(e.code)) wake(); };
    const poll = window.setInterval(() => { const t = padRef.current(); if (t !== pad) { pad = t; wake(); } }, 250);
    addEventListener('pointermove', onMove, true);
    addEventListener('pointerdown', onDown, true);
    addEventListener('keydown', onKey, true);
    arm();
    return () => {
      clearTimeout(timer); clearInterval(poll);
      removeEventListener('pointermove', onMove, true);
      removeEventListener('pointerdown', onDown, true);
      removeEventListener('keydown', onKey, true);
    };
  }, [active]);
  return active && idle;
}

// the next (or previous) visible HUD control after the focused one: the icons, the map, the street prompt, the ability
function focusHudControl(step: 1 | -1) {
  const els = [...document.querySelectorAll<HTMLElement>('.tbar .tbtn, .corner, .venue-prompt, .hud-ability, .activity-guide button:not(:disabled), .activity-actions button')].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden');
  if (!els.length) return;
  const i = els.indexOf(document.activeElement as HTMLElement);
  els[(i < 0 ? (step > 0 ? 0 : els.length - 1) : (i + step + els.length) % els.length)].focus({ focusVisible: true } as FocusOptions);
}

// the HUD's layout for this window: a phone upright or on its side, or a desktop (a narrow window with a mouse takes the
// upright phone's); it follows a resize or a turn of the phone
function hudLayout(): HudLayout {
  if (typeof matchMedia !== 'function') return 'desk';
  const w = innerWidth, h = innerHeight;
  if (matchMedia('(pointer: coarse)').matches) return w < h ? 'pp' : 'pl';
  return w <= 560 ? 'pp' : 'desk';
}
// whether the view is shorter than SHORT_PP (the Ultra map's size on an upright phone follows it)
function useShortView(): boolean {
  const [v, setV] = useState(() => typeof innerHeight === 'number' && innerHeight < SHORT_PP);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const f = () => { setV(innerHeight < SHORT_PP); clearTimeout(t); t = setTimeout(() => setV(innerHeight < SHORT_PP), 350); };
    const vv = typeof visualViewport === 'object' ? visualViewport : null;
    addEventListener('resize', f); vv?.addEventListener('resize', f);
    return () => { removeEventListener('resize', f); vv?.removeEventListener('resize', f); clearTimeout(t); };
  }, []);
  return v;
}
function useHudLayout(): HudLayout {
  const [l, setL] = useState<HudLayout>(hudLayout);
  useEffect(() => {
    // iOS fires orientationchange (and sometimes resize) before the new size is laid out: look again a frame and a
    // moment later, and on the visual viewport's own resize
    let t = 0, later: ReturnType<typeof setTimeout> | undefined;
    const f = () => {
      setL(hudLayout());
      cancelAnimationFrame(t); t = requestAnimationFrame(() => setL(hudLayout()));
      clearTimeout(later); later = setTimeout(() => setL(hudLayout()), 350);   // one pending look, not one per event
    };
    const vv = typeof visualViewport === 'object' ? visualViewport : null;
    addEventListener('resize', f); addEventListener('orientationchange', f); vv?.addEventListener('resize', f);
    return () => { removeEventListener('resize', f); removeEventListener('orientationchange', f); vv?.removeEventListener('resize', f); cancelAnimationFrame(t); clearTimeout(later); };
  }, []);
  return l;
}

// The part of the page the player can see. A host can show the game in a frame bigger than the window around it: in
// the claude.ai artifact viewer the owner's HUD ran off all four edges (2026-11-09: the directions card cut at the top
// and left, the rail, the sky camera and the speed cut at the right, THRUST and the chips at the bottom), at window sizes
// where the page itself fits them. env(safe-area-inset-*) knows nothing of a host's frame. An IntersectionObserver on
// the full-page .app does: with no root it reports the part of .app inside the top-level window and every frame and
// clip between, in this page's coordinates. What is cut off becomes --vis-* insets, which the HUD's safe areas take
// (styles.css --sa-*). Capped at 30% a side, and only read while most of the page is in view (a frame scrolled away
// or a hidden tab says nothing about the frame's crop). It looks again on a resize and every 2 s, since a crop that
// changes inside one threshold step reports nothing.
type Insets = { t: number; r: number; b: number; l: number };
function useVisibleInsets(el: React.RefObject<HTMLElement>): Insets {
  const [ins, setIns] = useState<Insets>({ t: 0, r: 0, b: 0, l: 0 });
  useEffect(() => {
    const node = el.current;
    if (!node || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      if (!e.isIntersecting || e.intersectionRatio < 0.4) return;
      const b = e.boundingClientRect, v = e.intersectionRect;
      const cut = (x: number, size: number) => { const c = Math.min(Math.max(0, x), size * 0.3); return c < 1 ? 0 : Math.ceil(c); };
      const n = { t: cut(v.top - b.top, b.height), r: cut(b.right - v.right, b.width), b: cut(b.bottom - v.bottom, b.height), l: cut(v.left - b.left, b.width) };
      setIns((o) => (o.t === n.t && o.r === n.r && o.b === n.b && o.l === n.l ? o : n));
    }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) });
    io.observe(node);
    const again = () => { io.unobserve(node); io.observe(node); };
    addEventListener('resize', again);
    const iv = setInterval(again, 2000);
    return () => { io.disconnect(); removeEventListener('resize', again); clearInterval(iv); };
  }, [el]);
  return ins;
}

// the run's numbers for the pause screen (the phone's plate shows two of them; here they all are)
function runLine(h: HudData): string {
  const mi = (m: number) => (m / 1609.344).toFixed(2) + ' mi';
  if (h.mode === 'survival') return `${h.score.toLocaleString()} points · ${h.streak.toFixed(1)} s over 100 · ${h.nearMisses} near misses`;
  return `${mi(h.distance)} · Top ${h.top} mph` + (h.errand ? ` · Errand ${Math.floor(Math.ceil(h.errand.left) / 60)}:${String(Math.ceil(h.errand.left) % 60).padStart(2, '0')} left` : '');
}

// a route shield: blue for Interstates, white spade for state routes, then the direction
function Shield({ label }: { label: string }) {
  const m = /^(I|CA)-(\d+)\s*(\w+)?/.exec(label);
  if (!m) return <b>{label}</b>;
  return <span className="shield-row"><span className={'shield ' + (m[1] === 'I' ? 'i' : 'ca')}>{m[2]}</span>{m[3] && <b>{m[3]}</b>}</span>;
}

// a list row's chevron (or the back button's), drawn as a hairline
function Chevron({ left = false }: { left?: boolean }) {
  return <i className="chev" aria-hidden="true"><svg viewBox="0 0 8 14" width="8" height="14"><path d={left ? 'M7 1L1 7l6 6' : 'M1 1l6 6-6 6'} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg></i>;
}

function Board({ runs, mode, highlight, title = true }: { runs: { score: number; distance: number; top: number; streak: number; when: number; road: string; tune?: string; car?: string; model?: string; wrap?: string }[]; mode: Mode; highlight: number; title?: boolean }) {
  return (
    <div className="board">
      {title && <p className="eyebrow">Local leaderboard · this device only</p>}
      {runs.length === 0 ? <p className="muted">{title ? 'No runs yet.' : `No ${MODES[mode].label} runs yet. Your first one goes here.`}</p> : (
        <ol>{runs.slice(0, 5).map((r, i) => (
          <li key={r.when + ':' + i} className={i + 1 === highlight ? 'me' : ''}>
            {!title && <i className="board-rank" aria-hidden="true">{i + 1}</i>}
            <b>{r.score.toLocaleString()}</b>
            <span>{r.top} mph{mode === 'survival' ? ` · ${r.streak.toFixed(1)} s streak` : ''}{r.tune === 'Unleashed' ? <em className="board-tune" data-tune="unleashed"> · {r.car ?? 'OC Hypercar'} Unleashed</em> : ''}<small className="sc-run">{runLabel(r)}</small></span>
            <time>{new Date(r.when).toLocaleDateString()}</time>
          </li>
        ))}</ol>
      )}
    </div>
  );
}

// The cars, on the menu's front page (owner, 2026-12-06: "make navigation menu just as seamless as possible, a new user
// should be able to open and know where the option to play is and choose car immediately"): every car in a row, the one
// you drive lit; a tap on one you have drives it at once (the car behind the menu changes with it), a locked one opens
// the garage, where its card says what opens it. The garage keeps the rest (paints, wheels, the car's numbers).
function MenuCars({ game, paints, onPick, onLocked }: { game: Game; paints: Settings['paints']; onPick: () => void; onLocked: (id: string) => void }) {
  const book = game.profile, owner = game.ownerMode, p = book.p;
  const cars = IOS_APP ? garageCars(owner, p.vehicles).filter((c) => owner || appCar(c, p.vehicles)) : garageCars(owner, p.vehicles), at = 0;
  cars.sort((a, b) => Number(b.id === game.carId) - Number(a.id === game.carId));   // the car you drive stands first (the owner's picked Home, 2026-12-21)
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { strip.current?.scrollTo({ left: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); }, [game.carId]);
  type Shown = (typeof cars)[number]; const dark = (c: Shown) => isMystery(c, owner || p.vehicles.includes(c.id));      // (the hypercar as a "???": the last of the three, owner, 2026-12-29)
  const one = (c: Shown, i: number) => {
    const owned = owner || p.vehicles.includes(c.id), on = game.carId === c.id;
    const miles = (CAR_MILES as Record<string, number>)[c.id];
    const tl = GEMS_ON && c.id === TEMPESTA.car ? tempestaLine() : null;
    const myst = isMystery(c, owned);
    const lock = owned ? null : myst ? 'Locked' : c.founder ? "Founders' Road" : c.pack ? 'Pack' : tl ? tl.short : miles ? `${miles} mi` : 'Locked';
    // (an Ultra wrap is on every car you drive: here it shows on the one you drive, so that one picture is made for it, not a row of them)
    // (the OC Halo goes by its own name; the car it drives as is on its card in the garage)
    const halo = game.bodyOn(c.id) === HALO.item, name = halo ? bodyName(HALO.item) : myst ? MYSTERY_NAME : c.name;
    const worn = on ? wornLook(c.id) : equippedPaint(c.id), paint = paintForEdition(c, paints, game.hypercarEdition), hex = halo ? bodyRow(HALO.item)!.paint.hex : worn?.hex ?? paint;
    return (
      <button key={c.id} type="button" role="radio" aria-checked={on} data-car={c.id} className={'mp-car' + (on ? ' on' : '') + (owned ? '' : ' locked')}
        aria-label={owned ? name : myst ? 'Mystery car: locked. Opens the garage' : `${c.name}: locked, ${tl ? tl.text : lock}. Opens the garage`}
        onClick={() => {
          if (!owned) { onLocked(c.id); return; }
          if (on) return;
          if (owner) game.chooseOwnerCar(c.id); else book.choose(c.id);
          game.applyCarChoice(); onPick();
        }}>
        <i className="sw" aria-hidden="true" style={{ background: myst ? '#000' : chipCss(hex) }} />
        <b>{name}{on && <svg className="mp-car-check" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>}</b>
        {lock && <small aria-hidden="true"><Ico name="lock" />{lock}</small>}
        {/* (the owner's menu mockup, 2026-12-06: each card pictures its car) its picture, sharp from the first frame; a
            repainted car's own is made behind the loading screen (App: stillsBoot), the ones by the car you drive first */}
        <span className="mp-car-img" aria-hidden="true">{myst ? <MysteryCar fire /> : <CarPicture game={game} look={{ car: c.id, paint, look: worn, fit: true }} near={Math.abs(i - Math.max(0, at))} />}</span>
      </button>
    );
  };
  return (
    <div className="mp-cars" ref={strip} role="radiogroup" aria-label="Your car" onScroll={() => game.holdStills()}>
      {cars.filter((c) => !dark(c)).map(one)}
      {/* (owner, 2026-12-29) the OC Vespera and the OC Halo: only their headlights in the dark, until they can be had */}
      {!GEMS_ON && ([[VESPERA, 'vespera'], [HALO.item, 'halo']] as const).filter(([id]) => !ownsUltra(id) && (id !== HALO.item || HALO.on)).map(([id, of]) => (
        <button key={id} type="button" role="radio" aria-checked={false} data-car={id} className="mp-car locked" aria-label="Mystery car: locked. Opens the garage" onClick={() => onLocked(id)}>
          <i className="sw" aria-hidden="true" style={{ background: '#000' }} /><b>{MYSTERY_NAME}</b><small aria-hidden="true"><Ico name="lock" />Locked</small>
          <span className="mp-car-img" aria-hidden="true"><MysteryCar of={of} /></span>
        </button>))}
      {cars.filter(dark).map(one)}
    </div>
  );
}
// your profile: who you are, how far you've come, what you've driven
function ProfilePanel({ game, onJob, onGoals, onClub, onShowcase }: { game: Game; onShowcase: () => void; onClub: (trip: ClubDrive) => void; onJob: (j: Job) => void; onGoals: () => void }) {
  const book = game.profile;
  const [, bump] = useState(0);
  const [tab, setTab] = useState<'profile' | 'messages' | 'club'>('profile');
  const p = book.p, level = levelOf(p.xp), lo = xpFor(level), hi = xpFor(level + 1);
  const routes = new Set(p.freeways.map((f) => f.replace(/\s+(North|South|East|West)$/, '')));
  const av = AVATARS[p.avatar];
  const hours = p.timeDriven / 3600;
  return <>
    <CloudAccount/>
    <div className="who">
      <span className="avatar" style={{ background: av.bg, color: av.fg }} aria-hidden="true">{(p.username || 'D').slice(0, 1).toUpperCase()}</span>
      <div className="who-main">
        <label className="sr" htmlFor="pname">Name</label>
        <input id="pname" className="name" maxLength={20} defaultValue={p.username} onBlur={(e) => { book.rename(e.target.value); bump((n) => n + 1); }} />
        <p>Level {level} · {Math.floor(p.credits).toLocaleString()} cash</p>
      </div>
    </div>
    <div className="xp" role="progressbar" aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={Math.floor(p.xp)} aria-label={`Level ${level} progress`}>
      <i style={{ width: `${Math.min(100, ((p.xp - lo) / Math.max(1, hi - lo)) * 100).toFixed(1)}%` }} />
    </div>
    <p className="fine">{Math.floor(p.xp).toLocaleString()} XP · {Math.max(0, Math.ceil(hi - p.xp)).toLocaleString()} to level {level + 1}. Cash is earned by driving and only spent in the game.</p>
    <div className="swatches" role="group" aria-label="Avatar colour">
      {AVATARS.map((a, i) => <button key={i} aria-pressed={i === p.avatar} style={{ background: a.bg }} onClick={() => { book.setAvatar(i); bump((n) => n + 1); }} aria-label={`Colour ${i + 1}`} />)}
    </div>
    {/* the Phone's story messages and contacts, moved here when the phone left the pause screen (owner, 2026-11-22) */}
    {(() => { const fresh = unreadCount(book, level); return (
      <div className="seg club-tabs" role="group" aria-label="Profile, messages and club" data-n={3} style={{ '--n': 3 } as CSSProperties}>
        <button type="button" aria-pressed={tab === 'profile'} onClick={() => setTab('profile')}>Profile</button>
        <button type="button" aria-pressed={tab === 'messages'} onClick={() => setTab('messages')}>Messages{fresh > 0 && <em className="msg-badge" aria-label={`${fresh} unread`}>{fresh}</em>}</button>
        <button type="button" className="club-tab" aria-pressed={tab === 'club'} onClick={() => setTab('club')}>Club</button>
      </div>); })()}
    {tab === 'club' ? <Club game={game} drive={onClub} /> : tab === 'messages' ? <Messages book={book} level={level} onJob={onJob} /> : <>
    <div className="row"><button type="button" className="btn sc-launch" onClick={onShowcase}>Showcase</button></div>
    {game.progress.badges().length > 0 && <p className="fine" data-badges>Venue badges: {game.progress.badges().join(' · ')}</p>}
    {GEMS_ON && <ProfileMedal/>}
    <p className="fine" data-miles-line>{game.progress.s.miles.toFixed(1)} active miles · {Math.floor(game.progress.s.points)} Road Points. Saved on this device.</p>
    <div className="row"><button type="button" className="btn" data-goals onClick={onGoals}>Goals and passport</button></div>
    <dl className="stats">
      <div><dt>Time driven</dt><dd>{hours >= 1 ? hours.toFixed(1) + ' h' : Math.round(p.timeDriven / 60) + ' min'}</dd></div>
      <div><dt>Distance</dt><dd>{(p.distance / 1609.344).toFixed(1)} mi</dd></div>
      <div><dt>Top speed</dt><dd>{Math.round(p.topSpeed * 2.236936)} mph</dd></div>
      <div><dt>Best streak</dt><dd>{p.bestStreak.toFixed(1)} s</dd></div>
      <div><dt>Near misses</dt><dd>{p.nearMisses}</dd></div>
      <div><dt>Clean passes</dt><dd>{p.cleanPasses}</dd></div>
      <div><dt>Interchanges</dt><dd>{p.interchanges}</dd></div>
      <div><dt>Runs</dt><dd>{p.runs}</dd></div>
      <div><dt>Cars</dt><dd>{p.vehicles.length}</dd></div>
    </dl>
    <p className="eyebrow">Freeways driven · {routes.size} of 10</p>
    <div className="routes">{ROUTES_ALL.map((r) => <span key={r} className={routes.has(r) ? 'on' : ''}><Shield label={r} /></span>)}</div>
    <p className="eyebrow">Achievements · {p.achievements.length} of {ACHIEVEMENTS.length}</p>
    <ul className="ach">{ACHIEVEMENTS.map((a) => <li key={a.id} className={p.achievements.includes(a.id) ? 'got' : ''}><b>{a.name}</b><span>{a.how}</span></li>)}</ul>
    <p className="fine">Saved on this device only.</p>
    </>}
  </>;
}

// the game's name as the page heading: the OC sunset wordmark, ULTRA beside it, TOP SPEED under (Mark.tsx); on the
// menu (hero) the chrome gets its sunset sheen. A screen reader hears "OC Ultra Top Speed".
function Brand({ hero = false }: { hero?: boolean }) {
  return <div className={'brand' + (hero ? ' hero' : '')}><OcLockup heading /></div>;
}
