// The directory's object: one for all of online (server/drive/directory.ts has the rules). It answers from memory and
// stores only what a restart must not lose: which account sits in which room, and the days' counts.
import { Directory, capOf, type Report } from '../../drive/directory';
import { access, killed } from './access';
import type { Env } from './store';

const json = (body: unknown) => Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
const SWEEP_MS = 10_000, SAFETY_MS = 120_000, STORE_DAY_MS = 60_000, ASK_MS = 2000;

export function directoryOf(env: Env) {
  return env.DIRECTORY.get(env.DIRECTORY.idFromName('drive-directory-v1'), { locationHint: 'wnam' });
}
/** one call to it. Null when it cannot answer */
export async function ask<T>(env: Env, what: string, body: object = {}): Promise<T | null> {
  try {
    const r = await directoryOf(env).fetch('https://directory/' + what, { method: 'POST', body: JSON.stringify(body) });
    return r.ok ? await r.json() as T : null;
  } catch { return null; }
}

export class DirectoryObject {
  private dir: Directory;
  private timer?: ReturnType<typeof setInterval>;
  private armed = false;
  private off = Promise.resolve(false); private asked = -Infinity;
  private dayStored = -Infinity;

  constructor(private state: DurableObjectState, private env: Env) {
    this.dir = new Directory(() => Date.now(), capOf(env.ONLINE_CAP));
    void state.blockConcurrencyWhile(async () => { this.dir.load(await state.storage.list()); });
  }

  // The binding is private: only this Worker and its rooms can call it.
  async fetch(req: Request): Promise<Response> {
    const what = new URL(req.url).pathname.slice(1), b = await req.json() as Record<string, unknown>;
    const off = access(this.env) === 'off' || await this.stopped();
    this.dir.tick(true);
    const answer = (() => {
      switch (what) {
        case 'reserve': return off ? { ok: false, reason: 'disabled' } : this.dir.reserve(b.uid as string, b.code as string | undefined, b.again === true);
        case 'claim': return (off ? undefined : this.dir.claim(b.ticket as string)) ?? { uid: null };
        case 'release': this.dir.release(b.uid as string, b.code as string); return {};
        case 'abandon': return { ok: this.dir.abandon(b.uid as string, b.code as string) };
        case 'report': return { off, ...this.dir.report(b as unknown as Report) };
        case 'failed': this.dir.failed(); return {};
        case 'counts': return { step: access(this.env), on: !off, ...this.dir.counts() };
        default: return null;
      }
    })();
    await this.store();
    return answer ? json(answer) : new Response(null, { status: 404 });
  }
  async alarm() {
    this.armed = false;
    this.dir.sweep();
    await this.store();
  }

  /** the kill switch, asked at most every two seconds however many rooms report */
  private stopped() {
    if (Date.now() - this.asked >= ASK_MS) { this.asked = Date.now(); this.off = killed(this.env); }
    return this.off;
  }
  private async store() {
    const put: Record<string, unknown> = {}, gone: string[] = [], now = Date.now();
    for (const [key, v] of this.dir.dirty) {
      // The counts change with every call. While anybody is online, once a minute is often enough.
      if (this.dir.busy && key.startsWith('day:') && v && now - this.dayStored < STORE_DAY_MS) continue;
      this.dir.dirty.delete(key);
      if (v === undefined) gone.push(key); else put[key] = v;
      if (key.startsWith('day:') && v) this.dayStored = now;
    }
    const keys = Object.keys(put);
    // Storage takes 128 keys at a time.
    for (let i = 0; i < keys.length; i += 128) void this.state.storage.put(Object.fromEntries(keys.slice(i, i + 128).map((k) => [k, put[k]])));
    for (let i = 0; i < gone.length; i += 128) void this.state.storage.delete(gone.slice(i, i + 128));
    this.watch();
    if (this.dir.size && !this.armed) { this.armed = true; await this.state.storage.setAlarm(now + SAFETY_MS); }
  }
  /** awake while anybody holds a seat: tickets live in memory. The alarm is for a restart nobody follows */
  private watch() {
    if (this.dir.busy && this.timer === undefined) {
      this.timer = setInterval(() => {
        this.dir.tick(false);
        this.dir.sweep();
        void this.store();
      }, SWEEP_MS);
    } else if (!this.dir.busy && this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }
}
