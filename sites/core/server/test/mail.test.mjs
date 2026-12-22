/* mail.mjs against a stand-in for the two services: what is sent to them, what is
   made of their answers, and that nothing about a customer is ever repeated. */

import test from "node:test";
import assert from "node:assert/strict";
import { fullNumber, htmlFrom, makeMail } from "../mail.mjs";

const EMAIL = { RESEND_API_KEY: "re_stub", MAIL_FROM: "Test Shop <hello@shop.example>" };
const SMS = { TWILIO_ACCOUNT_SID: "ACstub", TWILIO_AUTH_TOKEN: "token_stub", TWILIO_FROM: "+15550100100" };
const LETTER = { channel: "email", to: "cleo@example.com", subject: "Your visit", text: "See you soon.\n\nTest Shop" };
const TEXT = { channel: "sms", to: "(555) 010-0142", text: "See you soon." };

/* answers: one for each call, in order. A number is a status, an Error is no answer at all. */
function standIn(...answers) {
  const calls = [];
  const send = async (url, request) => {
    calls.push({ url: String(url), request });
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) throw next;
    if (typeof next === "number") return new Response("{\"message\":\"cleo@example.com is not right\"}", { status: next });
    return next instanceof Response ? next.clone() : Response.json(next);
  };
  return { calls, send };
}

function mailWith(env, answers, more) {
  const service = standIn(...answers);
  return Object.assign(makeMail(env, Object.assign({ fetch: service.send, replyTo: "desk@shop.example", siteUrl: "https://shop.example" }, more)), { calls: service.calls });
}

/* ---------- email ---------- */

test("an email goes to Resend with one text part and one plain HTML part", async () => {
  const mail = mailWith(EMAIL, [{ id: "1" }]);
  assert.deepEqual(await mail.send(LETTER), { ok: true });
  assert.equal(mail.calls.length, 1);
  const { url, request } = mail.calls[0];
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(request.method, "POST");
  assert.equal(request.redirect, "manual", "the key is not carried to another address");
  assert.equal(request.headers.Authorization, "Bearer re_stub");
  assert.match(request.headers["Idempotency-Key"], /^[0-9a-f-]{36}$/);
  assert.deepEqual(JSON.parse(request.body), {
    from: "Test Shop <hello@shop.example>", to: ["cleo@example.com"], subject: "Your visit", text: "See you soon.\n\nTest Shop",
    html: "<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><p>See you soon.</p>\n<p>Test Shop</p></body></html>",
    reply_to: "desk@shop.example"
  });
});

test("a shop without an email has no reply address and no unsubscribe", async () => {
  const mail = mailWith(EMAIL, [{ id: "1" }], { replyTo: null });
  await mail.send(Object.assign({ template: "come_back" }, LETTER));
  const body = JSON.parse(mail.calls[0].request.body);
  assert.equal("reply_to" in body, false);
  assert.equal("headers" in body, false);
});

test("only an invitation and a thank you say how to unsubscribe", async () => {
  for (const [template, has] of [["come_back", true], ["thanks", true], ["booking_confirmed", false], ["reminder", false], [undefined, false]]) {
    const mail = mailWith(EMAIL, [{ id: "1" }]);
    await mail.send(Object.assign({ template }, LETTER));
    const { headers } = JSON.parse(mail.calls[0].request.body);
    assert.deepEqual(headers, has ? { "List-Unsubscribe": "<mailto:desk@shop.example?subject=Unsubscribe>" } : undefined, String(template));
  }
});

test("a line break can not add a header", async () => {
  const mail = mailWith(EMAIL, [{ id: "1" }], { replyTo: "desk@shop.example\r\nBcc: all@example.com" });
  await mail.send(Object.assign({}, LETTER, { subject: "Hello\r\nBcc: all@example.com\u0000" }));
  const body = JSON.parse(mail.calls[0].request.body);
  assert.equal(body.subject, "Hello Bcc: all@example.com");
  assert.equal(/[\r\n]/.test(body.reply_to), false);
});

test("what a customer typed stays text in the HTML part, and only the shop's own links are links", () => {
  const html = htmlFrom("From <img src=x onerror=\"alert(1)\"> & 'friends'\nhttps://shop.example/account.html#m=abc&x=1\nhttps://evil.example/a https://shop.example.evil.example/b", "https://shop.example/some/page");
  assert.equal(html.includes("<img"), false);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; &amp; &#39;friends&#39;<br>/);
  assert.match(html, /<a href="https:\/\/shop\.example\/account\.html#m=abc&amp;x=1">/);
  assert.equal(html.match(/<a /g).length, 1);
  assert.equal(htmlFrom("https://shop.example/", null).includes("<a "), false);
  assert.equal(htmlFrom("https://[broken", "https://shop.example").includes("<a "), false);
});

/* ---------- texts ---------- */

test("a text goes to Twilio as a form, from a number or from a messaging service", async () => {
  const mail = mailWith(SMS, [{ sid: "SM1" }]);
  assert.deepEqual(await mail.send(TEXT), { ok: true });
  const { url, request } = mail.calls[0];
  assert.equal(url, "https://api.twilio.com/2010-04-01/Accounts/ACstub/Messages.json");
  assert.equal(request.headers.Authorization, "Basic " + Buffer.from("ACstub:token_stub").toString("base64"));
  assert.equal(request.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(request.body)), { To: "+15550100142", Body: "See you soon.", From: "+15550100100" });

  const other = mailWith(Object.assign({}, SMS, { TWILIO_FROM: "MGstub" }), [{ sid: "SM1" }]);
  await other.send(TEXT);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(other.calls[0].request.body)), { To: "+15550100142", Body: "See you soon.", MessagingServiceSid: "MGstub" });
});

test("numbers the way people type them", () => {
  const cases = [
    ["(555) 010-0142", "+15550100142"], ["1 555 010 0142", "+15550100142"], ["+44 20 7946 0018", "+442079460018"], ["0044 20 7946 0018", "+442079460018"],
    ["010-0142", null], ["155 010 0142", null], ["+0 123", null], ["", null], [null, null], ["call me", null]
  ];
  for (const [typed, full] of cases) assert.equal(fullNumber(typed), full, String(typed));
});

test("a number no text can go to is not sent anywhere", async () => {
  const mail = mailWith(SMS, [{ sid: "SM1" }]);
  assert.deepEqual(await mail.send(Object.assign({}, TEXT, { to: "010-0142" })), { ok: false, error: "that is not a number a text can go to" });
  assert.equal(mail.calls.length, 0);
});

/* ---------- when there is no service ---------- */

test("without a service a message is held and nothing is called", async () => {
  const cases = [
    [{}, LETTER, "no mail service connected"], [SMS, LETTER, "no mail service connected"], [{ RESEND_API_KEY: "re_stub" }, LETTER, "no sender address set for the mail service"],
    [{}, TEXT, "no text service connected"], [EMAIL, TEXT, "no text service connected"], [Object.assign({}, SMS, { TWILIO_FROM: "" }), TEXT, "no text service connected"]
  ];
  for (const [env, message, held] of cases) {
    const mail = mailWith(env, [{}]);
    assert.deepEqual(await mail.send(message), { ok: false, held });
    assert.equal(mail.calls.length, 0);
  }
  assert.equal((await makeMail(null).send(LETTER)).held, "no mail service connected");
});

test("a message without an address or without words is an error, not a crash", async () => {
  const mail = mailWith(EMAIL, [{}]);
  for (const message of [undefined, {}, { channel: "email", to: "", text: "x" }, { channel: "email", to: "a@example.com", text: "" }]) {
    assert.equal((await mail.send(message)).ok, false);
  }
  assert.equal(mail.calls.length, 0);
});

/* ---------- when the service has a problem ---------- */

test("one second try after a 5xx, with the same key, so it can not arrive twice", async () => {
  const mail = mailWith(EMAIL, [503, { id: "1" }]);
  assert.deepEqual(await mail.send(LETTER), { ok: true });
  assert.equal(mail.calls.length, 2);
  assert.equal(mail.calls[0].request.headers["Idempotency-Key"], mail.calls[1].request.headers["Idempotency-Key"]);
  await mail.send(LETTER);
  assert.notEqual(mail.calls[2].request.headers["Idempotency-Key"], mail.calls[0].request.headers["Idempotency-Key"], "another message has another key");

  const down = mailWith(EMAIL, [500]);
  assert.deepEqual(await down.send(LETTER), { ok: false, error: "the mail service had a problem (500)" });
  assert.equal(down.calls.length, 2);
});

test("no answer: an email is tried once more, a text is not, because it may be on its way", async () => {
  const mail = mailWith(EMAIL, [new Error("timeout for cleo@example.com")]);
  assert.deepEqual(await mail.send(LETTER), { ok: false, error: "the mail service did not answer" });
  assert.equal(mail.calls.length, 2);
  const text = mailWith(SMS, [new Error("timeout")]);
  assert.deepEqual(await text.send(TEXT), { ok: false, error: "the text service did not answer" });
  assert.equal(text.calls.length, 1);
  const twice = mailWith(SMS, [502, { sid: "SM1" }]);
  assert.deepEqual(await twice.send(TEXT), { ok: true });
});

test("a refusal is not tried again, and its reason holds nothing the service said", async () => {
  const cases = [[401, "did not accept the shop's key or sender (401)"], [403, "did not accept the shop's key or sender (403)"], [422, "refused the message (422)"], [429, "asked to slow down (429)"], [302, "refused the message (302)"]];
  for (const [status, words] of cases) {
    for (const [env, message, service] of [[EMAIL, LETTER, "mail"], [SMS, TEXT, "text"]]) {
      const mail = mailWith(env, [status]);
      const answer = await mail.send(message);
      assert.deepEqual(answer, { ok: false, error: "the " + service + " service " + words });
      assert.equal(mail.calls.length, 1);
    }
  }
  const coded = mailWith(SMS, [Response.json({ code: 21610, message: "+15550100142 unsubscribed" }, { status: 400 })]);
  assert.deepEqual(await coded.send(TEXT), { ok: false, error: "the text service refused the message (400, problem 21610)" });
  const page = mailWith(EMAIL, [new Response("<html>gateway</html>", { status: 404 })]);
  assert.deepEqual(await page.send(LETTER), { ok: false, error: "the mail service refused the message (404)" });
});

test("every call has an end, and nothing is written to the log", async (t) => {
  const lines = [];
  for (const name of ["log", "warn", "error", "info"]) t.mock.method(console, name, (...words) => lines.push(words));
  for (const [env, message] of [[EMAIL, LETTER], [SMS, TEXT]]) {
    const mail = mailWith(env, [500]);
    await mail.send(message);
    assert.ok(mail.calls.every((call) => call.request.signal instanceof AbortSignal));
  }
  assert.deepEqual(lines, []);
});
