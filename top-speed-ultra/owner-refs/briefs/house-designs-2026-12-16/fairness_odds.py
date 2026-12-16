#!/usr/bin/env python3
"""Derived odds for the crate table in fairness_sim.py (design section 5.2): expected cards per rarity, the chance of at
least one Epic-or-better and one Legendary per crate (before the guarantees), and the value at Card Counter prices.
Rerun: python3 -I fairness_odds.py   (reads fairness_sim.py beside it)"""
import importlib.util, os
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('sim', os.path.join(here, 'fairness_sim.py')); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
R = m.RARITIES
print('| Crate | Cards | Expected C / R / E / L | At least one Epic or better | At least one Legendary | Value at Counter prices |')
print('| --- | --- | --- | --- | --- | --- |')
for n, c in m.CRATES.items():
    g = c.get('guaranteed', {})
    k = c['cards'] - (1 if g else 0)
    exp = {r: k * c['odds'][r] / 100 + g.get(r, 0) / 100 for r in R}
    no_l = (1 - c['odds']['L'] / 100) ** k * (1 - g.get('L', 0) / 100)
    no_e = (1 - (c['odds']['L'] + c['odds']['E']) / 100) ** k * (1 - (g.get('L', 0) + g.get('E', 0)) / 100)
    print(f"| {n} | {c['cards']} | {' / '.join(f'{exp[r]:.2f}' for r in R)} | {100 * (1 - no_e):.1f}% | {100 * (1 - no_l):.1f}% | {m.crate_value(n):.1f} gems |")
print()
for r in R:
    print(f"one specific {r} card, one Road Crate card slot, a fresh pool of {m.POOL[r]}: {m.CRATES['road']['odds'][r] / m.POOL[r]:.4f}%")
