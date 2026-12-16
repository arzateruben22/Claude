// Lumevina — products that may be HSA/FSA eligible (Dec 16 2026)
//
// OTC acne drugs and broad-spectrum SPF 15+ sunscreens: the same list as js/catalog.js (HSA), to be confirmed by
// Evelyn. server/scripts/test-booking-policy.mjs checks the two lists match. "May be": each plan decides, so the
// receipt marks these lines and totals them; it never promises reimbursement. Treatments are cosmetic and never here.

export const HSA_IDS = [
  "fr-2-5pct-adv-acne-med", "fr-5pct-adv-acne-med", "fr-sulfur-spot-treatment", "fr-brilliant-defense-50",
  "fr-daily-spf-30", "fr-mineral-matte-spf-28", "fr-powdermineral-spf-50", "mx-spf-50-mineral-spf",
];

export const isHsa = (id: unknown) => HSA_IDS.includes(String(id ?? "").replace(/^retail-/, ""));

export const HSA_NOTE = "Submit this receipt to your HSA/FSA plan. Eligibility is decided by your plan.";

/** The order's items that may be eligible, and what was paid for them (before tax and shipping). */
export function hsaItems(items: any[]) {
  const lines = (items ?? []).filter((i) => !i.kind && isHsa(i.id) && Number(i.qty) > 0 && Number(i.price_cents) > 0);
  const cents = lines.reduce((s, i) => s + Number(i.price_cents) * Number(i.qty), 0);
  return { lines, cents };
}
