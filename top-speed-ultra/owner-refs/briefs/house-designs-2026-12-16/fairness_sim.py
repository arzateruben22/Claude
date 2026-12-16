#!/usr/bin/env python3
"""OC Ultra house economy: free-path simulator for the fairness-first design (designs/fairness.md).

Rerun:  python3 -I fairness_sim.py            (default: 300 runs per scenario, seed 20261216)
        python3 -I fairness_sim.py --runs 1000 --seed 7
        python3 -I fairness_sim.py --check    (only the invariant checks: odds sum to 100, fair-value rule, ...)

No dependencies. Every number the design quotes is in the TABLES block below; the reviewer changes them here and
reruns. Time is simulated in whole days. A "week" is 7 days. Results are medians and the 10th / 90th percentiles
over the runs (each run has its own seed: seed + run index).

What is modelled (and what is not) is listed in the design's section 9. In short: a player of one archetype plays
on some days, drives some minutes and spends some minutes at venues; that earns Road Points, cash and the free
crates; crates unlock one at a time (two with the Second Bay) in real time; cards level by duplicates; house levels
need Renown, cash, a Road gate and a build timer. Spenders buy gems every 30 days and spend them by a fixed policy.
"""
import argparse, json, math, random, statistics, sys
from concurrent.futures import ProcessPoolExecutor

# ------------------------------------------------------------------------------------------------ TABLES (the design)
RARITIES = ['C', 'R', 'E', 'L']
POOL = {'C': 60, 'R': 30, 'E': 20, 'L': 10}                 # 120 cards: 10 collections x (6 C, 3 R, 2 E, 1 L)
COLLECTIONS = 10
COPIES_PER_LEVEL = {                                         # extra copies to go from level n to n+1 (n = 1..4)
    'C': [4, 8, 16, 30],  # 59 copies in all to Gold Leaf (level 5)
    'R': [3, 7, 13, 22],  # 46
    'E': [2, 4, 6, 10],   # 23
    'L': [1, 2, 4, 6],    # 14
}
RENOWN_PER_LEVEL = {'C': 1, 'R': 3, 'E': 8, 'L': 20}         # Renown per card level held
RENOWN_COLLECTION_FOUND = 25                                  # every card of a collection at level 1+
RENOWN_COLLECTION_GOLD = 50                                   # every card of a collection at level 5

# Crates: cards per crate and per-card rarity odds in percent. A 'guaranteed' slot has its own odds.
CRATES = {
    # free, earned by play
    'road':     {'cards': 3, 'odds': {'C': 70, 'R': 22, 'E': 6, 'L': 2},  'hours': 2,  'free': True},
    'goldroad': {'cards': 6, 'odds': {'C': 50, 'R': 32, 'E': 13, 'L': 5}, 'hours': 6,  'free': True},
    'lockbox':  {'cards': 4, 'odds': {'C': 58, 'R': 28, 'E': 10, 'L': 4}, 'hours': 4,  'free': True},
    'tote':     {'cards': 3, 'odds': {'C': 70, 'R': 22, 'E': 6, 'L': 2},  'hours': 2,  'free': True},
    'daily':    {'cards': 4, 'odds': {'C': 65, 'R': 25, 'E': 7, 'L': 3},  'hours': 0,  'free': True},
    'weekly':   {'cards': 8, 'odds': {'C': 60, 'R': 28, 'E': 9, 'L': 3},  'hours': 0,  'free': True,
                 'guaranteed': {'E': 80, 'L': 20}},
    # the Chest Shop: gems, 18+, only where allowed (design section 5.4)
    'orange':   {'cards': 24, 'odds': {'C': 60, 'R': 30, 'E': 8, 'L': 2},  'hours': 0,  'gems': 100},
    'gold':     {'cards': 48, 'odds': {'C': 45, 'R': 38, 'E': 13, 'L': 4}, 'hours': 0,  'gems': 300},
    'case':     {'cards': 61, 'odds': {'C': 40, 'R': 40, 'E': 15, 'L': 5}, 'hours': 0,  'gems': 500,
                 'guaranteed': {'L': 100}},
}
PITY = {'L': 30, 'E': 10}         # crates of 2+ cards opened in a row without one: the next crate's first card is it
COUNTER_PRICE = {'C': 1, 'R': 4, 'E': 15, 'L': 60}       # Card Counter: gems per copy of a card you choose
COUNTER_WEEKLY_CAP = {'C': 70, 'R': 28, 'E': 7, 'L': 2}     # copies the Counter offers a week (daily rotation)
GEMS_PER_DOLLAR_PACK = [(100, 0.99), (300, 2.99), (500, 4.99), (1000, 9.99), (2000, 19.99)]   # flat rate, no bonus gems
SPEEDUP_MIN_PER_GEM = 10          # "finish now": 1 gem per 10 minutes left, rounded up
SECOND_BAY_GEMS = 1000            # two crates unlock at once; free at house level 7

# House levels: (Renown, cash, miles, extra road gate, build hours). Level 1 is the keys (first visit).
HOUSE = [
    # L    Renown  cash     miles  gate                        build h
    (1,    0,      0,       0,     None,                       0),
    (2,    15,     1000,    40,    None,                       0.5),
    (3,    50,     2000,    120,   'pursuit3',                 2),
    (4,    110,    3500,    250,   None,                       4),
    (5,    200,    5500,    450,   'bothvenues',               8),
    (6,    330,    7500,    700,   None,                       12),
    (7,    500,    10500,   1000,  'regular1',                 16),
    (8,    720,    14000,   1400,  'heat5',                    24),
    (9,    950,    18000,   1900,  None,                       36),
    (10,   1250,   23000,   2500,  'regular2',                 48),
    (11,   1650,   29000,   3200,  None,                       60),
    (12,   2150,   36000,   4000,  'legend1+allfound',         72),
]
FREE_GEMS = {'daily_all3': 5, 'weekly': 20, 'level_up_per_level': 10, 'collection_found': 40, 'collection_gold': 100}

# Archetypes: play days a week, minutes driving and at venues on a play day, chance of each daily goal, Pursuit.
ARCHETYPES = {
    'casual':  {'days_per_week': 3, 'drive_min': 18, 'venue_min': 7,  'goal_p': 0.70, 'weekly_p': 0.40,
                'lockbox_per_day': 0.5, 'tote_p': 0.5, 'pursuit3_play': 4, 'heat5_play': 30},
    'engaged': {'days_per_week': 6, 'drive_min': 33, 'venue_min': 12, 'goal_p': 0.90, 'weekly_p': 0.85,
                'lockbox_per_day': 1.0, 'tote_p': 0.9, 'pursuit3_play': 2, 'heat5_play': 12},
    'devoted': {'days_per_week': 7, 'drive_min': 70, 'venue_min': 20, 'goal_p': 0.97, 'weekly_p': 0.97,
                'lockbox_per_day': 1.6, 'tote_p': 1.0, 'pursuit3_play': 1, 'heat5_play': 6},
}
# Driving economy (from the code, see design section 9): active miles per driving hour, Road Point multiplier on
# average, cash per active mile (8.05 distance pay + near misses, clean passes, speed bonus), goal cash.
ACTIVE_MPH = 90
RP_MULT = 1.15
VENUE_RP_PER_MIN, VENUE_RP_DAY_CAP = 0.5, 50
RP_PER_ROAD_CRATE = 25
GOLD_ROAD_EVERY = 10              # every 10th Road Crate is a Gold Road Crate
LOCKBOX_DAY_CAP = 2
CASH_PER_MILE = 12
GOAL_CASH, ALL3_CASH, STREAK_CASH_AVG = 140, 150, 80
WEEKLY_CASH = 533
MARKETER_CASH_PER_VENUE_MIN = 15  # half the venue minutes at Vega & Vinnie's, average of 10 and 30 a minute
EXISTING_CASH_SINKS = 1200 + 800  # the V&V membership and one Marina Teal, bought first
SLOTS_BY_LEVEL = {1: 2, 3: 3, 5: 4}
PORCH = 6                          # sealed crates waiting for a slot; past that a crate turns into 5 Renown

# spending rows: (dollars a month, how the gems are used). 'counter' = the Card Counter first, the card furthest from
# Gold Leaf; 'chests' = Collector's Cases from the Chest Shop (after the week's Legendary and Epic Counter offers)
SPEND = {'free': (0.0, 'counter'), '$4.99/mo chests': (4.99, 'chests'), '$9.99/mo chests': (9.99, 'chests'),
         '$9.99/mo counter': (9.99, 'counter'), '$29.99/mo chests': (29.99, 'chests'), '$29.99/mo counter': (29.99, 'counter'),
         '$99.99/mo chests (limit raised)': (99.99, 'chests')}
COUNTER_ONLY_ROWS = ('free', '$9.99/mo counter')
MAX_DAYS = 365 * 6

# ------------------------------------------------------------------------------------------------ invariants
def gems_for_dollars(d):
    """the gems a monthly budget buys, packs largest first, never over budget"""
    g, left = 0, round(d, 2)
    for gems, price in sorted(GEMS_PER_DOLLAR_PACK, key=lambda x: -x[1]):
        while left + 1e-9 >= price:
            g += gems; left = round(left - price, 2)
    return g

def crate_value(name):
    c = CRATES[name]; per = sum(c['odds'][r] / 100 * COUNTER_PRICE[r] for r in RARITIES)
    n = c['cards'] - (1 if 'guaranteed' in c else 0)
    v = n * per
    if 'guaranteed' in c: v += sum(c['guaranteed'][r] / 100 * COUNTER_PRICE[r] for r in c['guaranteed'])
    return v

def checks():
    out, ok = [], True
    for n, c in CRATES.items():
        s = sum(c['odds'].values())
        g = sum(c.get('guaranteed', {}).values()) if 'guaranteed' in c else 100
        good = abs(s - 100) < 1e-9 and abs(g - 100) < 1e-9
        ok &= good; out.append(f"odds sum {n}: {s} / guaranteed {g} {'ok' if good else 'FAIL'}")
    for n, c in CRATES.items():
        if 'gems' in c:
            v = crate_value(n); r = v / c['gems']
            good = 0.95 <= r <= 1.05 and c['gems'] % 100 == 0
            ok &= good; out.append(f"fair value {n}: {v:.1f} gems of Counter value for {c['gems']} gems = {r:.3f} {'ok' if good else 'FAIL'}")
    for gems, price in GEMS_PER_DOLLAR_PACK:
        rate = price / gems
        good = abs(rate - 0.0099) < 0.0002
        ok &= good; out.append(f"flat rate {gems} gems ${price}: ${rate:.5f} per gem {'ok' if good else 'FAIL'}")
    copies = sum(POOL[r] * (1 + sum(COPIES_PER_LEVEL[r])) for r in RARITIES)
    renown = sum(POOL[r] * 5 * RENOWN_PER_LEVEL[r] for r in RARITIES) + COLLECTIONS * (RENOWN_COLLECTION_FOUND + RENOWN_COLLECTION_GOLD)
    out.append(f"copies to Gold Leaf every card: {copies}; Renown at the top: {renown}; L12 needs {HOUSE[-1][1]}")
    ok &= HOUSE[-1][1] <= renown
    out.append(f"house cash in all: {sum(h[2] for h in HOUSE):,}; L12 miles: {HOUSE[-1][3]:,}; build hours in all: {sum(h[5] for h in HOUSE)}")
    return ok, out

# ------------------------------------------------------------------------------------------------ the model
class Run:
    def __init__(self, arch, spend, region, seed):
        self.a = ARCHETYPES[arch]; self.dollars, self.policy = spend; self.region = region   # region: 'shop' or 'counter'
        self.rng = random.Random(seed)
        self.cards = {r: [0] * POOL[r] for r in RARITIES}        # copies held per card (0 = not found)
        self.coll = {r: [i % COLLECTIONS for i in range(POOL[r])] for r in RARITIES}
        self.cash = -EXISTING_CASH_SINKS; self.miles = 0.0; self.rp_carry = 0.0; self.road_n = 0
        self.gems = 0; self.gems_bought = 0; self.dollars_spent = 0.0
        self.level = 1; self.build_left_h = 0.0; self.bays = 1
        self.queue = []                                          # sealed crates: [name, hours left]
        self.pity = {'L': 0, 'E': 0}; self.overflow = 0
        self.play_days = 0; self.venue_min = 0.0; self.found_paid = set(); self.gold_paid = set()
        self.counter_week = {r: 0 for r in RARITIES}
        self.day = 0; self.l12_day = None; self.gold_day = None; self.binding = {}; self.lastwhy = {}; self.level_day = {1: 0}
        self.free_gems_total = 0; self.cards_from = {'free': 0, 'gems': 0}

    # cards ---------------------------------------------------------------------------------------
    def need(self, r, i):
        held = self.cards[r][i]; return 1 + sum(COPIES_PER_LEVEL[r]) - held
    def level_of(self, r, i):
        held = self.cards[r][i]
        if held == 0: return 0
        lv, used = 1, 1
        for step in COPIES_PER_LEVEL[r]:
            if held >= used + step: lv += 1; used += step
            else: break
        return lv
    def open_cards(self, r):
        return [i for i in range(POOL[r]) if self.need(r, i) > 0]
    def give(self, r, src):
        order = [r] + [x for x in reversed(RARITIES[:RARITIES.index(r)])] + RARITIES[RARITIES.index(r) + 1:]
        for rr in order:            # a maxed-out rarity rolls down, then up (design 4.3)
            pool = self.open_cards(rr)
            if pool:
                i = self.rng.choice(pool); self.cards[rr][i] += 1; self.cards_from[src] += 1; return rr
        self.overflow += 1; return None
    def roll(self, odds):
        x = self.rng.random() * 100; acc = 0
        for r in RARITIES:
            acc += odds.get(r, 0)
            if x < acc: return r
        return 'C'
    def open_crate(self, name, src='free'):
        c = CRATES[name]; n = c['cards']; got = []
        for k in range(n):
            if k == 0 and n >= 2 and self.pity['L'] >= PITY['L']: r = 'L'
            elif k == 0 and n >= 2 and self.pity['E'] >= PITY['E']: r = 'E'
            elif k == n - 1 and 'guaranteed' in c: r = self.roll(c['guaranteed'])
            else: r = self.roll(c['odds'])
            got.append(self.give(r, src))
        if n >= 2:
            self.pity['L'] = 0 if 'L' in got else self.pity['L'] + 1
            self.pity['E'] = 0 if ('E' in got or 'L' in got) else self.pity['E'] + 1

    # renown and collections ----------------------------------------------------------------------
    def renown(self):
        t = 0
        for r in RARITIES:
            for i in range(POOL[r]): t += RENOWN_PER_LEVEL[r] * self.level_of(r, i)
        for k in range(COLLECTIONS):
            members = [(r, i) for r in RARITIES for i in range(POOL[r]) if self.coll[r][i] == k]
            if all(self.cards[r][i] > 0 for r, i in members):
                t += RENOWN_COLLECTION_FOUND
                if k not in self.found_paid: self.found_paid.add(k); self.free_gem(FREE_GEMS['collection_found'])
            if all(self.level_of(r, i) == 5 for r, i in members):
                t += RENOWN_COLLECTION_GOLD
                if k not in self.gold_paid: self.gold_paid.add(k); self.free_gem(FREE_GEMS['collection_gold'])
        return t + 5 * self.overflow
    def all_found(self): return all(c > 0 for r in RARITIES for c in self.cards[r])
    def all_gold(self): return all(self.level_of(r, i) == 5 for r in RARITIES for i in range(POOL[r]))
    def free_gem(self, n): self.gems += n; self.free_gems_total += n

    # the house -----------------------------------------------------------------------------------
    def gate_ok(self, gate):
        # the passport (progress.ts): Regular = every spot and 1 h at a venue, Local legend = 5 h. Venue time is split
        # evenly between Diamond Boulevard and Vega & Vinnie's (the V&V membership is bought first: EXISTING_CASH_SINKS)
        if gate is None: return True
        a, per_venue = self.a, self.venue_min / 2
        ok = {'pursuit3': self.play_days >= a['pursuit3_play'], 'heat5': self.play_days >= a['heat5_play'],
              'bothvenues': self.play_days >= 2, 'regular1': per_venue >= 60, 'regular2': per_venue >= 60}
        if gate == 'legend1+allfound': return per_venue >= 300 and self.all_found()
        return ok[gate]
    def try_level(self, renown):
        if self.build_left_h > 0 or self.level >= 12: return
        L, R, cash, miles, gate, hours = HOUSE[self.level]       # the next level's row (index = current level)
        why = [k for k, good in (('renown', renown >= R), ('cash', self.cash >= cash), ('miles', self.miles >= miles), ('gate', self.gate_ok(gate))) if not good]
        if why:
            self.lastwhy[L] = why; return
        self.binding[L] = self.lastwhy.get(L, ['nothing'])
        self.cash -= cash; self.build_left_h = hours; self.building = L
        # spenders finish builds with gems (1 gem per 10 min) when they have the gems
        if self.dollars > 0:
            cost = math.ceil(hours * 60 / SPEEDUP_MIN_PER_GEM)
            if self.gems >= cost: self.gems -= cost; self.build_left_h = 0; self.finish_build()
    def finish_build(self):
        self.level = self.building; self.level_day[self.level] = self.day; self.free_gem(FREE_GEMS['level_up_per_level'] * self.level)
        if self.level == 7: self.bays = 2
        if self.level == 12 and self.l12_day is None: self.l12_day = self.day
    def slots(self):
        s = 0
        for lv, n in SLOTS_BY_LEVEL.items():
            if self.level >= lv: s = n
        return s

    # a day -----------------------------------------------------------------------------------------
    def earn_crate(self, name):
        if CRATES[name]['hours'] == 0: self.open_crate(name); return
        if len(self.queue) >= self.slots() + PORCH: self.overflow += 1; return
        self.queue.append([name, CRATES[name]['hours']])
    def tick_queue(self, hours):
        for _ in range(int(hours)):
            for k in range(min(self.bays, len(self.queue))):
                self.queue[k][1] -= 1
            done = [q for q in self.queue if q[1] <= 0]
            for q in done: self.queue.remove(q); self.open_crate(q[0])
    def counter_buy(self, rarities, budget_floor=0):
        """the Card Counter: the card furthest from Gold Leaf in the first listed rarity that has an offer left"""
        bought = False
        while True:
            pick = None
            for r in rarities:
                if self.counter_week[r] < COUNTER_WEEKLY_CAP[r] and self.gems - COUNTER_PRICE[r] >= budget_floor and self.open_cards(r):
                    pick = r; break
            if not pick: return bought
            i = min(self.open_cards(pick), key=lambda j: self.cards[pick][j])
            self.gems -= COUNTER_PRICE[pick]; self.cards[pick][i] += 1; self.counter_week[pick] += 1; self.cards_from['gems'] += 1; bought = True
    def spend_gems(self):
        """The policies (design 9.2). Everyone: the week's Legendary and Epic offers at the Card Counter, the card furthest
        from Gold Leaf. 'chests' (where the Chest Shop is on): then Collector's Cases with the rest. 'counter' (and every
        free player): then the week's Rare and Common offers. Nobody buys the Second Bay or finishes timers here: they
        are conveniences and the timers never hold a typical day back (design 6.3), so the sim leaves them out."""
        # spenders keep back the gems that finish the next house build at once (1 gem per 10 minutes)
        keep = math.ceil(HOUSE[self.level][5] * 60 / SPEEDUP_MIN_PER_GEM) if self.dollars > 0 and self.level < 12 else 0
        self.counter_buy(['L', 'E'], keep)
        if self.region == 'shop' and self.policy == 'chests' and self.dollars > 0:
            while self.gems - keep >= CRATES['case']['gems']:
                self.gems -= CRATES['case']['gems']; self.open_crate('case', 'gems')
        else:
            self.counter_buy(['R', 'C'], keep)
    def step(self):
        a = self.a; self.day += 1
        if self.day % 7 == 1: self.counter_week = {r: 0 for r in RARITIES}
        if self.dollars > 0 and self.day % 30 == 1:
            g = gems_for_dollars(self.dollars); self.gems += g; self.gems_bought += g; self.dollars_spent += self.dollars
        play = self.rng.random() < a['days_per_week'] / 7
        if play:
            self.play_days += 1; self.venue_min += a['venue_min']
            miles = a['drive_min'] / 60 * ACTIVE_MPH
            self.miles += miles
            rp = miles * RP_MULT + min(VENUE_RP_DAY_CAP, a['venue_min'] * VENUE_RP_PER_MIN) + self.rp_carry
            while rp >= RP_PER_ROAD_CRATE:
                rp -= RP_PER_ROAD_CRATE; self.road_n += 1
                self.earn_crate('goldroad' if self.road_n % GOLD_ROAD_EVERY == 0 else 'road')
            self.rp_carry = rp
            lb = min(LOCKBOX_DAY_CAP, int(a['lockbox_per_day']) + (1 if self.rng.random() < a['lockbox_per_day'] % 1 else 0))
            for _ in range(lb): self.earn_crate('lockbox')
            if self.rng.random() < a['tote_p']: self.earn_crate('tote')
            goals = sum(1 for _ in range(3) if self.rng.random() < a['goal_p'])
            self.cash += miles * CASH_PER_MILE + goals * GOAL_CASH + STREAK_CASH_AVG + a['venue_min'] / 2 * MARKETER_CASH_PER_VENUE_MIN
            if goals == 3: self.cash += ALL3_CASH; self.open_crate('daily'); self.free_gem(FREE_GEMS['daily_all3'])
        if self.day % 7 == 0 and self.rng.random() < a['weekly_p']:
            self.cash += WEEKLY_CASH; self.open_crate('weekly'); self.free_gem(FREE_GEMS['weekly'])
        self.tick_queue(24)
        if self.build_left_h > 0:
            self.build_left_h -= 24
            if self.build_left_h <= 0: self.build_left_h = 0; self.finish_build()
        self.spend_gems()
        self.try_level(self.renown())
        if self.gold_day is None and self.level == 12 and self.all_gold(): self.gold_day = self.day

def run(arch, spend, region, seed):
    r = Run(arch, SPEND[spend], region, seed)
    while r.day < MAX_DAYS and (r.l12_day is None or r.gold_day is None): r.step()
    return r

class Summary:
    def __init__(self, r):
        self.l12_day, self.gold_day, self.dollars_spent, self.free_gems_total = r.l12_day, r.gold_day, r.dollars_spent, r.free_gems_total
        self.cards_from, self.binding, self.level_day = r.cards_from, r.binding, r.level_day

def run_summary(args):
    return Summary(run(*args))

def pct(xs, p):
    xs = sorted(xs); k = (len(xs) - 1) * p; f = math.floor(k); c = math.ceil(k)
    return xs[f] if f == c else xs[f] + (xs[c] - xs[f]) * (k - f)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--runs', type=int, default=300); ap.add_argument('--seed', type=int, default=20261216)
    ap.add_argument('--check', action='store_true'); ap.add_argument('--json', action='store_true')
    o = ap.parse_args()
    ok, lines = checks()
    print('## Invariant checks'); [print('- ' + l) for l in lines]; print(f"- all: {'PASS' if ok else 'FAIL'}\n")
    if o.check: sys.exit(0 if ok else 1)
    rows, timelines = [], {}
    for region in ['shop', 'counter']:
        for arch in ARCHETYPES:
            for spend in SPEND:
                if region == 'counter' and spend not in COUNTER_ONLY_ROWS: continue
                l12, gold, dollars, fg, cf, last12 = [], [], [], [], [], {}
                lv = {L: [] for L in range(2, 13)}
                with ProcessPoolExecutor() as ex:
                    results = list(ex.map(run_summary, [(arch, spend, region, o.seed + k) for k in range(o.runs)]))
                for r in results:
                    l12.append((r.l12_day or MAX_DAYS) / 7); gold.append((r.gold_day or MAX_DAYS) / 7)
                    dollars.append(r.dollars_spent); fg.append(r.free_gems_total)
                    cf.append(r.cards_from['gems'] / max(1, r.cards_from['free'] + r.cards_from['gems']))
                    w = '+'.join(sorted(r.binding.get(12, ['not reached'])))
                    last12[w] = last12.get(w, 0) + 1
                    for L in lv: lv[L].append(r.level_day.get(L, MAX_DAYS) / 7)
                timelines[(region, arch, spend)] = {L: statistics.median(v) for L, v in lv.items()}
                rows.append({'region': region, 'archetype': arch, 'spend': spend,
                             'l12_med': statistics.median(l12), 'l12_p10': pct(l12, .1), 'l12_p90': pct(l12, .9),
                             'gold_med': statistics.median(gold), 'gold_p10': pct(gold, .1), 'gold_p90': pct(gold, .9),
                             'dollars_med': statistics.median(dollars), 'free_gems_med': statistics.median(fg),
                             'paid_card_share': statistics.median(cf),
                             'l12_last': ', '.join(f"{k} {v * 100 // o.runs}%" for k, v in sorted(last12.items(), key=lambda kv: -kv[1]))})
    if o.json: print(json.dumps(rows, indent=1)); return
    print(f"## Results ({o.runs} runs per row, seed {o.seed}; weeks from the first visit)\n")
    print('| Rule | Player | Spending | L12 Landmark, weeks: median (p10 to p90) | Gold Leaf top, weeks: median (p10 to p90) | $ spent to the top | Free gems earned | Cards from gems | What L12 waited on last |')
    print('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for x in rows:
        reg = 'Chest Shop (US 18+)' if x['region'] == 'shop' else 'Counter only'
        print(f"| {reg} | {x['archetype']} | {x['spend']} | {x['l12_med']:.0f} ({x['l12_p10']:.0f} to {x['l12_p90']:.0f}) | {x['gold_med']:.0f} ({x['gold_p10']:.0f} to {x['gold_p90']:.0f}) | ${x['dollars_med']:.0f} | {x['free_gems_med']:.0f} | {x['paid_card_share']*100:.0f}% | {x['l12_last']} |")
    print('\n## Median week each house level is reached (Chest Shop rule)\n')
    keys = [k for k in timelines if k[0] == 'shop' and k[2] in ('free', '$9.99/mo chests', '$29.99/mo chests')]
    print('| Player | Spending | ' + ' | '.join(f'L{L}' for L in range(2, 13)) + ' |')
    print('| --- | --- | ' + ' | '.join('---' for _ in range(2, 13)) + ' |')
    for k in keys:
        t = timelines[k]; print(f"| {k[1]} | {k[2]} | " + ' | '.join(f"{t[L]:.1f}" for L in range(2, 13)) + ' |')

if __name__ == '__main__':
    main()
