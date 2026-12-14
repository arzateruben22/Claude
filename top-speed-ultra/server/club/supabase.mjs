// Account service only. One Supabase Auth project, its pinned public JWKS,
// and only ES256 access tokens for non-anonymous authenticated users.
// The room continues to see only short-lived, one-use Ed25519 admissions.
import { createPublicKey, verify } from 'node:crypto';
import { isUuid } from './identity.mjs';
import { clubIssuer } from './issuer.mjs';

const utf8 = new TextDecoder('utf-8',{fatal:true});
const seconds = value => Number.isSafeInteger(value) && value >= 0 && Number.isSafeInteger(value*1000);
function decode(part) {
  const bytes = Buffer.from(part,'base64url');
  if (!bytes.length || bytes.toString('base64url') !== part) throw Error('Bad base64url');
  return bytes;
}

function pinnedKeys(jwks) {
  if (!Array.isArray(jwks?.keys) || !jwks.keys.length) throw Error('Missing Supabase signing keys');
  const pins = new Map();
  for (const key of jwks.keys) {
    if (typeof key?.kid !== 'string' || !key.kid || pins.has(key.kid) ||
        key.kty !== 'EC' || key.crv !== 'P-256' || key.alg !== 'ES256' || key.use !== 'sig' ||
        'd' in key || (key.key_ops !== undefined &&
          (!Array.isArray(key.key_ops) || key.key_ops.length !== 1 || key.key_ops[0] !== 'verify')) ||
        typeof key.x !== 'string' || typeof key.y !== 'string' ||
        decode(key.x).length !== 32 || decode(key.y).length !== 32) throw Error('Invalid Supabase public key');
    pins.set(key.kid,createPublicKey({format:'jwk',key}));
  }
  return pins;
}

export function supabaseClubIssuer({authIssuer,jwks,policy,issuer,privateKey,now = Date.now}) {
  const url = new URL(authIssuer);
  if (url.protocol !== 'https:' || authIssuer !== url.origin+'/auth/v1' || typeof policy !== 'function')
    throw Error('A pinned Supabase Auth issuer and independent session policy are required');
  const pins = pinnedKeys(jwks);

  function getUser(token) {
    if (token.length > 16384) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [head,body,signature] = parts;
    const header = JSON.parse(utf8.decode(decode(head)));
    const key = pins.get(header?.kid);
    if (!key || header.alg !== 'ES256' || header.typ !== 'JWT' || Object.keys(header).length !== 3) return null;
    const sig = decode(signature);
    if (sig.length !== 64 || !verify('sha256',Buffer.from(head+'.'+body),
      {key,dsaEncoding:'ieee-p1363'},sig)) return null;

    const claims = JSON.parse(utf8.decode(decode(body)));
    const t = now();
    if (claims?.iss !== authIssuer || claims.aud !== 'authenticated' || claims.role !== 'authenticated' ||
        claims.is_anonymous !== false || !isUuid(claims.sub) || !isUuid(claims.session_id) ||
        !seconds(claims.iat) || claims.iat*1000 > t || !seconds(claims.exp) || claims.exp*1000 <= t ||
        (claims.nbf !== undefined && (!seconds(claims.nbf) || claims.nbf*1000 > t))) return null;
    return {data:{
      user:{id:claims.sub,is_anonymous:false},
      verifiedSession:{id:claims.session_id,until:claims.exp*1000},
    }};
  }

  return clubIssuer({issuer,privateKey,auth:{getUser},now,policy:async(subject,session)=>{
    // A revoked session can still have a correctly signed, unexpired JWT.
    // Check current session status and eligibility independently on every exchange.
    const decision = await policy(subject,session.id);
    if (decision?.sessionId !== session.id || decision.active !== true ||
        !Number.isSafeInteger(decision.until)) return null;
    return {...decision,until:Math.min(decision.until,session.until)};
  }});
}
