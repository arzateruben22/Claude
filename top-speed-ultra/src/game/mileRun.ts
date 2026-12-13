// Opt-in free drive challenge. One translucent, non-colliding mesh only while racing a ghost.
// The 120 Hz simulation owns the clock, so pauses and loading cannot advance it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { trafficParts } from '../preview/traffic';
import { ORIGIN, type Path } from './world/Path';
import { MILE, ghostTime, keepGhost, type Ghost } from './ghostFile';

export const MILE_START = 'I-405 North';
export const MILE_CAR = 'rossini-gt';

function ghostMesh() {
  const { paint, glass, trim, lamps } = trafficParts('coupe', 'phone', { lod: 'far' });
  const geo = mergeGeometries([paint, glass, trim, lamps].map(g => g.deleteAttribute('color').deleteAttribute('uv')));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    transparent: true, opacity: .46, color: 0x56e6ff, depthWrite: false, toneMapped: false
  }));
  m.visible = false;
  return m;
}

export class MileRun {
  private tick = 0;
  private quarter = 1;
  private record: number[];
  private car: ReturnType<typeof ghostMesh> | null;
  private pose = { x: 0, y: 0, z: 0, h: 0 };

  constructor(private route: Path, private start: number, d: number, private ghost: Ghost | null,
    private adopt: (o: THREE.Object3D, on: boolean) => void) {
    this.record = [0, Math.round(d * 10)];
    this.car = ghost && ghostMesh();
    if (this.car) adopt(this.car, true);
  }

  dispose() {
    if (!this.car) return;
    this.adopt(this.car, false); this.car.geometry.dispose(); this.car.material.dispose(); this.car = null;
  }

  private sample(axis: 0 | 1) {
    const g = this.ghost!;
    const i = Math.min(Math.floor(this.tick / 12), g.samples.length / 2 - 2);
    const u = Math.min(1, (this.tick / .12 - i * 100) / Math.min(100, g.ms - i * 100));
    const j = i * 2 + axis;
    return (g.samples[j] + (g.samples[j + 2] - g.samples[j]) * u) / 10;
  }

  frame(s: number, d: number) {
    const car = this.car;
    if (!car) return;
    const gs = this.start + this.sample(0), gd = this.sample(1);
    // Hide an overlapping rival before its shell can fill the cockpit.
    car.visible = this.tick < this.ghost!.ms * .12 && Math.abs(gs - s) < 280 && (Math.abs(gs - s) > 4 || Math.abs(gd - d) > 2);
    if (!car.visible) return;
    const p = this.route.at(gs, gd, this.pose);
    car.position.set(p.x - ORIGIN.x, p.y, p.z - ORIGIN.z);
    car.rotation.y = p.h + Math.PI;
  }

  step(path: Path, s: number, d: number, auto: boolean, toast: (msg: string, kind: 'info' | 'good') => void) {
    const x = s - this.start, ms = Math.round(++this.tick / .12);
    if (auto || path !== this.route || x < -120 || ms > 120000) {
      const why = auto ? 'Auto-drive' : ms > 120000 ? 'Two minutes up' : 'Off course';
      toast(why + ' · mile cancelled', 'info');
      return false;
    }
    if (x >= MILE) {
      this.record.push(Math.round(MILE * 10), Math.round(d * 10));
      const result = keepGhost({ ms, samples: this.record });
      const saved = result === 'saved' ? ' · New best' : result === 'slower' ? '' : ' · Could not save';
      const diff = this.ghost ? ms - this.ghost.ms : null;
      const gap = diff == null ? '' : diff === 0 ? ' · Tie' : ' · ' + ghostTime(Math.abs(diff)) + (diff < 0 ? ' ahead' : ' behind');
      toast('Mile ' + ghostTime(ms) + gap + saved, 'good');
      return false;
    }
    if (this.tick % 12 === 0) this.record.push(Math.round(x * 10), Math.round(d * 10));
    if (x >= MILE * this.quarter / 4) {
      const lead = this.ghost ? Math.round(x - this.sample(0)) : 0;
      const gap = this.ghost ? ' · ' + (lead === 0 ? 'Even' : Math.abs(lead) + (lead > 0 ? ' m ahead' : ' m behind')) : '';
      toast(['¼ mile', '½ mile', '¾ mile'][this.quarter++ - 1] + ' · ' + ghostTime(ms) + gap, 'info');
    }
    return true;
  }
}
