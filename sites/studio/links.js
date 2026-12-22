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
  const find = (id) => styles.find((s) => s.id === id) || null;
  const pageOf = (style, kind) => style.pages.find((p) => p[0] === kind) || null;
  const KINDS = { site: "site", client: "client", owner: "owner", both: "both", app: "app", dashboard: "owner" };

  /* The page itself. Every page of one site opens at the same hour of the shop's day, so that what is booked on
     one is still ahead on the other. The shop's side of a demo opens signed in. */
  function open(style, kind, screen) {
    const page = pageOf(style, kind);
    if (!page) return null;
    const ask = [];
    if (kind === "owner") ask.push("demo=in");
    if (style.at) ask.push("demoTime=" + style.at);
    return page[1] + (ask.length ? "?" + ask.join("&") : "") + (kind === "owner" && screen ? "#/" + screen : "");
  }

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
    styles: styles, find: find, pageOf: pageOf, open: open, name: name, read: read,
    of: (trade) => styles.filter((s) => s.trade === trade),
    count: () => WORDS[styles.length] || String(styles.length)
  };
})(window);
