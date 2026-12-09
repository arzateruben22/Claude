// The join ticket: what /join hands a signed-in player and /ws accepts once, within a minute. HMAC-SHA256 (Web Crypto).
export interface Ticket { uid: string; sid: string; handle: string; ch: string; room: string; muted: boolean; exp: number; n: string }

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const key = (secret: string) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export const randomId = (bytes = 8) => { const a = new Uint8Array(bytes); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };

export async function signTicket(secret: string, t: Ticket): Promise<string> {
  const body = b64u(enc.encode(JSON.stringify(t)));
  return body + '.' + b64u(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)));
}
/** the ticket if its signature is ours and it has not expired, else null */
export async function readTicket(secret: string, raw: string, now: number): Promise<Ticket | null> {
  const [body, sig, more] = String(raw).split('.');
  if (!body || !sig || more !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await key(secret), unb64u(sig), enc.encode(body)))) return null;
    const t = JSON.parse(new TextDecoder().decode(unb64u(body))) as Ticket;
    return typeof t.exp === 'number' && t.exp > now ? t : null;
  } catch { return null; }
}
