/* What the board and the account page share: small helpers, the words for a day, and the wall of twelve lockers.

     const { make, put, show, days, wall } = window.Rounds */
(function (root) {
  "use strict";

  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const SVG = "http://www.w3.org/2000/svg";

  /* ---------- pieces of page ---------- */

  function make(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function put(node, text) { if (node.textContent !== text) node.textContent = text; }
  function show(node, text) { put(node, text || ""); node.hidden = !text; }

  /* A link that looks like the others. `href` is written here or comes from shop.js, never from a visitor. */
  function link(text, href, name) {
    const node = make("a", name || "", text);
    node.href = href;
    return node;
  }

  /* "4:30 PM" with the figures large and the PM small. */
  function timeInto(place, words) {
    if (place.dataset.at === words) return;
    place.dataset.at = words;
    const at = words.split(" "), parts = at[0].split(":"), figures = make("b", "", parts[0]);
    figures.append(make("i", "", ":"), parts[1]);
    place.replaceChildren(figures, " ", make("small", "", at[1]));
  }

  /* ---------- days in words ---------- */

  function dowOf(date) { return new Date(date + "T12:00:00Z").getUTCDay(); }
  function long(date) { const at = date.split("-").map(Number); return MONTHS[at[1] - 1] + " " + at[2]; }
  function short(date) { return DAYS[dowOf(date)].slice(0, 3) + " " + MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3) + " " + Number(date.slice(8)); }

  /* ---------- the wall ---------- */

  function buildWall(wall, seats) {
    for (let i = 0; i < seats; i += 1) {
      const door = make("span", "door"), inside = make("span", "inside"), svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("viewBox", "0 0 20 120");
      svg.setAttribute("preserveAspectRatio", "xMidYMin");
      const draw = (name, d) => { const path = document.createElementNS(SVG, "path"); path.setAttribute("class", name); path.setAttribute("d", d); svg.append(path); };
      draw("towels", "M3 22.500h13v4.500H3zM4 28h13v4.500H4z");
      draw("shelf", "M0 33.500h20");
      draw("robe hook", "M10 33.500v7.500M5 43.500l5-3 5 3");
      draw("robe", "M7 42.500l3 1.500 3-1.500 3.500 3 1.500 28-3.200.5-.9-14 1.300 45H4.800L6.100 60l-.9 14-3.200-.5 1.500-28z");
      draw("robe seam", "M7.200 42.500l3.300 22.500 2.300-22.500M12.800 69.500l1 35M6 60l-.9 14M14 60l.9 14");
      draw("robe belt", "M5.900 65.500h8.300v3.500h-2v10.500h-1.800v-10.500h-.6v8h-1.800v-8H5.800z");
      inside.append(svg);
      door.append(inside, make("span", "leaf"));
      wall.append(door);
    }
  }

  /* taken: places other people have. yours: the ones next to them. isPaid: yours are shut and in ink, else they stand open. */
  function paintWall(wall, taken, yours, isPaid) {
    const seats = wall.children.length;
    Array.from(wall.children).forEach((door, i) => {
      const fromRight = seats - 1 - i, isMine = fromRight >= taken && fromRight < taken + yours;
      door.classList.toggle("is-taken", fromRight < taken);
      door.classList.toggle("is-mine", isMine && !isPaid);
      door.classList.toggle("is-paid", isMine && isPaid);
    });
  }

  root.Rounds = { make, put, show, link, timeInto, days: { NAMES: DAYS, dowOf, long, short }, wall: { build: buildWall, paint: paintWall } };
})(window);
