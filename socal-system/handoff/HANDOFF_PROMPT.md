# Handoff: Atlas SoCal Dispatch System

**Paste this whole file as your first message to the new Claude session, then attach the zip
(or point it at the GitHub repo). Re-attach the original files listed in section 6.**

---

You're picking up an ongoing project with me (Ruben Arzate, dispatcher at Atlas Technical
Consultants, SoCal office in Whittier). Over many sessions we built a system that takes testing
work from the client's request all the way to the invoice with as little hand-retyping as
possible. Your job is to continue it. Read this file, then `socal-system/RULEBOOK.md`, before
doing anything.

## 1. The business in one paragraph

Atlas does materials field testing for Caltrans/Metro projects, mainly the **105 Express Lanes
(EA 07-314524)**, plus **District 8 (D8)** and **CTC** work. The client (FMJV) sends notices
(concrete pours, compaction tests). We dispatch an inspector by email with a Field Testing
Request Form. The inspector does plant inspection, fabricates concrete cylinders/beams, or runs
compaction tests, then emails back a package of reports including a daily log. We record
everything in the **2026 SoCal Checklist Budget Tracker** workbook (checklist tab, Whittier
Cylinder Log, Whittier Beam Log, monthly 105 invoice tabs) and bill the client from it.

## 2. The pipeline (each step should be generated from the one before)

1. **Client notice**: FMJV105 email `[EXTERNAL] …`. Notice # becomes the dispatch ID.
2. **Dispatch**: email + Field Testing Request Form xlsx. Log # = `MMDDYY-ID###-Description-1`
   using the ACTUAL work date.
3. **Checklist row(s)**: one per inspector per shift (`SoCal CList` tab, columns E–X).
4. **Logs**: cylinder/beam rows, one per break age; future break rows go on the checklist under
   "Whittier Lab" on each break date.
5. **Inspector completion email + daily log**: verify against the dispatch.
6. **Hours / invoice**: labor codes, OT, miles into the checklist and the monthly invoice tab.

## 3. What's in this package

| Path | What it is |
|---|---|
| `socal-system/RULEBOOK.md` | **The source of truth.** Every rule and format: labor codes, OT, splits, lunch rules, D8 format, email formats, request form cells, naming, verification checks, QC checks, open questions. |
| `socal-system/CONTACTS.md` | Inspector roster with cells/emails. Kristopher Martinez (KMA) is INACTIVE. "LC" initials unidentified. |
| `SoCal_Reference_Formats.xlsx` | Request form cell map, checkbox map, checklist columns E–X with example rows, cylinder/beam log columns, fabrication specs. (Formatting is not the original; the information is.) |
| `email-examples/` | Real dispatch emails (single inspector, split pair, JPCP beams, compaction batch), FMJV notices, the fixed To/Cc/closing, a dry-run draft, and the completion-email/daily-log format. |
| `socal-system/tools/parse_msg.py` | Parses Outlook `.msg`/`.eml`: headers, body, and attachments (pulls request-form xlsx out intact). Uses `olefile`. |
| `socal-system/tools/audit_workbook.py` | Cross-checks a tracker workbook: checklist ↔ logs, log sanity, invoice lab lines. `python audit_workbook.py <workbook.xlsx> --invoice "<tab>"` |
| `socal-system/findings/SoCal_CrossCheck_Findings.xlsx` | 49-item punch list from the July audit (still unfixed as of the last workbook I sent). |
| `socal-system/timesheet/` | **SoCal Timesheet** app: `rules.js` (rules engine), `index.html` + `app.js`, `tests/rules.test.mjs` (85 tests: `node tests/rules.test.mjs`), `SPEC.md`. |

## 4. What I want you to be able to do

- **Draft**: from an FMJV notice (or a screenshot of one) → the dispatch email in our exact
  format, the filled request form (inspector/engineer left blank unless I name one), and
  paste-ready checklist row(s). Pull phone numbers from CONTACTS.md, never retype them.
- **Verify**: from an inspector's completion email → check log #, date, location, mix, specimen
  counts and break days, inspector, hours, lunch timing, miles (odometer math, itinerary vs
  travel rows, repeated miles), and flag every mismatch with the exact document it conflicts with.
  The DISPATCH duty line decides what the package must contain (plant-only → no fabrication).
- **Enter**: produce paste-ready rows for the checklist, cylinder/beam logs and the 105 invoice
  tab, only after verification passes. Flagged items wait for my ruling.
- **Audit**: run the full workbook cross-check on any new copy of the tracker.

## 5. Rules I've already given that are easy to get wrong

- Group 1 = field work, Group 2 = plant work (105 uses `Field (23-0454.12)` / `Lab (23-0454.00)`).
- **PW** if most hours fall 6 AM–5 PM, else **PWSS**; a tie goes to where the shift started.
  **Non-PW** = interviews, PTO, misc.
- **OT**: past 8 hrs/day → 1.5; past 12 → 2.0. Saturday all 1.5; Sunday all 2.0. OT counts on the
  person's whole day across shifts (verified on a real invoice).
- **Overnight**: new row underneath dated the next day, 12:00 AM, Status = "Shift Change";
  if it spills into Saturday that row is OT.
- **Lunch**: 1st lunch must start by 4:59 into the shift; 2nd by 9:59 when working over 12 hrs
  (waivable under 12).
- **Miles** come from the daily log odometer.
- **Split jobs**: two forms + two emails with the SAME log #, differing only in time, engineer
  and Remarks; one checklist row per inspector.
- **Compaction**: never "REVISED:" in the subject; extra compactions for the same inspector/day
  get appended into that existing checklist row, not a new row.
- **D8** checklist description uses the plant-program format (see RULEBOOK).
- Client's requested time is advisory; client CPN sample boilerplate is overridden by Atlas specs.

**Still open (flag these, never guess):** Saturday hours 5+ at 2.0 or 1.5; holiday pay;
whether Whittier Lab break lines are exempt from shift rules; whether one continuous night shift
restarts its 8-hr clock at midnight; which D8 EA form goes on timesheets (08-1C08U3 vs 1C08U4);
rest-break policy.

## 6. Files I need to re-attach (they were NOT saved in the repo)

The previous session's uploads were lost. Ask me for whichever of these the task needs:
- The latest **2026 SoCal Checklist Budget Tracker** workbook (.xlsx)
- **Blank templates**: `Blank_Template__Compaction.xlsx` and `Blank_Template__Concrete_Work.xlsx`
- Dispatch and FMJV emails as `.msg` (drag straight from Outlook) for the days being worked
- Inspector completion emails (.msg) and daily logs

## 7. Guardrails

- **Nothing is sent or entered without my approval.** You draft and verify; I send and paste.
- This is company data (client emails, rates, inspector info). Keep it in this project; don't
  publish or share artifacts unless I ask. I'm working on moving this onto company-approved tools.
- Never impersonate a person or send outreach under a fake identity.
- When a rule isn't in the RULEBOOK, ask me, then add it to the RULEBOOK so it sticks.
- After I correct an output, update the RULEBOOK so the same mistake can't recur.

## 8. Related work (my claude.ai artifacts, private to me)

- SoCal Timesheet app: https://claude.ai/artifact/DdY97hbPZxabjdsCPCeKyD
- Pitch deck (9 slides): https://claude.ai/artifact/JnGv9WQU1iW4br1RDVimXN
- Proposal for my manager: https://claude.ai/artifact/S4VMSpCXgcW6iCMiZ9CEVd
- Private pitch prep kit: https://claude.ai/artifact/4pRP1ed8FpEkz1FyWj5QxA

Current goal: run a **blind side-by-side test** for my manager on one real day (7/30/2026 is a
good one: split jobs, compactions, a revision, a night shift). I give him two sets of output
for the same day, one by our team and one by the system, and he judges which is which and which
has fewer mistakes. Then a two-week pilot.

**First reply:** confirm you've read the RULEBOOK, list which of the section-6 files you need
for the task I give you, and wait for them.
