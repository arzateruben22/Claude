/* Spot Me: "How are you feeling?" on the Feed (slice MOOD).

   One slim card under the page head for a signed-in member: a 16px field, a live "n/29" counter and a quiet Save (the
   coral stays on Log workout). Once set it reads back as one line with Edit and Clear. The rule is the server's own
   checkMood (js/levels.js, byte-identical in server/functions/_shared/): under 30 characters counted as code points, one
   line, no contact details; mood_save enforces it again, and a mood is shown for 24 hours (moodLive).
   moodTag() is the one way the line is drawn under a name (feed cards, Online rows, the profile, You): always escaped. */

import { MOOD, checkMood, moodLength, moodCut } from "./levels.js";
import { api, signedIn } from "./api.js";

/** The mood line under a name: "“Leg day”" in the quiet style, or "" when there is none. esc: the page's escape. */
export const moodTag = (esc, mood, cls = "") => (mood ? `<p class="mood-tag${cls ? " " + cls : ""}"><span class="sr-only">Feeling: </span>“${esc(mood)}”</p>` : "");

export function initMood(ctx) {
  const { $, esc, toast, getMe, setMe, redraw } = ctx;
  const wrap = $("#moodWrap"), form = $("#moodForm"), input = $("#moodInput"), count = $("#moodCount"), err = $("#moodError");
  const view = $("#moodView"), edit = $("#moodEdit"), now = $("#moodNow"), save = $("#moodSave");
  let editing = false, busy = false;

  /* the counter counts what the server counts (code points), and the field never holds more than 29 of them: the cut
     never splits an emoji (maxlength counts UTF-16 halves, so it is set to twice 29 and the cut does the rest) */
  function counted() {
    if (moodLength(input.value) > MOOD.max) {
      const at = input.selectionStart;
      input.value = moodCut(input.value);
      try { input.setSelectionRange(Math.min(at, input.value.length), Math.min(at, input.value.length)); } catch (_e) { /* not focused */ }
    }
    const n = moodLength(input.value);
    count.textContent = `${n}/${MOOD.max}`;
    count.classList.toggle("is-full", n >= MOOD.max);
  }

  function draw() {
    const me = getMe(), ins = signedIn() && !!me;
    wrap.hidden = !ins;
    if (!ins) { editing = false; return; }
    const mood = me.mood || "";
    const showEdit = editing || !mood;
    view.hidden = showEdit; edit.hidden = !showEdit;
    now.textContent = mood ? `“${mood}”` : "";
    if (showEdit && document.activeElement !== input && !busy) { input.value = editing ? mood : input.value; counted(); }
  }

  async function send(value) {
    if (busy) return;
    const c = checkMood(value);
    if (!c.ok) { err.textContent = c.reason; input.setAttribute("aria-invalid", "true"); input.focus(); return; }
    busy = true; save.disabled = true; err.textContent = ""; input.removeAttribute("aria-invalid");
    try {
      const r = await api.moodSave(c.value);
      setMe(r.me); editing = false; input.value = ""; counted();
      toast(c.value ? "Saved. Your mood shows for 24 hours." : "Cleared.");
      redraw();
    } catch (e) {
      err.textContent = e.reason || e.message; input.setAttribute("aria-invalid", "true");
    } finally { busy = false; save.disabled = false; draw(); }
  }

  input.addEventListener("input", () => { counted(); if (err.textContent) { err.textContent = ""; input.removeAttribute("aria-invalid"); } });
  form.addEventListener("submit", (e) => { e.preventDefault(); send(input.value); });
  $("#moodEditBtn").addEventListener("click", () => { editing = true; draw(); input.value = (getMe() && getMe().mood) || ""; counted(); input.focus(); });
  $("#moodClear").addEventListener("click", () => send(""));
  input.addEventListener("keydown", (e) => { if (e.key === "Escape" && editing) { e.preventDefault(); editing = false; err.textContent = ""; draw(); $("#moodEditBtn").focus(); } });
  counted();
  return { draw };
}
