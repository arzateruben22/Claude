/* The front of the shop: walking in as you scroll, and the next open chair on the photo. */
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const root = document.documentElement;
  const top = $("top");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* The line on the photo says what the booking block says. */
  function copy() {
    const time = (($("time").querySelector(".vh") || $("time")).textContent || "").trim();
    if (!time || $("time").querySelector(".time__hold")) return;
    $("cine-when").textContent = $("when").textContent;
    $("cine-time").textContent = time;
    $("cine-who").textContent = $("who").textContent;
    top.classList.add("is-open");
  }
  new MutationObserver(copy).observe($("block"), { childList: true, subtree: true, characterData: true });
  copy();
  $("cine-take").addEventListener("click", function (event) {
    const take = $("take");
    if (!top.classList.contains("is-open") || take.getAttribute("aria-disabled") === "true") return;
    event.preventDefault();
    take.click();
  });

  /* Walking down the row of chairs. */
  let due = false;
  function walk() {
    due = false;
    const far = Math.max(1, top.offsetHeight - innerHeight);
    top.style.setProperty("--walk", calm.matches ? 0 : Math.min(1, Math.max(0, scrollY / far)).toFixed(4));
  }
  addEventListener("scroll", function () { if (!due) { due = true; requestAnimationFrame(walk); } }, { passive: true });
  addEventListener("resize", walk);
  walk();

  /* Each photo comes up like a lamp the first time it is seen. */
  if (!("IntersectionObserver" in window) || calm.matches) return;
  const eye = new IntersectionObserver(function (seen) {
    seen.forEach(function (one) { if (one.isIntersecting) { one.target.classList.add("is-lit"); eye.unobserve(one.target); } });
  }, { rootMargin: "0px 0px -12% 0px" });
  root.classList.add("lamps");
  document.querySelectorAll(".svc, .ahead, .find").forEach(function (one) { eye.observe(one); });
})();
