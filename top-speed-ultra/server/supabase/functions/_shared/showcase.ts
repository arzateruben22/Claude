import { cors, env, json, rest, userFrom } from './store.ts';
import { ITEMS } from './rules.ts';

// A catalogue match is only input validation. The RPC independently checks
// current server grants on publish and on each subsequent read.
const ids = (slot: string) => [...new Set(ITEMS.filter(i => i.slot === slot).map(i => i.id))];
const catalog = {
  cars: ['rossini-gt','rossini-brio','rossini-corsa','vela-e','oc-hyper','rossini-scarlatta'],
  wraps: ids('paint'), outfits: ids('outfit'), badges: ids('award'),
};
const hex = (bytes: Uint8Array) => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function digest(token: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
}

export async function handleShowcase(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null,{status:204,headers:cors(req)});
  const reply = (code: number, data: unknown) => {
    const out = json(req,code,data);
    out.headers.set('Cache-Control','no-store');
    return out;
  };
  const error = (code: number) => reply(code,{error:code===404?'Card unavailable.':
    code===409?'Choose the starter or a verified car and check your wrap.':
    code===429?'Please wait a minute and try again.':'Showcase unavailable.'});
  if (req.method !== 'POST') return error(405);
  try {
    if (Number(req.headers.get('content-length'))>1024) return error(413);
    const text = await req.text();
    if (text.length>1024) return error(413);
    const body=JSON.parse(text) as Record<string,unknown>;
    const op=body?.op;
    if (op!=='public' && op!=='publish' && op!=='board' && op!=='revoke') return error(400);
    const keys=op==='publish'?['op','car','wrap','listed']:op==='public'?['op','token']:['op'];
    if (Object.keys(body).some(k=>!keys.includes(k))) return error(400);
    const user=op==='public'?null:await userFrom(req);
    if (op!=='public' && !user) return error(401);
    // Withdrawing consent is always allowed, including after a policy change.
    if (op!=='revoke' && env('ULTRA_OFF').split(',').some(x=>x.trim()==='social'))
      return error(op==='public'?404:403);
    const token=op==='publish'?hex(crypto.getRandomValues(new Uint8Array(24))):body.token;
    if (op==='public' && (typeof token!=='string' || !/^[0-9a-f]{48}$/.test(token))) return error(404);
    if (op==='publish' && (('listed' in body && typeof body.listed!=='boolean') ||
        typeof body.car!=='string' || !catalog.cars.includes(body.car) ||
        typeof body.wrap!=='string' || (body.wrap!=='' && !catalog.wraps.includes(body.wrap)))) return error(400);
    const result=await rest<Record<string,unknown>>('POST','rpc/ultra_showcase',{
      p_op:op, p_user:user?.id??null, p_hash:typeof token==='string'?await digest(token):null,
      p_car:body.car??null, p_wrap:body.wrap??null, p_catalog:catalog, p_listed:body.listed===true,
    });
    if (!result.ok || !result.data) return error(503);
    const data=result.data;
    if (data.limited) return error(429);
    if (data.denied) return error(403);
    if (data.mismatch) return error(409);
    if (op==='revoke') return reply(200,{ok:true});
    if (op==='board') return reply(200,{entries:data.entries});
    if (!data.card) return error(404);
    return reply(200,op==='publish'?{token,card:data.card}:{card:data.card});
  } catch (e) { return error(e instanceof SyntaxError?400:503); }
}
