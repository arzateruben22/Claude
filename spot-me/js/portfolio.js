/* Spot Me: gym photos (slice PHOTO). A portfolio of up to 12 photos on the profile sheet and on You, each stamped
   "Chuze · Fullerton · 12/15/2026 · 6:37 AM" by the server.

   Adding one: the button shows only while my status is At the gym at a listed gym (it has a map position). It opens the
   camera (capture="environment"; there is no camera-roll picker in the app), and at that moment asks for my position.
   The page re-encodes the photo on a canvas (at most 1600 px, JPEG about 0.8: the EXIF goes with it) and checks the
   distance with the server's own rule (photoPlace) so a refusal comes at once; the server checks it all again, stamps
   the photo from its own clock and screens it for nudity before anyone else sees it. Honest limit: a web page can't prove
   a photo was taken live; this makes faking it hard, not impossible (KNOWN_ISSUES).

   Everything another member sent (stamps, names) is set as text (esc); image links go in src only. */

import { PHOTO, PHOTO_TEXT, photoPlace } from "./photo-rules.js";
import { api, signedIn, gymsReady } from "./api.js";

const GYM_ID = /^g[0-9a-z]{4}$/;

/** A photo re-encoded for upload: a JPEG Blob, its longest side at most PHOTO.edge. Drawing it on a canvas keeps the
 *  pixels only: no EXIF (position, time, phone) survives. */
export async function encodePhoto(file) {
  let src, w, h, done = () => {};
  try {
    src = await createImageBitmap(file, { imageOrientation: "from-image" });
    w = src.width; h = src.height; done = () => src.close && src.close();
  } catch (_e) {
    const url = URL.createObjectURL(file);
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(PHOTO_TEXT.bad)); i.src = url; });
    w = src.naturalWidth; h = src.naturalHeight; done = () => URL.revokeObjectURL(url);
  }
  if (!w || !h) { done(); throw new Error(PHOTO_TEXT.bad); }
  const k = Math.min(1, PHOTO.edge / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  const c = document.createElement("canvas"); c.width = cw; c.height = ch;
  c.getContext("2d").drawImage(src, 0, 0, cw, ch); done();
  for (const q of [PHOTO.quality, 0.7, 0.6]) {
    const b = await new Promise((res) => c.toBlob(res, "image/jpeg", q));
    if (b && b.size <= PHOTO.maxBytes * 0.9) return b;
  }
  throw new Error(PHOTO_TEXT.bad);
}

/** Where the phone is, now: { lat, lng, accuracy } or an Error with the sentence to show. */
function position() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) { rej(new Error(PHOTO_TEXT.noFix)); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => rej(new Error(e && e.code === 1 ? PHOTO_TEXT.noFix : PHOTO_TEXT.rough)),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}

/** The thumbnails: a 3-across grid (4 on wide screens), each a button that opens the photo. */
export function photoGrid(esc, photos, label) {
  return `<ul class="gph-grid" aria-label="${esc(label)}">${photos.map((p) => `<li><button type="button" class="gph-thumb" data-photo="${esc(p.id)}">
    <img src="${esc(p.url)}" alt="${esc(p.alt)}" loading="lazy" decoding="async">${p.status === "pending" ? `<span class="gph-tag">Checking</span>` : p.hidden ? `<span class="gph-tag">Hidden</span>` : p.sample ? `<span class="gph-tag">Sample</span>` : ""}</button></li>`).join("")}</ul>`;
}

export function initPortfolio(ctx) {
  const { $, esc, toast, openSheet, closeSheet, confirmBox, openReportFor, openSignin, presence, getMe } = ctx;
  const input = $("#photoInput"), sheet = $("#photoSheet"), title = $("#photoTitle"), body = $("#photoBody");
  let shown = { owner: null, photos: [] };   // the grid a viewer was opened from: { owner: { id, name, self }, photos }
  let mine = [], adding = false;

  /** My At the gym status when it allows a photo: { gym, gym_id }, else null. */
  const atGym = () => {
    const st = signedIn() ? presence() : null;
    return st && st.status === "gym" && GYM_ID.test(String(st.gym_id || "")) ? { gym: st.gym, gym_id: st.gym_id } : null;
  };

  /* ── You: my photos, and Add photo while I'm at the gym ── */
  let loadedFor = "";
  async function drawYou(fetch = true) {
    const card = $("#youPhotos"); if (!card) return;
    const me = getMe();
    if (!signedIn() || !me) { card.hidden = true; mine = []; loadedFor = ""; return; }
    card.hidden = false;
    if (fetch || loadedFor !== me.id) {
      try { mine = (await api.photos(me.id)).photos || []; loadedFor = me.id; } catch (_e) { /* keep what was shown */ }
    }
    const here = atGym(), full = mine.length >= PHOTO.max;
    $("#youPhotosCount").textContent = mine.length ? `${mine.length}/${PHOTO.max}` : "";
    $("#youPhotosBody").innerHTML = `${mine.length ? photoGrid(esc, mine, "Your gym photos") : ""}
      ${here && !full ? `<div class="gph-add-row"><button type="button" class="btn btn-secondary btn-sm" data-photo-add>Add a photo</button><p class="small muted">Taken now at ${esc(String(here.gym).split(" · ")[0])}. Stamped with the gym and time, checked before it shows.</p></div>`
        : full ? `<p class="small muted">Your portfolio is full. Delete one to add another.</p>`
        : `<p class="small muted">${mine.length ? "Add more" : "Add photos"} from the gym: set your status to At the gym on the Feed, then take one here.</p>`}`;
  }

  /* ── a profile: their photos (mine too), under the stats ── */
  async function drawMember(m) {
    const box = $("#memberPhotos"); if (!box) return;
    box.innerHTML = "";
    if (!m || !signedIn()) return;
    let photos = [];
    try { photos = (await api.photos(m.id)).photos || []; } catch (_e) { return; }
    if ($("#memberPhotos") !== box || !document.contains(box)) return;   // the profile was drawn again meanwhile
    const self = m.connection === "self";
    shownFor(box, { id: m.id, name: m.name, self }, photos);
    box.innerHTML = photos.length ? `<section class="gph-row" aria-labelledby="memberPhotosHead"><h3 class="label" id="memberPhotosHead">Gym photos</h3>${photoGrid(esc, photos, self ? "Your gym photos" : `${m.name}'s gym photos`)}</section>` : "";
  }
  const grids = new WeakMap();
  const shownFor = (el, owner, photos) => grids.set(el, { owner, photos });

  /* ── the viewer ── */
  function view(owner, p) {
    title.textContent = owner.self ? "Your photo" : `${owner.name}'s photo`;
    const note = p.status === "pending" ? "Being checked. Only you can see it until it passes."
      : p.hidden ? "Hidden after reports. A moderator will look at it." : p.sample ? "Sample photo, drawn for the demo." : "";
    body.innerHTML = `<figure class="gph-fig"><div class="gph-frame"><img class="gph-img" src="${esc(p.url)}" alt="${esc(p.alt)}"></div>
        <figcaption class="gph-stamp"><span class="sr-only">Stamp: </span>${esc(p.stamp)}</figcaption></figure>
      ${note ? `<p class="small muted">${esc(note)}</p>` : ""}
      <div class="gph-acts">${owner.self && !p.sample ? `<button type="button" class="btn btn-ghost btn-sm" data-photo-del="${esc(p.id)}">Delete photo</button>`
        : !owner.self && signedIn() ? `<button type="button" class="link-btn small" data-photo-report="${esc(p.id)}">Report</button>` : ""}</div>`;
    openSheet("photoSheet");
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-photo]"); if (!t) return;
    const box = t.closest("#memberPhotos") || t.closest("#youPhotos");
    const g = box && box.id === "youPhotos" ? { owner: { id: getMe() && getMe().id, name: "You", self: true }, photos: mine } : grids.get(box);
    if (!g) return;
    const p = g.photos.find((x) => x.id === t.dataset.photo);
    if (p) { shown = g; view(g.owner, p); }
  });

  /* ── adding: the camera first (inside the tap, or the phone won't open it), then the position and the upload ── */
  function startAdd() {
    if (!signedIn()) return openSignin("Sign in to add gym photos.");
    if (!atGym()) { toast(PHOTO_TEXT.notAtGym); return; }
    if (adding) return;
    input.value = "";
    input.click();
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-photo-add]")) { e.preventDefault(); startAdd(); } });

  function step(html) { body.innerHTML = html; }
  const frame = (url) => (url ? `<div class="gph-frame"><img class="gph-img" src="${esc(url)}" alt="The photo you just took"></div>` : "");
  const retry = `<button type="button" class="btn btn-primary" data-photo-add>Take it again</button>`;
  input.addEventListener("change", async () => {
    const file = input.files && input.files[0]; if (!file) return;
    const here = atGym(); if (!here) { toast(PHOTO_TEXT.notAtGym); return; }
    adding = true;
    title.textContent = "Add a gym photo";
    step(`<p class="gph-step" role="status">Getting your location…</p>`);
    openSheet("photoSheet");
    const where = position();   // asked now, at the moment the photo was taken
    let blob = null, url = "";
    try {
      blob = await encodePhoto(file);
      url = URL.createObjectURL(blob);
      step(`${frame(url)}<p class="gph-step" role="status">Checking you're at ${esc(String(here.gym).split(" · ")[0])}…</p>`);
      const fix = await where;
      let g = null; try { g = (await gymsReady()).ix.all.get(here.gym_id) || null; } catch (_e) { /* the server checks anyway */ }
      if (g) { const ok = photoPlace({ lat: g.lat, lng: g.lng, label: g.label }, fix); if (!ok.ok) throw new Error(ok.reason); }
      step(`${frame(url)}<p class="gph-step" role="status">Checking the photo…</p>`);
      const r = await api.photoAdd({ gym_id: here.gym_id, lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, image: blob });
      const p = r.photo;
      step(`<p class="gph-step gph-ok" role="status">${r.pending ? esc(PHOTO_TEXT.pending) : "Added to your gym photos."}${r.screen === "sample" ? ` <span class="small muted">${esc(PHOTO_TEXT.sample)}</span>` : ""}</p>
        <figure class="gph-fig">${frame(url)}<figcaption class="gph-stamp"><span class="sr-only">Stamp: </span>${esc(p.stamp)}</figcaption></figure>
        <div class="sheet-foot"><button type="button" class="btn btn-primary" data-close>Done</button></div>`);
      redraw();
    } catch (err) {
      const msg = err.reason || err.message || PHOTO_TEXT.bad, refused = err.code === "refused" || msg === PHOTO_TEXT.refused;
      // a refused photo is never shown again, not even here
      step(`${refused ? "" : frame(url)}<p class="form-error gph-step" role="alert">${esc(msg)}</p>
        <div class="sheet-foot"><button type="button" class="btn btn-secondary" data-close>Close</button>${err.code === "paused" || err.code === "full" || err.code === "day" ? "" : retry}</div>`);
    } finally { adding = false; }
  });

  /* ── delete mine, report theirs ── */
  body.addEventListener("click", async (e) => {
    const del = e.target.closest("[data-photo-del]");
    if (del) {
      if (!(await confirmBox("Delete this photo?", "It goes from your profile for everyone. It still counts toward today's 6.", "Delete"))) return;
      del.disabled = true;
      try { await api.photoDelete(del.dataset.photoDel); closeSheet("photoSheet"); toast("Photo deleted."); redraw(); }
      catch (err) { toast(err.reason || err.message); del.disabled = false; }
      return;
    }
    const rep = e.target.closest("[data-photo-report]");
    if (rep && shown.owner) {
      closeSheet("photoSheet");
      openReportFor([["photo", rep.dataset.photoReport, "This photo"], ["user", shown.owner.id, `The member, ${shown.owner.name}`]]);
    }
  });

  let memberNow = null, lastHere = "";
  function redraw() { drawYou(); if (memberNow && $("#memberSheet").open) drawMember(memberNow); }
  return {
    drawYou,
    member(m) { memberNow = m; return drawMember(m); },
    /** A pulse answer: when At the gym starts or ends, the Add button follows it (from what's loaded: no extra call). */
    status() { const h = (atGym() || {}).gym_id || ""; if (h !== lastHere) { lastHere = h; drawYou(false); } },
  };
}
