import {adFree} from '../ultra/wallet';
// The iPhone app's ads, as one lazy chunk (src/ui/App.tsx loads it only when IOS_APP; a web build has no such chunk).
// PROJECT_OC_ADS.md is the design; CLAUDE.md "Ads" the rule:
//   - Free Drive: in-world freeway billboards (billboards.ts), no interruptions. Not in Pursuit, not on the menu's drive.
//   - Pursuit: after a bust, an opt-in card "Watch an ad to continue the chase", once per run, with "No thanks". A full
//     view continues the chase; that run leaves the leaderboard and the bests and earns nothing more (Game.ts). No ad
//     available: the card says so and the run ends as it stood. Never in Free Drive, never mid-run.
//   - After every 5th finished run: one full-screen ad, on the results screen only, after they have been up a moment
//     (owner, 2026-12-23; fifth-run.ts the rule, results-ad.ts the moment). Never for anyone who has bought anything.
//   - Remove ads (the store's `remove-ads`, grant `no-ads`): the boards show the game's own art, the card never shows,
//     no ad is requested and the tracking pre-prompt is never shown.
//   - Tracking: our own short pre-prompt once, before the first ad request; then Google's consent where it applies and
//     Apple's "Allow tracking?" prompt. Personalized ads only when allowed; non-personalized for everyone else.
//   - No ad company yet (the app's first version; owner, 2026-12-28): `provider` is null, so no full-screen ad, no continue card and no
//     tracking question; the boards keep our own house and sponsor art. Our practice ads are in our own tests' build only.
//   - Ads never give credits, XP, score or anything that changes driving.
import { useEffect, useRef, useState } from 'react';
import { adHooks } from './hooks';
import type { AdProvider, Consent } from './provider';
import { TEST_ADS } from './test-provider';
import { OUR_TESTS } from '../platform';
import { ADMOB, admobReady } from './admob';
import { ART, adSlots, boardImagesReady } from './creatives';
import { Atlas, Billboards, placeBoards, LOG_KEY } from './billboards';
import type { Board } from './billboards';
import { has } from '../store/entitlements';
import { resultsAd } from './results-ad';

export const NO_ADS = 'no-ads';
const CONSENT_KEY = 'ocu.ads.consent';
const REACH: Record<string, number> = { low: 900, medium: 1300, high: 1400, ultra: 1400 };

type Saved = Consent & { at: string };
function loadConsent(): Saved | null { try { const v = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null'); return v && typeof v.tracking === 'string' ? v : null; } catch { return null; } }

// the main menu is up (and the loading screen gone): the pre-prompt's moment
function useMenuShown() {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setInterval(() => setOn(!!document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen')), 400); return () => clearInterval(t); }, []);
  return on;
}

type Card = null | 'offer' | 'loading' | 'showing' | 'nofill';

export default function AdLayer() {
  const screen = useMenuShown() ? 'menu' : 'other';
  const provider = useRef<AdProvider | null>(admobReady() ? ADMOB : OUR_TESTS ? TEST_ADS : null).current;
  const [noAds, setNoAds] = useState(() => has(NO_ADS) || adFree());
  const [consent, setConsent] = useState<Saved | null>(loadConsent);
  const [ask, setAsk] = useState(false);
  const [card, setCard] = useState<Card>(null);
  const [why, setWhy] = useState('');       // the card's heading, where it was not a bust (the SWAT wall)
  const boards = useRef<Billboards | null>(null);
  const hd = useRef<boolean | null>(null);
  const ready = useRef<Promise<boolean> | null>(null);
  const live = useRef({ noAds, consent });
  live.current = { noAds, consent };

  // Remove ads bought (or restored, or refunded) in the store: checked once a second, cheaply
  useEffect(() => { const t = setInterval(() => { const v = has(NO_ADS) || adFree(); setNoAds((o) => (o === v ? o : v)); }, 1000); return () => clearInterval(t); }, []);
  // the full-screen ad on the results screen after every 5th run
  const fifth = useRef<ReturnType<typeof resultsAd> | null>(null);
  useEffect(() => { if (!provider) return; const f = fifth.current = resultsAd(provider, () => !!live.current.consent); return f.stop; }, [provider]);
  // a consent answered before: start the SDK with it
  useEffect(() => { if (provider && consent && !noAds) void provider.init(consent).then(() => fifth.current?.prepare(), () => undefined); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // the boards: built once the game has its network, rebuilt when the graphics tier crosses Low/Medium <-> High/Ultra
  useEffect(() => {
    let alive = true, placed: Board[] | null = null;
    const paint = (b: Billboards) => {
      const ads = !live.current.noAds;
      // (the sponsors on every other board, owner 2026-12-15; Remove ads shows the game's own art instead)
      b.slotCreative = ads ? adSlots(8) : Array.from({ length: 8 }, (_, i) => ART[i % ART.length]);
      b.atlas.paint(b.slotCreative, ads ? provider?.label ?? 'Ad' : null);
    };
    const setup = () => {
      const g = adHooks.game;
      if (!alive) return;
      if (!g) { setTimeout(setup, 500); return; }
      const t0 = performance.now();
      placed = placed ?? placeBoards(g.net);
      const placeMs = performance.now() - t0;
      adHooks.frame = (dt) => {
        const q = g.quality(), isHd = q === 'high' || q === 'ultra';
        if (hd.current !== isHd || !boards.current) {
          if (boards.current) { g.adopt(boards.current.group, false); boards.current.dispose(); }
          hd.current = isHd;
          const b = new Billboards(placed!, new Atlas(isHd), !isHd);
          paint(b); boards.current = b; g.adopt(b.group, true);
          void boardImagesReady().then(() => { if (alive && boards.current === b) paint(b); });
          (b as unknown as { painted: boolean }).painted = live.current.noAds;
        }
        const b = boards.current!;
        if ((b as unknown as { painted: boolean }).painted !== live.current.noAds) { paint(b); (b as unknown as { painted: boolean }).painted = live.current.noAds; }
        const free = g.run() === 'free';
        b.counting = free && !g.paused() && !live.current.noAds;
        b.frame(dt, g.camera, g.player(), REACH[q] ?? 1300, g.daylight(), free);
      };
      // test hooks (tests/app-build.mjs group `ads`): the boards, the counts, the consent, the provider
      (window as unknown as { __ads: unknown }).__ads = {
        provider: provider?.id ?? null, label: provider?.label ?? 'Ad', placeMs, slots: () => boards.current?.slotCreative.map((c) => c.kind) ?? [],
        boards: () => placed!, near: () => boards.current?.near ?? [], view: (b: Board) => boards.current?.view(b, g.camera), budget: () => { const p = g.player(); return boards.current?.budget(p.x, p.z); },
        log: () => boards.current?.log ?? JSON.parse(localStorage.getItem(LOG_KEY) ?? 'null'),
        group: () => boards.current?.group ?? null, noAds: () => live.current.noAds, consent: () => live.current.consent,
        run: () => fifth.current?.state() ?? null,
        card: () => document.querySelector('.ad-card')?.getAttribute('data-phase') ?? null,
      };
    };
    setup();
    return () => { alive = false; adHooks.frame = null; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // the pre-prompt: once, on the menu, before any ad is asked for (never with Remove ads)
  useEffect(() => { if (provider && screen === 'menu' && !consent && !noAds) setAsk(true); }, [screen, consent, noAds]);

  // Pursuit's bust: offer the continue card (the game holds until it is answered); false lets the run end now
  useEffect(() => {
    if (!provider) return;
    adHooks.bust = (w = '') => {
      if (live.current.noAds || !live.current.consent) return false;   // (no ad without the tracking answer first)
      ready.current = provider.loadRewarded();
      setCard('offer'); setWhy(w);
      return true;
    };
    return () => { adHooks.bust = null; };
  }, [provider]);

  async function answer() {
    setAsk(false);
    if (!provider) return;
    const ump = await provider.consent();
    const t = await provider.requestTracking();
    const c: Saved = { tracking: t, personalized: t === 'authorized' && ump.canPersonalize, umpRequired: ump.required, at: new Date().toISOString() };
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(c)); } catch { /* asked again next time */ }
    setConsent(c); live.current.consent = c;   // (at once: the next line may be over before React draws again)
    await provider.init(c);
    fifth.current?.prepare();
  }
  async function watch() {
    if (!provider) return;
    setCard('loading');
    const ok = await (ready.current ?? provider.loadRewarded());
    if (!ok) { setCard('nofill'); return; }
    setCard('showing');
    adHooks.run.watched = true;
    const r = await provider.showRewarded();
    setCard(null);
    if (r === 'rewarded') adHooks.game?.continueChase(); else adHooks.game?.endBusted();
  }
  const decline = () => { setCard(null); adHooks.game?.endBusted(); };

  return (
    <>
      {provider && ask && (
        <div className="overlay ad-ask" role="dialog" aria-modal="true" aria-labelledby="ad-ask-h">
          <div className="panel narrow">
            <h2 id="ad-ask-h">Ads in OC Ultra</h2>
            <p>The game is free. In the app, some freeway billboards in Free Drive show ads, and after the police stop you in Pursuit you can choose to watch one to keep the chase going. After every fifth finished run, one full-screen ad can show on the results screen. Never during a drive, and never once you have bought anything.</p>
            <p>Next, your iPhone asks whether OC Ultra may track you across other companies' apps and websites. <b>Allow</b>: the ads may be picked for you. <b>Ask App Not to Track</b>: you still see ads, just not personalized ones.</p>
            <p className="muted">Either answer changes nothing in the game. You can change it any time in Settings &gt; Privacy &amp; Security &gt; Tracking. The Founders Package in the store (the colours for every car) also turns the ads off.</p>
            <div className="row"><button className="btn primary" autoFocus onClick={() => void answer()}>Continue</button></div>
          </div>
        </div>
      )}
      {provider && card && card !== 'showing' && (
        <div className="overlay ad-card-wrap" role="dialog" aria-modal="true" aria-labelledby="ad-card-h">
          <div className="panel narrow ad-card" data-phase={card}>
            <p className="ad-tag">{provider.label}</p>
            <h2 id="ad-card-h">{why || 'Busted'}</h2>
            {card === 'nofill' ? <>
              <p>No ad is available right now. Nothing is lost: the run ends as it stood, on the leaderboard as usual.</p>
              <div className="row"><button className="btn primary" autoFocus onClick={decline}>See results</button></div>
            </> : <>
              <p className="ad-card-q">Watch an ad to continue the chase?</p>
              <ul className="ad-card-terms">
                <li>Once per run. You pick up from just {why ? 'past the wall' : 'before the bust'}, with the heat as it was.</li>
                <li>A continued run goes on no leaderboard and counts for no best.</li>
                <li>It earns no cash, XP or miles after the continue.</li>
              </ul>
              <div className="row">
                <button className="btn" onClick={decline} disabled={card === 'loading'}>No thanks</button>
                <button className="btn primary" autoFocus onClick={() => void watch()} disabled={card === 'loading'}>{card === 'loading' ? 'Loading the ad…' : 'Watch ad'}</button>
              </div>
            </>}
          </div>
        </div>
      )}
    </>
  );
}
