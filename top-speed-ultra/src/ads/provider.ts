// The ad seam (the iPhone app build only; PROJECT_OC_ADS.md). Shaped like the store's payment seam
// (src/store/payments.ts PaymentProvider, src/store/iap.ts): the game asks ONE interface for everything an ad needs, and
// the provider behind it changes without the game changing.
//
//   AdProvider     the rewarded continue in Pursuit, the full-screen ad after every 5th run, the tracking status, consent. Two providers:
//                    TEST_ADS (test-provider.ts): labelled "Test ad", our own house creatives, no network. Used
//                      everywhere until the owner's AdMob account and a Mac exist (today: always).
//                    ADMOB (admob.ts): Google AdMob through the Capacitor plugin @capacitor-community/admob 8.5.1
//                      (the Capacitor 8 line; 9.x needs Capacitor 9). A stub until the plugin is installed on the Mac
//                      and the owner's ad unit ids replace the TODOs; it then serves rewarded video and interstitials.
//   BoardSupply    what the Free Drive billboards show. AdMob does not serve in-world 3D billboards (its formats are
//                    banner, interstitial, rewarded, rewarded interstitial, app open and native, each drawn by its own
//                    SDK view), so boards have their own supply: house ads (our own things, labelled "Ad"), direct-sold
//                    local sponsors (a flat monthly fee; the owner's art goes in SPONSORS), or an intrinsic in-game ad
//                    network later (Anzu, Admix, Frameplay: PROJECT_OC_ADS.md part 3). Each returns canvas creatives.
//
// Rules (CLAUDE.md "Ads"): an ad never gives credits, XP, score or anything that changes driving; every board face, the
// continue card and the full-screen ad say "Ad" (or "Test ad"); a full-screen (interstitial) ad only on the results screen
// after every 5th finished run, never for anyone who has bought anything (owner, 2026-12-23; fifth-run.ts); non-personalized
// ads for anyone who declines tracking; our own brands only in our creatives.

/** Apple's App Tracking Transparency status, as the plugin reports it ('unavailable': no plugin, as in a browser) */
export type Tracking = 'authorized' | 'denied' | 'notDetermined' | 'restricted' | 'unavailable';

export interface Consent {
  tracking: Tracking;
  /** personalized ads only when tracking is authorized AND (where Google's consent applies) consent was given */
  personalized: boolean;
  /** Google's consent message (UMP) was required where the player is (the EEA, the UK, Switzerland, some US states) */
  umpRequired: boolean;
}

export type RewardedResult = 'rewarded' | 'skipped' | 'failed';
/** 'closed': shown and closed; 'store': closed by its "Remove ads" link; 'failed': never came up */
export type InterstitialResult = 'closed' | 'store' | 'failed';

export interface AdProvider {
  id: 'test' | 'admob';
  /** the label every ad surface carries for this provider: "Test ad" or "Ad" */
  label: string;
  /** Google's consent (UMP) first, where required: returns whether it was required and whether ads may be personalized */
  consent(): Promise<{ required: boolean; canPersonalize: boolean }>;
  /** Apple's tracking status, without asking */
  trackingStatus(): Promise<Tracking>;
  /** show Apple's "Allow tracking?" prompt (only after our pre-prompt; iOS shows it once per install) */
  requestTracking(): Promise<Tracking>;
  /** start the SDK with the player's answers; non-personalized requests unless consent.personalized */
  init(consent: Consent): Promise<void>;
  /** load one rewarded ad; false when none is available (no fill, offline, not set up) */
  loadRewarded(): Promise<boolean>;
  /** show the loaded rewarded ad: 'rewarded' only for a full view */
  showRewarded(): Promise<RewardedResult>;
  /** load one full-screen ad for the results screen after every 5th run; false when none is available */
  loadInterstitial(): Promise<boolean>;
  /** show it, and settle once it has closed. `removeAds`: the store sells an item that takes the ads away (a provider that
   *  draws its own ad may offer a link to it) */
  showInterstitial(o: { removeAds: boolean }): Promise<InterstitialResult>;
}

/** one billboard creative, drawn into its atlas slot (3.2 : 1) */
export interface Creative {
  id: string;
  /** who it advertises: 'house' (our own things), 'sponsor' (a direct-sold local business), 'network', or 'art' (not an ad) */
  kind: 'house' | 'sponsor' | 'network' | 'art';
  /** for reporting */
  advertiser: string;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void;
}

export interface BoardSupply {
  id: 'house' | 'sponsor' | 'network';
  /** up to n creatives for the boards; an empty list leaves the house ads up */
  creatives(n: number): Promise<Creative[]>;
}
