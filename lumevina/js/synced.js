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
 *
 * Two devices (her phone and her laptop), same day: before a save leaves, the server's copy is read again. When it has
 * changed since this device last saw it, only what she changed HERE is laid over the newer copy (field by field, list
 * item by list item), and that is what's saved. A tab left open used to save its old copy over what she had changed on
 * the other device. A save that fails goes again by itself (4 s, 10 s, 30 s, then every minute, and when the signal
 * returns), and a tab she comes back to reads the server's copy again.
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

  /* the same content, whatever order its fields are in (the server stores them sorted); `at` is only a timestamp */
  var canon = function (v, top) {
    if (Array.isArray(v)) return v.map(function (x) { return canon(x); });
    if (v && typeof v === "object") { var o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined && !(top && k === "at")) o[k] = canon(v[k]); }); return o; }
    return v;
  };
  var same = function (a, b) { return JSON.stringify(canon(a === undefined ? null : a, true)) === JSON.stringify(canon(b === undefined ? null : b, true)); };
  var isObj = function (v) { return !!v && typeof v === "object" && !Array.isArray(v); };
  /* b: the server copy this device started from, l: this device's copy, r: the server's copy now.
     What she changed here (l differs from b) wins; everything else is the server's. */
  var mergeArr = function (b, l, r) {
    b = Array.isArray(b) ? b : [];
    var keyed = function (a) { return a.every(function (x) { return isObj(x) && x.id != null; }); };
    var plain = function (a) { return a.every(function (x) { return x === null || typeof x !== "object"; }); };
    if (keyed(b) && keyed(l) && keyed(r)) {
      var idx = function (list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; };
      var bm = idx(b), lm = idx(l), rm = idx(r), out = [];
      r.forEach(function (x) { if (bm[x.id] && !lm[x.id]) return; out.push(lm[x.id] && !same(lm[x.id], bm[x.id]) ? lm[x.id] : x); });
      l.forEach(function (x) { if (!rm[x.id] && (!bm[x.id] || !same(x, bm[x.id]))) out.push(x); });
      return out;
    }
    if (plain(b) && plain(l) && plain(r)) {
      var keep = r.filter(function (x) { return !(b.indexOf(x) !== -1 && l.indexOf(x) === -1); });     /* taken off here */
      l.forEach(function (x) { if (b.indexOf(x) === -1 && keep.indexOf(x) === -1) keep.push(x); });    /* added here */
      return keep;
    }
    /* a fixed list (the seven days of her week): place by place */
    if (b.length === l.length && l.length === r.length) return l.map(function (x, i) { return merge(b[i], x, r[i]); });
    return l;
  };
  var merge = function (b, l, r) {
    if (Array.isArray(l) && Array.isArray(r)) return mergeArr(b, l, r);
    if (!isObj(l) || !isObj(r)) return same(l, b) ? r : l;
    b = isObj(b) ? b : {};
    var out = {}, keys = {};
    Object.keys(r).forEach(function (k) { out[k] = r[k]; });
    Object.keys(b).forEach(function (k) { keys[k] = 1; }); Object.keys(l).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      if (k === "at" || same(l[k], b[k])) return;          /* not touched here */
      if (l[k] === undefined) { delete out[k]; return; }   /* taken off here */
      out[k] = r[k] === undefined ? l[k] : merge(b[k], l[k], r[k]);
    });
    return out;
  };
  var all = [];

  window.LumevinaSync = function (o) {
    var PENDING = o.key + "_pending", BASE = o.key + "_base", inFlight = false, again = false, lastWrite = 0, lastLoad = 0, loaded = false, status = null, waiters = [];
    var retryTimer = null, retryN = 0;
    var baseCopy = function () { try { var v = JSON.parse(ls.get(BASE) || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } };
    var setBase = function (v) { ls.set(BASE, JSON.stringify(v)); };
    var rest = function () {
      return fetch(base + "/rest/v1/site_settings?key=eq." + o.row + "&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
        .then(function (r) { if (!r.ok) throw new Error("read " + r.status); return r.json(); })
        .then(function (rows) { return (rows && rows[0] && rows[0].value) || null; });
    };
    var retryLater = function () {
      if (retryTimer || !ls.get(PENDING)) return;
      var wait = [4000, 10000, 30000, 60000][Math.min(retryN, 3)]; retryN++;
      retryTimer = setTimeout(function () { retryTimer = null; if (ls.get(PENDING)) push(); }, wait);
    };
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
      var mark = ls.get(PENDING), sent = null;
      status = "saving"; tell();
      /* the server's copy first: if her other device changed it since this one last saw it, her change here goes on top of that */
      rest().then(function (remote) {
        var bc = baseCopy(), local = o.read();
        if (remote && bc && !same(remote, bc)) {
          var m = merge(bc, local, remote);
          setBase(remote);
          if (!same(m, local)) { o.onLoad(m); }
        }
      }, function () { /* couldn't read it: the save below still tries */ }).then(function () {
        sent = o.read();
        return fetch(base + "/functions/v1/studio", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
          body: JSON.stringify(o.body(sent))
        });
      }).then(function (r) {
        inFlight = false;
        if (r.ok) { retryN = 0; setBase(sent); if (!again && ls.get(PENDING) === mark) ls.del(PENDING); status = again ? "saving" : "saved"; }
        else { status = "failed"; retryLater(); }
      }, function () { inFlight = false; status = "failed"; retryLater(); }).then(function () { tell(); if (again) push(); });
    };
    var load = function () {
      if (!LIVE || !window.fetch) return;
      var asked = Date.now(); lastLoad = asked;
      rest().then(function (v) {
        /* a change made here meanwhile, or one that never reached the server, wins: send it again (laid over the server's copy) */
        if (lastWrite > asked || (ls.get(PENDING) && ls.get("lumevina_studio_key"))) { push(); return; }
        ls.del(PENDING);
        var first = !loaded; loaded = true;
        if (!v) { setBase({}); return; }   /* nothing saved yet: whatever her other device saves first is kept under her change here */
        var changed = !same(v, o.read());
        setBase(v);
        if (changed || first) o.onLoad(v);
      }, function () { /* offline: the last copy stands */ });
    };
    var me = {
      refresh: function () {
        if (inFlight) return;
        if (ls.get(PENDING) && ls.get("lumevina_studio_key")) { if (!retryTimer) push(); return; }
        if (loaded && Date.now() - lastLoad > 30000) load();
      },
      online: function () { if (ls.get(PENDING)) push(); }
    };
    all.push(me);
    return {
      saved: function () {
        lastWrite = Date.now(); ls.set(PENDING, new Date().toISOString());
        if (!LIVE) { ls.del(PENDING); return Promise.resolve("saved"); }
        var p = new Promise(function (res) { waiters.push(res); });
        push();
        return p;
      },
      load: load,
      push: push,
      status: function () { return status; }
    };
  };
  /* coming back to a tab that's been open a while: read the server's copy again, and send anything still waiting */
  var back = function () { if (document.visibilityState === "hidden") return; all.forEach(function (m) { m.refresh(); }); };
  document.addEventListener("visibilitychange", back);
  window.addEventListener("focus", back);
  window.addEventListener("online", function () { all.forEach(function (m) { m.online(); }); });
  window.LumevinaSync.calm = calm;
  window.LumevinaSync.merge = merge;
})();
