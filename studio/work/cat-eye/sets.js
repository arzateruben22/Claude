/* Her page: the sets she has had, drawn from what was booked and what the technician wrote down, and behind it what every link in an email opens.
   The bookings, the cards and the receipts are the shared core's own parts. This file draws the nails and says things the studio's way. */
(function (root) {
  "use strict";

  const S = root.SetOf, N = root.Nails, shop = root.SHOP, doc = document;
  const core = root.Core.init(shop);
  const $ = function (id) { return doc.getElementById(id); };
  const by = function (list, id) { return (list || []).find(function (one) { return one.id === id; }); };
  const make = function (tag, props, kids) { const n = Object.assign(doc.createElement(tag), props || {}); n.append.apply(n, [].concat(kids === undefined ? [] : kids).filter(Boolean)); return n; };
  const line = function (words, name) { return make("p", { className: name || "", textContent: words }); };
  const word = function (text, fn, label) { const b = make("button", { type: "button", className: "link", textContent: text }); if (label) b.setAttribute("aria-label", label); b.addEventListener("click", fn); return b; };
  const DAY = 86400000;
  const tone = core.recall("skin") || 4;
  doc.documentElement.dataset.tone = tone;
  const themes = N.TONES[tone - 1];
  doc.querySelector('meta[name="theme-color"]').content = themes;

  function home(next) { if (next) S.hand(next); root.location.href = "index.html"; }
  /* A drawing waits until it is near the screen: ten nails each, six sets and more. */
  const near = "IntersectionObserver" in root ? new IntersectionObserver(function (seen) { seen.forEach(function (one) { if (one.isIntersecting) { near.unobserve(one.target); one.target.paint(); } }); }, { rootMargin: "400px" }) : null;
  function drawn(set, sides, grownMm) {
    const c = make("canvas", { ariaHidden: "true" });
    c.paint = function () { N.draw(c, Object.assign({}, set, { color: set.color.name || set.color, grownMm: grownMm || 0 }), { ground: themes, sides: sides }); };
    if (near) near.observe(c); else root.requestAnimationFrame(c.paint);
    return c;
  }
  function words(set) {
    const length = by(shop.lengths, set.length), art = S.artWords(shop, set.nails);
    return S.colorWords(shop, set.color.name) + ", " + (set.length === "own" ? (set.service === "own-builder" ? "builder gel on your own nails" : "your own nails") : length ? length.name.toLowerCase() + " " + set.shape : set.shape) + (art ? ", " + (/^French/.test(art) ? art : art.charAt(0).toLowerCase() + art.slice(1)) : "") + ".";
  }

  // ---------------------------------------------------------------- the sets

  function title(sets, client) {
    const name = client.firstName || client.name.split(" ")[0], first = sets[sets.length - 1], now = core.time.parts(core.time.now());
    if (!sets.length) return "Hello, " + name + ".";
    if (sets.length === 1) return "Your first set, " + name + ".";
    const p = core.time.parts(first.start);
    return S.count(sets.length) + " sets since " + S.MONTHS[p.m - 1] + (p.y < now.y - 1 || (p.y < now.y && p.m <= now.m) ? " " + p.y : "") + ", " + name + ".";
  }
  /* Everything between "Coming up" and the receipts. visits: newest first. */
  function mine(all, visits, coming) {
    const box = make("div", { className: "sets" }), now = core.time.now(), on = S.onNow(shop, visits, now), sets = visits.filter(function (v) { return S.setOf(shop, v); });
    if (!sets.length) box.append(make("h2", { textContent: "No sets yet" }), line("After your first one it’s drawn here, with the color and the length, so you can have it again."), make("p", {}, make("a", { href: "index.html", textContent: "Make a set" })));
    if (on) box.append(onNow(on, now, (coming || []).some(function (v) { return S.setOf(shop, v); })));
    const rest = all.filter(function (v) { return v !== on; });
    if (rest.length) box.append(make("h2", { textContent: on ? "Before that" : sets.length ? "Your sets" : "Your visits" }), make("ul", { className: "history" }, rest.map(function (v) { return past(v, on); })));
    return box;
  }
  function onNow(v, now, isNext) {
    const set = S.setOf(shop, v), box = make("section", { className: "now" }), text = make("div"), mm = Math.round((now - v.start) / DAY * 0.1);
    box.append(make("h2", { textContent: "On you now" }));
    if (set.color) box.append(drawn(set, root.innerWidth >= 960 ? ["l", "r"] : ["l"], mm)); else text.append(line("We didn’t write the color down that day."));
    text.append(line((set.color ? words(set) + " " : "") + S.date(core, v.start) + ", with " + v.resourceName + "." + (mm >= 1 ? " About " + mm + " mm grown out." : ""), "set-words"));
    if (set.next) text.append(line("Next time: " + set.next));
    const fill = make("div", { className: "fill" }), broken = make("p", { className: "ways" });
    text.append(fill, broken);
    box.append(text);
    if (!isNext) offer(v, set, fill);
    const week = v.start + 7 * DAY, free = now < week, one = by(shop.services, "repair");
    broken.append(word("Broken nail? " + (free ? "Free until " + S.date(core, week) + "." : core.money(one.priceCents) + "."), function () { home({ service: free ? "first-week" : "repair" }); }));
    if (set.color) broken.append(again(v, v));
    return box;
  }
  /* The fill for it, at the first time the same person has: one press, and the front page opens on the booking. */
  async function offer(v, set, place) {
    const old = function () { place.replaceChildren(line(set.service === "fill" ? "This one was a fill already, so next time it comes off and you get a new one. Ours comes off free." : set.service === "own-gel" ? "Gel on your own nails comes off when it’s time for a new one. Ours comes off free." : "It’s past four weeks, so it comes off and you get a new one. Ours comes off free.")); };
    const lines = S.fillOf(shop, v, core.time.now());
    if (!lines || !set.color) return old();
    const got = await S.timesFor(core, lines.lines, v.resourceId), slot = got.first;
    if (!slot) { place.replaceChildren(line("No table is free for a fill in the next weeks. Call us and we’ll look: " + shop.phoneLabel + ".")); return; }
    if (!S.fillOf(shop, v, slot.start)) return old();
    const q = core.local.quote({ kind: "booking", lines: lines.lines, slot: slot }), b = make("button", { type: "button", className: "go" }, [make("b", { textContent: "Fill it " + S.dayWord(core, slot.start).replace(/,$/, "") + " " + S.clock(core, slot.start) }), make("span", { textContent: core.money(q.dueNowCents) + " now, with " + slot.resourceName })]);
    if (!slot.resourceName) b.lastChild.textContent = core.money(q.dueNowCents) + " now, with " + by(shop.resources, slot.resourceId).name;
    b.addEventListener("click", function () { S.keep(S.choiceOf(shop, v, "fill")); home({ slot: slot }); });
    place.replaceChildren(b, line(core.money(q.totalCents) + ", " + S.time(q.minutes)));
  }
  function again(v, on) {
    return word("Same again", async function (e) {
      const b = e.currentTarget;
      if (!v.sample && core.account.signedIn()) {     // the core knows what the studio has taken off its list since
        b.setAttribute("aria-disabled", "true");
        const answer = await core.account.again(v.id);
        b.removeAttribute("aria-disabled");
        if (!answer.ok) { b.after(line(answer.error.message, "trouble")); return; }
      }
      S.keep(S.choiceOf(shop, v, "again", on ? "ours" : "nothing", S.date(core, v.start) + " again:"));
      home();
    }, "Same again, " + S.date(core, v.start));
  }
  function past(v, on) {
    const set = S.setOf(shop, v), li = make("li"), gone = v.status === "cancelled" ? "Canceled." : v.status === "no_show" ? "Missed." : "";
    if (set && set.color && !gone) li.append(drawn(set, ["l", "r"]));
    li.append(make("h3", { textContent: S.date(core, v.start) }), line((set && set.color ? words(set) : set ? "We didn’t write the color down that day." : S.small(shop, v.lines)) + " " + (gone || v.resourceName + ", " + (v.quote.totalCents ? core.money(v.quote.totalCents) : "free") + "."), "set-words"));
    if (set && set.wrote && set.color && set.wrote.toLowerCase() !== set.color.name.toLowerCase()) li.append(line("Written down that day: " + set.wrote, "note"));
    const ways = make("p", { className: "ways" }), photos = (v.photos || []).filter(function (p) { return p.url; });
    if (set && set.color && !gone) ways.append(again(v, on));
    if (photos.length) {
      const b = word(v.resourceName + "’s photo", function () {
        const open = b.getAttribute("aria-expanded") !== "true";
        b.setAttribute("aria-expanded", open);
        li.querySelectorAll("img").forEach(function (i) { i.remove(); });
        if (open) photos.forEach(function (p) { li.append(make("img", { src: p.url, alt: p.caption || "The set on " + S.date(core, v.start), loading: "lazy" })); });
      });
      b.setAttribute("aria-expanded", "false");
      ways.append(b);
    }
    if (ways.childNodes.length) li.append(ways);
    return li;
  }

  // ---------------------------------------------------------------- the page

  const head = $("head"), sample = $("sample");
  function say(words) { head.textContent = words; head.hidden = !words; }
  function showSample() {
    sample.replaceChildren(); sample.hidden = core.mode !== "demo";
    if (core.mode !== "demo") { say(""); return; }
    const visits = S.sampleVisits(core);
    say(title(visits.filter(function (v) { return S.setOf(shop, v); }), shop.sampleClient));
    sample.append(make("p", { className: "sample" }, ["A sample client. ", make("a", { href: "#signin", textContent: "Sign in" }), " to see your own."]), mine(visits, visits));
  }
  function showMine(account) {
    const body = $("part").querySelector(".c-account__body"), coming = body.querySelector(".c-account__section--upcoming"), first = body.querySelector(".c-account__title"), had = doc.activeElement === first, visits = S.pastOf(core, account.past || []);
    sample.hidden = true; sample.replaceChildren();
    say(title(visits.filter(function (v) { return S.setOf(shop, v); }), account.client));
    first.remove();
    body.querySelectorAll(".c-account__section--past, .c-account__section--photos").forEach(function (one) { one.remove(); });
    const block = mine(account.past || [], visits, account.upcoming);
    if (visits.some(function (v) { return S.setOf(shop, v); })) block.prepend(line("Drawn from what we wrote down that day.", "note"));
    if (coming) { coming.after(block); if (coming.querySelector(".c-account__none") && visits.length) coming.remove(); } else body.prepend(block);
    body.querySelectorAll(".c-account__section--upcoming .c-account__item-what").forEach(function (one, i) { const v = account.upcoming[i]; if (v) one.textContent = said(v) + " With " + v.resourceName + "."; });
    if (had) head.focus();
  }

  /* What stands on top of the core's own part: the set of that booking, or the card as a nail. */
  function top(name, node) { const t = $("part").querySelector(".c-" + name + "__title"); if (t) t.after(node); }
  function card(design, amount) {
    const color = by(shop.gift.designs, design) || shop.gift.designs[0], c = make("canvas", { ariaHidden: "true", className: "on" }), box = make("div", { className: "card" }, [c, make("p", {}, [make("b", { textContent: amount }), " ", make("span", { textContent: shop.name })])]);
    box.dataset.ink = color.name === "Champagne" ? "dark" : "light";
    root.requestAnimationFrame(function () { if (c.isConnected) N.card(c, color.name, themes); });
    return box;
  }
  function said(visit) {
    const set = S.setOf(shop, visit);
    return set && set.color ? S.sentence(shop, S.choiceOf(shop, visit, set.service === "fill" ? "fill" : "again")) : S.small(shop, visit.lines);
  }
  const MANY = "Change how many";
  function onManage(booking) {
    const set = S.setOf(shop, booking), list = $("part").querySelector(".c-manage__lines");
    const box = make("div", {}, [set && set.color ? drawn(set, ["l"]) : null, line(said(booking), "set-words")]);
    if (list) list.replaceWith(box);
    const many = Array.from($("part").querySelectorAll(".c-manage__actions button")).find(function (b) { return b.textContent === MANY; });
    if (many && set) many.textContent = "Art on more or fewer nails";
  }
  function onGift() {
    const worth = $("part").querySelector(".c-gift__worth"), amount = ((worth || {}).textContent || "").match(/\$[\d,.]*\d/), foot = Array.from($("part").querySelectorAll(".c-gift__buttons")).pop();
    top("gift", card($("part").firstChild.dataset.design, amount ? amount[0] : "$0"));
    const code = ($("part").querySelector(".c-gift__code") || {}).textContent;
    if (!amount || !foot) return;
    const pick = make("a", { className: "c-gift__button c-gift__button--main", href: "index.html", textContent: "Pick a set" });
    pick.addEventListener("click", function () { try { root.sessionStorage.setItem("slow-magnet:code", JSON.stringify(code || "")); } catch (e) { /* private window: she types it */ } });
    foot.prepend(pick);
  }
  /* From the waiting list to the booking. The set is still known when she asked on this phone, else the form asks. */
  function onPick(slot, entry) {
    const kept = S.kept(shop), plain = entry.lines.map(function (l) { return { id: l.id, qty: l.qty || 1, options: (l.options || []).map(function (o) { return o.id || o; }), variants: Array.isArray(l.variants) ? Object.fromEntries(l.variants.map(function (x) { return [x.id, x.choice]; })) : l.variants || {} }; });
    const same = kept && JSON.stringify(tidy(S.linesOf(shop, kept).lines)) === JSON.stringify(tidy(plain));
    home(same ? { slot: slot } : { slot: slot, lines: plain });
  }
  const tidy = function (lines) { return lines.map(function (l) { return [l.id, l.qty || 1, (l.options || []).slice().sort(), Object.entries(l.variants || {}).sort()]; }); };

  /* A second link opened in the same tab: start the page over, so nothing of the first one stays. */
  root.addEventListener("hashchange", function () { if ((root.history.state || {}).corePart || /^#(p|m|w|o|g|c|in)=/.test(root.location.hash)) root.location.reload(); });

  const marked = /[#&]in=/.test(root.location.hash);      // before the core takes the link out of the address
  core.ready().then(async function () {
    const back = await core.pay.resume();                  // home from the bank, after a new card or a pay link
    const part = core.parts.fromLink($("part"), {
      level: 1, inner: { times: { short: true } },
      on: function (what, detail) {
        if (part && part.name !== "account") return;
        if (what === "signedout") showSample();
      },
      manage: { text: { change: MANY, title_confirmed: "Your booking", cancelled: "Canceled." }, on: function (what, detail) { if (what === "loaded") onManage(detail.booking); } },
      paylink: { text: { title: "Pay {shop}" } },
      gift: { on: function (what) { if (what === "loaded") onGift(); } },
      purchase: { on: function (what, detail) { const p = (detail || {}).purchase; if (what === "loaded" && p.kind === "gift") top("purchase", card((p.detail || {}).design, core.money((p.detail || {}).amountCents || p.quote.totalCents))); } },
      wait: { onPick: onPick, text: { asked: "You asked for {day}.", asked_until: "You asked for any day from {day} to {until}." }, on: function (what, detail) { const l = $("part").querySelector(".c-wait__lines"); if (what === "loaded" && l) l.before(line(S.small(shop, detail.wait.lines), "set-words")); } },
      account: { sample: false, level: core.mode === "demo" && !marked && !core.account.signedIn() ? 2 : 1, text: { title: core.mode === "demo" ? "See your own" : "My sets", signin: "Your sets, your bookings and your receipts. There’s no password.", upcoming: "Coming up", change: "Move or cancel" },
        on: function (what, detail) {
          if (what === "loaded" && detail.account) showMine(detail.account);
          if (what === "signedout") showSample();
        } }
    });
    const isAccount = part.name === "account";
    if (!isAccount) $("part").classList.add("link-page");
    if (isAccount && !core.account.signedIn() && !marked) showSample();
    $("part").firstChild.id = "signin";
    if (back) $("part").before(make("p", { className: "trouble", role: "status", textContent: back.ok ? back.message || "Your bank approved it." : back.error.message }));
    if (root.location.hash === "#signin") $("signin").scrollIntoView();
  });
})(window);
