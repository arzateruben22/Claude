/* Goes into every site's page in the private link (pack.mjs), and nowhere else. The frame a link is shown in saves no
   files and prints nothing, so a press on "Add to calendar" would do nothing at all. This says so, and what the real site does. */
(function () {
  const WORDS = {
    calendar: "This private link can’t save files. On the real site, this puts it in your calendar.",
    file: "This private link can’t save files. On the real site, this saves the file to your device.",
    print: "This private link can’t print. On the real site, this opens your printer."
  };
  let box = null, timer = 0;

  function say(text) {
    clearTimeout(timer);
    if (box) box.remove();
    const open = document.querySelectorAll("dialog[open]"), made = box = document.createElement("div");
    made.setAttribute("role", "status");
    made.style.cssText = "position:fixed;inset:calc(12px + env(safe-area-inset-top)) 12px auto 12px;z-index:2147483647;box-sizing:border-box;width:auto;height:auto;max-width:29rem;margin:0 auto;padding:14px 18px;border:0;background:#000;color:#fff;font:500 16px/1.4 system-ui,sans-serif;letter-spacing:0;text-align:left;text-transform:none;text-wrap:balance";
    (open[open.length - 1] || document.body).append(made);                     // inside an open sheet, or it would lie behind it and be silent. At the top: the viewer's bar covers the bottom
    if (made.showPopover) { made.popover = "manual"; made.showPopover(); }
    requestAnimationFrame(function () { made.textContent = text; });
    timer = setTimeout(function () { made.remove(); }, 7000);
  }

  addEventListener("click", function (event) {
    const link = event.target && event.target.closest && event.target.closest("a[download]");
    if (!link) return;
    event.preventDefault();
    say(/\.ics$/.test(link.download) ? WORDS.calendar : WORDS.file);
  }, true);

  window.print = function () { say(WORDS.print); dispatchEvent(new Event("afterprint")); };
})();
