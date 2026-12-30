/* Loaded only when an address ends in ?show=<name>. Puts a page into a state that is hard to reach by hand, so that it can
   be looked at. Nothing here is stored, sent or sold.

     index.html?show=  written  long  signed  treatment  where  later  pay  declined  sent  sent-later  printed
                       offline  code-found  code-unknown  code-empty  code-tries  full  taken  booked
     gift.html?show=   card  signed  long  treatment  used  open  bought  bought-later  print  lost  none  server */
(function (root) {
  "use strict";

  const Marchbank = root.Marchbank, core = Marchbank.core;
  const name = new URLSearchParams(root.location.search).get("show");
  const wait = function (ms) { return new Promise(function (done) { setTimeout(done, ms); }); };

  /* A name written as a hand would, in three strokes, on the pad's own 0 to 1000. */
  const SIGN = (function () {
    const curve = function (points, n) {
      const out = [];
      for (let i = 0; i <= n; i += 1) {
        const at = i / n * (points.length - 1), k = Math.min(points.length - 2, Math.floor(at)), t = at - k;
        const p = [points[Math.max(0, k - 1)], points[k], points[k + 1], points[Math.min(points.length - 1, k + 2)]];
        out.push([0, 1].map(function (j) {
          const a = p[0][j], b = p[1][j], c = p[2][j], d = p[3][j];
          return Math.round(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t));
        }));
      }
      return out;
    };
    return [
      curve([[232, 250], [214, 470], [190, 760], [182, 850]], 16),
      curve([[150, 330], [215, 190], [330, 170], [352, 290], [300, 440], [215, 500]], 26),
      curve([[330, 660], [352, 520], [368, 500], [392, 515], [398, 560], [400, 640], [424, 690], [450, 610], [462, 530], [458, 640], [478, 690], [510, 610], [524, 520], [520, 610], [540, 680],
        [580, 620], [598, 520], [588, 700], [552, 900], [520, 930], [530, 820], [620, 650], [672, 540], [640, 530], [622, 620], [646, 690], [682, 620], [694, 530], [700, 650], [736, 680], [820, 610]], 96),
      curve([[458, 400], [462, 408]], 2)
    ];
  })();
  const WORDS = "Two hours with nobody asking you for anything. Happy birthday.";
  const LONG = "Thank you for every Tuesday, every school run, and the week in March when nothing went right and you came anyway. Take the long one. Leave your phone in the drawer by the door. I will do the dinner, and the dishes too.";
  const nana = { to: "Nana", from: "Priya", words: WORDS };

  function type(id, text) { const input = document.getElementById(id); input.value = text; input.dispatchEvent(new Event("input", { bubbles: true })); }
  function fill(more) { const one = Object.assign({}, nana, more); type("to", one.to); type("words", one.words); type("from", one.from); }
  const click = function (query) { const node = document.querySelector(query); if (node) node.click(); };
  function tomorrow(n) { return core.time.addDays(core.time.today(), n); }

  async function where(how) {
    fill(); click("#next"); await wait(500);
    if (how) click("input[name=how][value=" + how + "]");
    if (how === "later") type("send-day", tomorrow(2));
    if (how !== "print") type("their-email", "nana@example.com");
    type("your-email", "priya@example.com");
  }
  async function visit() {
    Marchbank.visiting.choose("massage-60");
    for (let i = 0; i < 60 && !document.querySelector(".time"); i += 1) await wait(100);
  }
  const index = {
    written: function () { fill(); },
    long: function () { fill({ to: "Bartholomew Featherstonehaugh", words: LONG }); },
    signed: function () { Marchbank.giving.gift.sign = SIGN; fill(); Marchbank.giving.repaint(); },
    treatment: function () { fill(); Marchbank.giving.give("both-120"); },
    where: function () { return where("now"); },
    later: function () { return where("later"); },
    pay: async function () { await where("now"); return Marchbank.startGift(Marchbank.giving.args(), Marchbank.giving.gift); },
    declined: async function () { await index.pay(); setTimeout(function () { Marchbank.giving.failed({ code: "payment_failed" }); }, 700); },
    sent: async function () { Marchbank.giving.gift.sign = SIGN; await where("now"); Marchbank.giving.sent({ own: "gift.html?show=bought" }); },
    "sent-later": async function () { await where("later"); Marchbank.giving.sent({ own: "gift.html?show=bought-later" }); },
    printed: async function () { await where("print"); Marchbank.giving.sent({ own: "gift.html?show=print" }); },
    offline: function () { Marchbank.offline(true); },
    "code-found": function () { Marchbank.visiting.useCode({ code: "K7RM-2QPD-XW4H-9TBC", balanceCents: 15000, service: null }); document.getElementById("use").scrollIntoView(); },
    "code-unknown": function () { Marchbank.visiting.codeProblem({ code: "gift_invalid" }); },
    "code-empty": function () { Marchbank.visiting.codeProblem({ code: "gift_empty" }); },
    "code-tries": function () { Marchbank.visiting.codeProblem({ code: "rate_limited" }); },
    full: async function () { await visit(); Marchbank.visiting.showFull(); },
    taken: async function () { await visit(); const t = document.querySelectorAll(".time"); t[2].click(); await wait(700); const s = Marchbank.visiting.visit.slot; Marchbank.visiting.taken({ code: "slot_taken", next: [{ start: s.start + 2700000, resourceId: s.resourceId }, { start: s.start + 5400000, resourceId: s.resourceId }] }); },
    booked: async function () { await visit(); document.querySelectorAll(".time")[2].click(); await wait(500); const v = Marchbank.visiting.visit; Marchbank.visiting.booked({ start: v.slot.start, end: v.slot.start + 3600000, resourceId: v.slot.resourceId, ref: "SAMPLE", quote: { dueNowCents: 2700, dueLaterCents: 10800 } }, { manage: "account.html#" }); }
  };

  const card = { to: "Nana", from: "Priya", message: WORDS, design: "trellis", balanceCents: 15000, service: null, shown: "K7RM-2QPD-XW4H-9TBC" };
  const G = Marchbank.gift;
  const gift = {
    card: function () { G.show(card); },
    signed: function () { G.show(Object.assign({}, card, { sign: SIGN })); },
    open: function () { G.show(Object.assign({}, card, { sign: SIGN, design: "leaf" })).open(); },
    long: function () { G.show(Object.assign({}, card, { to: "Bartholomew Featherstonehaugh", message: LONG, sign: SIGN, design: "ripple" })).open(); },
    treatment: function () { G.show(Object.assign({}, card, { service: "Massage, 60 minutes", balanceCents: null, design: "ticking" })); },
    used: function () { G.show(Object.assign({}, card, { balanceCents: 0 })); },
    bought: function () { G.bought(Object.assign({}, card, { cents: 15000, how: "sent", when: core.time.now(), shown: null })); },
    "bought-later": function () { G.bought(Object.assign({}, card, { cents: 15000, how: "later", when: core.time.toMs(tomorrow(2), 480), shown: null })); },
    print: function () { G.bought(Object.assign({}, card, { cents: 15000, how: "print", sign: SIGN })); },
    lost: function () { G.lost({ code: "gift_invalid" }); },
    none: function () { G.lost(null); },
    server: function () { G.lost({ code: "server" }); }
  };

  const list = G ? gift : index;
  if (Object.prototype.hasOwnProperty.call(list, name)) document.fonts.load("italic 19px Rosarivo").then(list[name]);
})(window);
