/* What both pages of the site share. First the two drawings, both set by the same number, the guard: 0 is skin, 4 leaves half an inch, and
   anything between works while the comb is being dragged.

     Guard.comb(g)              the comb as an SVG path, its teeth as long as that guard
     Guard.name(canvas, text)   the shop's name as cut hair -> { cut(g), measure() }
     Guard.times(node)          keeps every "12:00 PM" and "December 23" inside node on one line, also in what is written there later

   The name is drawn solid first. Then tapered gaps are cleared between the strands, as a comb would part them. Each gap
   starts at a point, widens on its way down, and what stands between two gaps is a strand that thins to a tip. A higher
   guard starts the gaps lower and leaves longer hair. Every strand has its own fixed numbers, so nothing flickers. */
(function () {
  "use strict";

  const INK = "#111315";
  const FACE = "\"Bricolage Grotesque\"";

  /* A number from 0 to 1 that is always the same for the same strand. */
  function chance(i) {
    const x = Math.sin(i * 127.1 + 3.3) * 43758.5453;
    return x - Math.floor(x);
  }

  function comb(g) {
    const teeth = 6 + 4 * g;
    let path = "M1 1H77V11H1Z";
    for (let i = 0; i < 9; i += 1) path += "M" + (3 + i * 8.25) + " 11h6l-1.4 " + (teeth - 1.5) + "q-1.6 1.5-3.2 0z";
    return path;
  }

  function name(canvas, words) {
    const pen = canvas.getContext("2d");
    let size = 0, width = 0, height = 0, lines = [], letters = [], lead = 0, sharp = 1;

    /* Letter by letter, because not every browser can track text on a canvas. */
    function setLine(text, row) {
      let x = 0;
      const out = [];
      for (let i = 0; i < text.length; i += 1) {
        out.push({ sign: text[i], x: x, y: row * lead });
        const pair = i + 1 < text.length ? pen.measureText(text[i] + text[i + 1]).width - pen.measureText(text[i + 1]).width : pen.measureText(text[i]).width;
        x += pair - size * 0.03;
      }
      return out;
    }

    function measure() {
      const look = getComputedStyle(canvas.parentNode);
      size = parseFloat(look.getPropertyValue("--size-px")) || parseFloat(look.fontSize);
      lead = parseFloat(look.lineHeight);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      lines = lead * 1.5 < height ? words : [words.join(" ")];
      sharp = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      pen.font = "800 condensed " + size + "px " + FACE;
      letters = [].concat.apply([], lines.map(setLine));
    }

    function cut(g) {
      const cap = size * 0.7;
      const pitch = Math.max(2.5, size / 58);
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      pen.globalCompositeOperation = "source-over";
      pen.clearRect(0, 0, width, height);
      pen.font = "800 condensed " + size + "px " + FACE;
      pen.fillStyle = INK;
      letters.forEach(function (one) { pen.fillText(one.sign, one.x, one.y + cap + size * 0.02); });
      pen.globalCompositeOperation = "destination-out";
      pen.beginPath();
      lines.forEach(function (line, row) {
        const top = row * lead + size * 0.02;
        const foot = top + cap * 1.03;
        for (let i = -4; i * pitch < width + 4 * pitch; i += 1) {
          const own = i + 4 + row * 177;
          const from = top + cap * (0.1 + g * 0.15 + chance(own) * 0.24);
          if (from >= foot) continue;
          const x = i * pitch + (chance(own + 0.5) - 0.5) * pitch * 0.6;
          // Past this length the gap is wider than the strand beside it, so the strand has come to its tip.
          const run = cap * (0.62 + chance(own + 0.25) * 0.55);
          const wide = Math.min(1.7, (foot - from) / run) * pitch;
          // Hair does not hang straight: a slow sweep they all share, and a little of its own.
          const lean = (Math.sin(i * pitch / size * 2.2 + row) * 0.05 + (chance(own + 0.1) - 0.5) * 0.035) * size;
          const at = function (t) { return x + lean * t * t; };
          const down = foot - from, end = at(down / cap), half = wide / 2;
          pen.moveTo(x, from);
          pen.quadraticCurveTo(at(down / cap * 0.5) + half * 0.45, from + down * 0.5, end + half, foot);
          pen.lineTo(end - half, foot);
          pen.quadraticCurveTo(at(down / cap * 0.5) - half * 0.45, from + down * 0.5, x, from);
          // Whatever its length, a hair ends in a tip and never in a straight cut.
          const tip = Math.min(down, cap * (0.05 + chance(own + 0.6) * 0.13)), near = at((down - tip) / cap);
          pen.moveTo(near, foot - tip);
          pen.lineTo(end + pitch * 0.62, foot);
          pen.lineTo(end - pitch * 0.62, foot);
        }
      });
      pen.fill();
    }

    return { cut: cut, measure: measure };
  }

  /* A time is one word, and so is a date: their two halves never stand on two lines. */
  const TIME = /(\d(?= [AP]M\b)|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?= \d)) /g;

  function times(root) {
    const tie = function (node) {
      const words = node.data.replace(TIME, "$1\u00a0");
      if (words !== node.data) node.data = words;
    };
    const walk = function (node) {
      if (node.nodeType === Node.TEXT_NODE) return tie(node);
      const all = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (all.nextNode()) tie(all.currentNode);
    };
    walk(root);
    new MutationObserver(function (changes) {
      changes.forEach(function (one) {
        if (one.type === "characterData") tie(one.target);
        else one.addedNodes.forEach(walk);
      });
    }).observe(root, { childList: true, characterData: true, subtree: true });
  }

  window.Guard = { comb: comb, name: name, times: times };
})();
