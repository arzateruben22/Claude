// Menus, settings, pause and results around the game, plus the HUD, the corner map and the touch controls.
// Phone first: big targets, one column, no keyboard needed anywhere.
//
// The main menu is one persistent glass sheet (owner, 2026-10-16: "more seamless, a finer luxury feel"): the sheet,
// the wordmark and the Drive dock stay put, and only what the sheet shows changes, the old content fading out where it
// stood while the new fades in. Opened from the pause screen, the same panels show as a card over the paused drive.

import { CloudAccount } from '../ultra/Account';
import { VenueTitle, HANDOFF } from './VenueTitle';
import { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo, lazy, Suspense } from 'react';
import { Atelier } from '../ultra/CollectionStage';
import { AURORA,isAppearance,type Design } from '../ultra/atelier';
import { watchUltraPreview as watchStudio } from '../ultra/bridge';
import { returnToRewards as leaveStudio } from '../ultra/returnRoute';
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
import './pursuitResult.css';
import { PhotoMode } from './PhotoMode';
import { ActivityChooser, ActivityHUD, type ActivityHandle } from './Activities';
import { STREET_CHASES } from '../game/anaheim/StreetChase';
import { Club, type ClubDrive } from './Club';
import { raceAlias } from '../game/clubProfile';
import { formatReport, copyText } from './feedback';
import { Settings, DEFAULT_CHARACTER, loadSettings, saveSettings, isFirstRun, loadBench, presetFor, ownerFromHash, ownerTestBuild, ownerAllowed, QUALITY, MODES, STARTS, CITY_STARTS, Mode, PROFILES, profileOf, DIFFICULTY, FREE_DRIVE_ONLINE, graphicsOf, graphicsPatch, retroOn } from '../game/settings';
import type { Tile, Difficulty } from '../game/settings';
import { bestOf, driftBest } from '../game/bests';
import { board } from '../game/records';
import { AVATARS, ACHIEVEMENTS, ROUTES_ALL, levelOf, xpFor, PROFILE_VERSION } from '../game/profile';
import { SKINS } from '../game/drivers';
import { watchUltraPreview } from '../ultra/bridge';
import { returnToRewards } from '../ultra/returnRoute';
import { isOutfit, type Outfit } from '../ultra/wardrobe/outfits';
import { CastPicker, PORTRAITS } from './CastPicker';
import { playableCharacter, packOffer, packTestOffered, packCarOwned } from '../game/castPack';
import { isPackId } from '../onfoot/cast';
import { carById, figures, garageCars, blurbFor, PAINTS, paintForEdition, cosmeticId, WHEELS, wheelFor } from '../game/cars';
import { CAR_MILES } from '../game/progress';
import { HypercarProgress, CarGate, ProgressStrip, RunProgressLine, VenueMembership, TempestaGate, tempestaLine } from './progress';
import { TEMPESTA } from '../ultra/rules';
import { rememberReward } from '../ultra/returnRoute';
import { GLACIER_SILVER, FOUNDER_ICE, FOUNDER_LIMIT, founderSerial, plaqueNumber } from '../game/founder';
import { FounderCrest } from './FounderCrest';
import { HUD, HudHandle } from './HUD';
import { Touch } from './Touch';
import { Store } from './Store';
import { SHOW_COMING_SOON, IOS_APP } from '../platform';
// the app build's garage (src/platform.ts): a pack's car shows only when it is yours or on sale, not as a locked
// coming-soon entry (App Review rejects placeholders); SHOW_COMING_SOON puts it back
const appCar = (c: { id: string; pack?: string | null }, owned: string[]) => SHOW_COMING_SOON || !c.pack || owned.includes(c.id) || packOffer().onSale;
import { Seg } from './controls';
import { SettingsPanel } from './Settings';
import { Showcase } from '../ultra/ShowcasePanel';
import { cardToken, runLabel } from '../ultra/showcase';
import { BestsRecords, BestsCard, fmtScore } from './BestsCard';
import { storeReturnPending } from '../store/payments';
import { equippedPaint, equipPaint } from '../store/locker';
import { has } from '../store/entitlements';
import { HYPERCAR_WAYS } from '../store/hypercar';
import { FoundersCollection } from './Founders';
import type { StageLook } from '../game/Game';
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
import { NoticeQueue, type Prio, type Tone } from './notices';
import { Messages, unreadCount } from './Messages';
import { RadialMenu, RadialPick } from './RadialMenu';
import { DeviceTest, beginDeviceTest, prepareDeviceTest } from './DeviceTest';
import { PerfOverlay } from './PerfOverlay';
import type { ReactElement } from 'react';
import { BAR_NAME } from '../onfoot/venues/sportsbar/brand';
import { LOT57_NAME } from '../game/venue-names';

type Screen = 'loading' | 'menu' | 'playing' | 'paused' | 'over' | 'foot';   // foot: walking a venue (its own page is up)
type Panel = null | 'showcase' | 'settings' | 'start' | 'activities' | 'nav' | 'board' | 'profile' | 'cast' | 'garage' | 'feedback' | 'store' | 'map' | 'homes' | 'goals';

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// the owner's test build turns owner mode on at every load (settings.ts ownerTestBuild); the Settings row and the garage say so
const TEST_BUILD = ownerTestBuild();
// Proximity chat (test), step 1: its own lazy chunk with src/net/, loaded only when owner mode and Settings > Testing >
// "Proximity chat (test)" are on and a Free Drive runs (off: no chunk run, no channel opened)
const ProximityChat = lazy(() => import('./ProximityChat'));
// the iPhone app's ads (src/ads/, PROJECT_OC_ADS.md): their own lazy chunk and React root beside this App; a web build has
// neither (a module-level statement here rather than in main.tsx: main.tsx's own dynamic import reordered the web build's modules)
if (IOS_APP) void import('../ads/mount').then((m) => m.mountAds());
// the line under the hero: what the score is (Free Drive has no clock)
const FASTEST = 'The heat rises every 30 s: more units, faster, quicker to ram. Near misses score. Your Fastest Minute is your best 60 s average speed.';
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
// the header's settings gear (the refs draw a toothed gear; Ico's settings mark is a sun-like cog, kept for the rest)
function Gear() {
  return (
    <svg className="ico gear" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.3 2.8h3.4l.5 2.4 1.7.7 2-1.4 2.4 2.4-1.4 2 .7 1.7 2.4.5v3.4l-2.4.5-.7 1.7 1.4 2-2.4 2.4-2-1.4-1.7.7-.5 2.4h-3.4l-.5-2.4-1.7-.7-2 1.4-2.4-2.4 1.4-2-.7-1.7-2.4-.5v-3.4l2.4-.5.7-1.7-1.4-2 2.4-2.4 2 1.4 1.7-.7z" />
      <circle cx="12" cy="12" r="3.2" />
    </svg>
  );
}
// room the economy lane (claude/economy) fills: the menu's Road Points widget and a garage card's unlock bar
export interface AppSlots { roadPoints?: ReactElement | null; carUnlock?: (carId: string) => ReactElement | null }
// `?perf` in the address: the performance overlay for this visit (not saved); `?bench=1` lets the first-run graphics
// check run in an automated browser too (it never runs on its own under automation: SwiftShader's frames say nothing
// about a real device)
const QUERY = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
const DEVICE_TEST = prepareDeviceTest();
const PERF_URL = QUERY.has('perf');
const BENCH_URL = QUERY.get('bench') === '1';
// straight to a venue's door at load: ?venue=stoppage (or lot57), or a build made with VITE_START_VENUE (Game.jumpToVenue)
declare const __START_VENUE__: string;
const START_VENUE = QUERY.get('venue') || (typeof __START_VENUE__ !== 'undefined' ? __START_VENUE__ : '');
const DIRECT_LINK = !DEVICE_TEST && (START_VENUE === 'stoppage' || START_VENUE === 'lot57');
const STILLS_MAX_MS = 6000;   // the loading screen waits at most this long for the menu's car pictures
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// our own venues in the Go to sheet (src/game/venues.ts; the World Map's Places tab lists them too)
const VENUE_LIST = [{ name: LOT57_NAME, blurb: 'Taproom and yard · Orangewood Ave, Anaheim' }, { name: BAR_NAME, blurb: 'Sports bar & cantina · South Claudina Way' }];
const ROUTES = ['I-5', 'I-405', 'CA-55', 'CA-57', 'CA-22', 'CA-91', 'CA-73', 'CA-133', 'CA-241', 'CA-261'];
const LEAVE_MS = 380;      // the loading screen's fade into the menu (styles.css: .loading-screen.leaving)
const GHOST_MS = 260;      // how long the outgoing content of the sheet lingers while it fades (styles.css: sheet-out)
const IDLE_MS = 4000;      // the Minimal HUD tucks the top bar and the road map away after this long without input (the sky camera stays)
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
const keepAfterDrive = (n: { prio: Prio }) => n.prio === 'result' || n.prio === 'reward';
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
  const lastHud = useRef<HudData | null>(null);                        // the latest readouts, for the pause screen
  const mapRef = useRef<HTMLCanvasElement>(null);
  // Where the player is, told by the game (Game.stage) and by nothing else: until 2026-12-22 this file also guessed it, and
  // "Resume" on the menu put the driving controls over the menu's self-driving car. 'loading' until the game is ready.
  const [screen, setScreen] = useState<Screen>('loading');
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
  const [panel, setPanelState] = useState<Panel>(() => (storeReturnPending() ? 'store' : null));   // back from Stripe or a sign-in link
  const [mapHome, setMapHome] = useState<string | undefined>(undefined);   // the World Map opened from Lifestyle, on a home
  const [busy, setBusy] = useState(true);
  const [loadingText, setLoadingText] = useState('Starting the engine');
  // the loading bar's share done (0..1) while the game measures its work (the build, the warm-up); null: it runs on its own
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  // the crash-loop breaker (render/budget.ts): a phone whose last page died on High or Ultra (no event; the viewer
  // reloaded it) starts on Retro Low, saved, and is told why once the menu is up
  const [bootShown, setBootShown] = useState('');
  // `saved` is what the player chose, and what is kept; `settings`, everywhere below, is what may be drawn: the same, with
  // Ultra as Retro Low for somebody who doesn't own it (store/ultra.ts graphicsFor). So a purchase applies at once
  const [saved, setSettings] = useState<Settings>(() => {
    const s = loadSettings(), risk = takeGpuRisk(), wasTry = !!risk && tryUsed() && !tryResult() && !ultraAllowed();
    if (risk) noteCrash();                                        // (remembered: this device isn't offered the add-on)
    if (risk && !ultraAllowed()) {
      if (!wasTry) return s;
      bootNote.current = 'Your free Ultra try ran this phone short of graphics memory, so it ends here and the game is on Retro Low. Nothing was charged.';
      const next = { ...s, ...graphicsPatch('retro') }; saveSettings(next); return next;
    }
    if (!risk || !(s.quality === 'high' || s.quality === 'ultra')) return s;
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
  const tile: Tile = settings.tile;
  // Pursuit's starting heat the last time it was picked (the Pursuit tile goes back to it)
  const lastHeat = useRef<Difficulty>('medium');
  // (one Pursuit, the owner 2026-12-01: a save that picked Easy or Extreme opens on it)
  useEffect(() => { if (tile === 'easy' || tile === 'extreme') update({ tile: 'medium' }); }, [tile]);
  const mode: Mode = tile === 'free' ? 'free' : 'survival';
  const [result, setResult] = useState<Result | null>(null);
  const chase = pursuitResult(result);
  // every pop-up notice goes through one queue: one on screen at a time, by priority (notices.ts, Notices.tsx)
  const notices = useMemo(() => new NoticeQueue(), []);
  const [hudOn, setHudOn] = useState(true);
  // Pursuit's intro (game/pursuitIntro.ts): which part is up; the HUD and the controls wait under it
  const [introUi, setIntroUi] = useState<'full' | 'still' | 'flash' | 'hud' | 'off'>('off');
  const [gfx, setGfx] = useState<Graphics3D>('ok');                   // the 3D context (Game.context3D): the "Graphics reset" card
  const [gfxNote, setGfxNote] = useState('');                         // what the game did about a loss (a step down)
  const [error, setError] = useState('');
  const [boardMode, setBoardMode] = useState<Mode>('survival');
  const [moreOpen, setMoreOpen] = useState(false);                    // the menu's overflow: the screens that are not on the front page
  const [navTarget, setNavTarget] = useState<string | null>(null);
  const [exitRoad, setExitRoadState] = useState<string | null>(null);    // the Start panel: which carriageway's exits are listed
  const [radioOpen, setRadioOpen] = useState(false);                  // the radio card beside the controls while driving
  // Auto-drive (Game.setAutoDrive): offered with a route in Free Drive, and whether it drives; from the HUD's readouts,
  // set only when one of them changes
  const [autoDrive, setAutoDrive] = useState({ offer: false, on: false });
  // manual gearbox hold in force (Game.holdManual): the touch paddles show only then; a tap on the HUD's gear starts one
  const [manualOn, setManualOn] = useState(false);
  // the venues (Game.arriveVenue, getOut, drive): on a venue's ramp, its name for the prompt; parked there, its name
  const [venueUi, setVenueUi] = useState({ prompt: '', parked: '', note: '' });
  const [streetUi, setStreetUi] = useState<{ kind: string; label: string; sub: string } | null>(null);
  const getOutRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);                   // the pause screen's Resume: the keyboard lands on it
  const [navFrom, setNavFrom] = useState<Panel>(null);
  // the garage and Bests cover the whole menu on a phone: the scene behind isn't drawn meanwhile (Game.setCovered)
  const wideMenu = useMedia(WIDE_GARAGE);
  useEffect(() => { game.current?.setCovered(screen === 'menu' && !wideMenu && (panel === 'garage' || panel === 'board')); }, [screen, panel, wideMenu]);                 // the Go to card opened from the World Map goes Back to it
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

  // the sheet: its scroll area, the content in it, and the layer the outgoing content fades out on
  const sheetMain = useRef<HTMLDivElement>(null), sheetScroll = useRef<HTMLDivElement>(null), sheetBody = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null);
  const ghostTimer = useRef(0), switched = useRef(false);
  const panelNow = useRef<Panel>(null), roadNow = useRef<string | null>(null);
  panelNow.current = panel; roadNow.current = exitRoad;
  // every change of what the sheet shows goes through here, so it cross-fades (outside the menu there is no sheet and
  // this is a plain state change)
  // (the menu's own screen fills the overlay while a screen opened from it sits in the sheet's column: a switch between
  // the two changes the sheet's shape, so the outgoing copy would land in the wrong place and only the new content fades in)
  const fade = useCallback((reshape = false) => {
    switched.current = true;
    if (reshape) { if (sheetBody.current && !reducedMotion()) setEntering(true); return; }
    if (crossFade(sheetMain.current, sheetBody.current, ghost.current, ghostTimer)) setEntering(true);
  }, []);
  const setPanel = useCallback((p: Panel) => {
    const previous=panelNow.current;
    if(p===null&&previous==='garage'&&returnAfterPreview())p='store';
    // Any other destination than the preview (garage or fitting), its way back to the Store, or the menu between them
    // drops a pending Rewards return: left through a dock link, a later garage close must not jump to the Store
    // (review 2026-12-16).
    else if(p!==null&&p!=='garage'&&p!=='cast'&&p!=='store')forgetReward();
    if(p!==previous){
      // A fitting or garage preview has one transition. Avoid flashing
      // the underlying menu or replaying its entrance on the return trip.
      const preview=(v:Panel)=>v==='garage'||v==='cast';
      if((preview(p)&&previous==='store')||(preview(previous)&&p==='store'))switched.current=true;
      else fade(!inSheet(p)||!inSheet(previous));
      panelNow.current=p;
    }
    setPanelState(p);
  }, [fade]);
  const setExitRoad = useCallback((r: string | null) => { if (r !== roadNow.current) { fade(); roadNow.current = r; } setExitRoadState(r); }, [fade]);
  const [wardrobeFrom, setWardrobeFrom] = useState<{panel:Panel; item:Outfit} | null>(null);
  useEffect(() => watchUltraPreview(item => {
    if (!isOutfit(item)) return;
    setWardrobeFrom({panel:panelNow.current, item});
    setPanel('cast');
  }),[setPanel]);
  useEffect(() => { if (panel !== 'cast') setWardrobeFrom(null); },[panel]);
  // A preview is a detour. Equip, Cancel, Back and Escape all restore the
  // same Rewards tab, item and scroll position if it supplied the outfit.
  const wardrobeRoute = panel === 'cast' ? wardrobeFrom : null;
  const closeSheet = () => {
    if (wardrobeRoute) setPanel(returnToRewards() ? 'store' : wardrobeRoute.panel);
    else setPanel(null);
  };

  // (kind: good / bad / info; the priority follows from it unless given: notices.ts prioOf)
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
        hud: (h) => { lastHud.current = h; hud.current?.set(h); activityHud.current?.update(g.activity ?? g.nearbyActivity); setManualOn((m) => (m === !h.auto ? m : !h.auto)); setAutoDrive((a) => (a.offer === h.autoOffer && a.on === h.autoOn ? a : { offer: h.autoOffer, on: h.autoOn }));
          if (game.current?.inAnaheim && !h.dest) setNavTarget(null);
          setStreetUi((v) => { const n = h.streetPrompt; return (!v && !n) || (v && n && v.kind === n.kind && v.label === n.label && v.sub === n.sub) ? v : n; });
          setVenueUi((v) => (v.prompt === h.venuePrompt && v.parked === h.parked && v.note === h.parkedNote ? v : { prompt: h.venuePrompt, parked: h.parked, note: h.parkedNote })); },
        toast: (text, kind, prio) => toast(text, kind, prio),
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
      if (DEVICE_TEST) {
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
  // (the Go to card remembers the World Map only while it is up: Esc, a pick or the HUD's Go to start afresh)
  useEffect(() => { if (panel !== 'nav') setNavFrom(null); }, [panel]);
  // owner mode from an open page's address: #owner on, #owner=0 off (settings.ts reads it at load)
  useEffect(() => {
    const h = () => { const o = ownerFromHash(); if (o !== null) update({ owner: o }); };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadingOn = (screen === 'loading' || busy || benchBoot || !!stillsBoot) && !error;
  // the menu's car pictures: once the menu is up (under the loading screen) and the graphics check is done, wait for every
  // card's still (ShowroomStill marks its canvas data-ready) or STILLS_MAX_MS, whichever comes first
  useEffect(() => {
    if (!stillsBoot || benchBoot || screen !== 'menu' || busy || error) return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const cv = [...document.querySelectorAll<HTMLCanvasElement>('.mp-car .car-still')], ready = cv.filter((c) => c.dataset.ready === '1').length;
      if ((cv.length > 0 && ready === cv.length) || performance.now() - t0 > STILLS_MAX_MS) { window.clearInterval(id); setStillsBoot(null); return; }
      setStillsBoot((s) => (s && (s.ready !== ready || s.total !== cv.length) ? { ready, total: cv.length } : s));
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

  const inMenu = screen === 'menu' && !directTitle && !busy && !error;
  // in a drive the queue rations rewards and tips (notices.ts quiet)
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
    if (r.inconclusive) { toast(`Graphics check: frames sat at ${r.cap ?? 30} fps in every round, so the check couldn't tell (the display may cap them). Your settings stay`, 'info'); return; }
    const what = `${QUALITY[r.quality].label}${r.scale < 1 ? ` at ${Math.round(r.scale * 100)}% resolution` : ''}${r.target === 30 ? ', a steady 30 fps' : ''}`;
    if (manual && graphicsOf(r) === 'ultra' && !ultraAllowed()) { setGate((n) => n + 1); toast(`Graphics check: this device holds ${what} \u00b7 Ultra is an add-on, in Settings under Graphics`, 'info'); return; }
    if (manual) { update({ ...graphicsPatch(graphicsOf(r)), qualityChosen: false }); toast(`Graphics check: ${what}`, 'info'); return; }
    const now = settingsRef.current, cur = presetFor(now).label;
    toast(`Graphics check: this device holds ${what}. ${now.qualityChosen ? 'Your own choice stays' : `${cur} stays; Settings > Graphics has the rest`}`, 'info');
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
    if (sheetScroll.current) sheetScroll.current.scrollTop = 0;
    const a = document.activeElement;
    if (!a || a === document.body) sheetBody.current?.focus({ preventScroll: true });
  }, [view]);
  useEffect(() => () => clearTimeout(ghostTimer.current), []);

  // the overflow closes on a tap anywhere else
  useEffect(() => {
    if (!moreOpen) return;
    const f = (e: PointerEvent) => { if (!(e.target instanceof Element && e.target.closest('.mp-more-wrap'))) setMoreOpen(false); };
    addEventListener('pointerdown', f, true);
    return () => removeEventListener('pointerdown', f, true);
  }, [moreOpen]);

  useEffect(()=>{
    const off=watchStudio(id=>{
      if(game.current && isAppearance(id)){
        studioRequest.set(game.current,id);
        setPanel('garage');
      }
    });
    const crewClosed=()=>{if(leaveStudio())setPanel('store');};
    window.addEventListener('ocu:crew-closed',crewClosed);
    return ()=>{off();window.removeEventListener('ocu:crew-closed',crewClosed);};
  },[setPanel]);
  // Restart and Drive again repeat the trip without overwriting the player's saved start or exit.
  const clubTrip = useRef<ClubDrive>();
  const drive = (t: Tile = tile, club: ClubDrive | undefined = clubTrip.current, activity?: string) => {
    if (t !== 'free') stopTry();                                    // the free Ultra try is for Free Drive; what is left is kept
    setUltraEnd(false);
    if (activity) club = undefined;
    clubTrip.current = club;
    setMoreOpen(false); if (t !== settingsRef.current.tile) update({ tile: t }); setPanel(null); setResult(null); setNavTarget(null);
    if (club || activity) game.current?.setErrand(null);
    void game.current?.start(t === 'free' ? 'free' : 'survival', club?.start ?? settings.start, t === 'free' ? null : t, { intro: true, explicitStart: !!club || !!activity, ghost: club?.ghost, activity });
    if (activity) return;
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
  const startActivity = (id: string) => drive('free', undefined, id);
  const resume = () => { setPanel(null); game.current?.setPaused(false); };
  const openFeedback = () => { if (game.current) setReport(formatReport(game.current.report())); setPanel('feedback'); };
  const toMenu = () => { stopTry(); setUltraEnd(false); notices.clear(keepAfterDrive); clubTrip.current = undefined; setPanel(null); setResult(null); game.current?.quitToMenu(); };
  // the sheet about Ultra (UltraSheet.tsx). Opening it from Ultra's side of Settings > Graphics is the player choosing Ultra:
  // that is saved, so owning it applies at once
  const wantUltra = () => { if (graphicsOf(settingsRef.current) !== 'ultra') update(graphicsPatch('ultra')); };
  const ultraDrive = () => { setUltraOpen(false); if (screen === 'menu') drive('free', undefined); else resume(); };
  useEffect(() => { notices.hold(panel === 'store' || ultraOpen); }, [notices, panel, ultraOpen]);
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
      if (e.code === 'Escape' && ultraOpen) { if (!document.querySelector('.store-sheet')) setUltraOpen(false); e.stopImmediatePropagation(); return; }
      if (e.code==='Escape' && panel==='store') {
        const up=document.querySelector<HTMLButtonElement>('[data-ultra-back]');
        if(up){up.click();e.stopImmediatePropagation();return;}
      }
      if (e.code === 'Escape' && moreOpen) { setMoreOpen(false); e.stopPropagation(); return; }
      if (e.code === 'Escape' && panel) { closeSheet(); e.stopPropagation(); }
      // Enter drives from the menu, unless it is pressing a focused control (that control gets it)
      const t = e.target as HTMLElement | null;
      if (e.code === 'Enter' && screen === 'menu' && !panel && !(t && t.closest?.('button, a, input, textarea, select, [role="radio"]'))) drive();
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
  const [prefersLight, setPrefersLight] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia('(prefers-color-scheme: light)'), f = () => setPrefersLight(q.matches);
    f(); q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, []);
  const theme: 'light' | 'dark' = settings.theme === 'auto' ? (prefersLight ? 'light' : 'dark') : settings.theme;
  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.dataset.themeMode = settings.theme; }, [theme, settings.theme]);
  // the menu's live scene follows it: a night freeway behind Midnight, a day one behind Velocity (Game.setMenuTime)
  useEffect(() => { game.current?.setMenuTime(theme === 'dark' ? 'night' : 'day', screen === 'loading'); }, [theme, screen]);

  // the panels: what each shows, and how wide it is when it is a card over the pause screen
  const panelView = (): { cls: string; body: ReactNode } | null => {
    switch (panel) {
      case 'activities': return game.current ? {
        cls: 'wide', body: <ActivityChooser game={game.current} onStart={startActivity} onBack={() => setPanel('start')} />,
      } : null;
      case 'start': return {
        cls: 'wide', body: exitRoad ? <>
          <h2><Shield label={exitRoad} /></h2>
          <p className="fine">Pick your exit. You start 450 m before its sign, in the second lane, from the signs in the map data.</p>
          <div className="grid exits">
            {(game.current?.exitsFor(exitRoad) ?? []).map((e) => (
              <button key={e.key} className={'gcell' + (settings.exit === e.key ? ' on' : '')} onClick={() => { update({ exit: e.key }); setExitRoad(null); setPanel(null); }}>
                <b>{e.text}</b><span>{e.mi.toFixed(1)} mi along · exit {e.side === 'R' ? 'right' : 'left'}</span>
              </button>
            ))}
          </div>
          <div className="row"><button className="btn" onClick={() => setExitRoad(null)}>Back</button></div>
        </> : <>
          <h2>Start on</h2>
          {mode === 'free' && <button type="button" className="activity-link" onClick={() => setPanel('activities')}>
            <Ico name="focus" /><span><b>Anaheim activities</b><small>Timed runs · Delivery · Photo spots</small></span><Ico name="go" />
          </button>}
          {mode === 'survival' && <>
            <h3>Anaheim · Unranked</h3>
            <p className="fine">Stay ahead of one patrol. Your car helps brake at lights and the bust meter clears while you wait.</p>
            <div className="grid">
              {STREET_CHASES.map(r => (
                <button key={r.label} className="gcell" data-chase={r.name} onClick={() => drive(tile, { start: r.label })}>
                  <b>{r.name}</b><span>Start chase · {(r.metres / 1000).toFixed(1)} km</span>
                </button>
              ))}
            </div>
            <h3>Freeways</h3>
          </>}
          <div className="grid">
            {starts.map((s) => (
              <button key={s.label} className={'gcell' + (!settings.exit && s.label === settings.start ? ' on' : '')} onClick={() => { update({ start: s.label, exit: '' }); setPanel(null); }}>
                <Shield label={s.label} /><span>{s.blurb}</span>
              </button>
            ))}
          </div>
          <h3>Or at your exit</h3>
          <div className="grid roads">
            {ROUTES.flatMap((r) => (game.current?.mainsLabels ?? []).filter((l) => l.startsWith(r + ' ')).map((l) => (
              <button key={l} className={'gcell' + (settings.exit.startsWith(l + ' @') ? ' on' : '')} onClick={() => setExitRoad(l)}><Shield label={l} /></button>
            )))}
          </div>
          <div className="row"><button className="btn" onClick={() => setPanel(null)}>Back</button></div>
        </>,
      };
      case 'nav': return {
        cls: 'wide', body: <>
          <h2>Go to</h2>
          {game.current?.inAnaheim
            ? <p className="fine">Follow the map and turn arrows to a green entrance or a venue. Tap Park when you arrive. Auto-drive is available on the freeway. If no street route connects, Go to starts you on a freeway entrance instead.</p>
            : <p className="fine">Follow the blue chevrons to your exit. Take the wheel on Anaheim streets, follow the map into the lot and tap Park.</p>}
          <h3>Places</h3>
          {/* The same destination stays selected from the freeway to its parking aisle. */}
          <div className="grid places">
            {VENUE_LIST.map((v) => (
              <button key={v.name} className={'gcell place' + (navTarget === v.name ? ' on' : '')} onClick={() => navigate(v.name)}><b>{v.name}</b><span>{v.blurb}</span></button>
            ))}
          </div>
          <h3>Freeways</h3>
          <div className="grid nav">
            {ROUTES.flatMap((r) => (game.current?.mainsLabels ?? []).filter((l) => l.startsWith(r + ' ')).map((l) => (
              <button key={l} className={'gcell' + (navTarget === l ? ' on' : '')} onClick={() => navigate(l)}><Shield label={l} /></button>
            )))}
          </div>
          <div className="row">
            {navTarget && <button className="btn" onClick={() => navigate(null)}>Clear route</button>}
            <button className="btn" onClick={() => { setPanel(navFrom); setNavFrom(null); }}>Back</button>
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
            <button className="btn" onClick={() => setPanel(null)}>Back</button>
          </div>
        </>,
      };
      case 'profile': return game.current ? { cls: 'profile', body: <ProfilePanel game={game.current} onShowcase={() => { setVisitor(''); setPanel('showcase'); }} onClub={(trip) => drive('free', trip)} onClose={() => setPanel(null)} onGoals={() => setPanel('goals')} onJob={(j) => {
        // a story job: set the tile (and the freeway) up on the menu, ready to Start run
        if (j.kind === 'drive' || j.kind === 'errand') update({ start: j.road, exit: '', tile: 'free' });
        else update({ tile: j.kind === 'survival' ? 'medium' : 'free' });
        game.current?.setErrand(j.kind === 'errand' ? j : null);   // an errand rides on the next Free Drive
        setPanel(null);
      }} /> } : null;
      case 'cast': return { cls: 'wide cast', body: <CastPicker settings={settings} update={update} preview={wardrobeFrom?.item} onClose={closeSheet} /> };
      case 'garage': return game.current ? { cls: 'profile garage', body: <GaragePanel game={game.current} settings={settings} update={update} ui={slots} onClose={() => setPanel(null)} onPick={() => rerender((n) => n + 1)} onCharacter={() => setPanel('cast')} onStore={() => setPanel('store')} /> } : null;
      case 'goals': return game.current ? { cls: 'profile', body: <><h2>Goals and passport</h2><ProgressStrip game={game.current} /><div className="row"><button className="btn primary" onClick={() => setPanel(null)}>Done</button></div></> } : null;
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
          <p className="fine bests-foot">Saved on this device · online boards aren't built yet</p>
          <div className="row"><button className="btn primary" onClick={() => setPanel(null)}>Done</button></div>
        </>,
      };
      case 'showcase': return game.current ? { cls: 'profile', body: <Showcase game={game.current} settings={settings} token={visitor} back={() => setPanel(visitor ? null : 'profile')} /> } : null;
      case 'settings': return {
        cls: 'wide settings', body: <SettingsPanel game={game.current} settings={settings} update={update} sec={setSec} setSec={setSetSec} onDone={() => setPanel(null)} onFeedback={openFeedback}
          inMenu={screen === 'menu'} benching={!!bench} runBench={() => void runBench(true)} coarse={coarse} testBuild={TEST_BUILD}
          onUltra={() => { wantUltra(); if (!tryRunning()) setUltraOpen(true); }} onRetro={() => { stopTry(); update(graphicsPatch('retro')); }} />,
      };
      default: return null;
    }
  };
  const pv = panelView();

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
    // the two modes (Free Drive, Pursuit at its last starting heat)
    const toFree = tile !== 'free';
    update({ tile: toFree ? 'free' : lastHeat.current });
    e.currentTarget.querySelectorAll<HTMLElement>(':scope > .mode-cell > [role="radio"]')[toFree ? 0 : 1]?.focus();
  };
  const unreadN = game.current ? unreadCount(game.current.profile, levelOf(game.current.profile.p.xp)) : 0;
  // The Race tab in the owner's style of 2026-12-09 (owner-refs/briefs/menu-style-2026-12-09.md, two refs): the route chip
  // under the bar (a drawn route marker, the start road; it opens the start picker), the chosen car's name very large over
  // the live scene (a tap opens the garage), the cars side by side with slashes between, the chosen one checked and
  // underlined, two slanted mode cards, one Offline | Online switch under them, and a brushed-metal START RUN or START
  // PURSUIT. The profile (the character) and the settings gear are in the bar. The lines that explain a run stay for
  // screen readers (and on a desktop, the line under the modes).
  const pursuitOn = tile !== 'free';
  const roadLabel = myExit ? exitRoadOf : start.label;
  const home = (
    <div className="mp-home" data-tile={pursuitOn ? 'pursuit' : 'free'}>
      <button type="button" className="mp-loc" onClick={() => { setExitRoadState(null); roadNow.current = null; setPanel('start'); }} aria-label={`Start on ${myExit ? exitRoadOf + ' ' + myExit.text : start.label}. Change`}>
        <RouteShield road={roadLabel} /><span><b>{roadLabel}</b><small>{myExit ? `${myExit.text} exit` : start.blurb}</small></span><em aria-hidden="true">›</em>
      </button>
      <div className="mp-hero">
        {/* the chosen car's name, large; it is the way to the garage (paints, wheels, the car's numbers) */}
        <h2 className="mp-h"><button type="button" className="mp-carline" onClick={() => setPanel('garage')} aria-label={`Garage: ${car.name}, paints and wheels`}><b>{car.name}</b></button></h2>
        <p className="mp-brief" id="run-brief">{TILE_BRIEF[tile]}</p>
      </div>
      {game.current && <section className="mp-carpick" aria-labelledby="mp-cars-h">
        <p className="mp-label" id="mp-cars-h">Choose your car</p>
        <MenuCars game={game.current} paints={settings.paints} onPick={() => rerender((n) => n + 1)} onLocked={() => setPanel('garage')} />
      </section>}
      <section className="mp-modes" aria-labelledby="mp-modes-h">
        <p className="mp-label" id="mp-modes-h">Choose your mode</p>
        <div className="modes two" role="radiogroup" aria-label="Mode" onKeyDown={tileKeys}>
          {(['free', 'pursuit'] as const).map((t, i) => {
            const on = t === 'free' ? tile === 'free' : tile !== 'free';
            return (
            <div key={t} className={'mode-cell has-pic' + (on ? ' on' : '') + (t === 'free' ? ' free' : ' pursuit')} data-tile={t}>
              {/* the card's picture (decoration; the label says what it is): night Anaheim from the game itself */}
              <span className="mode-pic" aria-hidden="true"><img alt="" width={840} height={350} decoding="async"
                src={t === 'free' ? bannerFree : bannerPursuit} /></span>
              <button type="button" className="mode" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} aria-describedby={t === 'free' ? 'run-brief' : 'mode-line'}
                onClick={() => update({ tile: t === 'free' ? 'free' : lastHeat.current })}>
                {t === 'free' ? <TileIcon id="free" /> : <BadgeIcon />}
                <span className="mode-text"><i>{String(i + 1).padStart(2, '0')}</i><b>{t === 'free' ? 'Free Drive' : 'Pursuit'}</b>
                  <span>{t === 'free' ? `Best drift ${dbest > 0 ? dbest.toLocaleString('en-US') : '—'}` : 'Escape the cops'}</span></span>
                {on && <svg className="mode-check" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>}
              </button>
              {/* (one Pursuit, Temple Run style: no starting-heat picker; the owner, 2026-12-01) */}
              {t === 'pursuit' && <p className="heat-one">Heat climbs every 30 s</p>}
            </div>
            );
          })}
        </div>
        {/* the connection, one switch under both modes (owner, 2026-12-09). Offline is the game; Online is the live-servers
            work, not built in either mode, so it says so and cannot be picked (multiplayer is roadmap only) */}
        {/* (owner, 2026-12-21: off for Pursuit, a solo scored run; "Leave it on for the free drive", whose online is next) */}
        {!pursuitOn && <div className="mp-net">
          <div className="net" role="group" aria-label={`${pursuitOn ? 'Pursuit' : 'Free Drive'} connection`}>
            <button type="button" aria-pressed="true">Offline</button>
            {SHOW_COMING_SOON && <button type="button" className="soon" aria-pressed="false" aria-disabled="true" title={`${FREE_DRIVE_ONLINE.label}: ${FREE_DRIVE_ONLINE.note}`} onClick={() => toast(`Online ${pursuitOn ? 'Pursuit' : 'Free Drive'}: ${FREE_DRIVE_ONLINE.note}`)}>Online</button>}
            {SHOW_COMING_SOON && <small>Online: {FREE_DRIVE_ONLINE.note}</small>}
          </div>
        </div>}
        {/* Free Drive runs light traffic with no picker (owner, 2026-11-24); Pursuit says what its run is */}
        {pursuitOn && <div className="mp-brief mode-line" id="mode-line">{DIFFICULTY[tile as Difficulty].line}</div>}
      </section>
      <div className="mp-go">
        <button type="button" className={'btn primary go' + (pursuitOn ? ' pursuit' : '')} onClick={() => drive()}><span>{pursuitOn ? 'Start pursuit' : 'Start run'}</span></button>
        <div className="mp-side">
          <button type="button" className="mp-pb" onClick={openBoard} aria-label={`${tile === 'free' ? 'Best drift' : 'Personal best'} ${pb > 0 ? fmtScore(pbKind, pb) : 'none yet'}. Open Bests`}>
            <small>{tile === 'free' ? 'Best drift' : 'Personal best'}</small><b>{pb > 0 ? fmtScore(pbKind, pb) : '—'}</b>
          </button>
          {/* the economy lane's Road Points widget (progress.tsx HypercarProgress): a tap opens Goals and passport */}
          <div className="mp-slot" data-slot="road-points">{slots?.roadPoints ?? (game.current ? <HypercarProgress game={game.current} compact onOpen={() => setPanel('goals')} /> : null)}</div>
        </div>
      </div>
      {/* (owner, 2026-12-21: "get rid of the freeway text at the bottom ... from the home page") the map credit line that
          closed the home page is gone from here. The credit itself stays in the game, as the map data's licence (ODbL)
          requires: Settings > Credits (Settings.tsx Credits, in every build since), the World Map's header, the shared
          run card and both venue pages. */}
    </div>
  );
  // the top bar's overflow: every screen that is not on the front page
  const moreItems: { key: string; node: ReactNode }[] = [
    { key: 'profile', node: <button type="button" onClick={() => { setMoreOpen(false); setPanel('profile'); }}><Ico name="driver" />Profile{unreadN > 0 && <small className="new">{unreadN} new</small>}</button> },
    { key: 'map', node: <button type="button" onClick={() => { setMoreOpen(false); setPanel('map'); }}><Ico name="map" />World Map</button> },
    { key: 'homes', node: <button type="button" onClick={() => { setMoreOpen(false); setPanel('homes'); }}><Ico name="home" />Lifestyle</button> },
    // the economy's goals and venue passport (progress.tsx ProgressStrip), and the cast's character picker (CastPicker.tsx)
    { key: 'goals', node: <button type="button" data-goals onClick={() => { setMoreOpen(false); setPanel('goals'); }}><Ico name="career" />Goals</button> },
    { key: 'cast', node: <button type="button" className="cast-pick-btn" onClick={() => { setMoreOpen(false); setPanel('cast'); }}>{castNow ? <img className="ico-portrait" src={PORTRAITS[castNow.id]} alt="" width={22} height={28} /> : <Ico name="driver" />}Character<small>{castNow ? castNow.name : 'Choose'}</small></button> },
    { key: 'store', node: <button type="button" className="store-open" aria-label="Store" onClick={() => { setMoreOpen(false); setPanel('store'); }}><Ico name="store" /><span><small>Optional</small><b>Store</b><span>OC Hypercar · Founders package. The OC Hypercar, as a numbered Founder Edition or the regular car, and the Founders package: five finishes with matching calipers. Every freeway, every mode and every car you can earn stays free.</span></span></button> },
    { key: 'feedback', node: <button type="button" onClick={() => { setMoreOpen(false); openFeedback(); }}><Ico name="chat" />Feedback</button> },
    { key: 'loop', node: <a href="https://claude.ai/artifact/FDj9Q6S961SLYBg1hMaqd1" target="_blank" rel="noopener noreferrer"><Ico name="go" />Loop Lab<small>Coming soon · an arcade preview, separate from OC</small></a> },  ];
  if (!pursuitOn) moreItems.unshift({ key: 'activities', node:
    <button type="button" data-activities onClick={() => { setMoreOpen(false); setPanel('activities'); }}><Ico name="focus" />Anaheim activities</button> });
  // (the app build shows no coming-soon tiles: src/platform.ts SHOW_COMING_SOON; folded away in a web build)
  if (!SHOW_COMING_SOON) moreItems.pop();

  return (
    <div ref={appRef} className={'app' + (idle ? ' hud-idle' : '') + (settings.hudStyle === 'minimal' ? ' hud-min' : '')} data-hud={layout} data-intro={playing && introUi !== 'off' ? introUi : undefined} data-skin={retroOn(settings) ? 'retro' : 'ultra'}
      style={{ '--map': `${cornerPx}px`, '--vis-t': `${vis.t}px`, '--vis-r': `${vis.r}px`, '--vis-b': `${vis.b}px`, '--vis-l': `${vis.l}px` } as CSSProperties}>
      <div className="stage" ref={host} />
      <HUD ref={hud} showFps={settings.showFps} visible={playing && hudOn} chips={chips} onAbility={() => game.current?.useAbility()} onThrust={(on) => game.current?.input.setThrust('touch', on)}
        assists={null} onGear={() => game.current?.holdManual()} />
      {playing && mode === 'free' && !busy && gfx === 'ok' && !panel && game.current &&
        <ActivityHUD ref={activityHud} game={game.current} />}
      {/* the corner window: the road map is a round dial (the compass is its rim, HUD.tsx); the sky camera keeps its
          square frame and says it is a live view. Tap cycles map, sky camera, off. */}
      {playing && settings.corner !== 'off' && (
        <button type="button" className={'corner ' + settings.corner} style={{ width: cornerPx, height: cornerPx }} onClick={() => game.current?.cycleCorner()}
          aria-label={settings.corner === 'map' ? 'Road map. Tap for the sky camera.' : 'Sky camera. Tap to hide.'}>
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
          {settings.corner === 'off' && <button type="button" className="tbtn mapbtn" title="Map" onClick={() => game.current?.cycleCorner()}><Ico name="map" /><span className="tlabel">Map</span></button>}
          <button type="button" className={'tbtn goto' + (navTarget ? ' on' : '')} title="Go to" onClick={() => setPanel('nav')}><Ico name="nav" /><span className="tlabel">Go to</span></button>
          {/* with a route in Free Drive: Auto-drive drives it; steering or braking hands the car back (Game.setAutoDrive) */}
          {autoDrive.offer && (
            <button type="button" className={'tbtn auto' + (autoDrive.on ? ' on' : '')} aria-pressed={autoDrive.on} title="Auto-drive the route. Gas to go faster, steer or brake to take over."
              onClick={(e) => {
                const g = game.current; if (!g) return;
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
      {DEVICE_TEST && game.current?.deviceRun && <DeviceTest game={game.current} />}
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
        <button type="button" className="venue-prompt" onClick={() => game.current?.arriveVenue()} aria-label={`Park at ${venueUi.prompt}`}>
          <small>Park at</small><b>{venueUi.prompt}</b><i aria-hidden="true">›</i>
        </button>
      )}
      {/* Anaheim's streets: the exit ahead on the freeway, or the way back to an entrance (tap to route) */}
      {playing && streetUi && !venueUi.prompt && !venueUi.parked && (
        <button type="button" className={'venue-prompt street-prompt ' + streetUi.kind} onClick={() => game.current?.takeStreetPrompt()} aria-label={`${streetUi.sub}: ${streetUi.label}`}>
          <small>{streetUi.sub}</small><b>{streetUi.label}</b><i aria-hidden="true">›</i>
        </button>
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
        <Touch input={game.current.input} manual={manualOn} onShift={(d) => game.current?.pushAction(d > 0 ? 'shiftUp' : 'shiftDown')} />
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
        <div className="overlay menu themed" data-panel={panel ?? 'home'}>
          <header className="mp-bar">
            <Brand hero />
            {/* (owner, 2026-12-01, the garage on an iPhone: the bar names the screen; styles.css shows it on a phone only) */}
            {(panel === 'garage' || panel === 'board') && <span className="mp-title" aria-hidden="true">{panel === 'garage' ? 'Garage' : 'Bests'}</span>}
            <nav className="dock" aria-label="Main menu">
              <button type="button" className="mp-link" aria-current={panel === 'garage' ? 'page' : undefined} onClick={() => (panel === 'garage' ? setPanel(null) : setPanel('garage'))}>Garage</button>
              <button type="button" className="mp-link" aria-current={panel === 'board' ? 'page' : undefined} onClick={() => (panel === 'board' ? setPanel(null) : openBoard())}>Bests</button>
              <button type="button" className="mp-link" aria-current={panel === 'profile' ? 'page' : undefined} onClick={() => (panel === 'profile' ? setPanel(null) : setPanel('profile'))}>Profile</button>
              <i className="mp-sep" aria-hidden="true" />
              <div className="mp-more-wrap">
                <button type="button" className="mp-ic" aria-label="More" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
                </button>
                {moreOpen && <div className="mp-more" aria-label="More">{moreItems.map((m) => <div key={m.key}>{m.node}</div>)}</div>}
              </div>
              <button type="button" className="mp-ic" aria-label="Settings" aria-current={panel === 'settings' ? 'page' : undefined} onClick={() => (panel === 'settings' ? setPanel(null) : setPanel('settings'))}><Gear /></button>
              <i className="mp-sep mp-sep-who" aria-hidden="true" />
              {/* the profile button is the character (owner, 2026-12-07 "a new character display icon on the main menu";
                  2026-12-09 the new style puts it top right, and it pops in): the portrait, Tyrone by default; a tap opens
                  the character picker */}
              <button type="button" className="mp-who" onClick={() => setPanel('cast')} aria-current={panel === 'cast' ? 'page' : undefined} aria-label={`Character: ${castNow ? castNow.name : 'none chosen'}. Choose a character`}>
                <span className="mp-who-face" aria-hidden="true">{castNow ? <img src={PORTRAITS[castNow.id]} alt="" width={44} height={44} /> : <Ico name="driver" />}</span>
                <span className="mp-who-text"><small>Character</small><b>{castNow ? castNow.name : 'Choose'}</b></span>
              </button>
            </nav>
          </header>
          <div className={'sheet ' + (pv ? 'sub' : 'home')}>
            <div className="sheet-main" ref={sheetMain}>
              <div className="sheet-scroll" ref={sheetScroll}>
                <div className={'sheet-body' + (entering ? ' enter' : '')} key={view} ref={sheetBody} tabIndex={-1}
                  onAnimationEnd={(e) => { if (e.target === e.currentTarget) setEntering(false); }}>
                  {pv ? <>
                    {panel !== 'settings' && <button type="button" className="back" onClick={closeSheet}><Chevron left />{wardrobeRoute ? 'Back' : 'Menu'}</button>}
                    <div className={'panel in-sheet ' + pv.cls}>{pv.body}</div>
                  </> : home}
                </div>
              </div>
              <div className="sheet-ghost" ref={ghost} aria-hidden="true" />
            </div>
          </div>
          <nav className="mp-tabs" aria-label="Tabs">
            <button type="button" aria-current={!panel ? 'page' : undefined} onClick={() => setPanel(null)}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h14l-3 4.5 3 4.5H5" /></svg>Race</button>
            <button type="button" aria-current={panel === 'garage' ? 'page' : undefined} onClick={() => setPanel('garage')}><Ico name="garage" />Garage</button>
            <button type="button" aria-current={panel === 'board' ? 'page' : undefined} onClick={() => openBoard()}><Ico name="career" />Bests</button>
          </nav>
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
              <div className="panel-head"><OcLockup size="md" /><p className="eyebrow">{tile === 'free' ? 'Free Drive' : DIFFICULTY[tile].label}</p></div>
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
                <button type="button" className="btn slim" onClick={() => drive(tile, clubTrip.current, game.current?.activity?.phase==='complete' ? undefined : game.current?.activity?.route.id)}>Restart</button>
                {/* END DRIVE ends the run through the game's own ending in every mode, so the end card shows and its score is filed;
                    the card's Main menu goes on to the menu */}
                <button type="button" className="btn slim" onClick={() => game.current?.endDrive()}>End drive</button>
              </div>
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
              <div className="big">{Math.min(result.streetGoal, Math.floor(result.distance))}<small>of {result.streetGoal} m</small></div>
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
            {result.bests && <BestsCard rb={result.bests} car={result.car} onShare={(line) => void copyText(line, null).then((ok) => toast(ok ? 'Copied. Paste it to share' : 'Could not copy', ok ? 'good' : 'info', 'result'))} />}
            <div className="big">{result.score.toLocaleString()}<small>points</small></div>
            {result.newBest ? <p className="good">New personal best</p> : <p className="muted">Best {result.best.toLocaleString()}</p>}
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
            {result.jobs && result.jobs.length > 0 && (
              <ul className="jobs-done" aria-label="Jobs done">
                {result.jobs.map((j) => <li key={j.from + j.job}><b>Job done for {j.from}</b><span>{j.job} · +{j.credits.toLocaleString()} cash</span></li>)}
              </ul>
            )}
            <RunProgressLine result={result} />
            {!result.streetGoal && <Board runs={result.board.runs} mode={result.mode} highlight={result.board.rank} />}
            <div className="row">
              <button className="btn primary" aria-describedby={chase ? 'pursuit-next' : undefined} onClick={() => drive(result.bests?.diff ?? 'free')}>Drive again</button>
              {!result.streetGoal && <button className="btn" onClick={() => void shareRunCard(result, raceAlias()).then((r) => toast({ shared: 'Shared', saved: 'Run card saved', declined: 'Not saved', failed: 'Could not save the card' }[r], r === 'failed' ? 'bad' : r === 'declined' ? 'info' : 'good', 'result'))}>Share run</button>}
              <button className="btn" onClick={toMenu}>Main menu</button>
            </div>
          </div>
        </div>
      )}

      {/* away from the main menu (pause, results) a panel is a card of its own over the paused drive */}
      {!inMenu && pv && <div className="overlay center themed"><div className={'panel ' + pv.cls}>{pv.body}</div></div>}
      {panel === 'store' && game.current && <Store game={game.current} onClose={() => setPanel(null)} onUltra={() => setUltraOpen(true)} />}
      {ultraOpen && game.current && <UltraSheet game={game.current} from={screen === 'menu' ? 'menu' : tile === 'free' ? 'free' : 'pursuit'} onWant={wantUltra} onDrive={ultraDrive} onClose={() => setUltraOpen(false)} />}
      {ultraEnd && playing && <UltraEnd onNo={() => setUltraEnd(false)} onSee={() => { setUltraEnd(false); game.current?.setPaused(true); setUltraOpen(true); }} />}
      {/* the World Map fills the screen over the menu or the paused drive (WorldMap.tsx) */}
      {panel === 'map' && game.current && (
        <WorldMap game={game.current} driving={screen !== 'menu'} navTarget={navTarget} focusHome={mapHome} onClose={() => { setMapHome(undefined); setPanel(null); }}
          onNavigate={(l) => navigate(l)}
          onGoTo={() => { setMapHome(undefined); setNavFrom('map'); setPanel('nav'); }}
          onStartFreeway={(l) => { update({ start: l, exit: '', ...(l.startsWith('Anaheim: ') ? { tile: 'free' as const } : {}) }); setPanel(null); }}
          onStartExit={(k) => { update({ exit: k }); setMapHome(undefined); setPanel(null); }} />
      )}

      {panel === 'homes' && game.current && (
        <Homes game={game.current} onClose={() => setPanel(null)}
          onStart={(k) => { update({ exit: k }); setPanel(null); }}
          onMap={(h) => { setMapHome(h.id); setPanel('map'); }} />
      )}

      {/* last, so it lies over the menu while it fades into it; it lets taps through as it goes */}
      {(loadingOn || loadShown) && !directTitle && !error && (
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
      <Notices queue={notices} place={inMenu ? 'menu' : 'drive'} />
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

// which panels the sheet shows in its column (the rest are screens of their own over it: the store, the World Map,
// Lifestyle's homes)
function inSheet(p: Panel) { return p !== null && p !== 'store' && p !== 'map' && p !== 'homes'; }

// The sheet's cross-fade: a copy of the outgoing content is laid over the sheet exactly where it stood, inert and
// hidden from assistive tech, and fades out while React mounts the new content (which fades in, styles.css). Returns
// false when there is no sheet on screen (a panel over the pause screen) or motion is reduced: then it's a plain cut.
function crossFade(main: HTMLElement | null, body: HTMLElement | null, layer: HTMLElement | null, timer: { current: number }) {
  if (!main || !body || !layer || reducedMotion()) return false;
  const m = main.getBoundingClientRect(), b = body.getBoundingClientRect();
  const old = body.cloneNode(true) as HTMLElement;
  old.className = 'sheet-body';
  old.removeAttribute('tabindex');
  for (const el of old.querySelectorAll('[id]')) el.removeAttribute('id');
  Object.assign(old.style, { position: 'absolute', left: `${b.left - m.left}px`, top: `${b.top - m.top}px`, width: `${b.width}px` });
  layer.setAttribute('inert', '');
  layer.replaceChildren(old);
  clearTimeout(timer.current);
  timer.current = window.setTimeout(() => layer.replaceChildren(), GHOST_MS);
  return true;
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

// the next (or previous) visible HUD control after the focused one: the icons, the map, the ability
function focusHudControl(step: 1 | -1) {
  const els = [...document.querySelectorAll<HTMLElement>('.tbar .tbtn, .corner, .hud-ability, .activity-guide button:not(:disabled), .activity-actions button')].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden');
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

// a rim style as a small face-on drawing for the Wheels tab (the 3D wheel is on the car behind the panel)
function RimIcon({ style }: { style: string }) {
  const n = style === 'five' ? 5 : style === 'blade' ? 7 : style === 'cl10' ? 10 : style === 'mesh' ? 20 : 10;
  const spokes = style === 'aero' ? [] : Array.from({ length: n }, (_, k) => {
    const pair = style === 'twin5' || style === 'multi' || style === 'mesh', base = (pair ? Math.floor(k / 2) / (n / 2) : k / n) * Math.PI * 2, s = k % 2 ? 1 : -1;
    const a0 = base + (style === 'mesh' ? s * 0.15 : pair ? s * 0.05 : 0), a1 = base + (style === 'mesh' ? -s * 0.15 : style === 'blade' ? 0.6 : pair ? s * (style === 'multi' ? 0.17 : 0.14) : 0);
    const p = (a: number, r: number) => `${(20 + Math.sin(a) * r).toFixed(2)} ${(20 - Math.cos(a) * r).toFixed(2)}`;
    return style === 'blade' ? `M${p(a0, 6)} Q${p(base + 0.15, 11)} ${p(a1, 15.5)}` : `M${p(a0, 6)} L${p(a1, 15.5)}`;
  });
  const w = style === 'five' ? 2.6 : style === 'blade' ? 2.2 : style === 'mesh' ? 0.9 : 1.4;
  return (
    <svg className="rim-ico" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18.5" className="tyre" /><circle cx="20" cy="20" r="16" className="lip" />
      {style === 'aero' && <><circle cx="20" cy="20" r="15" className="disc" />{[0, 1, 2, 3, 4].map((k) => { const a = k / 5 * Math.PI * 2 + 0.3; return <path key={k} className="slot" d={`M${20 + Math.sin(a) * 7} ${20 - Math.cos(a) * 7} Q${20 + Math.sin(a + 0.3) * 11} ${20 - Math.cos(a + 0.3) * 11} ${20 + Math.sin(a + 0.55) * 13.5} ${20 - Math.cos(a + 0.55) * 13.5}`} />; })}</>}
      {spokes.map((d, k) => <path key={k} d={d} className="spoke" strokeWidth={w} />)}
      <circle cx="20" cy="20" r={style === 'multi' ? 5 : 4} className="hub" />
    </svg>
  );
}

// the wide garage's layout (styles.css: the carousel beside the car's details, the next car's thumbnail by the count)
const WIDE_GARAGE = '(min-width: 1000px) and (min-height: 600px)';
function useMedia(q: string) {
  const [on, setOn] = useState(() => typeof matchMedia === 'function' && matchMedia(q).matches);
  useEffect(() => { if (typeof matchMedia !== 'function') return; const m = matchMedia(q), f = () => setOn(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return on;
}
// The cars, on the menu's front page (owner, 2026-12-06: "make navigation menu just as seamless as possible, a new user
// should be able to open and know where the option to play is and choose car immediately"): every car in a row, the one
// you drive lit; a tap on one you have drives it at once (the car behind the menu changes with it), a locked one opens
// the garage, where its card says what opens it. The garage keeps the rest (paints, wheels, the car's numbers).
function MenuCars({ game, paints, onPick, onLocked }: { game: Game; paints: Settings['paints']; onPick: () => void; onLocked: () => void }) {
  const book = game.profile, owner = game.ownerMode, p = book.p;
  return (
    <div className="mp-cars" role="radiogroup" aria-label="Your car">
      {(IOS_APP ? garageCars(owner, p.vehicles).filter((c) => appCar(c, p.vehicles)) : garageCars(owner, p.vehicles)).map((c) => {
        const owned = owner || p.vehicles.includes(c.id), on = game.carId === c.id;
        const miles = (CAR_MILES as Record<string, number>)[c.id];
        const tl = c.id === TEMPESTA.car ? tempestaLine() : null;
        const lock = owned ? null : c.founder ? "Founders' Road" : c.pack ? 'Pack' : tl ? `Cases · ${tl.misses}/${tl.by}` : miles ? `${miles} mi` : 'Locked';
        const worn = equippedPaint(c.id), paint = paintForEdition(c, paints, game.hypercarEdition), hex = worn?.hex ?? paint;
        return (
          <button key={c.id} type="button" role="radio" aria-checked={on} data-car={c.id} className={'mp-car' + (on ? ' on' : '') + (owned ? '' : ' locked')}
            aria-label={owned ? c.name : `${c.name}: locked, ${tl ? tl.text : lock}. Opens the garage`}
            onClick={() => {
              if (!owned) { onLocked(); return; }
              if (on) return;
              if (owner) game.chooseOwnerCar(c.id); else book.choose(c.id);
              game.applyCarChoice(); onPick();
            }}>
            <i className="sw" aria-hidden="true" style={{ background: '#' + hex.toString(16).padStart(6, '0') }} />
            <b>{c.name}{on && <svg className="mp-car-check" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>}</b>
            {lock && <small aria-hidden="true"><Ico name="lock" />{lock}</small>}
            {/* (the owner's menu mockup, 2026-12-06: each card pictures its car) its showroom still, built behind the
                loading screen (App: stillsBoot) and kept for the session */}
            <span className="mp-car-img" aria-hidden="true"><ShowroomStill game={game} car={c.id} paint={paint} look={worn} /></span>
          </button>
        );
      })}
    </div>
  );
}
// the garage: what you own, pick one; each car shows the miles that open it (progress.ts CAR_MILES) in the menu's unlock slot
const studioRequest = new WeakMap<Game,Design>();
function GaragePanel({ game, settings, update, ui, onClose, onPick, onCharacter, onStore }: { game: Game; settings: Settings; update: (p: Partial<Settings>) => void; ui?: AppSlots; onClose: () => void; onPick: () => void; onCharacter: () => void; onStore: () => void }) {
  const [fromPreview]=useState(()=>studioRequest.has(game));
  const [studio,setStudio]=useState<Design|null>(()=>studioRequest.get(game)??null);
  useEffect(()=>{studioRequest.delete(game);},[game]);
  const [tab, setTab] = useState<'cars' | 'style'>(studio?'style':'cars');
  const wide = useMedia(WIDE_GARAGE);
  const book = game.profile;
  const [, bump] = useState(0);
  const [msg, setMsg] = useState('');
  const p = book.p, owner = game.ownerMode, pr = game.progress;
  // a car that just opened glows while the garage shows it; leaving the garage settles it
  useEffect(() => () => { for (const id of Object.keys(CAR_MILES).concat('oc-hyper')) pr.clearGlow(id); }, [pr]);
  const act = (fn: () => string | null, ok: string) => { const e = fn(); setMsg(e ?? ok); game.applyCarChoice(); bump((n) => n + 1); onPick(); };
  // a switch of view starts at the tabs (with the car and the first swatches under them on a phone), never with the tabs
  // scrolled away above it
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.panel.garage > .seg'); if (!el) return;
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [tab]);
  return <>
    {/* (owner, 2026-12-01, with a picture of the garage: "adjust the menu to make it look like this when switch bewteen cars,
        colors, etc.") one header row: back to the menu, GARAGE and its tag, and the character on the right; on a phone the
        character card keeps its own row under the title */}
    {/* (owner, 2026-12-01, a second picture: "make this the new menu hud too and adjust accoridngly ... like when switching
        cars etc."): the garage in the night look of the loading screen, its map and lit route in the top corner */}
    <div className="garage-map" aria-hidden="true"><img src={garageMap} alt="" /></div>
    <div className={'garage-head' + (tab === 'style' ? ' tab-style' : '')}>
      <button type="button" className="garage-back" onClick={onClose} aria-label="Back to the menu"><span aria-hidden="true">‹</span>Menu</button>
      <h2>Garage{owner && <span className="chip">{TEST_BUILD ? 'Owner mode · test build' : 'Owner mode'}</span>}</h2>

    {/* (cast, 2026-11-11) who drives: the character picker from the garage too */}
    {/* (owner, 2026-11-24: "fix the character selection display ... to fit the aesthetic") a card like the car cards: the
        portrait in a frame, the label on its own line in the small spaced caps, the name in the display face, a chevron */}
    {(() => { const ch = playableCharacter(settings); return (
      <button type="button" className="gcell garage-cast" onClick={onCharacter} aria-label={`Character: ${ch ? ch.name : 'none chosen'}. Choose a character`}>
        <span className="gc-face" aria-hidden="true">{ch ? <img src={PORTRAITS[ch.id]} alt="" width={44} height={55} /> : <span className="swatch" style={{ background: '#' + SKINS[Math.max(0, Math.min(SKINS.length - 1, settings.skin))].toString(16).padStart(6, '0') }}><Ico name="driver" /></span>}</span>
        <span className="gc-text"><small>Character</small><b>{ch ? ch.name : 'Choose a character'}</b>{!ch && <span>Who drives: pick one of the cast</span>}</span>
        <i className="gc-chev" aria-hidden="true">›</i>
      </button>
    ); })()}
    </div>
    {msg && <p className="good" role="status">{msg}</p>}
    {studio?<Atelier game={game} initial={studio} fromPreview={fromPreview} back={()=>{
      if(fromPreview&&leaveStudio())onStore();
      else {setStudio(null);setTab('style');}
    }}/>:<>
    {/* (owner, 2026-12-02, with three screenshots of the garage: "make this all more seamless an easier and more aesthetic
        to navigate so take off anything unnecessary or integrate multiple selections into one") two views: the cars, and
        everything the car you drive wears in one place. Until then five tabs: Vehicles, Paint, Wheels, and two that only
        said "coming later" (Upgrades, Customize), now gone. */}
    <Seg label="Garage" value={tab} options={['cars', 'style']} labels={(t) => ({ cars: 'Vehicles', style: 'Paint & Wheels' })[t]} onChange={setTab} />
    {tab === 'style' && (() => {
      // the car you drive on the stage, and under it its paints, the Founders Collection's finishes and its wheels, each
      // applied live to the stage and to the car behind the panel and kept for that car
      const car = carById(game.carId), edition = game.hypercarEdition, now = paintForEdition(car, settings.paints, edition);
      // Glacier Silver is the Founder Edition's alone; the earned standard car doesn't offer it
      const list = (PAINTS[car.id] ?? []).filter((x) => !(car.id === 'oc-hyper' && edition === 'standard' && x.hex === carById('oc-hyper').paint));
      // a cash paint is bought once with earned cash, a venue paint comes with its Local legend rung
      // a finish from the store on this car (the Founders Collection): it shows instead of the garage paint until a
      // garage paint is picked, which takes it off
      const st = equippedPaint(car.id), wearing = st ? st.name : list.find((x) => x.hex === now)?.name ?? 'its own paint';
      const gate = (x: (typeof list)[number]) => owner || (!x.cash && !x.legend) ? null : x.cash ? (pr.ownsCosmetic(cosmeticId(car.id, x.hex)) ? null : `${x.cash.toLocaleString()} cash`) : (pr.rungOf(x.legend!) >= 3 ? null : `Local legend at ${x.legend === 'stoppage' ? "Vega & Vinnie's" : LOT57_NAME}`);
      const rim = wheelFor(car, settings.wheels), rims = WHEELS[car.id] ?? [], rimName = rims.find((x) => x.style === rim)?.name ?? 'its own rims';
      return (
        <div className="paints style-view">
          {/* (owner, 2026-11-24: "when changing the paint have the car be displayed as well") the car on the showroom stage,
              repainted and re-wheeled live as a pick is made; on a phone it stays at the top while the picks scroll */}
          <div className="style-stage">
            <div className="paint-stage car-stage"><ShowroomStage game={game} car={car.id} paint={now} look={st} rim={rim} label={`The ${car.name} in ${wearing} on ${rimName}, on the garage's showroom stage`} /></div>
            <p className="style-now"><b>{car.name}</b><span>{wearing}{st?.caliper ? ' · matching calipers' : ''} · {rimName}</span></p>
          </div>
          <button type="button" className="oc-studio-go" onClick={()=>setStudio(AURORA)}>Ultra collection · Aurora &amp; Vespera ›</button>
          <h4 className="style-h">Paint</h4>
          <div className="paint-grid" role="radiogroup" aria-label={`Paint for the ${car.name}`}>
            {list.map((x) => (
              <button key={x.hex} type="button" role="radio" aria-checked={x.hex === now && !st} className={'paint-chip' + (x.hex === now && !st ? ' on' : '') + (gate(x) ? ' locked' : '')}
                onClick={() => {
                  const g = gate(x);
                  if (g && x.cash) { const e = pr.buyCosmetic(cosmeticId(car.id, x.hex), x.cash); book.save(); if (e) { setMsg(e); bump((n) => n + 1); return; } setMsg(`${x.name} is yours`); }
                  else if (g) { setMsg(`${x.name} comes with the ${g}`); return; }
                  if (st) equipPaint(car.id, null);
                  update({ paints: { ...settings.paints, [car.id]: x.hex } }); onPick(); bump((n) => n + 1);
                }}>
                <span className="sw" style={{ background: '#' + x.hex.toString(16).padStart(6, '0') }} /><b>{x.name}</b>
                {gate(x) && <small className="pg-lock">{x.cash ? `Buy · ${gate(x)}` : gate(x)}</small>}
              </button>
            ))}
          </div>
          {/* the Founders Collection (owner, 2026-11-30: "incorporate this color pack ... with our current color package"):
              five finishes with matching calipers, on every car for whoever owns the Founders package; locked, a tap
              opens the store */}
          <FoundersCollection on={st?.id ?? null} owned={has}
            onPick={(e) => { if (equipPaint(car.id, st?.id === e.id ? null : e.id)) { setMsg(st?.id === e.id ? `${e.name} is off` : `${e.name} is on your ${car.name}`); onPick(); bump((n) => n + 1); } }}
            onLocked={(e) => { setMsg(`${e.name} comes with the Founders package`); onStore(); }} />
          {!has('paint-founders-obsidian') && <p className="fc-note">With the Founders package in the Store. Looks only.</p>}
          {/* its own rims and a second style, fitted live (U5) */}
          <h4 className="style-h">Wheels</h4>
          <div className="paint-grid wheel-grid" role="radiogroup" aria-label={`Wheels for the ${car.name}`}>
            {rims.map((x, i) => (
              <button key={x.style} type="button" role="radio" aria-checked={x.style === rim} className={'paint-chip wheel-chip' + (x.style === rim ? ' on' : '')}
                onClick={() => { update({ wheels: { ...settings.wheels, [car.id]: x.style } }); onPick(); }}>
                <RimIcon style={x.style} /><b>{x.name}</b><small>{i === 0 ? 'Factory · ' : ''}{x.note}</small>
              </button>
            ))}
          </div>
        </div>
      );
    })()}
    {/* named for its car: the menu's Drive dock stays on screen beside the garage, and is the only plain "Drive" */}
    {tab === 'cars' && <CarCarousel cars={(IOS_APP ? garageCars(owner, p.vehicles).filter((c) => appCar(c, p.vehicles)) : garageCars(owner, p.vehicles))} start={game.carId} onMove={() => game.holdStills()} peek={wide ? (c, show) => { const pt = paintForEdition(c, settings.paints, game.hypercarEdition), wn = equippedPaint(c.id); return <button type="button" className="car-peek" onClick={show} aria-label={`Show the ${c.name}`}><span className="car-peek-img"><ShowroomStill game={game} car={c.id} paint={pt} look={wn} /></span><b>{c.name}</b></button>; } : undefined} cls={(c) => (game.carId === c.id ? ' on' : '') + (c.founder ? ' founder' : '') + (c.pack ? ' pack' : '') + (pr.glowing(c.id) ? ' unlocked-now' : '')} card={(c, centred, near) => {
        const f = figures(c), owned = p.vehicles.includes(c.id), driving = game.carId === c.id, std = !!c.founder && game.hypercarEdition !== 'founder', glow = pr.glowing(c.id);
        // (std: the standard OC Hypercar. A player who has none sees that one too: it is the car they can earn. Only a Founder
        // Edition's owner sees the founder look here; the Store shows what it is)
        const locked = !owner && !owned, miles = (CAR_MILES as Record<string, number>)[c.id];
        // a pack's car (the Rossini Scarlatta, castPack.ts): locked until the pack's grant, or a test build's TEST switch
        const pack = c.pack ? packOffer() : null, byTest = !!pack && owned && !packCarOwned();
        // chosen: the Founder Edition's lights wake, on its stage and on the car (Game.applyCarChoice)
        const chosen = () => { if (c.founder && !std) game.playReveal('wake'); };
        const paint = paintForEdition(c, settings.paints, game.hypercarEdition), worn = equippedPaint(c.id);
        return (<>
            {/* the centred car on its stage (the Founder Edition's own reveal, or the showroom); a neighbour shows a still of its
                own model in its paint (Game.showroomStill, rendered once per car and paint) */}
            {centred ? (c.founder && !std ? <FounderStage game={game} /> : <div className="car-stage"><ShowroomStage game={game} car={c.id} paint={paint} look={worn} label={`The ${c.name} on the garage's showroom stage. A model built in code.`} /></div>)
              : <div className="car-stage car-ph" aria-hidden="true"><ShowroomStill game={game} car={c.id} paint={paint} look={worn} urgent={near} /></div>}
            {locked && <span className="car-lock"><Ico name="lock" />{c.founder ? "Founders' Road · free" : pack ? `${pack.name} · ${pack.age}+` : c.id === TEMPESTA.car ? `After Hours Cases · Epic` : miles ? `Opens at ${miles} mi` : 'Locked'}</span>}
            <div className="car-info">
            <div className="carhead"><span className="paint" title={worn ? worn.name : c.founder && !std ? GLACIER_SILVER.name : undefined} style={{ background: '#' + (worn?.hex ?? paint).toString(16).padStart(6, '0') }} /><b>{c.name}</b>{c.founder && (std ? game.hypercarEdition && <span className="chip ice">{game.hypercarFrom === 'earned' ? "Earned · Founders' Road" : 'From the Store'}</span> : <span className="chip ice">Founder Edition</span>)}{pack && <span className="chip ice pack">{byTest ? 'Pack car · TEST' : 'Pack car'}</span>}</div>
            <small className="car-stats">{([[f.hp.toLocaleString(), 'hp', 'Power'], [String(f.zeroSixty), 's', '0-60 mph'], [String(f.topMph), 'mph', 'Top speed'], [c.mass.toLocaleString(), 'kg', 'Weight']] as const).map(([v, u, l], i, a) => <span key={i}><strong><b>{v}</b> {u}</strong><em>{l}</em>{i < a.length - 1 && <i className="sep"> ·</i>}</span>)}</small>
            {/* the paint it wears (and the Founder Edition's lights), as swatches with their names (the wide garage) */}
            <p className="car-swatches">
              <span><i style={{ background: '#' + (worn?.hex ?? paint).toString(16).padStart(6, '0') }} />{worn ? worn.name : c.founder && !std ? GLACIER_SILVER.name : (PAINTS[c.id] ?? []).find((x) => x.hex === paint)?.name ?? 'Paint'}</span>
              {c.founder && !std && <span><i style={{ background: '#' + FOUNDER_ICE.core.toString(16).padStart(6, '0') }} />{FOUNDER_ICE.name}</span>}
            </p>
            {/* DRIVE right under the name and numbers: on a phone's first screen with the car (owner, 2026-11-24) */}
            <div className="row">
              {owner ? (driving ? <em className="driving">Driving it</em> : <button className="btn primary drive-car" aria-label={`Drive the ${c.name}`} onClick={() => { act(() => { game.chooseOwnerCar(c.id); return null; }, `${c.name} selected (owner mode)`); chosen(); }}>Drive</button>)
                : owned ? (driving ? <em className="driving">Driving it</em> : <button className="btn primary drive-car" aria-label={`Drive the ${c.name}`} onClick={() => { act(() => { book.choose(c.id); return null; }, `${c.name} selected`); chosen(); }}>Drive</button>)
                : c.founder ? <em>Not unlocked yet: earn it free on Founders' Road</em>
                : pack ? <em>Locked: comes with the {pack.name} ({pack.price}, {pack.age}+){pack.onSale ? '' : ' · coming soon'}</em>
                : c.id === TEMPESTA.car ? <em>Locked: from After Hours Cases, free by case {TEMPESTA.by} through play</em>
                : <em>Locked: opens by miles driven</em>}
              {!owner && !owned && <span className="lock-chip" aria-hidden="true"><Ico name="lock" />Locked</span>}
            </div>
            {c.founder && !game.hypercarEdition && <p className="fine car-ways">{HYPERCAR_WAYS}</p>}
            <details className="car-more"><summary>Car details</summary><span>{blurbFor(c, game.hypercarFrom)}</span></details>
            {/* the pack's car: what it is and how it opens; in a test build the same labelled TEST switch as the character picker's */}
            {pack && !owner && <div className="car-pack" data-pack-car={c.id}>
              {locked && <p className="fine">{pack.onSale ? `Sold only with the ${pack.name}, in the Store.` : `Not on sale yet: nothing can be bought. It will come only with the ${pack.name}; never by miles or cash.`}</p>}
              {packTestOffered() && !packCarOwned() && <>
                {owned ? <button type="button" className="btn" id="garage-pack-test" onClick={() => { update({ packTest: false, ...(isPackId(settings.character) ? { character: DEFAULT_CHARACTER } : {}) }); bump((n) => n + 1); onPick(); }}>TEST: lock the pack again</button>
                  : <button type="button" className="btn" id="garage-pack-test" onClick={() => { update({ packTest: true }); bump((n) => n + 1); }}>TEST: try the pack</button>}
                <p className="fine">Test build only. This switch opens the pack's car and its two characters; it is not a purchase, nothing is charged, and it adds nothing to your store items.</p>
              </>}
            </div>}
            {/* the economy lane's slot: "Unlocks at 300 mi · 87/300" bars (progress.tsx CarGate), the Tempesta's cases line (TempestaGate), and Founders' Road for the hypercar */}
            <div className="car-slot" data-slot="unlock" data-car={c.id}>{ui?.carUnlock?.(c.id) ?? (!owner && !pack && (c.founder ? (!owned && <HypercarProgress game={game} />) : c.id === TEMPESTA.car ? (!owned || glow) && <TempestaGate game={game} onOdds={() => { rememberReward({ tab: 'Cases', item: '', from: 0, scroll: 0 }); returnToRewards(); onStore(); }} /> : (!owned || glow) && <CarGate game={game} id={c.id} />))}</div>
            {c.founder && !std && <details className="fe-more"><summary>Founder details</summary>
            <ul className="fe-list">
              <li><b>{GLACIER_SILVER.name}</b> paint and <b>{FOUNDER_ICE.name}</b> lights, on this car only</li>
              <li>Your number on the door sill and the console: <b>{plaqueNumber()}</b>{founderSerial() === null ? ' (only the store\u2019s server gives a real one)' : ''}</li>
              <li>A 1 of 1 emblem on the steering wheel, grown from your number: no two are the same</li>
              <li>Past 150 mph it runs on fire, hotter the faster you go (the switch is in Settings, Graphics)</li>
              <li>Its lights wake in a sweep when you choose it and on the start line</li>
              <li>{FOUNDER_LIMIT} made, ever, in the Store</li>
            </ul></details>}
            {/* the plaque line with the wheel's 1-of-1 emblem beside it, flat (FounderCrest.tsx) */}
            {c.founder && !std && <FounderCrest />}
            </div>
        </>);
      }} />}
    {/* one line of fine print (2026-12-02: the owner-mode and the makes' paragraphs are gone; the header's chip says owner
        mode, and each car's own blurb is under Car details) */}
    <p className="fine garage-foot" data-garage-cash>{Math.floor(p.credits).toLocaleString()} cash · {pr.s.miles.toFixed(1)} active miles · cars open by miles (the Tempesta from After Hours Cases), cash buys looks · nothing here costs real money</p>
    <div className="row"><button className="btn primary" onClick={onClose}>Done</button></div>
    </>}
  </>;
}

// the OC Hypercar's reveal stage, at the top of its garage card (Game.openReveal: the car on a turntable in a dark
// showroom while its lights wake and a light sweeps over it). It plays by itself the first time on this device, then
// shows its last frame with a button to play it again; with reduced motion it shows the last frame and nothing moves.
const REVEAL_SEEN = 'tsu.founderReveal';
function FounderStage({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // (a layout effect: the canvas is sized and seeded with the car's frame before the browser first paints it, never an
  // empty box; Game.seedStage)
  useLayoutEffect(() => {
    const cv = ref.current; if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(16, Math.round(cv.clientWidth * dpr)); cv.height = Math.max(9, Math.round(cv.clientHeight * dpr));
    game.seedStage(cv);
    let seen = false;
    try { seen = localStorage.getItem(REVEAL_SEEN) === '1'; } catch { /* a convenience */ }
    // a moment for the panel to paint first: building the stage takes a beat
    const id = window.setTimeout(() => {
      game.openReveal(cv, !seen);
      if (!seen) try { localStorage.setItem(REVEAL_SEEN, '1'); } catch { /* a convenience */ }
    }, 60);
    return () => { window.clearTimeout(id); game.closeReveal(); };
  }, [game]);
  return (
    <div className="fe-stage">
      <canvas ref={ref} role="img" aria-label="The OC Hypercar Founder Edition on its reveal stage, turning on a turntable while its lights wake. A procedural model built in code." />
      <p className="fe-cap" aria-hidden="true"><b>Founder Edition</b><span>{plaqueNumber()}</span></p>
      <button className="btn fe-replay" onClick={() => game.playReveal('reveal')}>Replay reveal</button>
    </div>
  );
}

// The garage's showroom (owner, 2026-11-24): any car on the reveal stage's turntable, still at its hero angle, in the
// paint asked for; a new paint repaints it live (Game.openReveal with a car, Game.setRevealPaint). One stage at a time:
// the Vehicles carousel's centred card or the Paint tab's car. The stage is built a beat after it is asked for, so
// swiping past a car builds nothing.
function ShowroomStage({ game, car, paint, look = null, rim, label }: { game: Game; car: string; paint: number; look?: StageLook | null; rim?: ReturnType<typeof wheelFor>; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paintNow = useRef(paint), lookNow = useRef(look), shown = useRef('');
  paintNow.current = paint; lookNow.current = look;
  // (a layout effect: the new canvas is sized and shows the car's still, or the empty showroom while the car is built,
  // before the browser first paints it; the live stage replaces it only with a real frame: Game.seedStage, renderReveal)
  // (the same car on other wheels, 2026-12-02: the canvas keeps the car's picture until the re-wheeled car has drawn)
  // (`own`: the car you drive shows its equipped garage lighting and underglow here, Game.stageShow)
  useLayoutEffect(() => {
    const cv = ref.current; if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(16, Math.round(cv.clientWidth * dpr)), h = Math.max(9, Math.round(cv.clientHeight * dpr));
    const own = car === game.carId;
    if (shown.current !== car || cv.width !== w || cv.height !== h) {
      cv.width = w; cv.height = h;
      game.seedStage(cv, { car, paint: paintNow.current, look: lookNow.current, rim, own });
    }
    shown.current = car;
    const id = window.setTimeout(() => game.openReveal(cv, false, { car, paint: paintNow.current, look: lookNow.current, rim, own }), 220);
    return () => { window.clearTimeout(id); game.closeReveal(); };
  }, [game, car, rim]);
  useEffect(() => { game.setRevealPaint(paint, lookNow.current); }, [game, paint, look?.id]);
  return <canvas ref={ref} role="img" aria-label={label} />;
}
// a neighbour in the carousel: a still of the car's own model in its paint (Game.showroomStill renders it once, on the
// showroom stage at its hero angle, and keeps it; the live stage is the centred card's alone)
// (`urgent`: the card the carousel is settling on, whose still goes to the head of the queue; until a still lands the
// canvas shows the empty showroom, never a black box: Game.seedStage)
// (owner, 2026-12-21 from his iPhone, v88: the Race menu with no car in any card, after a session of driving. iOS Safari
// past its total canvas memory gives a new canvas no 2D context, and this card drew nothing into it yet said it was
// ready, for good. A card is ready only once its picture is really on it: a canvas with no context is swapped for a new
// one and tried again, with a pause that grows to 4 s; a card first laid out at no size draws again once it has one;
// and a card that goes hands its canvas's memory back at once.)
function stillDrawn(cv: HTMLCanvasElement, g: CanvasRenderingContext2D) {
  try {
    const y = Math.floor(cv.height / 2), d = g.getImageData(0, y, cv.width, 1).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
    return false;
  } catch { return true; }   // (a canvas that can't be read back: the draw is taken as done)
}
function ShowroomStill({ game, car, paint, look = null, urgent = false }: { game: Game; car: string; paint: number; look?: StageLook | null; urgent?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [gen, setGen] = useState(0);   // (a new canvas element, when the last one could not be drawn on)
  const [backup, setBackup] = useState<string | null>(null);   // (meanwhile, the car's last good still as an image)
  const tries = useRef(0);
  useLayoutEffect(() => {
    let done = false, retry = 0, drawnAt = '';
    const target = (cv: HTMLCanvasElement) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      return [Math.max(16, Math.round(cv.clientWidth * dpr)), Math.max(9, Math.round(cv.clientHeight * dpr))] as const;
    };
    const size = (cv: HTMLCanvasElement) => { const [w, h] = target(cv); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } };
    // the canvas can't be drawn on: a fresh element after a pause (the memory may be back by then)
    const again = () => {
      if (retry || done) return;
      setBackup(game.showroomStillUrl(car, paint, look));
      const wait = Math.min(4000, 250 * 2 ** Math.min(4, tries.current++));
      retry = window.setTimeout(() => { retry = 0; const cv = ref.current; if (cv) { delete cv.dataset.ready; cv.width = 0; cv.height = 0; } setGen((n) => n + 1); }, wait);
    };
    const draw = () => {
      const cv = ref.current; if (!cv) return false;
      const still = game.showroomStill(car, paint, urgent, look); if (!still) return false;
      size(cv);
      const g = cv.getContext('2d');
      if (!g) { again(); return true; }   // (true: stop listening; `again` mounts a new canvas, whose effect listens afresh)
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(still, 0, 0, cv.width, cv.height);
      if (!stillDrawn(cv, g)) { again(); return true; }
      cv.dataset.ready = '1'; tries.current = 0; drawnAt = `${cv.width}x${cv.height}`;
      setBackup(null);
      return true;
    };
    let off = () => {};
    if (!draw()) {
      const cv = ref.current;
      if (cv) { size(cv); if (cv.getContext('2d')) game.seedStage(cv, { car, paint, look }, urgent); else again(); }
      off = game.onShowroomStill(() => { if (draw()) off(); });
    }
    // drawn at one size and now laid out at another (first laid out with no width, under a sheet or a hidden menu): again
    const cv0 = ref.current;
    const ro = cv0 && typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const cv = ref.current; if (!cv || !cv.dataset.ready) return;
      const [w, h] = target(cv); if (`${w}x${h}` !== drawnAt) draw();
    }) : null;
    if (cv0) ro?.observe(cv0);
    return () => {
      done = true; off(); ro?.disconnect(); if (retry) window.clearTimeout(retry);
      // (the card's canvas memory handed back as it goes, iOS counts a canvas until it is collected; a card that stays
      // draws again at once in the next run of this effect, before the browser paints)
      if (cv0) { delete cv0.dataset.ready; cv0.width = 0; cv0.height = 0; }
    };
  }, [game, car, paint, urgent, look?.id, gen]);
  return <>
    <canvas key={gen} ref={ref} className="car-still" />
    {backup && <img className="car-still-img" src={backup} alt="" decoding="async" />}
  </>;
}
// The Vehicles tab as a carousel (owner, 2026-11-24: "make a carousel effect for the car selection"): one card centred
// and large with its car on the stage, the neighbours peeking at the edges; a swipe (scroll-snap), the arrows, or the
// arrow keys move it. Every card stays in the page (a screen reader and the Tab key reach each, with its name and "n of
// m"; focusing a card centres it), and each card keeps its own Drive. The garage opens on the car you drive.
type GarageCar = ReturnType<typeof garageCars>[number];
function CarCarousel({ cars, start, card, cls, peek, onMove }: { cars: GarageCar[]; start: string; card: (c: GarageCar, centred: boolean, near: boolean) => ReactNode; cls: (c: GarageCar) => string; peek?: (c: GarageCar, show: () => void) => ReactNode; onMove?: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(() => Math.max(0, cars.findIndex((c) => c.id === start)));
  // the stage follows the centred card once it has settled (a fast swipe past three cars, or three quick taps of an
  // arrow, builds one stage)
  const [shown, setShown] = useState(at);
  useEffect(() => { const t = window.setTimeout(() => setShown(at), 380); return () => window.clearTimeout(t); }, [at]);
  const n = cars.length;
  const cardEl = (i: number) => track.current?.children[i] as HTMLElement | undefined;
  // (owner, 2026-12-02: "when clicking the arrow fast between cars ... it tends to stutter / lag") the arrows and keys
  // step from the car last asked for, not from the middle of a scroll still on its way there (a quick second tap read
  // the car the scroll was passing and stepped to the same car again); the scroll the arrows start doesn't move `at`
  const target = useRef(at), steering = useRef(0);
  const go = (i: number, smooth = true) => {
    const k = Math.max(0, Math.min(n - 1, i)), el = cardEl(k), tr = track.current; if (!el || !tr) return;
    const glide = smooth && !reducedMotion();
    target.current = k; steering.current = glide ? performance.now() + 700 : 0;
    tr.scrollTo({ left: el.offsetLeft - (tr.clientWidth - el.offsetWidth) / 2, behavior: glide ? 'smooth' : 'auto' });
    setAt(k); onMove?.();
  };
  useLayoutEffect(() => { go(at, false); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const raf = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const tr = track.current; if (!tr) return;
      onMove?.();
      if (performance.now() < steering.current) return;   // the arrows' own glide: `at` is already the car it goes to
      const mid = tr.scrollLeft + tr.clientWidth / 2;
      let best = 0, bd = 1e9;
      for (let i = 0; i < n; i++) { const el = cardEl(i); if (!el) continue; const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } }
      target.current = best; setAt(best);
    });
  };
  const keys = (e: ReactKeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const k = Math.max(0, Math.min(n - 1, target.current + step));
    go(k);
    cardEl(k)?.focus({ preventScroll: true });
  };
  const cur = cars[at];
  return (
    <section className="car-rail" aria-roledescription="carousel" aria-label="Vehicles" onKeyDown={keys}>
      <div className="car-rail-head">
        <p className="car-count" aria-live="polite"><b>{String(at + 1).padStart(2, '0')}</b><span>/ {String(n).padStart(2, '0')}</span><em>{cur?.name}</em></p>
        <button type="button" className="car-arrow prev" aria-label="Previous car" disabled={at === 0} onClick={() => go(target.current - 1)}><span aria-hidden="true">‹</span></button>
        <button type="button" className="car-arrow next" aria-label="Next car" disabled={at === n - 1} onClick={() => go(target.current + 1)}><span aria-hidden="true">›</span></button>
        {/* the next car (the one before, at the end), as a thumbnail to jump to: the owner's garage picture of 2026-12-01 */}
        {peek && n > 1 && (() => { const k = at + 1 < n ? at + 1 : at - 1; return <div className="car-peek-wrap">{peek(cars[k], () => go(k))}</div>; })()}
      </div>
      <div className="drivers car-track" ref={track} onScroll={onScroll}>
        {cars.map((c, i) => (
          <div key={c.id} className={'gcell driver car' + cls(c) + (i === at ? ' centred' : '')} data-car={c.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}: ${c.name}`}
            tabIndex={-1} onFocus={(e) => { if (i !== at && (e.target as HTMLElement).matches(':focus-visible')) go(i); }} onClick={() => { if (i !== at) go(i); }}>
            {card(c, i === shown && i === at, i === at)}
          </div>
        ))}
      </div>
      <div className="car-dots" aria-hidden="true">{cars.map((c, i) => <i key={c.id} className={i === at ? 'on' : ''} />)}</div>
    </section>
  );
}

// your profile: who you are, how far you've come, what you've driven
function ProfilePanel({ game, onClose, onJob, onGoals, onClub, onShowcase }: { game: Game; onShowcase: () => void; onClub: (trip: ClubDrive) => void; onClose: () => void; onJob: (j: Job) => void; onGoals: () => void }) {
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
    <ProfileMedal/>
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
    <p className="fine">Saved on this device only (profile v{PROFILE_VERSION}).</p>
    </>}
    <div className="row"><button className="btn primary" onClick={onClose}>Done</button></div>
  </>;
}

// the game's name as the page heading: the OC sunset wordmark, ULTRA beside it, TOP SPEED under (Mark.tsx); on the
// menu (hero) the chrome gets its sunset sheen. A screen reader hears "OC Ultra Top Speed".
function Brand({ hero = false }: { hero?: boolean }) {
  return <div className={'brand' + (hero ? ' hero' : '')}><OcLockup heading /></div>;
}
