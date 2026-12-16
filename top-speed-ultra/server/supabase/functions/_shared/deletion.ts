// Called only after ultra-wallet validates the bearer with Supabase Auth.
// Resolve linked identities again at deletion time. Never accept a subject,
// user id, Apple refresh token or callback URI from the phone.
import { env } from './store.ts';

type Confirmation = {confirm?: unknown; appleCode?: unknown; appleNonce?: unknown; applePlatform?: unknown};
type Identity = {provider: string; provider_id?: string; identity_data?: {sub?: string}};
type AdminUser = {id: string; identities?: Identity[]; app_metadata?: {providers?: string[]; provider?: string}};

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Account deletion could not be confirmed.');
}

async function apple(action: 'token'|'revoke', params: Record<string,string>) {
  const result = await fetch('https://appleid.apple.com/auth/' + action, {
    method:'POST', redirect:'error', body:new URLSearchParams(params),
    headers:{'Content-Type':'application/x-www-form-urlencoded'}, signal:AbortSignal.timeout(5000),
  });
  requireValid(result.ok);
  return result;
}

async function revoke(subject: string, {appleCode,appleNonce,applePlatform}: Confirmation) {
  const web = applePlatform === 'web';
  requireValid((web || applePlatform === 'ios') && typeof appleCode === 'string' &&
    appleCode.length > 0 && appleCode.length <= 4096 && typeof appleNonce === 'string' &&
    /^[a-f0-9]{64}$/.test(appleNonce));
  const client = {
    client_id:web ? env('OC_APPLE_WEB_ID') : 'com.topspeedoc.ultra',
    client_secret:env(web ? 'OC_APPLE_WEB_SECRET' : 'OC_APPLE_IOS_SECRET'),
  };
  const redirect = web ? env('OC_APPLE_WEB_REDIRECT') : '';
  requireValid(client.client_id && client.client_secret && (!web || redirect.startsWith('https://')));
  const response = await apple('token', {
    ...client, grant_type:'authorization_code', code:appleCode,
    ...(web ? {redirect_uri:redirect} : {}),
  });
  // This ID token comes directly from Apple's authenticated TLS token endpoint
  // in exchange for a single-use code (OIDC Core 3.1.3.7). Never decode a
  // user-supplied token here. Bind the fresh authorization to the linked sub.
  const pair = await response.json();
  requireValid(typeof pair.id_token === 'string' && pair.id_token.split('.').length === 3 &&
    typeof pair.refresh_token === 'string' && pair.refresh_token);
  const middle = pair.id_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  const proof = JSON.parse(atob(middle));
  requireValid(proof.iss === 'https://appleid.apple.com' && proof.aud === client.client_id &&
    proof.sub === subject && proof.nonce === appleNonce &&
    Number.isSafeInteger(proof.exp) && proof.exp * 1000 > Date.now());
  await apple('revoke', {...client,token:pair.refresh_token,token_type_hint:'refresh_token'});
}

export async function deleteAccount(user: string, body: unknown) {
  const request = body as Confirmation;
  requireValid(request?.confirm === 'DELETE' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(user));
  const key = env('STORE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
  const base = env('SUPABASE_URL').replace(/\/+$/, '');
  requireValid(key && base);
  const admin = (method: 'GET'|'DELETE') => fetch(base + '/auth/v1/admin/users/' + user, {
    method, headers:{apikey:key,...(key.startsWith('eyJ') ? {Authorization:'Bearer '+key} : {})}, redirect:'error', signal:AbortSignal.timeout(4000),
  });
  const result = await admin('GET');
  requireValid(result.ok);
  const info: AdminUser = await result.json();
  requireValid(info.id === user && Array.isArray(info.identities));
  const linked = info.identities.filter(i => i.provider === 'apple');
  if (linked.length || info.app_metadata?.provider === 'apple' || info.app_metadata?.providers?.includes('apple')) {
    const subject = linked[0]?.identity_data?.sub || linked[0]?.provider_id;
    requireValid(linked.length === 1 && subject);
    await revoke(subject,request);
  }
  // The database cascades account-scoped data. A failed revocation aborts
  // before this point, so a user can sign in and retry safely.
  requireValid((await admin('DELETE')).ok);
  return {deleted:true};
}
