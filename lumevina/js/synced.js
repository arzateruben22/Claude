/* Lumevina — one safe way for Studio to save a whole setting to the website (Dec 8 2026)
 *
 * Hours, last-minute openings, drop-ship settings and page wording each save as one whole setting. They used to
 * share three problems that made Evelyn's changes undo themselves:
 *   1. two quick saves could reach the server out of order, and the older one won;
 *   2. opening Studio loaded the server's copy over a change that hadn't reached the server yet;
 *   3. an editor could start from a stale copy and save it over newer changes.
 * Every editor now goes through this: saves leave one at a time, always the newest copy; a change not yet on the
 * server is marked pending, kept, and sent again (never replaced); and the server's copy only lands when nothing
 * newer is waiting here.
 *
 *   var sync = LumevinaSync({ key, row, body(local) → request body, read() → local copy, onLoad(serverValue), onStatus(status) })
 *   sync.saved()   call right after writing the new copy locally
 *   sync.load()    read the server's copy (on page load)
 *   sync.status()  "saving" | "saved" | "failed" | "no_key" | null
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var ls = {
    get: function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  };

  /* a redraw that waits while she's typing in a box inside `box`, and runs once she leaves it (a redraw used to wipe
     what she was typing) */
  var calm = function (box, fn) {
    var waiting = false;
    var typing = function () { var a = document.activeElement; return a && box && box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
    var run = function () {
      if (!typing()) { fn(); return; }
      if (waiting) return;
      waiting = true;
      var later = function () { setTimeout(function () { if (typing()) return; box.removeEventListener("focusout", later); waiting = false; fn(); }, 0); };
      box.addEventListener("focusout", later);
    };
    return run;
  };

  window.LumevinaSync = function (o) {
    var PENDING = o.key + "_pending", inFlight = false, again = false, lastWrite = 0, status = null, waiters = [];
    var tell = function () {
      if (o.onStatus) { try { o.onStatus(status); } catch (e) { /* keep going */ } }
      /* saved() promises settle once the newest copy is on the server (or it couldn't be) */
      if (status === "saved" || status === "failed" || status === "no_key") { var w = waiters; waiters = []; w.forEach(function (fn) { fn(status); }); }
    };
    var push = function () {
      if (!LIVE) return;
      var key = ls.get("lumevina_studio_key");
      if (!key) { status = "no_key"; tell(); return; }
      if (inFlight) { again = true; return; }
      inFlight = true; again = false;
      var mark = ls.get(PENDING);
      status = "saving"; tell();
      fetch(base + "/functions/v1/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
        body: JSON.stringify(o.body(o.read()))
      }).then(function (r) {
        inFlight = false;
        if (r.ok) { if (!again && ls.get(PENDING) === mark) ls.del(PENDING); status = again ? "saving" : "saved"; }
        else status = "failed";
      }, function () { inFlight = false; status = "failed"; }).then(function () { tell(); if (again) push(); });
    };
    return {
      saved: function () {
        lastWrite = Date.now(); ls.set(PENDING, new Date().toISOString());
        if (!LIVE) { ls.del(PENDING); return Promise.resolve("saved"); }
        var p = new Promise(function (res) { waiters.push(res); });
        push();
        return p;
      },
      load: function () {
        if (!LIVE || !window.fetch) return;
        var asked = Date.now();
        fetch(base + "/rest/v1/site_settings?key=eq." + o.row + "&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
          .then(function (r) { return r.ok ? r.json() : []; })
          .then(function (rows) {
            /* a change made here meanwhile, or one that never reached the server, wins: send it again */
            if (lastWrite > asked || (ls.get(PENDING) && ls.get("lumevina_studio_key"))) { push(); return; }
            ls.del(PENDING);
            var v = rows && rows[0] && rows[0].value;
            if (v) o.onLoad(v);
          }, function () { /* offline: the last copy stands */ });
      },
      push: push,
      status: function () { return status; }
    };
  };
  window.LumevinaSync.calm = calm;
})();
