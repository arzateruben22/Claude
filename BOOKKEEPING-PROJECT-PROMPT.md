# Handoff prompt: bookkeeping and cash-planning app (paste everything below the line into a new conversation)

---

I'm starting a new side project: a private bookkeeping and cash-planning app for small service businesses. **Lumevina Aesthetics Spa** (Evelyn Romero's esthetics studio in Canoga Park, City of Los Angeles, CA) is the first business that will use it, and it's the test case for everything. Build it as its own product, designed from day one for more than one business, with Lumevina as the first one set up.

My full requirements are in the attached file **Lumevina-Bookkeeping-Prompt.txt**. Treat it as the spec, with one change: **the books this app keeps start with tax year 2027 (January 1 – December 31, 2027)**, not 2026. Below is the context you need, what we already learned, what to build first, and how to work with me.

## The year: 2027
- **2027 is the year the app runs.** Every transaction, reconciliation, quarterly packet, reserve and deadline it manages starts January 1, 2027. Today is early December 2026, so the goal is that by January 1 Evelyn can at least add purchases and payments and import her sales, so nothing from January is missed. QuickBooks sync can follow; file imports cover the gap.
- **2026 is history, not work.** PIE and her accountant close 2026 and prepare the 2026 returns outside this app. The app only stores the 2026 documents privately for reference (the PIE reports, the year-end statements, the 2026 returns once filed).
- **The starting point is December 31, 2026.** Opening balances for January 1, 2027 come from the accountant's final 2026 year-end figures (balance sheet, bank and card balances, inventory, unused gift certificates, package and membership balances, deposits held, sales tax owed). Until she confirms them, show them as "waiting on 2026 close" and keep them clearly separate from 2027 activity.
- **The first quarterly packet is Q1 2027** (January–March), drafted automatically after March 31, 2027. Q2, Q3 and Q4 follow, then the 2027 annual handoff for the 2027 returns.

## Who uses it
- **The owner** (Evelyn): weekly books from her phone, a few minutes a week, plain English.
- **Her accountant** (a friend): a separate login to review, comment, fix category mappings, approve adjustments, sign off and lock periods, and set every tax assumption.
- **Me** (Ruben, building it): not an accountant. Explain decisions plainly, and ask me only for decisions that are really mine.

## What already exists (reuse where it helps; keep finance separate)
Lumevina already has a website and an owner dashboard ("Studio") I built in another project (GitHub: arzateruben22/Claude, folder `lumevina/`): vanilla HTML/CSS/JS on Cloudflare, a Supabase Postgres database with Deno edge functions, Stripe Checkout (cards, deposits, memberships, gift certificates, shop orders), and Resend email. It records bookings, the $50 facial deposits, studio checkouts with per-item discounts, shop orders (pickup, shipped and drop-shipped), gift certificates, Glow memberships and Glow Points. Those are useful sales sources for reconciling.

**Keep the finance app separate from the client site:** its own Supabase project (or other database), its own address, its own sign-in with multifactor. Client treatment records and skin plans must never be reachable from it, and finance data must never be reachable from the client site. Connect to Lumevina's data only through read-only exports or a narrow read-only API.

## What I already noticed in the numbers (2026 context, for testing and the opening balances)
The 2026 PIE figures in the spec aren't periods this app closes. Use them as **test fixtures** for the comparison and reconciliation features, and as a reason to get clean opening balances.
- **The two PIE reports disagree by exactly $1,615.91.** July's Jan–Jul income ($89,530.88) plus August income ($13,705.23) = $103,236.11, but August's Jan–Aug income is $101,620.20. The gap equals the Apple Cash change for Jan–Jul ($2,022.96 → $407.05). Expenses carry over exactly ($78,753.46 + $4,776.38 = $83,529.84). So the August report reclassified $1,615.91 of earlier income. Keep both originals, and put it on the list of questions for the accountant's 2026 close, because it affects the opening balances.
- Every other test figure in the spec checks out: July net $3,739.93; August net $8,928.85; Jan–Aug net $18,090.36; the ticket ($200 + $60 + $6 + $20 = $286, minus an $8 fee = $278 in the bank); and the reserve test ($10,000 − $2,500 tax target − $2,000 bills − $1,000 cushion = $4,500 available, with $500 still to move to tax savings).
- Also for the 2026 close: $43,114.20 of year-to-date uncategorized expense ($3,221.20 in August), and August rent blank after $1,900 in July. The lesson for 2027: categorize as it happens, so these never pile up again.

## Risks to check first (verify against current official docs; don't assume)
1. **QuickBooks Online API access:** going live needs an Intuit developer app and their production review, which can take weeks. Start that early, build against the Intuit sandbox and file imports meanwhile, and check current API pricing or partner-program terms.
2. **Intuit's data terms on AI:** confirm what's allowed before sending any QuickBooks data to an AI model. Until confirmed, the AI sees only synthetic data or data the owner typed into this app herself.
3. **GlossGenius has no public API:** use its downloadable reports (CSV) for sales and payouts.
4. **Bank data:** to start, use QuickBooks' own bank feeds (read via the API) plus statement imports (CSV, OFX, PDF). Don't add a paid bank aggregator in v1.
5. **Tax:** the app never decides tax treatment. Sales-tax rules for services versus retail, tip treatment, revenue recognition for deposits, packages, gift certificates and memberships, and estimated-tax methods are all set or approved by the accountant. The app stores her decisions, cites the official source and date, and flags anything uncertain to her.
6. **CDTFA rates and filing frequency:** come from her actual CDTFA notice and the CDTFA rate lookup, not the management reports. The spec tests exactly this conflict.

## Engineering rules (non-negotiable)
- **Money:** integer cents (or Postgres `numeric`) everywhere, never floating point. A real **double-entry ledger** where every entry balances. Imports are **idempotent**: a second import changes nothing (a stable key per source row plus hashes). Every number on screen opens its calculation and its sources.
- **QuickBooks is the official ledger.** v1 is read-only. Drafted entries stay in this app until a later, explicit, per-entry write-back approval step.
- **Security:** roles (owner, accountant), multifactor sign-in, row-level security per business, files and tokens encrypted, backups, a full audit trail (who, what, when, why), and signed-off periods locked unless reopened with a reason.
- **Privacy:** synthetic data in development and tests. Real statements, credentials and client information stay out of source control, out of AI prompts and out of this chat. Store the PIE PDFs privately in the app, not in the repo.
- **AI** only explains, suggests categories and drafts questions, and every answer links to the entry, statement or official guidance it relies on. Use Claude through the official Anthropic SDK.

## Build order (each phase works on its own, with clearly labeled sample data)
1. **Plan and estimate first:** inspect the spec and propose the smallest architecture: stack, data model (businesses, accounts, ledger entries, source documents, matches, reserves, deadlines, users and roles, audit log). Include a one-time and monthly cost estimate (hosting, database, storage, QuickBooks API, AI). Wait for my OK before building.
2. **Ledger core and imports:** the business setup questionnaire (entity, tax election, basis, fiscal year, last reconciled month, accounts, channels, opening reserves, who files what, with unknowns left visible), CSV imports (Stripe payouts, GlossGenius, bank and card statements, Lumevina website orders), matching order → processor charge → payout → bank deposit, and duplicate-proof re-imports. Prove the $286 → $278 ticket and a second import leaving totals unchanged.
3. **Phone home screen, inbox and Monday summary:** the four answers (spend or pay myself, move to savings, what's due, what needs me), each with its calculation. "Add a purchase or payment" by photo, sentence or file, with splits. Personal-card purchase → reimbursement matching. A one-tap "personal" flag. The reserve calculator (prove the $4,500 / $500 test, and show a shortfall).
4. **QuickBooks read-only sync:** OAuth, chart of accounts, balances, transactions, reports, last-sync and data-through dates, reconnects, and edits and deletions without duplicates. Load the December 31, 2026 opening balances once the accountant confirms them. The dated-report comparison feature (prove it with the 2026 PIE fixtures and the $1,615.91) then checks 2027 reports against QuickBooks.
5. **Month close and the quarterly packet (first real one: Q1 2027):** reconciliations to statement balances, aging of open items, specific questions with saved rules. A quarter-end draft: P&L by month, balance sheet, cash flows and a one-page owner summary. It must balance, cash must agree across statements, and it stays a draft while anything is missing. The accountant's download: PDFs, CSVs, trial balance, general ledger, reconciliations, receipts index and open questions. Signing off locks the period.
6. **Deadlines calendar for 2027** (Los Angeles time), each date verified on the official site with the date checked:
   - CDTFA sales and use tax returns for 2027 periods, on the frequency in her actual CDTFA notice.
   - Federal and California estimated tax installments for tax year 2027 (their schedules and percentages differ), using the accountant's numbers.
   - The City of LA business tax renewal due in early 2027. It's based on 2026 gross receipts, so it needs a figure from the 2026 close.
   - Board of Barbering and Cosmetology license expirations.
   - The 2026 return deadlines, tracked only as reminders and handled by her accountant.
   Reminders 30, 7 and 1 days before, with "filed" and "paid" tracked separately.
7. **Later:** approved write-back to QuickBooks, a 13-week forecast and scenarios, and retail margin.

Also include these test cases from the spec: a gift certificate sold and redeemed later; a missing rent line; a change to a closed month (blocked, or reopened with a reason); and a CDTFA notice whose filing schedule differs from the reports.

## How I like to work
- Show me working screens early. Use the preview or screenshots, phone-sized first.
- Keep the design calm and easy to read. Big numbers, plain English, no accounting jargon on the owner's screens (the accountant's screens can be technical).
- Before anything that costs money, touches a live account or can't be undone, ask me first.
- Keep a running checklist of the credentials and decisions you need from me (Intuit developer account, QuickBooks company and edition, CDTFA notice, entity and tax election for 2027, the accountant's 2027 estimated-tax method, the December 31, 2026 opening balances, the accountant's email, and so on). Flag anything that has to be ready by January 1, 2027. Never ask me to paste secrets into the chat; use the secure credential form.

Start with phase 1: read the attached spec, ask me only the questions that block the plan, then give me the architecture, the data model and the cost estimate, plus a dated plan for what can be working by January 1, 2027 and by the Q1 2027 close.
