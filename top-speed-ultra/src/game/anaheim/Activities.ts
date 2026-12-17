import type { Board } from '../bests';
import type { ActivityRoute } from './ActivityRoutes';

export interface ActivityView {
  route: ActivityRoute;
  phase: 'return' | 'ready' | 'driving' | 'photo' | 'complete';
  target: string;
  metres: number;
  turn: number;
  elapsed: number;
  waiting: boolean;
  waited: number;
  reward: number;
  best: number | null;
  record: boolean;
  board: string;
  index: number;
  stopped: boolean;
}

export const activityReward = (route: ActivityRoute) =>
  route.kind === 'delivery' ? 80 : route.kind === 'sprint' ? 45 : 20;

const key = (id: string, board: Board) => 'oc.anaheim.time.v1.' + id + '.' + board;

export function activityBest(id: string, board: Board): number | null {
  try {
    const ms = Number(localStorage.getItem(key(id, board)));
    return Number.isSafeInteger(ms) && ms > 0 ? ms / 1000 : null;
  } catch { return null; }
}

// A checkpoint is advanced only by the driving simulation. Pause, loading,
// a slow display and time spent framing a picture cannot move the clock.
export class ActivityRun {
  phase: ActivityView['phase'] = 'ready';
  index = 0;
  elapsed = 0;
  private waiting = false;
  private waited = 0;
  private travelled = 0;
  private eligible = true;
  private paid = false;
  private record = false;
  private best: number | null;
  private readonly minimum: number;
  constructor(readonly route: ActivityRoute, private readonly board: Board) {
    this.best = route.kind === 'sprint' ? activityBest(route.id, board) : null;
    let distance = 0;
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i-1], b = route.points[i];
      distance += Math.hypot(a.x-b.x,a.z-b.z);
    }
    this.minimum = Math.max(20, distance * .72);
  }
  get target() { return this.route.points[this.index]; }
  get finished() { return this.phase === 'complete'; }

  view(p: {x:number; z:number; psi:number; vx:number; vy:number}): ActivityView {
    const {x,z,label} = this.target, dx=x-p.x, dz=z-p.z;
    const relative = p.psi - Math.atan2(dx,dz);
    return {
      route:this.route, phase:this.phase, index:this.index, target:label,
      turn:Math.atan2(Math.sin(relative),Math.cos(relative)), metres:Math.round(Math.hypot(dx,dz)),
      elapsed:this.elapsed, waiting:this.waiting, waited:this.waited,
      stopped:Math.hypot(p.vx,p.vy) < 1.4,
      best:this.best, record:this.record, reward:this.paid ? activityReward(this.route) : 0,
      board:!this.eligible ? 'Unranked' : this.board === 'open' ? 'Open' : 'Unleashed',
    };
  }

  step(dt:number, p:{x:number; z:number; vx:number; vy:number; psi:number}, throttle:number,
       earnCap:number, eased:boolean, continued:boolean, red=false) {
    if (this.finished || dt <= 0) return;
    // An in-drive retry guides back to the first marker. The trip back
    // earns no timed distance and does not arm a run from the wrong end.
    if (this.phase === 'return') {
      const a=this.route.points[0];
      if (Math.hypot(p.x-a.x,p.z-a.z)<14 && Math.cos(p.psi-a.h)>.7 && Math.hypot(p.vx,p.vy)<1) this.phase='ready';
      return;
    }
    if (eased || continued) this.eligible = false;
    if (this.phase === 'ready') {
      if (throttle <= .05 && Math.abs(p.vx) < .5) return;
      this.phase = 'driving';
      this.index = 1;
    }
    // A genuine red-light stop earns neither distance nor time. Resume on
    // green or as soon as the driver moves, even while the light is red.
    this.waiting = red && this.route.kind === 'sprint' && p.vx*p.vx+p.vy*p.vy < .01;
    if (this.waiting) { this.waited += dt; return; }
    this.elapsed += dt;
    this.travelled += dt * Math.max(0, Math.min(p.vx, earnCap || Infinity));
    const point = this.target, last = this.index === this.route.points.length-1;
    const near = Math.hypot(point.x-p.x,point.z-p.z) <= (last && this.route.kind === 'sprint' ? 13 : 25);
    if (this.phase === 'photo' && (!near || Math.hypot(p.vx,p.vy) >= 1.4)) this.phase = 'driving';
    if (!near) return;
    if (!last) { this.index++; return; }
    if (this.travelled < this.minimum) return;
    if (this.route.kind === 'sprint') {
      if (p.vx <= 0 || Math.cos(p.psi-point.h) < .4) return;
    } else {
      if (Math.hypot(p.vx,p.vy) >= 1.4) return;
      if (this.route.kind === 'photo') { this.phase = 'photo'; return; }
    }
    this.phase = 'complete';
  }

  shutter() {
    if (this.phase !== 'photo') return false;
    this.phase = 'complete';
    return true;
  }

  settle(continued: boolean) {
    if (!this.finished || this.paid || continued || this.travelled < this.minimum) return 0;
    this.paid = true;
    if (this.route.kind === 'sprint' && this.eligible) {
      const ms = Math.round(this.elapsed * 1000);
      if (ms > 0 && (!this.best || ms / 1000 < this.best)) {
        try {
          localStorage.setItem(key(this.route.id, this.board), String(ms));
          this.best = ms/1000;
          this.record = true;
        } catch { /* Storage is optional. Only report a best if it was saved. */ }
      }
    }
    return activityReward(this.route);
  }

  // Paint into the existing heading-up map, clamping off-map targets to
  // its rim. Only the next destination is marked on the street grid.
  map(g:CanvasRenderingContext2D, tx:(x:number,z:number)=>[number,number], w:number, dpr:number) {
    if (this.finished) return;
    const [x,y]=tx(this.target.x,this.target.z);
    const dx=x-w/2,dy=y-w/2,k=Math.min(1,(w*.43)/Math.max(1,Math.hypot(dx,dy)));
    g.save();
    g.translate(w/2+dx*k,w/2+dy*k);
    g.fillStyle='#6ff7de'; g.strokeStyle='#030915'; g.lineWidth=1.6*dpr;
    g.beginPath(); g.arc(0,0,6*dpr,0,2*Math.PI); g.fill(); g.stroke();
    g.fillStyle='#030915'; g.fillRect(-2*dpr,-2*dpr,4*dpr,4*dpr);
    g.restore();
  }
}
