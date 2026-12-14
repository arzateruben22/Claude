// Per-drive goals use the run's actual passes, combo and fast streak. They don't write scores, earnings or records.
const GAP_SECONDS = 3;
export const ESCAPE_METRES = 80;

export class RunHighlights {
  combo = 1;
  goals = 0;
  evaded = 0;
  private pressed = false;
  private gapTime = 0;
  private passGoal = false;
  private speedGoal = false;
  private chainGoal = false;

  // Reach the targets in any order. Return only a new completion, never another for repeating the same feat.
  chase(passes: number, fast: number, combo: number) {
    this.combo = Math.max(combo, this.combo);
    let label = '';
    if (!this.passGoal && passes >= 3) { this.passGoal = true; this.goals++; label = '3 clean passes'; }
    if (!this.speedGoal && fast >= 10) { this.speedGoal = true; this.goals++; label = '10 s over 100 mph'; }
    if (!this.chainGoal && this.combo >= 3) { this.chainGoal = true; this.goals++; label = '×3 combo'; }
    if (!label) return '';
    return this.goals === 3 ? 'All 3 goals complete' : `${label} · ${this.goals}/3`;
  }
  goal(passes: number, fast: number) {
    if (!this.passGoal) return `Passes ${passes}/3`;
    if (!this.speedGoal) return `100+ ${Math.floor(fast)}/10s`;
    if (!this.chainGoal) return 'Combo ×3';
    return '3/3 goals';
  }
  next() {
    if (!this.passGoal) return '3 clean passes';
    if (!this.speedGoal) return '100+ mph for 10 s';
    return this.chainGoal ? '' : 'Reach a ×3 combo';
  }

  // First get a unit on your bumper. Then keep every unit away for three continuous seconds. A fork or traffic
  // can break line of sight, a single frame between roads can't. A fresh pursuit is needed for another escape.
  evade(dt: number, near: number, forward: boolean) {
    if (near >= 0 && near < 25) this.pressed = true;
    if (!this.pressed) return false;
    this.gapTime = forward && (near < 0 || near > ESCAPE_METRES) ? this.gapTime + dt : 0;
    if (this.gapTime < GAP_SECONDS) return false;
    this.cancelGap();
    this.evaded++;
    return true;
  }
  // The HUD reads the simulation clock. A broken gap returns to the
  // distance cue, a completed or cancelled one returns to the run goal.
  get escapeLeft() { return this.pressed ? Math.max(0, GAP_SECONDS - this.gapTime) : 0; }
  get escapeProgress() { return this.gapTime / GAP_SECONDS; }
  cancelGap() { this.pressed = false; this.gapTime = 0; }

  cleanMiles = 0;
  bestClean = 0;
  private hits = 0;
  // Free Drive's clean mile. Break the stretch on a counted collision or a wrong-way turn. Stopping is fine.
  cruise(metres: number, hits: number, wrongWay: boolean) {
    if (wrongWay || hits !== this.hits) {
      this.hits = hits;
      this.cleanMiles = 0;
      return 0;
    }
    const before = Math.floor(this.cleanMiles);
    this.cleanMiles += metres / 1609.344;
    this.bestClean = Math.max(this.bestClean, this.cleanMiles);
    const miles = Math.floor(this.cleanMiles);
    return miles > before && (miles === 1 || miles % 5 === 0) ? miles : 0;
  }
}
