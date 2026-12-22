// A Cops & Robbers round while you are out of the car (Diamond Boulevard): what the game hands the walking page so the
// one clock, the one set of rules (copsRobbers.ts) and the one paint (splash.ts) go on across both pages. The page runs
// it once a step from its own loop and says where the two sides are; the game keeps the score.
import type { Body, Splash, SplashEvent } from './splash';

export interface FootRound {
  readonly splash: Splash;
  /** the round is on: not over, not left */
  live(): boolean;
  /** you can move (not on the step out of the car or back in) */
  out(): boolean;
  /** seconds after you got out that the computer gets out of its car */
  eta(): number;
  /** the SPLASH button (or F, Enter, the pad's right bumper, a click) went down or up */
  press(down: boolean): void;
  readonly held: boolean;
  /**
   * one step, game coordinates. `it`: the computer (null: not in the lot yet). `here`: it is on foot and can be splashed.
   * `clear`: nothing solid between the two. `gate`: it has no way in, so the Cop waits at the lot entrance instead
   * (TagRules.footStep). The list is reused
   */
  step(dt: number, you: Body, it: Body | null, here: boolean, clear: boolean, gate: boolean): readonly SplashEvent[];
  /** set by the page: runs the round ahead by one step (tests), and where the computer is */
  page: { step(dt: number): void; away(): number; phase(): string; at(): { x: number; z: number } } | null;
}
