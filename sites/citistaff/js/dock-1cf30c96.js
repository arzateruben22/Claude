/* The piece that docks. It is cut out in some eighty pictures along its way. Between two of them it is moved, turned and
   stretched from the one onto the other, so it goes along with the finger and never in steps. Every fourth picture comes
   first (dockset.js) and is enough to move. The ones between follow (dockset2.js). */
(function () {
  "use strict";
  var UP = .72, asked = {};      // UP: the share of the way in which the piece comes in. After that the light goes through.
  function fetched(src, name) {
    return asked[name] || (asked[name] = window[name] ? Promise.resolve(window[name]) : new Promise(function (yes, no) { var s = document.createElement("script"); s.src = src; s.onload = function () { window[name] ? yes(window[name]) : no(); }; s.onerror = no; document.head.appendChild(s); }));
  }
  /* A browser that can't unpack it in the background shows it the ordinary way. */
  function plain(text) { return new Promise(function (yes, no) { var i = new Image(); i.onload = function () { yes(i); }; i.onerror = no; i.src = "data:image/webp;base64," + text; }); }
  function opened(text) {
    if (!window.createImageBitmap) return plain(text); var b = atob(text), i = b.length, a = new Uint8Array(i); while (i--) a[i] = b.charCodeAt(i);
    return createImageBitmap(new Blob([a], { type: "image/webp" })).catch(function () { return plain(text); });
  }
  function back(m) { var d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
  function part(m, t) { return [1 + t * (m[0] - 1), t * m[1], t * m[2], 1 + t * (m[3] - 1), t * m[4], t * m[5]]; }
  function after(a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; }      // first b, then a

  /** box: the element with the canvas in it. Gives back load() and to(0 far away .. 1 in its place and lit). */
  window.docked = function (box) {
    var canvas = box.querySelector("canvas"), g = canvas.getContext("2d"), set = null, plate = null, pics = [], busy = [], loads = 0, place = 0, at = 0, drawn = "", begun = null, full = null;
    function spot(p) { var a = set.n - 1, b = set.f.length - 1; return p < UP ? (1 - Math.pow(1 - p / UP, 1.3)) * a : a + (p - UP) / (1 - UP) * (b - a); }
    function pump() {      // the ones around the piece first
      for (var d = 0, n = set.f.length, c = Math.round(at); d < n && loads < 4; d++) [c + d, c - d].forEach(function (i) {
        if (i < 0 || i >= n || busy[i] || !set.f[i] || loads > 3) return; busy[i] = true; loads++;
        Promise.all(set.f[i].map(function (q) { return opened(q[4]); })).then(function (l) { pics[i] = l; set.f[i].forEach(function (q) { q[4] = ""; }); drawn = ""; }, function () {}).then(function () { loads--; draw(); pump(); });
      });
    }
    /* how picture i has to lie to show the piece where it is at p */
    function way(i, p) {
      var t = [1, 0, 0, 1, 0, 0], k = i, top = set.m.length; if (p > i) for (; k < p && k < top; k++) t = after(part(set.m[k], Math.min(1, p - k)), t); else for (; k > p; k--) if (k <= top) t = after(part(back(set.m[k - 1]), Math.min(1, k - p)), t);
      return t;
    }
    function lay(i, w, alpha, m) { var q = set.f[i][w]; if (!q || !pics[i][w]) return; g.globalAlpha = alpha; if (m) g.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]); else g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(pics[i][w], q[0], q[1]); }
    function draw() {
      if (!plate) return; var n = set.f.length, a = Math.min(n - 1, Math.floor(at + 1e-6)), b = Math.min(n - 1, a + 1), f, key; while (a >= 0 && !pics[a]) a--; while (b < n && !pics[b]) b++;
      if (a < 0 && b >= n) return; if (a < 0) a = b; if (b >= n || b === a) b = a; f = b > a ? Math.min(1, Math.max(0, (at - a) / (b - a))) : 0; key = a + "," + b + "," + at.toFixed(2); if (key === drawn) return; drawn = key;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(plate, 0, 0); if (f < .004) f = 0;
      if (pics[a][1]) lay(a, 1, f && !pics[b][1] ? 1 - f : 1); if (f) lay(b, 1, f);
      lay(a, 0, 1, way(a, at)); if (f) lay(b, 0, f, way(b, at));
      box.classList.add("has-film");
    }
    return {
      can: !!(g && window.Promise),
      load: function () { return begun || (begun = fetched(canvas.dataset.dock, "DOCKSET").then(function (s) { set = { s: s.s, n: s.n, m: s.m, f: s.f.slice() }; canvas.width = canvas.height = s.s; return opened(s.p); }).then(function (b) { plate = b; at = spot(place); pump(); })); },
      more: function () { return full || (full = this.load().then(function () { return fetched(canvas.dataset.more, "DOCKMORE"); }).then(function (l) { l.forEach(function (f, i) { if (f && !set.f[i]) set.f[i] = f; }); pump(); })); },
      to: function (p) { place = p; if (plate) { at = spot(p); draw(); } }
    };
  };
})();
