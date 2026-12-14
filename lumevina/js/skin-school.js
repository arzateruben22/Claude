/* Lumevina Skin School, rebuilt: the one script the school's pages load (skin-school/**). Private working copy.
 *
 * Plain ES2017, no dependencies, nothing fetched. It reads the page's own data from
 * <script type="application/json" id="sk-data"> (written by scripts/build-skin-school.mjs) and upgrades the page:
 * every block is already readable HTML without it.
 *
 * What it keeps, and where: ONLY in this browser, in localStorage["lumevina_school"] (the old school's key, kept so
 * progress carries over). Existing fields keep their meaning (done, last, tier, name, quiz); everything new goes under
 * v2 (docs/skin-school/CONTRACT.md, section 4). Unknown fields are never dropped. Nothing is sent anywhere.
 *
 * window.SkinSchool, for the pages built on top of this (entry, course home, Shelf Edit, routine, finish):
 *   store        all() get(path, fallback) set(path, value, opts) update(fn, opts) undo() canUndo() on(fn)
 *                exportText() exportFile() importText(text) importFile(file) clear() ok()
 *                path is an array (["v2","work","3-1","first-look"]) or a dot string ("v2.routine.am")
 *                opts: { silent: true } no "saved" notice and no undo step · { coalesce: "key" } one undo step per burst
 *   data         the page's sk-data            course   { order, free, optional, level1, ready }
 *   work(lessonId, blockId)                    a block's saved value
 *   lessonUrl(id) siteUrl(path)                addresses from this page (relative; index.html added in a packaged copy)
 *   continueId() isDone(id) markDone(id, on) access(id) unlock()
 *   register(type, fn)                         add or replace a widget: fn(el, live, def, ctx)
 *   mount(root)                                upgrade the blocks inside root (called once for the page at load)
 *   mountShelf()                               mount the Shelf Edit blocks again (after setting SkinSchool.shelf)
 *   shelf                                      The Shelf Edit: { mount(el, live, def, ctx) for a lesson's shelf block,
 *                                              render(el, { stage, prompt, full }), saveDraft(stage), read(), counts(items),
 *                                              use("mine" | "sample"), write(fn, opts) }. See "the pages around the lessons".
 *   saved(statusEl, text) say(statusEl, text)  the quiet "Saved on this device only." line, with Undo
 *   deviceControls(el)                         render Undo / Export / Import / Print / Clear into el
 *   review                                     true in review mode (?review=1, remembered for the tab; ?review=0 ends it)
 *   esc(text) h(html)                          small helpers
 */
(function () {
  "use strict";
  var KEY = "lumevina_school", BAK = "lumevina_school_bak", UNDO = "lumevina_school_undo", REVIEW = "sk_review";
  var doc = document, root = doc.documentElement;

  /* ── the page's data ── */
  var DATA = {};
  try { DATA = JSON.parse(doc.getElementById("sk-data").textContent) || {}; } catch (e) { DATA = {}; }
  var COURSE = DATA.course || { order: [], free: [], optional: [], level1: 0 };
  var COPY = DATA.copy || {};
  var CL = COPY.lesson || {}, CD = COPY.device || {};
  var LESSON = DATA.lesson || null;
  var BLOCKS = DATA.blocks || {};

  /* ── small helpers ── */
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function h(html) { var t = doc.createElement("template"); t.innerHTML = String(html).trim(); return t.content.firstElementChild; }
  function $(sel, el) { return (el || doc).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function toPath(p) { return Array.isArray(p) ? p.slice() : String(p).split("."); }
  function longDate(iso) { try { return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }); } catch (e) { return ""; } }
  function focusOn(el) { if (!el) return; if (!el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName)) el.setAttribute("tabindex", "-1"); try { el.focus({ preventScroll: false }); } catch (e) { el.focus(); } }
  var uid = 0;
  function nextId(p) { uid += 1; return "sk-" + p + "-" + uid; }

  /* ── addresses ── */
  function siteUrl(p) {
    var m = /^([^#?]*)([#?].*)?$/.exec(String(p || "")), file = m[1], tail = m[2] || "";
    if (DATA.index && (file === "" || /\/$/.test(file))) file += "index.html";
    return ((DATA.root || "") + file || "./") + tail;
  }
  function lessonUrl(id) { return siteUrl("skin-school/lesson/" + id + "/"); }

  /* ── the store: one object in localStorage, read whole and written whole ── */
  var mem = null, storageOk = true, corrupt = false, listeners = [], savedOnce = false, lastBurst = { key: null, at: 0 }, undoRaw;
  function rawRead() {
    if (!storageOk) return mem;
    try { return localStorage.getItem(KEY); } catch (e) { storageOk = false; return mem; }
  }
  function parse(raw) {
    corrupt = false;
    if (raw == null || raw === "") return {};
    try { var o = JSON.parse(raw); if (isObj(o)) return o; } catch (e) { /* fall through */ }
    corrupt = true;
    return {};
  }
  function rawWrite(str) {
    if (storageOk) {
      try {
        if (corrupt) { var old = localStorage.getItem(KEY); if (old != null && localStorage.getItem(BAK) == null) localStorage.setItem(BAK, old); }   // never throw away what we could not read
        if (str == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, str);
        corrupt = false;
        return true;
      } catch (e) { storageOk = false; }
    }
    mem = str; noStoreNotice();
    return false;
  }
  function rememberUndo(prevRaw) {
    undoRaw = prevRaw == null ? "" : prevRaw;
    try { sessionStorage.setItem(UNDO, undoRaw); } catch (e) { /* this tab only, then */ }
  }
  function readUndo() {
    if (undoRaw !== undefined) return undoRaw;
    try { var u = sessionStorage.getItem(UNDO); if (u != null) undoRaw = u; } catch (e) { /* none */ }
    return undoRaw;
  }
  function emit(info) { var st = store.all(); listeners.slice().forEach(function (fn) { try { fn(st, info || {}); } catch (e) { if (window.console) console.error(e); } }); }

  var store = {
    key: KEY,
    /** true while this browser is really keeping the work */
    ok: function () { rawRead(); return storageOk; },
    all: function () { return parse(rawRead()); },
    get: function (path, fallback) {
      var o = store.all(), p = toPath(path);
      for (var i = 0; i < p.length; i++) { if (!isObj(o) && !Array.isArray(o)) return fallback; o = o[p[i]]; if (o === undefined) return fallback; }
      return o;
    },
    /** Change the saved object with fn(state) (mutate it, or return a new one). Everything else in it is kept. */
    update: function (fn, opts) {
      opts = opts || {};
      var prevRaw = rawRead(), st = parse(prevRaw);
      var out = fn(st); if (isObj(out)) st = out;
      var next = JSON.stringify(st);
      if (next === (prevRaw || "{}") || next === prevRaw) return st;
      if (!opts.silent) {
        var now = Date.now();
        if (!(opts.coalesce && lastBurst.key === opts.coalesce && now - lastBurst.at < 30000)) rememberUndo(prevRaw);
        lastBurst = { key: opts.coalesce || null, at: now };
      }
      rawWrite(next);
      emit({ path: opts.path || null, origin: opts.origin || null, silent: !!opts.silent });
      return st;
    },
    /** Set one value. undefined removes it. */
    set: function (path, value, opts) {
      var p = toPath(path); opts = opts || {}; opts.path = p;
      return store.update(function (st) {
        var o = st;
        for (var i = 0; i < p.length - 1; i++) { if (!isObj(o[p[i]])) o[p[i]] = {}; o = o[p[i]]; }
        if (value === undefined) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = value;
      }, opts);
    },
    canUndo: function () { return readUndo() !== undefined; },
    /** Put back what was there before the last change (and a second undo puts the change back). */
    undo: function () {
      var u = readUndo(); if (u === undefined) return false;
      var cur = rawRead();
      rawWrite(u === "" ? null : u);
      rememberUndo(cur); lastBurst = { key: null, at: 0 };
      emit({ undo: true });
      return true;
    },
    exportText: function () { return JSON.stringify({ app: "Lumevina Skin School", key: KEY, exported: new Date().toISOString(), note: "Your saved work from one browser. Import it on the Skin School page of another.", data: store.all() }, null, 2); },
    /** Download the saved work as a JSON file. Returns the file name. */
    exportFile: function () {
      var d = new Date(), name = "lumevina-skin-school-" + d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) + ".json";
      var url = URL.createObjectURL(new Blob([store.exportText()], { type: "application/json" }));
      var a = doc.createElement("a"); a.href = url; a.download = name; a.style.display = "none";
      doc.body.appendChild(a); a.click();
      setTimeout(function () { doc.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
      return name;
    },
    /** Replace the saved work with an exported copy. Throws an Error with a plain message if the text is not one. */
    importText: function (text) {
      var o;
      try { o = JSON.parse(text); } catch (e) { throw new Error("That file is not a Skin School copy: it could not be read."); }
      if (isObj(o) && o.key === KEY && isObj(o.data)) o = o.data;
      if (!isObj(o) || (o.key && o.key !== KEY)) throw new Error("That file is not a Skin School copy.");
      var known = ["done", "last", "tier", "name", "quiz", "v2"].some(function (k) { return k in o; });
      if (!known && Object.keys(o).length) throw new Error("That file does not look like a Skin School copy.");
      rememberUndo(rawRead()); lastBurst = { key: null, at: 0 };
      rawWrite(JSON.stringify(o));
      emit({ imported: true });
      return true;
    },
    importFile: function (file) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { try { resolve(store.importText(String(r.result))); } catch (e) { reject(e); } };
        r.onerror = function () { reject(new Error("That file could not be opened.")); };
        r.readAsText(file);
      });
    },
    /** Remove everything Skin School saved in this browser. Undo brings it back (in this tab). */
    clear: function () {
      rememberUndo(rawRead()); lastBurst = { key: null, at: 0 };
      rawWrite(null);
      emit({ cleared: true });
      return true;
    },
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  };
  window.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) emit({ external: true }); });

  function noStoreNotice() {
    if ($(".sk-nostore")) return;
    var n = h('<p class="sk-nostore" role="status">This browser is not letting the page save. Your answers will last until you close or reload this page.</p>');
    var top = $(".sk-top"); if (top && top.parentNode) top.parentNode.insertBefore(n, top.nextSibling);
  }

  /* ── the quiet status line under a block ── */
  function say(el, text, opts) {
    if (!el) return;
    opts = opts || {};
    el.textContent = text || "";
    if (opts.undo && store.canUndo()) {
      var b = h('<button type="button" class="sk-link">Undo</button>');
      b.addEventListener("click", function () {
        // The undo redraws whatever owns this line, and the line (with this button in it) is replaced. So note the
        // line's ancestors first, undo, then find the same block's new status line, say "Undone." there and put the
        // keyboard on it. Otherwise focus falls to the top of the page and nobody sees or hears a confirmation.
        var chain = [], n = el;
        while (n && n !== doc.body) { chain.push(n); n = n.parentNode; }
        var sel = el.hasAttribute("data-dev-status") ? "[data-dev-status]" : el.hasAttribute("data-sk-fresh-status") ? "[data-sk-fresh-status]" : "[data-sk-status]";
        store.undo();
        var line = doc.contains(el) ? el : null;
        for (var i = 1; i < chain.length && !line; i++) if (doc.contains(chain[i])) line = $(sel, chain[i]);
        if (!line) return;
        say(line, "Undone."); focusOn(line);
      });
      el.appendChild(b);
    }
  }
  /* a lined field grows with what is written in it (css: field-sizing). Where a browser does not do that itself, do it here. */
  var growsItself = !!(window.CSS && CSS.supports && CSS.supports("field-sizing", "content"));
  function grow(t) { if (growsItself || !t || t.tagName !== "TEXTAREA") return; t.style.height = "auto"; t.style.height = (t.scrollHeight + 2) + "px"; }
  doc.addEventListener("input", function (e) { grow(e.target); });
  doc.addEventListener("focusin", function (e) { grow(e.target); });
  /* a reorder control: a quiet underlined word like every other row action ("Change", "Take it off"), a 44px target */
  function mover(attr, label, up, off) {
    return '<button type="button" class="sk-link sk-mv" ' + attr + ' aria-label="' + esc(label) + '"' + (off ? " disabled" : "") + '><span class="sk-mv-long">' + (up ? "Move up" : "Move down") + '</span><span class="sk-mv-short">' + (up ? "Up" : "Down") + "</span></button>";
  }
  /** After a save: "Saved on this device only." the first time on a page, "Saved." after that. */
  function saved(el, text) {
    var line = !store.ok() ? "Not saved: this browser is blocking storage." : (text ? text + " " : "") + (savedOnce ? "Saved." : (CD.saved || "Saved on this device only."));
    savedOnce = true;
    say(el, line, { undo: store.ok() });
  }

  /* ── progress, access ── */
  function work(lessonId, blockId) { return store.get(["v2", "work", lessonId, blockId]); }
  function isDone(id) { var d = store.get("done"); return !!(isObj(d) && d[id]); }
  function markDone(id, on) {
    store.update(function (st) {
      if (!isObj(st.done)) st.done = {};
      if (on === false) delete st.done[id]; else { st.done[id] = new Date().toISOString(); st.last = id; }
    }, { path: ["done", id] });
  }
  /** Where "Continue" goes: the lesson last opened if it is unfinished, else the next unfinished one in order, else the
   *  first. Optional chapters are only offered from inside them, and a lesson that is still a placeholder is skipped. */
  function continueId() {
    var st = store.all(), done = isObj(st.done) ? st.done : {}, order = COURSE.order || [], opt = COURSE.optional || [], ready = COURSE.ready || order;
    if (!order.length) return null;
    var open = function (id) { return !done[id] && ready.indexOf(id) >= 0; };
    var at = order.indexOf(st.last), i;
    if (at >= 0 && open(st.last)) return st.last;
    var inOptional = at >= 0 && opt.indexOf(st.last) >= 0;
    for (i = at + 1; i < order.length; i++) if (open(order[i]) && (inOptional || opt.indexOf(order[i]) < 0)) return order[i];
    for (i = 0; i < order.length; i++) if (open(order[i]) && opt.indexOf(order[i]) < 0) return order[i];
    return null;
  }
  var review = false;
  try {
    var q = location.search;
    if (/[?&]review=1(&|$)/.test(q)) sessionStorage.setItem(REVIEW, "1");
    if (/[?&]review=0(&|$)/.test(q)) sessionStorage.removeItem(REVIEW);
    review = sessionStorage.getItem(REVIEW) === "1";
  } catch (e) { review = /[?&]review=1(&|$)/.test(location.search); }
  /** May this browser read the lesson? Simulated: the free set, or a tier saved here. Nothing is protected. */
  var paidOpen = {};   // protected build: lessons the server handed over on this page load
  function access(id) {
    if (COURSE.paid) return (COURSE.free || []).indexOf(id) >= 0 || !!paidOpen[id] || !!(LESSON && LESSON.fixture && LESSON.id === id);
    if (review || (COURSE.free || []).indexOf(id) >= 0 || (LESSON && LESSON.fixture && LESSON.id === id)) return true;
    var tier = store.get("tier");
    if (!tier) return false;
    return tier === "basics" ? (COURSE.order || []).indexOf(id) < (COURSE.level1 || 0) && (COURSE.order || []).indexOf(id) >= 0 : true;
  }
  function unlock() { if (!COURSE.paid) store.set("tier", "preview"); }
  function applyAccess() { if (LESSON && !LESSON.placeholder) root.classList.toggle("sk-open", access(LESSON.id)); }

  /* ── widgets ── */
  var widgets = {}, mounted = [];
  function register(type, fn) { widgets[type] = fn; }
  function ctxFor(el, id) {
    var lessonId = el.getAttribute("data-lesson") || (LESSON && LESSON.id) || DATA.page || "page";
    var path = ["v2", "work", lessonId, id], key = lessonId + ":" + id;
    return {
      id: id, lessonId: lessonId, path: path, key: key,
      get: function () { var v = store.get(path); return v === undefined ? undefined : clone(v); },
      set: function (v, opts) { opts = opts || {}; opts.origin = key; store.set(path, v, opts); },
      status: function () { var s = $("[data-sk-status]", el); if (!s) { s = h('<p class="sk-status" role="status" data-sk-status></p>'); el.appendChild(s); } return s; }
    };
  }
  function mount(scope) {
    $$("[data-sk]", scope || doc).forEach(function (el) {
      if (el.getAttribute("data-sk-on")) return;
      var type = el.getAttribute("data-sk"), id = el.getAttribute("data-id"), def = BLOCKS[id], live = $("[data-sk-live]", el);
      if (!widgets[type] || !def || !live) return;
      if (type === "shelf" && !(SkinSchool.shelf && typeof SkinSchool.shelf.mount === "function")) { shelfNotice(el, live, def); return; }
      el.setAttribute("data-sk-on", "1");
      var ctx = ctxFor(el, id), sync;
      try { sync = widgets[type](el, live, def, ctx); } catch (e) { if (window.console) console.error(e); return; }
      if (typeof sync === "function") { var m = { key: ctx.key, sync: sync, paths: [ctx.path].concat(sync.watch || []) }; m.seen = snapshot(m); mounted.push(m); }
    });
  }
  function snapshot(m) { return JSON.stringify(m.paths.map(function (p) { var v = store.get(p); return v === undefined ? null : v; })); }
  // a widget redraws only when ITS saved value changed under it (undo, import, clear, another tab): never because a
  // neighbour saved, so nobody loses their place or what they are typing
  store.on(function (st, info) {
    mounted.forEach(function (m) {
      var now = snapshot(m);
      if (now === m.seen) return;
      m.seen = now;
      if (info.origin !== m.key) m.sync();
    });
  });

  /* options as radios in ruled rows */
  function radios(name, opts, picked) {
    return '<div class="sk-opts">' + opts.map(function (o, i) {
      return '<label class="sk-opt"><input type="radio" name="' + name + '" value="' + i + '"' + (picked === i ? " checked" : "") + "><span>" + o.x + "</span></label>";
    }).join("") + "</div>";
  }
  function others(opts, pick, label) {
    var rest = opts.map(function (o, i) { return i === pick ? "" : "<div><dt>" + o.x + "</dt><dd>" + o.fb + "</dd></div>"; }).join("");
    return rest ? '<details class="sk-answer sk-others"><summary><span>' + label + '</span></summary><dl class="sk-rows">' + rest + "</dl></details>" : "";
  }

  /* case: a decision followed through, one step at a time */
  register("case", function (el, live, def, ctx) {
    var name = nextId("case"), editing = -1, draft = {}, timer = null;
    function val() { var v = ctx.get(); v = isObj(v) ? v : {}; if (!Array.isArray(v.picks)) v.picks = []; if (!Array.isArray(v.was)) v.was = []; if (typeof v.at !== "number") v.at = 0; if (typeof v.note !== "string") v.note = ""; return v; }
    function render(focusSel) {
      var v = val(), n = def.steps.length, html = '<p class="sk-scene">' + def.scene + "</p>", lastAnswered = true;
      for (var i = 0; i < n && i <= v.at; i++) {
        var s = def.steps[i], pick = typeof v.picks[i] === "number" ? v.picks[i] : null, was = Array.isArray(v.was[i]) ? v.was[i] : [];
        html += '<div class="sk-step" data-step="' + i + '">' + (n > 1 ? '<p class="sk-step-n">' + (i + 1) + " of " + n + "</p>" : "") + (s.say ? '<p class="sk-say">' + s.say + "</p>" : "");
        if (pick === null || editing === i) {
          var chosen = typeof draft[i] === "number" ? draft[i] : pick;
          html += '<fieldset><legend class="sk-q">' + s.ask + "</legend>" + radios(name + "-" + i, s.opts, chosen) + "</fieldset>" +
            '<p class="sk-acts"><button type="button" class="sk-btn sk-btn--solid" data-act="answer" data-i="' + i + '">That is my answer</button>' +
            (editing === i ? '<button type="button" class="sk-link" data-act="keep" data-i="' + i + '">Keep my earlier answer</button>' : "") + "</p>";
          if (pick === null) lastAnswered = false;
        } else {
          html += '<p class="sk-q">' + s.ask + '</p><div class="sk-fb" data-fb="' + i + '" tabindex="-1"><span class="sk-fb-k">Your answer</span><p class="sk-fb-pick">' + s.opts[pick].x + '</p><p class="sk-fb-x">' + s.opts[pick].fb + "</p></div>";
          was.forEach(function (w) { if (s.opts[w]) html += '<div class="sk-fb sk-was"><span class="sk-fb-k">Your earlier answer</span><p class="sk-fb-pick">' + s.opts[w].x + '</p><p class="sk-fb-x">' + s.opts[w].fb + "</p></div>"; });
          html += others(s.opts, pick, "What I would say to the other answers");
          var more = i === v.at && i < n - 1;
          html += '<p class="sk-acts">' + (more ? '<button type="button" class="sk-btn sk-btn--solid" data-act="go" data-i="' + i + '">Go on</button>' : "") +
            '<button type="button" class="sk-link" data-act="change" data-i="' + i + '">Change my answer</button></p>';
          if (s.then && (v.at > i || i === n - 1)) html += '<p class="sk-then" data-then="' + i + '" tabindex="-1"><span class="sk-then-k sk-k">One more fact</span>' + s.then + "</p>";
        }
        html += "</div>";
        if (pick === null) break;
      }
      var finished = v.at >= n - 1 && typeof v.picks[n - 1] === "number" && lastAnswered;
      if (finished && def.save) {
        var fid = name + "-note";
        html += '<div class="sk-step sk-field" data-save><label for="' + fid + '" class="sk-q">' + def.save.prompt + '</label><textarea class="sk-input sk-area--2" rows="2" id="' + fid + '" autocomplete="off" maxlength="400" placeholder="One sentence is enough"></textarea></div>';
      }
      html += '<p class="sk-status" role="status" data-sk-status></p>';
      live.innerHTML = html;
      var note = $("[data-save] textarea, [data-save] input", live); if (note) note.value = v.note;
      if (focusSel) focusOn($(focusSel, live));
    }
    live.addEventListener("change", function (e) { var r = e.target; if (r.type === "radio") { var st = r.closest("[data-step]"); if (st) draft[+st.getAttribute("data-step")] = +r.value; } });
    live.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (!b || !live.contains(b)) return;
      var i = +b.getAttribute("data-i"), act = b.getAttribute("data-act"), v = val();
      if (act === "answer") {
        var r = $('input[name="' + name + "-" + i + '"]:checked', live);
        if (!r) { say(ctx.status(), "Choose one of the answers first."); return; }
        var pick = +r.value, prev = typeof v.picks[i] === "number" ? v.picks[i] : null;
        if (prev !== null && prev !== pick) { if (!Array.isArray(v.was[i])) v.was[i] = []; v.was[i] = v.was[i].filter(function (w) { return w !== pick; }); if (v.was[i].indexOf(prev) < 0) v.was[i].unshift(prev); }
        v.picks[i] = pick; for (var k = 0; k < i; k++) if (v.picks[k] === undefined) v.picks[k] = null;
        editing = -1; delete draft[i];
        ctx.set(v); render('[data-fb="' + i + '"]'); saved(ctx.status());
      } else if (act === "change") { editing = i; delete draft[i]; render('[data-step="' + i + '"] input:checked'); }
      else if (act === "keep") { editing = -1; delete draft[i]; render('[data-fb="' + i + '"]'); }
      else if (act === "go") {
        v.at = Math.max(v.at, i + 1); ctx.set(v, { silent: true });
        render(def.steps[i].then ? '[data-then="' + i + '"]' : '[data-step="' + (i + 1) + '"] input');
      }
    });
    live.addEventListener("input", function (e) {
      if (!e.target.closest("[data-save]")) return;
      var text = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(function () { var v = val(); v.note = text; ctx.set(v, { coalesce: ctx.key + ":note" }); saved(ctx.status()); }, 450);
    });
    live.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest("[data-save]") && timer) { clearTimeout(timer); timer = null; var v = val(); if (v.note !== e.target.value) { v.note = e.target.value; ctx.set(v, { coalesce: ctx.key + ":note" }); saved(ctx.status()); } } });
    // leaving the page inside the 450 ms after the last keystroke must not lose those words (as the try widget, the
    // shelf and the routine already make sure of)
    window.addEventListener("pagehide", function () {
      if (!timer) return;
      clearTimeout(timer); timer = null;
      var n = $("[data-save] textarea, [data-save] input", live); if (!n) return;
      var v = val(); if (v.note !== n.value) { v.note = n.value; ctx.set(v, { coalesce: ctx.key + ":note" }); }
    });
    render();
    return function () { editing = -1; draft = {}; render(); };
  });

  /* check: two or three questions, each answer explained as soon as it is chosen */
  function feedbackHtml(q, pick) {
    var o = q.opts[pick], anyOk = q.opts.some(function (x) { return x.ok; });
    var k = !anyOk ? "On that answer" : o.ok ? "Yes" : "Not quite";
    return '<span class="sk-fb-k"' + (anyOk ? ' data-tone="' + (o.ok ? "yes" : "look") + '"' : "") + ">" + k + '</span><p class="sk-fb-x">' + o.fb + "</p>";
  }
  register("check", function (el, live, def, ctx) {
    var name = nextId("check");
    function val() { var v = ctx.get(); v = isObj(v) ? v : {}; if (!Array.isArray(v.a)) v.a = []; return v; }
    function render() {
      var v = val();
      live.innerHTML = def.items.map(function (qn, i) {
        var pick = typeof v.a[i] === "number" && qn.opts[v.a[i]] ? v.a[i] : null;
        return '<fieldset class="sk-step" data-q="' + i + '"><legend class="sk-q">' + qn.ask + "</legend>" + radios(name + "-" + i, qn.opts, pick) +
          '<div class="sk-fb" aria-live="polite" data-fbk="' + i + '">' + (pick === null ? "" : feedbackHtml(qn, pick)) + "</div></fieldset>";
      }).join("") + '<p class="sk-status" role="status" data-sk-status></p>';
    }
    live.addEventListener("change", function (e) {
      var r = e.target; if (r.type !== "radio") return;
      var f = r.closest("[data-q]"); if (!f) return;
      var i = +f.getAttribute("data-q"), v = val();
      for (var k = 0; k <= i; k++) if (v.a[k] === undefined) v.a[k] = null;
      v.a[i] = +r.value; ctx.set(v, { coalesce: ctx.key + ":" + i });
      $('[data-fbk="' + i + '"]', live).innerHTML = feedbackHtml(def.items[i], +r.value);
      saved(ctx.status());
    });
    render();
    return function () { render(); };
  });

  /* label: an ingredient list or Drug Facts panel; lines with a note open in place; then one question */
  register("label", function (el, live, def, ctx) {
    var name = nextId("label");
    // in a pair of labels the question is drawn under both lists, in the box the builder put after them
    var out = def.askOut && def.ask && el.parentNode ? $('[data-ask-for="' + ctx.id + '"] [data-ask-live]', el.parentNode) : null;
    var STATUS = '<p class="sk-status" role="status" data-sk-status></p>';
    function status() { return $("[data-sk-status]", out || live); }
    function val() { var v = ctx.get(); v = isObj(v) ? v : {}; if (!Array.isArray(v.open)) v.open = []; return v; }
    function render() {
      var v = val(), html = '<div class="sk-label-panel" data-kind="' + esc(def.kind) + '">' + (def.kind === "drugfacts" ? '<p class="sk-label-df">Drug Facts</p>' : "") + '<ul class="sk-label-lines" role="list">';
      def.lines.forEach(function (l, i) {
        var li = l.mark ? '<li class="is-mark">' : "<li>";
        if (!l.note) { html += li + '<span class="sk-label-x">' + l.x + "</span></li>"; return; }
        var open = v.open.indexOf(i) >= 0, nid = name + "-n" + i;
        html += li + '<button type="button" class="sk-label-line" data-line="' + i + '" aria-expanded="' + open + '" aria-controls="' + nid + '"><span>' + l.x + '</span></button><span class="sk-label-note" id="' + nid + '"' + (open ? "" : " hidden") + ">" + l.note + "</span></li>";
      });
      html += "</ul></div>";
      var ask = "";
      if (def.ask) {
        var pick = typeof v.pick === "number" && def.ask.opts[v.pick] ? v.pick : null;
        ask = '<fieldset class="sk-ask" data-q="0"><legend class="sk-q">' + def.ask.q + "</legend>" + radios(name + "-q", def.ask.opts, pick) +
          '<div class="sk-fb" aria-live="polite" data-fbk="0">' + (pick === null ? "" : feedbackHtml(def.ask, pick)) + "</div></fieldset>";
      }
      if (out) { live.innerHTML = html; out.innerHTML = ask + STATUS; }
      else live.innerHTML = html + ask + STATUS;
    }
    live.addEventListener("click", function (e) {
      var b = e.target.closest("[data-line]"); if (!b) return;
      var i = +b.getAttribute("data-line"), v = val(), at = v.open.indexOf(i), open = at < 0;
      if (open) v.open.push(i); else v.open.splice(at, 1);
      b.setAttribute("aria-expanded", String(open));
      var note = doc.getElementById(b.getAttribute("aria-controls")); if (note) note.hidden = !open;
      ctx.set(v, { silent: true });
    });
    (out || live).addEventListener("change", function (e) {
      var r = e.target; if (r.type !== "radio") return;
      var v = val(); v.pick = +r.value; ctx.set(v, { coalesce: ctx.key + ":q" });
      $('[data-fbk="0"]', out || live).innerHTML = feedbackHtml(def.ask, +r.value);
      saved(status());
    });
    render();
    return function () { render(); };
  });

  /* sort: tap an item, then a place; or use the item's own menu. More than one place can be right. */
  register("sort", function (el, live, def, ctx) {
    var chosen = -1;
    function val() { var v = ctx.get(); v = isObj(v) ? v : {}; if (!isObj(v.put)) v.put = {}; return v; }
    function binOf(v, i) { var b = v.put[i]; return def.bins.some(function (n) { return n.id === b; }) ? b : ""; }
    function fb(it, binId) {
      if (it.fb[binId]) return it.fb[binId];
      if (it.ok.indexOf(binId) >= 0) return "That placement holds up.";
      var names = def.bins.filter(function (n) { return it.ok.indexOf(n.id) >= 0; }).map(function (n) { return n.label; });
      return "Look at this one again. " + names.join(" or ") + " would be easier to defend.";
    }
    // what an item is called in a status line: "Free sample", not "Free sample: directions rubbed off." before a colon
    function short(it) { var m = /^([^:]{2,40}):\s/.exec(it.label); return m ? m[1] : it.label.replace(/[.?]\s*$/, ""); }
    function row(v, i) {
      var it = def.items[i], b = binOf(v, i);
      return "<li" + (it.art ? ' class="has-art"' : "") + ">" + (it.art || "") + '<button type="button" class="sk-item" data-item="' + i + '" aria-pressed="' + (chosen === i) + '"><span>' + it.x + "</span>" + (chosen === i ? '<span class="sk-item-state">Chosen. Now pick a place.</span>' : "") + "</button>" +
        '<select class="sk-select" data-move="' + i + '" aria-label="Place for ' + esc(it.label) + '"><option value="">' + (b ? "Take it back out" : "Put in…") + "</option>" +
        def.bins.map(function (n) { return '<option value="' + esc(n.id) + '"' + (b === n.id ? " selected" : "") + ">" + esc(n.label) + "</option>"; }).join("") + "</select>" +
        (b ? '<p class="sk-fb-x">' + fb(it, b) + "</p>" : "") + "</li>";
    }
    function render(focusSel) {
      var v = val(), loose = [], html = def.intro ? '<p class="sk-intro">' + def.intro + "</p>" : "";
      def.items.forEach(function (it, i) { if (!binOf(v, i)) loose.push(i); });
      html += '<p class="sk-sort-k">To sort</p>' + (loose.length ? '<ul class="sk-sort-list" role="list">' + loose.map(function (i) { return row(v, i); }).join("") + "</ul>" : '<p class="sk-sort-empty">Everything has a place. Choose an item again to move it.</p>');
      def.bins.forEach(function (n) {
        var inside = []; def.items.forEach(function (it, i) { if (binOf(v, i) === n.id) inside.push(i); });
        html += '<div class="sk-bin"><button type="button" class="sk-bin-h" data-bin="' + esc(n.id) + '" aria-disabled="' + (chosen < 0) + '"><span class="sk-bin-name">' + n.name + "</span>" + (n.hint ? '<span class="sk-bin-hint">' + n.hint + "</span>" : "") + '<span class="sk-bin-put">Put it here</span></button>' +
          (inside.length ? '<ul class="sk-sort-list" role="list">' + inside.map(function (i) { return row(v, i); }).join("") + "</ul>" : "") + "</div>";
      });
      live.innerHTML = html + '<p class="sk-status" role="status" data-sk-status></p>';
      if (focusSel) focusOn($(focusSel, live));
    }
    function place(i, binId, focusSel) {
      var v = val(), it = def.items[i];
      if (binId) v.put[i] = binId; else delete v.put[i];
      chosen = -1; ctx.set(v, { coalesce: ctx.key + ":put:" + i }); render(focusSel || '[data-item="' + i + '"]');
      var n = def.bins.filter(function (x) { return x.id === binId; })[0];
      saved(ctx.status(), binId ? short(it) + ": " + n.label + "." : short(it) + ": back to sort.");
    }
    live.addEventListener("click", function (e) {
      var item = e.target.closest("[data-item]"), bin = e.target.closest("[data-bin]");
      if (item) { var i = +item.getAttribute("data-item"); chosen = chosen === i ? -1 : i; render('[data-item="' + i + '"]'); say(ctx.status(), chosen === i ? short(def.items[i]) + " is chosen. Pick a place for it." : ""); }
      else if (bin) { if (chosen < 0) { say(ctx.status(), "Choose an item first, then a place for it."); return; } place(chosen, bin.getAttribute("data-bin")); }
    });
    // On Windows and Linux a closed menu changes on every arrow key. The keyboard stays on that item's own menu after
    // the list is redrawn, so arrowing on to Goes or Waits works and focus never jumps without warning; a run of
    // arrow keys on one item is one undo step.
    live.addEventListener("change", function (e) { var s = e.target.closest("[data-move]"); if (s) { var i = +s.getAttribute("data-move"); place(i, s.value, '[data-move="' + i + '"]'); } });
    render();
    return function () { chosen = -1; render(); };
  });

  /* order: move steps up and down, then compare with one sensible order */
  register("order", function (el, live, def, ctx) {
    var n = def.items.length;
    function val() {
      var v = ctx.get(); v = isObj(v) ? v : {};
      var ok = Array.isArray(v.seq) && v.seq.length === n && v.seq.slice().sort(function (a, b) { return a - b; }).every(function (x, i) { return x === i; });
      if (!ok) v.seq = (def.start || []).slice();
      return v;
    }
    function render(focusSel) {
      var v = val(), html = def.intro ? '<p class="sk-intro">' + def.intro + "</p>" : "";
      html += '<ol class="sk-order-list">' + v.seq.map(function (idx, pos) {
        var it = def.items[idx];
        return '<li><span class="sk-order-x">' + it.x + '</span><span class="sk-order-move">' +
          mover('data-up="' + pos + '"', "Move " + it.label + " up", true, pos === 0) + mover('data-down="' + pos + '"', "Move " + it.label + " down", false, pos === n - 1) + "</span></li>";
      }).join("") + "</ol>";
      html += '<p class="sk-acts"><button type="button" class="sk-btn" data-compare aria-expanded="' + !!v.shown + '">' + (v.shown ? "Hide the comparison" : "Compare with one sensible order") + "</button></p>";
      if (v.shown) {
        var match = v.seq.every(function (x, i) { return x === i; });
        html += '<div class="sk-order-compare" data-compare-box tabindex="-1"><p class="sk-order-compare-h">One sensible order</p><ol class="sk-order-list">' +
          def.items.map(function (it) { return '<li><span class="sk-order-x">' + it.x + '</span><span class="sk-why">' + it.why + "</span></li>"; }).join("") + "</ol>" +
          '<p class="sk-note">' + (match ? "Your order is the same as this one. " : "Yours is different. Read the reasons, then decide whether to change it. ") + def.note + "</p></div>";
      }
      live.innerHTML = html + '<p class="sk-status" role="status" data-sk-status></p>';
      if (focusSel) { var t = $(focusSel, live); if (t && t.disabled) t = t.parentNode.querySelector("button:not([disabled])"); focusOn(t); }
    }
    live.addEventListener("click", function (e) {
      var up = e.target.closest("[data-up]"), down = e.target.closest("[data-down]"), cmp = e.target.closest("[data-compare]"), v = val();
      if (up || down) {
        var pos = +(up || down).getAttribute(up ? "data-up" : "data-down"), to = up ? pos - 1 : pos + 1;
        if (to < 0 || to >= n) return;
        var moved = v.seq[pos]; v.seq[pos] = v.seq[to]; v.seq[to] = moved;
        ctx.set(v, { coalesce: ctx.key + ":seq" });
        render("[" + (up ? "data-up" : "data-down") + '="' + to + '"]');
        saved(ctx.status(), def.items[moved].label + " is now step " + (to + 1) + " of " + n + ".");
      } else if (cmp) { v.shown = !v.shown; ctx.set(v, { silent: true }); render(v.shown ? "[data-compare-box]" : "[data-compare]"); }
    });
    render();
    return function () { render(); };
  });

  /* try: something to do, written down, saved as it is typed */
  register("try", function (el, live, def, ctx) {
    var name = nextId("try"), timer = null;
    function val() { var v = ctx.get(); v = isObj(v) ? v : {}; if (!isObj(v.f)) v.f = {}; return v; }
    function render() {
      var v = val();
      live.innerHTML = (def.x ? '<p class="sk-intro">' + def.x + "</p>" : "") + '<div class="sk-form">' + def.fields.map(function (f) {
        var id = name + "-" + f.id;
        if (f.kind === "choice") return '<fieldset class="sk-field sk-field--choice" data-f="' + esc(f.id) + '"><legend>' + f.label + "</legend>" + f.opts.map(function (o) {
          return '<label class="sk-opt"><input type="radio" name="' + id + '" value="' + esc(o.v) + '"' + (v.f[f.id] === o.v ? " checked" : "") + "><span>" + o.x + "</span></label>"; }).join("") + "</fieldset>";
        return '<div class="sk-field" data-f="' + esc(f.id) + '"><label for="' + id + '">' + f.label + "</label>" + (f.kind === "area" ? '<textarea id="' + id + '" rows="3"></textarea>' : '<input id="' + id + '" type="text" autocomplete="off">') + "</div>";
      }).join("") + '</div><p class="sk-finish"><span class="sk-finish-k">You are done when</span> ' + def.done + '</p><p class="sk-status" role="status" data-sk-status></p>';
      def.fields.forEach(function (f) { if (f.kind === "choice") return; var inp = $('[data-f="' + f.id + '"] input, [data-f="' + f.id + '"] textarea', live); if (inp && typeof v.f[f.id] === "string") inp.value = v.f[f.id]; });
    }
    function keep(fid, value) { var v = val(); if (v.f[fid] === value) return; v.f[fid] = value; v.at = new Date().toISOString(); ctx.set(v, { coalesce: ctx.key + ":" + fid }); saved(ctx.status()); }
    live.addEventListener("input", function (e) {
      var f = e.target.closest("[data-f]"); if (!f || e.target.type === "radio") return;
      var fid = f.getAttribute("data-f"), value = e.target.value;
      clearTimeout(timer); timer = setTimeout(function () { timer = null; keep(fid, value); }, 450);
    });
    live.addEventListener("focusout", function (e) { var f = e.target.closest && e.target.closest("[data-f]"); if (f && e.target.type !== "radio" && timer) { clearTimeout(timer); timer = null; keep(f.getAttribute("data-f"), e.target.value); } });
    live.addEventListener("change", function (e) { var f = e.target.closest("[data-f]"); if (f && e.target.type === "radio") keep(f.getAttribute("data-f"), e.target.value); });
    window.addEventListener("pagehide", function () { if (timer) { clearTimeout(timer); timer = null; var a = doc.activeElement, f = a && a.closest && a.closest("[data-f]"); if (f && live.contains(f)) keep(f.getAttribute("data-f"), a.value); } });
    render();
    return function () { render(); };
  });

  /* measures: four drawn demonstrations */
  var SVG = "http://www.w3.org/2000/svg";
  function slider(id, label, min, max, step, value, less, more) {
    return '<div class="sk-m-ctl"><label for="' + id + '">' + label + '</label><div class="sk-m-slide">' +
      '<button type="button" class="sk-btn sk-btn--small" data-step="-1" aria-label="' + esc(less) + '">Less</button>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">' +
      '<button type="button" class="sk-btn sk-btn--small" data-step="1" aria-label="' + esc(more) + '">More</button></div></div>';
  }
  function bindSlider(box, big, onChange) {
    var r = $('input[type="range"]', box);
    r.addEventListener("input", function () { onChange(+r.value); });
    $$("[data-step]", box).forEach(function (b) { b.addEventListener("click", function () {
      var v = Math.max(+r.min, Math.min(+r.max, +r.value + big * +b.getAttribute("data-step"))); r.value = v; onChange(+r.value);
    }); });
    return r;
  }
  function measureTwoFinger(el, live, def, ctx) {
    var id = nextId("m"), out = $("[data-sk-out]", live), art = $(".sk-m-art", live), timer = null;
    var v0 = ctx.get(); v0 = isObj(v0) && typeof v0.v === "number" ? Math.max(0, Math.min(200, v0.v)) : 0;
    var box = h("<div>" + slider(id, "How much sunscreen is on your fingers", 0, 200, 5, v0, "A little less sunscreen", "A little more sunscreen") + "</div>");
    live.appendChild(box);
    out.setAttribute("role", "status");
    function draw(v) {
      [["sk-bead-1", Math.min(v, 100)], ["sk-bead-2", Math.max(v - 100, 0)]].forEach(function (p) {
        $$("." + p[0], art).forEach(function (path) { path.style.strokeDashoffset = String(100 - p[1]); path.style.visibility = p[1] <= 0 ? "hidden" : "visible"; });
      });
      out.textContent = v <= 0 ? "Nothing on your fingers yet. Squeeze a line from the base of your index finger toward its tip." :
        v < 85 ? "Part of one finger. Keep going to the tip." :
        v <= 110 ? "About one finger-length. That is half of the starting amount: now the middle finger." :
        v < 185 ? "One finger and part of the second. Keep going to the tip of the middle finger." :
        "About two finger-lengths: one line along your index finger and one along your middle finger. That is a starting amount for the face and neck. Adjust until everything is covered.";
      art.setAttribute("aria-label", "Two fingers seen from the palm side. " + out.textContent);
    }
    var r = bindSlider(box, 25, function (v) { draw(v); clearTimeout(timer); timer = setTimeout(function () { ctx.set({ v: v }, { silent: true }); }, 300); });
    draw(v0);
    return function () { var s = ctx.get(); var v = isObj(s) && typeof s.v === "number" ? s.v : 0; r.value = v; draw(v); };
  }
  function measureTrue(el, live, def, ctx) {
    // a mark at its true size needs to know how many pixels this screen gives a millimetre: match a bank card to find out
    var CAL = ["v2", "work", "_device", "card"], id = nextId("m"), stage = $("[data-sk-stage]", live), out = $("[data-sk-out]", live);
    var isPea = def.kind === "pea", mm = isPea ? 8 : 6.35;
    var wide = live.clientWidth >= 470, edge = wide ? 85.6 : 53.98;   // the long edge across where it fits, the short edge down the screen on a phone
    var guess = wide ? 4.1 : 6.3, lo = 3, hi = wide ? Math.min(7.6, live.clientWidth / 85.6) : 7.6;
    function cal() { var c = store.get(CAL); return typeof c === "number" && c >= 2.5 && c <= 9 ? c : null; }
    var box = h('<details class="sk-answer sk-m-cal"><summary><span>Make it true to size on this screen</span></summary><div>' +
      '<p class="sk-m-cal-x">Hold a bank card against the screen and move the slider until the line is exactly as long as the card\'s ' + (wide ? "long edge (85.6 mm)" : "short edge (about 54 mm). Hold the card upright") + ".</p>" +
      '<div class="sk-m-edge" data-way="' + (wide ? "across" : "down") + '" aria-hidden="true"></div>' +
      slider(id, "Length of the line", Math.round(lo * 100), Math.round(hi * 100), 1, Math.round((cal() || guess) * 100), "Shorter line", "Longer line") +
      '<p class="sk-acts"><button type="button" class="sk-btn" data-match>The line matches my card</button><button type="button" class="sk-link" data-forget hidden>Forget this screen\'s size</button></p></div></details>');
    live.appendChild(box);
    var line = $(".sk-m-edge", box), status = ctx.status(), forget = $("[data-forget]", box);
    out.setAttribute("role", "status");
    function draw(ppm, matched) {
      var px = mm * ppm, pad = 14, w = Math.ceil(px + pad * 2), hgt = Math.ceil((isPea ? px : px * 0.36) + pad * 2);
      stage.innerHTML = '<svg class="sk-m-art" xmlns="' + SVG + '" width="' + w + '" height="' + hgt + '" viewBox="0 0 ' + w + " " + hgt + '" role="img" aria-label="' + (isPea ? "A filled circle the size of a pea." : "A grain shape the length of a grain of rice.") + '">' +
        (isPea ? '<circle class="sk-m-dot" cx="' + w / 2 + '" cy="' + hgt / 2 + '" r="' + px / 2 + '"/>' : '<ellipse class="sk-m-dot" cx="' + w / 2 + '" cy="' + hgt / 2 + '" rx="' + px / 2 + '" ry="' + px * 0.18 + '"/>') + "</svg>";
      if (wide) line.style.width = edge * ppm + "px"; else line.style.height = edge * ppm + "px";
      out.textContent = (isPea ? "A garden pea is roughly 7 to 9 millimetres across. This mark is 8 millimetres wide" : "A quarter of an inch is about 6 millimetres, the length of a grain of rice. This mark is that long") +
        (matched ? ", true to size on this screen." : ", as near as this screen can be guessed. Match a bank card below to make it exact.");
      forget.hidden = !matched;
    }
    var r = bindSlider(box, 5, function (v) { draw(v / 100, false); });
    $("[data-match]", box).addEventListener("click", function () { var ppm = +r.value / 100; store.set(CAL, ppm, { origin: ctx.key }); draw(ppm, true); saved(status, "Matched to this screen."); });
    forget.addEventListener("click", function () { store.set(CAL, undefined, { origin: ctx.key }); r.value = Math.round(guess * 100); draw(guess, false); say(status, "Forgotten. The mark is an estimate again."); focusOn(r); });
    draw(cal() || guess, !!cal());
    var sync = function () { var c = cal(); r.value = Math.round((c || guess) * 100); draw(c || guess, !!c); };
    sync.watch = [CAL];
    return sync;
  }
  function measureLight(el, live, def, ctx) {
    var name = nextId("light"), lights = def.lights || [], out = $("[data-sk-out]", live);
    function cur() { var v = ctx.get(), id = isObj(v) ? v.light : null; return lights.filter(function (l) { return l.id === id; })[0] || lights[0]; }
    function card(c) {
      return '<svg class="sk-m-art sk-m-light-one" xmlns="' + SVG + '" viewBox="0 0 150 150" role="img" aria-label="A swatch card with a white, a grey and a beige patch."><rect width="150" height="150" fill="' + c.table + '"/><rect x="21" y="27" width="108" height="96" fill="' + c.card + '"/>' +
        '<rect x="31" y="37" width="26" height="54" fill="' + c.a + '"/><rect x="62" y="37" width="26" height="54" fill="' + c.b + '"/><rect x="93" y="37" width="26" height="54" fill="' + c.c + '"/><rect x="31" y="101" width="88" height="3" fill="' + c.ink + '"/><rect x="31" y="109" width="52" height="3" fill="' + c.ink + '"/></svg>';
    }
    function render(focus) {
      var l = cur(), old = $(".sk-m-art", live), box = $("[data-lights]", live);
      if (old) old.outerHTML = card(l.col);
      if (!box) { box = h('<fieldset class="sk-m-ctl sk-m-lights" data-lights><legend>Change the light</legend><div class="sk-opts"></div></fieldset>'); live.appendChild(box); }
      $(".sk-opts", box).innerHTML = lights.map(function (x) { return '<label class="sk-opt"><input type="radio" name="' + name + '" value="' + esc(x.id) + '"' + (x.id === l.id ? " checked" : "") + "><span>" + esc(x.name) + "</span></label>"; }).join("");
      out.setAttribute("role", "status");
      out.textContent = l.line + " The card did not change. Only the light did, which is how two photographs of the same skin can look different.";
      if (focus) focusOn($("input:checked", box));
    }
    live.addEventListener("change", function (e) { if (e.target.type === "radio") { ctx.set({ light: e.target.value }, { silent: true }); render(true); } });
    render();
    return function () { render(); };
  }
  register("measure", function (el, live, def, ctx) {
    if (def.kind === "two-finger") return measureTwoFinger(el, live, def, ctx);
    if (def.kind === "pea" || def.kind === "rice") return measureTrue(el, live, def, ctx);
    if (def.kind === "light") return measureLight(el, live, def, ctx);
  });

  /* shelf: the Shelf Edit inside a lesson. Its tool is supplied by a later script as SkinSchool.shelf. */
  register("shelf", function (el, live, def, ctx) { return SkinSchool.shelf.mount(el, live, def, ctx); });
  function shelfNotice(el, live, def) {
    if (el.getAttribute("data-sk-notice")) return;
    el.setAttribute("data-sk-notice", "1");
    live.innerHTML = '<p class="sk-note">The Shelf Edit opens on its own page. What you sort there is saved on this device, and this lesson picks it up when you come back.</p>' +
      '<p class="sk-shelf-go"><a class="sk-btn" href="' + esc(def.href || siteUrl("skin-school/shelf/")) + '">Open the Shelf Edit</a></p>';
  }
  function mountShelf() { mount(doc); }

  /* ── the lesson page: Mark as done, the phone's one bar, where Continue goes ── */
  var TASKS = { "case": "Case", sort: "Sort", order: "Put in order", check: "Check yourself", "try": "Try it", label: "Label", shelf: "The Shelf Edit" };
  /** Has the student answered anything in this block? (Opening a disclosure or a timestamp alone does not count.) */
  function hasWork(w) {
    return isObj(w) && Object.keys(w).some(function (k) {
      var x = w[k]; return k !== "open" && k !== "shown" && k !== "at" && (typeof x === "number" || (typeof x === "string" && x.trim()) || (Array.isArray(x) && x.some(function (y) { return y !== null && y !== undefined && !(Array.isArray(y) && !y.length); })) || (isObj(x) && Object.keys(x).length));
    });
  }
  function taskName(def) { return def.title || (def.t === "check" && def.items && def.items[0] ? h("<span>" + def.items[0].ask + "</span>").textContent : TASKS[def.t] || "Exercise"); }
  function nextTask() {
    if (!LESSON) return null;
    var els = $$(".sk-body [data-sk][data-id]");
    for (var i = 0; i < els.length; i++) {
      var id = els[i].getAttribute("data-id"), def = BLOCKS[id];
      if (!def || !TASKS[def.t] || (def.t === "label" && !def.ask)) continue;
      // named by its own title, not by its component; a check with no title is named by its first question
      if (!hasWork(work(LESSON.id, id))) return { el: els[i], title: taskName(def) };
    }
    return null;
  }
  // the end of a lesson: "Mark as done", and once it is done a completion card (the course ring, what comes next)
  var freshDone = false;
  function renderDone() {
    var box = $("[data-sk-done]"); if (!box || !LESSON) return;
    var st = store.all(), at = isObj(st.done) ? st.done[LESSON.id] : null, hadFocus = box.contains(doc.activeElement), fresh = freshDone;
    freshDone = false;
    box.hidden = false;
    var end = box.closest(".sk-end"); if (end) end.classList.toggle("is-complete", !!at);
    if (!at) {
      box.innerHTML = '<div class="sk-done-row"><button type="button" class="sk-btn sk-btn--solid sk-btn--big" data-done>' + esc(CL.done || "Mark as done") + '</button></div><p class="sk-done-note">' + esc(CL.doneNote || "") + "</p>";
      if (hadFocus) focusOn($("button", box));
      return;
    }
    var p = progress(), n = p.doneCore.length, t = p.core.length, nx = LESSON.next, mod = LESSON.module;
    var modDone = !!(mod && mod.lessons.length > 1 && mod.lessons.every(function (id) { return p.done[id]; }));
    var when = typeof at === "string" && longDate(at) && longDate(at) !== "Invalid Date" ? longDate(at) : "";
    var pct = function (k) { return t ? Math.round((k / t) * 1000) / 10 : 0; };
    var said = LESSON.optional ? "An optional lesson: it does not count toward finishing. " + n + " of " + t + " lessons done." : n + " of " + t + " lessons done" + (when ? ", this one on " + when : "") + ".";
    box.innerHTML = '<section class="sk-complete" aria-labelledby="sk-complete-h"' + (fresh ? " data-fresh" : "") + '>' +
      '<div class="sk-complete-top"><svg class="sk-ring-svg sk-ring-svg--big" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle class="sk-ring-bg" cx="18" cy="18" r="15.5"/><circle class="sk-ring-fg" cx="18" cy="18" r="15.5" pathLength="100" stroke-dasharray="' + pct(fresh && !LESSON.optional ? Math.max(0, n - 1) : n) + ' 100" transform="rotate(-90 18 18)" data-arc/><path class="sk-complete-check" d="M12.6 18.4l3.7 3.7 7.3-7.6"/></svg>' +
      '<div><h2 class="sk-complete-h" id="sk-complete-h" tabindex="-1">Lesson ' + esc(LESSON.no || "") + ' complete</h2><p class="sk-complete-n">' + esc(said) + "</p></div></div>" +
      (modDone ? '<p class="sk-complete-mod">Module complete: <strong>' + esc(mod.name) + "</strong>. Every lesson in it is marked done.</p>" : "") +
      (nx ? '<a class="sk-upnext" href="' + esc(nx.href) + '"><span><span class="sk-upnext-k">Up next</span><span class="sk-upnext-t">' + esc(nx.title) + "</span>" + (nx.minutes ? '<span class="sk-upnext-m">' + esc(String(nx.minutes)) + " min</span>" : "") + '</span><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg></a>' : "") +
      '<p class="sk-complete-acts"><button type="button" class="sk-link" data-undone>' + esc(CL.undone || "Not done after all") + "</button></p></section>";
    if (fresh) {
      var arc = $("[data-arc]", box);
      (window.requestAnimationFrame || setTimeout)(function () { (window.requestAnimationFrame || setTimeout)(function () { if (arc) arc.setAttribute("stroke-dasharray", pct(n) + " 100"); }); });
      focusOn($("#sk-complete-h", box));
    } else if (hadFocus) focusOn($("#sk-complete-h", box));
  }
  function renderBar() {
    var bar = $("[data-sk-bar]"); if (!bar || !LESSON) return;
    var locked = root.classList.contains("sk-gated") && !root.classList.contains("sk-open");
    var html;
    if (locked) html = "";
    // a thin strip with one text link, not a button: where the next unanswered exercise is, by its own title. Marking
    // the lesson done stays in the page, at its end; the strip only offers the way there once nothing is left to do.
    else if (isDone(LESSON.id)) html = LESSON.next ? '<a class="sk-bar-go" href="' + esc(LESSON.next.href) + '"><span class="sk-bar-k">Next</span><span class="sk-bar-t">' + esc(LESSON.next.title) + "</span></a>" : '<a class="sk-bar-go" href="' + esc(siteUrl("skin-school/course/#lessons")) + '"><span class="sk-bar-t">All lessons</span></a>';
    else { var t = nextTask(); html = t ? '<button type="button" class="sk-bar-go" data-bar-task><span class="sk-bar-k">Next</span><span class="sk-bar-t">' + esc(t.title) + "</span></button>" : '<button type="button" class="sk-bar-go" data-bar-end><span class="sk-bar-t">Go to the end of the lesson</span></button>'; }
    if (bar.getAttribute("data-html") !== html) { bar.innerHTML = html; bar.setAttribute("data-html", html); }
    bar.hidden = !html;
    doc.body.classList.toggle("sk-has-bar", !!html);
  }
  // the strip stays out of the way until the student has read past the first exercise
  function barEarly() {
    var bar = $("[data-sk-bar]"); if (!bar) return;
    var first = $(".sk-body [data-sk][data-id]");
    if (!first || first.getBoundingClientRect().bottom < 0) bar.removeAttribute("data-early"); else bar.setAttribute("data-early", "");
  }
  function lessonPage() {
    if (!LESSON) return;
    applyAccess();
    var end = $(".sk-end"), bar = $("[data-sk-bar]");
    doc.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest("[data-done]")) { freshDone = true; markDone(LESSON.id, true); }
      else if (t.closest("[data-bar-end]")) { var b = $("[data-sk-done]"); if (b) { b.scrollIntoView({ block: "center" }); focusOn($("button", b)); } }
      else if (t.closest("[data-undone]")) markDone(LESSON.id, false);
      else if (t.closest("[data-bar-task]")) { var task = nextTask(); if (task) { task.el.scrollIntoView({ block: "start" }); focusOn(task.el); } }
      else if (t.closest("[data-sk-unlock]")) { unlock(); applyAccess(); focusOn($(".jr-lede")); }
      else if (t.closest("[data-sk-cite]")) { var s = doc.getElementById("sources"); if (s) s.open = true; }
    });
    if (!LESSON.placeholder) {
      renderDone(); renderBar(); barEarly();
      store.on(function () { applyAccess(); renderDone(); renderBar(); });
      var ticking = false;
      window.addEventListener("scroll", function () { if (ticking) return; ticking = true; (window.requestAnimationFrame || setTimeout)(function () { ticking = false; barEarly(); }); }, { passive: true });
      if (bar && end && "IntersectionObserver" in window) new IntersectionObserver(function (es) { if (es[0].isIntersecting) bar.setAttribute("data-away", ""); else bar.removeAttribute("data-away"); }, { rootMargin: "0px 0px -72px 0px" }).observe(end);
      // remember where the student is (quietly: this is not "work", so no notice and no undo step)
      if (!LESSON.fixture && access(LESSON.id) && store.get("last") !== LESSON.id) store.set("last", LESSON.id, { silent: true });
    }
    if (location.hash && /^#src-\d+$/.test(location.hash)) { var src = doc.getElementById("sources"); if (src) { src.open = true; var li = doc.getElementById(location.hash.slice(1)); if (li) li.scrollIntoView(); } }
  }
  /* ── the course player: the ring in the bar, the curriculum (a sidebar, or a drawer on a phone), the exercise strip ── */
  var SVGNS = "http://www.w3.org/2000/svg";
  function locked(id) {
    if (review || (COURSE.free || []).indexOf(id) >= 0) return false;
    if (COURSE.paid) return !Object.keys(paidOpen).length && !(Pay && Pay.signedIn());   // signed in: the server decides, so no lock is drawn
    return !access(id);
  }
  function playerRing() {
    var p = progress(), n = p.doneCore.length, t = p.core.length;
    $$("[data-sk-ring]").forEach(function (a) {
      // nothing done yet: no ring (a "0 of 33" is noise on a first visit)
      a.hidden = !n;
      var arc = $("[data-sk-ring-arc]", a); if (arc) arc.setAttribute("stroke-dasharray", (t ? Math.round((n / t) * 1000) / 10 : 0) + " 100");
      var lab = $("[data-sk-ring-n]", a); if (lab) lab.textContent = n + " of " + t;
      a.setAttribute("aria-label", n + " of " + t + " lessons done. Your course");
    });
  }
  function playerSide() {
    var side = $("[data-sk-side]"); if (!side) return;
    var rows = $$("[data-sk-side-row]", side), guest = !review && !store.get("tier") && !COURSE.paid;
    var p = progress();
    rows.forEach(function (a) {
      var id = a.getAttribute("data-sk-side-row"), done = !!p.done[id], lock = !done && !a.hasAttribute("data-wait") && locked(id);
      a.setAttribute("data-state", done ? "done" : lock ? "locked" : "todo");
      var vh = $("[data-sk-side-state]", a);
      if (vh) vh.textContent = done ? ", done" : a.hasAttribute("data-wait") ? ", not written yet" : lock ? ", in the full course" : a.hasAttribute("data-free") && guest ? ", free" : "";
    });
    $$("[data-sk-side-count]", side).forEach(function (c) {
      var lv = c.closest(".sk-side-lv"), ids = $$("[data-sk-side-row]", lv).map(function (a) { return a.getAttribute("data-sk-side-row"); });
      var opt = COURSE.optional || [], core = ids.filter(function (id) { return opt.indexOf(id) < 0; }), n = core.filter(function (id) { return p.done[id]; }).length;
      c.textContent = n + "/" + core.length;
      c.setAttribute("aria-label", n + " of " + core.length + " done");
    });
  }
  function centerCurrent(side) {
    var cur = $('[aria-current="page"]', side); if (!cur) return;
    var top = 0, el = cur; while (el && el !== side) { top += el.offsetTop; el = el.offsetParent; }
    if (el === side) side.scrollTop = Math.max(0, top - side.clientHeight / 3);
  }
  function drawer() {
    var side = $("[data-sk-side]"), open = $("[data-sk-side-open]"), close = $("[data-sk-side-close]");
    if (!side || !open) return;
    var mq = window.matchMedia ? window.matchMedia("(max-width: 68.74em)") : { matches: true };
    var scrim = null, back = null, outside = [];
    open.setAttribute("role", "button"); open.setAttribute("aria-expanded", "false");
    function isOpen() { return side.hasAttribute("data-open"); }
    function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }
    function focusables() { return $$("a[href], button:not([disabled])", side).filter(visible); }
    function show() {
      back = doc.activeElement;
      side.setAttribute("data-open", ""); side.setAttribute("role", "dialog"); side.setAttribute("aria-modal", "true"); side.setAttribute("aria-label", "Lessons");
      open.setAttribute("aria-expanded", "true");
      scrim = h('<div class="sk-scrim" data-sk-scrim></div>'); doc.body.appendChild(scrim);
      scrim.addEventListener("click", function () { hide(); });
      outside = $$("body > .sk-pbar, body > main, body > .sk-foot, body > .sk-bar, body > .sk-skip");
      outside.forEach(function (el) { el.setAttribute("inert", ""); el.setAttribute("aria-hidden", "true"); });
      root.classList.add("sk-side-open-doc");
      centerCurrent(side);
      focusOn($('[aria-current="page"]', side) || close);
    }
    function hide(restore) {
      if (!isOpen()) return;
      side.removeAttribute("data-open"); side.removeAttribute("role"); side.removeAttribute("aria-modal"); side.removeAttribute("aria-label");
      open.setAttribute("aria-expanded", "false");
      if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim); scrim = null;
      outside.forEach(function (el) { el.removeAttribute("inert"); el.removeAttribute("aria-hidden"); }); outside = [];
      root.classList.remove("sk-side-open-doc");
      if (restore !== false) focusOn(back && doc.contains(back) && visible(back) ? back : open);
    }
    open.addEventListener("click", function (e) { if (!mq.matches) return; e.preventDefault(); if (isOpen()) hide(); else show(); });
    if (close) close.addEventListener("click", function () { hide(); });
    doc.addEventListener("keydown", function (e) {
      if (!isOpen()) return;
      if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); hide(); return; }
      if (e.key !== "Tab") return;
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (doc.activeElement === first || !side.contains(doc.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (doc.activeElement === last || !side.contains(doc.activeElement))) { e.preventDefault(); first.focus(); }
    });
    var onChange = function () { if (!mq.matches) hide(false); };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
    if (!mq.matches) centerCurrent(side);
  }
  // one segment per exercise; a measure (a demonstration) counts once it has been tried
  var STRIP_T = { "case": 1, sort: 1, order: 1, check: 1, "try": 1, label: 1, shelf: 1, measure: 1 };
  var CALIB = ["v2", "work", "_device", "card"];
  function exercises() {
    return $$(".sk-body [data-sk][data-id]").filter(function (el) { var def = BLOCKS[el.getAttribute("data-id")]; return def && STRIP_T[def.t] && !(def.t === "label" && !def.ask); });
  }
  function answered(el) {
    var id = el.getAttribute("data-id"), def = BLOCKS[id] || {}, w = work(LESSON.id, id);
    if (def.t === "measure") return isObj(w) || ((def.kind === "pea" || def.kind === "rice") && typeof store.get(CALIB) === "number");
    return hasWork(w);
  }
  function strip() {
    var box = $("[data-sk-strip]"); if (!box || !LESSON || LESSON.placeholder) return;
    var els = exercises(); if (!els.length) { box.hidden = true; return; }
    box.innerHTML = '<div class="sk-strip-in"><p class="sk-strip-k" data-k aria-hidden="true"></p><ol class="sk-strip-segs" role="list" aria-label="Exercises in this lesson">' +
      els.map(function (el, i) { return '<li><button type="button" class="sk-strip-seg" data-seg="' + i + '"></button></li>'; }).join("") + "</ol></div>";
    box.hidden = false;
    if (els.length >= 6) box.setAttribute("data-many", "");
    var segs = $$("[data-seg]", box), k = $("[data-k]", box);
    els.forEach(function (el) {
      if (BLOCKS[el.getAttribute("data-id")].t !== "measure") return;
      var mark = function () { var id = el.getAttribute("data-id"); if (!isObj(work(LESSON.id, id))) store.set(["v2", "work", LESSON.id, id], { tried: 1 }, { silent: true }); };
      el.addEventListener("input", mark); el.addEventListener("change", mark);
      el.addEventListener("click", function (e) { if (e.target.closest("button, summary, input")) mark(); });
    });
    function paint() {
      var n = 0, nextSet = false;
      els.forEach(function (el, i) {
        var ok = answered(el), b = segs[i], def = BLOCKS[el.getAttribute("data-id")];
        if (ok) { b.setAttribute("data-done", ""); n++; } else b.removeAttribute("data-done");
        if (!ok && !nextSet) { b.setAttribute("data-next", ""); nextSet = true; } else b.removeAttribute("data-next");
        b.setAttribute("aria-label", "Exercise " + (i + 1) + " of " + els.length + ": " + taskName(def) + (ok ? ", answered" : ""));
      });
      k.innerHTML = '<span class="sk-strip-long">Exercises <b>' + n + "</b> of " + els.length + '</span><span class="sk-strip-short"><b>' + n + "</b>/" + els.length + "</span>";
    }
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-seg]"); if (!b) return;
      var el = els[+b.getAttribute("data-seg")]; if (!el) return;
      el.scrollIntoView({ block: "start" }); focusOn(el);
    });
    paint(); store.on(paint);
  }
  /* ── the top of a lesson: one quiet row ("Watch the clip", "Open the diagram"), each opening its panel in place.
   * Nothing is open and nothing plays until it is tapped; tapping "Watch the clip" is the tap that starts it. Without
   * this script the row stays hidden and both panels stand open. ── */
  function media() {
    $$("[data-sk-media]").forEach(function (box) {
      var row = $("[data-sk-media-row]", box); if (!row || box.getAttribute("data-ready")) return;
      var all = $$("[data-sk-media-tog]", row), panelOf = function (b) { return doc.getElementById(b.getAttribute("aria-controls")); };
      // a sealed lesson's diagram arrives with its paid text: until it has, the row does not offer it
      var togs = all.filter(function (b) { var p = panelOf(b), ok = !!p && !$("[data-sk-hero-slot]", p); b.hidden = !ok; if (p) p.hidden = true; return ok; });
      if (!togs.length) { box.hidden = true; return; }
      box.setAttribute("data-ready", "1"); row.hidden = false;
      function set(open) {
        togs.forEach(function (b) {
          var on = b === open, p = panelOf(b);
          b.setAttribute("aria-expanded", on ? "true" : "false"); p.hidden = !on;
          if (!on) $$("video", p).forEach(function (v) { if (!v.paused) v.pause(); });
        });
        box.classList.toggle("is-open", !!open);
      }
      togs.forEach(function (b) {
        b.addEventListener("click", function () {
          var was = b.getAttribute("aria-expanded") === "true";
          set(was ? null : b);
          if (was) return;
          var play = $("[data-sk-clip-play]:not([hidden])", panelOf(b));
          if (play) play.click();
        });
      });
      set(null);
    });
  }
  function player() {
    if (!doc.body.classList.contains("sk-player")) return;
    playerSide(); drawer(); strip();
    store.on(playerSide);
  }

  /* ── reference cards print one to a sheet; a printed page shows its sources ── */
  function printing() {
    $$("[data-sk-ref]").forEach(function (card) {
      var p = h('<p class="sk-acts"><button type="button" class="sk-link" data-print-card>Print this card</button></p>');
      card.appendChild(p);
      $("button", p).addEventListener("click", function () { doc.body.classList.add("sk-print-card"); card.classList.add("is-printing"); window.print(); });
    });
    var opened = [];
    window.addEventListener("beforeprint", function () { opened = $$("details.sk-src:not([open])"); opened.forEach(function (d) { d.open = true; }); });
    window.addEventListener("afterprint", function () {
      opened.forEach(function (d) { d.open = false; }); opened = [];
      doc.body.classList.remove("sk-print-card"); $$(".is-printing").forEach(function (c) { c.classList.remove("is-printing"); });
    });
  }

  /* ── the student's saved work: undo, export, import, print, clear ── */
  function deviceControls(box) {
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<details class="sk-device-d"><summary class="sk-device-h">' + esc(CD.head || "Your saved work") + '</summary><div class="sk-device-acts">' +
      '<button type="button" class="sk-link" data-dev="undo">' + esc(CD.undo || "Undo last change") + "</button>" +
      '<button type="button" class="sk-link" data-dev="export">' + esc(CD.export || "Export a copy") + "</button>" +
      '<button type="button" class="sk-link" data-dev="import">' + esc(CD.import || "Import a copy") + "</button>" +
      '<button type="button" class="sk-link" data-dev="print">' + esc(CD.print || "Print this page") + "</button>" +
      '<button type="button" class="sk-link" data-dev="clear">' + esc(CD.clear || "Clear my work") + "</button></div>" +
      '<input type="file" accept="application/json,.json" hidden data-dev-file aria-label="' + esc(CD.import || "Import a copy") + '">' +
      '<div data-dev-confirm hidden><p class="sk-status">Clear everything Skin School has saved on this device? Lessons marked done, answers, your shelf and your routine.</p><p class="sk-device-acts"><button type="button" class="sk-link" data-dev="clear-yes">Yes, clear it</button><button type="button" class="sk-link" data-dev="clear-no">Keep it</button></p></div>' +
      '<details class="sk-device-other"><summary>' + esc(CD.other || "Someone else using this device?") + "</summary><p>" + esc(CD.otherBody || "") + '</p><p><button type="button" class="sk-btn sk-btn--small" data-dev="fresh">' + esc(CD.startClean || "Export, then start clean") + "</button></p></details>" +
      "</details>" + '<p class="sk-status" role="status" data-dev-status></p>';
    var status = $("[data-dev-status]", box), file = $("[data-dev-file]", box), confirmBox = $("[data-dev-confirm]", box), undoBtn = $('[data-dev="undo"]', box);
    function refresh() { undoBtn.hidden = !store.canUndo(); }
    refresh(); store.on(refresh);
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-dev]"); if (!b) return;
      var act = b.getAttribute("data-dev");
      if (act === "undo") { say(status, store.undo() ? "Undone. Your work is back as it was before the last change." : "There is nothing to undo."); refresh(); }
      else if (act === "export") { var name = store.exportFile(); say(status, "Exported as " + name + ". The file is in your downloads."); }
      else if (act === "import") file.click();
      else if (act === "print") window.print();
      else if (act === "clear") { confirmBox.hidden = false; focusOn($('[data-dev="clear-no"]', box)); }
      else if (act === "clear-no") { confirmBox.hidden = true; focusOn($('[data-dev="clear"]', box)); say(status, "Nothing was cleared."); }
      else if (act === "clear-yes") { store.clear(); confirmBox.hidden = true; say(status, "Cleared. Nothing of yours is saved on this device now.", { undo: true }); refresh(); focusOn($('[data-dev="clear"]', box)); }
      else if (act === "fresh") { var n = store.exportFile(); store.clear(); say(status, "Exported as " + n + ", then cleared. This device now has a clean copy.", { undo: true }); refresh(); }
    });
    file.addEventListener("change", function () {
      var f = file.files && file.files[0]; if (!f) return;
      store.importFile(f).then(function () { say(status, "Imported. This device now has the work from that copy.", { undo: true }); refresh(); }, function (err) { say(status, err.message); });
      file.value = "";
    });
  }

  /* ── review mode: a reviewer's panel under the lesson. Never shown to a student. ── */
  function reviewPanel() {
    if (!review) return;
    doc.body.classList.add("sk-reviewing");
    var off = location.pathname + "?review=0" + location.hash;
    var bar = h('<p class="sk-reviewbar"><span>Review mode. Students do not see the notes under this page.</span> <a href="' + esc(off) + '">Turn review mode off</a></p>');
    doc.body.insertBefore(bar, doc.body.firstChild);
    var box = $("[data-sk-review]"), r = DATA.review; if (!box || !r) return;
    box.hidden = false;
    var cell = function (s) { return esc(s == null ? "" : s); };
    var src = function (s) { return /^https:\/\//.test(s || "") ? '<a href="' + esc(s) + '" rel="noopener">' + esc(s.replace(/^https:\/\/(www\.)?/, "")) + "</a>" : esc(s || ""); };
    var html = '<h2 class="sk-review-h">Review notes</h2>';
    var problems = function (p) { return '<ul class="sk-review-list" role="list">' + p.errors.map(function (x) { return "<li><strong>Error</strong> " + cell(x.path) + ": " + cell(x.msg) + "</li>"; }).join("") + (p.warnings || []).map(function (x) { return "<li>Warning " + cell(x.path) + ": " + cell(x.msg) + "</li>"; }).join("") + "</ul>"; };
    if (r.placeholder) {
      html += '<p class="sk-review-lead">This lesson has no finished file yet, so students see the placeholder above.</p>';
      if (r.problem) html += "<h3>Why the lesson file was not built</h3>" + problems(r.problem);
    } else {
      html += '<p class="sk-review-lead">Draft. Nothing on this page has been approved by Evelyn. ' + cell(r.words) + " words of prose. Blocks, in order: " + cell(r.sequence) + ".</p>";
      html += "<h3>Claims: every consequential statement, its source and its status</h3>";
      html += (r.claims || []).length ? '<div class="jr-table-wrap" tabindex="0" role="region" aria-label="Claims"><table class="jr-table"><thead><tr><th scope="col">Id</th><th scope="col">As the student reads it</th><th scope="col">Kind</th><th scope="col">Source</th><th scope="col">Status</th><th scope="col">Scope and uncertainty</th></tr></thead><tbody>' +
        r.claims.map(function (c) {
          return "<tr><td>" + cell(c.id) + "</td><td>" + cell(c.text) + (c.was ? '<br><span class="sk-review-old">Was: ' + cell(c.was) + "</span>" : "") + "</td><td>" + cell(c.kind) + "</td><td>" + src(c.source) + "<br>checked " + cell(c.checked) + '</td><td><span class="sk-status-tag" data-s="' + cell(c.status) + '">' + cell(c.status) + "</span></td><td>" + cell(c.scope) + "<br>" + cell(c.uncertainty) + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<p class="sk-review-p">No claims are recorded for this lesson.</p>';
      html += "<h3>For Evelyn to approve, word for word</h3>" + ((r.approve || []).length ? '<ul class="sk-review-list" role="list">' + r.approve.map(function (a) { return "<li><q>" + cell(a) + "</q></li>"; }).join("") + "</ul>" : '<p class="sk-review-p">Nothing new is written in her voice here.</p>');
      html += "<h3>Proposed shots (nothing has been filmed)</h3>" + ((r.shoot || []).length ? '<div class="jr-table-wrap" tabindex="0" role="region" aria-label="Proposed shots"><table class="jr-table"><thead><tr><th scope="col">Setup</th><th scope="col">Shot</th><th scope="col">Length</th><th scope="col">Teaches</th><th scope="col">Needs</th></tr></thead><tbody>' +
        r.shoot.map(function (s) { return "<tr><td>" + cell(s.setup) + "</td><td>" + cell(s.shot) + "</td><td>" + cell(s.length) + "</td><td>" + cell(s.teaches) + "</td><td>" + cell(Array.isArray(s.needs) ? s.needs.join("; ") : s.needs) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="sk-review-p">No shots are proposed.</p>');
      html += "<h3>What changed from the old lesson</h3><p class=\"sk-review-p\">" + cell(r.changed) + "</p>";
      var notes = ((r.check && r.check.warnings) || []).length || (r.buildWarnings || []).length;
      if (notes) html += "<h3>Checker and build warnings</h3>" + '<ul class="sk-review-list" role="list">' + ((r.check && r.check.warnings) || []).map(function (x) { return "<li>" + cell(x.path) + ": " + cell(x.msg) + "</li>"; }).join("") + (r.buildWarnings || []).map(function (x) { return "<li>" + cell(x) + "</li>"; }).join("") + "</ul>";
    }
    if (r.original) {
      var o = r.original;
      html += "<h3>The old lesson, kept for the record</h3><div class=\"sk-review-old\"><p><strong>" + cell(o.title) + "</strong> (" + cell(o.minutes) + " min, " + cell(o.level) + " / " + cell(o.module) + ")</p><p>" + cell(o.sum) + "</p><ul>" + (o.learn || []).map(function (x) { return "<li>" + cell(x) + "</li>"; }).join("") + "</ul><p>Try: " + cell(o["try"]) + "</p>" +
        (o.q ? "<p>Quiz: " + cell(o.q.ask) + " " + (o.q.opts || []).map(function (x, i) { return (i === o.q.a ? "[" + cell(x) + "]" : cell(x)); }).join(" / ") + ". " + cell(o.q.why) + "</p>" : "") + "</div>";
    }
    box.innerHTML = html;
  }

  /* ══ the pages around the lessons: the Shelf Edit, My routine, the finish, the course home, the entry page ══
   *
   * Everything here is saved in this browser only, under v2 (docs/skin-school/CONTRACT.md, section 4):
   *   v2.shelf    { mode, items: [{ id, name, kind, when, own, rx, decision, why, question, who }], drafts: [{ at, stage, items }],
   *                 kept: { mine | sample: { items, drafts, routine } } }   (kept = the other shelf, set aside when the student switches)
   *   v2.routine  { am: [itemId], pm: [itemId], note }      v2.shopping [{ id, name, on, why }]   (what the student adds to the list)
   *   v2.question { text, who }                             v2.path, v2.checkins { d7, d30 }
   *
   * ACCESS IS COSMETIC. "Unlock the private preview (no payment)" sets tier: "preview" in localStorage and the pages
   * show more. Nothing is protected: every lesson's text is in its static file. Real paid access needs server work.
   */
  var TOOLS = DATA.tools || null;
  var KINDS = [["cleanser", "Cleanser"], ["toner", "Toner"], ["serum", "Serum"], ["treatment", "Treatment"], ["moisturizer", "Moisturizer"], ["eye", "Eye product"], ["sunscreen", "Sunscreen"], ["mask", "Mask"], ["tool", "Tool"], ["other", "Something else"], ["unsure", "Not sure"]];
  var WHENS = [["morning", "Morning"], ["evening", "Evening"], ["both", "Morning and evening"], ["sometimes", "Sometimes"], ["never", "Never, so far"], ["unsure", "Not sure"]];
  var WHOS = ["the label", "the maker", "my esthetician", "my doctor or pharmacist", "not sure"];
  var DEC = { stays: "Stays", goes: "Goes", waits: "Waits" };
  var WHY = { stays: "Why it works for me", goes: "Why I can skip it", waits: "What I need to check first" };
  var STAGE = { start: "first", first: "first", labels: "labels", routine: "routine", "final": "final" };
  var STAGE_SAID = { first: "your first draft", labels: "your draft after the label lesson", routine: "your draft from building the routine", "final": "your final draft" };
  var ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function numWord(n) { return n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "") : String(n); }
  function cap(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }
  function listed(parts) { return parts.length < 2 ? parts.join("") : parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1]; }
  function labelOf(list, v) { for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1]; return ""; }
  function options(list, value, blank) {
    return (blank ? '<option value="">' + esc(blank) + "</option>" : "") + list.map(function (o) { var v = Array.isArray(o) ? o[0] : o, x = Array.isArray(o) ? o[1] : cap(o); return '<option value="' + esc(v) + '"' + (v === value ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("");
  }
  function newId(p) { return (p || "i") + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function today() { return new Date().toISOString(); }
  function href(k) { return (TOOLS && TOOLS.href && TOOLS.href[k]) || siteUrl(k === "entry" ? "skin-school/" : "skin-school/" + k + "/"); }

  /* ── the shelf: read, write, drafts ── */
  function tidyShelf(s) {
    s = isObj(s) ? s : {};
    s.items = Array.isArray(s.items) ? s.items.filter(isObj) : [];
    s.drafts = Array.isArray(s.drafts) ? s.drafts.filter(isObj) : [];
    s.items.forEach(function (it, i) {
      if (!it.id) it.id = "x" + i;
      if (typeof it.name !== "string") it.name = String(it.name == null ? "" : it.name);
      if (!DEC[it.decision]) it.decision = null;
      if (it.rx && it.decision === "goes") it.decision = null;   // a prescribed item can never go
    });
    if (s.mode !== "mine" && s.mode !== "sample") s.mode = s.items.length ? "mine" : null;
    return s;
  }
  function shelfRead() { var s = store.get(["v2", "shelf"]); return tidyShelf(s === undefined ? {} : clone(s)); }
  function snap(items) { return items.map(function (it) { return { id: it.id, name: it.name, kind: it.kind, when: it.when, own: it.own, rx: !!it.rx, decision: it.decision || null, why: it.why || "", question: it.question || "", who: it.who || "" }; }); }
  function sorted(s) { return s.items.length > 0 && s.items.every(function (it) { return !!it.decision; }); }
  function draftOf(s, stage) { for (var i = 0; i < s.drafts.length; i++) if (s.drafts[i].stage === stage) return s.drafts[i]; return null; }
  // The first draft is the shelf as it stood at the end of the sitting in which every product first had a decision:
  // it follows the student's edits until the page is left, and never changes after that.
  var firstLive = false;
  function keepFirst(s) {
    if (!sorted(s)) return;
    var first = draftOf(s, "first");
    if (!first) { s.drafts.unshift({ at: today(), stage: "first", items: snap(s.items) }); firstLive = true; }
    else if (firstLive) first.items = snap(s.items);
  }
  /** Change the shelf with fn(shelf, wholeState). opts as store.update, plus stage: also save a draft for that stage. */
  function shelfWrite(fn, opts) {
    opts = opts || {};
    return store.update(function (st) {
      if (!isObj(st.v2)) st.v2 = {};
      var s = tidyShelf(st.v2.shelf);
      fn(s, st);
      keepFirst(s);
      if (opts.stage && opts.stage !== "first" && s.items.length) {
        s.drafts = s.drafts.filter(function (d) { return d.stage !== opts.stage; });
        s.drafts.push({ at: today(), stage: opts.stage, items: snap(s.items) });
      }
      st.v2.shelf = s;
      if (typeof opts.also === "function") opts.also(st, s);
    }, opts);
  }
  /** Keep the shelf as it stands as the draft for a stage: "first" (kept only once), "labels", "routine" or "final". */
  function saveDraft(stage, opts) {
    stage = STAGE[stage] || stage; opts = opts || {};
    if (stage === "first") { shelfWrite(function (s) { if (!draftOf(s, "first") && s.items.length) s.drafts.unshift({ at: today(), stage: "first", items: snap(s.items) }); }, opts); return; }
    opts.stage = stage; shelfWrite(function () {}, opts);
  }
  function sampleItems() { return ((TOOLS && TOOLS.sample && TOOLS.sample.items) || []).map(function (it) { return { id: it.id, name: it.name, kind: it.kind, when: it.when, own: it.own, rx: !!it.rx, note: it.note, decision: null, why: "", question: "", who: "" }; }); }
  /** Switch between the student's own shelf and the sample one. The shelf being left is set aside, not lost. */
  function useShelf(mode, opts) {
    shelfWrite(function (s, st) {
      if (s.mode === mode) return;
      if (!isObj(s.kept)) s.kept = {};
      if (s.mode && (s.items.length || s.drafts.length)) s.kept[s.mode] = { items: s.items, drafts: s.drafts, routine: st.v2.routine };
      var back = s.kept[mode];
      s.items = back && Array.isArray(back.items) ? back.items : mode === "sample" ? sampleItems() : [];
      s.drafts = back && Array.isArray(back.drafts) ? back.drafts : [];
      if (back && isObj(back.routine)) st.v2.routine = back.routine; else delete st.v2.routine;
      delete s.kept[mode];
      s.mode = mode;
    }, opts);
  }
  function countsText(items) {
    if (!items.length) return "Nothing on the shelf yet.";
    var n = { stays: 0, goes: 0, waits: 0, none: 0 }, parts = [];
    items.forEach(function (it) { n[it.decision || "none"] += 1; });
    if (n.stays) parts.push(numWord(n.stays) + (n.stays === 1 ? " stays" : " stay"));
    if (n.goes) parts.push(numWord(n.goes) + (n.goes === 1 ? " goes" : " go"));
    if (n.waits) parts.push(numWord(n.waits) + (n.waits === 1 ? " waits" : " wait"));
    var out = parts.length ? cap(listed(parts)) + "." : "";
    if (n.none) out += (out ? " " : "") + cap(numWord(n.none)) + (n.none === 1 ? " is" : " are") + " not sorted yet.";
    return out;
  }
  function tagsOf(it) {
    var t = [];
    if (it.kind && it.kind !== "unsure") t.push(labelOf(KINDS, it.kind));
    if (it.when && it.when !== "unsure") t.push(labelOf(WHENS, it.when).toLowerCase());
    if (it.own === "cart") t.push("in my cart");
    if (it.rx) t.push("prescribed or supervised");
    return t.filter(Boolean).join(" · ");
  }

  /* ── paper: the sorting sheet and the routine card, filled in for print (the same markup the builder writes) ── */
  function paperTop(what) { return '<p class="sk-paper-top"><span class="sk-paper-brand">Lum<em>ev</em>ina</span><span class="sk-paper-school">Skin School</span><span class="sk-paper-what">' + what + "</span></p>"; }
  function sheetHtml(s) {
    var T = TOOLS, rows = { stays: [], goes: [], waits: [] };
    s.items.forEach(function (it) {
      if (!it.decision) return;
      var b = it.decision === "waits" ? [it.question || it.why || "", it.who && it.who !== "not sure" ? "Ask: " + it.who + "." : ""].filter(Boolean).join(" ") : it.why || "";
      rows[it.decision].push([it.name, b]);
    });
    function sec(key) {
      var v = T.sections[key], have = rows[key], blank = Math.max(0, 2 - have.length), out = "";
      have.forEach(function (r) { out += "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; });
      for (var i = 0; i < blank; i++) out += "<tr><td></td><td></td></tr>";
      return '<div class="sk-sheet-sec" data-sec="' + key + '"><div class="sk-sheet-head"><h4>' + v.h + "</h4><p>" + v.q + '</p></div><table class="sk-sheet-t"><thead><tr><th scope="col">' + v.a + '</th><th scope="col">' + v.b + "</th></tr></thead><tbody>" + out + "</tbody></table></div>";
    }
    var loose = s.items.filter(function (it) { return !it.decision; });
    return paperTop("The Shelf Edit") + '<h3 class="sk-paper-h">' + T.turnH + '</h3><p class="sk-paper-intro">' + T.turnX + "</p>" + sec("stays") + sec("goes") + sec("waits") +
      (loose.length ? '<p class="sk-sheet-loose"><span class="sk-k">Not sorted yet</span> ' + esc(loose.map(function (it) { return it.name; }).join(", ")) + "</p>" : "") +
      '<div class="sk-spend"><p class="sk-k">' + T.spendK + '</p><p class="sk-spend-q">' + T.spendQ + '</p></div><p class="sk-paper-foot">' + T.shelfFoot + "</p>";
  }
  function cardHtml(card) {
    var C = TOOLS.card;
    // both columns get the same number of ruled lines, so they share one set of rows (css: subgrid) and stay level
    var n = Math.max(5, (card.am || []).length, (card.pm || []).length);
    function col(name, steps) {
      var out = "";
      for (var i = 0; i < n; i++) out += '<li><span class="sk-card-n">' + ("0" + (i + 1)).slice(-2) + '</span><span class="sk-card-x">' + esc(steps[i] || "") + "</span></li>";
      return '<div class="sk-card-col"><h3>' + name + '</h3><ol class="sk-card-steps" role="list">' + out + "</ol></div>";
    }
    var shop = card.shopping || [];
    return paperTop("Routine card") + '<div class="sk-card-headrow"><h2 class="sk-paper-h">' + C.h + '</h2><p class="sk-card-date"><span class="sk-k">Date</span><span class="sk-card-fill">' + esc(card.date || "") + "</span></p></div>" +
      '<p class="sk-paper-intro">' + C.x + '</p><div class="sk-card-cols" style="--sk-card-rows:' + n + '">' + col(C.morning, card.am || []) + col(C.evening, card.pm || []) + "</div>" +
      (card.note ? '<p class="sk-card-note"><span class="sk-k">Directions I copied</span> ' + esc(card.note) + "</p>" : "") +
      '<div class="sk-card-q"><h3 class="sk-card-qh">' + C.questionH + '</h3><p class="sk-card-fill">' + esc(card.question || "") + "</p>" + (card.who && card.question ? '<p class="sk-card-who"><span class="sk-k">Who can answer it</span> ' + esc(card.who) + "</p>" : "") + "</div>" +
      '<div class="sk-card-shop"><h3 class="sk-card-qh">My shopping list</h3>' + (shop.length ? '<ul role="list">' + shop.map(function (r) { return "<li" + (r.on ? "" : ' class="is-off"') + '><span class="sk-card-shop-n">' + (r.on ? esc(r.name) : "<s>" + esc(r.name) + "</s>") + "</span>" + (r.why ? '<span class="sk-card-shop-w">' + esc(r.why) + "</span>" : "") + "</li>"; }).join("") + "</ul>" : '<p class="sk-card-shop-none">Nothing to buy.</p>') + "</div>" +
      '<div class="sk-card-after"><h3>' + C.weekH + '</h3><p class="sk-card-afterq">' + C.weekQ + '</p><p class="sk-card-fill"></p></div>' +
      '<div class="sk-card-after"><h3>' + C.monthH + '</h3><p class="sk-card-afterq">' + C.monthQ + '</p><p class="sk-card-fill"></p></div>' +
      '<p class="sk-paper-foot">' + C.foot + "</p>";
  }

  /* ── the Shelf Edit: one tool, used whole on its own page and small inside a lesson ── */
  /**
   * box   where it draws.   o.stage  inside a lesson: "start" | "labels" | "routine" | "final" (a change saves that draft)
   * o.full  the whole tool (start, add, details, remove, print, clear, switch shelf)   o.prompt, o.work(st) for a lesson block
   */
  function shelfTool(box, o) {
    o = o || {};
    var key = nextId("shelf"), openId = null, timer = null, pending = null, confirming = false, said = "", stage = o.stage ? STAGE[o.stage] || o.stage : null, addErr = "";
    var uidp = key + "-";
    function write(fn, opts) {
      opts = opts || {}; opts.origin = key;
      if (stage && stage !== "first") opts.stage = stage;
      if (o.work) opts.also = function (st) { o.work(st, stage); };
      shelfWrite(fn, opts);
      seen = JSON.stringify(store.get(["v2", "shelf"]) || null);
    }
    function item(s, id) { for (var i = 0; i < s.items.length; i++) if (s.items[i].id === id) return s.items[i]; return null; }
    function flush() {
      if (!pending) return;
      var p = pending; pending = null; clearTimeout(timer); timer = null;
      write(function (s) { var it = item(s, p.id); if (it) it[p.f] = p.v; }, { coalesce: "shelf:" + p.id + ":" + p.f });
      after(shelfRead());
    }
    function status() { return $("[data-sk-status]", box); }
    function note(text) { said = text || ""; }

    function editor(s, it) {
      var T = TOOLS || {}, id = it.id, name = uidp + id, why = it.decision ? WHY[it.decision] : "A reason, in a line", html = '<div class="sk-it-edit">';
      if (it.own === "cart") html += '<div class="sk-spend"><p class="sk-k">' + (T.spendK || "Before I spend") + '</p><p class="sk-spend-q">' + (T.spendQ || "") + "</p></div>";
      html += '<fieldset class="sk-decide"><legend class="sk-vh">What happens to ' + esc(it.name) + "?</legend>" + (T.words || []).map(function (w) {
        var off = w.id === "goes" && it.rx;
        return '<label class="sk-opt sk-dec-opt' + (off ? " is-off" : "") + '"><input type="radio" name="' + name + '-dec" value="' + w.id + '"' + (it.decision === w.id ? " checked" : "") + (off ? ' disabled aria-describedby="' + name + '-guard"' : "") + '><span><strong class="sk-dec-k">' + w.k + '</strong> <span class="sk-dec-x">' + w.x + "</span></span></label>";
      }).join("") + "</fieldset>";
      if (it.rx) html += '<p class="sk-guard" id="' + name + '-guard" data-guard><strong>Goes is not offered for this one.</strong> ' + (T.rxGuard || "") + "</p>";
      html += '<div class="sk-form sk-it-form">';
      html += '<div class="sk-field"><label for="' + name + '-why">' + esc(why) + '</label><input type="text" id="' + name + '-why" data-f="why" maxlength="300" autocomplete="off" placeholder="One line is enough"></div>';
      if (it.decision === "waits") {
        html += '<div class="sk-field"><label for="' + name + '-q">My question</label><input type="text" id="' + name + '-q" data-f="question" maxlength="300" autocomplete="off"></div>' +
          '<div class="sk-field"><label for="' + name + '-who">Who can answer it</label><select class="sk-select" id="' + name + '-who" data-f="who">' + options(WHOS, it.who || (it.rx ? "my doctor or pharmacist" : ""), "Choose one") + "</select></div>";
      }
      html += "</div>";
      var w = s.mode === "sample" && T.sample && T.sample.worked && T.sample.worked[id];
      if (w && w.decision) html += '<details class="sk-answer sk-it-worked"><summary><span>One way to sort it</span></summary><p><strong>' + esc(DEC[w.decision]) + ".</strong> " + esc(w.why) + (w.question ? " <em>Question: " + esc(w.question) + (w.who ? " Ask " + esc(w.who) + "." : "") + "</em>" : "") + "</p></details>";
      if (o.full && s.mode !== "sample") {
        html += '<details class="sk-answer sk-it-more" data-more><summary><span>Details (optional)</span></summary><div class="sk-form">' +
          '<div class="sk-field"><label for="' + name + '-name">Name</label><input type="text" id="' + name + '-name" data-f="name" maxlength="120" autocomplete="off"></div>' +
          '<div class="sk-two"><div class="sk-field"><label for="' + name + '-kind">Kind</label><select class="sk-select" id="' + name + '-kind" data-f="kind">' + options(KINDS, it.kind || "", "Not chosen") + "</select></div>" +
          '<div class="sk-field"><label for="' + name + '-when">When you use it</label><select class="sk-select" id="' + name + '-when" data-f="when">' + options(WHENS, it.when || "", "Not chosen") + "</select></div></div>" +
          '<fieldset class="sk-field sk-field--choice sk-own"><legend>Do you have it?</legend><label class="sk-opt"><input type="radio" name="' + name + '-own" data-f="own" value="have"' + (it.own !== "cart" ? " checked" : "") + '><span>I have it</span></label><label class="sk-opt"><input type="radio" name="' + name + '-own" data-f="own" value="cart"' + (it.own === "cart" ? " checked" : "") + "><span>It's in my cart, or on my list</span></label></fieldset>" +
          '<label class="sk-opt sk-check"><input type="checkbox" data-f="rx"' + (it.rx ? " checked" : "") + "><span>Prescribed, or part of a supervised program</span></label></div></details>";
      }
      var more = s.items.some(function (x) { return !x.decision && x.id !== id; });
      html += '<p class="sk-acts"><button type="button" class="sk-btn sk-btn--solid" data-act="done">' + (more ? "Next product" : "Done") + "</button>" + (o.full && s.mode !== "sample" ? '<button type="button" class="sk-link" data-act="remove">Remove from the shelf</button>' : "") + "</p></div>";
      return html;
    }
    function row(s, it) {
      var open = openId === it.id, tags = tagsOf(it), dec = it.decision;
      var html = '<li class="sk-it" data-item="' + esc(it.id) + '"' + (open ? " data-open" : "") + '><div class="sk-it-row">' +
        '<p class="sk-it-dec"' + (dec ? "" : ' data-none=""') + ">" + (dec ? DEC[dec] : "To sort") + "</p>" +
        '<div class="sk-it-main"><p class="sk-it-name">' + esc(it.name) + "</p>" + (tags ? '<p class="sk-it-tags">' + esc(tags) + "</p>" : "") + (it.note && s.mode === "sample" ? '<p class="sk-it-note">' + esc(it.note) + "</p>" : "") +
        (!open && it.why ? '<p class="sk-it-why">' + esc(it.why) + "</p>" : "") + (!open && dec === "waits" && it.question ? '<p class="sk-it-ask"><span class="sk-it-askk">Question</span> ' + esc(it.question) + (it.who && it.who !== "not sure" ? ' <span class="sk-it-askk">Ask</span> ' + esc(it.who) : "") + "</p>" : "") + "</div>" +
        '<button type="button" class="sk-link sk-it-open" data-act="open" aria-expanded="' + open + '" aria-label="' + (open ? "Close " : dec ? "Change " : "Sort ") + esc(it.name) + '">' + (open ? "Close" : dec ? "Change" : "Sort") + "</button></div>";
      if (open) html += editor(s, it);
      return html + "</li>";
    }
    function addForm(s) {
      var n = uidp + "add";
      return '<form class="sk-add" data-add novalidate><h3 class="sk-add-h">' + (s.items.length ? "Add another product" : "Start with one product") + "</h3>" +
        '<div class="sk-field"><label for="' + n + '-name">What is it?</label><input type="text" id="' + n + '-name" name="name" maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="Any name you will recognise"' + (addErr ? ' aria-invalid="true" aria-describedby="' + n + '-err"' : "") + ">" + (addErr ? '<p class="sk-err" id="' + n + '-err">' + esc(addErr) + "</p>" : "") + "</div>" +
        '<fieldset class="sk-field sk-field--choice sk-own"><legend>Do you have it?</legend><label class="sk-opt"><input type="radio" name="own" value="have" checked><span>I have it</span></label><label class="sk-opt"><input type="radio" name="own" value="cart"><span>It’s in my cart, or on my list</span></label></fieldset>' +
        '<label class="sk-opt sk-check"><input type="checkbox" name="rx"><span>Prescribed, or part of a supervised program</span></label>' +
        '<details class="sk-answer sk-add-more"><summary><span>Kind, and when you use it (optional)</span></summary><div class="sk-two"><div class="sk-field"><label for="' + n + '-kind">Kind</label><select class="sk-select" id="' + n + '-kind" name="kind">' + options(KINDS, "", "Not chosen") + "</select></div>" +
        '<div class="sk-field"><label for="' + n + '-when">When you use it</label><select class="sk-select" id="' + n + '-when" name="when">' + options(WHENS, "", "Not chosen") + "</select></div></div></details>" +
        '<p class="sk-acts"><button type="submit" class="sk-btn' + (s.items.length ? "" : " sk-btn--solid") + '">Add it to the shelf</button></p></form>';
    }
    function miniAdd() {
      var n = uidp + "mini";
      return '<form class="sk-add sk-add--mini" data-add novalidate><div class="sk-field"><label for="' + n + '">One product you use, by any name</label><input type="text" id="' + n + '" name="name" maxlength="120" autocomplete="off" enterkeyhint="done"' + (addErr ? ' aria-invalid="true" aria-describedby="' + n + '-err"' : "") + ">" + (addErr ? '<p class="sk-err" id="' + n + '-err">' + esc(addErr) + "</p>" : "") + '</div><p class="sk-acts"><button type="submit" class="sk-btn sk-btn--solid">Add it</button>' +
        (TOOLS && TOOLS.sample ? '<button type="button" class="sk-btn" data-act="sample">Use the sample shelf</button>' : "") + "</p></form>";
    }
    function render(focusSel) {
      var s = shelfRead(), T = TOOLS || {}, html = o.prompt ? '<p class="sk-intro">' + esc(o.prompt) + "</p>" : "";
      if (openId && !item(s, openId)) openId = null;
      if (!s.mode && !s.items.length) {
        if (o.full) html += '<div class="sk-start"><p class="sk-start-q">Whose shelf do you want to work on?</p><p class="sk-acts"><button type="button" class="sk-btn sk-btn--solid" data-act="mine">Use my own products</button>' + (T.sample ? '<button type="button" class="sk-btn" data-act="sample">Use the sample shelf</button>' : "") + "</p>" +
          (T.sample ? '<p class="sk-note">The sample shelf belongs to an invented person, for anyone who would rather not start with their own. You can switch at any time, and the shelf you leave is kept.</p>' : "") + "</div>";
        else html += '<p class="sk-note">Your shelf is empty so far. One product is enough to start, and you can add the rest later.</p>' + miniAdd() + '<p class="sk-shelf-go"><a class="sk-link" href="' + esc(href("shelf")) + '">Open the full Shelf Edit</a></p>';
      } else {
        if (s.mode === "sample" && T.sample) html += '<p class="sk-fiction sk-sample-line"><span class="sk-k">The sample shelf</span> ' + esc(T.sample.person ? T.sample.person.line + " " : "") + esc(T.sample.fiction) + "</p>";
        html += '<p class="sk-counts" data-counts>' + esc(countsText(s.items)) + "</p>";
        if (s.items.length) html += '<ol class="sk-items" role="list">' + s.items.map(function (it) { return row(s, it); }).join("") + "</ol>";
        else if (!o.full) html += miniAdd();
        if (o.full && s.mode !== "sample") html += addForm(s);
        if (o.full) {
          var stays = s.items.filter(function (it) { return it.decision === "stays"; }).length;
          if (sorted(s)) html += '<div class="sk-sorted-note"><p>' + (draftOf(s, "first") ? "Everything on the shelf has a decision. " + (firstLive ? "This is saved as your first draft, to set beside the shelf you end with." : "Your first draft is kept, so later changes can be set beside it.") : "") + "</p>" +
            '<p class="sk-acts"><a class="sk-btn sk-btn--solid" href="' + esc(href("routine")) + '">' + (stays ? "Build my routine from what stays" : "Open my routine") + "</a>" +
            (DATA.pathNext && store.get(["v2", "path"]) === "simplify" ? '<a class="sk-link" href="' + esc(DATA.pathNext.href) + '">Or the lesson that goes with it: ' + esc(DATA.pathNext.title) + (access(DATA.pathNext.id) ? "" : " (in the full course)") + "</a>" : "") + "</p></div>";
          html += '<div class="sk-tool-acts"><button type="button" class="sk-link" data-act="print">Print the sorting sheet</button>' + (store.canUndo() ? '<button type="button" class="sk-link" data-act="undo">Undo last change</button>' : "") +
            (s.items.length ? '<button type="button" class="sk-link" data-act="clear">Clear this shelf</button>' : "") +
            (T.sample ? '<button type="button" class="sk-link" data-act="' + (s.mode === "sample" ? "mine" : "sample") + '">' + (s.mode === "sample" ? "Use my own products instead" : "Use the sample shelf instead") + "</button>" : "") +
            '<input type="file" accept="application/json,.json" hidden data-file aria-label="Import a copy"></div>';
          if (confirming) html += '<div class="sk-confirm" data-confirm><p>Clear ' + (s.mode === "sample" ? "your sorting of the sample shelf" : "every product on this shelf") + ", its drafts and its routine? Lessons and other answers are not touched.</p><p class=\"sk-acts\"><button type=\"button\" class=\"sk-btn\" data-act=\"clear-yes\">Yes, clear it</button><button type=\"button\" class=\"sk-link\" data-act=\"clear-no\">Keep it</button></p></div>";
        } else if (s.items.length) {
          html += '<p class="sk-acts">' + (stage ? '<button type="button" class="sk-btn" data-act="keep">Nothing to change. Keep it as it stands</button>' : "") + '<a class="sk-link" href="' + esc(o.href || href("shelf")) + '">Open the full Shelf Edit</a></p>';
        }
      }
      html += '<p class="sk-status" role="status" data-sk-status></p>';
      box.innerHTML = html;
      if (openId) { var it = item(s, openId), el = $('[data-item="' + openId + '"]', box); if (it && el) { ["why", "question", "name"].forEach(function (f) { var inp = $('[data-f="' + f + '"]', el); if (inp) inp.value = it[f] || ""; }); } }
      if (said) { if (store.ok()) saved(status(), said === "+" ? "" : said); else say(status(), said === "+" ? "" : said); said = ""; }
      if (typeof focusSel === "function") focusSel(); else if (focusSel) focusOn($(focusSel, box));
      after(s);
    }
    // put the keyboard on an item's decision: the one already chosen, else the first that can be chosen
    function toDecision(id) { return function () { var li = $('[data-item="' + id + '"]', box); if (li) focusOn($(".sk-decide input:checked", li) || $(".sk-decide input:not([disabled])", li)); }; }
    // what follows every change without redrawing: the count in words, and the printed sheet
    function after(s) {
      var c = $("[data-counts]", box); if (c) c.textContent = countsText(s.items);
      var sheet = o.full && $("[data-sk-sheet]"); if (sheet && TOOLS) sheet.innerHTML = sheetHtml(s);
      var we = o.full && $("[data-sk-we]"); if (we && !we.getAttribute("data-set")) { we.setAttribute("data-set", "1"); if (s.items.length) we.open = false; }
    }
    function addItem(form) {
      var name = (form.elements.name.value || "").trim();
      if (!name) { addErr = "Give it a name first. Any name you will recognise is fine."; render("[data-add] input[name=name]"); return; }
      addErr = "";
      var it = { id: newId(), name: name, decision: null, why: "", question: "", who: "" };
      if (form.elements.own) it.own = form.elements.own.value === "cart" ? "cart" : "have";
      if (form.elements.kind && form.elements.kind.value) it.kind = form.elements.kind.value;
      if (form.elements.when && form.elements.when.value) it.when = form.elements.when.value;
      if (form.elements.rx && form.elements.rx.checked) it.rx = true;
      // one at a time: the new product opens to be sorted. Adding several in a row (something else is still unsorted):
      // the keyboard stays in the name field, so a crowded shelf goes in quickly and gets sorted afterwards.
      var batch = shelfRead().items.some(function (x) { return !x.decision; });
      write(function (s) { if (!s.mode) s.mode = "mine"; s.items.push(it); });
      if (batch && o.full) { note(name + " is on the shelf. Add the next one, or sort what is there."); render("[data-add] input[name=name]"); return; }
      openId = it.id; note(name + " is on the shelf.");
      render(toDecision(it.id));
    }
    box.addEventListener("submit", function (e) { var f = e.target.closest("[data-add]"); if (!f) return; e.preventDefault(); flush(); addItem(f); });
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (!b || !box.contains(b)) return;
      var act = b.getAttribute("data-act"), li = b.closest("[data-item]"), id = li && li.getAttribute("data-item"), s;
      flush();
      if (act === "mine" || act === "sample") { confirming = false; openId = null; useShelf(act, { origin: key }); seen = JSON.stringify(store.get(["v2", "shelf"]) || null); s = shelfRead(); var firstLoose = s.items.filter(function (x) { return !x.decision; })[0]; if (act === "sample" && firstLoose) openId = firstLoose.id; note(act === "sample" ? "The sample shelf is out." : "Your own shelf is out."); render(openId ? toDecision(openId) : act === "mine" ? "[data-add] input[name=name]" : null); }
      else if (act === "open") { openId = openId === id ? null : id; render(openId ? toDecision(id) : '[data-item="' + id + '"] [data-act=open]'); }
      else if (act === "done") {
        s = shelfRead(); var at = -1, next = null, i; for (i = 0; i < s.items.length; i++) if (s.items[i].id === id) at = i;
        for (i = 1; i <= s.items.length; i++) { var c = s.items[(at + i) % s.items.length]; if (!c.decision && c.id !== id) { next = c; break; } }
        openId = next ? next.id : null;
        if (stage && !next) { write(function () {}, { silent: true }); }
        render(next ? toDecision(next.id) : '[data-item="' + id + '"] [data-act=open]');
      }
      else if (act === "remove") { s = shelfRead(); var gone = item(s, id); write(function (sh) { sh.items = sh.items.filter(function (x) { return x.id !== id; }); }); openId = null; note((gone ? gone.name : "It") + " is off the shelf."); render("[data-counts]"); }
      else if (act === "keep") { write(function () {}, {}); note("Kept as it stands, and saved as " + (STAGE_SAID[stage] || "a draft") + "."); render("[data-act=keep]"); }
      else if (act === "print") window.print();
      else if (act === "undo") { store.undo(); render("[data-counts]"); say(status(), "Undone."); }
      else if (act === "export") { var file = store.exportFile(); say(status(), "Exported as " + file + ". The file is in your downloads."); }
      else if (act === "import") { var inp = $("[data-file]", box); if (inp) inp.click(); }
      else if (act === "clear") { confirming = true; render("[data-act=clear-no]"); }
      else if (act === "clear-no") { confirming = false; render("[data-act=clear]"); say(status(), "Nothing was cleared."); }
      else if (act === "clear-yes") {
        confirming = false; openId = null;
        write(function (sh, st) { sh.items = []; sh.drafts = []; delete st.v2.routine; if (sh.mode === "sample") sh.mode = null; if (sh.mode === "mine" && !(isObj(sh.kept) && sh.kept.sample)) sh.mode = null; });
        firstLive = false; note("The shelf is cleared."); render("[data-counts], [data-act=mine]");
      }
    });
    box.addEventListener("change", function (e) {
      var t = e.target, li = t.closest("[data-item]"); if (!li) { if (t.matches("[data-file]") && t.files && t.files[0]) { store.importFile(t.files[0]).then(function () { render(); say(status(), "Imported. This device now has the work from that copy."); }, function (err) { say(status(), err.message); }); t.value = ""; } return; }
      var id = li.getAttribute("data-item"), f = t.getAttribute("data-f");
      if (t.type === "radio" && /-dec$/.test(t.name)) {
        flush();
        var dec = t.value;
        write(function (s) { var it = item(s, id); if (!it || (it.rx && dec === "goes")) return; it.decision = dec; if (dec === "waits" && it.rx && !it.who) it.who = "my doctor or pharmacist"; });
        var after1 = shelfRead(), now = item(after1, id);
        note(now ? now.name + ": " + DEC[dec].toLowerCase() + "." + (stage && stage !== "first" ? " Saved as " + STAGE_SAID[stage] + "." : "") : "");
        render('[data-item="' + id + '"] input[type=radio]:checked');
      } else if (f === "who" || f === "kind" || f === "when") { flush(); var v = t.value; write(function (s) { var it = item(s, id); if (it) { if (v) it[f] = v; else delete it[f]; } }); if (f === "who") { after(shelfRead()); saved(status()); } else { note("+"); keepOpenMore(id, '[data-f="' + f + '"]'); } }
      else if (f === "own") { flush(); var own = t.value; write(function (s) { var it = item(s, id); if (it) it.own = own; }); note("+"); keepOpenMore(id, '[data-f="own"]:checked'); }
      else if (f === "rx") {
        flush(); var rx = t.checked, was = null;
        write(function (s) { var it = item(s, id); if (!it) return; was = it.decision; it.rx = rx; if (rx && it.decision === "goes") it.decision = null; });
        note(rx && was === "goes" ? "Marked as prescribed, so it is back to sort. " + ((TOOLS && plainOf(TOOLS.rxGuard)) || "") : "+");
        keepOpenMore(id, '[data-f="rx"]');
      }
    });
    function plainOf(htmlText) { var d = doc.createElement("div"); d.innerHTML = htmlText; return d.textContent; }
    function keepOpenMore(id, sel) { render(); var li = $('[data-item="' + id + '"]', box), more = li && $("[data-more]", li); if (more) { more.open = true; focusOn($(sel, more)); } }
    box.addEventListener("input", function (e) {
      var t = e.target, li = t.closest("[data-item]"), f = t.getAttribute("data-f"); if (!li || !f || t.type === "radio" || t.type === "checkbox" || t.tagName === "SELECT") return;
      var id = li.getAttribute("data-item");
      if (pending && (pending.id !== id || pending.f !== f)) flush();
      if (f === "name" && !t.value.trim()) return;   // a product keeps its name
      pending = { id: id, f: f, v: t.value };
      clearTimeout(timer); timer = setTimeout(function () { flush(); saved(status()); if (f === "name") { var n = $('[data-item="' + id + '"] .sk-it-name', box); if (n) n.textContent = t.value; } }, 450);
    });
    box.addEventListener("focusout", function (e) { if (pending && e.target.getAttribute && e.target.getAttribute("data-f") === pending.f) { flush(); saved(status()); } });
    window.addEventListener("pagehide", flush);
    // redraw when the shelf changed under this tool (undo, import, clear, another tab), never for its own saves
    var seen = JSON.stringify(store.get(["v2", "shelf"]) || null);
    store.on(function (st, info) {
      var now = JSON.stringify(store.get(["v2", "shelf"]) || null);
      if (now === seen) return;
      seen = now;
      if (info.origin !== key && !pending) render();
    });
    // open on the first product still to sort, so the next action is on screen
    (function () { var s = shelfRead(), loose = s.items.filter(function (it) { return !it.decision; })[0]; if (loose && o.full) openId = loose.id; })();
    render();
    return { render: render };
  }

  /* ── My routine: morning and evening from what stays, the shopping list, the one question ── */
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : []; }
  function routineRead() { var r = store.get(["v2", "routine"]); r = isObj(r) ? clone(r) : {}; r.am = arr(r.am); r.pm = arr(r.pm); if (typeof r.note !== "string") r.note = ""; return r; }
  /** What the student typed in the routine lesson's first-draft exercise (course.mjs `carry.routine`), so My routine
   *  can show it beside the builder and offer its question. Read only: nothing is copied without a tap. */
  function carriedDraft() {
    var c = TOOLS && TOOLS.carry, out = { am: "", pm: "", question: "", title: "" };
    if (!c) return out;
    var w = store.get(["v2", "work", c.lesson, c.block]), f = isObj(w) && isObj(w.f) ? w.f : {};
    ["am", "pm", "question"].forEach(function (k) { var x = f[c[k]]; if (typeof x === "string") out[k] = x.trim(); });
    out.title = c.title || "";
    return out;
  }
  function questionRead() { var q = store.get(["v2", "question"]); q = isObj(q) ? clone(q) : {}; if (typeof q.text !== "string") q.text = ""; if (typeof q.who !== "string") q.who = ""; return q; }
  function extrasRead() { var x = store.get(["v2", "shopping"]); return Array.isArray(x) ? clone(x).filter(isObj) : []; }
  function routineView(s, r) {
    var by = {}; s.items.forEach(function (it) { if (it.decision === "stays") by[it.id] = it; });
    var keep = function (list) { var seen = {}; return list.filter(function (id) { if (!by[id] || seen[id]) return false; seen[id] = 1; return true; }); };
    return { by: by, am: keep(r.am), pm: keep(r.pm), staying: s.items.filter(function (it) { return it.decision === "stays"; }) };
  }
  function shopRows(s) {
    var rows = [];
    s.items.forEach(function (it) {
      if (it.own === "cart") rows.push({ src: "cart", id: it.id, name: it.name, on: it.decision !== "goes", state: it.decision, why: it.why || "", question: it.question || "", rx: !!it.rx });
      else if (it.decision === "goes") rows.push({ src: "own", id: it.id, name: it.name, on: false, state: "goes", why: it.why || "" });
    });
    extrasRead().forEach(function (x) { rows.push({ src: "extra", id: x.id, name: String(x.name || ""), on: x.on !== false, why: x.why || "" }); });
    return rows;
  }
  function cardData() {
    var s = shelfRead(), r = routineRead(), v = routineView(s, r), q = questionRead();
    var nm = function (id) { return v.by[id].name; };
    return { am: v.am.map(nm), pm: v.pm.map(nm), note: r.note.trim(), question: q.text.trim(), who: q.who,
      shopping: shopRows(s).map(function (x) { return { name: x.name + (x.src === "own" ? " (not buying again)" : x.src === "cart" && x.state === "waits" ? " (waiting on a question)" : ""), on: x.on, why: x.why }; }),
      date: longDate(today()) };
  }
  function routineSaid(v) {
    var a = v.am.length, p = v.pm.length;
    if (!a && !p) return "No routine yet.";
    return "Morning: " + (a ? numWord(a) + (a === 1 ? " step" : " steps") : "nothing yet") + ". Evening: " + (p ? numWord(p) + (p === 1 ? " step" : " steps") : "nothing yet") + ".";
  }

  function routineTool(box) {
    var key = nextId("routine"), timer = null, pending = null, said = "", addErr = "";
    function sig() { return JSON.stringify([store.get(["v2", "shelf"]) || null, store.get(["v2", "routine"]) || null, store.get(["v2", "shopping"]) || null, store.get(["v2", "question"]) || null]); }
    var seen = sig();
    function write(fn, opts) { opts = opts || {}; opts.origin = key; store.update(function (st) { if (!isObj(st.v2)) st.v2 = {}; fn(st.v2, st); }, opts); seen = sig(); }
    function status() { return $("[data-sk-status]", box); }
    function setRoutine(v2, fn) { var s = tidyShelf(clone(v2.shelf)), r = isObj(v2.routine) ? v2.routine : {}, v = routineView(s, { am: arr(r.am), pm: arr(r.pm) }); r.am = v.am; r.pm = v.pm; fn(r, v); v2.routine = r; }
    function flush() {
      if (!pending) return;
      var p = pending; pending = null; clearTimeout(timer); timer = null;
      write(function (v2) {
        if (p.f === "note") { if (!isObj(v2.routine)) v2.routine = { am: [], pm: [] }; v2.routine.note = p.v; }
        else if (p.f === "question") { if (!isObj(v2.question)) v2.question = {}; v2.question.text = p.v; }
        else if (p.f === "why") { (Array.isArray(v2.shopping) ? v2.shopping : []).forEach(function (x) { if (x.id === p.id) x.why = p.v; }); }
      }, { coalesce: "routine:" + p.f + ":" + (p.id || "") });
      card();
    }
    function card() { var c = $("[data-sk-card]"); if (c && TOOLS) { var d = cardData(); c.innerHTML = cardHtml(d);
      // how full the page is, in ruled lines: the card prints smaller when it would not fit one US Letter sheet
      var load = Math.max(5, d.am.length, d.pm.length) + d.shopping.length * 1.1 + Math.ceil(d.note.length / 110) + Math.ceil(d.question.length / 90);
      c.classList.toggle("sk-card--dense", load > 10.5); c.classList.toggle("sk-card--tight", load > 14.5);
      // on screen the card shows once there is something on it; a blank one would only push the first step down
      var blank = !d.am.length && !d.pm.length && !d.note && !d.question && !d.shopping.length;
      c.classList.toggle("is-blank", blank); var sec = c.closest(".sk-rt"); if (sec) sec.classList.toggle("has-card", !blank); } }
    function column(v, which, name) {
      var ids = v[which], html = '<section class="sk-rt-col" data-col="' + which + '" aria-labelledby="' + key + "-" + which + '"><h2 class="sk-rt-h" id="' + key + "-" + which + '">' + name + "</h2>";
      if (!ids.length) return html + '<p class="sk-rt-none">No ' + (which === "am" ? "morning" : "evening") + " steps yet. Tick one above.</p></section>";
      html += '<ol class="sk-rt-steps" role="list">' + ids.map(function (id, i) {
        var it = v.by[id];
        return '<li data-step="' + esc(id) + '"><span class="sk-card-n">' + ("0" + (i + 1)).slice(-2) + '</span><span class="sk-rt-x">' + esc(it.name) + (it.rx ? '<span class="sk-rt-rx">' + ((TOOLS && TOOLS.card.rxNote) || "") + "</span>" : "") + '</span><span class="sk-order-move">' +
          mover('data-move="-1"', "Move " + it.name + " up in the " + (which === "am" ? "morning" : "evening"), true, i === 0) +
          mover('data-move="1"', "Move " + it.name + " down in the " + (which === "am" ? "morning" : "evening"), false, i === ids.length - 1) + "</span></li>";
      }).join("") + "</ol></section>";
      return html;
    }
    function render(focusSel) {
      var s = shelfRead(), r = routineRead(), v = routineView(s, r), q = questionRead(), T = TOOLS || { card: {} }, C = T.card, html = "";
      var carried = carriedDraft();
      if (carried.am || carried.pm) {
        var lines = function (x) { return x ? '<ol class="sk-carry-lines" role="list">' + x.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ol>" : '<p class="sk-carry-none">Left blank.</p>'; };
        html += '<aside class="sk-carry" aria-labelledby="' + key + '-carry"><p class="sk-k" id="' + key + '-carry">Your first draft, as you wrote it in the lesson</p><div class="sk-carry-cols"><div><h3>' + (C.morning || "Morning") + "</h3>" + lines(carried.am) + "</div><div><h3>" + (C.evening || "Evening") + "</h3>" + lines(carried.pm) + '</div></div><p class="sk-note">' + (carried.title ? "From “" + esc(carried.title) + ".” " : "") + "Nothing here is copied for you. Set the card below from the products that stay, in this order or a new one.</p></aside>";
      }
      if (!v.staying.length) {
        html += '<div class="sk-empty"><h2 class="sk-rt-h">Nothing stays yet</h2><p>Your routine is built from the products that stay on your shelf. ' + (s.items.length ? "Nothing on it is sorted to Stays so far." : "The shelf is empty so far, and one product is enough to start.") + '</p><p class="sk-acts"><a class="sk-btn sk-btn--solid" href="' + esc(href("shelf")) + '">Open the Shelf Edit</a>' +
          (!s.items.length && T.sample ? '<button type="button" class="sk-btn" data-act="sample">Use the sample shelf</button>' : "") + "</p></div>";
      } else {
        var hint = !v.am.length && !v.pm.length && v.staying.some(function (it) { return /^(morning|evening|both)$/.test(it.when || ""); });
        html += '<p class="sk-k sk-rt-editk">Change what is on the card</p><section class="sk-rt-place" aria-labelledby="' + key + '-place"><h2 class="sk-rt-h" id="' + key + '-place">What stays, and when</h2><p class="sk-note">These are the products you sorted to Stays. Tick morning, evening or both.</p><ul class="sk-place" role="list">' +
          v.staying.map(function (it) {
            return '<li data-place="' + esc(it.id) + '"><span class="sk-place-n">' + esc(it.name) + '</span><span class="sk-place-ticks"><label class="sk-tick"><input type="checkbox" data-in="am"' + (v.am.indexOf(it.id) >= 0 ? " checked" : "") + '><span>Morning<span class="sk-vh">: ' + esc(it.name) + '</span></span></label><label class="sk-tick"><input type="checkbox" data-in="pm"' + (v.pm.indexOf(it.id) >= 0 ? " checked" : "") + '><span>Evening<span class="sk-vh">: ' + esc(it.name) + "</span></span></label></span></li>";
          }).join("") + "</ul>" + (hint ? '<p class="sk-acts"><button type="button" class="sk-btn" data-act="hint">Place them where I said I use them</button></p>' : "") + "</section>";
        html += '<div class="sk-rt-cols">' + column(v, "am", C.morning || "Morning") + column(v, "pm", C.evening || "Evening") + "</div>";
        html += '<p class="sk-note sk-rt-ordernote">' + (C.orderNote || "") + "</p>";
        html += '<div class="sk-field sk-rt-note"><label for="' + key + '-note">Directions I copied from a product</label><textarea id="' + key + '-note" rows="2" data-f="note" maxlength="600" placeholder="The maker’s own words, for example how often or in what order"></textarea></div>';
      }
      // the shopping list
      var rows = shopRows(s), on = rows.filter(function (x) { return x.on; }).length;
      html += '<section class="sk-shop" aria-labelledby="' + key + '-shop"><h2 class="sk-rt-h" id="' + key + '-shop">My shopping list</h2>';
      if (rows.length) html += '<div class="sk-spend"><p class="sk-k">' + (T.spendK || "Before I spend") + '</p><p class="sk-spend-q">' + (T.spendQ || "") + "</p></div>";
      html += rows.length ? '<ul class="sk-shop-list" role="list">' + rows.map(function (x) {
        var stateText = x.src === "own" ? "Not buying it again" : x.src === "cart" ? (x.state === "goes" ? "Off the list" : x.state === "stays" ? "Staying on the list" : x.state === "waits" ? "Waiting on a question" : "In my cart, not decided yet") : x.on ? "On the list" : "Off the list";
        var act = x.src === "own" ? "" : x.src === "cart" && x.rx ? "" : '<button type="button" class="sk-link" data-shop="' + (x.on ? "off" : "on") + '" aria-label="' + (x.on ? "Take " + esc(x.name) + " off the list" : "Put " + esc(x.name) + " back on the list") + '">' + (x.on ? "Take it off" : "Put it back") + "</button>";
        return '<li data-row="' + esc(x.id) + '" data-src="' + x.src + '"' + (x.on ? "" : ' class="is-off"') + '><div class="sk-shop-main"><p class="sk-shop-n">' + (x.on ? esc(x.name) : "<s>" + esc(x.name) + "</s>") + '</p><p class="sk-shop-s">' + stateText + "." + (x.src !== "extra" && x.why ? " " + esc(x.why) : "") + (x.src === "cart" && x.state === "waits" && x.question ? " " + esc(x.question) : "") + "</p>" +
          "</div>" +
          '<div class="sk-shop-acts">' + act + (x.src === "extra" ? '<button type="button" class="sk-link" data-shop="remove" aria-label="Remove ' + esc(x.name) + ' from the list">Remove</button>' : "") + "</div>" +
          (x.src === "extra" ? '<div class="sk-field sk-shop-why"><label for="' + key + "-w-" + esc(x.id) + '">Why' + (x.on ? " it stays on" : " it came off") + '</label><input type="text" id="' + key + "-w-" + esc(x.id) + '" data-f="why" maxlength="200" autocomplete="off" placeholder="One line is enough"></div>' : "") + "</li>";
      }).join("") + "</ul>" : "";
      html += '<p class="sk-shop-end">' + (!rows.length ? "Nothing is on the list, and that is a finished list. If you are thinking of buying something, add it and decide here." : !on ? "Nothing is left to buy. An empty list is a finished list." : cap(numWord(on)) + (on === 1 ? " thing is" : " things are") + " still on the list" + (rows.length > on ? ", and " + numWord(rows.length - on) + (rows.length - on === 1 ? " is" : " are") + " crossed off." : ".")) + "</p>";
      html += '<form class="sk-add sk-add--mini" data-add novalidate><div class="sk-field"><label for="' + key + '-add">Something I am thinking of buying</label><input type="text" id="' + key + '-add" name="name" maxlength="120" autocomplete="off" enterkeyhint="done"' + (addErr ? ' aria-invalid="true" aria-describedby="' + key + '-adderr"' : "") + ">" + (addErr ? '<p class="sk-err" id="' + key + '-adderr">' + esc(addErr) + "</p>" : "") + '</div><p class="sk-acts"><button type="submit" class="sk-btn">Add it to the list</button></p></form></section>';
      // the one question
      var offered = {}, offers = s.items.filter(function (it) { var t = (it.question || "").trim(); if (it.decision !== "waits" || !t || t === q.text.trim() || offered[t]) return false; offered[t] = 1; return true; });
      html += '<section class="sk-oneq" aria-labelledby="' + key + '-q"><h2 class="sk-rt-h" id="' + key + '-q">My one question</h2><div class="sk-form"><div class="sk-field"><label for="' + key + '-qt">' + (C.questionH || "One question I want to ask") + '</label><textarea class="sk-area--2" rows="2" id="' + key + '-qt" data-f="question" maxlength="300" autocomplete="off"></textarea></div>' +
        '<div class="sk-field"><label for="' + key + '-qw">Who can answer it</label><select class="sk-select" id="' + key + '-qw" data-who>' + options(WHOS, q.who, "Choose one") + "</select></div></div>" +
        (carried.question && carried.question !== q.text.trim() && !offered[carried.question] ? '<div class="sk-oneq-offers"><p class="sk-k">From your first draft in the lesson</p><ul role="list"><li><button type="button" class="sk-link" data-useq-draft>Use: ' + esc(carried.question) + "</button></li></ul></div>" : "") +
        (offers.length ? '<div class="sk-oneq-offers"><p class="sk-k">From what waits on your shelf</p><ul role="list">' + offers.map(function (it) { return '<li><button type="button" class="sk-link" data-useq="' + esc(it.id) + '">Use: ' + esc(it.question) + "</button></li>"; }).join("") + "</ul></div>" : "") + "</section>";
      html += '<div class="sk-tool-acts"><button type="button" class="sk-btn sk-btn--solid" data-act="print">Print my routine card</button>' + (store.canUndo() ? '<button type="button" class="sk-link" data-act="undo">Undo last change</button>' : "") + '<a class="sk-link" href="' + esc(href("shelf")) + '">Back to the Shelf Edit</a></div><p class="sk-status" role="status" data-sk-status></p>';
      box.innerHTML = html;
      var n = $('[data-f="note"]', box); if (n) n.value = r.note;
      var qt = $('[data-f="question"]', box); if (qt) qt.value = q.text;
      extrasRead().forEach(function (x) { var inp = $('[data-row="' + x.id + '"] [data-f="why"]', box); if (inp) inp.value = x.why || ""; });
      if (said) { saved(status(), said === "+" ? "" : said); said = ""; }
      if (focusSel) focusOn($(focusSel, box));
      card();
    }
    box.addEventListener("click", function (e) {
      var t = e.target, b;
      if ((b = t.closest("[data-move]"))) {
        flush();
        var li = b.closest("[data-step]"), col = b.closest("[data-col]").getAttribute("data-col"), id = li.getAttribute("data-step"), d = +b.getAttribute("data-move"), to = -1, name = "";
        write(function (v2) { setRoutine(v2, function (r, v) { var at = r[col].indexOf(id); to = at + d; if (at < 0 || to < 0 || to >= r[col].length) { to = -1; return; } r[col].splice(at, 1); r[col].splice(to, 0, id); name = v.by[id].name; }); }, { coalesce: "routine:move:" + col });
        if (to >= 0) said = name + " is now step " + (to + 1) + " of the " + (col === "am" ? "morning" : "evening") + ".";
        render('[data-col="' + col + '"] [data-step="' + id + '"] [data-move="' + d + '"]:not([disabled]), [data-col="' + col + '"] [data-step="' + id + '"] [data-move]:not([disabled])');
      } else if ((b = t.closest("[data-shop]"))) {
        flush();
        var row = b.closest("[data-row]"), rid = row.getAttribute("data-row"), src = row.getAttribute("data-src"), what = b.getAttribute("data-shop");
        write(function (v2) {
          if (src === "cart") { var s = tidyShelf(v2.shelf); s.items.forEach(function (it) { if (it.id === rid && !(it.rx && what === "off")) it.decision = what === "off" ? "goes" : "stays"; }); keepFirst(s); v2.shelf = s; }
          else if (what === "remove") v2.shopping = (Array.isArray(v2.shopping) ? v2.shopping : []).filter(function (x) { return x.id !== rid; });
          else (Array.isArray(v2.shopping) ? v2.shopping : []).forEach(function (x) { if (x.id === rid) x.on = what === "on"; });
        });
        said = what === "remove" ? "Removed from the list." : what === "off" ? "Crossed off." : "Back on the list.";
        render(what === "remove" ? "[data-add] input" : '[data-row="' + rid + '"] [data-shop]');
      } else if ((b = t.closest("[data-useq-draft]"))) {
        flush();
        var cq = carriedDraft().question;
        if (cq) write(function (v2) { v2.question = { text: cq, who: (isObj(v2.question) && v2.question.who) || "" }; });
        said = "+"; render('[data-f="question"]');
      } else if ((b = t.closest("[data-useq]"))) {
        flush();
        var s2 = shelfRead(), src2 = s2.items.filter(function (it) { return it.id === b.getAttribute("data-useq"); })[0];
        if (src2) write(function (v2) { v2.question = { text: src2.question, who: src2.who || (isObj(v2.question) && v2.question.who) || "" }; });
        said = "+"; render('[data-f="question"]');
      } else if ((b = t.closest("[data-act]"))) {
        var act = b.getAttribute("data-act"); flush();
        if (act === "print") window.print();
        else if (act === "export") { var f = store.exportFile(); say(status(), "Exported as " + f + ". The file is in your downloads."); }
        else if (act === "undo") { store.undo(); seen = sig(); render('[data-act="undo"]'); say(status(), "Undone."); }
        else if (act === "sample") { useShelf("sample", { origin: key }); seen = sig(); window.location.href = href("shelf"); }
        else if (act === "hint") {
          write(function (v2) { setRoutine(v2, function (r, v) { v.staying.forEach(function (it) { if ((it.when === "morning" || it.when === "both") && r.am.indexOf(it.id) < 0) r.am.push(it.id); if ((it.when === "evening" || it.when === "both") && r.pm.indexOf(it.id) < 0) r.pm.push(it.id); }); }); });
          said = "Placed. Now put each column in the order you follow."; render("[data-col] [data-move]:not([disabled])");
        }
      }
    });
    box.addEventListener("change", function (e) {
      var t = e.target;
      if (t.matches("[data-in]")) {
        flush();
        var id = t.closest("[data-place]").getAttribute("data-place"), col = t.getAttribute("data-in"), on = t.checked;
        write(function (v2) { setRoutine(v2, function (r) { var at = r[col].indexOf(id); if (on && at < 0) r[col].push(id); if (!on && at >= 0) r[col].splice(at, 1); }); });
        said = "+"; render('[data-place="' + id + '"] [data-in="' + col + '"]');
      } else if (t.matches("[data-who]")) { flush(); var who = t.value; write(function (v2) { if (!isObj(v2.question)) v2.question = { text: "" }; v2.question.who = who; }); card(); saved(status()); }
    });
    box.addEventListener("submit", function (e) {
      var f = e.target.closest("[data-add]"); if (!f) return; e.preventDefault(); flush();
      var name = (f.elements.name.value || "").trim();
      if (!name) { addErr = "Write what it is first."; render("[data-add] input"); return; }
      addErr = "";
      var id = newId("b");
      write(function (v2) { if (!Array.isArray(v2.shopping)) v2.shopping = []; v2.shopping.push({ id: id, name: name, on: true, why: "" }); });
      said = name + " is on the list."; render('[data-row="' + id + '"] [data-f="why"]');
    });
    box.addEventListener("input", function (e) {
      var t = e.target, f = t.getAttribute("data-f"); if (!f) return;
      var row = t.closest("[data-row]"), id = row ? row.getAttribute("data-row") : "";
      if (pending && (pending.f !== f || pending.id !== id)) flush();
      pending = { f: f, id: id, v: t.value };
      clearTimeout(timer); timer = setTimeout(function () { flush(); saved(status()); }, 450);
    });
    box.addEventListener("focusout", function (e) { if (pending && e.target.getAttribute && e.target.getAttribute("data-f") === pending.f) { flush(); saved(status()); } });
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeprint", function () { flush(); card(); });
    store.on(function (st, info) { var now = sig(); if (now === seen) return; seen = now; if (info.origin !== key && !pending) render(); });
    render();
  }

  /* ── calendar files for the two optional check-ins: made in the browser, downloaded by the student, sent nowhere ── */
  function icsText(k, def, when) {
    var p2 = function (n) { return ("0" + n).slice(-2); }, d8 = function (d) { return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()); };
    var end = new Date(when.getTime()); end.setDate(end.getDate() + 1);
    var now = new Date(), stamp = now.getUTCFullYear() + p2(now.getUTCMonth() + 1) + p2(now.getUTCDate()) + "T" + p2(now.getUTCHours()) + p2(now.getUTCMinutes()) + p2(now.getUTCSeconds()) + "Z";
    var escI = function (s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); };
    var fold = function (line) { var out = []; while (line.length > 73) { out.push(line.slice(0, 73)); line = " " + line.slice(73); } out.push(line); return out.join("\r\n"); };
    var desc = def.q + "\n\n" + (def.pilot ? def.pilot + "\n\n" : "") + "Your routine card and your shelf are saved in the browser you used for Skin School. Open the finish page there to write your answer. This is a note to yourself: nobody is sent anything.";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lumevina//Skin School//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:skin-school-" + k + "-" + Date.now().toString(36) + "@skin-school.invalid", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + d8(when), "DTEND;VALUE=DATE:" + d8(end),
      fold("SUMMARY:" + escI("Skin School, " + def.h.toLowerCase() + ": " + def.q)), fold("DESCRIPTION:" + escI(desc)), "TRANSP:TRANSPARENT", "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
  }
  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type })), a = doc.createElement("a");
    a.href = url; a.download = name; a.style.display = "none"; doc.body.appendChild(a); a.click();
    setTimeout(function () { doc.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }

  /* ── progress in words (the optional chapters never count) ── */
  function progress() {
    var st = store.all(), done = isObj(st.done) ? st.done : {}, order = COURSE.order || [], opt = COURSE.optional || [], ready = COURSE.ready || order;
    var core = order.filter(function (id) { return opt.indexOf(id) < 0; });
    var doneCore = core.filter(function (id) { return done[id]; });
    return { st: st, done: done, core: core, doneCore: doneCore, readyCore: core.filter(function (id) { return ready.indexOf(id) >= 0; }), waitCore: core.filter(function (id) { return ready.indexOf(id) < 0; }),
      doneOpt: opt.filter(function (id) { return done[id]; }), started: !!(st.last || Object.keys(done).length || (isObj(st.v2) && isObj(st.v2.shelf) && Array.isArray(st.v2.shelf.items) && st.v2.shelf.items.length)) };
  }
  function doneSaid(p) { var n = p.doneCore.length, t = p.core.length; return n === 0 ? "None of the " + numWord(t) + " lessons that count is marked done yet." : n === t ? "All " + numWord(t) + " lessons that count are marked done." : cap(numWord(n)) + " of the " + numWord(t) + " lessons that count " + (n === 1 ? "is" : "are") + " marked done."; }

  /* ── the finish ── */
  function finishPage() {
    var page = $("[data-sk-finish]"), F = DATA.finish; if (!page || !F) return;
    var LES = DATA.lessons || {}, key = nextId("finish"), timer = null;
    var live = function (k) { return $('[data-sk-fin="' + k + '"] [data-sk-live]', page); };
    function workGet() { var w = store.get(["v2", "work", "finish"]); return isObj(w) ? clone(w) : {}; }
    function workSet(k, v, opts) { opts = opts || {}; opts.origin = key; store.set(["v2", "work", "finish", k], v, opts); }
    function dec(it) { return it && it.decision ? DEC[it.decision] : "Not sorted"; }
    function why(it) { if (!it) return ""; return (it.why || "") + (it.decision === "waits" && it.question ? (it.why ? " " : "") + "Question: " + it.question + (it.who && it.who !== "not sure" ? " Ask " + it.who + "." : "") : ""); }

    function open() {
      var p = progress(), s = shelfRead(), v = routineView(s, routineRead()), q = questionRead(), w = workGet(), rows = [];
      var left = p.core.length - p.doneCore.length;
      if (left) rows.push(["Lessons", doneSaid(p) + (p.waitCore.length ? " " + cap(numWord(p.waitCore.length)) + " of them " + (p.waitCore.length === 1 ? "is" : "are") + " not written yet, so " + (p.waitCore.length === 1 ? "it" : "they") + " cannot be done." : ""), href("course") + "#lessons", "See the lessons"]);
      if (!s.items.length) rows.push(["The Shelf Edit", "There is no shelf yet, so there is nothing to compare.", href("shelf"), "Start the Shelf Edit"]);
      else if (!sorted(s)) rows.push(["The Shelf Edit", countsText(s.items), href("shelf"), "Finish sorting"]);
      if (!v.am.length && !v.pm.length) rows.push(["My routine", "No morning or evening is laid out yet.", href("routine"), "Build my routine"]);
      if (!q.text.trim()) rows.push(["My question", "No question is written down yet.", "#sk-fin-question-h", "Write it below"]);
      if (!(isObj(w.explain) && (w.explain.text || "").trim())) rows.push(["One choice explained", "Not written yet.", "#sk-fin-explain-h", "Write it below"]);
      live("open").innerHTML = rows.length
        ? '<ul class="sk-toc sk-toc--open" role="list">' + rows.map(function (r) { return '<li><a href="' + esc(r[2]) + '"><span class="sk-toc-t">' + esc(r[0]) + '</span><span class="sk-toc-x">' + esc(r[1]) + '</span><span class="sk-toc-s">' + esc(r[3]) + "</span></a></li>"; }).join("") + '</ul><p class="sk-note">You can read this page at any point. Nothing here needs the optional chapters.</p>'
        : '<p class="sk-fin-clear">Nothing is open. Every lesson that counts is marked done, and your shelf, your routine, your question and one explained choice are all saved on this device.</p>';
    }
    function drafts() {
      var s = shelfRead(), first = draftOf(s, "first"), box = live("drafts"), html = "";
      if (!s.items.length && !first) { box.innerHTML = '<div class="sk-empty"><p>There is no shelf to compare yet. The Shelf Edit saves your first draft the first time every product on it has a decision.</p><p class="sk-acts"><a class="sk-btn" href="' + esc(href("shelf")) + '">Open the Shelf Edit</a></p></div>'; return; }
      if (!first) { box.innerHTML = '<p class="sk-note">Your first draft is saved the first time every product on the shelf has a decision. ' + esc(countsText(s.items)) + '</p><p class="sk-acts"><a class="sk-btn" href="' + esc(href("shelf")) + '">Finish sorting</a></p>'; return; }
      var now = {}, was = {}, ids = [];
      (first.items || []).forEach(function (it) { was[it.id] = it; ids.push(it.id); });
      s.items.forEach(function (it) { now[it.id] = it; if (!was[it.id]) ids.push(it.id); });
      var mid = s.drafts.filter(function (d) { return d.stage !== "first"; });
      var n = { changed: 0, same: 0, added: 0, gone: 0, reworded: 0 };
      var same = [];
      var rows = ids.map(function (id) {
        var a = was[id], b = now[id], flag = !a ? "Added since" : !b ? "No longer on the shelf" : a.decision !== b.decision ? "Changed" : why(a) !== why(b) ? "Same decision, new reason" : "Unchanged";
        n[!a ? "added" : !b ? "gone" : a.decision !== b.decision ? "changed" : why(a) !== why(b) ? "reworded" : "same"] += 1;
        // a product that did not change is printed once, on one line: then and now side by side is kept for what moved
        if (flag === "Unchanged") { same.push('<li class="sk-cmp sk-cmp--same"><p class="sk-cmp-name">' + esc(b.name) + '</p><p class="sk-cmp-one"><span class="sk-cmp-flag">Unchanged</span> <span class="sk-cmp-dec">' + dec(b) + ".</span> " + (why(b) ? esc(why(b)) : '<span class="sk-cmp-none">No reason written.</span>') + "</p></li>"); return ""; }
        var path = [];
        if (a && b && a.decision !== b.decision) mid.forEach(function (d) { var m = (d.items || []).filter(function (x) { return x.id === id; })[0]; if (m && m.decision && m.decision !== a.decision && m.decision !== b.decision && path.indexOf(DEC[m.decision]) < 0) path.push(DEC[m.decision]); });
        return '<li class="sk-cmp"' + (flag === "Unchanged" ? "" : ' data-moved=""') + '><p class="sk-cmp-name">' + esc((b || a).name) + ' <span class="sk-cmp-flag">' + flag + "</span></p><div class=\"sk-cmp-cols\">" +
          '<div><p class="sk-k">First draft</p>' + (a ? '<p class="sk-cmp-dec">' + dec(a) + "</p>" + (why(a) ? '<p class="sk-cmp-why">' + esc(why(a)) + "</p>" : '<p class="sk-cmp-why sk-cmp-none">No reason written.</p>') : '<p class="sk-cmp-why sk-cmp-none">Not on the shelf yet.</p>') + "</div>" +
          '<div><p class="sk-k">Now</p>' + (b ? '<p class="sk-cmp-dec">' + dec(b) + "</p>" + (why(b) ? '<p class="sk-cmp-why">' + esc(why(b)) + "</p>" : '<p class="sk-cmp-why sk-cmp-none">No reason written.</p>') + (path.length ? '<p class="sk-cmp-why sk-cmp-none">In between: ' + esc(path.join(", then ")) + ".</p>" : "") : '<p class="sk-cmp-why sk-cmp-none">Removed.</p>') + "</div></div></li>";
      });
      var parts = [];
      if (n.changed) parts.push(numWord(n.changed) + (n.changed === 1 ? " decision changed" : " decisions changed"));
      if (n.reworded) parts.push(numWord(n.reworded) + (n.reworded === 1 ? " kept its decision and got a new reason" : " kept their decisions and got new reasons"));
      if (n.added) parts.push(numWord(n.added) + (n.added === 1 ? " product was added" : " products were added"));
      if (n.gone) parts.push(numWord(n.gone) + (n.gone === 1 ? " was removed" : " were removed"));
      if (n.same) parts.push(numWord(n.same) + (n.same === 1 ? " stayed as it was" : " stayed as they were"));
      var when = first.at && longDate(first.at) !== "Invalid Date" ? longDate(first.at) : "";
      html += '<p class="sk-cmp-sum">' + (n.changed + n.reworded + n.added + n.gone === 0 ? "Nothing has changed since your first draft" + (when ? " of " + esc(when) : "") + ". That is an answer too. If a lesson changes your mind about one product, the change will show here with your reason." : "Since your first draft" + (when ? " of " + esc(when) : "") + ": " + esc(listed(parts)) + ".") + "</p>";
      html += '<ol class="sk-cmp-list" role="list">' + rows.join("") + same.join("") + '</ol><p class="sk-acts"><a class="sk-link" href="' + esc(href("shelf")) + '">Change something on the shelf</a></p>';
      box.innerHTML = html;
    }
    function explain() {
      var s = shelfRead(), w = workGet(), ex = isObj(w.explain) ? w.explain : {}, box = live("explain");
      box.innerHTML = '<div class="sk-form">' + (s.items.length ? '<div class="sk-field"><label for="' + key + '-exi">The product</label><select class="sk-select" id="' + key + '-exi" data-ex="item">' + options(s.items.map(function (it) { return [it.id, it.name + (it.decision ? " (" + DEC[it.decision].toLowerCase() + ")" : "")]; }), ex.item || "", "Choose one") + "</select></div>" : "") +
        '<div class="sk-field"><label for="' + key + '-ext">' + (s.items.length ? "Why, in your own words" : "One choice about a product you use, and why") + '</label><textarea id="' + key + '-ext" rows="4" data-ex="text" maxlength="1200"></textarea></div></div><p class="sk-status" role="status" data-sk-status></p>';
      $('[data-ex="text"]', box).value = ex.text || "";
    }
    function routine() {
      var s = shelfRead(), v = routineView(s, routineRead()), r = routineRead(), box = live("routine");
      if (!v.am.length && !v.pm.length) { box.innerHTML = '<div class="sk-empty"><p>No routine is saved yet. It is built from what stays on your shelf.</p><p class="sk-acts"><a class="sk-btn" href="' + esc(href("routine")) + '">Build my routine</a></p></div>'; return; }
      var col = function (name, ids) { return '<div class="sk-card-col"><h3>' + name + '</h3><ol class="sk-card-steps" role="list">' + (ids.length ? ids.map(function (id, i) { return '<li><span class="sk-card-n">' + ("0" + (i + 1)).slice(-2) + '</span><span class="sk-card-x">' + esc(v.by[id].name) + "</span></li>"; }).join("") : '<li><span class="sk-card-n">01</span><span class="sk-card-x sk-cmp-none">Nothing yet</span></li>') + "</ol></div>"; };
      box.innerHTML = '<div class="sk-card-cols sk-fin-routine" style="--sk-card-rows:' + Math.max(v.am.length, v.pm.length, 1) + '">' + col("Morning", v.am) + col("Evening", v.pm) + "</div>" + (r.note.trim() ? '<p class="sk-card-note"><span class="sk-k">Directions I copied</span> ' + esc(r.note) + "</p>" : "") + '<p class="sk-acts"><a class="sk-link" href="' + esc(href("routine")) + '">Change or print my routine</a></p>';
    }
    function question() {
      var q = questionRead(), box = live("question");
      box.innerHTML = '<div class="sk-form"><div class="sk-field"><label for="' + key + '-qt">One question I want to ask</label><textarea class="sk-area--2" rows="2" id="' + key + '-qt" data-q="text" maxlength="300" autocomplete="off"></textarea></div><div class="sk-field"><label for="' + key + '-qw">Who can answer it</label><select class="sk-select" id="' + key + '-qw" data-q="who">' + options(WHOS, q.who, "Choose one") + '</select></div></div><p class="sk-status" role="status" data-sk-status></p>';
      $('[data-q="text"]', box).value = q.text;
    }
    function checkins() {
      var saved0 = store.get(["v2", "checkins"]), ci = isObj(saved0) ? saved0 : {}, w = workGet(), box = live("checkins"), nowD = new Date();
      box.innerHTML = '<ul class="sk-checks" role="list">' + Object.keys(F.checkins).map(function (k) {
        var def = F.checkins[k], at = ci[k] ? new Date(ci[k]) : null, ok = at && !isNaN(at.getTime()), due = ok && at.getTime() <= nowD.getTime(), ans = isObj(w[k]) ? w[k] : {};
        return '<li data-check="' + k + '"><h3 class="sk-check-h">' + esc(def.h) + '</h3><p class="sk-check-q">' + esc(def.q) + "</p>" + (def.pilot ? '<p class="sk-check-q sk-check-q2">' + esc(def.pilot) + "</p>" : "") +
          (ok ? '<p class="sk-check-when">' + (due ? "This check-in has come due. It was set for " : "Set for ") + esc(longDate(at.toISOString())) + ".</p>" : "") +
          (due ? '<div class="sk-form"><div class="sk-field"><label for="' + key + "-" + k + '-a">' + esc(def.q) + '</label><textarea id="' + key + "-" + k + '-a" rows="2" data-ans="a" maxlength="800"></textarea></div>' + (def.pilot ? '<div class="sk-field"><label for="' + key + "-" + k + '-b">' + esc(def.pilot) + '</label><textarea id="' + key + "-" + k + '-b" rows="2" data-ans="b" maxlength="800"></textarea></div>' : "") + "</div>" : "") +
          '<p class="sk-acts"><button type="button" class="sk-btn" data-ics="' + k + '">' + (ok ? "Download it again" : "Add a reminder in " + (def.days === 7 ? "a week" : def.days === 30 ? "a month" : numWord(def.days) + " days")) + "</button>" + (ok ? '<button type="button" class="sk-link" data-ics-off="' + k + '">Forget this check-in</button>' : "") + "</p></li>";
      }).join("") + '</ul><p class="sk-status" role="status" data-sk-status></p>';
      Object.keys(F.checkins).forEach(function (k) { var ans = isObj(w[k]) ? w[k] : {}; ["a", "b"].forEach(function (f) { var el = $('[data-check="' + k + '"] [data-ans="' + f + '"]', box); if (el) el.value = ans[f] || ""; }); });
    }
    function record() {
      var st = store.all(), box = live("record");
      box.innerHTML = '<div class="sk-form"><div class="sk-field"><label for="' + key + '-name">Name on the record <span class="sk-optional-k">optional</span></label><input type="text" id="' + key + '-name" data-name maxlength="80" autocomplete="name"></div></div><p class="sk-note" data-record-said></p><p class="sk-acts"><button type="button" class="sk-btn" data-print-record>Print the course record</button></p><p class="sk-status" role="status" data-sk-status></p>';
      $("[data-name]", box).value = typeof st.name === "string" ? st.name : "";
      $("[data-record-said]", box).textContent = doneSaid(progress());
    }
    function recordHtml() {
      var p = progress(), R = F.record, name = typeof p.st.name === "string" ? p.st.name.trim() : "";
      var mods = "";
      F.levels.forEach(function (l) { l.modules.forEach(function (m) {
        var got = m.lessons.filter(function (id) { return p.done[id]; }); if (!got.length) return;
        mods += '<div class="sk-rec-mod"><h4>' + esc(l.tag) + ", " + esc(m.name) + (m.optional ? ' <span class="sk-rec-opt">optional chapter, not counted</span>' : "") + '</h4><ul role="list">' + got.map(function (id) { var d = typeof p.done[id] === "string" ? longDate(p.done[id]) : ""; return "<li><span>" + esc(id.replace("-", ".")) + " " + esc((LES[id] || {}).t || id) + "</span><span>" + (d && d !== "Invalid Date" ? esc(d) : "") + "</span></li>"; }).join("") + "</ul></div>";
      }); });
      return paperTop(esc(R.title)) + '<h2 class="sk-paper-h">Course <em>record</em></h2><dl class="sk-rec-who"><div><dt>Name</dt><dd>' + (name ? esc(name) : "") + "</dd></div><div><dt>Date</dt><dd>" + esc(longDate(today())) + '</dd></div></dl><p class="sk-paper-intro">' + esc(R.line) + " " + esc(doneSaid(p)) + (p.doneOpt.length ? " " + cap(numWord(p.doneOpt.length)) + " more " + (p.doneOpt.length === 1 ? "is" : "are") + " from optional chapters." : "") + "</p>" +
        (mods || '<p class="sk-paper-intro">No lessons are marked done yet.</p>') + '<p class="sk-rec-by">' + esc(R.teacher) + ", " + esc(R.role.charAt(0).toLowerCase() + R.role.slice(1)) + ", teaches the course. This record was printed by the student.</p><p class=\"sk-paper-foot\">" + esc(R.foot) + "</p>";
    }
    function all() { open(); drafts(); explain(); routine(); question(); checkins(); record(); }
    function sig() { return JSON.stringify([store.get("done") || null, store.get("v2") || null, store.get("name") || null]); }
    var seen = sig(), typing = false;
    function mine(fn) { fn(); seen = sig(); open(); }
    page.addEventListener("input", function (e) {
      var t = e.target; if (!t.matches("[data-ex], [data-q], [data-ans], [data-name]") || t.tagName === "SELECT") return;
      typing = true; clearTimeout(timer);
      timer = setTimeout(function () { keep(t); }, 450);
    });
    function keep(t) {
      clearTimeout(timer); timer = null; typing = false;
      var stEl = $("[data-sk-status]", t.closest("[data-sk-live]"));
      mine(function () {
        if (t.matches("[data-ex]")) { var w = workGet(), ex = isObj(w.explain) ? w.explain : {}; ex[t.getAttribute("data-ex")] = t.value; ex.at = today(); workSet("explain", ex, { coalesce: "finish:explain" }); }
        else if (t.matches("[data-q]")) { var q = questionRead(); q[t.getAttribute("data-q")] = t.value; store.set(["v2", "question"], q, { coalesce: "finish:q", origin: key }); }
        else if (t.matches("[data-ans]")) { var k = t.closest("[data-check]").getAttribute("data-check"), w2 = workGet(), a = isObj(w2[k]) ? w2[k] : {}; a[t.getAttribute("data-ans")] = t.value; a.at = today(); workSet(k, a, { coalesce: "finish:" + k }); }
        else if (t.matches("[data-name]")) { store.set("name", t.value.trim() ? t.value : undefined, { coalesce: "finish:name", origin: key }); }
      });
      saved(stEl);
    }
    page.addEventListener("change", function (e) { var t = e.target; if (t.matches("select[data-ex], select[data-q]")) keep(t); });
    page.addEventListener("focusout", function (e) {
      var t = e.target; if (!t.matches || !t.matches("[data-ex], [data-q], [data-ans], [data-name]")) return;
      if (timer) keep(t);
      // an explained choice closes the loop: keep the shelf as it stands as the final draft (quietly)
      if (t.matches('[data-ex="text"]') && t.value.trim() && shelfRead().items.length) { saveDraft("final", { silent: true, origin: key }); seen = sig(); }
    });
    page.addEventListener("click", function (e) {
      var b, t = e.target;
      if ((b = t.closest("[data-ics]"))) {
        var k = b.getAttribute("data-ics"), def = F.checkins[k], had = store.get(["v2", "checkins", k]), when = had && !isNaN(new Date(had).getTime()) ? new Date(had) : new Date(Date.now() + def.days * 86400000);
        when.setHours(9, 0, 0, 0);
        download("skin-school-" + (k === "d7" ? "after-a-week" : k === "d30" ? "after-a-month" : k) + ".ics", icsText(k, def, when), "text/calendar");
        mine(function () { store.set(["v2", "checkins", k], when.toISOString(), { origin: key }); });
        checkins(); say($('[data-sk-fin="checkins"] [data-sk-status]', page), "Downloaded. Open the file to add it to your own calendar. Nothing was sent anywhere."); focusOn($('[data-ics="' + k + '"]', page));
      } else if ((b = t.closest("[data-ics-off]"))) {
        var k2 = b.getAttribute("data-ics-off"); mine(function () { store.set(["v2", "checkins", k2], null, { origin: key }); }); checkins(); say($('[data-sk-fin="checkins"] [data-sk-status]', page), "Forgotten here. If you added it to a calendar, remove it there too."); focusOn($('[data-ics="' + k2 + '"]', page));
      } else if (t.closest("[data-print-record]")) {
        var rec = $("[data-sk-record]", page); if (timer) keep($("[data-name]", page));
        rec.innerHTML = recordHtml(); rec.hidden = false; doc.body.classList.add("sk-print-record"); window.print();
      }
    });
    window.addEventListener("afterprint", function () { doc.body.classList.remove("sk-print-record"); var rec = $("[data-sk-record]", page); if (rec) rec.hidden = true; });
    store.on(function (st, info) { var now = sig(); if (now === seen) return; seen = now; if (info.origin === key) { open(); return; } if (!typing) all(); });
    all();
  }

  /* ── the course home: where you are in words, one Continue row, every lesson's state as a word ── */
  function coursePage() {
    var page = $("[data-sk-home]"), H = DATA.home; if (!page || !H) return;
    var LES = DATA.lessons || {}, S = H.states;
    function place(id) { for (var i = 0; i < H.levels.length; i++) for (var j = 0; j < H.levels[i].modules.length; j++) if (H.levels[i].modules[j].lessons.indexOf(id) >= 0) return { level: H.levels[i], mod: H.levels[i].modules[j] }; return null; }
    function draw() {
      var p = progress(), tier = p.st.tier, guest = COURSE.paid ? !review && !(Pay && Pay.signedIn()) : !tier && !review, next = continueId();
      // a guest who has not started begins where the entry page sends them: the first free lesson, not a locked one
      if (guest && !p.started) { var fr = (COURSE.free || []).filter(function (id) { return (COURSE.ready || []).indexOf(id) >= 0; })[0]; if (fr) next = fr; }
      // where you are
      var where = $("[data-sk-where]", page), at = p.st.last && place(p.st.last);
      if (where) where.textContent = !p.started ? H.notStarted + " " + cap(numWord((COURSE.ready || []).length)) + ((COURSE.ready || []).length === 1 ? " lesson is" : " lessons are") + " ready today." : (at ? "You are in " + at.level.tag + ", " + at.level.name + ": " + at.mod.name + "." : doneSaid(p));
      var bar = $("[data-sk-progress]", page), n = p.doneCore.length, t = p.core.length;
      if (bar) { bar.setAttribute("aria-valuenow", String(n)); bar.setAttribute("aria-valuetext", n + " of " + t + " lessons done"); $("span", bar).style.width = (t ? Math.round((n / t) * 1000) / 10 : 0) + "%"; }
      var px = $("[data-sk-progress-x]", page);
      // the count itself is the sentence above the line ("Two of the thirty-three lessons that count are marked done"):
      // it is not said twice
      if (px) px.textContent = (p.waitCore.length ? cap(numWord(p.waitCore.length)) + " of the " + numWord(t) + (p.waitCore.length === 1 ? " is" : " are") + " not written yet. " : "") + "The optional chapters do not count.";
      // the one Continue row
      var row = $("[data-sk-continue-row]", page);
      if (row) {
        if (next) { var m = LES[next] || {}; row.setAttribute("href", lessonUrl(next)); $("[data-k]", row).textContent = p.started ? H.continueK : H.startK; $("[data-t]", row).textContent = m.t || next; $("[data-m]", row).textContent = m.ready ? m.f + " · " + m.m + " min" + (isDone(next) ? "" : "") : ""; row.removeAttribute("data-rest"); }
        else { row.setAttribute("href", href("finish")); $("[data-k]", row).textContent = "Next"; $("[data-t]", row).textContent = "The finish"; $("[data-m]", row).textContent = H.allDone; row.setAttribute("data-rest", ""); }
      }
      // every lesson's state, as a word
      $$("[data-sk-row]", page).forEach(function (a) {
        var id = a.getAttribute("data-sk-row"), m = LES[id] || {}, free = (COURSE.free || []).indexOf(id) >= 0;
        var word = p.done[id] ? S.done : !m.ready ? (a.hasAttribute("data-quiet") ? "" : S.wait) : free && guest ? S.free : guest && !access(id) ? S.full : S.todo;
        var el = $("[data-sk-state]", a); el.textContent = word; a.setAttribute("data-state", p.done[id] ? "done" : !m.ready ? "wait" : "todo");
        if (id === p.st.last && !p.done[id]) { a.setAttribute("aria-current", "true"); el.textContent = S.last; } else a.removeAttribute("aria-current");
        // "Not started" on every row is noise: it is still read out, but only the rows that differ show a word
        el.classList.toggle("sk-vh", el.textContent === S.todo);
      });
      // your own work
      var s = shelfRead(), v = routineView(s, routineRead()), set = function (k, text) { var el = $('[data-sk-tool="' + k + '"]', page); if (el) el.textContent = text; };
      set("shelf", s.items.length ? (s.mode === "sample" ? "The sample shelf. " : "") + countsText(s.items) : "Nothing sorted yet.");
      set("routine", routineSaid(v));
      var first = draftOf(s, "first"); set("finish", first ? "Your first draft is kept." : "");
      var g = $("[data-sk-guest]", page); if (g) g.hidden = !guest;
      // the ring, and each level's own bar (the optional chapters never count)
      var dn = $("[data-sk-dash-n]", page); if (dn) { dn.textContent = String(n); dn.parentNode.hidden = !n; }
      var dr = $("[data-sk-dash-ring]", page); if (dr) dr.hidden = !n;   // nothing done yet: words only, no empty ring
      if (dr) { var arc = $("[data-sk-ring-arc]", dr); if (arc) arc.setAttribute("stroke-dasharray", (t ? Math.round((n / t) * 1000) / 10 : 0) + " 100"); dr.setAttribute("role", "img"); dr.setAttribute("aria-label", n + " of " + t + " lessons done"); }
      $$("[data-sk-lv]", page).forEach(function (lv) {
        var ids = $$("[data-sk-row]", lv).map(function (a) { return a.getAttribute("data-sk-row"); }).filter(function (id) { return (COURSE.optional || []).indexOf(id) < 0; });
        var k = ids.filter(function (id) { return p.done[id]; }).length, bar = $("[data-sk-lv-bar]", lv), pn = $("[data-sk-lv-n]", lv);
        if (bar) bar.style.width = (ids.length ? Math.round((k / ids.length) * 1000) / 10 : 0) + "%";
        if (pn) pn.textContent = k === ids.length && k ? "All " + k + " done" : k + " of " + ids.length + " done";
        lv.setAttribute("data-state", k === ids.length && k ? "done" : k ? "started" : "");
      });
    }
    // open the level the student is in (or the one an address points into); print shows every level open
    function openFor(id) { var el = id && doc.getElementById(id); var lv = el && (el.matches("[data-sk-lv]") ? el : el.closest("[data-sk-lv]")); if (lv) lv.open = true; return el; }
    (function () {
      var hash = location.hash.slice(1), target = hash && openFor(hash);
      if (target) { (window.requestAnimationFrame || setTimeout)(function () { target.scrollIntoView({ block: "start" }); }); }
      var at = continueId() || store.get("last") || (COURSE.order || [])[0], row = at && $('[data-sk-row="' + at + '"]', page);
      var lv = row && row.closest("[data-sk-lv]"); if (lv) lv.open = true;
      window.addEventListener("hashchange", function () { var el = openFor(location.hash.slice(1)); if (el) el.scrollIntoView({ block: "start" }); });
      var shut = [];
      window.addEventListener("beforeprint", function () { shut = $$("[data-sk-lv]:not([open])", page); shut.forEach(function (d) { d.open = true; }); });
      window.addEventListener("afterprint", function () { shut.forEach(function (d) { d.open = false; }); shut = []; });
    })();
    // "Someone else using this device?" lives in the footer's "Your saved work", on every page
    // the Friday class: a proposal is shown to a reviewer only
    var fr = $("[data-sk-friday]", page), R = DATA.review && DATA.review.friday;
    if (fr && R && review) {
      fr.hidden = false;
      fr.innerHTML = '<p class="sk-k sk-sec-k">' + esc(R.k) + '</p><h2 class="sk-sec-h">A ' + esc(String(R.minutes)) + '-minute group class, proposed</h2><p class="sk-proposed"><strong>' + esc(R.note) + "</strong> " + (R.date ? "" : "No date is set.") + '</p>' + (R.when ? '<p class="sk-sec-p">' + esc(R.when) + (R.capacity ? " Up to " + esc(String(R.capacity)) + " students." : "") + "</p>" : "") + '<ol class="sk-agenda" role="list">' + R.agenda.map(function (a) { return '<li><span class="sk-agenda-m">' + esc(String(a.minutes)) + " min</span><span>" + esc(a.what) + "</span></li>"; }).join("") + '</ol><ul class="sk-ticks" role="list">' + R.rules.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" + (R.recap ? '<p class="sk-note">' + esc(R.recap) + "</p>" : "");
    }
    draw(); store.on(draw);
  }

  /* ── the entry page: one primary action, three ways in, the simulated unlock ── */
  function entryPage() {
    var page = $("[data-sk-entry]"), E = DATA.entry; if (!page || !E) return;
    var LES = DATA.lessons || {}, a = $("[data-sk-primary-a]", page), note = $("[data-sk-primary-note]", page);
    var guestHref = a ? a.getAttribute("href") : "", guestNote = note ? note.innerHTML : "";
    function draw() {
      var p = progress(), next = continueId();
      // a guest's button opens the free lesson (as built); a returning student's continues where they left off
      if (a && p.started && next) { a.setAttribute("href", lessonUrl(next)); a.textContent = E.returning + ": " + ((LES[next] || {}).t || next); if (note) note.textContent = E.returningNote; }
      else if (a && p.started) {
        // every lesson that is ready is done: the next step is the student's own work, as the course home says
        var rv = routineView(shelfRead(), routineRead()), noRoutine = !rv.am.length && !rv.pm.length;
        a.setAttribute("href", href(noRoutine ? "routine" : "finish")); a.textContent = E.returning + ": " + (noRoutine ? "My routine" : "The finish"); if (note) note.textContent = E.returningNote;
      }
      else if (a) { a.setAttribute("href", guestHref); a.textContent = E.primary; if (note) note.innerHTML = guestNote; }
      var box = $("[data-sk-unlockbox]", page);
      if (box && p.st.tier && !box.getAttribute("data-open")) { box.setAttribute("data-open", "1"); box.innerHTML = '<p class="sk-unlocked" tabindex="-1">' + esc(E.unlocked) + '</p><p><a class="sk-btn" href="' + esc(href("course")) + '">' + esc(E.unlockedGo) + "</a></p>"; }
    }
    draw(); store.on(draw);
  }
  // "Unlock the private preview (no payment)" outside a lesson (the lesson page has its own handler). Cosmetic: see the top of this section.
  function unlockAnywhere() {
    if (LESSON) return;
    doc.addEventListener("click", function (e) { var b = e.target.closest("[data-sk-unlock]"); if (!b) return; unlock(); var u = $(".sk-unlocked"); if (u) focusOn(u); });
  }

  /* ── what a lesson's { type: "shelf" } block and the pages use ── */
  var shelfApi = {
    /** The Shelf Edit inside a lesson: the student's own counts, one decision changed in place, a draft saved for the stage. */
    mount: function (el, live, def, ctx) {
      shelfTool(live, { stage: def.stage, href: def.href, work: function (st, stage) {
        if (!isObj(st.v2.work)) st.v2.work = {}; if (!isObj(st.v2.work[ctx.lessonId])) st.v2.work[ctx.lessonId] = {};
        st.v2.work[ctx.lessonId][ctx.id] = { draft: stage || "first", at: today() };
      } });
    },
    /** render(el, { stage, prompt, full }) draws the tool anywhere. */
    render: function (el, o) { return shelfTool(el, o || {}); },
    saveDraft: saveDraft, read: shelfRead, counts: countsText, use: useShelf, write: shelfWrite
  };
  function aroundPages() {
    var tool = $("[data-sk-shelftool]"); if (tool) shelfTool(tool, { full: true });
    var rt = $("[data-sk-routine]"); if (rt) routineTool(rt);
    finishPage(); coursePage(); entryPage(); unlockAnywhere();
  }


  /* ── real enrollment (a protected build: COURSE.paid) ──
   * The same payment setup as the shop: functions/course opens a Stripe Checkout Session, js/pay-embed.js shows it
   * inside the page when the publishable key is set (else Stripe's own page), functions/stripe-webhook records the
   * enrollment. Sign-in is the site's own (Supabase's emailed link, kept under "lumevina_auth" like My Lumevina), so
   * signing in on either signs in on both. A paid lesson's text comes from functions/course only for a signed-in,
   * enrolled student; this page never had it. */
  var Pay = (function () {
    if (!COURSE.paid) return null;
    var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
    var BASE = /^https:\/\//.test(SHOP.supabase || "") && SHOP.key ? SHOP.supabase.replace(/\/$/, "") : "";
    var P = COPY.pay || {}, AUTH_KEY = "lumevina_auth";
    var auth = null;
    try { auth = JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); } catch (e) { auth = null; }
    function keep(a) { auth = a; try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) { /* private mode */ } }
    function tokens(j) { return { access: j.access_token, refresh: j.refresh_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000 }; }
    function call(url, body, token) {
      var headers = { apikey: SHOP.key, "Content-Type": "application/json", Authorization: "Bearer " + (token || SHOP.key) };
      return fetch(url, { method: body ? "POST" : "GET", headers: headers, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; });
      });
    }
    // the emailed link lands here: #access_token=…&refresh_token=…&expires_in=…
    if (/access_token=/.test(location.hash)) {
      var q = {};
      location.hash.slice(1).split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
      if (q.access_token) keep(tokens(q));
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* old browser */ }
    }
    function token() {
      if (!auth || !auth.access) return Promise.resolve(null);
      if (auth.expiresAt - Date.now() > 60000) return Promise.resolve(auth.access);
      if (!auth.refresh || !BASE) return Promise.resolve(null);
      return call(BASE + "/auth/v1/token?grant_type=refresh_token", { refresh_token: auth.refresh }).then(function (j) {
        if (j.access_token) { keep(tokens(j)); return auth.access; }
        if (j._status >= 400 && j._status < 500) keep(null);
        return null;
      }, function () { return null; });
    }
    function course(body, withAuth) {
      if (!BASE) return Promise.reject(new Error("offline"));
      return (withAuth ? token() : Promise.resolve(null)).then(function (t) { return call(BASE + "/functions/v1/course", body, t); });
    }
    function who() { try { return JSON.parse(atob(auth.access.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""; } catch (e) { return ""; } }
    function fill(s, o) { return String(s || "").replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
    function money(c) { return "$" + (c / 100).toFixed(c % 100 ? 2 : 0); }

    /* a paid lesson: ask the server for its text, then the page carries on as if it had always been there */
    function loadLesson(id) {
      var slot = $("[data-sk-paid]");
      if (!slot || !auth) return Promise.resolve(false);
      slot.innerHTML = '<p class="sk-note" role="status">' + esc(P.loading) + "</p>";
      return course({ action: "lesson", id: id }, true).then(function (j) {
        if (j && j.html) {
          slot.outerHTML = j.html;
          var src = $("[data-sk-paid-sources]"); if (src) src.outerHTML = j.sources || "";
          for (var k in (j.blocks || {})) BLOCKS[k] = j.blocks[k];
          // the lesson's motion figure came with its text: it takes the title card's place at the top
          var paidHero = $("[data-sk-hero-paid]"), heroSlot = $("[data-sk-hero-slot]");
          if (paidHero) {
            if (heroSlot && heroSlot.parentNode) heroSlot.parentNode.replaceChild(paidHero, heroSlot);
            var mf = $(".sk-motion", paidHero);
            if (mf && window.SkinSchoolMotion && typeof window.SkinSchoolMotion.mount === "function") { try { window.SkinSchoolMotion.mount(mf); } catch (e) { if (window.console) console.error(e); } }
          }
          // the clip's transcript came with the paid text too: it goes under the player
          var clipTx = $("[data-sk-clip-tx-paid]"), clipSlot = $("[data-sk-clip-tx-slot]");
          if (clipTx && clipSlot && clipSlot.parentNode) clipSlot.parentNode.replaceChild(clipTx, clipSlot);
          paidOpen[id] = true;
          return true;
        }
        slot.innerHTML = "";
        if (j && j._status === 403) paidNote = fill(P.notEnrolled, { email: who() });
        if (j && j._status === 401) keep(null);
        return false;
      }, function () { slot.innerHTML = '<p class="sk-note" role="status">' + esc(P.failed) + "</p>"; return false; });
    }
    var paidNote = "";

    /* the enroll and sign-in boxes, wherever the page has [data-sk-paygate] */
    function gates() {
      var boxes = $$("[data-sk-paygate]");
      if (!boxes.length) return;
      var thanks = /[?&]enrolled=1\b/.test(location.search);
      var offerP = course({ action: "offer" }).catch(function () { return null; });
      boxes.forEach(function (box) {
        var signed = !!(auth && auth.access), email = signed ? who() : "";
        var html = '<div class="sk-pay">';
        if (thanks) html += '<p class="sk-pay-ok" role="status">' + esc(P.thanks) + "</p>";
        html += '<form class="sk-pay-enroll" data-pay-enroll novalidate><h3 class="sk-pay-h">' + esc(P.enrollHead) + '</h3><p class="sk-pay-price" data-pay-price></p>' +
          '<div class="sk-field"><label for="' + nextId("pn") + '">' + esc(P.name) + '</label><input class="sk-input" type="text" name="name" autocomplete="name" id="' + ("sk-pn-" + uid) + '"></div>' +
          '<div class="sk-field"><label for="' + nextId("pe") + '">' + esc(P.email) + '</label><input class="sk-input" type="email" name="email" autocomplete="email" id="' + ("sk-pe-" + uid) + '" value="' + esc(email) + '"></div>' +
          '<label class="sk-opt sk-pay-agree"><input type="checkbox" name="agree"> <span>' + esc(P.agree) + "</span></label>" +
          '<p><button class="sk-btn sk-btn--solid" type="submit">' + esc(P.enroll) + '</button></p><p class="sk-note" role="status" data-pay-said></p></form>';
        html += '<form class="sk-pay-signin" data-pay-signin novalidate><h3 class="sk-pay-h">' + esc(P.signinHead) + "</h3>" +
          (signed ? '<p class="sk-note">' + esc(fill(P.signedIn, { email: email })) + ' <button type="button" class="sk-link" data-pay-out>' + esc(P.signOut) + "</button></p>" +
            (paidNote ? '<p class="sk-note">' + esc(paidNote) + "</p>" : "")
          : '<div class="sk-field"><label for="' + nextId("ps") + '">' + esc(P.email) + '</label><input class="sk-input" type="email" name="email" autocomplete="email" id="' + ("sk-ps-" + uid) + '"></div>' +
            '<p><button class="sk-btn" type="submit">' + esc(P.signin) + '</button></p><p class="sk-note" role="status" data-pay-said></p>') + "</form></div>";
        box.innerHTML = html;
        offerP.then(function (o) {
          var pr = $("[data-pay-price]", box), f = $("[data-pay-enroll]", box);
          if (!o || o._status >= 400) { pr.textContent = P.offline; $("button", f).disabled = true; return; }
          if (!o.open) { pr.textContent = o.seats_left === 0 ? P.full : P.closed; $("button", f).disabled = true; return; }
          pr.textContent = fill(P.price, { price: money(o.price_cents), days: o.refund_days });
        });
      });
    }
    doc.addEventListener("submit", function (e) {
      var f = e.target;
      if (f.matches && f.matches("[data-pay-enroll]")) {
        e.preventDefault();
        var said = $("[data-pay-said]", f), name = f.name.value.trim(), email = f.email.value.trim();
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { said.textContent = P.badEmail; return; }
        if (!f.agree.checked) { said.textContent = P.mustAgree; return; }
        var btn = $("button[type=submit]", f); btn.disabled = true; said.textContent = P.paying;
        var embed = !!(window.LumevinaPay && window.LumevinaPay.on && window.LumevinaPay.on());
        course({ action: "enroll", name: name, email: email, agreed: true, returnUrl: location.origin + location.pathname, embedded: embed }, true).then(function (j) {
          btn.disabled = false;
          if (j.client_secret && embed) { said.textContent = ""; window.LumevinaPay.open(j.client_secret, { title: COURSE.name || "Skin School" }); return; }
          if (j.url) { location.href = j.url; return; }
          said.textContent = P[j.reason] || P.error;
        }, function () { btn.disabled = false; said.textContent = P.offline; });
      } else if (f.matches && f.matches("[data-pay-signin]")) {
        e.preventDefault();
        var s2 = $("[data-pay-said]", f), em = (f.email && f.email.value || "").trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { s2.textContent = P.badEmail; return; }
        if (!BASE) { s2.textContent = P.offline; return; }
        call(BASE + "/auth/v1/otp?redirect_to=" + encodeURIComponent(location.origin + location.pathname), { email: em, create_user: true })
          .then(function (j) { s2.textContent = j._status < 300 ? P.sent : P.error; }, function () { s2.textContent = P.offline; });
      }
    });
    doc.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("[data-pay-out]")) { keep(null); paidNote = ""; location.reload(); }
    });
    return { loadLesson: loadLesson, gates: gates, signedIn: function () { return !!auth; } };
  })();

  /* ── go ── */
  var SkinSchool = {
    store: store, data: DATA, course: COURSE, review: review,
    work: work, lessonUrl: lessonUrl, siteUrl: siteUrl, continueId: continueId, isDone: isDone, markDone: markDone, access: access, unlock: unlock,
    register: register, mount: mount, mountShelf: mountShelf, shelf: (window.SkinSchool && window.SkinSchool.shelf) || shelfApi,
    saved: saved, say: say, deviceControls: deviceControls, esc: esc, h: h, radios: radios
  };
  window.SkinSchool = SkinSchool;

  function start() {
    // a protected build: fetch a paid lesson's text before anything is drawn, then draw the enroll / sign-in boxes
    if (Pay && LESSON && !LESSON.fixture && (COURSE.free || []).indexOf(LESSON.id) < 0 && !start.loaded) {
      start.loaded = true;
      Pay.loadLesson(LESSON.id).then(start, start);
      return;
    }
    if (Pay) Pay.gates();
    lessonPage();
    playerRing(); store.on(playerRing);
    media();
    player();
    aroundPages();
    mount(doc);
    printing();
    deviceControls($("[data-sk-device]"));
    reviewPanel();
    if (!store.ok()) noStoreNotice();
  }
  // wait for the other deferred scripts (the Shelf Edit sets SkinSchool.shelf) before mounting
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
})();
