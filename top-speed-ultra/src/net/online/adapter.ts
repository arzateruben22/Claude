// Private test entry point. Inject into a running game only after explicit
// admission to a Free Drive room. No import from the shipped game.
import { Vector3 } from 'three';
import type { Game } from '../../game/Game';
import { RADII } from '../proximity';
import { DriveClient, type Admission, type PeerPose, type Snapshot, type Vehicle } from './session';
import { GhostFleet } from './ghosts';
import { localHeight, roadPose } from './elevation';
import { hasRaceTune } from '../../game/cars';
import { TUNE_WORDS } from './words';

export type Command =
  | {type:'state'|'reset';packet:Snapshot}
  | {type:'block'|'remove';id:string}
  | {type:'report';id:string;why:'abuse'|'cheating'|'other'}
  | {type:'leave'};

// The test adapter is an isolated bundle. It cannot import the actual game's
// mutable floating origin or read its mode through a second Game singleton.
type DriveState = {
  mode:string; over:boolean; streetChase?:unknown; outing?:unknown; ghostRun?:unknown;
  car:{root:{position:{x:number;z:number}}};
};
function free(game:Game) {
  const g=game as unknown as DriveState;
  return g.mode==='free' && !g.over && !game.inAttract && !game.venue() && !game.errand &&
    !g.outing && !g.streetChase && !g.ghostRun &&
    !game.tagState();                             // a Cops & Robbers round: scored, against the computer, and in Free Drive by its mode
}

export class DriveAdapter {
  readonly client:DriveClient;
  readonly fleet=new GhostFleet();
  private mounted=false;
  private closed=false;
  private pendingReset=false;
  private unwatch:(()=>void)[]=[];
  private ui?:DriverControls;
  private hidden=new Set<string>();
  private origin={x:NaN,z:NaN};
  constructor(private game:Game, vehicle:Vehicle, private send:(command:Command)=>void) {
    this.client=new DriveClient(vehicle);
  }
  async join(request:Admission, testEnabled=false, code?:string) {
    if (this.closed || !free(this.game) || !await this.client.join(request,'free',testEnabled,code)) return false;
    if (!free(this.game)) { this.close(); return false; }
    this.game.adopt(this.fleet.group,true);
    this.ui=new DriverControls(this.client.host,this.send);
    this.mounted=true;
    this.fair();
    // Observe only these two game-authored moves in the injected build.
    // Ordinary placement, an untrusted packet or a large delta can never
    // declare a reset. The game keeps its exact implementation and timing.
    const game=this.game as unknown as {resetCar():void; rejoin():void};
    for (const name of ['resetCar','rejoin'] as const) {
      const own=Object.getOwnPropertyDescriptor(game,name), original=game[name];
      if (typeof original!=='function') continue;
      const observe=()=>{ original.call(game); this.pendingReset=true; };
      game[name]=observe;
      this.unwatch.push(()=>{
        if (game[name]!==observe) return;
        if (own) Object.defineProperty(game,name,own);
        else Reflect.deleteProperty(game,name);
      });
    }
    return true;
  }
  // The paid cars' race tune, for as long as the room lasts. The physics numbers and the hypercar's own jump change;
  // the car on screen is left alone. The run's own mode stays Free Drive.
  private fair() {
    const tune=this.client.tune!;
    this.ui?.notice(TUNE_WORDS[tune]);
    const g=this.game as unknown as {driving:string;applyCarChoice?(mode:string):void;configureCar?():void;
      setHyper?(live:boolean):void;hyper?:{live:boolean};ev?:{hud?(h:object):void}};
    if (tune!=='race' || typeof g.applyCarChoice!=='function' || !hasRaceTune(g.driving)) return;
    const jump=g.hyper?.live===true;
    const numbers=(mode:string)=>{
      const own=Object.getOwnPropertyDescriptor(g,'configureCar');
      g.configureCar=()=>{};
      try { g.applyCarChoice!(mode); }
      finally { if (own) Object.defineProperty(g,'configureCar',own); else Reflect.deleteProperty(g,'configureCar'); }
    };
    numbers('survival');
    // The speedometer's chip says which tune the car runs. It goes by the mode, so it is told here.
    const ev=g.ev, show=ev?.hud;
    if (ev && show) {
      const chip=ev.hud=h=>show.call(ev,{...h,tune:'Race tune'});
      this.unwatch.push(()=>{ if (ev.hud===chip) ev.hud=show; });
    }
    // A run started since then has already put its own tune on.
    this.unwatch.push(()=>{ if (free(this.game)) { numbers('free'); if (jump) g.setHyper?.(true); } });
  }
  receive(value:unknown, now:number) {
    if (this.closed || !this.mounted || !value || typeof value!=='object') return false;
    const m=value as Record<string,unknown>;
    switch (m.type) {
      case 'pong':
        if (typeof m.sent!=='number'||typeof m.at!=='number') return false;
        this.client.ping(m.sent,m.at,now);
        return true;
      case 'state':
      case 'reset':
        if (this.hidden.has((m.packet as {id:string}|undefined)?.id??'')) return false;
        return this.client.receive(m.packet,now,m.type==='reset');
      case 'left':
      case 'ok':
        if (typeof m.id!=='string') return false;
        if (m.type==='ok') {
          if (m.action==='report') { this.ui?.notice('Report sent.'); return true; }
          if (m.action!=='block' && m.action!=='remove') return false;
          this.ui?.notice(m.action==='block'?'Driver blocked.':'Driver removed.');
          this.hidden.add(m.id);
        }
        this.client.leave(m.id);
        this.ui?.drop(m.id);
        return true;
      case 'error':
        if (m.action==='report') this.ui?.notice(m.reason==='rate'
          ? 'Please wait before reporting again.' : m.reason==='reported' ? 'You already reported this driver.' : 'Could not confirm your report. Try again.');
        if (m.action==='block') this.ui?.notice(m.reason==='storage'
          ? 'Block applies in this room only. Could not save it.' : 'Could not block this driver. Try again.');
        if (m.action==='remove') this.ui?.notice('Could not remove this driver.');
        this.client.refused(m.correction,m.disconnect===true);
        if (m.disconnect===true) this.close(false);
        return true;
      default: return false;
    }
  }
  // Called by the test runner after the game's own reset or freeway rejoin.
  // It consumes a normal 10 Hz slot. The server decides whether to accept it.
  reset(now:number) {
    if (this.closed || !this.mounted || !free(this.game)) return false;
    this.pendingReset=true;
    this.publish(now);
    return true;
  }
  private publish(now:number) {
    const p=this.game.phys;
    const sign=p.vx<0?-1:1;
    const v=sign*Math.hypot(p.vx,p.vy);
    const travel=Math.abs(v)<.01?p.psi:p.psi+Math.atan2(sign*p.vy,sign*p.vx);
    const packet=this.client.send(now,{...roadPose(this.game),h:p.psi,travel,v});
    if (!packet) return;
    this.send({type:this.pendingReset?'reset':'state',packet});
    this.pendingReset=false;
  }
  frame(now:number,dt:number):PeerPose[] {
    if (this.closed || !this.mounted) return [];
    const g=this.game;
    if (!free(g)) { this.close(); return []; }
    if (!g.isPaused) this.publish(now);
    const base=(g as unknown as DriveState).car.root.position;
    // The visible car can lag its 120 Hz physics by one step. At high
    // speed that is over a metre. Keep the established origin until a
    // real rebase, and refine the estimate below half a metre per step.
    const x=Math.round(g.phys.x-base.x), z=Math.round(g.phys.z-base.z);
    if (!Number.isFinite(this.origin.x) || Math.abs(x-this.origin.x)>2 || Math.abs(z-this.origin.z)>2 ||
        Math.hypot(g.phys.vx,g.phys.vy)<55) {
      this.origin.x=x;
      this.origin.z=z;
    }
    const peers=this.client.sample(now).filter(p=>Math.hypot(p.x-g.phys.x,p.z-g.phys.z)<=RADII.text);
    for (const p of peers) p.y=localHeight(g,p);
    this.fleet.update(peers,Math.min(Math.max(dt,0),.1),this.origin);
    this.ui?.update(peers,g,this.origin);
    return peers;
  }
  close(notify=true) {
    if (this.closed) return;
    this.closed=true;
    for (const remove of this.unwatch) remove();
    this.unwatch.length=0;
    if (this.mounted) this.game.adopt(this.fleet.group,false);
    this.ui?.dispose();
    this.fleet.dispose();
    const joined=!!this.client.code;
    this.client.close();
    this.hidden.clear();
    if (notify && joined) this.send({type:'leave'});
  }
}

// Display a fixed seat label above the car. Tapping only opens that driver's
// controls, never pauses play, and never writes to chat, mic or local storage.
class DriverControls {
  private layer=document.createElement('div');
  private labels=new Map<string,HTMLButtonElement>();
  private point=new Vector3();
  private panel=document.createElement('div');
  private status=document.createElement('div');
  private hideStatus?:ReturnType<typeof setTimeout>;
  constructor(private host:boolean,private send:(m:Command)=>void) {
    this.layer.className='drive-room';
    const style=document.createElement('style');
    style.textContent=`
      .drive-room {position:fixed;inset:0;pointer-events:none;z-index:24;color:#f6fbff;font:600 14px/1.25 var(--f-ui,system-ui)}
      .drive-room button {pointer-events:auto;cursor:pointer;min-width:44px;min-height:44px;border:1px solid #506984;
        color:inherit;font:inherit;border-radius:var(--radius,10px);background:#101e32;padding:0 10px;touch-action:manipulation}
      .drive-room button:focus-visible,.drive-room button:hover {outline:2px solid #9be6ff;outline-offset:1px}
      .drive-room .drive-room-label {position:absolute;top:0;left:0;border:0;background:none;padding:0;transform-origin:center}
      .drive-room-label span {background:#060d19ed;border-bottom:2px solid #9be6ff;border-radius:7px;
        padding:4px 8px;white-space:nowrap;font-size:12px}
      .drive-room-actions:not([hidden]) {position:absolute;pointer-events:auto;left:max(5vw,env(safe-area-inset-left));
        bottom:max(6vh,env(safe-area-inset-bottom));display:flex;flex-wrap:wrap;gap:6px;align-items:center;
        padding:10px;max-width:min(86vw,340px);border:1px solid #30445c;border-radius:10px;background:#060d19}
      .drive-room-actions b {flex-basis:100%;color:#9be6ff;font-style:italic}
      .drive-room [role=status]:not(:empty) {position:absolute;top:calc(env(safe-area-inset-top) + 12px);
        left:50%;transform:translateX(-50%);width:max-content;max-width:84vw;padding:9px 12px;
        text-align:center;border-radius:var(--radius,10px);border:1px solid #506984;background:#060d19}`;
    this.panel.hidden=true;
    this.panel.className='drive-room-actions';
    this.panel.setAttribute('role','group');
    this.status.setAttribute('role','status');
    this.layer.append(style,this.panel,this.status);
    this.layer.onkeydown=e=>{if (e.key==='Escape') this.hide();};
    document.body.append(this.layer);
  }
  notice(text:string) {
    clearTimeout(this.hideStatus);
    this.status.textContent=text;
    this.hideStatus=setTimeout(()=>{this.status.textContent='';},5000);
  }
  private hide() {
    const id=this.panel.dataset.peer;
    if (id) this.labels.get(id)?.setAttribute('aria-expanded','false');
    delete this.panel.dataset.peer;
    this.panel.hidden=true;
  }
  private show(p:PeerPose) {
    const same=this.panel.dataset.peer===p.id;
    this.hide();
    if(same) return;
    const title=document.createElement('b');
    title.textContent=p.label;
    this.labels.get(p.id)?.setAttribute('aria-expanded','true');
    this.panel.dataset.peer=p.id;
    this.panel.setAttribute('aria-label',p.label);
    this.panel.replaceChildren(title);
    const action=(kind:string,label:string,f?:()=>void)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.action=kind;
      button.textContent=label;
      button.onclick=()=>{this.hide();f?.();};
      this.panel.append(button);
    };
    action('report','Report',()=>this.send({type:'report',id:p.id,why:'other'}));
    action('block','Block',()=>this.send({type:'block',id:p.id}));
    if(this.host) action('remove','Remove from my room',()=>this.send({type:'remove',id:p.id}));
    action('dismiss','Done');
    this.panel.hidden=false;
  }
  drop(id:string) {
    if(this.panel.dataset.peer===id) this.hide();
    this.labels.get(id)?.remove();
    this.labels.delete(id);
  }
  update(peers:PeerPose[],g:Game,origin:{x:number;z:number}) {
    for(const id of this.labels.keys()) if(!peers.some(p=>p.id===id)) this.drop(id);
    if (!peers.length) return;
    const rect=g.renderer.domElement.getBoundingClientRect();
    g.camera.updateMatrixWorld();
    for (const p of peers) {
      let label=this.labels.get(p.id);
      if(!label) {
        label=document.createElement('button');
        label.className='drive-room-label';
        label.type='button';
        label.dataset.peer=p.id;
        label.setAttribute('aria-expanded','false');
        const name=document.createElement('span');
        name.textContent=p.label;
        label.append(name);
        label.onclick=()=>this.show(p);
        this.labels.set(p.id,label);
        this.layer.append(label);
      }
      const q=this.point.set(p.x-origin.x,p.y+2.1,p.z-origin.z).project(g.camera);
      label.hidden=g.isPaused || Math.abs(q.x)>1 || Math.abs(q.y)>1 || Math.abs(q.z)>1;
      if (!label.hidden) {
        const x=Math.round(rect.left+rect.width*(q.x+1)/2),y=Math.round(rect.top+rect.height*(1-q.y)/2);
        label.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
      }
    }
  }
  dispose() { clearTimeout(this.hideStatus); this.layer.remove(); this.labels.clear(); }
}
