/* Lumevina — My Profile, on the page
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

  /* the Glow Points section's button: "Create my free profile" with the welcome offer
     above it when signed out, "See my points" once signed in */
  var ptsBtn = document.querySelector("#rewards .pts-see"), ptsOffer = document.querySelector("#rewards .pts-offer");
  var ptsCta = document.querySelector("#rewards .pts-cta"), ptsBal = document.querySelector("#rewards .pts-balance");
  if (ptsBtn) {
    /* a fresh copy: the account panel's own "open me" listener comes off with the old one */
    ptsBtn.removeAttribute("data-open-account");
    var fresh = ptsBtn.cloneNode(true);
    ptsBtn.parentNode.replaceChild(fresh, ptsBtn);
    ptsBtn = fresh;
    ptsBtn.addEventListener("click", function () {
      if (A.current()) { if (window.LumevinaRewards) window.LumevinaRewards.open(); else A.open(); }
      else { setMode(false); root.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(function () { nameIn.focus({ preventScroll: true }); }, 450); }
    });
    /* "Sign in" under the button: My Profile, with just the email field */
    var ptsSign = document.querySelector("#rewards .pts-signin-go");
    if (ptsSign) ptsSign.addEventListener("click", function () {
      setMode(true); root.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(function () { emailIn.focus({ preventScroll: true }); }, 450);
    });
    if (ptsBal) ptsBal.addEventListener("click", function () { if (window.LumevinaRewards) window.LumevinaRewards.open(); else A.open(); });
  }

  /* sign-in mode: just the email field and a button that sends the link */
  var signInMode = false;
  var setMode = function (on) {
    signInMode = !!on;
    out.classList.toggle("is-signin", signInMode);
    go.textContent = signInMode ? "Email me a sign-in link" : "Create my free profile";
    var line = root.querySelector(".my-signin-line"); if (line) line.hidden = signInMode;
    status.textContent = "";
  };

  var paint = function () {
    var s = A.current();
    out.hidden = !!s; inn.hidden = !s;
    var line = root.querySelector(".my-signin-line"); if (line) line.hidden = !!s || signInMode;
    var lede = root.querySelector(".my-lede"); if (lede) lede.hidden = false;
    /* Glow Points: signed out, the offer, the button and "Sign in"; signed in, the points and what they're worth in that spot */
    if (ptsOffer) ptsOffer.hidden = !!s;
    if (ptsCta) ptsCta.hidden = !!s;
    if (ptsBal) {
      ptsBal.hidden = !s;
      if (s) {
        var r0 = window.LumevinaRewards, p0 = r0 ? r0.points() : 0;
        ptsBal.querySelector(".pts-balance-pts").textContent = p0 + " points";
        ptsBal.querySelector(".pts-balance-val").textContent = "= " + money(r0 && r0.blockPoints ? p0 * r0.blockValue / r0.blockPoints : p0 * 0.05) + " off";
      }
    }
    if (!s) return;
    var rw = window.LumevinaRewards, gc = window.LumevinaGiftCards, B = window.LumevinaBooking;
    var first = (s.name || "").split(" ")[0] || "there";
    $("my-hi").textContent = "Welcome back, " + first + ". Signed in as " + s.email + ".";
    var pts = rw ? rw.points() : 0;
    $("my-pts").textContent = String(pts);
    var blocks = rw ? Math.floor(pts / rw.blockPoints) : 0;
    $("my-ready").textContent = rw ? (blocks ? money(rw.readyValue()) + " ready to use" :
      (rw.blockPoints - (pts % rw.blockPoints)) + " points to your next " + money(rw.blockValue) + " off") : "";
    var wl = rw && rw.welcome;
    $("my-welcome").textContent = wl && wl.available() ? money(wl.off) : "Used";
    $("my-welcome-d").textContent = wl && wl.available() ? "Toward your first $" + wl.min + "+ booking or skincare order" : "Thanks for booking with us";
    var bd = rw && rw.birthday, bm = bd ? bd.month() : null, sel = $("my-bmonth");
    if (sel && document.activeElement !== sel) sel.value = bm === null ? "" : String(bm);
    $("my-bday-d").textContent = bm === null ? "Add it for one treat in your birthday month"
      : bd.available() ? "It's your month: pick your treat at checkout"
      : "A free add-on with a Custom Facial, or $10 off skincare over $40";
    var next = B && B.next ? B.next() : null;
    $("my-next").textContent = next ? next.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "None booked";
    $("my-next-d").textContent = next ? next.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "The calendar is a tap away";
    $("my-credit").textContent = money(gc && gc.accountCredit ? gc.accountCredit(s.email) : 0);
    $("my-ref").textContent = rw && rw.refCode() ? rw.refCode() : "—";
  };

  out.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = emailIn.value.trim();
    /* sign-in mode asks for the email only (the panel's form still wants a name: a returning client's is already on their profile) */
    var name = signInMode ? (nameIn.value.trim() || email.split("@")[0] || "there") : nameIn.value.trim();
    if (!email || !emailIn.checkValidity() || (!signInMode && !name)) { status.classList.remove("is-ok"); status.textContent = signInMode ? "Add your email and we'll send the link." : "Add your name and a valid email, and we'll send the link."; return; }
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

  var headSign = root.querySelector(".my-signin-go");
  if (headSign) headSign.addEventListener("click", function () { setMode(true); emailIn.focus(); });
  var newGo = root.querySelector(".my-new-go");
  if (newGo) newGo.addEventListener("click", function () { setMode(false); nameIn.focus(); });
  $("my-open").addEventListener("click", function () { if (window.LumevinaRewards) window.LumevinaRewards.open(); else A.open(); });
  var bsel = $("my-bmonth");
  if (bsel) bsel.addEventListener("change", function () { if (window.LumevinaRewards) window.LumevinaRewards.setBirthMonth(bsel.value === "" ? null : Number(bsel.value)); });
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
