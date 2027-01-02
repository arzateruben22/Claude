/* The piece that docks. It is cut out in some seventy pictures along its way. Between two of them it is moved, turned and
   stretched from the one onto the other, so it goes along with the finger and never in steps. The pictures are in dockset.js,
   which comes when it is needed. */
(function () {
  "use strict";
  var UP = .72, asked = null;      // UP: the share of the way in which the piece comes in. After that the light goes through.
  function fetched(src) {
    return asked || (asked = window.DOCKSET ? Promise.resolve(window.DOCKSET) : new Promise(function (yes, no) { var s = document.createElement("script"); s.src = src; s.onload = function () { window.DOCKSET ? yes(window.DOCKSET) : no(); }; s.onerror = no; document.head.appendChild(s); }));
  }
  function opened(text) { var b = atob(text), i = b.length, a = new Uint8Array(i); while (i--) a[i] = b.charCodeAt(i); return createImageBitmap(new Blob([a], { type: "image/webp" })); }
  function back(m) { var d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }

  /** box: the element with the canvas in it. Gives back load() and to(0 far away .. 1 in its place and lit). */
  window.docked = function (box) {
    var canvas = box.querySelector("canvas"), g = canvas.getContext("2d"), set = null, plate = null, pics = [], busy = [], loads = 0, place = 0, at = 0, drawn = "", begun = null;
    function spot(p) { var a = set.n - 1, b = set.f.length - 1; return p < UP ? (1 - Math.pow(1 - p / UP, 1.3)) * a : a + (p - UP) / (1 - UP) * (b - a); }
    function pump() {      // the ones around the piece first
      for (var d = 0, n = set.f.length, c = Math.round(at); d < n && loads < 4; d++) [c + d, c - d].forEach(function (i) {
        if (i < 0 || i >= n || busy[i] || loads > 3) return; busy[i] = true; loads++;
        Promise.all(set.f[i].map(function (q) { return opened(q[4]); })).then(function (l) { pics[i] = l; set.f[i].forEach(function (q) { q[4] = ""; }); }, function () {}).then(function () { loads--; draw(); pump(); });
      });
    }
    function lay(i, part, alpha, m, t) {
      var q = set.f[i][part]; if (!q || !pics[i][part]) return; g.globalAlpha = alpha;
      if (m) g.setTransform(1 + t * (m[0] - 1), t * m[1], t * m[2], 1 + t * (m[3] - 1), t * m[4], t * m[5]); else g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(pics[i][part], q[0], q[1]);
    }
    function draw() {
      if (!plate) return; var n = set.f.length, i = Math.min(n - 1, Math.floor(at + 1e-6)), f = Math.max(0, at - i), d, m, key;
      if (!pics[i] || (f > .01 && !pics[i + 1])) { f = 0; for (d = 0; d < n; d++) { if (pics[i - d]) { i -= d; break; } if (pics[i + d]) { i += d; break; } } if (d === n) return; }
      key = i + f.toFixed(2); if (key === drawn) return; drawn = key; if (f <= .01) f = 0;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(plate, 0, 0); m = set.m[i];
      if (pics[i][1]) lay(i, 1, f && !set.f[i + 1][1] ? 1 - f : 1); if (f) lay(i + 1, 1, f);
      lay(i, 0, 1, m, f); if (f) lay(i + 1, 0, f, m && back(m), 1 - f);
      box.classList.add("has-film");
    }
    return {
      can: !!(g && window.createImageBitmap && window.Promise),
      load: function () { return begun || (begun = fetched(canvas.dataset.dock).then(function (s) { set = s; canvas.width = canvas.height = s.s; return opened(s.p); }).then(function (b) { plate = b; at = spot(place); pump(); })); },
      to: function (p) { place = p; if (plate) { at = spot(p); draw(); } }
    };
  };
})();
