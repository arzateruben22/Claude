// A dedicated Club admission from a trusted account service, never a store
// access token. The same-origin test host only needs the issuer's PUBLIC key.
import { createHash, verify } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id = (issuer, value) => createHash('sha256').update(JSON.stringify([issuer,value])).digest('hex');

export function admissions(issuer, publicKey) {
  if (typeof issuer !== 'string' || !issuer || publicKey?.type !== 'public' || publicKey.asymmetricKeyType !== 'ed25519')
    throw Error('A Club issuer and its pinned Ed25519 public key are required');
  const used = new Map();
  return {
    subject(uid) {
      if (typeof uid !== 'string' || !UUID.test(uid)) throw Error('Bad Club subject');
      return id(issuer,uid);
    },
    read(token, now) {
      // Fixed algorithm and domain prefix. The client cannot select a key,
      // a provider, a URL, a signature scheme or an entitlement source.
      const m = /^oc57v1\.([A-Za-z0-9_-]{1,1280})\.([A-Za-z0-9_-]{86})$/.exec(token);
      if (!m) return;
      const bytes = Buffer.from(m[1],'base64url'), signature = Buffer.from(m[2],'base64url');
      if (signature.toString('base64url') !== m[2] || bytes.toString('base64url') !== m[1] ||
          !verify(null,Buffer.from('oc57v1.'+m[1]),publicKey,signature)) return;
      const claim = JSON.parse(bytes);
      if (claim?.iss !== issuer || claim.aud !== 'oc-ultra/lot57' || claim.allowed13Plus !== true ||
          typeof claim.jti !== 'string' || !UUID.test(claim.jti) ||
          !Number.isSafeInteger(claim.iat) || !Number.isSafeInteger(claim.exp) ||
          claim.iat > now || claim.exp <= now || claim.exp - claim.iat > 300000) return;
      return { subject:this.subject(claim.sub), nonce:id(issuer,claim.jti), until:claim.exp };
    },
    consume(grant, now) {
      for (const [nonce,until] of used) if (until <= now) used.delete(nonce);
      if (used.has(grant.nonce)) return false;
      used.set(grant.nonce,grant.until);
      return true;
    },
  };
}
