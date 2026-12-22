/* The business core: sending operations to the server (API.md sections 10 and 11).

   Only loaded when shop.js has `live` set. In a demo the operations run in the page.

     const live = CoreLive.make(shop, { fetch, timeoutMs, sentence });
     await live.call("book.start", args, sessionToken) -> { ok: true, ... } | { ok: false, error: { code, message, field } }

   call never rejects. A refusal comes back exactly as the server gave it. When there is no
   usable answer (offline, too slow, not JSON) the code is "server" and `noAnswer` is true:
   it is not known whether the server did anything. core.js sends a read again once. It never
   sends a write again by itself: the site does that, with the same idem, so nothing is made twice.

   Nothing is logged here, because arguments and answers are about people. Cookies are never sent:
   who is calling comes from the session token alone. */
(function (root) {
  "use strict";

  const TIMEOUT = 20 * 1000;

  const SAY = {
    offline: "We could not reach the shop. Please check your connection and try again.",
    slow: "The shop is taking too long to answer. Please try again.",
    broken: "Something went wrong on our side. Please try again."
  };

  function noAnswer(message) {
    return { ok: false, error: { code: "server", message: message, field: null, noAnswer: true } };
  }

  /* What the server said, when it is words. A lone code word is not, and must not reach a visitor.
     core.js hands in its own (`sentence`), which knows a sentence for every code. */
  function plainSentence(error) {
    return typeof error.message === "string" && /\S\s+\S/.test(error.message) ? error.message : SAY.broken;
  }

  /* An answer is only an answer when it has the shape section 9 promises. A page from a
     proxy, a half answer, or an "ok" that came with an error status does not count. */
  function readAnswer(status, text, sentence) {
    let body = null;
    try {
      body = JSON.parse(text);
    } catch (err) {
      return noAnswer(SAY.broken);
    }
    if (body === null || typeof body !== "object") return noAnswer(SAY.broken);
    if (body.ok === true && status >= 200 && status < 300) return body;
    const error = body.ok === false ? body.error : null;
    if (!error || typeof error.code !== "string") return noAnswer(SAY.broken);
    return {
      ok: false,
      error: Object.assign({}, error, { message: sentence(error), field: error.field || null })
    };
  }

  function make(shop, options) {
    const settings = options || {};
    if (!shop || !shop.id || !shop.live || !shop.live.api) throw new Error("CoreLive.make: the shop has no live.api");
    // Read when it is used, so that a page (or a test) that replaces fetch later is still heard.
    const send = settings.fetch || function (url, request) { return root.fetch(url, request); };
    const timeoutMs = settings.timeoutMs || TIMEOUT;

    function requestOf(op, args, session, signal) {
      const headers = { "content-type": "application/json", accept: "application/json" };
      if (session) headers.authorization = "Bearer " + session;
      return {
        method: "POST",
        headers: headers,
        body: JSON.stringify({ op: op, args: args === undefined || args === null ? {} : args, shop: shop.id }),
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        redirect: "error", // the token must not follow a redirect to another address
        signal: signal
      };
    }

    async function call(op, args, session) {
      const stopper = new AbortController();
      let late = false;
      // The clock keeps running while the body arrives: a server that starts and never finishes is slow too.
      const timer = root.setTimeout(function () { late = true; stopper.abort(); }, timeoutMs);
      try {
        const response = await send(shop.live.api, requestOf(op, args, session, stopper.signal));
        return readAnswer(response.status, await response.text(), settings.sentence || plainSentence);
      } catch (err) {
        return noAnswer(late ? SAY.slow : SAY.offline);
      } finally {
        root.clearTimeout(timer);
      }
    }

    return { call: call };
  }

  root.CoreLive = { make: make };
})(typeof globalThis !== "undefined" ? globalThis : this);
