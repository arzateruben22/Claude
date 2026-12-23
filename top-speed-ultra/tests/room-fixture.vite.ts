// Local V&V integration fixture. Build only with
// npx vite build --config tests/room-fixture.vite.ts
// The ordinary bar build has no URL, account hooks, invite UI or room client.
// Keep the December 9 test's extra seats, guests and probes in its own bundle.
import { defineConfig } from 'vite';
import bar from '../src/onfoot/vite.sportsbar.config';

function inject(source: string, marker: string, replacement: string) {
  if (source.split(marker).length !== 2) throw new Error('Check the room fixture integration at ' + marker);
  return source.replace(marker, () => replacement);
}

const crowdMethods = `  players = 0;
  setPlayers(n: number) {
    n = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    if (n === this.players) return;
    this.players = n;
    if (!this.c.clock().open) return;
    // fewer guests wanted: the stand-ins first, then guests kept off screen, then the farthest parties (as settle does)
    this.relayFillers();
    const pl = this.c.player;
    for (let guard = 0; guard < 200 && this.guestsNow > this.target(); guard++) {
      const held = this.npcs.find((x) => x.mode === 'held' && !x.party.yours);
      if (held) { this.removeNpc(held); continue; }
      const far = this.parties.filter((p) => !p.yours && p.members.length).sort((a, b) => this.partyDist(b, pl) - this.partyDist(a, pl))[0];
      if (!far) break;
      this.removeNpc(far.members[far.members.length - 1]);
    }
  }
  /** every guest in the room now: live, kept off screen, and the far stand-ins */
  get guestsNow() { return this.liveGuests + this.heldGuests + this.fillers.size; }
  /** live rooms: another player took a seat (who: their id) or left it (null). The room server decides seats, so a
   *  guest or stand-in there makes way at once */
  playerSeat(seatId: number, who: string | null, was: string) {
    const id = this.seatSlot.get(seatId); if (!id) return;
    const h = this.life.res.holder(id);
    if (who === null) { if (h === 'net:' + was) this.life.res.release(id, h); return; }
    if (this.fillers.has(id)) this.clearFillersAt([id]);
    if (h && h !== 'net:' + who) { const n = this.npcs.find((x) => x.key === h); if (n) this.removeNpc(n); else this.life.res.release(id, h); }
    this.life.res.use(id, 'net:' + who);
  }
`;
const hooks = `  /** the tests' own sign-in for the room server (never set in play) */
  let netToken: string | null = null;
  const ensureOnline = async () => {
    if (online) return online;
    online = new BarOnline({ scene, camera, canvas, player, seats: venue.seats, life, quality: () => quality, peopleQuality: () => PRESET[quality].people, height: (x, z) => grid.height(x, z),
      toast: (t, s2) => hud.toast(t, s2), topBottom: () => barHud.topBottom, input, closePause: () => { if (hud.paused) hud.pause(false); }, you: { name: choice.name, ch: choice.character ?? 'marcus-bell' },
      token: async () => netToken });
    return online;
  };
  if (ONLINE_OFFERED) {
    const rows = document.querySelector('#sp-main .srows.second');
    if (rows) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'onlineBtn'; b.className = 'srow';
      b.innerHTML = '<svg class="sic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg><span class="st"><b>Online</b><small>Friends test · invite only</small></span>';
      b.addEventListener('click', () => { void ensureOnline().then((o) => o.show()); });
      rows.prepend(b);
    }
  }
  /** what the room server needs to know of the venue (tools/rooms-export-venue.mjs writes it to server/rooms/data/) */
  const netData = () => {
    const n = grid.nx * grid.nz, bits = new Uint8Array(Math.ceil(n / 8));
    for (let k = 0; k < n; k++) if (grid.region[k]) bits[k >> 3] |= 1 << (k & 7);
    let bin = ''; for (let i = 0; i < bits.length; i++) bin += String.fromCharCode(bits[i]);
    const r2 = (v: number) => Math.round(v * 100) / 100, out = L(MAIN_OUT[0], -2.6);
    return { cell: CELL, x0: grid.x0, z0: grid.z0, nx: grid.nx, nz: grid.nz, region: btoa(bin),
      seats: venue.seats.map((s) => ({ id: s.id, x: r2(s.x), z: r2(s.z), ax: r2(s.ax), az: r2(s.az) })),
      anchors: [{ x: r2(lot.spawn.x), z: r2(lot.spawn.z) }, { x: r2(out[0]), z: r2(out[1]) }, { x: r2(lot.door.x), z: r2(lot.door.z) }], jog: JOG };
  };
  const hooks = {
    // live rooms (slice 1): the venue for the room server, and the page's own link (the suite's \`online\` group)
    netData,
    net: {
      offered: ONLINE_OFFERED,
      state() { return online ? online.state() : null; },
      async join(code: string, handle: string, token?: string) { if (token) netToken = token; return (await ensureOnline()).join(code, handle); },
      leave() { online?.leave(); return true; },
      say(text: string) { return online?.say(text) ?? false; },
      block(sid: string) { online?.block(sid); return true; },
      report(sid: string, why: string) { online?.report(sid, why); return true; },
      unblock(ref: string) { online?.t?.unblock(ref); return true; },
      async show() { (await ensureOnline()).show(); return true; },
      sit(id: number) { const s2 = venue.seats[id]; if (!s2) return false; player.sit(s2, false); return true; },
      stand() { if (player.seat) player.stand(false); return true; },
      /** turn to a point in the page's own metres (the suite's screenshots of another player) */
      lookAt(lx: number, y: number, lz: number) { lookAtPoint(lx, y, lz); return true; },
      guests() { return life.crowd ? { now: life.crowd.guestsNow, target: life.crowd.target(), players: life.crowd.players } : null; },
    },
`;

export default defineConfig({
  ...bar,
  define: { __VV_LOOPBACK_TEST__: 'true' },
  envPrefix: 'OC_ROOM_FIXTURE_',
  plugins: [...(bar.plugins ?? []), {
    name: 'vv-room-loopback-test',
    enforce: 'pre',
    apply: 'build',
    transform(source, raw) {
      const path = raw.split('?')[0].replace(/\\/g, '/');
      if (path.endsWith('/src/onfoot/venues/sportsbar/crowd.ts')) {
        return inject(source, 'c.open ? crowdTarget(0) : 0; }', 'c.open ? crowdTarget(this.players) : 0; }\n' + crowdMethods);
      }
      if (!path.endsWith('/src/onfoot/venues/sportsbar/main.ts')) return null;
      let code = `import { ONLINE_OFFERED, BarOnline } from './online';
import { CELL } from '../../engine/walkgrid';
import { JOG } from '../../lot57/player';
import { MAIN_OUT } from './layout';
` + source;
      code = inject(code, 'const life = new BarLife(def);', 'const life = new BarLife(def); let online: BarOnline | null = null;');
      code = inject(code, 'player.seat === s || life.crowd?.seatTaken(s.id)', 'player.seat === s || life.crowd?.seatTaken(s.id) || online?.seatTaken(s.id)');
      code = inject(code, 'life.update(dt, hide);', 'life.update(dt, hide); online?.frame(dt);');
      return inject(code, '  const hooks = {', hooks);
    },
  }],
  build: { ...bar.build, outDir: decodeURIComponent(new URL('./out/vv-room-page', import.meta.url).pathname) },
});
