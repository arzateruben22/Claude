/* Where somebody starts from. Asked only when they want it, worked out here in the browser, and never sent anywhere. */
(function () {
  "use strict";
  var GEO = true, box = document.getElementById("from"); if (!box) return;
  var $ = function (s) { return box.querySelector(s); }, words = box.dataset, field = $("input"), list = $("ul"), say = $("[role=status]"), use = $(".from__use"), quiet = say.textContent, found = [], heard = [], now = null, late = 0, turn = 0, rad = Math.PI / 180, KEY = "citistaff-from";
  /* The middle of each branch's town. */
  var AT = {"orange":["Orange",33.7879,-117.8531],"whittier":["Whittier",33.9792,-118.0328],"commerce":["Commerce",34.0006,-118.1598],"corona":["Corona",33.8753,-117.5664],"west-covina":["West Covina",34.0686,-117.939],"lynwood":["Lynwood",33.9303,-118.2115],"dominguez":["Dominguez",33.8958,-118.2201],"pomona":["Pomona",34.0551,-117.75],"huntington-park":["Huntington Park",33.9817,-118.2251],"irwindale":["Irwindale",34.1069,-117.9353],"gardena":["Gardena",33.8883,-118.309],"ontario":["Ontario",34.0633,-117.6509],"fontana":["Fontana",34.0922,-117.435],"moreno-valley":["Moreno Valley",33.9806,-117.3755],"newark":["Newark",37.5297,-122.0402],"las-vegas":["Las Vegas",36.1716,-115.1391],"arlington":["Arlington",32.7357,-97.1081],"pasadena":["Pasadena",29.6911,-95.2091],"puyallup":["Puyallup",47.1854,-122.2929]};
  /* Towns with an opening and no branch of that name. */
  var TOO = { riverside: [33.9533, -117.3962] };
  if (!GEO || !navigator.geolocation) { use.hidden = true; $("label").textContent = words.only; }

  function miles(a, b) { var x = (a[1] - b[1]) * 69.17 * Math.cos((a[0] + b[0]) / 2 * rad), y = (a[0] - b[0]) * 69.05; return Math.sqrt(x * x + y * y); }
  /* About this many minutes by car: streets first, then the freeway. Far away it says the miles. */
  function far(m) { return m > 75 ? words.miles.replace("#", Math.round(m / 10) * 10) : words.min.replace("#", Math.max(5, Math.round(4 + m * 1.22))); }
  function branches(at) { return Object.keys(AT).map(function (k) { var m = miles(at, AT[k].slice(1)); return { id: k, name: AT[k][0], miles: m }; }).sort(function (a, b) { return a.miles - b.miles; }); }
  function place(name, state, at, zip) { return { name: name, state: state, zip: zip || "", at: [Math.round(at[0] * 100) / 100, Math.round(at[1] * 100) / 100], all: branches(at) }; }
  function label(p) { return p.state || !p.zip ? p.name || words.here : p.zip; }

  /* ---- the towns and ZIP codes, unpacked once */
  var towns = null, zips = null, asked = null;
  function un(s) { return [parseInt(s.slice(0, 4), 36) / 1000 + 18, parseInt(s.slice(4, 8), 36) / 1000 - 180]; }
  function open(P) {
    towns = P.towns.split(";").map(function (t) { var i = t.indexOf("|"); return { name: t.slice(0, i), state: t.slice(i + 1, i + 3), at: un(t.slice(i + 3)) }; });
    var n = 0; zips = Object.create(null); P.zips.split(";").forEach(function (z) { var i = z.indexOf(","); n += parseInt(z.slice(0, i), 36); zips[("0000" + n).slice(-5)] = { at: un(z.slice(i + 1)), town: parseInt(z.slice(i + 9), 36) }; });
  }
  function load(after) {
    if (towns) return after(); if (window.PLACES) { open(window.PLACES); return after(); } if (asked) { asked.push(after); return; } asked = [after];
    var s = document.createElement("script"); s.src = words.places;
    s.onload = function () { open(window.PLACES); var q = asked; asked = null; q.forEach(function (f) { f(); }); }; s.onerror = function () { asked = null; tell(words.broken); }; document.head.append(s);
  }
  function plain(s) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,]/g, " ").replace(/\s+/g, " ").trim(); }
  function search(text) {
    var q = plain(text), n = /^(\d{5})(?:-?\d{4})?$/.exec(q.replace(" ", "")), rest = window.PLACES.rest, i, z;
    if (n) {
      z = zips[n[1]]; if (z) return [place(towns[z.town].name, towns[z.town].state, z.at, n[1])];
      for (i = 0; i < rest.length; i += 11) if (rest.substr(i, 3) === n[1].slice(0, 3)) return [place("", "", un(rest.substr(i + 3, 8)), n[1])];
      return [];
    }
    if (/^\d/.test(q) || q.length < 2) return [];
    var m = /^(.*?)(?: (ca|calif|california|nv|nevada|tx|texas|wa|washington))?$/.exec(q), w = m[1] || q, st = m[2] && { ca: "CA", ne: "NV", nv: "NV", te: "TX", tx: "TX", wa: "WA" }[m[2].slice(0, 2)], out = [];
    towns.forEach(function (t) { if (st && t.state !== st) return; var k = plain(t.name), s = k === w ? 0 : k.indexOf(w) === 0 ? 1 : k.indexOf(" " + w) > -1 ? 2 : 9; if (s < 9) out.push([s + (t.state === "CA" ? 0 : .5), t]); });
    return out.map(function (x) { return [x[0], place(x[1].name, x[1].state, x[1].at)]; }).sort(function (a, b) { return a[0] - b[0] || a[1].all[0].miles - b[1].all[0].miles; }).slice(0, 4).map(function (x) { return x[1]; });
  }
  function here(at) { var best = null, d = 14; Object.keys(zips).forEach(function (k) { var m = miles(at, zips[k].at); if (m < d) { d = m; best = zips[k]; } }); var t = best && towns[best.town]; return place(t ? t.name : "", t ? t.state : "", at); }

  /* ---- the small window */
  function tell(t) { say.textContent = t || quiet; say.classList.toggle("is-loud", !!t); }
  function look() {
    var q = field.value.trim(), mine = ++turn; if (q.length < 2) { found = []; list.textContent = ""; return tell(); }
    load(function () {
      if (mine !== turn) return; found = search(q); list.textContent = "";
      found.forEach(function (p, i) { var li = document.createElement("li"), b = document.createElement("button"), s = document.createElement("small"); b.type = "button"; b.dataset.i = i; b.textContent = p.state ? p.name + ", " + p.state : "ZIP " + p.zip; s.textContent = words.branch.replace("#", p.all[0].name) + ", " + far(p.all[0].miles); b.append(s); li.append(b); list.append(li); });
      tell(!found.length && q.length > (/^\d/.test(q) ? 4 : 2) ? words.none : "");
    });
  }
  function rest() { clearTimeout(late); use.firstElementChild.disabled = false; use.firstElementChild.textContent = words.use; }
  function set(p) { now = p; window.__from = p; try { sessionStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* then only until the page closes */ } if (box.open) box.close(); heard.forEach(function (f) { f(p, true); }); }
  function share() {
    var b = use.firstElementChild, mine = {}, no = function (t) { if (late.mine !== mine) return; rest(); tell(t); field.focus(); }; b.textContent = words.looking; b.disabled = true; tell(); late = setTimeout(function () { no(words.slow); }, 14000); late = Object(late); late.mine = mine;
    navigator.geolocation.getCurrentPosition(function (g) { if (late.mine !== mine || !box.open) return; load(function () { rest(); set(here([g.coords.latitude, g.coords.longitude])); }); }, function (e) { no(e.code === 1 ? words.no : words.slow); }, { timeout: 12000, maximumAge: 6e5 });
  }
  field.addEventListener("input", look); box.addEventListener("close", function () { rest(); late = 0; field.value = ""; found = []; list.textContent = ""; tell(); });
  box.addEventListener("submit", function (e) { e.preventDefault(); if (found.length) set(found[0]); else look(); });
  box.addEventListener("click", function (e) { var b = e.target.closest("button"); if (e.target === box || (b && b.classList.contains("round"))) box.close(); else if (b && b.dataset.i) set(found[+b.dataset.i]); else if (b && b.parentNode === use) share(); });

  window.NEAR = {
    far: far, to: function (p, town) { var q = TOO[town] || (AT[town] || []).slice(1); return q.length ? miles(p.at, q) : null; },
    ask: function () { box.showModal(); if (use.hidden) field.focus(); load(function () {}); }, label: label,
    /* Runs now if the place is known already, and again every time it changes. */
    on: function (f) { heard.push(f); if (now) f(now, false); }
  };
  try { now = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { /* not allowed here */ } now = now || window.__from || null; if (now && !(now.at && now.all)) now = null;
})();
