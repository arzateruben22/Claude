// Lumevina — what kind of treatment a service is, for the client portal's counts
// ("6 facials, 3 microneedling sessions"). js/portal.js keeps the same rule in the browser.
//
//   kindOf(serviceId) → one of KINDS' ids

export const KINDS = [
  { id: "facial", one: "Facial", many: "Facials" },
  { id: "microneedling", one: "Microneedling session", many: "Microneedling (ProCell)" },
  { id: "peel", one: "Peel", many: "Peels" },
  { id: "acne", one: "Acne treatment", many: "Acne treatments" },
  { id: "consult", one: "Consultation", many: "Consultations" },
  { id: "wax", one: "Waxing visit", many: "Waxing" },
] as const;

export function kindOf(id: string): string {
  const s = String(id || "");
  if (/^procell/.test(s)) return "microneedling";
  if (/acne/.test(s) && !/procell/.test(s)) return "acne";
  if (/peel/.test(s) && !/ageless-grace-peel/.test(s)) return "peel";
  if (/consultation$|consult/.test(s) && s !== "new-client-consultation") return "consult";
  if (/wax|brazilian|bikini|brow|lip|nostril|nose|sideburn|hairline|thigh|stomach|arm|leg|back-wax|butt/.test(s) && !/facial/.test(s)) return "wax";
  return "facial";
}
