// Service ends at the scheduled hour. Keep a clear route until the player
// has walked past the threshold, including when they take over on the stick.
import { distTo, type Collider } from './collide';
import { RADIUS } from './walkgrid';
import type { P2 } from './geom';
import type { Player } from './player';

export class LastCall {
  active = false;
  private path: Player['path'] = null;
  private hit = { d:0, nx:0, nz:0 };
  constructor(private player:Player, private doors:Collider[], private inside:(x:number,z:number)=>boolean) {}

  private clear() {
    const { x,z } = this.player;
    if (this.inside(x,z)) return false;
    for (const door of this.doors) if (distTo(door,x,z,this.hit).d < RADIUS+0.35) return false;
    return true;
  }

  // Start once per closing. A live-clock minute tick must never take back
  // control or reissue the route after a detour.
  closing(wasOpen:boolean, open:boolean) {
    if (open) {
      if (this.guiding) this.player.path = null;
      this.path = null;
      this.active = false;
    } else if (wasOpen && !this.clear()) {
      this.active = true;
      return true;
    }
    return false;
  }
  walk(x:number,z:number,via?:P2[]) {
    const route = this.player.goTo(x,z,null,via);
    this.path = this.player.path;
    return route;
  }
  get guiding() { return !!this.path && this.player.path === this.path; }
  // Relock on the first safe walking step, without changing the player's pose.
  left() {
    if (!this.active || !this.clear()) return false;
    this.active = false;
    return true;
  }
}
