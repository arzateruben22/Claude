/* Sending messages (API.md section 7): email through Resend, texts through Twilio.

     const mail = makeMail(env, { fetch, replyTo, siteUrl });
     await mail.send({ channel: "email", to, subject, text });     // or channel: "sms"
     -> { ok: true }
      | { ok: false, held: "reason" }      no service is connected, so nothing was tried
      | { ok: false, error: "reason" }     it was tried and did not go through

   env needs the names of API.md section 11 and nothing else: RESEND_API_KEY and
   MAIL_FROM, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM. Both services
   are optional and stand on their own.

   replyTo is the shop's own email, so that a customer who answers a message
   reaches the shop. siteUrl is the shop's own address: only links that go there
   become real links in the HTML part, so nothing a customer typed (the message on
   a gift card, a name) can turn into one.

   A message may also carry `template` (its name). For the two that are not about
   something the customer just did, come_back and thanks, it adds the header that
   makes a mail program show its own "unsubscribe".

   Plain fetch, no library, so the same file runs in Node 22 and in Deno. The
   field names were checked against the packages resend 6.50.1 and twilio 6.4.1.

   send never throws, and nothing here logs. A reason never repeats what the
   service said, because that can hold the address: it has the status and the
   service's own number for the problem, which is enough to look it up there. */

const RESEND_ADDRESS = "https://api.resend.com/emails";
const TWILIO_ADDRESS = "https://api.twilio.com/2010-04-01/Accounts/";
const TIMEOUT_MS = 10 * 1000;

const MAY_UNSUBSCRIBE = ["come_back", "thanks"];

const HELD = {
  email: "no mail service connected",
  from: "no sender address set for the mail service",
  sms: "no text service connected"
};

/* ---------- what is sent ---------- */

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* One header line can not hold a line break, and must not be ended early by one. */
function oneLine(text) {
  return String(text || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
}

function originOf(address) {
  try {
    return new URL(address).origin;
  } catch (err) {
    return null;
  }
}

/* The same words as the text part: a paragraph for each blank line, a break for each line. */
export function htmlFrom(text, siteUrl) {
  const home = siteUrl ? originOf(siteUrl) : null;
  const linked = (line) => line.split(/(https?:\/\/[^\s"'<>]+)/).map((part) => {
    const isOurs = home && /^https?:/.test(part) && originOf(part) === home;
    return isOurs ? "<a href=\"" + escapeHtml(part) + "\">" + escapeHtml(part) + "</a>" : escapeHtml(part);
  }).join("");
  const paragraphs = String(text).split(/\n{2,}/).map((block) => "<p>" + block.split("\n").map(linked).join("<br>") + "</p>");
  return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body>" + paragraphs.join("\n") + "</body></html>";
}

/* +15550100100 from what people type. A number without its country is a US or Canadian one, or none at all. */
export function fullNumber(phone) {
  const text = String(phone || "").trim();
  const digits = text.replace(/\D/g, "").replace(/^00/, "");
  if (text.startsWith("+") || text.startsWith("00")) return /^[1-9]\d{6,14}$/.test(digits) ? "+" + digits : null;
  if (/^[2-9]\d{9}$/.test(digits)) return "+1" + digits;
  return /^1[2-9]\d{9}$/.test(digits) ? "+" + digits : null;
}

/* ---------- sending ---------- */

/* The status and the parsed answer, or null when none came. */
async function ask(send, url, request) {
  try {
    const response = await send(url, Object.assign({ method: "POST", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) }, request));
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch (err) {
      body = null; // a page from something in between: the status says enough
    }
    return { status: response.status, body };
  } catch (err) {
    return null;
  }
}

/* The reason in words the owner can act on. `service` is "mail service" or "text service". */
function reasonFor(service, answer) {
  if (!answer) return "the " + service + " did not answer";
  const number = answer.body && Number.isInteger(answer.body.code) ? ", problem " + answer.body.code : "";
  const status = " (" + answer.status + number + ")";
  if (answer.status === 401 || answer.status === 403) return "the " + service + " did not accept the shop's key or sender" + status;
  if (answer.status === 429) return "the " + service + " asked to slow down" + status;
  if (answer.status >= 500) return "the " + service + " had a problem" + status;
  return "the " + service + " refused the message" + status;
}

function isGood(answer) {
  return Boolean(answer) && answer.status >= 200 && answer.status < 300;
}

function base64(text) {
  return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""));
}

export function makeMail(env, options = {}) {
  const settings = env || {};
  const send = options.fetch || ((url, request) => globalThis.fetch(url, request));
  const replyTo = oneLine(options.replyTo) || null;

  /* Resend keeps the Idempotency-Key for a day: the second try can not become a second email,
     also when the first one did arrive and only its answer was lost. */
  async function sendEmail(message) {
    if (!settings.RESEND_API_KEY) return { ok: false, held: HELD.email };
    if (!settings.MAIL_FROM) return { ok: false, held: HELD.from };
    const body = {
      from: oneLine(settings.MAIL_FROM), to: [message.to], subject: oneLine(message.subject),
      text: message.text, html: htmlFrom(message.text, options.siteUrl)
    };
    if (replyTo) body.reply_to = replyTo;
    if (replyTo && MAY_UNSUBSCRIBE.includes(message.template)) body.headers = { "List-Unsubscribe": "<mailto:" + encodeURI(replyTo) + "?subject=Unsubscribe>" };
    const request = {
      headers: { "Authorization": "Bearer " + settings.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(body)
    };
    let answer = await ask(send, RESEND_ADDRESS, request);
    if (!answer || answer.status >= 500) answer = await ask(send, RESEND_ADDRESS, request);
    return isGood(answer) ? { ok: true } : { ok: false, error: reasonFor("mail service", answer) };
  }

  /* Twilio has no such key. After a 5xx it is tried once more; when no answer came at all the
     text may be on its way, so it is left to the next round of the sweep. */
  async function sendText(message) {
    if (!settings.TWILIO_ACCOUNT_SID || !settings.TWILIO_AUTH_TOKEN || !settings.TWILIO_FROM) return { ok: false, held: HELD.sms };
    const to = fullNumber(message.to);
    if (!to) return { ok: false, error: "that is not a number a text can go to" };
    const form = new URLSearchParams({ To: to, Body: message.text });
    form.set(settings.TWILIO_FROM.startsWith("MG") ? "MessagingServiceSid" : "From", settings.TWILIO_FROM);
    const url = TWILIO_ADDRESS + encodeURIComponent(settings.TWILIO_ACCOUNT_SID) + "/Messages.json";
    const request = {
      headers: {
        "Authorization": "Basic " + base64(settings.TWILIO_ACCOUNT_SID + ":" + settings.TWILIO_AUTH_TOKEN),
        "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"
      },
      body: form.toString()
    };
    let answer = await ask(send, url, request);
    if (answer && answer.status >= 500) answer = await ask(send, url, request);
    return isGood(answer) ? { ok: true } : { ok: false, error: reasonFor("text service", answer) };
  }

  return {
    send: async (message) => {
      if (!message || !message.to || !message.text) return { ok: false, error: "the message has no address or no words" };
      if (message.channel === "sms") return sendText(message);
      return sendEmail(message);
    }
  };
}
