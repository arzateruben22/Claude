// The store's order (the owner, 2026-11-16, updated 2026-11-17 and 2026-12-21): a character pack first (any listed sku of
// kind 'pack' that is none of the others: the Chad & Chadaline pack from claude/cast when that branch merges), then the
// Founders package, then the OC Hypercar's items in the order given (the Founder Edition, then the regular one beside it),
// then anything else listed (nothing, in this tree), each group keeping its catalog order. Pure, with no imports, so the
// regression suite runs it on its own (store group).
export function storeOrder<T extends { sku: string; kind: string }>(items: T[], hypercars: string[], founders: string): T[] {
  const car = (s: T) => hypercars.indexOf(s.sku);
  const rank = (s: T) => (s.sku === founders ? 1 : car(s) >= 0 ? 2 + car(s) / hypercars.length : s.kind === 'pack' ? 0 : 3);
  return items.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s);
}
