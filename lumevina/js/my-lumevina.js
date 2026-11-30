/* Lumevina — My Lumevina, on the page
 *
 * A section of the home page (#my) with two states:
 *   signed out   a name and email, "Send my sign-in link"
 *   signed in    a summary: Glow Points, next visit, gift credit, the referral
 *                code, and buttons for the full account, booking and sign out
 *
 * It doesn't keep an account of its own. Signing in goes through the same
 * sign-in as the account panel (js/account.js: the same link by email, or the
 * instant sign-in in the demo), so every other part of the site (booking,
 * checkout, points, gift cards, the chat, membership) sees the same person.
 * The summary reads what those parts already keep and repaints when any of
 * them says it changed.
 */
(function () {
  "use strict";

  var root = document.getElementById("my");
  var A = window.LumevinaAccount;
  if (!root || !A) return;

  var $ = function (id) { return document.getElementById(id); };
  var out = $("my-out"), inn = $("my-in"), status = $("my-status"), go = $("my-go");
  var nameIn = $("my-name"), emailIn = $("my-email");

  /* the panel's own form does the signing in; this section fills it and presses its button */
  var panel = document.getElementById("account-modal") || document.querySelector(".acct-out");
  var pName = document.getElementById("acct-name"), pEmail = document.getElementById("acct-email");
  var pGo = document.querySelector(".acct-signin"), pStatus = document.querySelector(".acct-status");
  var pOut = document.querySelector(".acct-signout");

  var money = function (n) { return "$" + (Math.round(n * 100) % 100 ? Number(n).toFixed(2) : String(Math.round(n))); };

  var paint = function () {
    var s = A.current();
    out.hidden = !!s; inn.hidden = !s;
    if (!s) return;
    var rw = window.LumevinaRewards, gc = window.LumevinaGiftCards, B = window.LumevinaBooking;
    var first = (s.name || "").split(" ")[0] || "there";
    $("my-hi").textContent = "Welcome back, " + first + ". Signed in as " + s.email + ".";
    var pts = rw ? rw.points() : 0;
    $("my-pts").textContent = String(pts);
    var blocks = rw ? Math.floor(pts / rw.blockPoints) : 0;
    $("my-ready").textContent = rw ? (blocks ? money(blocks * rw.blockValue) + " ready to use" :
      (rw.blockPoints - (pts % rw.blockPoints)) + " points to your next " + money(rw.blockValue)) : "";
    var next = B && B.next ? B.next() : null;
    $("my-next").textContent = next ? next.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "None booked";
    $("my-next-d").textContent = next ? next.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "The calendar is a tap away";
    $("my-credit").textContent = money(gc && gc.accountCredit ? gc.accountCredit(s.email) : 0);
    $("my-ref").textContent = rw && rw.refCode() ? rw.refCode() : "—";
  };

  out.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = nameIn.value.trim(), email = emailIn.value.trim();
    if (!name || !email || !emailIn.checkValidity()) { status.classList.remove("is-ok"); status.textContent = "Add your name and a valid email, and we'll send the link."; return; }
    if (!pName || !pEmail || !pGo) { status.textContent = "Sign-in isn't available right now. Try the account button at the top."; return; }
    pName.value = name; pEmail.value = email;
    status.classList.remove("is-ok"); status.textContent = "Sending your sign-in link…"; go.disabled = true;
    pGo.click();
    /* the panel reports back in its own status line: show it here too */
    var tries = 0, t = setInterval(function () {
      tries++;
      var msg = pStatus ? pStatus.textContent : "";
      if (A.current()) { clearInterval(t); go.disabled = false; status.textContent = ""; paint(); return; }
      if (msg && !/^Sending/.test(msg)) {
        clearInterval(t); go.disabled = false; status.textContent = msg;
        status.classList.toggle("is-ok", pStatus.classList.contains("is-ok"));
      }
      if (tries > 40) { clearInterval(t); go.disabled = false; }
    }, 150);
  });

  $("my-open").addEventListener("click", function () { A.open(); });
  $("my-book").addEventListener("click", function () { if (window.LumevinaBooking) window.LumevinaBooking.open(); });
  $("my-out-btn").addEventListener("click", function () { if (pOut) pOut.click(); });

  ["lumevina:account-changed", "lumevina:points-changed", "lumevina:booked", "lumevina:booking-changed", "lumevina:giftcards-changed", "lumevina:membership-changed"]
    .forEach(function (ev) {
      /* points and credit are written a moment after the event that earns them: paint again once they've landed */
      document.addEventListener(ev, function () { paint(); setTimeout(paint, 600); });
    });
  window.addEventListener("storage", paint);
  paint();
})();
