/* How a page moves from one step to the next. Small, and it never holds anything up. Optional.

     <script defer src="../core/kit/move.js"></script>

     CoreKit.still()                  true when the visitor asked for less motion
     CoreKit.swap(change, carry)      runs change(), and lets the browser move what stays from its old place to its
                                      new one (a View Transition). carry: [["time", fromElement, () => toElement]].
                                      Two or three things at most. -> Promise. change() runs on the next frame, so
                                      code that needs the new page waits: await CoreKit.swap(...)
     CoreKit.ease(ms, fn, curve)      calls fn(0 to 1) on every frame. Under less motion: fn(1), once. -> stop()
     CoreKit.curve(x1, y1, x2, y2)    the same numbers as cubic-bezier() in CSS, as a function

   Never wait for the network inside change(). Put these lines in the site's own style sheet:

     ::view-transition { pointer-events: none; }
     ::view-transition-group(*) { animation-duration: 260ms; animation-timing-function: cubic-bezier(.2, .7, .2, 1); }
     ::view-transition-old(root), ::view-transition-new(root) { animation-duration: 140ms; }
     @media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }     from page to page */
(function (root) {
  "use strict";

  const Kit = root.CoreKit = root.CoreKit || {};

  Kit.still = function () {
    return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };

  Kit.swap = function (change, carry) {
    const doc = root.document;
    if (typeof doc.startViewTransition !== "function" || Kit.still() || doc.hidden) {
      change();
      return Promise.resolve(false);
    }
    const named = [];
    function find(place) { return typeof place === "function" ? place() : place; }
    function name(element, as) {
      if (!element) return;
      element.style.viewTransitionName = as;
      named.push(element);
    }
    function clear() { named.splice(0).forEach(function (element) { element.style.viewTransitionName = ""; }); }

    const list = carry || [];
    list.forEach(function (one) { name(find(one[1]), one[0]); });
    const moving = doc.startViewTransition(function () {
      clear();
      change();
      list.forEach(function (one) { name(find(one[2]), one[0]); });
    });
    // A second swap cuts the first one short. That is fine: its change() still ran.
    moving.ready.catch(function () {});
    // A mistake in change() is the site's own: show it, do not swallow it.
    moving.updateCallbackDone.catch(function (error) { root.setTimeout(function () { throw error; }); });
    return moving.finished.then(clear, clear).then(function () { return true; });
  };

  Kit.ease = function (ms, fn, curve) {
    if (!ms || Kit.still()) { fn(1); return function () {}; }
    const shape = curve || function (t) { return 1 - Math.pow(1 - t, 3); };
    let frame = 0, from = null;
    function tick(now) {
      if (from === null) from = now;
      const part = Math.min(1, (now - from) / ms);
      fn(part === 1 ? 1 : shape(part));
      frame = part < 1 ? root.requestAnimationFrame(tick) : 0;
    }
    frame = root.requestAnimationFrame(tick);
    return function () { root.cancelAnimationFrame(frame); frame = 0; };
  };

  Kit.curve = function (x1, y1, x2, y2) {
    function at(t, a, b) { return ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let low = 0, high = 1, t = x;
      for (let i = 0; i < 24; i += 1) {
        const have = at(t, x1, x2);
        if (Math.abs(have - x) < 1e-5) break;
        if (have < x) low = t; else high = t;
        t = (low + high) / 2;
      }
      return at(t, y1, y2);
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
