// The camera of the people clips (luna, chad): it walks ahead of the player and then moves close, on eased keys in the player's own frame.
// key = [seconds, degrees from the way they face, metres off, camera height, height looked at, metres to their left of what is looked at]
export const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
export function camAt(keys, t) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = ease(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))));
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
}
export const setCam = (page, key) => page.evaluate(([deg, d, up, ty, side]) => {
  const o = window.__onfoot, p = o.pos(), h = p.heading, a = h + deg * Math.PI / 180, x = p.x + Math.cos(h) * side, z = p.z - Math.sin(h) * side;
  o.camera([x + Math.sin(a) * d, p.y + up, z + Math.cos(a) * d, x, p.y + ty, z]);
}, key);
/** step the venue without drawing it (the long waits before a picture starts; in a draft also the frames no picture is taken of) */
export const noDraw = (page, on) => page.evaluate((skip) => {
  if (!window.__skipOn) { window.__skipOn = true; const P = WebGL2RenderingContext.prototype; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) { const d = P[k]; P[k] = function (...a) { if (!window.__skip) return d.apply(this, a); }; } }
  window.__skip = skip;
}, on);
export const quickDraft = async (page, f) => { if (process.env.DRAFT) await noDraw(page, f % 6 !== 0); };
