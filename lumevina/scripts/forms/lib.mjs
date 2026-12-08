// Small helpers for writing Evelyn's form drafts (Dec 8 2026). Each returns one question in the shape her form builder
// saves (server/functions/_shared/service-settings.ts → Question). Her wording goes in as she wrote it.

export const H = (id, title, text) => ({ id, type: "heading", label: text ? `${title}\n\n${text}` : title });
export const T = (id, label, o = {}) => ({ id, type: "short", label, ...o });
export const L = (id, label, o = {}) => ({ id, type: "long", label, ...o });
export const YN = (id, label, o = {}) => ({ id, type: "yesno", label, ...o });
export const C = (id, label, options, o = {}) => ({ id, type: "choice", label, options, ...o });
export const M = (id, label, options, o = {}) => ({ id, type: "multi", label, options, ...o });
export const A = (id, label, o = {}) => ({ id, type: "agree", label, required: true, ...o });
export const D = (id, label, o = {}) => ({ id, type: "date", label, ...o });
/** hers alone: filled in on her review screen, never shown to clients */
export const S = (id, label, type = "long", o = {}) => ({ id, type, label, staff: true, ...o });
/** shown only when question q's answer includes one of these */
export const when = (q, ...any) => ({ when: { q, any } });
/** every choice except these (for "show when anything but None") */
export const except = (opts, ...not) => opts.filter((o) => !not.includes(o));
export const req = { required: true };
export const bullets = (...lines) => lines.map((l) => `• ${l}`).join("\n");
