// Settings (owner, 2026-11-18; the Gearbox and Appearance sections went on 2026-11-22: the car is automatic for everyone, and
// the look follows the Graphics choice: "One category at a time. Details when you need them."), in the Midnight / Velocity
// templates' layout: on a desktop a rail of six tabs (Graphics, HUD & Map, World, Driving, Sound, Testing) with one
// category beside it; on a phone a back arrow, the title and a category dropdown over stacked sections, DONE pinned at the
// foot. One line of help under every control; "Compare handling" and "Performance details" open when asked for.

import { useEffect, useState } from 'react';
import { HYPERCAR_MYSTERY } from '../game/mystery';
import type { CSSProperties } from 'react';
import type { Game } from '../game/Game';
import { TEST_RIDE, canTestRide } from '../game/testRide';
import { Settings, TimeOfDay, Weather, HudStyle, Graphics, GRAPHICS, graphicsOf, graphicsPatch, loadBench, QUALITY, ownerAllowed } from '../game/settings';
import { levelOf } from '../game/profile';
import { Seg, Toggle, Range, Handling, Disclosure } from './controls';
import { STATIONS } from '../game/audio/Radio';
import { ultraAllowed, ultraFit, tryRunning, tryLeft, tryUsed, testLock, setTestLock } from '../store/ultra';
import { ultraPrice, Lock, clock } from './UltraSheet';
import { DeviceTestAccess } from './DeviceTest';
import { DRIVE_TOOL, IOS_APP } from '../platform';
import { ScreenSetting } from './ScreenSetting';
import { clearGlass, setClearGlass, GLASS_EVENT } from './chatGlass';

// the public website's build (npm run site, scripts/build-site.mjs, VITE_SITE_LINKS=true): Settings' foot links the
// site's privacy policy and support page, which sit next to the game's index.html. Any other build has no such pages
// beside it (a page opened from disk, the claude.ai artifact), so it shows no links. The iPhone app links the game's website (Apple asks for the
// policy inside the app, guideline 5.1.1): they open in Safari.
const SITE = 'https://arzateruben22.github.io/oc-ultra-site/';
const SITE_LINKS = String((import.meta.env as unknown as Record<string, unknown>).VITE_SITE_LINKS ?? '').trim() === 'true';

export const SET_SECTIONS: [string, string, string][] = [
  ['graphics', 'Graphics', 'How the world is drawn, and the colours of the menus.'],
  ['hud', 'HUD & Map', 'What stays on screen while you drive.'],
  ['world', 'World', 'The weather over your drive.'],
  ['driving', 'Driving', 'Tune the feel of your next run.'],
  ['sound', 'Sound', 'The mix: radio, engine, road.'],
  ...(ownerAllowed() ? [['testing', 'Testing', 'For your own copy.'] as [string, string, string]] : []),
];
// The Credits tab (PROJECT_OC_APP_STORE.md A9): the map, the elevation, the music, the fonts and the code the game is
// built on, with their licences. In every build since 2026-12-21 (it was the iPhone app's only): the owner took the map
// credit line off the home page that day, and the map data's licence (ODbL) needs the credit where a player can find
// it, so this tab is now its home on the web too.
SET_SECTIONS.push(['credits', 'Credits', 'The map, the music, the fonts and the code the game is built on.']);

// Settings' live line under the presets: the preset the player chose ("Ultra · auto" while the governor runs it) and
// where the governor stands, read from the game twice a second while Settings is open
function GovNow({ game }: { game: Game | null }) {
  const [t, setT] = useState<[string, string]>(['', '']);
  useEffect(() => {
    if (!game) return;
    const read = () => setT((o) => { const a = game.govLabel(), b = game.govDetail(); return o[0] === a && o[1] === b ? o : [a, b]; });
    read();
    const i = setInterval(read, 500);
    return () => clearInterval(i);
  }, [game]);
  if (!t[0]) return null;
  return <span className="gov-now">Now: <b>{t[0]}</b> · {t[1]}</span>;
}

// what the graphics check measured on this device (saved by Game.benchmark), as a hint: it never picks the graphics by
// itself (a new player starts on Retro Low; owner, 2026-11-16)
function BenchHint({ graphics }: { graphics: Graphics }) {
  const open = ultraAllowed();
  const b = loadBench();
  if (!b || b.skipped || b.inconclusive) return null;
  const nearer = graphicsOf({ quality: b.quality });
  const what = `${GRAPHICS[nearer].label}${b.scale < 1 ? ` at ${Math.round(b.scale * 100)}% resolution` : ''}${b.target === 30 ? ' at a steady 30 fps' : ''}`;
  if (nearer === graphics) return <p className="help bench-hint">The graphics check says this device can run {what}.</p>;
  return <p className="help bench-hint">The graphics check says this device can run {what}. {open ? 'Pick it above if you want it.' : 'Ultra is an add-on: tap it above to see it.'}</p>;
}

// Graphics while Ultra isn't owned: the same two sides, Ultra's with its lock, and its price once this device is known to run
// it (store/ultra.ts ultraFit); a tap opens the sheet. During the free try Ultra is the pressed side, and Retro Low ends it
function UltraLocked({ trying, onUltra, onRetro }: { trying: boolean; onUltra: () => void; onRetro: () => void }) {
  const price = ultraFit() === 'good' ? ultraPrice() : '', left = tryLeft();
  return <>
    <div className="seg" role="group" aria-label="Graphics" data-n={2} data-ultra="locked" style={{ '--n': 2 } as CSSProperties}>
      <button type="button" aria-pressed={!trying} onClick={onRetro}>{GRAPHICS.retro.label}</button>
      <button type="button" aria-pressed={trying} aria-haspopup="dialog" onClick={onUltra} aria-label={trying ? 'Ultra, your free try' : `Ultra, an add-on${price ? `, ${price} once` : ''}. See what it is`}>
        <span className="u-seg">{GRAPHICS.ultra.label}{trying ? <small>{clock(left)} left</small> : <><Lock /><small>{price || 'Add-on'}</small></>}</span></button>
    </div>
    {!trying && tryUsed() && left > 0 && <p className="help" id="ultra-left">{clock(left)} of your free Ultra try is left. <button type="button" className="u-more" onClick={onUltra}>Carry on</button></p>}
  </>;
}

export interface SettingsProps {
  game: Game | null; settings: Settings; update: (p: Partial<Settings>) => void;
  sec: string; setSec: (k: string) => void; onDone: () => void; onFeedback: () => void; onRide: () => void;
  inMenu: boolean; benching: boolean; runBench: () => void; coarse: boolean; testBuild: boolean;
  /** Ultra tapped while it is locked: the choice is remembered, and the one sheet about it opens (App.tsx) */
  onUltra: () => void; onRetro: () => void;
}

export function SettingsPanel({ game, settings, update, sec, setSec, onDone, onFeedback, onRide, inMenu, benching, runBench, coarse, testBuild, onUltra, onRetro }: SettingsProps) {
  const g = graphicsOf(settings), cur = SET_SECTIONS.find(([k]) => k === sec) ?? SET_SECTIONS[0];
  const pct = (v: number) => Math.round(v * 100) + '%';
  const [, bump] = useState(0);
  const hop = !HYPERCAR_MYSTERY || !!game?.hypercarFrom;   // (the car's own key, told to whoever has the car)
  // "Clear glass" is this device's own choice (chatGlass.ts), not one of the game's saved settings: the switch reads it, and
  // follows it when a walking page's pause sheet moves it
  const [glass, setGlass] = useState(clearGlass);
  useEffect(() => {
    const f = (e: Event) => setGlass((e as CustomEvent<boolean>).detail);
    addEventListener(GLASS_EVENT, f);
    return () => removeEventListener(GLASS_EVENT, f);
  }, []);
  // the radio (music composed live in code) is reached from the drive's radio button and the B key, and here: on tunes the first
  // starred station (or the first), off turns it off. It plays while you drive, so on the menu the switch waits.
  const radioOn = !!game && game.radio.station >= 0;
  const radioSwitch = (on: boolean) => {
    if (!game) return;
    const fav = settings.radioFavs[0], i = fav ? STATIONS.findIndex((x) => x.id === fav) : 0;
    game.tuneRadio(on ? Math.max(0, i) : -1); bump((n) => n + 1);
  };
  return (
    <div className="set">
      <header className="set-head">
        <button type="button" className="set-back" aria-label="Back" onClick={onDone}><svg viewBox="0 0 8 14" width="10" height="16" aria-hidden="true"><path d="M7 1L1 7l6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
        <h2>Settings</h2>
        <button type="button" className="set-x" aria-label="Close settings" onClick={onDone}><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>
      </header>
      <div className="set-body">
        <nav className="s-rail" aria-label="Settings sections">
          {SET_SECTIONS.map(([k, t]) => <button key={k} type="button" className={'s-tab' + (sec === k ? ' on' : '')} aria-current={sec === k ? 'true' : undefined} onClick={() => setSec(k)}>{t}</button>)}
        </nav>
        <label className="s-pick">
          <span className="sr">Category</span>
          <select value={cur[0]} onChange={(e) => setSec(e.target.value)} aria-label="Settings category">
            {SET_SECTIONS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          <svg viewBox="0 0 14 8" width="14" height="8" aria-hidden="true"><path d="M1 1l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </label>
        <div className="s-main" key={cur[0]}>
          <h3 className="s-title">{cur[1]}</h3>
          <p className="s-tag">{cur[2]}</p>

          {cur[0] === 'graphics' && <section className="sgroup" id="set-graphics">
            <div className="field">{inMenu && DRIVE_TOOL && ownerAllowed() ? <DeviceTestAccess /> : <label>Graphics</label>}
              {ultraAllowed()
                ? <Seg label="Graphics" value={g} options={['retro', 'ultra'] as Graphics[]} labels={(v) => GRAPHICS[v].label} onChange={(v) => update(graphicsPatch(v))} />
                : <UltraLocked trying={tryRunning()} onUltra={onUltra} onRetro={onRetro} />}
              {/* (owner, 2026-12-28) one short line; how Ultra keeps a drive smooth, and where it stands now, are in Performance details */}
              <p className="help" id="adaptive-note">{GRAPHICS[g].blurb}</p>
            </div>
            {/* the paid Founder Edition's own (Game.hypercarEdition; owner mode counts): nobody else has flames to switch */}
            {game?.hypercarEdition === 'founder' && <Toggle label="Founder flames" help="The OC Hypercar Founder Edition's fire past 150 mph, hotter the faster you go. Looks only: it changes nothing about how the car drives." value={settings.founderFlames} onChange={(v) => update({ founderFlames: v })} />}
            <Toggle label="Clear glass" help="Chat boxes are see-through. Off: solid and dark, easier to read." value={glass} onChange={setClearGlass} />
            <Toggle label="Show frame rate" help="A small counter on screen while you drive." value={settings.showFps} onChange={(v) => update({ showFps: v })} />
            <Disclosure label="Performance details" id="perf-details">
              {g === 'ultra' && <p className="help" id="adaptive-how">If the drive stops running smoothly, the game turns effects down for a while, then back up.{game?.dev.phone && ' On a phone it runs a little lighter.'}{' '}<GovNow game={game} /></p>}
              <Toggle label="Show performance" help="How smoothly the game is running, over the drive." value={settings.showPerf} onChange={(v) => update({ showPerf: v })} />
              <BenchHint graphics={g} />
              {inMenu && <div className="row"><button type="button" className="btn" disabled={benching} onClick={runBench}>Run graphics check</button></div>}
              <p className="help">Ultra's draw distance: {QUALITY.ultra.drawDistance / 1000} km; Retro Low's: {QUALITY.low.drawDistance / 1000} km.</p>
            </Disclosure>
          </section>}

          {cur[0] === 'hud' && <section className="sgroup" id="set-hud">
            <div className="field"><label>HUD style</label><Seg label="HUD style" value={settings.hudStyle} options={['modern', 'minimal'] as HudStyle[]} labels={(v) => (v === 'modern' ? 'Modern' : 'Minimal')} onChange={(v) => update({ hudStyle: v })} />
              <p className="help">{settings.hudStyle === 'minimal'
                ? coarse ? 'Minimal tucks the extra numbers away after 4 s of just driving; a tap brings them back. The map (under 100 mph), your speed, the guidance and Pause stay.'
                  : 'Minimal tucks the icons, the map and the road away after 4 s of just driving; a tap, a key or a pad button brings them back. Speed, the guidance and Pause stay.'
                : coarse ? 'Modern keeps every control on screen; only the map steps aside past 100 mph.' : 'Modern keeps every control on screen.'}</p></div>
            <div className="field"><label>Corner window</label><Seg label="Corner window" value={settings.corner} options={['map', 'sky', 'off']} labels={(c) => (c === 'map' ? 'Road map' : c === 'sky' ? 'Sky camera' : 'Off')} onChange={(c) => update({ corner: c })} />
              <p className="help">The round window in the corner of the drive: the road map, a live sky camera, or nothing. In the drive, tap it to go between the map and the sky.{coarse && ' The map steps aside past 100 mph, and in Pursuit the heat box has that corner.'}</p></div>
            <div className="field"><label>Corner size</label><Seg label="Corner size" value={String(settings.cornerSize)} options={['0', '1', '2']} labels={(v) => ['Small', 'Medium', 'Large'][Number(v)]} onChange={(v) => update({ cornerSize: Number(v) })} /></div>
            {coarse && <ScreenSetting value={settings.screen} onChange={(v) => update({ screen: v })} />}
            {!coarse && <Toggle label="On-screen pedals (for touch screens)" help="Pedals and a steering pad on screen, for a touch screen with a mouse." value={settings.showTouch} onChange={(v) => update({ showTouch: v })} />}
          </section>}

          {cur[0] === 'world' && <section className="sgroup" id="set-world">
            <div className="field"><label>Weather</label><Seg label="Weather" value={settings.weather} options={['clear', 'cloudy', 'rain', 'fog', 'mist', 'changing'] as Weather[]} labels={(w) => ({ clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', fog: 'Fog', mist: 'Mist', changing: 'Changing' })[w]} onChange={(w) => update({ weather: w })} />
              <p className="help">This is the game's own weather, not today's forecast. Rain cuts grip by about a fifth.</p></div>
          </section>}

          {cur[0] === 'driving' && <section className="sgroup" id="set-driving">
            <Handling value={settings.handling} onChange={(h) => update({ handling: h })} />
            <div className="card ultra-real">
              <h4 className="sect">Ultra Realism</h4>
              {game?.ultraOpen ? <>
                <Toggle label="Speed effects" help="The world closes in at speed." value={settings.ultra} onChange={(v) => update({ ultra: v })} />
                {settings.ultra && <div className="sub">
                  <Toggle label="Tunnel vision" help="150+ mph" value={settings.ultraTunnel} onChange={(v) => update({ ultraTunnel: v })} />
                  <Toggle label="Camera shake" help="At high speed" value={settings.ultraShake} onChange={(v) => update({ ultraShake: v })} />
                  <Toggle label="Muffled sound" help="At high speed" value={settings.ultraMuffle} onChange={(v) => update({ ultraMuffle: v })} />
                </div>}
              </> : <p className="help locked">Opens at level 5 (you're level {game ? levelOf(game.profile.p.xp) : 1}).</p>}
            </div>
            {!coarse && <p className="fine keys">Keyboard: W/S or arrows to drive, A/D to steer, Space or Right Shift handbrake, Q/E shift for a moment (then automatic takes over), C view, N map, F use a Pursuit pickup, B radio, V look back, R reset, P pause.{hop && ' OC Hypercar in Free Drive: tap Left Shift or J (gamepad: D-pad up) to jump over the traffic ahead (Thrust Hop).'} A slide that won't start one way: many keyboards can't hold Up, Left and Space at once; use W A S D, or Right Shift for the handbrake.</p>}
            {coarse && hop && <p className="fine keys">OC Hypercar in Free Drive: tap JUMP (over GAS) to hop over the traffic ahead.</p>}
            {coarse && <p className="fine" id="gear-note">The car is automatic. Tap the gear on the speed readout for the paddles (− and +): they hold a gear for a moment, then automatic takes over.</p>}
          </section>}

          {cur[0] === 'sound' && <section className="sgroup" id="set-sound">
            <Toggle label="Radio" value={radioOn} disabled={inMenu || !game} onChange={radioSwitch} help={inMenu ? 'Plays while you drive. In the drive: the radio button or B.' : 'The game\'s own made-up stations and music. In the drive: the radio button or B.'} />
            <Range label="Radio volume" min={0} max={1} step={0.05} value={settings.music} fmt={pct} onChange={(v) => update({ music: v })} help="The in-game radio's level." />
            <Range label="Music" min={0} max={1} step={0.05} value={settings.pursuitMusic} fmt={pct} onChange={(v) => update({ pursuitMusic: v })} help="The home screen's music and Pursuit's soundtrack." />
            <Range label="Master volume" min={0} max={1} step={0.05} value={settings.master} fmt={pct} onChange={(v) => update({ master: v })} help="Everything at once." />
            <Range label="Engine" min={0} max={1} step={0.05} value={settings.engine} fmt={pct} onChange={(v) => update({ engine: v })} />
            <Range label="Road, wind and police" min={0} max={1} step={0.05} value={settings.ambient} fmt={pct} onChange={(v) => update({ ambient: v })} help="The road, the wind, and Pursuit's sirens and police radio." />
          </section>}

          {/* (the app's Credits tab shares this slot with Testing, which the app build never has) */}
          {cur[0] === 'credits' ? <Credits /> : cur[0] === 'testing' && <section className="sgroup" id="set-testing">
            <Toggle label="Owner mode (all cars unlocked, your copy only)" help="Every car in the garage to drive, without miles, cash, a level or a slot." value={settings.owner} onChange={(v) => update({ owner: v })} />
            {/* (owner, 2026-12-28: "we'll take out the option for a clock") players have no clock to set; the owner's copy keeps it here */}
            <div className="field"><label>Time of day</label><Seg label="Time of day" value={settings.time} options={['live', 'sunrise', 'day', 'sunset', 'night'] as TimeOfDay[]} labels={(t) => ({ live: 'Runs', sunrise: 'Sunrise', day: 'Day', sunset: 'Sunset', night: 'Night' })[t]} onChange={(t) => update({ time: t })} /></div>
            {/* proximity chat, step 1 (src/net/): owner mode only, off by default, a test between tabs on one device */}
            {settings.owner && <Toggle label="Proximity chat (early)" help="Text and push-to-talk voice with players near you in Free Drive. For now only between tabs on this device. Nothing goes online." value={settings.chat} onChange={(v) => update({ chat: v })} />}
            {/* (owner's brief, 2026-12-21) every test build has Ultra open; this shows what a player without the add-on sees */}
            <Toggle label="Show Ultra locked" help="Ultra graphics as somebody who hasn't bought them sees it: the lock, the price and the free try. Off, Ultra is open here." value={testLock()} onChange={(v) => { setTestLock(v); bump((n) => n + 1); }} />
            {TEST_RIDE && canTestRide(settings.owner) && <div className="field">
              <button type="button" className="btn" id="ride-loop" onClick={onRide}>Ride the loop track</button>
              <p className="fine">A ride to look at the loop: Pursuit at Heat 5, and the Golden Ribbon first thing. Nothing is saved.</p>
            </div>}
            {testBuild && <p className="fine" id="owner-test-note"><b>This is the owner’s copy: it turns owner mode on</b> every time it opens, so the OC Hypercar and every other car are ready to drive. Turn it off here for this visit, or open the game with #owner=0 in the address.</p>}
            <p className="fine">Your saved garage, cash and level stay as you earned them. A switch on this device, not a sign-in; opening the game with #owner turns it on.</p>
          </section>}
        </div>
      </div>
      <footer className="set-foot">
        <button type="button" className="set-fb" onClick={onFeedback}>Feedback</button>
        {(SITE_LINKS || IOS_APP) && <span className="set-links"><a href={(IOS_APP ? SITE : '') + 'privacy.html'} target="_blank" rel="noopener">Privacy</a><a href={(IOS_APP ? SITE : '') + 'support.html'} target="_blank" rel="noopener">Support</a></span>}
        <button type="button" className="btn primary done" onClick={onDone}>Done</button>
      </footer>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- credits (the app build)
// One scrolling panel. What it says is what the game uses: the road data's source (src/data/oc-network.json,
// tools/oc-network), the elevation the menu's credit line names, Pursuit's two tracks (owner-refs/DECISIONS.md,
// 2026-12-07) and the Home screen's, Heat 5's shout (owner-refs/audio/heat5-shout-2026-12-27), the radio (composed live in code: src/game/audio/Radio.ts), the five font families inside the app's
// page (ios-app/fonts) and the open-source code in package.json and ios-app/package.json. Links open in Safari.
const LIBS: [string, string, string, string][] = [
  ['three.js', '0.160.1', 'MIT', 'Copyright © 2010-2023 three.js authors'],
  ['React and React DOM', '18.3.1', 'MIT', 'Copyright © Facebook, Inc. and its affiliates'],
  ['Scheduler', '0.23.2', 'MIT', 'Copyright © Facebook, Inc. and its affiliates'],
  ['Capacitor (the iPhone app\'s shell)', '8.6.2', 'MIT', 'Copyright © 2017-present Drifty Co.'],
];
const FONTS: [string, string][] = [
  ['Big Shoulders Display', 'Copyright The Big Shoulders Project Authors'],
  ['Chakra Petch', 'Copyright 2018 The Chakra Petch Project Authors'],
  ['Inter', 'Copyright 2016 The Inter Project Authors'],
  ['JetBrains Mono', 'Copyright 2020 The JetBrains Mono Project Authors'],
  ['Saira Semi Condensed', 'Copyright 2016 The Saira Project Authors, with Reserved Font Name "Saira"'],
];
function Credits() {
  return (
    <section className="sgroup credits" id="set-credits" aria-label="Credits and licences">
      <div className="field"><b>Map data</b>
        <p className="help">Freeways, Anaheim streets and buildings © OpenStreetMap contributors, from Overture Maps. Available under the Open Database Licence (ODbL 1.0): <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">openstreetmap.org/copyright</a>. The roads in the game are a database derived from it.</p>
        {/* the Anaheim slice's own credit line (tools/anaheim/README.md, "Sources and licences") */}
        <p className="help">Anaheim also draws on a few street records from TomTom (ODbL), building outlines from Microsoft ML Buildings (ODbL), land cover from ESA WorldCover (CC BY 4.0) and places under CDLA Permissive 2.0, all through Overture Maps Foundation.</p>
        {/* (owner, 2026-12-28) Diamond Boulevard's credit, word for word as its Paused panel had it */}
        <p className="help">Map data: Overture Maps Foundation, derived from OpenStreetMap contributors (ODbL); Microsoft ML Buildings (ODbL); heights from USGS lidar.</p></div>
      <div className="field"><b>Elevation</b>
        <p className="help">USGS elevation data, via AWS Terrain Tiles. Building heights from USGS lidar (3DEP).</p></div>
      <div className="field"><b>Music</b>
        <p className="help">Pursuit's two tracks, "Shadow Briefing" and "Shadow Circuit", were made for the game by its creator with ElevenLabs. The Home screen's track, "Midnight Grid", was made the same way. Heat 5's shouted radio warning: our own words, AI voices by ElevenLabs. The radio's stations are original.</p></div>
      <div className="field"><b>Simulated, not live</b>
        <p className="help">Traffic and weather are simulated, and so are the clock and the venues' crowds. The cars, their badges and everything you see are the game's own.</p></div>
      <div className="field"><b>Fonts</b>
        <p className="help">Under the SIL Open Font License 1.1 (<a href="https://openfontlicense.org" target="_blank" rel="noopener noreferrer">openfontlicense.org</a>):</p>
        <ul className="credits-list">{FONTS.map(([n, c]) => <li key={n}><b>{n}</b> · {c}</li>)}</ul></div>
      <div className="field"><b>Open-source code</b>
        <p className="help">Under the MIT License: permission is granted, free of charge, to use, copy, modify and distribute the software, provided the copyright notice and this permission notice are included; the software is provided "as is", without warranty of any kind.</p>
        <ul className="credits-list">{LIBS.filter(([n]) => IOS_APP || !/^Capacitor/.test(n)).map(([n, v, l, c]) => <li key={n}><b>{n}</b> {v} · {l} · {c}</li>)}</ul></div>
    </section>
  );
}
