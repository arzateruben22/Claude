// The shop can preview the vignette. Only an equipped owner who has already
// stepped out at the bar can play it in the world. Neither route moves a car.
import type { Group, WebGLRenderer } from 'three';
import type { DriverChoice } from '../onfoot/engine/driver';
import { registerUltra, ultraSlot, watchUltraPreview, onUltra } from './bridge';

export interface Visit { renderer: WebGLRenderer; car: Group; driver: DriverChoice; reduced: boolean }
const equipped = () => ultraSlot('arrival') === 'crew_arrival';
const buttonStyle = 'min-height:46px;padding:9px 16px;font:700 15px system-ui;border:1px solid #8bd6ff;border-radius:10px;color:#f6fbff;background:#08182bed';

function open(visit?: Visit) {
  if (document.querySelector('#crew-shot') || (visit && !equipped())) return;
  const panel = document.createElement('dialog');
  panel.id = 'crew-shot';
  panel.setAttribute('aria-label', 'Crew Arrival · solo with the OC cast');
  panel.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:none;background:#030915;color:white;overflow:hidden';
  const close = document.createElement('button');
  close.textContent = 'Skip';
  close.style.cssText = buttonStyle + ';position:absolute;z-index:2;top:max(6%,env(safe-area-inset-top));right:max(5%,env(safe-area-inset-right))';
  const status = document.createElement('div');
  status.setAttribute('role','status');
  status.textContent = 'Crew Arrival';
  status.style.cssText = 'position:absolute;z-index:1;top:max(6%,env(safe-area-inset-top));left:5%;font:700 15px/1.4 system-ui;text-shadow:0 1px 4px black';
  panel.append(status,close);
  document.body.append(panel);
  let cleanup: (() => void) | undefined;
  const finish = () => {
    if (!panel.open) return;
    try { cleanup?.(); } finally {
      panel.close(); panel.remove();
      if(!visit)window.dispatchEvent(new Event('ocu:crew-closed'));
    }
  };
  close.onclick = finish;
  panel.oncancel = finish;
  panel.onkeydown = e => e.stopPropagation();
  panel.showModal();
  void import('./crew-shot').then(module => {
    if (!panel.open) return;
    if (visit && !equipped()) { finish(); return; }
    cleanup = module.play(panel, status, close, buttonStyle, visit);
  }).catch(() => { status.textContent = 'Camera unavailable'; close.textContent = 'Close'; });
  return finish;
}

export function installCrew() {
  registerUltra('crew');
  watchUltraPreview(id => {
    if (id === 'crew_arrival' && document.querySelector('.overlay.menu')) open();
  });
}

// The venue owns one controller throughout the visit, including wallet
// changes. Refreshes and proximity may offer the button but never play a shot.
export function offerCrew(visit: Visit) {
  const offer = document.createElement('button');
  offer.textContent = 'Crew Arrival · Watch';
  offer.style.cssText = buttonStyle + ';position:fixed;left:50%;transform:translateX(-50%);bottom:max(18%,env(safe-area-inset-bottom));z-index:99;white-space:nowrap';
  let stop: (() => void) | undefined;
  let near = false, enabled = false, watched = false;
  const sync = () => {
    const next = equipped();
    if (next === enabled) return;
    enabled = next;
    if (!enabled) {
      offer.remove(); stop?.(); stop = undefined; watched = false;
    } else {
      offer.hidden = !near;
      document.body.append(offer);
    }
  };
  const off = onUltra(sync);
  sync();
  offer.onclick = () => {
    if (!enabled || watched || !near || !offer.isConnected || !equipped()) return;
    stop = open(visit);
    if (stop) { watched = true; offer.remove(); }
  };
  return {
    active(byCar: boolean) {
      near = byCar;
      if (offer.isConnected && offer.hidden === near) offer.hidden = !near;
      return !!stop && !!document.getElementById('crew-shot');
    },
    dispose() { off(); enabled = false; offer.remove(); stop?.(); stop = undefined; },
  };
}
