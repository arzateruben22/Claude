import {onUltra, ultraSnapshot} from '../../ultra/bridge';
import {cardBook} from './cards';
import {collections, milePrints, rooms} from './config';
import type {Layout, RoomId} from './types';

// A layout is a preference, never evidence that a player owns a print.
export class HouseBook {
  private readonly miles: number;
  private listeners = new Set<()=>void>();
  private unsaved = new Map<string,Layout & {hung:string[]}>();

  constructor(activeMiles = 0) {
    this.miles = Number.isFinite(activeMiles) ? Math.max(0,activeMiles) : 0;
  }
  private current() {
    const {account,owned}=ultraSnapshot();
    const key='tsu.studio.layout.v1.'+(account?'account.'+account:'guest');
    let raw:unknown=this.unsaved.get(key);
    if(!raw)try { raw=JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* fresh layout */ }

    // Edit the complete layout. A temporary empty wallet can hide a preview
    // print, but must never erase another room when the player saves here.
    const saved:Layout={};
    const hung=new Set<string>();
    if(raw && typeof raw==='object') {
      const layout=raw as Layout & {hung?:unknown};
      if(Array.isArray(layout.hung)) for(const id of layout.hung) {
        if(typeof id==='string' && milePrints.has(id))hung.add(id);
      }
      for(const {id} of rooms) {
        const chosen=layout[id];
        if(chosen && milePrints.has(chosen)) {
          saved[id]=chosen;
          hung.add(chosen); // layouts from the first version had no history
        }
      }
    }
    const book=cardBook(this.miles,owned,hung);
    const placed:Layout={};
    for(const {id} of rooms) {
      const chosen=saved[id];
      if(chosen && book.cards.some(c=>c.id===chosen && c.owned))placed[id]=chosen;
    }
    return {key,saved,hung,view:{...book,miles:this.miles,rooms,collections,placed}};
  }
  view(){return this.current().view;}
  place(room:RoomId,id:string|null):boolean {
    if(!rooms.some(r=>r.id===room))return false;
    const {key,saved,hung,view:{cards}}=this.current();
    if(id===null)delete saved[room];
    else if(cards.some(c=>c.id===id && c.owned)) {
      saved[room]=id;
      hung.add(id);
    } else return false;
    const layout={...saved,hung:[...hung]};
    try {
      localStorage.setItem(key,JSON.stringify(layout));
      this.unsaved.delete(key);
    } catch { this.unsaved.set(key,layout); }
    for(const fn of this.listeners)fn();
    return true;
  }
  subscribe(fn:()=>void) {
    this.listeners.add(fn);
    const off=onUltra(fn);
    return ()=>{this.listeners.delete(fn);off();};
  }
}
