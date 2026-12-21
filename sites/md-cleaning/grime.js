/* Procedural dirt for the wash effect: dust haze, road splatter, drips and
   water spots, drawn once per size, then wiped off by a squeegee edge.
   No images, no libraries. Same seed = same dirt every visit. */
window.Grime = (function () {
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  // Paint dirt into a fresh canvas of w×h (device pixels).
  function make(w, h, seed) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var g = c.getContext("2d"), r = rng(seed || 7), k = Math.max(w, h) / 1000;

    // film: dull brown haze, heavier low on the car
    var lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, "rgba(96,84,66,0.30)");
    lg.addColorStop(0.55, "rgba(92,76,56,0.42)");
    lg.addColorStop(1, "rgba(70,56,40,0.68)");
    g.fillStyle = lg; g.fillRect(0, 0, w, h);

    // dust: fine specks everywhere
    var n = Math.round(w * h / 260);
    for (var i = 0; i < n; i++) {
      var a = 0.08 + r() * 0.22, t = r();
      g.fillStyle = t < 0.7 ? "rgba(58,46,32," + a + ")" : "rgba(196,184,160," + a * 0.6 + ")";
      var s = (0.6 + r() * 1.6) * k;
      g.fillRect(r() * w, r() * h, s, s);
    }

    // road splatter: clusters thrown up from the wheels, lower half
    for (i = 0; i < 46; i++) {
      var cx = r() * w, cy = h * (0.52 + r() * 0.5), spread = (30 + r() * 90) * k;
      var blobs = 12 + Math.floor(r() * 26);
      for (var j = 0; j < blobs; j++) {
        var bx = cx + (r() - 0.5) * spread * 2, by = cy + (r() - 0.35) * spread;
        var br = (1.5 + r() * r() * 9) * k;
        var rg = g.createRadialGradient(bx, by, 0, bx, by, br);
        var al = 0.25 + r() * 0.5;
        rg.addColorStop(0, "rgba(62,48,32," + al + ")");
        rg.addColorStop(0.7, "rgba(70,55,38," + al * 0.6 + ")");
        rg.addColorStop(1, "rgba(70,55,38,0)");
        g.fillStyle = rg; g.beginPath(); g.arc(bx, by, br, 0, 6.2832); g.fill();
      }
    }

    // drips: thin streaks running down
    g.lineCap = "round";
    for (i = 0; i < 70; i++) {
      var x = r() * w, y0 = h * (0.15 + r() * 0.6), len = (20 + r() * 120) * k;
      var sg = g.createLinearGradient(x, y0, x, y0 + len);
      sg.addColorStop(0, "rgba(80,64,46,0)");
      sg.addColorStop(0.3, "rgba(80,64,46," + (0.15 + r() * 0.25) + ")");
      sg.addColorStop(1, "rgba(80,64,46,0)");
      g.strokeStyle = sg; g.lineWidth = (0.8 + r() * 2.2) * k;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (r() - 0.5) * 6 * k, y0 + len); g.stroke();
    }

    // dried water spots
    for (i = 0; i < 240; i++) {
      var sx = r() * w, sy = r() * h, sr = (1.5 + r() * 5) * k;
      g.strokeStyle = "rgba(224,214,196," + (0.08 + r() * 0.16) + ")";
      g.lineWidth = 0.8 * k;
      g.beginPath(); g.arc(sx, sy, sr, 0, 6.2832); g.stroke();
    }
    return c;
  }

  // Draw `dirt` onto ctx with everything left of the squeegee edge wiped.
  // p: 0 = all dirty, 1 = all clean.
  function wipe(ctx, dirt, p, foam) {
    var w = ctx.canvas.width, h = ctx.canvas.height, band = w * 0.08;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    if (p >= 1) return;
    ctx.drawImage(dirt, 0, 0);
    if (p <= 0) return;
    var edge = -band + p * (w + band * 2);
    function ex(y) { return edge + Math.sin(y / h * 7.0 + p * 9) * band * 0.25 + (y / h - 0.5) * band * 0.6; }
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (var y = 0; y <= h; y += h / 24) ctx.lineTo(ex(y), y);
    ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    if (foam === false) return;
    // squeegee blade: a bright thin line with a soft wet glow
    ctx.save();
    ctx.lineWidth = Math.max(1.5, w / 700);
    ctx.strokeStyle = "rgba(236,248,255,0.85)";
    ctx.shadowColor = "rgba(170,230,255,0.9)"; ctx.shadowBlur = w / 90;
    ctx.beginPath();
    for (y = 0; y <= h; y += h / 24) { if (y === 0) ctx.moveTo(ex(y), y); else ctx.lineTo(ex(y), y); }
    ctx.stroke();
    ctx.restore();
    // beads of water just behind the blade
    var r = rng(Math.floor(p * 400) + 3);
    for (var i = 0; i < 60; i++) {
      var by = r() * h, bx = ex(by) - r() * band * 0.9, br = (1 + r() * 3.5) * w / 1000;
      ctx.fillStyle = "rgba(230,246,255," + (0.25 + r() * 0.45) + ")";
      ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.2832); ctx.fill();
    }
  }

  return { make: make, wipe: wipe };
})();
