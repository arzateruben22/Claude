// Account-service boundary, separate from the room and the player. The injected
// auth client implements Supabase Auth's server getUser(token) contract. The
// independent policy must come from a trusted source, never a player profile.
import { randomUUID, sign } from 'node:crypto';

export function clubIssuer({ issuer, privateKey, auth, policy, now = Date.now }) {
  if (typeof issuer !== 'string' || !issuer || privateKey?.type !== 'private' ||
      privateKey.asymmetricKeyType !== 'ed25519' || typeof auth?.getUser !== 'function' ||
      typeof policy !== 'function') throw Error('Club issuer configuration missing');

  return async function issue(accessToken) {
    if (typeof accessToken !== 'string' || !accessToken.trim()) return null;
    try {
      // A sign-out during either lookup must invalidate this request too.
      // The host rejects grants issued at or before the revocation cutoff.
      const iat = now();
      const {data,error} = await auth.getUser(accessToken);
      const user = data?.user;
      if (error || user?.is_anonymous !== false || typeof user.id !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(user.id)) return null;
      const decision = await policy(user.id);
      const checked = now();
      if (decision?.subject !== user.id || decision?.allowed13Plus !== true ||
          decision?.lot57 !== true || decision?.suspended !== false ||
          !Number.isSafeInteger(iat) || !Number.isSafeInteger(checked) || checked < iat ||
          checked >= iat+300000 || !Number.isSafeInteger(decision?.until) || decision.until <= checked) return null;
      const payload = {
        iss:issuer, aud:'oc-ultra/lot57', sub:user.id, allowed13Plus:true,
        iat, exp:Math.min(iat+300000,decision.until), jti:randomUUID(),
      };
      const input = 'oc57v1.'+Buffer.from(JSON.stringify(payload)).toString('base64url');
      return input+'.'+sign(null,Buffer.from(input),privateKey).toString('base64url');
    } catch {
      // Provider outages, missing policy data and revoked credentials all
      // leave the room unavailable. Never echo upstream errors to players.
      return null;
    }
  };
}
