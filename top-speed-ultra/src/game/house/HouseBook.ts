import {onUltra, ultraSnapshot} from '../../ultra/bridge';
import {cardBook} from './cards';
import {collections, rooms} from './config';
import type {Layout, RoomId} from './types';

// The house owns layout preferences only. Never convert a saved selection into a grant.
export class HouseBook {
  private readonly miles: number;
  private listeners = new Set<()=>void>();
  private unsaved = new Map<string,Layout>();

  constructor(activeMiles = 0) {
    this.miles = Number.isFinite(activeMiles) ? Math.max(0,activeMiles) : 0;
  }
  private current() {
    const {account,owned}=ultraSnapshot();
    const key='tsu.studio.layout.v1.'+(account?'account.'+account:'guest');
    const {cards,level}=cardBook(this.miles,owned);
    let raw:unknown=this.unsaved.get(key);
    if(!raw)try { raw=JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* fresh layout */ }
    const placed:Layout={};
    if(raw && typeof raw==='object')for(const {id} of rooms){
      const chosen=(raw as Layout)[id];
      if(chosen && cards.some(c=>c.id===chosen && c.owned))placed[id]=chosen;
    }
    return {key,view:{cards,level,miles:this.miles,rooms,collections,placed}};
  }
  view(){return this.current().view;}
  place(room:RoomId,id:string|null):boolean {
    if(!rooms.some(r=>r.id===room))return false;
    const {key,view:{cards,placed}}=this.current();
    if(id===null)delete placed[room];
    else if(cards.some(c=>c.id===id && c.owned))placed[room]=id;
    else return false;
    try {
      localStorage.setItem(key,JSON.stringify(placed));
      this.unsaved.delete(key);
    } catch { this.unsaved.set(key,placed); }
    for(const fn of this.listeners)fn();
    return true;
  }
  subscribe(fn:()=>void) {
    this.listeners.add(fn);
    const off=onUltra(fn);
    return ()=>{this.listeners.delete(fn);off();};
  }
}
