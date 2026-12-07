"""Lumevina · The First 90 Days — a companion to the Growth Blueprint.

The road to a spa that pays for itself: the milestones, the thirteen weeks to
get there, where new clients come from, the talent search alongside it, and
what comes after day 90. The math behind every number sits in an appendix
(print) and a "Play with it" section of calculators (web).

Builds two files from one set of content, in the Growth Blueprint's design
(its CSS is read straight from ../blueprint/build.py, so the two never drift):
  web.html   — scrolling page with a live calculator
  print.html — ten Letter pages (five of plan, five of appendix), printed to PDF

Run:  python3 build.py OUTDIR
"""
import ast, base64, json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BP = os.path.join(HERE, "..", "blueprint")
OUT = sys.argv[1] if len(sys.argv) > 1 else HERE


def bp_css():
    """BASE / WEB / PRINT CSS from the Growth Blueprint, without running it."""
    tree = ast.parse(open(os.path.join(BP, "build.py")).read())
    out = {}
    for node in tree.body:
        if (isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name)
                and node.targets[0].id in ("BASE_CSS", "WEB_CSS", "PRINT_CSS")):
            out[node.targets[0].id] = ast.literal_eval(node.value)
    return out


CSS = bp_css()
FONT = base64.b64encode(open(os.path.join(BP, "inter-var.woff2"), "rb").read()).decode()

# ─────────────────────────── the numbers ───────────────────────────
WORDS = {10: "Ten", 11: "Eleven", 12: "Twelve", 13: "Thirteen", 14: "Fourteen", 15: "Fifteen", 16: "Sixteen",
         17: "Seventeen", 18: "Eighteen", 19: "Nineteen", 20: "Twenty", 21: "Twenty-one", 22: "Twenty-two"}
money = lambda n: "${:,}".format(int(round(n)))
# Monthly bills: what it costs to keep the doors open, before anyone books.
# Estimates to check against Evelyn's real statements, set 5–10% above the
# first guesses for headroom, plus what a business normally pays to keep a
# site, app and books running.
BILLS = [("Room · suite rent and utilities", 1400),
         ("Insurance and license", 65),
         ("Website and app care", 200),     # a normal care plan runs $150–$500 a month
         ("Hosting, database, texts, domain and email", 65),
         ("Marketing · Instagram and chair cards", 160),
         ("Bookkeeping and tax prep, spread monthly", 50),
         ("Laundry and small supplies", 60)]
BILLS_TOTAL = sum(v for _, v in BILLS)

DUES = round(0.85 * 175 + 0.15 * 240, 2)   # plan mix: most on Glow $175 (custom or acne), about 1 in 7 on Glow Premium $240 (Dec 3 2026)
FEE = round(DUES * 0.029 + 0.30, 2)
SUPPLIES = 16.0                    # product used in the member's monthly facial
PERKS = 5.5                        # 10% off the shelf, 15% off add-ons, averaged per member
KEPT = DUES - FEE - SUPPLIES - PERKS
FLOOR = math.ceil(BILLS_TOTAL / KEPT)
ARTIST_PERK = 6.0                  # members' 10% with artists, paid by Lumevina, once artists join
FLOOR_WITH_ARTISTS = math.ceil(BILLS_TOTAL / (KEPT - ARTIST_PERK))
PLAN = 20                           # the plan by day 90 (month 3): 20, the Growth Blueprint's target
PLAN_ROOM = PLAN - FLOOR            # room above the floor for a cancellation or a slow month
MONTH6 = 50                        # the plan by month 6, the Growth Blueprint's target
PAY = [3000, 4000, 5000]           # Evelyn's monthly pay, before taxes: members for dues to cover the business and her pay
PAY_DEFAULT = 4000
pay_members = lambda pay: math.ceil((BILLS_TOTAL + pay) / KEPT)

MEMBER = [("Average dues · the plan mix", "$%d" % round(DUES), "Most on Glow $175 · about 1 in 7 on Glow Premium $240"),
          ("Card fee", "−$%.2f" % FEE, "2.9% + 30¢"),
          ("Supplies for the monthly facial", "−$%d" % SUPPLIES, "Backbar product used in the treatment"),
          ("Member perks", "−$%.2f" % PERKS, "10% off the shelf and 15% off add-ons, averaged")]

LADDER = [5, FLOOR, PLAN, 30, 40, MONTH6]

ONE_TIME = [("Attorney consult", "about $480", "Pilot terms, month 2"),
            ("Chair cards", "$65", "A member card for the treatment room"),
            ("Welcome rewards", "$10 each", "Not in the total: only when a new client uses one on a first $75+ booking")]
ONE_TIME_TOTAL = 480 + 65

# Day 1 is launch day: Thursday, December 3, 2026 (the site, live payments, booking on Lumevina and the
# Glow Membership all open together, and clients start signing up that day). Day 90 is Tuesday, March 2, 2027.
import datetime as _dt
DAY1 = _dt.date(2026, 12, 3)
DAY90 = DAY1 + _dt.timedelta(days=89)
fmt_d = lambda d: d.strftime("%b ") + str(d.day)
wk = lambda a, b: "%s – %s" % (fmt_d(DAY1 + _dt.timedelta(days=7 * (a - 1))), fmt_d(min(DAY90, DAY1 + _dt.timedelta(days=7 * b - 1))))
# Members by the end of each week, weeks 0–13 (day 90 ≈ the end of week 13). The setup weeks are done, so
# the same weekly pace as before starts in week 1, three weeks sooner, then about one a week.
LIKELY = [0, 3, 5, 7, 9, 11, 13, 15, 17, 18, 20, 21, 22, 23]
LOW = [0, 1, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15]
HIGH = [0, 5, 7, 9, 11, 14, 17, 19, 22, 24, 26, 27, 28, 29]
FLOOR_WEEK = next(i for i, v in enumerate(LIKELY) if v >= FLOOR)
_cum, PAYBACK_WEEK = 0.0, None
for _w in range(1, 14):
    _cum += max(0.0, LIKELY[_w] * KEPT - BILLS_TOTAL) * 12 / 52.0      # a month's surplus, per week
    if _cum >= ONE_TIME_TOTAL:
        PAYBACK_WEEK = _w
        break
PAYBACK = ('week %d (%s)' % (PAYBACK_WEEK, fmt_d(DAY1 + _dt.timedelta(days=7 * PAYBACK_WEEK - 1)))) if PAYBACK_WEEK else 'month 4'

PACE = [("Week 1 · " + wk(1, 1), "Day 1, Thursday December 3: the site, live payments, booking on Lumevina and the Glow Membership open together, and GlossGenius online booking goes off. Her GlossGenius client list is imported and invited the same day. A text and email to every client and an Instagram post, and clients start signing up that day: a free profile earns a $10 welcome reward toward a first $75+ booking or order. From then on Evelyn runs the site herself from Studio: hours, days off, moving a client, prices, services, wording and photos.", LIKELY[1]),
        ("Week 2 · " + wk(2, 2), "The first members. Each one’s next facial is booked before she leaves, and Evelyn texts her 20 most loyal clients herself.", LIKELY[2]),
        ("Weeks 3–6 · " + wk(3, 6), "The offer after every facial, next month booked on the spot. Gift certificates for the holidays, and the membership as a gift.", LIKELY[6]),
        ("Weeks 7–9 · " + wk(7, 9), "New year, new routine: the offer after every facial keeps going; one in eight says yes.", LIKELY[9]),
        ("Weeks 10–13 · " + wk(10, 13), "Win-back texts to clients not seen in 60 days, with the member price as the reason to return. Members refer a friend: $15 off for them, 300 Glow Points ($15) for the member. Valentine’s gift certificates.", LIKELY[13])]

SOURCES = [("Launch week", "Launch-day text, email and Instagram, and Evelyn’s 20 most loyal clients", 5),
           ("In the chair, after every facial", "About 1 in 8 of the facial clients offered", 7),
           ("Win-back texts", "Clients not seen in 60+ days", 4),
           ("New clients", "Google, reviews, gift certificates, neighbors", 2),
           ("Member referrals", "$15 off for the friend; 300 Glow Points ($15) when their first visit is done", 2)]

SCRIPT = ("The offer, in the chair",
          "“Your skin renews about every four weeks. As a member it’s $175 a month instead of $200 a visit, and I’ll hold your spot for next month. Want me to book it now?”")

BEHIND = [("Personal invites", "Evelyn texts her 20 most loyal clients herself. Nothing converts like her."),
          ("A member week", "Anyone who joins that week gets a free LED add-on. It costs time, not product."),
          ("Double referrals", "Members who bring a friend that week get 600 Glow Points ($30) instead of 300 ($15)."),
          ("Don’t", "Cut the dues or run a membership sale. It teaches clients to wait for a deal.")]

TALENT = [("Weeks 1–4 · " + wk(1, 4), "Build the list", "Ask every client who does their lashes, brows and nails. Save the name, the Instagram, and how many clients mentioned her. Goal: 15 names."),
          ("Weeks 5–8 · " + wk(5, 8), "Get to know them", "Follow and book the top five as a client. Coffee with three: their business, not a deal yet. The one-hour attorney consult on pilot terms."),
          ("Weeks 9–13 · " + wk(9, 13), "Pick two", "The two whose clients overlap most with Evelyn’s. The one-page pilot offer drafted and ready for day 90.")]

GATE = [{"tag": "Day 90 · %d or more members" % FLOOR, "big": "Sign two artists", "hl": True,
         "sub": "Offer the pilot to your best two in months 4–5, live by month 6.",
         "inc": ["Free for 90 days, then 12% on bookings through Lumevina",
                 "Members save 10% with them, and Lumevina pays it",
                 "Their clients earn Glow Points to spend with them or with Evelyn"]},
        {"tag": "Day 90 · under %d members" % FLOOR, "big": "Keep talking", "hl": False,
         "sub": "Sign nothing yet. The list stays warm while members catch up.",
         "inc": ["Thirty more days of the member push",
                 "Use the levers: personal invites, a member week",
                 "Check again at day 120"]}]

WHY_FIRST = ("Why members first", "An artist signs for clients. %s members who save 10%% with her are %s reasons to say yes, and they’re the pitch at every coffee."
             % (WORDS[PLAN], WORDS[PLAN].lower()))

ENGINE_M = [("Months 4–6", "About %s new members a month" % {8: "eight", 9: "nine", 10: "ten", 11: "eleven", 12: "twelve"}.get(round((MONTH6 - PLAN) / 3.0), "ten"), "%d members" % MONTH6),
            ("Month 6", "Dues about %s a month, with this much left for Evelyn’s pay" % money(round(MONTH6 * DUES, -1)), "+$%s" % "{:,}".format(int(round(MONTH6 * KEPT - BILLS_TOTAL, -1)))),
            ("Year 1", "Hold at %d: new members replace any who leave" % MONTH6, "%d members" % MONTH6),
            ("Room check", "50 members is about 12 facials a week", "¼ of open hours")]
ENGINE_T = [("Months 4–5", "Sign the two pilot artists, if day 90 passed", "2 artists"),
            ("Month 6", "The pilot goes live, free for 90 days, then 12%", "Pilot live"),
            ("Month 12", "Go or no-go: 15% of their clients book Evelyn", "The gate"),
            ("Year 2", "The Collective: lease signed, pilot artists pick first", "6–8 artists")]

# ─────────────────────────── if product leads ───────────────────────────
# Five facials a week, and a monthly product subscription (the Glow Routine) does the rest.
FPW = 5                                    # facials a week
F_AVG = round(0.85 * 200 + 0.15 * 250, 2)  # average facial at today's prices (Dec 2 2026): the Custom Facial $200 for most, a first visit $250 for about 1 in 7
F_MONTH = FPW * 52 / 12.0
F_KEPT_EACH = F_AVG - (F_AVG * 0.029 + 0.30) - SUPPLIES
F_SALES, F_KEPT = F_MONTH * F_AVG, F_MONTH * F_KEPT_EACH
F_LEFT = F_KEPT - BILLS_TOTAL              # left for Evelyn's pay from facials alone
R_PRICE = 75.0                             # Glow Routine, a month
R_COGS = 0.50                              # wholesale is usually about half the price
R_SHIP = 4.0                               # shipping and packaging, averaged (many pick up at a visit)
R_FEE = round(R_PRICE * 0.029 + 0.30, 2)
R_KEPT = R_PRICE * (1 - R_COGS) - R_FEE - R_SHIP
subs_for_pay = lambda pay: max(0, math.ceil((pay - F_LEFT) / R_KEPT))
PL_CHAIR = [("Facials a month", "about %d" % round(F_MONTH), "%d a week, Tuesday to Saturday" % FPW),
            ("Sales", money(round(F_SALES, -1)), "At about %s a visit" % money(F_AVG)),
            ("Kept after supplies and card fees", money(round(F_KEPT, -1)), "About $%d of every $100" % int(F_KEPT_EACH / F_AVG * 100)),
            ("Business bills", "−" + money(BILLS_TOTAL), "The same bills as page 2")]
PL_SUB = [("Glow Routine, a month", money(R_PRICE), "The Glow tier. Clear is $85 and Ageless $95, so these figures are the floor"),
          ("Product cost", "−$%.2f" % (R_PRICE * R_COGS), "Wholesale is usually about half the price"),
          ("Card fee", "−$%.2f" % R_FEE, "2.9% + 30¢"),
          ("Shipping and packaging", "−$%d" % R_SHIP, "Averaged: many pick up at a visit")]
PL_GOALS = [("Pay Evelyn $3,000 a month", subs_for_pay(3000), "Facials plus subscribers"),
            ("Pay Evelyn $4,000 a month", subs_for_pay(4000), "Facials plus subscribers"),
            ("Outsell the facials", math.ceil(F_SALES / R_PRICE), "More product sales than facial sales"),
            ("Out-earn the facials", math.ceil(F_KEPT / R_KEPT), "More kept from product than from facials")]
PL_HOW = [("Cap the facial spots", "12 facial memberships with a waitlist. Her time is the scarce thing, so facials can price up again."),
          ("Every facial ends with a routine", "The chair is where subscribers start: five facials a week become new routines."),
          ("The Glow Routine, from $%d" % R_PRICE, "Glow, Clear or Ageless at $75, $85 or $95: Evelyn’s pick of refills and a daily skin supplement, a seasonal update, a 15-minute video check-in each quarter, 10% off facials."),
          ("Start without inventory", "A practitioner dispensary ships supplements for you at a lower margin. Buy the steady sellers wholesale once they prove out."),
          ("Check before selling supplements", "Seller’s permit and sales tax, insurance that covers products, the brand’s own wording, and a doctor’s OK in pregnancy or on medication."),
          ("Expect more cancelling", "Plan for about 1 in 10 subscribers a month until real numbers arrive, so the chair and the site keep bringing new ones.")]

# ─────────────────────────── three ways to run it ───────────────────────────
# The same pay for Evelyn, with the money coming mostly from facials, half and
# half, or mostly from product. share = facials' part of all sales.
MODE_PAY = 4000
MODES = [
    {"id": "facials", "name": "Facials lead", "share": 0.8, "tag": "About 80% of sales from facials",
     "do": [("In the chair", "The Glow Membership at every facial; the routine as a take-home."),
            ("On the site", "Leads with facials and the membership. The Glow Routine sits in the shop."),
            ("Evelyn’s week", "Facial slots open Tuesday to Saturday."),
            ("Stock", "Shelf products for retail. No supplement stock."),
            ("Watch", "Members and facial bookings.")]},
    {"id": "even", "name": "50/50", "share": 0.5, "tag": "Half from facials, half from product",
     "do": [("In the chair", "Every facial ends with both: the membership or the routine, whichever fits."),
            ("On the site", "The membership and the Glow Routine side by side."),
            ("Evelyn’s week", "Four chair days, one day for boxes, check-ins and posts."),
            ("Stock", "Best sellers bought wholesale; supplements through a dispensary."),
            ("Watch", "The split: keep each side between 40% and 60%.")]},
    {"id": "product", "name": "Product leads", "share": 0.3, "tag": "About 70% of sales from product",
     "do": [("In the chair", "Facials become the premium spot: 12 member spots and a waitlist. Every facial starts a routine."),
            ("On the site", "Leads with the Glow Routine. Facials shown as limited."),
            ("Evelyn’s week", "Two or three chair days. The rest for video check-ins, posts and packing."),
            ("Stock", "Routine products wholesale, with 30 to 45 days on the shelf."),
            ("Watch", "Subscribers, and cancellations under 1 in 10 a month.")]}]


def solve(share, pay=MODE_PAY):
    """facials a month and subscribers for a pay goal and a sales split"""
    r = (R_PRICE / F_AVG) * share / (1 - share)           # facials per subscriber
    subs = (BILLS_TOTAL + pay) / (F_KEPT_EACH * r + R_KEPT)
    return r * subs, subs


for m in MODES:
    fm, sb = solve(m["share"])
    m.update(fpw=fm * 12 / 52, subs=math.ceil(sb), hours=fm * 12 / 52 * 1.25,
             fsales=fm * F_AVG, rsales=math.ceil(sb) * R_PRICE)

# ─────────────────────────── build your month ───────────────────────────
CHAIR_MAX = 30                      # facials a week one person can do: six a day, five days (the Growth Blueprint's ceiling)
R_COST_ABS = R_PRICE * R_COGS       # what the box costs; a premium price doesn't change it


def kf(price):
    return price - (price * 0.029 + 0.30) - SUPPLIES


def ks(price):
    return price - R_COST_ABS - (price * 0.029 + 0.30) - R_SHIP


def solve_mix(sf, pay, up=0.0):
    """facials a month and subscribers for a pay goal; sf = facials' share of sales, up = premium price"""
    pf, pr = F_AVG * (1 + up), R_PRICE * (1 + up)
    k = BILLS_TOTAL + pay
    if sf >= 0.999:
        return k / kf(pf), 0.0
    if sf <= 0.001:
        return 0.0, k / ks(pr)
    r = (pr / pf) * sf / (1 - sf)
    subs = k / (kf(pf) * r + ks(pr))
    return r * subs, subs


CHAIR_TOP = CHAIR_MAX * 52 / 12.0 * kf(F_AVG) - BILLS_TOTAL      # the most the chair alone can pay Evelyn
GRID_PAY = [3000, 4000, 6000, 8000, 12000, 16000, 20000]
GRID_MIX = [(1.0, "All facials"), (0.8, "80 / 20"), (0.5, "50 / 50"), (0.2, "20 / 80"), (0.0, "All product")]
PREM = [0.0, 0.1, 0.2, 0.3]
PREM_WHY = [("The app, on the App Store", "Book in one tap, flash openings first, the magic mirror, the routine and the next box, all on her phone."),
            ("First in line", "Members book first, get the waitlist first, and hear about openings 48 hours early."),
            ("Evelyn, personally", "She picks every routine, answers questions the same day, and does a video skin check each quarter."),
            ("Raise it well", "Tie it to the app’s launch, give 30 days’ notice, and keep current members at their price.")]
CEIL_NOTES = [("One chair has a ceiling", "About %d facials a week is the most one person can do well. All facials, that tops out near %s a month for Evelyn, and every extra dollar costs more of her hours."
               % (CHAIR_MAX, money(round(CHAIR_TOP, -2)))),
              ("Subscribers don’t", "A box ships the same to Woodland Hills or Sacramento. Across California, and later the country, the only limit is packing, and that can be handed off."),
              ("So the mix is the lever", "Facials earn the most per hour and build trust; product scales without her hands. Past the chair’s ceiling, product and artists are the only ways up.")]

# ─────────────────────────── banked facials and extra days ───────────────────────────
# Members can bank a month's facial (two at most). The dues are already in, but the
# facial is still owed, so busy months can need a day that's normally off.
BANK_MEMBERS = PLAN                 # members at day 90
BANK_RATE = 0.15                    # members who bank their facial in a given month
BANK_CARRY = 2                      # banked facials are usually used within about two months
DAY_SLOTS = 6                       # facials in one extra day, the same six as a regular day
FILL = 0.8                          # how full an extra day gets, beyond the banked facials
MEMBER_VALUE = 200                  # what a member facial is worth at today's prices (the Custom Facial)
EXTRA = [(0, "No extra days"), (26 / 12.0, "A Monday every other week"), (52 / 12.0, "A Monday every week")]


def bank_math(members, rate, days):
    owed = min(members * 2, members * rate * BANK_CARRY)
    back = members * rate                                  # banked facials coming back each month
    slots = days * DAY_SLOTS
    used = min(slots, back)
    open_ = slots - used
    extra = open_ * FILL * kf(F_AVG)
    weeks = owed / (slots * 12 / 52.0) if slots else None
    return owed, back, slots, used, open_, extra, weeks


BANK_NOTES = [("Money held, not earned", "Dues come in when they&rsquo;re paid, but a banked facial is still owed. The dashboard&rsquo;s Facials owed tile tracks them, so the books never mistake held money for spare money."),
              ("They come back in busy months", "Holidays, weddings and summer are when members cash in. Two banked facials per member is the most that builds up: at two, billing holds until one is booked. So %d members can owe about %d at the very most." % (PLAN, PLAN * 2)),
              ("Open a day off when it builds", "When facials owed pass about 10, two days of work, open a Monday every other week until they&rsquo;re cleared. The open slots after that are new money.")]

FLIP_WHEN = [("Toward product", "Product sales beat facial sales two months running, the facial book has a waitlist, or Evelyn wants fewer chair hours."),
             ("Toward facials", "Routine cancellations run over 1 in 10 a month, product keeps less than $40 of every $100, or facial demand outgrows the open slots."),
             ("One step at a time", "Go through 50/50 first and hold it a month. Members keep their plans and subscribers keep their boxes either way.")]
FLIP_HOW = [("The numbers", "Bookkeeping’s Coming in shows the split: services and dues against retail."),
            ("The site", "Swap which offer leads: the top of the page, the nudge card, the shop."),
            ("The chair", "Change the offer at the end of each facial."),
            ("Stock", "Raise or lower reorder levels on the dashboard."),
            ("Evelyn’s week", "Open or close facial slots in the booking calendar.")]

SCORE = [("Members", "Against the plan: %d by day 90 (%s)" % (PLAN, fmt_d(DAY90))),
         ("New clients", "Two a week by week 6 (" + fmt_d(DAY1 + _dt.timedelta(days=41)) + ")"),
         ("Say-yes rate", "Offered at every facial; 1 in 8 or better"),
         ("Cancellations", "Fewer than 1 in 20 a month"),
         ("Talent list", "15 names by week 4 (" + fmt_d(DAY1 + _dt.timedelta(days=27)) + ")")]

# ─────────────────────────── the story up front ───────────────────────────
ROADMAP = [(fmt_d(DAY1), "Launch", "Day 1: live payments, booking on Lumevina and the Glow Membership open together.", True),
           (fmt_d(DAY1) + " – " + fmt_d(DAY90), "Members", "The offer after every facial, and new clients from Google, reviews and referrals.", True),
           ("Alongside", "Talent", "A list of 15 lash, brow and nail artists. Coffee with three, pick two.", True),
           ("Months 4–12", "Artists", "Two artists try Lumevina free for 90 days. Members save 10% with them.", False),
           ("Year 1", "The network", "Go or no-go: their clients start booking Evelyn, or not.", False),
           ("Year 2", "The house", "The Lumevina Collective: a shared space and 6 to 8 artists.", False)]
MONTH6_LEFT = round(MONTH6 * KEPT - BILLS_TOTAL, -1)
MILES = [(5, "Week 2", "The first five", "The first members, each with next month already booked.", False),
         (FLOOR, "Week %d" % FLOOR_WEEK, "Lumevina pays for itself", "Dues cover every business bill before the month starts. Everything else she books is hers.", True),
         (PLAN, "By " + fmt_d(DAY90), "The day-90 goal", "Room for a cancellation or a slow month, and the signal to offer two artists the pilot.", False),
         (MONTH6, "Month 6", "Dues pay Evelyn too", "About %s a month left from dues after the bills, before the month’s first facial." % money(MONTH6_LEFT), False)]

NEW_GOAL = 2                       # new clients a week by week 6
NEW_CLIENTS = [("Google, first", "Claim the Google Business Profile: hours, photos, and a Book button straight to Lumevina. Most “facial near me” searches end there."),
               ("25 reviews by day 90", "A text with the review link the day after every facial. Reviews are what get a stranger to book."),
               ("Referrals that pay", "Every client has a code: the friend gets $15 off a first visit, and the client gets 300 Glow Points ($15) when it’s done. Members hear it at every visit."),
               ("One result a week", "A before-and-after, with permission, on Instagram and the Google profile, with the New Client price on it."),
               ("Gift certificates", "Every certificate puts someone new in the chair. Push them now for the holidays, then before Valentine’s Day and Mother’s Day."),
               ("Neighbors", "Chair cards with a first-visit offer at a nearby salon, gym, yoga studio or bridal shop, and send clients their way too.")]
NEW_PATH = ("New client, new member", "A new client hears about the membership at her first visit and gets the offer at her second, once she’s seen her skin change. That’s when she says yes.")

money = lambda n: "${:,}".format(int(round(n)))


# ─────────────────────────── graphics ───────────────────────────
def pace_svg():
    X0, X1, Y0, Y1, YMAX = 48, 784, 262, 26, 30
    x = lambda w: X0 + (X1 - X0) * w / 13.0
    y = lambda v: Y0 - (Y0 - Y1) * v / YMAX
    ws = range(14)
    p = ['<svg class="chart pace" viewBox="0 0 800 300" role="img" aria-label="Members by week, first 90 days. '
         'The plan reaches %d members by week %d, when Lumevina pays for itself, and %d by day 90. The range runs from %d to %d."'
         '>' % (FLOOR, FLOOR_WEEK, PLAN, LOW[-1], HIGH[-1])]
    for i, (a, b, name) in enumerate(((0, 2, "Launch"), (2, 6, "Holidays"), (6, 9, "In the chair"), (9, 13, "Win-back and referrals"))):
        p.append('<rect x="%.1f" y="%d" width="%.1f" height="%d" class="st st%d"/>' % (x(a), Y1 - 8, x(b) - x(a), Y0 - Y1 + 8, i % 2))
        p.append('<text x="%.1f" y="%d" class="stl">%s</text>' % (x(a) + 8, Y1 + 8, name))
    for v in (5, 10, 15, 20, 25):
        p.append('<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" class="grid"/>' % (X0, X1, y(v), y(v)))
        p.append('<text x="%d" y="%.1f" class="yl">%d</text>' % (X0 - 10, y(v) + 4, v))
    p.append('<line x1="%d" x2="%d" y1="%d" y2="%d" class="base"/>' % (X0, X1, Y0, Y0))
    for w, lab in ((0, fmt_d(DAY1)), (4, fmt_d(DAY1 + _dt.timedelta(days=28))), (8, fmt_d(DAY1 + _dt.timedelta(days=56))), (13, fmt_d(DAY90))):
        anchor = "start" if w == 0 else ("end" if w == 13 else "middle")
        p.append('<text x="%.1f" y="%d" class="xl" text-anchor="%s">%s</text>' % (x(w), Y0 + 22, anchor, lab))
    hi = " ".join("%.1f,%.1f" % (x(w), y(HIGH[w])) for w in ws)
    lo = " ".join("%.1f,%.1f" % (x(w), y(LOW[w])) for w in reversed(ws))
    p.append('<polygon class="band" points="%s %s"/>' % (hi, lo))
    # the floor: dues pay every bill
    p.append('<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" class="floor"/>' % (X0, X1, y(FLOOR), y(FLOOR)))
    p.append('<text x="%.1f" y="%.1f" class="floorl">Pays for itself · %d members</text>' % (x(0.2), y(FLOOR) - 8, FLOOR))
    p.append('<path class="likely" pathLength="1" d="M%s"/>' % " L".join("%.1f,%.1f" % (x(w), y(LIKELY[w])) for w in ws))
    fx, fy = x(FLOOR_WEEK), y(LIKELY[FLOOR_WEEK])
    p.append('<circle class="cross" cx="%.1f" cy="%.1f" r="4.5"/>' % (fx, fy))
    p.append('<text class="crossl" x="%.1f" y="%.1f" text-anchor="middle">Week %d: pays for itself</text>' % (fx, fy + 24, FLOOR_WEEK))
    ex, ey = x(13), y(LIKELY[13])
    p.append('<circle class="endpt" cx="%.1f" cy="%.1f" r="5"/>' % (ex, ey))
    p.append('<text class="endl" x="%.1f" y="%.1f" text-anchor="end">%d by day 90</text>' % (ex - 12, ey - 14, PLAN))
    p.append('</svg>')
    return "".join(p)


def lanes_svg():
    X0, X1 = 104, 784
    x = lambda m: X0 + (X1 - X0) * m / 24.0
    L1T, L1B = 26, 118                 # members lane, top/bottom
    ym = lambda v: L1B - (L1B - L1T) * v / 50.0
    B1, B2 = 150, 180                  # talent bars
    p = ['<svg class="chart lanes" viewBox="0 0 800 246" role="img" aria-label="After day 90, two engines. Members grow '
         'from %d at day 90 to %d by month 6, then hold there. Talent: build the list to day 90, sign two artists in months 4 to 5, '
         'the pilot runs to month 12, then the Collective in year 2.">' % (PLAN, MONTH6)]
    p.append('<text x="0" y="%d" class="lanel">Members</text>' % ((L1T + L1B) // 2 + 4))
    p.append('<text x="0" y="%d" class="lanel">Talent</text>' % ((B1 + B2) // 2 + 4))
    for m in (0, 3, 6, 12, 24):
        p.append('<line x1="%.1f" x2="%.1f" y1="%d" y2="%d" class="grid"/>' % (x(m), x(m), L1T - 10, B2 + 8))
    pts = [(0, 0), (0.92, 3), (1.15, 5), (FLOOR_WEEK / 4.33, FLOOR), (3, PLAN), (6, MONTH6), (12, MONTH6), (24, MONTH6)]
    line = " L".join("%.1f,%.1f" % (x(m), ym(v)) for m, v in pts)
    p.append('<path class="area" d="M%.1f,%d L%s L%.1f,%d Z"/>' % (x(0), L1B, line, x(24), L1B))
    p.append('<line x1="%d" x2="%d" y1="%.1f" y2="%.1f" class="floor"/>' % (X0, X1, ym(FLOOR), ym(FLOOR)))
    p.append('<text x="%.1f" y="%.1f" class="floorl" text-anchor="end">Pays for itself · %d</text>' % (x(24) - 4, ym(FLOOR) - 6, FLOOR))
    p.append('<path class="likely" pathLength="1" d="M%s"/>' % line)
    for m, v, lab, anc in ((3, PLAN, "%d" % PLAN, "middle"), (6, MONTH6, "%d" % MONTH6, "middle"), (24, MONTH6, "Hold at %d" % MONTH6, "end")):
        p.append('<circle class="dot" cx="%.1f" cy="%.1f" r="4"/>' % (x(m), ym(v)))
        p.append('<text class="dotl" x="%.1f" y="%.1f" text-anchor="%s">%s</text>' % (x(m) - (4 if anc == "end" else 0), ym(v) - 10, anc, lab))
    bars = [(0, 3, "Build the list", "b0"), (3, 5, "Sign two", "b1"), (5, 12, "Pilot · 2 artists", "b1"),
            (12, 15, "Find space", "b0"), (15, 24, "The Collective", "b2")]
    for a, b, lab, cls in bars:
        p.append('<rect x="%.1f" y="%d" width="%.1f" height="%d" rx="8" class="bar %s"/>' % (x(a) + 1.5, B1, x(b) - x(a) - 3, B2 - B1, cls))
        p.append('<text x="%.1f" y="%d" class="barl %s">%s</text>' % ((x(a) + x(b)) / 2, B1 + 19, cls, lab))
        p[-1] = p[-1].replace('<text ', '<text text-anchor="middle" ', 1)
    for m, lab, anc in ((3, "Gate: %d+ members" % FLOOR, "start"), (12, "Gate: go or no-go", "start")):
        p.append('<line x1="%.1f" x2="%.1f" y1="%d" y2="%d" class="gate"/>' % (x(m), x(m), L1T - 14, B2 + 22))
        p.append('<text x="%.1f" y="%d" class="gatel" text-anchor="%s">%s</text>' % (x(m) + 5, B2 + 20, anc, lab))
    for m, lab in ((0, "Now"), (3, "Day 90"), (6, "Month 6"), (12, "Year 1"), (24, "Year 2")):
        anchor = "start" if m == 0 else ("end" if m == 24 else "middle")
        p.append('<text x="%.1f" y="%d" class="xl" text-anchor="%s">%s</text>' % (x(m), 240, anchor, lab))
    p.append('</svg>')
    return "".join(p)


# ─────────────────────────── html pieces ───────────────────────────
def rows(items, total=None, sub=True):
    h = '<div class="rows">'
    for it in items:
        h += '<div class="row"><span class="rn">%s</span><span class="rv">%s</span>%s</div>' % (
            it[0], it[1], ('<span class="rr">%s</span>' % it[2]) if sub and len(it) > 2 and it[2] else "")
    if total:
        h += '<div class="row tot"><span class="rn">%s</span><span class="rv">%s</span></div>' % total
    return h + '</div>'


def bills_rows():
    return rows([(n, money(v)) for n, v in BILLS], ("Every month", money(BILLS_TOTAL)))


def member_rows():
    return rows(MEMBER, ("Each member leaves", "$%d" % round(KEPT)))


def ladder_html():
    mx = max(LADDER) * KEPT
    h = '<div class="ladder"><div class="ld-row ld-h"><span>Members</span><span>Dues kept</span><span>Left for her pay</span><span></span></div>'
    for n in LADDER:
        kept, left = n * KEPT, n * KEPT - BILLS_TOTAL
        cls = " is-floor" if n == FLOOR else (" is-plan" if n == PLAN else "")
        tag = " <i>pays for itself</i>" if n == FLOOR else (" <i>day-90 goal</i>" if n == PLAN else "")
        left_s = ("+" + money(left)) if left >= 10 else ("even" if left >= 0 else "−" + money(-left))
        h += ('<div class="ld-row%s"><span class="ld-n">%d%s</span><span>%s</span><span class="ld-left%s">%s</span>'
              '<span class="ld-bar"><b style="width:%.1f%%"></b><em style="left:%.1f%%"></em></span></div>'
              % (cls, n, tag, money(kept), " neg" if left < 0 else "", left_s, kept / mx * 100, BILLS_TOTAL / mx * 100))
    return h + '</div>'


def pace_html():
    return '<div class="pace-t">' + "".join(
        '<div class="pc-row"><span class="pc-w">%s</span><span class="pc-t">%s</span><span class="pc-n num">%s</span></div>'
        % (w, t, ("%d" % n) if n else "—") for w, t, n in PACE) + '</div>'


def sources_html():
    return rows([(a, str(n), b) for a, b, n in SOURCES], ("By day 90", str(sum(n for _, _, n in SOURCES))))


def cards(items, cls="g"):
    return "".join('<div class="%s"><b>%s</b><p>%s</p></div>' % (cls, a, b) for a, b in items)


def talent_html(reveal=""):
    return "".join('<div class="g tl%s"><span class="tl-w">%s</span><b>%s</b><p>%s</p></div>' % (reveal, w, a, b) for w, a, b in TALENT)


def gate_html(reveal=""):
    h = ""
    for o in GATE:
        h += ('<div class="offer%s%s"><div class="of-tag">%s</div><div class="of-big">%s</div><p class="of-sub">%s</p><ul class="of-list">%s</ul></div>'
              % (" hl" if o["hl"] else "", reveal, o["tag"], o["big"], o["sub"],
                 "".join('<li><span class="ck"></span><span>%s</span></li>' % i for i in o["inc"])))
    return h


def engine_rows(items):
    return '<div class="rows">' + "".join(
        '<div class="row"><span class="rn"><span class="ek">%s</span>%s</span><span class="rv">%s</span></div>' % it for it in items) + '</div>'


def road_html():
    return "".join('<li class="rs%s"><span class="rp">%s%s</span><b>%s</b><span class="rt">%s</span></li>'
                   % (" now" if now else "", when, ' <span class="nw">Now</span>' if now else "", name, text)
                   for when, name, text, now in ROADMAP)


def miles_html():
    return "".join('<div class="mile%s"><div class="mn num">%d<small>members</small></div><div class="mw">%s</div><b>%s</b><p>%s</p></div>'
                   % (" hl" if hl else "", n, when, name, text) for n, when, name, text, hl in MILES)


def mode_cols_html():
    h = ""
    for m in MODES:
        fs = m["fsales"] / (m["fsales"] + m["rsales"]) * 100
        h += ('<div class="mode-col"><p class="mc-name">%s</p><p class="mc-tag">%s</p>'
              '<div class="mix"><b style="width:%.0f%%"></b></div><div class="mix-l"><span>Facials %d%%</span><span>Product %d%%</span></div>'
              '<div class="mc-stats"><div><b>%d</b><span>facials a week</span></div><div><b>%d</b><span>subscribers</span></div>'
              '<div><b>%d</b><span>hours in the chair</span></div></div><ul class="mc-do">%s</ul></div>'
              % (m["name"], m["tag"], fs, round(fs), 100 - round(fs), round(m["fpw"]), m["subs"], round(m["hours"]),
                 "".join('<li><b>%s</b> %s</li>' % d for d in m["do"][:3])))
    return h


def mix_grid_html():
    h = '<div class="grid-t"><div class="gt-row gt-h"><span>Evelyn&rsquo;s pay</span>' + "".join("<span>%s</span>" % n for _, n in GRID_MIX) + '</div>'
    for pay in GRID_PAY:
        h += '<div class="gt-row"><span class="gt-pay">%s</span>' % money(pay)
        for sf, _ in GRID_MIX:
            f, sb = solve_mix(sf, pay)
            fw = f * 12 / 52
            over = fw > CHAIR_MAX
            parts = []
            if sf > 0.001:
                parts.append("%d a week" % round(fw))
            if sf < 0.999:
                parts.append("%d subs" % math.ceil(sb))
            h += '<span class="%s">%s%s</span>' % ("gt-over" if over else "", "<br>".join(parts), "<i>over the chair</i>" if over else "")
        h += '</div>'
    return h + '</div>'


def prem_html():
    f0, s0 = solve_mix(0.5, MODE_PAY)
    h = '<div class="grid-t prem-t"><div class="gt-row gt-h"><span>Premium price</span><span>Facial, average</span><span>Glow Routine</span><span>Facials a week</span><span>Subscribers</span><span>Added at the same volume</span></div>'
    for up in PREM:
        f, sb = solve_mix(0.5, MODE_PAY, up)
        extra = f0 * (kf(F_AVG * (1 + up)) - kf(F_AVG)) + math.ceil(s0) * (ks(R_PRICE * (1 + up)) - ks(R_PRICE))
        h += ('<div class="gt-row"><span class="gt-pay">%s</span><span>%s</span><span>%s</span><span>%d</span><span>%d</span><span class="gt-add">%s</span></div>'
              % ("Today" if up == 0 else "+%d%%" % round(up * 100), money(F_AVG * (1 + up)), money(R_PRICE * (1 + up)),
                 round(f * 12 / 52), math.ceil(sb), "&mdash;" if up == 0 else "+" + money(round(extra, -1)) + " a month"))
    return h + '</div>'


def bank_grid_html():
    rates = [0.1, 0.2, 0.3]
    h = ('<div class="grid-t bank-t"><div class="gt-row gt-h"><span>Members</span>' +
         "".join("<span>%d%% bank a month</span>" % round(r * 100) for r in rates) + '</div>')
    for m in [10, PLAN, 30, MONTH6]:
        h += '<div class="gt-row"><span class="gt-pay">%d%s</span>' % (m, " · day 90" if m == PLAN else "")
        for r in rates:
            owed = bank_math(m, r, 0)[0]
            d = math.ceil(round(owed) / DAY_SLOTS)
            h += '<span>%d owed<br><i class="gt-sub">%s, %d %s</i></span>' % (round(owed), money(round(owed) * MEMBER_VALUE), d, "day" if d == 1 else "days")
        h += '</div>'
    return h + '</div>'


def extra_grid_html():
    h = ('<div class="grid-t extra-t"><div class="gt-row gt-h"><span>With %d members, %d%% banking</span><span>Extra slots a month</span>'
         '<span>For banked facials</span><span>Open for new bookings</span><span>Added a month</span><span>Backlog cleared in</span></div>' % (BANK_MEMBERS, round(BANK_RATE * 100)))
    for d, name in EXTRA:
        owed, back, slots, used, open_, extra, weeks = bank_math(BANK_MEMBERS, BANK_RATE, d)
        h += ('<div class="gt-row"><span class="gt-pay">%s</span><span>%s</span><span>%s</span><span>%s</span><span class="gt-add">%s</span><span>%s</span></div>'
              % (name, "&mdash;" if not d else "about %d" % round(slots), "&mdash;" if not d else "about %d" % round(used),
                 "&mdash;" if not d else "about %d" % round(open_), "&mdash;" if not d else "+" + money(round(extra, -1)),
                 "waits for open slots" if not d else "about %d %s" % (max(1, round(weeks)), "week" if round(weeks) <= 1 else "weeks")))
    return h + '</div>'


def cards2(items):
    return "".join('<div class="c"><b>%s</b><span>%s</span></div>' % i for i in items)


def pl_goals_html():
    return "".join('<div class="c"><b>%s · %d subscribers</b><span>%s</span></div>' % (a, n, b) for a, n, b in PL_GOALS)


def pl_how_html():
    return "".join('<div class="c"><b>%s</b><span>%s</span></div>' % h for h in PL_HOW)


def score_html():
    return "".join('<div class="c"><b>%s</b><span>%s</span></div>' % s for s in SCORE)


def pay_html():
    return "".join('<div class="c"><b>%s a month · %d members</b><span>Business bills and pay: %s</span></div>'
                   % (money(p), pay_members(p), money(BILLS_TOTAL + p)) for p in PAY)


def onetime_html():
    return "".join('<div class="c"><b>%s · %s</b><span>%s</span></div>' % s for s in ONE_TIME)


# ─────────────────────────── css ───────────────────────────
LP_CSS = r"""
.chart .floor { stroke: #7D5A44; stroke-width: 1.5; stroke-dasharray: 5 6; opacity: .85; }
.chart .floorl { fill: var(--rose); font-size: 12px; font-weight: 600; }
.chart .cross { fill: #000; stroke: #7D5A44; stroke-width: 2.5; }
.chart .crossl { fill: var(--text-2); font-size: 11.5px; font-weight: 500; }
.lanes .lanel { fill: var(--text); font-size: 13px; font-weight: 600; }
.lanes .area { fill: rgba(125, 90, 68, 0.1); }
.lanes .dot { fill: #7D5A44; stroke: #000; stroke-width: 2.5; }
.lanes .dotl { fill: var(--text); font-size: 12px; font-weight: 600; }
.lanes .bar.b0 { fill: #EDE5DA; } .lanes .bar.b1 { fill: rgba(125, 90, 68, 0.22); } .lanes .bar.b2 { fill: #f0c2cf; }
.lanes .barl { fill: var(--text); font-size: 11.5px; font-weight: 600; } .lanes .barl.b2 { fill: #000; }
.lanes .gate { stroke: rgba(74, 52, 42, 0.49); stroke-width: 1; stroke-dasharray: 3 4; }
.lanes .gatel { fill: var(--text-2); font-size: 11px; font-weight: 500; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.stat { border-top: 1px solid var(--hair); padding-top: 12px; }
.stat .v { font-weight: 700; letter-spacing: -0.045em; line-height: 1; }
.stat .k { color: var(--text-2); margin-top: 6px; line-height: 1.4; }
.eq { display: flex; align-items: baseline; justify-content: center; gap: .5em; flex-wrap: wrap; background: var(--card); border-radius: 22px;
  font-weight: 700; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
.eq .op { color: var(--text-3); font-weight: 500; }
.eq small { font-size: .38em; letter-spacing: -0.01em; font-weight: 500; color: var(--text-2); }
.ladder { background: var(--card); border-radius: 22px; }
.ld-row { display: grid; grid-template-columns: 1.25fr .9fr 1fr 1.6fr; gap: 12px; align-items: center; border-bottom: 1px solid var(--hair);
  font-variant-numeric: tabular-nums; }
.ld-row:last-child { border-bottom: 0; }
.ld-h { color: var(--text-3); font-weight: 500; }
.ld-n { font-weight: 600; }
.ld-n i { font-style: normal; font-weight: 500; color: var(--rose); margin-left: 4px; }
.ld-left { font-weight: 600; white-space: nowrap; } .ld-left.neg { color: var(--text-3); font-weight: 500; }
.ld-row.is-floor .ld-left, .ld-row.is-plan .ld-left { color: var(--rose); }
.ld-bar { position: relative; height: 8px; border-radius: 999px; background: #EDE5DA; }
.ld-bar b { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--grad); color: #FFFFFF; }
.ld-bar em { position: absolute; top: -4px; bottom: -4px; width: 2px; background: #fff; opacity: .7; border-radius: 1px; }
.ld-row:not(.is-floor):not(.is-plan) .ld-bar b { opacity: .45; }
.pace-t { background: var(--card); border-radius: 22px; }
.pc-row { display: grid; grid-template-columns: 6.2rem 1fr 3.2rem; gap: 14px; align-items: baseline; border-bottom: 1px solid var(--hair); }
.pc-row:last-child { border-bottom: 0; }
.pc-w { color: var(--rose); font-weight: 600; }
.pc-t { color: var(--text); line-height: 1.42; letter-spacing: -0.01em; }
.pc-n { text-align: right; font-weight: 700; letter-spacing: -0.03em; }
.tl .tl-w { display: block; color: var(--rose); font-weight: 600; margin-bottom: 6px; }
.ek { display: block; color: var(--rose); font-weight: 600; }
.four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.costs.five { grid-template-columns: repeat(5, 1fr); }
.costs.three { grid-template-columns: repeat(3, 1fr); }
.behind .c:last-child b { color: var(--text-3); }
.mix { position: relative; height: 10px; border-radius: 999px; background: linear-gradient(90deg, #B2967D, #f0c2cf); overflow: hidden; }
.mix b { position: absolute; inset: 0 auto 0 0; background: #161412; border-radius: 999px 0 0 999px; }
.mix-l { display: flex; justify-content: space-between; color: var(--text-2); margin-top: 6px; font-variant-numeric: tabular-nums; }
.mix-l span:last-child { color: var(--rose); }
.mode-cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.mode-col { background: var(--card); border-radius: 16px; padding: 14px 16px; }
.mc-name { font-weight: 700; letter-spacing: -0.02em; }
.mc-tag { color: var(--text-3); margin: 2px 0 10px; }
.mc-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 12px 0 8px; }
.mc-stats b { display: block; font-weight: 700; letter-spacing: -0.03em; }
.mc-stats span { color: var(--text-3); line-height: 1.25; display: block; }
.mc-do { list-style: none; margin: 0; padding: 8px 0 0; border-top: 1px solid var(--hair); display: grid; gap: 6px; }
.mc-do li { color: var(--text-2); line-height: 1.35; }
.mc-do b { display: block; color: var(--rose); font-weight: 600; }
.grid-t { background: var(--card); border-radius: 16px; padding: 4px 16px; }
.gt-row { display: grid; grid-template-columns: 1fr repeat(5, 1.15fr); gap: 10px; align-items: center; padding: 7px 0;
  border-bottom: 1px solid var(--hair); font-variant-numeric: tabular-nums; }
.gt-row:last-child { border-bottom: 0; }
.gt-h { color: var(--text-3); font-weight: 500; }
.gt-pay { font-weight: 700; }
.gt-row span { line-height: 1.3; }
.gt-over { color: var(--text-3); }
.gt-over i { display: block; font-style: normal; color: #ff9f8f; font-weight: 600; }
.prem-t .gt-row { grid-template-columns: 1fr 1fr 1fr .9fr .9fr 1.5fr; }
.gt-add { color: var(--rose); font-weight: 600; }
.gt-sub { font-style: normal; color: var(--text-3); }
.bank-t .gt-row { grid-template-columns: 1fr 1fr 1fr 1fr; }
.extra-t .gt-row { grid-template-columns: 1.6fr .9fr .9fr 1fr .9fr 1.1fr; }
/* the road: six steps, the ones under way in rose */
.road { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, 1fr); gap: 14px; }
.rs { position: relative; border-top: 2px solid #EDE5DA; }
.rs::before { content: ""; position: absolute; top: -7px; left: 0; width: 12px; height: 12px; border-radius: 50%; background: #EDE5DA; }
.rs.now { border-top-color: rgba(125, 90, 68, 0.7); }
.rs.now::before { background: #f0c2cf; box-shadow: 0 0 0 4px rgba(125, 90, 68, 0.2); }
.rs .rp { display: flex; align-items: center; gap: 6px; color: var(--text-3); font-weight: 600; font-variant-numeric: tabular-nums; }
.rs.now .rp { color: var(--rose); }
.rs .nw { font-size: .72em; letter-spacing: .06em; text-transform: uppercase; color: #161412; background: #f0c2cf; border-radius: 999px; padding: 1px 7px; }
.rs b { display: block; font-weight: 650; letter-spacing: -0.015em; }
.rs .rt { display: block; color: var(--text-2); line-height: 1.4; }
/* the milestones */
.miles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.mile { background: var(--card); border-radius: 22px; display: flex; flex-direction: column; }
.mile.hl { background: linear-gradient(160deg, #EDE5DA 0%, #FFFFFF 100%); box-shadow: inset 0 0 0 1px rgba(125, 90, 68, 0.25); }
.mile .mn { font-weight: 700; letter-spacing: -0.05em; line-height: 1; }
.mile.hl .mn { color: var(--rose); }
.mile .mn small { font-size: .3em; letter-spacing: 0; font-weight: 500; color: var(--text-3); margin-left: 6px; }
.mile .mw { color: var(--rose); font-weight: 600; }
.mile b { display: block; font-weight: 650; letter-spacing: -0.015em; }
.mile p { color: var(--text-2); line-height: 1.4; }
"""

LP_WEB = r"""
.hero90 { padding: 96px 0 40px; }
.hero90 .h1 { font-size: clamp(3rem, 7.4vw, 6rem); }
.hero90 .lead { font-size: clamp(1.15rem, 2vw, 1.4rem); max-width: 40rem; margin-top: 22px; }
.hero90 .stats { margin-top: 44px; }
.stat .v { font-size: clamp(2.6rem, 6vw, 3.8rem); } .stat .k { font-size: .95rem; }
.eq { font-size: clamp(2.2rem, 6vw, 4rem); padding: 30px 24px; margin-top: 14px; }
.ladder { padding: 6px 22px; margin-top: 14px; }
.ld-row { padding: 13px 0; font-size: .98rem; } .ld-h { font-size: .8rem; }
.pace-t { padding: 6px 22px; }
.pc-row { padding: 16px 0; } .pc-w { font-size: .92rem; } .pc-t { font-size: 1.02rem; } .pc-n { font-size: 1.6rem; }
.calc { display: grid; grid-template-columns: 1.2fr 1fr; gap: 14px; margin-top: 14px; }
.calc-in { background: var(--card); border-radius: 22px; padding: 22px 24px; display: grid; gap: 20px; }
.calc-in label { display: grid; grid-template-columns: 1fr auto; row-gap: 10px; column-gap: 12px; font-size: .95rem; color: var(--text-2); }
.calc-in output { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
.calc-in input { grid-column: 1 / -1; width: 100%; accent-color: #f0c2cf; }
.calc-out { border-radius: 22px; padding: 24px; display: flex; flex-direction: column; justify-content: center;
  background: linear-gradient(160deg, #EDE5DA 0%, #FFFFFF 100%); box-shadow: inset 0 0 0 1px rgba(125, 90, 68, 0.25); }
.calc-out .big { font-size: clamp(3.4rem, 8vw, 5rem); font-weight: 700; letter-spacing: -0.06em; line-height: .9; }
.co-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 8px; }
.co-pair > div + div { border-left: 1px solid rgba(125, 90, 68, 0.2); padding-left: 16px; }
.calc-out .t { font-size: 1rem; font-weight: 600; margin-top: 10px; letter-spacing: -0.015em; line-height: 1.3; }
.calc-out .s { color: var(--text-2); font-size: .92rem; margin-top: 8px; line-height: 1.45; }
.calc-note { color: var(--text-3); font-size: .85rem; margin-top: 12px; }
.mixer { display: grid; grid-template-columns: 1fr 1.15fr; gap: 14px; }
.mixer .calc-in label { row-gap: 8px; }
.mixer .ends { grid-column: 1 / -1; display: flex; justify-content: space-between; color: var(--text-3); font-size: .78rem; margin-top: -2px; }
.mix-out { background: linear-gradient(160deg, #EDE5DA 0%, #FFFFFF 100%); box-shadow: inset 0 0 0 1px rgba(125, 90, 68, 0.25);
  border-radius: 22px; padding: 22px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px 18px; align-content: start; }
.mo-tile { display: grid; gap: 6px; }
.mo-k { color: var(--text-2); font-size: .9rem; }
.mo-v { font-size: clamp(2.6rem, 6vw, 3.6rem); font-weight: 700; letter-spacing: -0.05em; line-height: 1; }
.chair { position: relative; height: 8px; border-radius: 999px; background: rgba(74, 52, 42, 0.14); margin-top: 6px; }
.chair b { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: #161412; transition: width .5s cubic-bezier(.3,.8,.2,1), background-color .3s; }
.chair b.over { background: #ff9f8f; }
.chair i { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -2px; background: #ff9f8f; border-radius: 1px; }
.chair.open { background: linear-gradient(90deg, rgba(125, 90, 68, 0.12), rgba(125, 90, 68, 0)); }
.chair.open b { background: var(--grad); color: #FFFFFF; }
.mo-note { color: var(--text-3); font-size: .82rem; line-height: 1.4; }
.mo-note.warn { color: #ff9f8f; }
.mo-row { grid-column: 1 / -1; display: flex; justify-content: space-between; gap: 12px; padding-top: 10px; border-top: 1px solid rgba(74, 52, 42, 0.112);
  color: var(--text-2); font-size: .92rem; }
.mo-row b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
.mo-prem { grid-column: 1 / -1; color: var(--rose); font-size: .95rem; line-height: 1.45; }
.bank-days { display: grid; gap: 8px; }
.bd-k { color: var(--text-2); font-size: .95rem; }
.bd-sw { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; border-radius: 14px; background: #EDE5DA; }
.bd-sw button { font: inherit; font-size: .85rem; font-weight: 600; color: var(--text-2); background: none; border: 0; border-radius: 10px;
  padding: 9px 6px; cursor: pointer; transition: background-color .25s, color .25s; }
.bd-sw button[aria-checked="true"] { background: #f0c2cf; color: #161412; }
.bd-sw button:focus-visible { outline: 2px solid var(--rose); outline-offset: 2px; }
.mixer.bank { margin-top: 4px; }
.mode-ui { display: grid; justify-items: center; gap: 18px; }
.mode-switch { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); padding: 5px; border-radius: 999px; background: #F9F6F1;
  width: min(520px, 100%); box-shadow: inset 0 0 0 1px var(--hair); --i: 0; }
.mode-switch button { position: relative; z-index: 1; font: inherit; font-size: .95rem; font-weight: 600; color: var(--text-2); background: none; border: 0;
  border-radius: 999px; padding: 11px 8px; cursor: pointer; transition: color .3s; }
.mode-switch button[aria-checked="true"] { color: #161412; }
.mode-switch button:focus-visible { outline: 2px solid var(--rose); outline-offset: 2px; }
.ms-thumb { position: absolute; top: 5px; bottom: 5px; left: 5px; width: calc((100% - 10px) / 3); border-radius: 999px; background: var(--grad);
  transform: translateX(calc(var(--i) * 100%)); transition: transform .45s cubic-bezier(.3,.8,.2,1); box-shadow: 0 6px 24px -6px rgba(125, 90, 68, 0.6); color: #FFFFFF; }
.mode-pay { display: grid; grid-template-columns: 1fr auto; row-gap: 8px; width: min(520px, 100%); color: var(--text-2); font-size: .92rem; }
.mode-pay output { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
.mode-pay input { grid-column: 1 / -1; width: 100%; accent-color: #f0c2cf; }
.mode-panel { width: 100%; background: var(--card); border-radius: 22px; padding: 24px; }
.mp-tag { color: var(--text-2); margin-bottom: 12px; }
.mix.big { height: 14px; }
.mix b { transition: width .6s cubic-bezier(.3,.8,.2,1); }
.mp-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin: 22px 0 18px; }
.mp-stats b { display: block; font-size: clamp(2rem, 4.4vw, 2.8rem); font-weight: 700; letter-spacing: -0.045em; line-height: 1; }
.mp-stats span { display: block; color: var(--text-3); font-size: .85rem; margin-top: 6px; }
.mp-do { list-style: none; margin: 0; padding: 14px 0 0; border-top: 1px solid var(--hair); display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
.mp-do li { color: var(--text-2); font-size: .9rem; line-height: 1.4; animation: mp-in .45s ease both; }
.mp-do b { display: block; color: var(--rose); font-weight: 600; margin-bottom: 2px; }
@keyframes mp-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .ms-thumb, .mix b { transition: none; } .mp-do li { animation: none; } }
.tl { display: flex; flex-direction: column; }
.lanes .likely { stroke-width: 2.5; }
.road { margin-top: 22px; } .rs { padding-top: 20px; } .rs .rp { font-size: .82rem; } .rs b { font-size: 1.08rem; margin-top: 6px; } .rs .rt { font-size: .9rem; margin-top: 4px; }
.mile { padding: 22px; } .mile .mn { font-size: 3.2rem; } .mile .mw { font-size: .85rem; margin-top: 16px; }
.mile b { font-size: 1.08rem; margin-top: 4px; } .mile p { font-size: .92rem; margin-top: 6px; }
.new6 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.play-tabs { display: flex; gap: 4px; padding: 5px; border-radius: 999px; background: #F9F6F1; box-shadow: inset 0 0 0 1px var(--hair);
  width: max-content; max-width: 100%; margin: 0 auto 32px; }
.play-tabs button { flex: none; font: inherit; font-size: .95rem; font-weight: 600; color: var(--text-2); background: none; border: 0;
  border-radius: 999px; padding: 11px 18px; cursor: pointer; white-space: nowrap; transition: background-color .25s, color .25s; }
.play-tabs button:hover { color: var(--text); }
.play-tabs button[aria-selected="true"] { background: var(--grad); color: #FFFFFF; }
.play-tabs button:focus-visible { outline: 2px solid var(--rose); outline-offset: 2px; }
.play-panel[hidden] { display: none; }
.play-panel .reveal { opacity: 1; transform: none; transition: none; }
.pp-head { text-align: center; margin-bottom: 26px; }
.pp-h { font-size: clamp(1.6rem, 3.6vw, 2.3rem); font-weight: 700; letter-spacing: -0.035em; line-height: 1.1; text-wrap: balance; }
.pp-l { color: var(--text-2); font-size: 1.05rem; max-width: 36rem; margin: 10px auto 0; line-height: 1.5; }
.link-btn { color: var(--rose); font-weight: 600; text-decoration: none; white-space: nowrap; }
.link-btn:hover { text-decoration: underline; }
.mt { margin-top: 14px; } .mt2 { margin-top: 40px; }
.chart-scroll { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
.chart-scroll::-webkit-scrollbar { display: none; }
.swipe-hint { display: none; color: var(--text-3); font-size: .8rem; margin: 8px 0 4px; }
@media (max-width: 860px) {
  /* charts keep a readable size on a phone and swipe sideways inside their card */
  .chart-scroll { margin: 0 -24px; padding: 0 24px; }
  .chart-scroll .chart { min-width: 660px; }
  .chart-scroll .pace { min-width: 560px; }
  .swipe-hint { display: block; }
  .chart-scroll .chart .stl { display: block; }
  .flow { grid-template-columns: 1fr 1fr; gap: 10px; }
  .flow .fs { padding: 18px 16px; } .flow .fs b { margin-top: 12px; font-size: 1rem; } .flow .fs span { font-size: .88rem; }
  .flow .fs:not(:last-child)::after { display: none; }
  .hero90 .stats { grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .stat .v { font-size: 2.4rem; } .stat .k { font-size: .8rem; }
  .four, .three, .calc { grid-template-columns: 1fr; }
  .mp-stats { grid-template-columns: repeat(2, 1fr); } .mp-do { grid-template-columns: 1fr; }
  .mixer, .mix-out { grid-template-columns: 1fr; }
  .mode-switch button { font-size: .85rem; padding: 10px 4px; }
  .costs.five, .costs.three { grid-template-columns: 1fr 1fr; }
  .ld-row { grid-template-columns: 1.3fr .9fr .9fr; } .ld-bar { grid-column: 1 / -1; }
  .pc-row { grid-template-columns: 1fr auto; } .pc-t { grid-column: 1 / -1; grid-row: 2; }
  .road { grid-template-columns: 1fr 1fr; row-gap: 26px; }
  .miles, .new6 { grid-template-columns: 1fr 1fr; gap: 10px; }
  .mile { padding: 18px 16px; } .mile .mn { font-size: 2.4rem; } .mile p { font-size: .86rem; }
  .play-tabs { display: grid; grid-template-columns: 1fr 1fr; width: 100%; border-radius: 22px; }
  .play-tabs button { border-radius: 18px; font-size: .88rem; padding: 10px 8px; }
}
@media (max-width: 520px) { .new6 { grid-template-columns: 1fr; } }
"""

LP_PRINT = r"""
.h1 { font-size: 52pt; }
.stat .v { font-size: 30pt; } .stat .k { font-size: 9pt; }
.eq { font-size: 25pt; padding: 10px 18px; border-radius: 16px; }
.ladder { padding: 2px 16px; border-radius: 16px; }
.ld-row { padding: 4px 0; font-size: 9.5pt; } .ld-h { font-size: 7.8pt; }
.pace-t { padding: 2px 16px; border-radius: 16px; }
.pc-row { grid-template-columns: 0.95in 1fr 0.45in; padding: 6px 0; gap: 12px; }
.pc-w { font-size: 9pt; } .pc-t { font-size: 9.6pt; } .pc-n { font-size: 15pt; }
.four, .three { gap: 12px; }
.g.tl { padding: 14px 16px; } .tl .tl-w { font-size: 8.5pt; margin-bottom: 4px; } .g.tl p { font-size: 9.2pt; }
.ek { font-size: 8.5pt; }
.sub-h { font-size: 11pt; font-weight: 650; letter-spacing: -0.015em; margin-bottom: 6px; }
.lanes .likely { stroke-width: 2.5; }
.costs.how { row-gap: 10px; }
.mode-col { padding: 12px 14px; } .mc-name { font-size: 12pt; } .mc-tag { font-size: 8.4pt; } .mix-l { font-size: 8.4pt; }
.mc-stats b { font-size: 16pt; } .mc-stats span { font-size: 7.6pt; } .mc-do li { font-size: 8.4pt; }
.gt-row { font-size: 8.8pt; padding: 5px 0; } .gt-h { font-size: 7.8pt; } .gt-over i { font-size: 7.6pt; }
.road { gap: 12px; row-gap: 20px; grid-template-columns: repeat(3, 1fr); margin-top: 16px; }
.rs { padding-top: 12px; } .rs .rp { font-size: 8.2pt; } .rs b { font-size: 11pt; margin-top: 3px; } .rs .rt { font-size: 8.8pt; margin-top: 2px; }
.miles { gap: 12px; }
.mile { padding: 14px 15px; border-radius: 16px; } .mile .mn { font-size: 30pt; } .mile .mw { font-size: 8.5pt; margin-top: 10px; }
.mile b { font-size: 10.5pt; margin-top: 2px; } .mile p { font-size: 8.8pt; margin-top: 4px; }
.new6 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
"""

WEB_JS = r"""
(function () {
  "use strict";
  var rm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (rm || !("IntersectionObserver" in window)) document.documentElement.classList.add("no-motion");
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.2 }) : null;
  document.querySelectorAll(".reveal").forEach(function (el) { if (io) io.observe(el); });

  /* the calculator: how many members pay every bill */
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return "$" + Math.round(n).toLocaleString("en-US"); };
  var calc = function () {
    var bills = +$("c-bills").value, sup = +$("c-sup").value, dues = +$("c-dues").value, pay = +$("c-pay").value;
    var kept = dues - (dues * 0.029 + 0.30) - sup - __PERKS__;
    var floor = Math.ceil(bills / kept);
    $("o-bills").textContent = fmt(bills);
    $("o-sup").textContent = fmt(sup);
    $("o-dues").textContent = fmt(dues);
    $("o-floor").textContent = floor;
    $("o-pay").textContent = fmt(pay);
    $("o-payn").textContent = Math.ceil((bills + pay) / kept);
    $("o-payt").textContent = pay ? "members also pay Evelyn " + fmt(pay) + " a month" : "set her pay to see this";
    $("o-plan").textContent = "Aim for " + (floor + __PLAN_ROOM__) + " by day 90, with room for a cancellation.";
    $("o-sub").textContent = "Each member leaves " + fmt(kept) + ". At __MONTH6__ members, the month-6 goal, dues leave " +
      fmt(__MONTH6__ * kept - bills) + " a month for her pay.";
  };
  ["c-bills", "c-sup", "c-dues", "c-pay"].forEach(function (id) { $(id).addEventListener("input", calc); });
  calc();

  /* if product leads: facials a week + Glow Routine subscribers */
  var pcalc = function () {
    var fpw = +$("p-fpw").value, favg = +$("p-favg").value, r = +$("p-r").value, cogs = +$("p-cogs").value / 100,
        bills = +$("p-bills").value, pay = +$("p-pay").value;
    var fm = fpw * 52 / 12, fKeptEach = favg - (favg * 0.029 + 0.30) - __SUP__;
    var fSales = fm * favg, fKept = fm * fKeptEach, left = fKept - bills;
    var rKept = r * (1 - cogs) - (r * 0.029 + 0.30) - 4;
    $("po-fpw").textContent = fpw; $("po-favg").textContent = fmt(favg); $("po-r").textContent = fmt(r);
    $("po-cogs").textContent = Math.round(cogs * 100) + "%"; $("po-bills").textContent = fmt(bills); $("po-pay").textContent = fmt(pay);
    $("po-left").textContent = (left < 0 ? "−" : "") + fmt(Math.abs(left));
    var need = rKept > 0 ? Math.max(0, Math.ceil((pay - left) / rKept)) : Infinity;
    $("po-subs").textContent = isFinite(need) ? need : "—";
    $("po-subs-t").textContent = "subscribers pay Evelyn " + fmt(pay) + " a month";
    $("po-sell").textContent = "Outsell the facials at " + Math.ceil(fSales / r) + " subscribers.";
    $("po-earn").textContent = rKept > 0 ? "Out-earn them at " + Math.ceil(fKept / rKept) + ". Each subscriber leaves " + fmt(rKept) + "."
      : "At this cost the routine loses money on every box.";
  };
  ["p-fpw", "p-favg", "p-r", "p-cogs", "p-bills", "p-pay"].forEach(function (id) { $(id).addEventListener("input", pcalc); });
  pcalc();

  /* three ways to run it: the same pay, a different split */
  var MODES = __MODES_JSON__;
  var mode = MODES[0];
  var mpaint = function () {
    var pay = +$("m-pay").value;
    var fav = __F_AVG__, fk = __F_KEPT__, rp = __R_PRICE__, rk = __R_KEPT__, bills = __BILLS_N__;
    var r = (rp / fav) * mode.share / (1 - mode.share);
    var subs = Math.ceil((bills + pay) / (fk * r + rk)), fm = r * (bills + pay) / (fk * r + rk);
    var fs = fm * fav, rs = subs * rp, share = Math.round(fs / (fs + rs) * 100);
    $("mo-pay").textContent = fmt(pay);
    $("mp-tag").textContent = mode.tag;
    $("mp-mix").style.width = share + "%";
    $("mp-fs").textContent = "Facials " + share + "% \u00b7 " + fmt(fs) + " a month";
    $("mp-rs").textContent = "Product " + (100 - share) + "% \u00b7 " + fmt(rs) + " a month";
    $("mp-fpw").textContent = Math.round(fm * 12 / 52);
    $("mp-subs").textContent = subs;
    $("mp-hours").textContent = Math.round(fm * 12 / 52 * 1.25);
    $("mp-pay").textContent = fmt(pay);
    $("mp-do").innerHTML = mode.do.map(function (d) { return "<li><b>" + d[0] + "</b>" + d[1] + "</li>"; }).join("");
    var sw = document.querySelector(".mode-switch");
    sw.style.setProperty("--i", MODES.indexOf(mode));
    sw.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-mode") === mode.id)); });
  };
  var msw = document.querySelector(".mode-switch");
  msw.addEventListener("click", function (e) {
    var b = e.target.closest("[data-mode]");
    if (b) { mode = MODES.filter(function (m) { return m.id === b.getAttribute("data-mode"); })[0]; mpaint(); }
  });
  msw.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    var i = (MODES.indexOf(mode) + (e.key === "ArrowRight" ? 1 : MODES.length - 1)) % MODES.length;
    mode = MODES[i]; mpaint(); msw.querySelector('[data-mode="' + mode.id + '"]').focus(); e.preventDefault();
  });
  $("m-pay").addEventListener("input", mpaint);
  mpaint();

  /* build your month: pay, the mix, a premium price */
  var CHAIR = __CHAIR_MAX__, SUPX = __SUP__, RCOST = __R_COST__, RSHIP = __R_SHIP__;
  var kfx = function (p) { return p - (p * 0.029 + 0.30) - SUPX; };
  var ksx = function (p) { return p - RCOST - (p * 0.029 + 0.30) - RSHIP; };
  var solveMix = function (sf, pay, up) {
    var pf = __F_AVG__ * (1 + up), pr = __R_PRICE__ * (1 + up), k = __BILLS_N__ + pay;
    if (sf >= 0.999) return [k / kfx(pf), 0];
    if (sf <= 0.001) return [0, k / ksx(pr)];
    var r = (pr / pf) * sf / (1 - sf), subs = k / (kfx(pf) * r + ksx(pr));
    return [r * subs, subs];
  };
  var xpaint = function () {
    var pay = +$("x-pay").value, prod = +$("x-mix").value, up = +$("x-up").value / 100, sf = 1 - prod / 100;
    var res = solveMix(sf, pay, up), fw = res[0] * 12 / 52, subs = Math.ceil(res[1]);
    var pf = __F_AVG__ * (1 + up), pr = __R_PRICE__ * (1 + up), fs = res[0] * pf, rs = subs * pr;
    $("xo-pay").textContent = fmt(pay);
    $("xo-mix").textContent = prod === 0 ? "All facials" : prod === 100 ? "All product" : "Facials " + (100 - prod) + "% \u00b7 Product " + prod + "%";
    $("xo-up").textContent = up ? "+" + Math.round(up * 100) + "%" : "None";
    $("xo-fpw").textContent = sf <= 0.001 ? "0" : fw < 1 ? fw.toFixed(1) : Math.round(fw);
    var over = fw > CHAIR;
    var bar = $("xo-chair");
    bar.style.width = Math.min(100, fw / CHAIR * 100) + "%";
    bar.classList.toggle("over", over);
    var note = $("xo-chair-t");
    note.textContent = over ? "More than one person can do. Shift the mix toward product, or add an artist."
      : "One chair tops out at " + CHAIR + " a week. This uses " + Math.round(fw / CHAIR * 100) + "% of it.";
    note.classList.toggle("warn", over);
    $("xo-subs").textContent = subs;
    $("xo-subbar").style.width = Math.min(100, subs / 3) + "%";
    $("xo-hours").textContent = Math.round(fw * 1.25) + " hours";
    $("xo-sales").textContent = fmt(fs + rs) + " \u00b7 facials " + fmt(fs) + ", product " + fmt(rs);
    $("xo-prices").textContent = "Facial " + fmt(pf) + " average \u00b7 Glow Routine " + fmt(pr);
    if (up) {
      var base = solveMix(sf, pay, 0), bf = base[0], bs = Math.ceil(base[1]);
      var extra = bf * (kfx(pf) - kfx(__F_AVG__)) + bs * (ksx(pr) - ksx(__R_PRICE__));
      $("xo-prem").textContent = "The premium price adds about " + fmt(Math.round(extra / 10) * 10) + " a month at today\u2019s volume, or makes the same pay with " +
        (sf > 0.001 ? Math.round(bf * 12 / 52) + " \u2192 " + Math.round(fw) + " facials a week" : "") +
        (sf > 0.001 && sf < 0.999 ? " and " : "") + (sf < 0.999 ? bs + " \u2192 " + subs + " subscribers" : "") + ".";
    } else {
      $("xo-prem").textContent = "Slide the premium price to see what 5% to 30% more adds, once the app on the App Store gives clients a reason.";
    }
  };
  ["x-pay", "x-mix", "x-up"].forEach(function (id) { $(id).addEventListener("input", xpaint); });
  xpaint();

  /* banked facials and extra days */
  var bdays = 26 / 12;
  var bpaint = function () {
    var m = +$("b-m").value, r = +$("b-r").value / 100;
    var owed = Math.min(m * 2, m * r * __BANK_CARRY__), back = m * r, slots = bdays * __DAY_SLOTS__;
    var used = Math.min(slots, back), open = slots - used, extra = open * __FILL__ * kfx(__F_AVG__);
    var perWeek = slots * 12 / 52, weeks = slots ? owed / perWeek : 0, peakDays = Math.ceil(Math.round(owed) / __DAY_SLOTS__);
    $("bo-m").textContent = m;
    $("bo-r").textContent = Math.round(r * 100) + "%";
    $("bo-owed").textContent = Math.round(owed);
    $("bo-owed-t").textContent = fmt(Math.round(owed) * __MEMBER_VALUE__) + " of dues already collected for them. Two per member is the most anyone can hold, so " +
      m + " members can owe " + (m * 2) + " at most.";
    $("bo-extra").textContent = slots ? "+" + fmt(Math.round(extra / 10) * 10) : "$0";
    $("bo-extra-t").textContent = slots
      ? "About " + Math.round(used) + " slots go to banked facials, " + Math.round(open) + " open for new bookings, 80% full."
      : "Banked facials wait for open slots on regular days.";
    $("bo-peak").textContent = Math.round(owed) + " facials, about " + peakDays + (peakDays === 1 ? " day" : " days") + " of work";
    $("bo-slots").textContent = slots ? "about " + Math.round(slots) : "none";
    $("bo-clear").textContent = slots ? "about " + Math.max(1, Math.round(weeks)) + (Math.round(weeks) <= 1 ? " week" : " weeks") : "only as open slots allow";
    document.querySelectorAll(".bd-sw [data-days]").forEach(function (b) {
      b.setAttribute("aria-checked", String(Math.abs(+b.getAttribute("data-days") - bdays) < 0.01));
    });
  };
  document.querySelector(".bd-sw").addEventListener("click", function (e) {
    var b = e.target.closest("[data-days]");
    if (b) { bdays = +b.getAttribute("data-days"); bpaint(); }
  });
  ["b-m", "b-r"].forEach(function (id) { $(id).addEventListener("input", bpaint); });
  bpaint();

  /* play with it: one calculator at a time */
  var tabs = [].slice.call(document.querySelectorAll(".play-tabs [role=tab]"));
  var pick = function (t, focus) {
    tabs.forEach(function (b) {
      var on = b === t;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      $(b.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) t.focus();
  };
  tabs.forEach(function (b, i) {
    b.addEventListener("click", function () { pick(b); });
    b.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      pick(tabs[(i + d + tabs.length) % tabs.length], true);
      e.preventDefault();
    });
  });
  document.querySelectorAll("[data-open]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      var t = tabs.filter(function (b) { return b.getAttribute("aria-controls") === a.getAttribute("data-open"); })[0];
      if (!t) return;
      e.preventDefault();
      pick(t);
      $("play").scrollIntoView({ behavior: rm ? "auto" : "smooth", block: "start" });
    });
  });
})();
"""


# ─────────────────────────── pages ───────────────────────────
HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lumevina First 90 Days</title>
<meta name="description" content="Ninety days to a spa that pays for itself: the road, the milestones, the thirteen weeks, new clients and the talent search, with calculators for every number.">
<style>__CSS__</style>
</head>
<body>
"""

WEB_BODY = """
<section class="hero90">
  <div class="wrap">
    <p class="kicker reveal">Lumevina · The first 90 days</p>
    <h1 class="h1 reveal" style="margin-top:18px">Ninety days to a spa<br>that <span class="grad">pays you first.</span></h1>
    <p class="lead reveal">Memberships pay Lumevina&rsquo;s bills before the month even starts. Once they do, every facial, wax and
    product Evelyn sells is hers. This is the road there, and what comes after.</p>
    <p class="lead reveal" style="margin-top:10px"><strong>Day 1 is launch day, Thursday, December 3, 2026. Day 90 is Tuesday, March 2, 2027.</strong></p>
    <div class="reveal mt2"><div class="cols-h">The road</div><div class="cols-s">Six steps. The first three start on launch day</div>
      <ol class="road">__ROADMAP__</ol></div>
    <div class="reveal mt2"><div class="cols-h">The milestones</div><div class="cols-s">Members, and what each number unlocks</div>
      <div class="miles">__MILES__</div></div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="sec-head center reveal">
      <p class="kicker">How to get there</p>
      <h2 class="h2" style="margin-top:14px">Thirteen weeks. <span class="dim">One offer at a time.</span></h2>
      <p class="lead">The first members are clients who already love Evelyn, asked at the right moment with next month&rsquo;s
      facial booked on the spot. New clients fill in behind them.</p>
    </div>
    <div class="chart-card reveal">
      <h3>Members, week by week</h3>
      <p class="sub">Line: the plan. Shaded: slow to strong. Dashed: __FLOOR__ members, where Lumevina pays for itself.</p>
      <div class="chart-scroll">__PACE_SVG__</div><p class="swipe-hint">Swipe the chart to see day 90 &rarr;</p>
    </div>
    <div class="reveal mt2"><div class="rows-head"><div class="cols-h">Week by week</div><div class="cols-s">Members by the end of each stretch · the plan</div></div>__PACE__</div>
    <div class="num-grid mt2">
      <div class="reveal"><div class="cols-h">Where the __PLAN__ come from</div><div class="cols-s">The plan, by day 90</div>__SOURCES__</div>
      <div class="reveal"><div class="cols-h">__SCRIPT_K__</div><div class="cols-s">Two minutes at the end of every facial</div>
        <div class="offer hl"><p class="of-big" style="font-size:1.5rem;line-height:1.3;letter-spacing:-0.02em">__SCRIPT_V__</p>
        <p class="of-ask">Book it before she leaves. A facial on the calendar is a member who stays.</p></div></div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="sec-head center reveal">
      <p class="kicker">New clients</p>
      <h2 class="h2" style="margin-top:14px">Two new faces a week. <span class="dim">The next members.</span></h2>
      <p class="lead">Evelyn&rsquo;s regulars start the membership. New clients keep it growing, and cover the ones who move or
      cancel. Six ways in, each cheap, each counted on the Saturday scoreboard.</p>
    </div>
    <div class="new6">__NEWC__</div>
    <div class="perk reveal"><b>__NEWP_K__</b><span>__NEWP_V__</span></div>
    <div class="reveal mt2"><div class="cols-h">If week 7 (__WEEK7__) ends under __BEHIND_N__ members</div><div class="cols-s">Pull these levers, in this order</div>
      <div class="costs behind four">__BEHIND__</div></div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="sec-head center reveal">
      <p class="kicker">Talent, alongside</p>
      <h2 class="h2" style="margin-top:14px">Scout now. <span class="dim">Sign at day 90.</span></h2>
      <p class="lead">Both run from day one. The talent search is about two hours a week, mostly Ruben, and never takes
      Evelyn out of the treatment room. Nothing gets signed until the members are there to offer.</p>
    </div>
    <div class="three">__TALENT__</div>
    <div class="offers mt">__GATE__</div>
    <div class="perk reveal"><b>__WHY_K__</b><span>__WHY_V__</span></div>
    <div class="reveal mt2"><div class="cols-h">The Saturday scoreboard</div><div class="cols-s">Five numbers, every week. The dashboard&rsquo;s Glow Membership card and launch ledger count most of them.</div>
      <div class="costs five">__SCORE__</div></div>
  </div>
</section>

<section>
  <div class="wrap">
    <div class="sec-head center reveal">
      <p class="kicker">After day 90</p>
      <h2 class="h2" style="margin-top:14px">Two engines. <span class="dim">Both keep running.</span></h2>
      <p class="lead">Members keep coming from the chair and from referrals. Artists add a second income on top.
      Each gate is a number, so every step is earned by the one before it.</p>
    </div>
    <div class="chart-card reveal">
      <h3>The next two years</h3>
      <p class="sub">Members above; the talent track below. Dashed lines are the gates.</p>
      <div class="chart-scroll">__LANES_SVG__</div><p class="swipe-hint">Swipe the chart to see year 2 &rarr;</p>
    </div>
    <div class="num-grid">
      <div class="reveal"><div class="rows-head" style="padding-top:22px"><div class="cols-h">Engine 1 · Members</div><div class="cols-s">The chair, new clients, referrals</div></div>__ENGINE_M__</div>
      <div class="reveal"><div class="rows-head" style="padding-top:22px"><div class="cols-h">Engine 2 · Talent</div><div class="cols-s">Matches the Growth Blueprint&rsquo;s pipeline</div></div>__ENGINE_T__</div>
    </div>
    <div class="perk reveal"><b>Three ways to run it</b><span>Facials can lead, product can lead, or it runs 50/50, at the same pay for Evelyn.
      <a class="link-btn" href="#play" data-open="p-three">See the three ways &rarr;</a></span></div>
    <p class="foot-note reveal">Once artists join, members&rsquo; 10% with them costs Lumevina about $__ARTIST__ a member a month, __ARTIST_NOTE__.</p>
  </div>
</section>

<section id="play">
  <div class="wrap">
    <div class="sec-head center reveal">
      <p class="kicker">Play with it</p>
      <h2 class="h2" style="margin-top:14px">Your numbers. <span class="dim">Your call.</span></h2>
      <p class="lead">The math behind every number in this plan, with sliders. Put in Evelyn&rsquo;s real rent and prices and
      watch the plan move.</p>
    </div>
    <div class="play-tabs reveal" role="tablist" aria-label="Calculators">
      <button type="button" role="tab" id="t-pays" aria-controls="p-pays" aria-selected="true">Pays for itself</button>
      <button type="button" role="tab" id="t-three" aria-controls="p-three" aria-selected="false" tabindex="-1">Three ways</button>
      <button type="button" role="tab" id="t-month" aria-controls="p-month" aria-selected="false" tabindex="-1">Build your month</button>
      <button type="button" role="tab" id="t-product" aria-controls="p-product" aria-selected="false" tabindex="-1">If product leads</button>
    </div>

    <div class="play-panel" id="p-pays" role="tabpanel" aria-labelledby="t-pays">
      <div class="pp-head"><h3 class="pp-h">When Lumevina pays for itself</h3>
        <p class="pp-l">Dues against the business&rsquo;s bills. Move the sliders to Evelyn&rsquo;s actual rent and costs.</p></div>
      <div class="calc">
        <div class="calc-in">
          <label for="c-bills">Business bills a month <output id="o-bills"></output><input id="c-bills" type="range" min="800" max="3200" step="50" value="__BILLS_N__"></label>
          <label for="c-sup">Supplies per facial <output id="o-sup"></output><input id="c-sup" type="range" min="5" max="30" step="1" value="__SUP_N__"></label>
          <label for="c-dues">Average dues <output id="o-dues"></output><input id="c-dues" type="range" min="149" max="199" step="1" value="__DUES_N__"></label>
          <label for="c-pay">Evelyn&rsquo;s pay, before taxes <output id="o-pay"></output><input id="c-pay" type="range" min="0" max="8000" step="250" value="__PAY_N__"></label>
        </div>
        <div class="calc-out" aria-live="polite">
          <div class="co-pair">
            <div><div class="big grad num" id="o-floor"></div><div class="t">members pay the business</div></div>
            <div><div class="big num" id="o-payn"></div><div class="t" id="o-payt"></div></div>
          </div>
          <p class="s" id="o-plan"></p><p class="s" id="o-sub"></p></div>
      </div>
      <p class="calc-note">Card fee 2.9% + 30¢ and $__PERKS__ of member perks are included. Pay is before taxes, and her regular
      bookings, waxing, add-ons and retail pay her too, so the second number is the members-only view.</p>
      <div class="eq mt2"><span>__BILLS_TOTAL__</span><span class="op">÷</span><span>$__KEPT__</span><span class="op">=</span><span class="grad">__FLOOR__ members</span></div>
      <div class="num-grid">
        <div><div class="cols-h">The business&rsquo;s monthly bills</div><div class="cols-s">Spa costs only. Home, car and food come from her pay</div>__BILLS__</div>
        <div><div class="cols-h">What each member leaves</div><div class="cols-s">Per member, per month</div>__MEMBER__</div>
      </div>
      <div class="mt2"><div class="cols-h">What each step up the ladder leaves</div><div class="cols-s">Dues only. What&rsquo;s left after the business&rsquo;s bills is what Evelyn pays herself from</div>__LADDER__</div>
      <div class="mt2"><div class="cols-h">Paying Evelyn too</div><div class="cols-s">Members for dues alone to cover the business and her monthly pay, before taxes</div>
        <div class="costs three">__PAY__</div></div>
      <div class="mt2"><div class="cols-h">One-time launch costs</div><div class="cols-s">About __ONETIME_TOTAL__, paid back from dues above the business&rsquo;s bills by __PAYBACK__</div>
        <div class="costs three">__ONETIME__</div></div>
      <p class="foot-note">Why it&rsquo;s growth, not moved money: a regular who came every seven weeks spent about $124 a month.
      As a Glow member she spends $175, comes every month, and pays first.</p>
    </div>

    <div class="play-panel" id="p-three" role="tabpanel" aria-labelledby="t-three" hidden>
      <div class="pp-head"><h3 class="pp-h">Flip the lead. Keep the pay.</h3>
        <p class="pp-l">The same pay for Evelyn with the money coming mostly from facials, half and half, or mostly from product.
        Switch to see what changes, and flip the business the same way when the sales say so.</p></div>
      <div class="mode-ui">
        <div class="mode-switch" role="radiogroup" aria-label="How Lumevina runs">
          <span class="ms-thumb" aria-hidden="true"></span>
          <button type="button" role="radio" aria-checked="true" data-mode="facials">Facials lead</button>
          <button type="button" role="radio" aria-checked="false" data-mode="even">50/50</button>
          <button type="button" role="radio" aria-checked="false" data-mode="product">Product leads</button>
        </div>
        <label class="mode-pay" for="m-pay">Evelyn&rsquo;s pay, before taxes <output id="mo-pay"></output>
          <input id="m-pay" type="range" min="1000" max="8000" step="250" value="__MODE_PAY_N__"></label>
        <div class="mode-panel" aria-live="polite">
          <p class="mp-tag" id="mp-tag"></p>
          <div class="mix big"><b id="mp-mix"></b></div>
          <div class="mix-l"><span id="mp-fs"></span><span id="mp-rs"></span></div>
          <div class="mp-stats">
            <div><b class="num" id="mp-fpw"></b><span>facials a week</span></div>
            <div><b class="num" id="mp-subs"></b><span>Glow Routine subscribers</span></div>
            <div><b class="num" id="mp-hours"></b><span>hours in the chair a week</span></div>
            <div><b class="num grad" id="mp-pay"></b><span>for Evelyn, after the bills</span></div>
          </div>
          <ul class="mp-do" id="mp-do"></ul>
        </div>
      </div>
      <div class="perk"><b>The honest read</b><span>__MODE_READ__</span></div>
      <div class="mt2"><div class="cols-h">When to flip</div><div class="cols-s">The numbers decide, not the mood of one month</div>
        <div class="costs three">__FLIP_WHEN__</div></div>
      <div class="mt2"><div class="cols-h">The flip, in a week</div><div class="cols-s">Five things change; nothing is lost</div>
        <div class="costs five">__FLIP_HOW__</div></div>
    </div>

    <div class="play-panel" id="p-month" role="tabpanel" aria-labelledby="t-month" hidden>
      <div class="pp-head"><h3 class="pp-h">Pick the pay. Slide the mix.</h3>
        <p class="pp-l">How many facials and Glow Routine subscribers it takes to make a given amount, anywhere from all
        facials to all product, and what a premium price adds.</p></div>
      <div class="mixer">
        <div class="calc-in">
          <label for="x-pay">Evelyn&rsquo;s pay a month <output id="xo-pay"></output>
            <input id="x-pay" type="range" min="1000" max="20000" step="250" value="__MODE_PAY_N__"></label>
          <label for="x-mix">Where the money comes from <output id="xo-mix"></output>
            <input id="x-mix" type="range" min="0" max="100" step="5" value="50">
            <span class="ends"><span>All facials</span><span>All product</span></span></label>
          <label for="x-up">Premium price <output id="xo-up"></output>
            <input id="x-up" type="range" min="0" max="30" step="5" value="0" list="x-up-ticks">
            <span class="ends"><span>Today&rsquo;s prices</span><span>+30%</span></span></label>
          <datalist id="x-up-ticks"><option value="0"></option><option value="5"></option><option value="10"></option><option value="15"></option><option value="20"></option><option value="25"></option><option value="30"></option></datalist>
        </div>
        <div class="mix-out" aria-live="polite">
          <div class="mo-tile">
            <p class="mo-k">Facials a week</p><p class="mo-v num" id="xo-fpw"></p>
            <div class="chair"><b id="xo-chair"></b><i style="left:100%"></i></div>
            <p class="mo-note" id="xo-chair-t"></p>
          </div>
          <div class="mo-tile">
            <p class="mo-k">Glow Routine subscribers</p><p class="mo-v num grad" id="xo-subs"></p>
            <div class="chair open"><b id="xo-subbar"></b></div>
            <p class="mo-note">No ceiling. They can live anywhere in California, and later anywhere at all.</p>
          </div>
          <div class="mo-row"><span>Hours in the chair a week</span><b id="xo-hours"></b></div>
          <div class="mo-row"><span>Sales a month</span><b id="xo-sales"></b></div>
          <div class="mo-row"><span>Prices</span><b id="xo-prices"></b></div>
          <p class="mo-prem" id="xo-prem"></p>
        </div>
      </div>
      <div class="mt2"><div class="cols-h">Banked facials and extra days</div><div class="cols-s">Members can bank a month&rsquo;s facial.
        The dues are in, but the facial is still owed, and it can take a day that&rsquo;s normally off.</div>
        <div class="mixer bank">
          <div class="calc-in">
            <label for="b-m">Members <output id="bo-m"></output><input id="b-m" type="range" min="0" max="80" step="1" value="__BANK_M__"></label>
            <label for="b-r">Bank their facial in a given month <output id="bo-r"></output><input id="b-r" type="range" min="0" max="40" step="5" value="__BANK_R__"></label>
            <div class="bank-days" role="radiogroup" aria-label="Extra days">
              <span class="bd-k">Work a day that&rsquo;s normally off</span>
              <div class="bd-sw">
                <button type="button" role="radio" aria-checked="false" data-days="0">None</button>
                <button type="button" role="radio" aria-checked="true" data-days="2.1667">Every other week</button>
                <button type="button" role="radio" aria-checked="false" data-days="4.3333">Every week</button>
              </div>
            </div>
          </div>
          <div class="mix-out" aria-live="polite">
            <div class="mo-tile"><p class="mo-k">Facials owed right now</p><p class="mo-v num" id="bo-owed"></p><p class="mo-note" id="bo-owed-t"></p></div>
            <div class="mo-tile"><p class="mo-k">Added a month by the extra day</p><p class="mo-v num grad" id="bo-extra"></p><p class="mo-note" id="bo-extra-t"></p></div>
            <div class="mo-row"><span>If they all come back the same month</span><b id="bo-peak"></b></div>
            <div class="mo-row"><span>Extra slots a month</span><b id="bo-slots"></b></div>
            <div class="mo-row"><span>Backlog cleared in</span><b id="bo-clear"></b></div>
          </div>
        </div>
        <div class="costs three" style="margin-top:14px">__BANK_NOTES__</div>
      </div>
      <div class="mt2"><div class="cols-h">One person, or no limit</div><div class="cols-s">Why the mix matters more as the goal grows</div>
        <div class="costs three">__CEIL_NOTES__</div></div>
      <div class="mt2"><div class="cols-h">Why a premium price holds</div><div class="cols-s">What clients pay more for, once the app is on the App Store</div>
        <div class="costs four">__PREM_WHY__</div></div>
    </div>

    <div class="play-panel" id="p-product" role="tabpanel" aria-labelledby="t-product" hidden>
      <div class="pp-head"><h3 class="pp-h">Five facials a week. The shelf does the rest.</h3>
        <p class="pp-l">If Evelyn keeps the chair to about __PL_FPW__ facials a week, a monthly product subscription can carry the rest.
        It earns less per dollar but takes none of her hours.</p></div>
      <div class="calc">
        <div class="calc-in">
          <label for="p-fpw">Facials a week <output id="po-fpw"></output><input id="p-fpw" type="range" min="1" max="25" step="1" value="__PL_FPW__"></label>
          <label for="p-favg">Average facial <output id="po-favg"></output><input id="p-favg" type="range" min="150" max="260" step="5" value="__PL_FAVG__"></label>
          <label for="p-r">Glow Routine a month <output id="po-r"></output><input id="p-r" type="range" min="40" max="150" step="5" value="__PL_RPRICE__"></label>
          <label for="p-cogs">Product cost, share of price <output id="po-cogs"></output><input id="p-cogs" type="range" min="30" max="70" step="5" value="50"></label>
          <label for="p-bills">Business bills a month <output id="po-bills"></output><input id="p-bills" type="range" min="800" max="3200" step="50" value="__BILLS_N__"></label>
          <label for="p-pay">Evelyn&rsquo;s pay, before taxes <output id="po-pay"></output><input id="p-pay" type="range" min="0" max="8000" step="250" value="__PAY_N__"></label>
        </div>
        <div class="calc-out" aria-live="polite">
          <div class="co-pair">
            <div><div class="big grad num" id="po-subs"></div><div class="t" id="po-subs-t"></div></div>
            <div><div class="big num" id="po-left"></div><div class="t">left from facials after the bills</div></div>
          </div>
          <p class="s" id="po-sell"></p><p class="s" id="po-earn"></p></div>
      </div>
      <p class="calc-note">Supplies $__SUP_N__ a facial and card fees are included. Subscribers carry $4 of shipping and packaging, averaged.</p>
      <div class="num-grid mt2">
        <div><div class="cols-h">The chair · __PL_FPW__ facials a week</div><div class="cols-s">Facials still pay the bills, with some left over</div>__PL_CHAIR__</div>
        <div><div class="cols-h">What each Glow Routine subscriber leaves</div><div class="cols-s">Per subscriber, per month</div>__PL_SUB__</div>
      </div>
      <div class="perk"><b>The trade</b><span>$100 of facials keeps about $__PL_F100__; $100 of product keeps about $__PL_R100__. A facial member keeps
      about $__PL_MEMBER__ a month and takes an hour of Evelyn&rsquo;s time; a subscriber keeps about $__PL_RKEPT__ and takes none. About __PL_RATIO__
      subscribers earn what one member does.</span></div>
      <div class="mt2"><div class="cols-h">Subscribers needed</div><div class="cols-s">Glow Routine at $__PL_RPRICE__ a month, with five facials a week</div>
        <div class="costs four">__PL_GOALS__</div></div>
      <div class="mt2"><div class="cols-h">How to run it</div><div class="cols-s">If this becomes the plan</div>
        <div class="costs three how">__PL_HOW__</div></div>
      <p class="foot-note">At five facials a week, a part-time or shared room could cut the biggest bill. Every __PL_STEP__ less a month is one fewer
      member, or about __PL_STEP_SUBS__ fewer subscribers.</p>
    </div>
  </div>
</section>

<section class="close">
  <div class="wrap center reveal">
    <h2 class="h2">Paying for itself by day ninety. <span class="grad">Then it grows.</span></h2>
    <p class="fine">All figures are estimates from current menu prices and assumed costs. Replace the bills with Evelyn&rsquo;s real
    statements before deciding. A companion to the Lumevina Growth Blueprint. Not financial or legal advice.</p>
  </div>
</section>
<script>__JS__</script>
</body>
</html>
"""

PRINT_BODY = """
<section class="page">
  <div>
    <p class="kicker">Lumevina · The first 90 days</p>
    <h1 class="h1" style="margin-top:12px">Ninety days to a spa<br>that <span class="grad">pays you first.</span></h1>
    <p class="lead" style="margin-top:16px;max-width:6.5in">Memberships pay Lumevina&rsquo;s bills before the month even starts.
    Once they do, every facial, wax and product Evelyn sells is hers. This is the road there, and what comes after.</p>
  </div>
  <p class="lead" style="margin-top:6px"><strong>Day 1 is launch day, Thursday, December 3, 2026. Day 90 is Tuesday, March 2, 2027.</strong></p>
  <div><div class="cols-h">The road</div><div class="cols-s">Six steps. The first three start on launch day</div>
    <ol class="road">__ROADMAP__</ol></div>
  <div><div class="cols-h">The milestones</div><div class="cols-s">Members, and what each number unlocks</div>
    <div class="miles">__MILES__</div></div>
  <p class="fine" style="font-size:9pt;color:var(--text-2)">Pages 2 to 5 are the plan: thirteen weeks, new clients, talent, and after day 90.
  The appendix, pages 6 to 10, has the numbers behind it for Ruben and the accountant.</p>
  __F1__
</section>

<section class="page tight">
  <div>
    <p class="kicker">How to get there</p>
    <h2 class="h2" style="margin-top:10px">Thirteen weeks. <span class="dim">One offer at a time.</span></h2>
  </div>
  <div class="chart-card">
    <h3>Members, week by week</h3>
    <p class="sub">Line: the plan. Shaded: slow to strong. Dashed: __FLOOR__ members, where Lumevina pays for itself.</p>
    __PACE_SVG__
  </div>
  <div><div class="cols-h">Week by week</div><div class="cols-s">Members by the end of each stretch · the plan</div>__PACE__</div>
  <div class="offer hl"><p class="kicker">__SCRIPT_K__ · two minutes at the end of every facial</p>
    <p class="of-big" style="font-size:12.5pt;line-height:1.35;letter-spacing:-0.015em;margin-top:6px">__SCRIPT_V__</p>
    <p class="of-ask">Book it before she leaves. A facial on the calendar is a member who stays.</p></div>
  __F2__
</section>

<section class="page">
  <div>
    <p class="kicker">New clients</p>
    <h2 class="h2" style="margin-top:10px">Two new faces a week. <span class="dim">The next members.</span></h2>
    <p class="lead" style="margin-top:12px;font-size:11pt">Evelyn&rsquo;s regulars start the membership. New clients keep it growing,
    and cover the ones who move or cancel. Six ways in, each cheap, each counted on the Saturday scoreboard.</p>
  </div>
  <div class="new6">__NEWC__</div>
  <div class="perk"><b>__NEWP_K__</b><span>__NEWP_V__</span></div>
  <div class="two">
    <div><div class="cols-h">Where the __PLAN__ come from</div><div class="cols-s">The plan, by day 90</div>__SOURCES__</div>
    <div><div class="cols-h">If week 7 (__WEEK7__) ends under __BEHIND_N__ members</div><div class="cols-s">Pull these levers, in this order</div>
      <div class="costs behind" style="grid-template-columns:1fr 1fr">__BEHIND__</div></div>
  </div>
  __F3__
</section>

<section class="page">
  <div>
    <p class="kicker">Talent, alongside</p>
    <h2 class="h2" style="margin-top:10px">Scout now. <span class="dim">Sign at day 90.</span></h2>
    <p class="lead" style="margin-top:12px;font-size:11pt">Both run from day one. The talent search is about two hours a week, mostly Ruben,
    and never takes Evelyn out of the treatment room. Nothing gets signed until the members are there to offer.</p>
  </div>
  <div class="three">__TALENT__</div>
  <div><div class="cols-h">The day-90 gate</div><div class="cols-s">One number decides the next step</div>
    <div class="offers">__GATE__</div></div>
  <div class="perk"><b>__WHY_K__</b><span>__WHY_V__</span></div>
  <div><div class="cols-h">The Saturday scoreboard</div><div class="cols-s">Five numbers, every week. The dashboard counts most of them.</div>
    <div class="costs" style="grid-template-columns:repeat(5,1fr)">__SCORE__</div></div>
  __F4__
</section>

<section class="page">
  <div>
    <p class="kicker">After day 90</p>
    <h2 class="h2" style="margin-top:10px">Two engines. <span class="dim">Both keep running.</span></h2>
    <p class="lead" style="margin-top:12px;font-size:11pt">Members keep coming from the chair and from referrals. Artists add a second
    income on top. Each gate is a number, so every step is earned by the one before it.</p>
  </div>
  <div class="chart-card">
    <h3>The next two years</h3>
    <p class="sub">Members above; the talent track below. Dashed lines are the gates.</p>
    __LANES_SVG__
  </div>
  <div class="two">
    <div><div class="cols-h">Engine 1 · Members</div><div class="cols-s">The chair, new clients, referrals</div>__ENGINE_M__</div>
    <div><div class="cols-h">Engine 2 · Talent</div><div class="cols-s">Matches the Growth Blueprint&rsquo;s pipeline</div>__ENGINE_T__</div>
  </div>
  <div class="perk"><b>Three ways to run it</b><span>Facials can lead, product can lead, or it runs 50/50, at the same pay for Evelyn.
  Appendix pages 7 to 10 show each one, and when to flip.</span></div>
  <div class="closer">
    <h2 class="h2">Paying for itself by day ninety. <span class="grad">Then it grows.</span></h2>
    <p class="fine" style="margin-top:10px">All figures are estimates from current menu prices and assumed costs. Replace the bills with
    Evelyn&rsquo;s real statements before deciding. A companion to the Lumevina Growth Blueprint. Not financial or legal advice.</p>
  </div>
  __F5__
</section>

<section class="page tight">
  <div>
    <p class="kicker">Appendix · The numbers behind it</p>
    <h2 class="h2" style="margin-top:10px">Why __FLOOR_W_L__. <span class="dim">Dues pay the business.</span></h2>
    <p class="lead" style="margin-top:10px;font-size:11pt">For Ruben and the accountant. Dues arrive first; past the bills, the rest is profit.</p>
  </div>
  <div class="two">
    <div><div class="cols-h">The business&rsquo;s monthly bills</div><div class="cols-s">Spa costs only. Home, car and food come from her pay</div>__BILLS__</div>
    <div><div class="cols-h">What each member leaves</div><div class="cols-s">Per member, per month</div>__MEMBER__</div>
  </div>
  <div class="eq"><span>__BILLS_TOTAL__</span><span class="op">÷</span><span>$__KEPT__</span><span class="op">=</span><span class="grad">__FLOOR__ members</span></div>
  <div><div class="cols-h">What each step up the ladder leaves</div><div class="cols-s">Dues only. What&rsquo;s left after the business&rsquo;s bills is what Evelyn pays herself from</div>__LADDER__</div>
  <div><div class="cols-h">One-time launch costs</div><div class="cols-s">About __ONETIME_TOTAL__, paid back from dues above the business&rsquo;s bills by __PAYBACK__</div>
    <div class="costs three">__ONETIME__</div></div>
  <div><div class="cols-h">Paying Evelyn too</div><div class="cols-s">Members for dues alone to cover the business and her monthly pay, before taxes. Her regular bookings pay her too</div>
    <div class="costs three">__PAY__</div></div>
  <p class="fine" style="font-size:8.5pt;color:var(--text-2)">Why it&rsquo;s growth, not moved money: a regular who came every seven weeks
  spent about $124 a month. As a Glow member she spends $175, comes every month, and pays first.</p>
  __F6__
</section>

<section class="page tight">
  <div>
    <p class="kicker">Appendix · Three ways to run it</p>
    <h2 class="h2" style="margin-top:10px">Flip the lead. <span class="dim">Keep the pay.</span></h2>
    <p class="lead" style="margin-top:10px;font-size:11pt">__MODE_PAY__ a month for Evelyn, after the bills, three ways. The web version has the switch.</p>
  </div>
  <div class="mode-cols">__MODE_COLS__</div>
  <div class="perk"><b>The honest read</b><span>__MODE_READ__</span></div>
  <div><div class="cols-h">When to flip</div><div class="cols-s">The numbers decide, not the mood of one month</div>
    <div class="costs three">__FLIP_WHEN__</div></div>
  <div><div class="cols-h">The flip, in a week</div><div class="cols-s">Five things change; nothing is lost</div>
    <div class="costs" style="grid-template-columns:repeat(5,1fr)">__FLIP_HOW__</div></div>
  __F7__
</section>

<section class="page tight">
  <div>
    <p class="kicker">Appendix · Build your month</p>
    <h2 class="h2" style="margin-top:10px">Pick the pay. <span class="dim">Slide the mix.</span></h2>
    <p class="lead" style="margin-top:10px;font-size:11pt">Facials a week and Glow Routine subscribers for each goal. The web version has the sliders.</p>
  </div>
  <div>__MIX_GRID__</div>
  <div class="costs three">__CEIL_NOTES__</div>
  <div><div class="cols-h">A premium price</div><div class="cols-s">At 50 / 50 and __MODE_PAY__ a month for Evelyn. What clients pay more for, once the app is on the App Store</div>
    __PREM_T__</div>
  <div class="costs" style="grid-template-columns:repeat(4,1fr)">__PREM_WHY__</div>
  __F8__
</section>

<section class="page tight">
  <div>
    <p class="kicker">Appendix · Banked facials and extra days</p>
    <h2 class="h2" style="margin-top:10px">Paid for. <span class="dim">Still owed.</span></h2>
    <p class="lead" style="margin-top:10px;font-size:11pt">Members can bank a month&rsquo;s facial. The dues are in, but the facial comes back later,
    and in a busy month it can take a day that&rsquo;s normally off.</p>
  </div>
  <div><div class="cols-h">Facials owed at any time</div><div class="cols-s">Worth, in dues already collected, and the days of work to clear them (6 facials a day)</div>
    __BANK_GRID__</div>
  <div><div class="cols-h">Working a day that&rsquo;s normally off</div><div class="cols-s">Banked facials take the extra slots first; the rest are new bookings, 80% full</div>
    __EXTRA_GRID__</div>
  <div class="perk"><b>To make more</b><span>__EXTRA_STORY__</span></div>
  <div class="costs three">__BANK_NOTES__</div>
  __F9__
</section>

<section class="page tight">
  <div>
    <p class="kicker">Appendix · If product leads</p>
    <h2 class="h2" style="margin-top:10px">Five facials. <span class="dim">The shelf does the rest.</span></h2>
    <p class="lead" style="margin-top:10px;font-size:11pt">About five facials a week, and a monthly product subscription that takes none of Evelyn&rsquo;s hours.</p>
  </div>
  <div class="two">
    <div><div class="cols-h">The chair · __PL_FPW__ facials a week</div><div class="cols-s">Facials still pay the bills, with some left over</div>__PL_CHAIR__</div>
    <div><div class="cols-h">What each Glow Routine subscriber leaves</div><div class="cols-s">Per subscriber, per month</div>__PL_SUB__</div>
  </div>
  <div class="perk"><b>The trade</b><span>$100 of facials keeps about $__PL_F100__; $100 of product keeps about $__PL_R100__. A member keeps about
  $__PL_MEMBER__ and takes an hour; a subscriber keeps about $__PL_RKEPT__ and takes none. About __PL_RATIO__ subscribers earn what one member does.</span></div>
  <div><div class="cols-h">Subscribers needed</div><div class="cols-s">Glow Routine at $__PL_RPRICE__ a month, with five facials a week</div>
    <div class="costs" style="grid-template-columns:repeat(4,1fr)">__PL_GOALS__</div></div>
  <div><div class="cols-h">How to run it</div><div class="cols-s">If this becomes the plan</div>
    <div class="costs three how">__PL_HOW__</div></div>
  <p class="fine" style="font-size:8.5pt;color:var(--text-2)">At five facials a week, a part-time or shared room could cut the biggest bill.
  Every __PL_STEP__ less a month is one fewer member, or about __PL_STEP_SUBS__ fewer subscribers.</p>
  __F10__
</section>
</body>
</html>
"""



def fill(h, web):
    rv = " reveal" if web else ""
    rep = {
        "__FLOOR_W__": WORDS.get(FLOOR, str(FLOOR)), "__FLOOR_W_L__": WORDS.get(FLOOR, str(FLOOR)).lower(),
        "__FLOOR__": str(FLOOR), "__PLAN__": str(PLAN), "__FLOOR2__": str(FLOOR_WITH_ARTISTS),
        "__KEPT__": "%d" % round(KEPT), "__BILLS_TOTAL__": money(BILLS_TOTAL), "__ARTIST__": "%d" % ARTIST_PERK,
        "__BILLS_N__": str(BILLS_TOTAL), "__SUP_N__": "%d" % SUPPLIES, "__DUES_N__": "%d" % DUES, "__PERKS__": "%.2f" % PERKS, "__ONETIME_TOTAL__": money(ONE_TIME_TOTAL), "__PAYBACK__": PAYBACK, "__BEHIND_N__": str(LIKELY[7] - 2), "__WEEK7__": fmt_d(DAY1 + _dt.timedelta(days=48)),
        "__ARTIST_NOTE__": ("and paying for itself then takes %d members" % FLOOR_WITH_ARTISTS) if FLOOR_WITH_ARTISTS > FLOOR
                           else ("and paying for itself still takes %d" % FLOOR),
        "__PACE_SVG__": pace_svg(), "__LANES_SVG__": lanes_svg(),
        "__BILLS__": bills_rows(), "__MEMBER__": member_rows(), "__LADDER__": ladder_html(),
        "__ONETIME__": onetime_html(), "__PAY__": pay_html(), "__PAY_N__": str(PAY_DEFAULT), "__PACE__": pace_html(), "__SOURCES__": sources_html(),
        "__SCRIPT_K__": SCRIPT[0], "__SCRIPT_V__": SCRIPT[1],
        "__BEHIND__": "".join('<div class="c"><b>%s</b><span>%s</span></div>' % b for b in BEHIND),
        "__TALENT__": talent_html(rv), "__GATE__": gate_html(rv), "__WHY_K__": WHY_FIRST[0], "__WHY_V__": WHY_FIRST[1],
        "__ROADMAP__": road_html(), "__MILES__": miles_html(),
        "__NEWC__": "".join('<div class="g%s"><b>%s</b><p>%s</p></div>' % (rv, a, b) for a, b in NEW_CLIENTS),
        "__NEWP_K__": NEW_PATH[0], "__NEWP_V__": NEW_PATH[1],
        "__MODE_READ__": ("At the same pay, product leading frees about %d hours a week in the chair but needs about %d more "
                          "subscribers. It pays off once Evelyn&rsquo;s facial hours are full, or when she wants them back, "
                          "not before." % (round(MODES[0]["hours"] - MODES[2]["hours"]), MODES[2]["subs"] - MODES[0]["subs"])),
        "__EXTRA_STORY__": (lambda r: "Open a Monday every other week: about %d more slots a month. After the banked facials, about %d are new bookings, "
                             "roughly +%s a month, or about %s a year, for about %d extra days of work a month."
                             % (round(r[2]), round(r[4]), money(round(r[5], -1)), money(round(r[5] * 12, -3)), round(EXTRA[1][0])))(bank_math(BANK_MEMBERS, BANK_RATE, EXTRA[1][0])),
        "__BANK_GRID__": bank_grid_html(), "__EXTRA_GRID__": extra_grid_html(), "__BANK_NOTES__": cards2(BANK_NOTES),
        "__BANK_M__": str(BANK_MEMBERS), "__BANK_R__": str(round(BANK_RATE * 100)),
        "__MIX_GRID__": mix_grid_html(), "__PREM_T__": prem_html(), "__PREM_WHY__": cards2(PREM_WHY),
        "__CEIL_NOTES__": cards2(CEIL_NOTES), "__CHAIR_MAX__": str(CHAIR_MAX), "__CHAIR_TOP__": money(round(CHAIR_TOP, -2)),
        "__MODE_COLS__": mode_cols_html(), "__FLIP_WHEN__": cards2(FLIP_WHEN), "__FLIP_HOW__": cards2(FLIP_HOW),
        "__MODE_PAY__": money(MODE_PAY), "__MODE_PAY_N__": str(MODE_PAY),
        "__PL_CHAIR__": rows(PL_CHAIR, ("Left for Evelyn’s pay", money(round(F_LEFT, -1)))),
        "__PL_SUB__": rows(PL_SUB, ("Each subscriber leaves", "$%d" % round(R_KEPT))),
        "__PL_GOALS__": pl_goals_html(), "__PL_HOW__": pl_how_html(),
        "__PL_F100__": "%d" % int(F_KEPT_EACH / F_AVG * 100), "__PL_R100__": "%d" % round(R_KEPT / R_PRICE * 100),
        "__PL_MEMBER__": "%d" % round(KEPT), "__PL_RKEPT__": "%d" % round(R_KEPT), "__PL_RATIO__": "%.1f" % (KEPT / R_KEPT),
        "__PL_STEP__": money(round(KEPT, -1)), "__PL_STEP_SUBS__": {4: "four", 5: "five", 6: "six"}.get(round(round(KEPT, -1) / R_KEPT), "several"),
        "__PL_FPW__": str(FPW), "__PL_FAVG__": "%d" % F_AVG, "__PL_RPRICE__": "%d" % R_PRICE,
        "__ENGINE_M__": engine_rows(ENGINE_M), "__ENGINE_T__": engine_rows(ENGINE_T), "__SCORE__": score_html(),
    }
    for k in sorted(rep, key=len, reverse=True):
        h = h.replace(k, rep[k])
    return h


base = CSS["BASE_CSS"].replace("__FONT__", FONT) + LP_CSS
web = HEAD.replace("__CSS__", base + CSS["WEB_CSS"] + LP_WEB) + fill(WEB_BODY, True).replace(
    "__JS__", WEB_JS.replace("__PERKS__", "%s" % PERKS).replace("__SUP__", "%s" % SUPPLIES)
    .replace("__MODES_JSON__", json.dumps([{k: m[k] for k in ("id", "name", "share", "tag", "do")} for m in MODES], ensure_ascii=True))
    .replace("__F_AVG__", "%s" % F_AVG).replace("__F_KEPT__", "%.4f" % F_KEPT_EACH).replace("__R_PRICE__", "%s" % R_PRICE)
    .replace("__R_KEPT__", "%.4f" % R_KEPT).replace("__BILLS_N__", str(BILLS_TOTAL))
    .replace("__CHAIR_MAX__", str(CHAIR_MAX)).replace("__R_COST__", "%s" % R_COST_ABS).replace("__R_SHIP__", "%s" % R_SHIP)
    .replace("__BANK_CARRY__", str(BANK_CARRY)).replace("__DAY_SLOTS__", str(DAY_SLOTS)).replace("__FILL__", str(FILL))
    .replace("__MEMBER_VALUE__", str(MEMBER_VALUE)).replace("__PLAN_ROOM__", str(PLAN_ROOM)).replace("__MONTH6__", str(MONTH6)))
foot = lambda n: '<div class="pfoot"><span>Lumevina · The first 90 days</span><span>%d / 10</span></div>' % n
pr = HEAD.replace("__CSS__", base + CSS["PRINT_CSS"] + LP_PRINT) + fill(PRINT_BODY, False)
for i in range(10, 0, -1):
    pr = pr.replace("__F%d__" % i, foot(i))

for name, html in (("web.html", web), ("print.html", pr)):
    assert "__" not in html.replace("__proto__", ""), [l for l in html.split("\n") if "__" in l][:3]
    html = html.encode("ascii", "xmlcharrefreplace").decode("ascii")
    with open(os.path.join(OUT, name), "w") as f:
        f.write(html)
    print(name, len(html), "floor", FLOOR, "kept %.2f" % KEPT)
