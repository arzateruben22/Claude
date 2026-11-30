/* Lumevina — Evelyn's per-service settings: deposits and forms
 *
 * One store the dashboard edits (Settings → Deposits, Settings → Forms,
 * js/studio-services.js) and the website reads:
 *
 *   deposits   { serviceId: dollars }   her deposit for a service, overriding
 *              the menu's (js/services.js). 0 = no deposit. A service not
 *              listed keeps the menu's deposit.
 *   forms      [ { id, title, kind, intro, sign, questions: [...] } ]
 *              kind: "intake" | "waiver" | "consent"; sign: true asks for a
 *              signature; questions: { id, type, label, required, options }
 *              with type "short" | "long" | "yesno" | "choice" | "multi" |
 *              "agree" | "date"
 *   formsFor   { serviceId: [formId, ...] }  which forms go with a service
 *
 * Loaded right after js/services.js, it writes her deposits onto the menu
 * (LUMEVINA_SERVICES and every Book button's data-deposit and deposit line),
 * so the booking calendar, the service pop-ups and the Book section all show
 * and charge her amount. A change in the dashboard reaches an open website
 * tab straight away.
 *
 * DEMO: saved in this browser (lumevina_service_settings).
 * LIVE (js/site-config.js → shop): the site_settings row "service_settings".
 * Every page reads it on load; the dashboard saves with her studio key
 * (functions/studio → service_settings_set); functions/book charges the
 * deposit from it (_shared/service-settings.ts).
 */
(function () {
  "use strict";

  var KEY = "lumevina_service_settings";
  var SV = window.LUMEVINA_SERVICES;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var listeners = [], saveStatus = null;

  var clean = function (s) {
    s = s && typeof s === "object" ? s : {};
    var dep = {};
    Object.keys(s.deposits || {}).forEach(function (id) {
      var v = Number(s.deposits[id]);
      if (isFinite(v) && v >= 0 && v <= 5000) dep[id] = Math.round(v * 100) / 100;
    });
    return {
      deposits: dep,
      forms: Array.isArray(s.forms) ? s.forms.filter(function (f) { return f && f.id && f.title; }) : [],
      formsFor: s.formsFor && typeof s.formsFor === "object" ? s.formsFor : {},
      at: s.at || null
    };
  };
  var read = function () {
    try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return clean(null); }
  };

  /* the menu's own deposits, kept before hers are written over them */
  var MENU_DEP = {};
  if (SV) SV.all.forEach(function (s) { MENU_DEP[s.id] = Number(s.deposit) || 0; });
  var depositOf = function (id, st) {
    var d = (st || read()).deposits;
    return Object.prototype.hasOwnProperty.call(d, id) ? d[id] : (MENU_DEP[id] || 0);
  };

  /* write her deposits onto the menu and the page */
  var apply = function () {
    if (!SV) return;
    var st = read();
    SV.all.forEach(function (s) { s.deposit = depositOf(s.id, st); });
    document.querySelectorAll(".add-to-cart[data-id]").forEach(function (b) {
      var id = b.dataset.id;
      if (!Object.prototype.hasOwnProperty.call(MENU_DEP, id)) return;
      var d = depositOf(id, st);
      b.dataset.deposit = String(d);
      var row = b.closest(".wax-row"), meta = row && row.querySelector(".wax-meta");
      if (meta) {
        var t = meta.textContent.replace(/\s*·\s*\$[\d,.]+ deposit/, "");
        meta.textContent = t + (d ? " · $" + (d % 1 ? d.toFixed(2) : d) + " deposit" : "");
      }
    });
  };

  var emit = function () { apply(); listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } }); };
  var write = function (st) {
    st = clean(st);
    st.at = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* private mode */ }
    emit();
    if (!LIVE) return;
    var key = "";
    try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    if (!key) { saveStatus = "no_key"; emit(); return; }
    saveStatus = "saving";
    fetch(base + "/functions/v1/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify({ action: "service_settings_set", value: { deposits: st.deposits, forms: st.forms, formsFor: st.formsFor } })
    }).then(function (r) { saveStatus = r.ok ? "saved" : "failed"; }, function () { saveStatus = "failed"; }).then(emit);
  };

  /* live: everyone books against the saved settings */
  if (LIVE && window.fetch) {
    fetch(base + "/rest/v1/site_settings?key=eq.service_settings&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var v = rows && rows[0] && rows[0].value;
        if (!v) return;
        try { localStorage.setItem(KEY, JSON.stringify(clean(v))); } catch (e) { /* private mode */ }
        emit();
      }, function () { /* offline: the last copy stands */ });
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY) emit(); });

  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  window.LumevinaServiceSettings = {
    live: LIVE,
    menuDeposit: function (id) { return MENU_DEP[id] || 0; },
    deposit: function (id) { return depositOf(id); },
    isCustom: function (id) { return Object.prototype.hasOwnProperty.call(read().deposits, id); },
    setDeposit: function (id, dollars) { var st = read(); st.deposits[id] = Math.max(0, Number(dollars) || 0); write(st); },
    resetDeposit: function (id) { var st = read(); delete st.deposits[id]; write(st); },

    forms: function () { return read().forms; },
    form: function (id) { return read().forms.filter(function (f) { return f.id === id; })[0] || null; },
    saveForm: function (f) {
      var st = read();
      f = JSON.parse(JSON.stringify(f));
      if (!f.id) f.id = uid("form_");
      f.updatedAt = new Date().toISOString();
      f.version = (Number(f.version) || 0) + 1;
      (f.questions || []).forEach(function (q) { if (!q.id) q.id = uid("q_"); });
      var i = st.forms.map(function (x) { return x.id; }).indexOf(f.id);
      if (i === -1) st.forms.push(f); else st.forms[i] = f;
      write(st);
      return f;
    },
    removeForm: function (id) {
      var st = read();
      st.forms = st.forms.filter(function (f) { return f.id !== id; });
      Object.keys(st.formsFor).forEach(function (s) { st.formsFor[s] = (st.formsFor[s] || []).filter(function (x) { return x !== id; }); });
      write(st);
    },
    formsFor: function (serviceId) {
      var st = read(), ids = st.formsFor[serviceId] || [];
      return st.forms.filter(function (f) { return ids.indexOf(f.id) !== -1; });
    },
    formIdsFor: function (serviceId) { return (read().formsFor[serviceId] || []).slice(); },
    setFormsFor: function (serviceId, ids) { var st = read(); st.formsFor[serviceId] = ids.slice(); write(st); },

    saveStatus: function () { return saveStatus; },
    onChange: function (fn) { listeners.push(fn); },
    apply: apply
  };

  /* the menu's Book buttons may not exist yet when this runs in <head>; they do at the end of <body> */
  apply();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
})();
