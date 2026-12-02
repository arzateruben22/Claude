/* Lumevina — dashboard: Photos (Dec 2 2026)
 * Each photo she can replace, with a Replace button: the picture is made web-sized in the browser (longest side 1600 px,
 * WebP or JPEG) and sent to functions/studio → photo_set, which stores it and tells the website.
 */
(function () {
  "use strict";
  var P = window.LumevinaSitePhotos, card = document.getElementById("photos-card");
  if (!P || !card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var list = card.querySelector(".ph-list"), msg = card.querySelector(".ph-msg");
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var photos = P.read();

  var call = function (body) {
    var key = ""; try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", { method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify(body) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.ok = r.ok; return j; }); });
  };
  /* her picture, made web-sized: a data URL */
  var shrink = function (file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var out = c.toDataURL("image/webp", 0.85);
        resolve(/^data:image\/webp/.test(out) ? out : c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("not an image")); };
      img.src = url;
    });
  };

  var paint = function () {
    list.textContent = "";
    P.slots.forEach(function (s) {
      var row = el("div", "ph-row"), thumb = el("img", "ph-thumb");
      thumb.src = photos[s.slot] || s.src; thumb.alt = ""; thumb.loading = "lazy";
      var info = el("div", "ph-info"); info.append(el("strong", "", s.label), el("span", "", photos[s.slot] ? "Your photo" : "The original photo"));
      var pick = el("label", "bk-export ph-pick", "Replace"), file = el("input"); file.type = "file"; file.accept = "image/*"; file.hidden = true; pick.appendChild(file);
      file.addEventListener("change", function () {
        var f = file.files && file.files[0];
        if (!f) return;
        if (!P.live) { msg.textContent = "Photos can be replaced once the website is live."; return; }
        msg.textContent = "Uploading…";
        shrink(f).then(function (data) { return call({ action: "photo_set", slot: s.slot, data: data }); })
          .then(function (j) {
            if (!j.ok || !j.value) { msg.textContent = j.reason === "too_big" ? "That photo is too large. Try a smaller one." : "Didn't upload. Check the connection and try again."; return; }
            photos = j.value; P.remember(photos); paint(); msg.textContent = "Saved. The website shows the new photo now.";
          }, function () { msg.textContent = "That file isn't a photo the browser can read. Try a JPG or PNG."; });
      });
      row.append(thumb, info, pick);
      if (photos[s.slot]) {
        var back = el("button", "crm-plan-btn", "Original photo"); back.type = "button";
        back.addEventListener("click", function () {
          call({ action: "photo_reset", slot: s.slot }).then(function (j) { if (j.ok && j.value) { photos = j.value; P.remember(photos); paint(); msg.textContent = "The original photo is back."; } });
        });
        row.appendChild(back);
      }
      list.appendChild(row);
    });
  };
  paint();
})();
