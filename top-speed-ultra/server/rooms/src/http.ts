// Shared by the Worker's two halves: origins, replies and the small brakes.
import type { Env } from './store';

export const origins = (env: Env) => (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
export function originOk(env: Env, req: Request) { const o = req.headers.get('Origin'), list = origins(env); return list.includes('*') || (!!o && list.includes(o)); }
export function cors(env: Env, req: Request): Record<string, string> {
  const o = req.headers.get('Origin');
  return originOk(env, req) && o ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' } : {};
}
export const json = (body: unknown, status: number, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
export const local = (url: URL) => ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);

/** so many a minute for each key, in this isolate's memory: it takes the edge off a flood. The directory keeps the real count */
export class Brake {
  private hits = new Map<string, number[]>();
  constructor(private max: number) {}
  at(key: string) { const now = Date.now(); return (this.hits.get(key) ?? []).filter((t) => now - t < 60_000).length; }
  over(key: string) {
    const now = Date.now(), a = (this.hits.get(key) ?? []).filter((t) => now - t < 60_000);
    if (a.length >= this.max) return true;
    a.push(now);
    this.hits.delete(key); this.hits.set(key, a);
    // Full: forget the longest unseen, never the one that is busy now.
    if (this.hits.size > 5000) this.hits.delete(this.hits.keys().next().value!);
    return false;
  }
}
