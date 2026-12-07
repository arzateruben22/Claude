/* Lumevina — Evelyn's photos (Dec 2 2026)
 *
 * The photos she can replace from Studio (Settings → Photos): her portrait and the spa photo in About, and the
 * photo for each group of services (shown on the Book section's card). Hers are uploaded to the "site-photos"
 * storage bucket by functions/studio (photo_set) and listed in the site_settings row "site_photos": { slot: url }.
 * The website swaps them in on load; a slot she hasn't replaced keeps the built-in photo.
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var KEY = "lumevina_site_photos";

  var SLOTS = [
    { slot: "about.evelyn", label: "About: Evelyn at work (Meet Evelyn)", src: "img/about/evelyn-at-work.webp" },
    { slot: "about.approach", label: "About: a treatment (Our Approach)", src: "img/about/approach.webp" },
    { slot: "about.spa", label: "About: the spa (The Spa slide)", src: "img/about/spa-lobby.webp" },
    { slot: "services.newClients", label: "Services: New Clients / consultations", src: "img/services/consultation.webp" },
    { slot: "services.custom", label: "Services: facials", src: "img/services/custom-facial.webp" },
    { slot: "services.procell", label: "Services: ProCell", src: "img/services/procell.webp" },
    { slot: "services.peels", label: "Services: peels", src: "img/services/peels.webp" },
    { slot: "services.acne", label: "Services: Acne Program", src: "img/services/acne-bootcamp.webp" },
    { slot: "services.brazilian", label: "Services: Brazilian and bikini waxing", src: "img/services/brazilian-wax.webp" },
    { slot: "services.bodyWax", label: "Services: body waxing", src: "img/services/body-wax.webp" },
    { slot: "services.faceWax", label: "Services: brow, lip and face waxing", src: "img/services/face-wax.webp" }
  ];
  var safe = function (u) { return /^https:\/\//.test(u || "") ? u : null; };
  var read = function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };

  var apply = function (photos) {
    photos = photos || read();
    var p = function (slot) { return safe(photos[slot]); };
    if (p("about.evelyn")) document.querySelectorAll('.spa-photo-img[data-photo="evelyn"]').forEach(function (i) { i.removeAttribute("srcset"); i.src = p("about.evelyn"); });
    if (p("about.approach")) document.querySelectorAll('.spa-photo-img[data-photo="approach"]').forEach(function (i) { i.removeAttribute("srcset"); i.src = p("about.approach"); });
    if (p("about.spa")) document.querySelectorAll('.spa-photo-img[data-photo="spa"]').forEach(function (i) { i.removeAttribute("srcset"); i.src = p("about.spa"); if (i.classList.contains("spa-photo-fill")) i.classList.add("is-live-blur"); });
    var SV = window.LUMEVINA_SERVICES;
    if (SV && SV.setPhoto) SLOTS.forEach(function (s) {
      if (s.slot.indexOf("services.") === 0 && p(s.slot)) SV.setPhoto(s.slot.slice(9), p(s.slot));
    });
  };

  window.LumevinaSitePhotos = { slots: SLOTS, read: read, live: LIVE,
    remember: function (photos) { try { localStorage.setItem(KEY, JSON.stringify(photos)); } catch (e) { /* private mode */ } apply(photos); }
  };

  apply();
  if (LIVE && window.fetch) {
    fetch(base + "/rest/v1/site_settings?key=eq.site_photos&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var v = (rows && rows[0] && rows[0].value) || {};
        try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ }
        apply(v);
      }, function () { /* offline: the last copy stands */ });
  }
})();
