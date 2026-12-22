/* What both pages of the site share. It runs in the head, before anything is drawn, so that the first picture of the page
   is the finished one. Both drawings are set by the same number, the guard: 0 is skin, 4 leaves half an inch, and
   anything between works while the comb is being dragged.

     Guard.comb(g)              the comb as an SVG path, its teeth as long as that guard
     Guard.name(canvas, lines)  letters as cut hair -> { cut(g), measure() }
     Guard.first()              index.html, before the first frame: the name over the door, and the visit this device booked
     Guard.pressed()            the name of a cut that was pressed before app.js was there
     Guard.mine(core)           the visits this device booked -> { list(), keep(booking, token), drop(token) }
     Guard.ticket(visit)        one of them as a link to its page
     Guard.times(node)          keeps every "12:00 PM" and "December 23" inside node on one line, also in what is written there later

   The name is drawn solid first. Then tapered gaps are cleared between the strands, as a comb would part them. Each gap
   starts at a point, widens on its way down, and what stands between two gaps is a strand that thins to a tip. A higher
   guard starts the gaps lower and leaves longer hair. Every strand has its own fixed numbers, so nothing flickers. */
(function () {
  "use strict";

  const INK = "#111315";
  /* The outlines of the letters that are drawn: Bricolage Grotesque at its narrowest and heaviest, 1000 units to the em.
     Drawn from here and not from the font file, so the name does not wait for it. [width, outline] */
  const LETTERS = {
    "L":[332,"M20 0V-660H176V0ZM46 0V-130H327V0Z"],
    "O":[441,"M216 12Q161 12 122 -9Q84 -30 60 -72Q37 -115 26 -178Q16 -242 16 -327Q16 -446 36 -522Q55 -598 100 -635Q145 -672 219 -672Q275 -672 314 -652Q353 -631 378 -590Q402 -548 414 -484Q425 -419 425 -332Q425 -245 414 -180Q402 -116 377 -74Q352 -31 312 -10Q273 12 216 12ZM219 -106Q237 -106 248 -128Q259 -149 264 -197Q269 -245 269 -324Q269 -407 264 -458Q259 -508 248 -530Q237 -553 219 -553Q202 -553 192 -530Q181 -507 176 -456Q172 -406 172 -323Q172 -264 174 -222Q177 -181 182 -156Q187 -130 196 -118Q206 -106 219 -106Z"],
    "W":[665,"M96 0 4 -660H173L208 -135H214L248 -660H425L462 -135H467L502 -660H661L566 0H367L335 -528H332L297 0Z"],
    "G":[429,"M184 12Q117 12 81 -32Q45 -77 31 -154Q17 -230 17 -326Q17 -400 26 -463Q34 -526 56 -573Q79 -620 120 -646Q161 -672 226 -672Q285 -672 323 -652Q361 -631 380 -595Q400 -559 404 -513Q407 -467 397 -417L252 -401Q258 -447 256 -482Q255 -516 246 -536Q237 -556 219 -556Q199 -556 189 -530Q179 -505 176 -460Q172 -416 172 -357Q172 -285 176 -236Q179 -188 186 -160Q193 -131 203 -118Q213 -106 226 -106Q242 -106 253 -122Q264 -137 270 -165Q276 -193 278 -230H229V-337H413V-225V0H317L313 -191H304Q307 -139 300 -92Q292 -46 266 -17Q239 12 184 12Z"],
    "U":[427,"M213 12Q175 12 144 2Q113 -7 90 -26Q66 -44 50 -72Q35 -100 27 -137Q19 -174 19 -221V-660H173V-235Q173 -195 176 -170Q180 -145 189 -134Q198 -123 213 -123Q228 -123 237 -134Q246 -145 250 -170Q254 -195 254 -235V-660H408V-221Q408 -99 356 -44Q303 12 213 12Z"],
    "A":[441,"M2 0 112 -660H330L439 0H279L222 -543H214L163 0ZM102 -110V-210H333V-110Z"],
    "R":[429,"M20 0V-660H202Q236 -660 267 -652Q298 -645 324 -629Q349 -613 368 -590Q387 -567 398 -536Q408 -504 408 -464Q408 -431 400 -402Q392 -373 374 -350Q357 -328 331 -312Q305 -297 269 -291V-282Q322 -280 349 -260Q376 -240 387 -206Q398 -173 403 -129L420 0H260L251 -106Q248 -140 243 -168Q238 -195 224 -211Q211 -227 181 -228H174V0ZM174 -330H186Q220 -330 236 -356Q253 -382 253 -440Q253 -493 239 -515Q225 -537 194 -537H174Z"],
    "D":[430,"M87 0V-123H189Q211 -123 227 -139Q243 -155 252 -200Q261 -245 261 -330Q261 -396 256 -436Q251 -477 241 -499Q231 -521 217 -529Q203 -537 186 -537H87V-660H180Q253 -660 306 -622Q358 -583 386 -509Q415 -435 415 -329Q415 -242 400 -183Q384 -124 358 -88Q333 -51 304 -32Q274 -13 246 -6Q217 0 195 0ZM20 0V-660H174V0Z"],
    " ":[152,""],
    "$":[408,"M166 -642 140 -744H263L237 -642ZM140 87 166 -14H237L263 87ZM206 12Q150 12 109 -5Q68 -22 44 -53Q21 -84 16 -128Q10 -173 25 -228L165 -246Q159 -209 160 -175Q161 -141 172 -119Q183 -97 208 -97Q219 -97 228 -102Q236 -108 241 -120Q246 -132 246 -150Q246 -186 230 -212Q215 -237 191 -256Q167 -276 143 -293Q120 -308 98 -326Q75 -344 56 -367Q38 -390 26 -419Q15 -448 15 -486Q15 -535 36 -572Q58 -610 100 -631Q142 -652 202 -652Q269 -652 312 -626Q356 -599 374 -550Q392 -501 384 -434L247 -416Q250 -439 250 -461Q249 -483 244 -500Q238 -518 228 -528Q218 -538 202 -538Q191 -538 182 -532Q174 -527 170 -516Q165 -506 165 -492Q165 -468 177 -450Q189 -432 208 -418Q227 -404 248 -390Q277 -371 304 -350Q331 -330 352 -304Q373 -278 386 -244Q398 -210 398 -165Q398 -114 378 -74Q359 -34 317 -11Q275 12 206 12Z"],
    "0":[424,"M208 14Q153 14 116 -8Q78 -29 56 -72Q35 -114 26 -178Q16 -243 16 -329Q16 -448 34 -524Q52 -600 94 -636Q137 -673 211 -673Q285 -673 328 -636Q371 -600 390 -524Q408 -449 408 -332Q408 -245 398 -180Q387 -115 364 -72Q341 -29 302 -8Q264 14 208 14ZM211 -105Q226 -105 234 -116Q243 -128 247 -154Q251 -179 252 -220Q253 -262 253 -322Q253 -400 250 -452Q248 -503 240 -528Q231 -554 211 -554Q193 -554 184 -530Q176 -507 174 -454Q171 -401 171 -312Q171 -254 172 -214Q173 -175 177 -151Q181 -127 189 -116Q197 -105 211 -105Z"],
    "1":[244,"M67 0V-438H6V-577Q41 -577 60 -597Q80 -617 89 -660H224V0Z"],
    "2":[415,"M20 0V-156L165 -300Q186 -321 202 -343Q217 -365 227 -388Q237 -411 242 -434Q247 -456 247 -478Q247 -502 242 -518Q237 -534 228 -542Q219 -549 208 -549Q195 -549 184 -538Q174 -527 168 -508Q163 -488 164 -462Q165 -435 174 -403L19 -417Q5 -496 24 -554Q42 -611 90 -642Q137 -673 207 -673Q272 -673 315 -648Q358 -623 380 -580Q402 -537 402 -484Q402 -436 386 -394Q370 -353 346 -318Q322 -282 296 -254Q271 -227 251 -207L173 -131V-128H397V0Z"],
    "3":[400,"M193 14Q144 14 106 0Q69 -15 44 -44Q20 -73 12 -116Q3 -160 12 -218L153 -241Q149 -208 150 -182Q150 -156 156 -138Q161 -120 170 -111Q180 -102 193 -102Q204 -102 214 -109Q223 -116 229 -133Q235 -150 235 -179Q235 -226 220 -254Q204 -281 175 -297Q146 -313 105 -323V-363L207 -531V-534H24V-660H364V-541L258 -380V-375Q307 -354 336 -326Q365 -297 378 -261Q391 -225 391 -182Q391 -121 368 -77Q345 -33 301 -10Q257 14 193 14Z"],
    "4":[446,"M7 -119V-270Q35 -318 59 -372Q83 -427 101 -480Q119 -534 130 -580Q141 -627 144 -661H387V0H234V-544H230Q218 -489 202 -436Q185 -383 166 -335Q147 -287 126 -246V-240H442V-119Z"],
    "5":[422,"M207 14Q141 14 98 -10Q54 -33 34 -75Q13 -117 16 -175L162 -206Q161 -160 174 -130Q187 -101 208 -101Q230 -101 240 -133Q250 -165 250 -226Q250 -252 248 -274Q246 -295 242 -310Q238 -325 232 -333Q225 -341 215 -341Q207 -341 200 -336Q194 -331 189 -321Q184 -311 180 -298Q175 -285 171 -268H16L29 -660H388V-533H161L154 -314H160Q172 -386 194 -420Q217 -454 263 -454Q311 -454 344 -422Q376 -391 392 -338Q409 -285 409 -218Q409 -140 386 -88Q364 -37 319 -12Q274 14 207 14Z"],
    "6":[443,"M233 14Q124 14 70 -71Q15 -156 15 -320Q15 -441 43 -519Q71 -597 122 -635Q172 -673 239 -673Q271 -673 304 -664Q336 -654 362 -629Q389 -604 402 -560Q415 -515 408 -445L259 -426Q266 -476 263 -504Q260 -531 251 -542Q242 -553 230 -553Q212 -553 200 -533Q189 -513 183 -482Q177 -450 174 -413Q172 -376 172 -341Q172 -319 172 -290Q173 -262 174 -247H180Q183 -284 191 -312Q199 -339 213 -357Q227 -375 246 -384Q266 -393 290 -393Q330 -393 362 -371Q394 -349 413 -308Q432 -266 432 -207Q432 -164 420 -124Q409 -85 385 -54Q361 -22 324 -4Q286 14 233 14ZM237 -103Q248 -103 255 -112Q262 -120 267 -134Q272 -148 274 -165Q276 -182 276 -198Q276 -225 272 -247Q267 -269 258 -282Q249 -295 237 -295Q226 -295 217 -282Q208 -270 204 -248Q199 -226 199 -197Q199 -178 202 -161Q204 -144 208 -131Q213 -118 220 -110Q227 -103 237 -103Z"],
    "7":[360,"M55 0Q55 -63 65 -132Q75 -200 95 -269Q115 -338 145 -404Q175 -470 214 -527V-534H5V-660H354V-537Q323 -495 298 -435Q273 -375 255 -304Q237 -232 228 -155Q218 -78 218 0Z"],
    "8":[427,"M211 12Q163 12 116 -6Q70 -23 40 -62Q10 -101 10 -164Q10 -211 27 -246Q44 -282 72 -304Q99 -326 132 -331V-338L209 -364L295 -338V-331Q326 -328 354 -307Q381 -286 399 -250Q417 -214 417 -165Q417 -102 386 -63Q355 -24 308 -6Q260 12 211 12ZM217 -107Q223 -107 230 -110Q236 -112 242 -120Q247 -128 250 -143Q254 -158 254 -183Q254 -215 248 -235Q243 -255 234 -264Q225 -273 213 -273Q201 -273 192 -264Q183 -255 178 -236Q173 -217 173 -186Q173 -164 176 -149Q179 -134 184 -124Q190 -115 198 -111Q207 -107 217 -107ZM213 -387Q222 -387 229 -396Q236 -405 240 -423Q243 -441 243 -469Q243 -491 240 -507Q238 -523 234 -533Q230 -543 224 -548Q218 -553 211 -553Q201 -553 194 -544Q188 -535 184 -517Q181 -499 181 -470Q181 -442 186 -424Q190 -405 197 -396Q204 -387 213 -387ZM209 -293 132 -329V-338Q95 -349 72 -369Q48 -389 37 -419Q26 -449 26 -491Q26 -562 54 -602Q82 -641 125 -657Q168 -673 213 -673Q270 -673 312 -653Q353 -633 376 -593Q399 -553 399 -492Q399 -433 376 -394Q352 -355 295 -338V-329Z"],
    "9":[434,"M206 14Q154 14 118 -2Q81 -17 58 -46Q36 -75 28 -118Q20 -160 26 -214L174 -233Q171 -201 172 -177Q173 -153 178 -138Q183 -122 192 -114Q201 -106 213 -106Q228 -106 238 -117Q248 -128 254 -149Q260 -170 263 -200Q266 -230 266 -267Q266 -286 266 -306Q265 -326 264 -348Q263 -370 261 -396H255Q252 -363 244 -339Q236 -315 222 -298Q208 -282 190 -274Q172 -266 150 -266Q113 -266 81 -288Q49 -310 30 -352Q11 -394 11 -453Q11 -495 22 -534Q34 -574 58 -605Q81 -636 118 -654Q155 -673 207 -673Q282 -673 328 -632Q375 -591 397 -512Q419 -432 419 -318Q419 -196 396 -123Q372 -50 324 -18Q277 14 206 14ZM207 -365Q218 -365 226 -378Q235 -390 240 -412Q245 -434 245 -462Q245 -488 240 -510Q236 -531 228 -544Q220 -557 207 -557Q196 -557 188 -548Q181 -540 176 -526Q171 -512 169 -495Q167 -478 167 -462Q167 -436 172 -414Q177 -391 186 -378Q195 -365 207 -365Z"],
    ".":[170,"M85 13Q48 13 29 -10Q10 -32 10 -77Q10 -123 28 -146Q47 -168 85 -168Q123 -168 142 -146Q160 -123 160 -77Q160 13 85 13Z"],
    ",":[146,"M-24 121Q-6 76 2 39Q9 2 10 -30Q12 -63 12 -96H141Q141 -43 132 -2Q124 38 110 68Q96 98 81 121Z"]
  };
  const PAIRS = { LO: -18, OW: -20, UA: -18 };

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
    let size = 0, width = 0, height = 0, lines = [], word = null, lead = 0, sharp = 1;

    function measure() {
      const look = getComputedStyle(canvas.parentNode);
      size = parseFloat(look.fontSize);
      lead = parseFloat(look.lineHeight);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      lines = lead * 1.5 < height ? words : [words.join(" ")];
      sharp = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      word = new Path2D();
      const k = size / 1000;
      lines.forEach(function (line, row) {
        let x = 0;
        Array.from(line).forEach(function (sign, i) {
          const letter = LETTERS[sign];
          word.addPath(new Path2D(letter[1]), new DOMMatrix([k, 0, 0, k, x, row * lead + size * 0.72]));
          x += (letter[0] + (PAIRS[sign + line[i + 1]] || 0) - 30) * k;
        });
      });
    }

    function cut(g) {
      const cap = size * 0.7;
      const pitch = Math.max(2.5, size / 58);
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      pen.globalCompositeOperation = "source-over";
      pen.clearRect(0, 0, width, height);
      pen.fillStyle = INK;
      pen.fill(word);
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

  /* ---------- before the first frame ---------- */

  let lettering = null, early = null;

  /* A press on a cut before the page is listening is not lost: app.js opens it when it starts. */
  function note(event) { early = event.target.closest(".row") || early; }
  function pressed() {
    document.removeEventListener("click", note);
    return early ? early.querySelector(".what").textContent : "";
  }

  function first() {
    document.addEventListener("click", note);
    const box = document.querySelector("[data-name]"), canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    box.append(canvas);
    box.classList.add("cut");
    lettering = name(canvas, ["LOW", "GUARD"]);
    lettering.measure();
    lettering.cut(0);
    let kept = [];
    // The core has not started yet: this is where core.remember() writes for this shop.
    try { kept = JSON.parse(localStorage.getItem("core:low-guard:keep")).mine || []; } catch (err) { /* a first visit, or a browser that keeps nothing */ }
    next(kept);
  }

  /* The next visit of this device stands above everything else. A finished one goes when the shop has been asked. */
  function next(visits) {
    const one = visits.filter(function (each) { return each.end > Date.now() - 86400000; }).sort(function (a, b) { return a.start - b.start; })[0];
    const place = document.querySelector("[data-next]"), now = one ? JSON.stringify(one) : "";
    if (place.dataset.next === now) return;
    place.dataset.next = now;
    place.replaceChildren.apply(place, one ? [ticket(one)] : []);
  }

  /* ---------- the visits this device booked ---------- */

  function ticket(visit) {
    const when = new Intl.DateTimeFormat("en-US", { timeZone: visit.tz, weekday: "long", month: "short", day: "numeric" }).format(visit.start);
    const at = new Intl.DateTimeFormat("en-US", { timeZone: visit.tz, hour: "numeric", minute: "2-digit" }).format(visit.start).replace(/\s/, "\u00a0");
    const part = function (tag, look, words) {
      const node = document.createElement(tag);
      node.className = look;
      node.textContent = words;
      return node;
    };
    const link = part("a", "ticket g" + (visit.guard === null ? "0" : visit.guard), "");
    link.href = "account.html#m=" + visit.token;
    const number = part("span", "n", visit.guard === null ? "" : visit.guard);
    number.setAttribute("aria-hidden", "true");
    link.append(number, part("b", "", when.replace(/ (?=\d)/, "\u00a0") + ", " + at), " ", part("span", "", visit.what + (visit.who ? " with " + visit.who : "") + ". "), part("span", "ticket__do", "See or change it"));
    return link;
  }

  function mine(core) {
    const list = function () { return core.recall("mine") || []; };
    const without = function (token) { return list().filter(function (one) { return one.token !== token; }); };
    return {
      list: list,
      drop: function (token) { core.remember("mine", without(token)); },
      keep: function (booking, token) {
        const rest = without(token), id = ((booking.lines || [])[0] || {}).id;
        const service = core.shop.services.find(function (one) { return one.id === id; });
        if (service && token && !["pending", "cancelled", "expired", "no_show", "done"].includes(booking.status) && booking.end > core.time.now()) {
          rest.push({ token: token, start: booking.start, end: booking.end, tz: core.shop.tz, what: service.name, guard: service.guard, who: booking.resourceName || "" });
        }
        core.remember("mine", rest.slice(-4));
      }
    };
  }

  /* The other page is fetched when a finger goes down on a link to it, and is there when the finger lifts. */
  document.addEventListener("pointerdown", function (event) {
    const link = event.target.closest && event.target.closest("a[href^='account.html'], a[href^='index.html']");
    const page = link && link.getAttribute("href").split("#")[0];
    if (!page || location.pathname.endsWith("/" + page) || document.querySelector("link[rel=prefetch]")) return;
    (page === "account.html" ? [page, "visits.js", "../core/parts.js"] : [page, "app.js", "../core/kit/move.js"]).forEach(function (href) {
      const hint = document.createElement("link");
      hint.rel = "prefetch";
      hint.href = href;
      document.head.append(hint);
    });
  }, { passive: true });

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

  window.Guard = {
    comb: comb, name: name, first: first, pressed: pressed, next: next, mine: mine, ticket: ticket, times: times,
    lettering: function () { return lettering; }
  };
})();
