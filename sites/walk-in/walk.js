/* The walk in: the page is the camera. Scrolling goes from the street, through the steel doors and under the lit
   ceiling, up to one chair, which turns to face you.

   The film comes whole and is searched, so it runs backwards as well and stops where the thumb stops. Before it is
   here, or where it can not play, two stills do the walk: the street grows and gives way to the chair. Under reduced
   motion there is no walk, only the street. style.css gives the section its length. */
(function () {
  "use strict";
  const walk = document.getElementById("walk"), film = walk.querySelector("video");
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), tall = matchMedia("(max-aspect-ratio: 1/1)");
  const saves = navigator.connection && navigator.connection.saveData;
  const FRAMES = 84, FPS = 30;
  let at = 0, tick = 0, isReady = false, loaded = "";

  function wanted() {
    const room = walk.offsetHeight - innerHeight;
    return room > 40 ? Math.min(1, Math.max(0, -walk.getBoundingClientRect().top / room)) : 0;
  }

  function draw() {
    walk.style.setProperty("--at", at.toFixed(4));
    walk.classList.toggle("is-in", at > .12);
    walk.classList.toggle("is-there", at > .86);
    seek();
  }

  function seek() {
    if (!isReady || film.seeking) return;
    const time = (Math.round(at * (FRAMES - 1)) + .5) / FPS;
    if (Math.abs(film.currentTime - time) > .5 / FPS) film.currentTime = time;
  }
  film.addEventListener("seeked", seek);

  /* The camera has some weight: it comes after the scroll and settles. */
  function step() {
    const far = wanted() - at;
    if (Math.abs(far) < .0006) { at += far; tick = 0; draw(); return; }
    at += far * .16;
    draw();
    tick = requestAnimationFrame(step);
  }
  function go() { if (!tick && !calm.matches) tick = requestAnimationFrame(step); }

  function load() {
    const name = tall.matches ? "tall" : "wide";
    if (saves || calm.matches || loaded === name || !window.fetch || !film.canPlayType("video/mp4")) return;
    loaded = name;
    isReady = false;
    walk.classList.remove("has-film");
    fetch("img/walk-" + name + ".mp4").then(function (answer) { return answer.ok ? answer.blob() : Promise.reject(answer.status); }).then(function (blob) {
      if (loaded !== name) return;
      const old = film.src;
      film.addEventListener("loadeddata", function () {
        film.addEventListener("seeked", function () { isReady = true; walk.classList.add("has-film"); draw(); }, { once: true });
        film.currentTime = (Math.round(at * (FRAMES - 1)) + .5) / FPS;
      }, { once: true });
      film.src = URL.createObjectURL(blob);
      film.load();
      if (old) URL.revokeObjectURL(old);
    }).catch(function () { /* the stills do */ });
  }

  addEventListener("scroll", go, { passive: true });
  addEventListener("resize", go);
  tall.addEventListener("change", load);
  calm.addEventListener("change", function () { at = 0; draw(); load(); go(); });
  at = calm.matches ? 0 : wanted();
  draw();
  load();
})();
