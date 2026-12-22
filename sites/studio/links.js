/* How an address of the viewer is read and made, and where each page of a site is. Both pages use it, and so do
   the scripts that build the showcase and take its pictures.

     #timetable          the website        #timetable-client    the client's page
     #timetable-owner    the shop's side    #timetable-both      the two next to each other
     #timetable-owner-gifts                 one screen of the shop's side
     #all                every site

   Letters, digits and hyphens only: anything else is lost when the page runs inside another one. */
(function (root) {
  "use strict";
  const STUDIO = root.STUDIO;
  const styles = STUDIO.styles.filter((s) => !s.off);
  const trades = STUDIO.trades.filter((t) => styles.some((s) => s.trade === t.id)); // a trade with nothing to show is not offered
  const find = (id) => styles.find((s) => s.id === id) || null;
  const pageOf = (style, kind) => style.pages.find((p) => p[0] === kind) || null;
  const KINDS = { site: "site", client: "client", owner: "owner", both: "both", app: "app", dashboard: "owner" };

  /* The page itself. Every page of one site opens at the same hour of the shop's day, so that what is booked on
     one is still ahead on the other. The shop's side of a demo opens signed in. With isTrying the card step asks what
     the bank should say, so that a declined card can be seen. */
  function open(style, kind, screen, isTrying) {
    const page = pageOf(style, kind);
    if (!page) return null;
    const ask = [];
    if (kind === "owner") ask.push("demo=in");
    if (style.at) ask.push("demoTime=" + style.at);
    if (isTrying && kind !== "owner") ask.push("outcomes");
    const first = screen && screen in ABOUT ? ABOUT[screen] : screen || page[3]; // page[3]: where this shop's side opens, when not on its first screen
    return page[1] + (ask.length ? "?" + ask.join("&") : "") + (kind === "owner" && first ? "#/" + first : "");
  }

  /* Screens about one visit, client or payment, and where to begin while it is not known which. What they show is
     different in every demo, so a link names the screen and the fitting one is looked up when it opens. */
  const ABOUT = { visit: null, checkout: null, refund: "payments", payment: "payments", client: "clients", order: null };
  function about(screen, tables, now) {
    const rows = (name) => (tables && tables[name]) || [];
    const last = (list) => list[list.length - 1];
    const byTime = (list) => list.slice().sort((a, b) => a.start_at - b.start_at);
    if (screen === "visit" || screen === "checkout") {
      const known = byTime(rows("bookings").filter((b) => b.contact && b.contact.name));
      const here = known.filter((b) => b.status === "arrived"), next = known.filter((b) => b.status === "confirmed" && b.start_at > now);
      return ((screen === "checkout" ? last(here) || next[0] : next[0]) || {}).id;
    }
    if (screen === "refund" || screen === "payment") {
      const paid = rows("payments").filter((p) => p.captured_cents > 0 && !p.refunded_cents && p.card_last4 && p.client_id).sort((a, b) => a.settled_at - b.settled_at);
      return (last(paid.filter((p) => p.booking_id)) || last(paid) || {}).id;
    }
    if (screen === "client") {
      const times = {};
      rows("bookings").forEach((b) => { if (b.client_id && b.status === "done") times[b.client_id] = (times[b.client_id] || 0) + 1; });
      return Object.keys(times).sort((a, b) => times[b] - times[a])[0];
    }
    return screen === "order" ? (rows("orders").find((o) => o.status === "received") || {}).id : null;
  }
  const isAbout = (screen) => !!screen && screen in ABOUT;

  const name = (id, kind, screen) => id + (kind && kind !== "site" ? "-" + kind : "") + (kind === "owner" && screen ? "-" + screen : "");

  /* -> { all: true } | { style, kind, screen } | { missing: true } */
  function read(hash) {
    let text;
    try { text = decodeURIComponent(String(hash || "").replace(/^#/, "")); } catch (err) { return { missing: true }; }
    if (!text) return { style: styles[0], kind: "site", screen: null, isDefault: true };
    if (text === "all") return { all: true };
    text = text.replace(/^\/+|\/+$/g, "").replace(/\//g, "-").toLowerCase();
    const ids = styles.map((s) => s.id).concat(Object.keys(STUDIO.moved)).sort((a, b) => b.length - a.length);
    const id = ids.find((one) => text === one || text.startsWith(one + "-"));
    if (!id || !/^[a-z0-9-]+$/.test(text)) return { missing: true };
    const style = find(STUDIO.moved[id] || id);
    if (!style) return { missing: true };
    const rest = text.slice(id.length + 1);
    if (!rest) return { style: style, kind: "site", screen: null };
    const found = /^([a-z]+)(?:-([a-z][a-z-]{0,39}))?$/.exec(rest);
    const kind = found && KINDS[found[1]];
    if (!kind || (found[2] && kind !== "owner")) return { missing: true };
    // A page this site does not have yet: its website is the nearest true answer.
    if (kind === "both" ? !pageOf(style, "owner") : !pageOf(style, kind)) return { style: style, kind: "site", screen: null };
    return { style: style, kind: kind, screen: found[2] || null };
  }

  const WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
    "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

  root.STUDIO_LINKS = {
    styles: styles, trades: trades, find: find, pageOf: pageOf, open: open, name: name, read: read, about: about, isAbout: isAbout,
    of: (trade) => styles.filter((s) => s.trade === trade),
    count: () => WORDS[styles.length] || String(styles.length)
  };
})(window);
