# fairness_sim.py results

Command: `python3 -I fairness_sim.py --runs 200` (seed 20261216), run 2026-12-16 PT. The invariant block below is from
`--check` after the 300-gem pack was added to the table; the monthly budgets in the rows buy the same gems with or without
it ($4.99 = 500, $9.99 = 1,000, $29.99 = 3,000, $99.99 = 10,000), so the rows are unchanged.

## Invariant checks
- odds sum road: 100 / guaranteed 100 ok
- odds sum goldroad: 100 / guaranteed 100 ok
- odds sum lockbox: 100 / guaranteed 100 ok
- odds sum tote: 100 / guaranteed 100 ok
- odds sum daily: 100 / guaranteed 100 ok
- odds sum weekly: 100 / guaranteed 100 ok
- odds sum orange: 100 / guaranteed 100 ok
- odds sum gold: 100 / guaranteed 100 ok
- odds sum case: 100 / guaranteed 100 ok
- fair value orange: 100.8 gems of Counter value for 100 gems = 1.008 ok
- fair value gold: 303.4 gems of Counter value for 300 gems = 1.011 ok
- fair value case: 495.0 gems of Counter value for 500 gems = 0.990 ok
- flat rate 100 gems $0.99: $0.00990 per gem ok
- flat rate 300 gems $2.99: $0.00997 per gem ok
- flat rate 500 gems $4.99: $0.00998 per gem ok
- flat rate 1000 gems $9.99: $0.00999 per gem ok
- flat rate 2000 gems $19.99: $0.00999 per gem ok
- copies to Gold Leaf every card: 5520; Renown at the top: 3300; L12 needs 2150
- house cash in all: 150,000; L12 miles: 4,000; build hours in all: 282.5
- all: PASS


## Results (200 runs per row, seed 20261216; weeks from the first visit)

| Rule | Player | Spending | L12 Landmark, weeks: median (p10 to p90) | Gold Leaf top, weeks: median (p10 to p90) | $ spent to the top | Free gems earned | Cards from gems | What L12 waited on last |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chest Shop (US 18+) | casual | free | 82 (76 to 88) | 152 (146 to 160) | $0 | 4150 | 13% | renown 100% |
| Chest Shop (US 18+) | casual | $4.99/mo chests | 60 (55 to 65) | 132 (127 to 137) | $155 | 3900 | 25% | renown 64%, cash 30%, cash+renown 5% |
| Chest Shop (US 18+) | casual | $9.99/mo chests | 58 (54 to 63) | 98 (94 to 101) | $230 | 3448 | 44% | cash 100% |
| Chest Shop (US 18+) | casual | $9.99/mo counter | 58 (54 to 62) | 63 (61 to 65) | $150 | 3008 | 64% | cash 100% |
| Chest Shop (US 18+) | casual | $29.99/mo chests | 58 (54 to 63) | 58 (54 to 63) | $420 | 2938 | 73% | cash 100% |
| Chest Shop (US 18+) | casual | $29.99/mo counter | 58 (53 to 63) | 58 (53 to 63) | $420 | 2935 | 76% | cash 100% |
| Chest Shop (US 18+) | casual | $99.99/mo chests (limit raised) | 58 (54 to 62) | 58 (54 to 62) | $1400 | 2935 | 90% | cash 100% |
| Chest Shop (US 18+) | engaged | free | 23 (22 to 25) | 42 (41 to 44) | $0 | 3812 | 12% | renown 100% |
| Chest Shop (US 18+) | engaged | $4.99/mo chests | 21 (20 to 22) | 44 (43 to 46) | $55 | 3885 | 9% | renown 97%, cash 2%, cash+renown 0% |
| Chest Shop (US 18+) | engaged | $9.99/mo chests | 19 (18 to 20) | 39 (39 to 40) | $100 | 3685 | 19% | cash 97%, cash+renown 1%, renown 1% |
| Chest Shop (US 18+) | engaged | $9.99/mo counter | 19 (18 to 20) | 31 (30 to 32) | $80 | 3375 | 35% | cash 95%, renown 3%, cash+renown 1% |
| Chest Shop (US 18+) | engaged | $29.99/mo chests | 19 (18 to 20) | 27 (26 to 28) | $210 | 3200 | 45% | cash 100% |
| Chest Shop (US 18+) | engaged | $29.99/mo counter | 19 (18 to 20) | 25 (25 to 26) | $180 | 3138 | 48% | cash 100% |
| Chest Shop (US 18+) | engaged | $99.99/mo chests (limit raised) | 19 (18 to 20) | 19 (18 to 20) | $500 | 2915 | 73% | cash 100% |
| Chest Shop (US 18+) | devoted | free | 13 (12 to 14) | 23 (23 to 23) | $0 | 3330 | 10% | renown 100% |
| Chest Shop (US 18+) | devoted | $4.99/mo chests | 12 (12 to 13) | 24 (24 to 24) | $30 | 3400 | 5% | renown 100% |
| Chest Shop (US 18+) | devoted | $9.99/mo chests | 11 (10 to 12) | 22 (22 to 22) | $60 | 3310 | 11% | renown 83%, cash 13%, cash+renown 3% |
| Chest Shop (US 18+) | devoted | $9.99/mo counter | 11 (10 to 12) | 19 (19 to 19) | $50 | 3150 | 24% | renown 66%, cash 24%, cash+renown 9% |
| Chest Shop (US 18+) | devoted | $29.99/mo chests | 10 (10 to 10) | 17 (17 to 17) | $150 | 3055 | 31% | cash 100% |
| Chest Shop (US 18+) | devoted | $29.99/mo counter | 10 (10 to 11) | 17 (17 to 17) | $120 | 3035 | 33% | cash 78%, renown 16%, cash+renown 5% |
| Chest Shop (US 18+) | devoted | $99.99/mo chests (limit raised) | 10 (10 to 10) | 10 (10 to 10) | $300 | 2700 | 65% | cash 100% |
| Counter only | casual | free | 82 (76 to 88) | 152 (146 to 160) | $0 | 4150 | 13% | renown 100% |
| Counter only | casual | $9.99/mo counter | 58 (54 to 62) | 63 (61 to 65) | $150 | 3008 | 64% | cash 100% |
| Counter only | engaged | free | 23 (22 to 25) | 42 (41 to 44) | $0 | 3812 | 12% | renown 100% |
| Counter only | engaged | $9.99/mo counter | 19 (18 to 20) | 31 (30 to 32) | $80 | 3375 | 35% | cash 95%, renown 3%, cash+renown 1% |
| Counter only | devoted | free | 13 (12 to 14) | 23 (23 to 23) | $0 | 3330 | 10% | renown 100% |
| Counter only | devoted | $9.99/mo counter | 11 (10 to 12) | 19 (19 to 19) | $50 | 3150 | 24% | renown 66%, cash 24%, cash+renown 9% |

## Median week each house level is reached (Chest Shop rule)

| Player | Spending | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | L11 | L12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| casual | free | 1.4 | 2.1 | 3.4 | 5.7 | 8.6 | 12.6 | 17.5 | 24.4 | 33.0 | 44.4 | 82.1 |
| casual | $9.99/mo chests | 1.1 | 2.0 | 3.4 | 5.7 | 8.7 | 12.7 | 17.8 | 24.7 | 33.3 | 44.3 | 58.1 |
| casual | $29.99/mo chests | 1.3 | 2.0 | 3.3 | 5.5 | 8.6 | 12.4 | 17.7 | 24.4 | 33.3 | 44.3 | 58.1 |
| engaged | free | 0.6 | 0.9 | 1.3 | 2.0 | 2.9 | 4.1 | 6.0 | 8.3 | 11.1 | 15.0 | 23.4 |
| engaged | $9.99/mo chests | 0.4 | 0.7 | 1.1 | 1.9 | 2.9 | 4.1 | 5.9 | 8.0 | 11.0 | 14.7 | 19.1 |
| engaged | $29.99/mo chests | 0.4 | 0.7 | 1.1 | 1.9 | 2.7 | 4.0 | 5.9 | 8.3 | 11.0 | 14.6 | 19.1 |
| devoted | free | 0.4 | 0.6 | 0.9 | 1.1 | 1.7 | 2.4 | 3.3 | 4.7 | 6.3 | 8.4 | 13.0 |
| devoted | $9.99/mo chests | 0.3 | 0.4 | 0.7 | 1.0 | 1.6 | 2.3 | 3.1 | 4.4 | 6.0 | 8.4 | 11.0 |
| devoted | $29.99/mo chests | 0.3 | 0.4 | 0.7 | 1.0 | 1.6 | 2.3 | 3.3 | 4.4 | 6.0 | 8.4 | 10.4 |
