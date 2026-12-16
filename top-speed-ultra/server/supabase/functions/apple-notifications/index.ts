// App Store Server Notifications V2 authenticate with an Apple JWS. No Supabase
// JWT or caller-provided account is trusted here. Never log receipts or tokens.
import { verifyAppleNotification } from '../_shared/apple.ts';
import { grantApple } from '../_shared/ultra.ts';

Deno.serve(async request => {
  const response = (status: number) => new Response(null, { status });
  if (request.method !== 'POST') return response(405);
  if (!request.body || Number(request.headers.get('content-length')) > 70000) return response(413);
  let body = '';
  for await (const chunk of request.body) {
    body += new TextDecoder().decode(chunk);
    if (body.length > 70000) return response(413);
  }
  let signed;
  try { signed = JSON.parse(body)?.signedPayload; }
  catch { return response(400); }
  if (typeof signed !== 'string') return response(400);
  try {
    const event = await verifyAppleNotification(signed);
    if (event) await grantApple(event.accountId, event.tx);
    return response(204);
  } catch {
    // A CA check, provider or database outage must stay retryable.
    return response(503);
  }
});
