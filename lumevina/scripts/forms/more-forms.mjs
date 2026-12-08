// Evelyn's acne, ProCell and consultation forms (her requests of Dec 8 2026), as drafts for her to preview, edit and
// approve in Studio → Settings → Forms. Her wording is kept as she wrote it. Shared question ids (from facial-forms.mjs)
// let a later form fill in what a client already told her, to confirm instead of retyping.
import { A, C, D, H, L, M, S, T, bullets, except, req, when } from "./lib.mjs";
import { ABOUT, BUDGET_QS, HEALTH, LIFESTYLE, MEDICATIONS, PHOTO, PROVIDER, ROUTINE, SKIN_GOALS, TIMING } from "./facial-forms.mjs";

const NOTE = TIMING.replace(" — Evelyn", "");
const YNU = ["No", "Yes", "Unsure"];
const YNS = ["No", "Yes", "Not sure"];
const fresh = { fresh: true };
const GUARDIAN = "As the parent or legal guardian of [client name], I give permission for this treatment, I've read this form, and I agree to it on their behalf.";
const ACNE_SERVICES_FIRST = ["new-client-consultation-acne"], ACNE_SERVICES_MONTHLY = ["monthly-acne-treatment", "biweekly-acne-treatment"];
const PROCELL = ["procell-microchanneling", "procell-microchanneling-dermaplaning", "procell-acne-scars-1", "procell-package-signature", "procell-package-deluxe", "procell-package-rebook"];

/* ── the acne visit steps she picks per appointment (Studio → Settings → Enhancements, "An acne visit step") ── */
export const STEP_ADDONS = [
  { id: "enh-acne-cleanse", group: "acne", name: "Cleansing and hydration", price: 0, procell: false, status: "live",
    desc: "Purpose: clears away oil, makeup and buildup, then replenishes moisture to calm your skin and support its barrier.\nWhat it may feel like: gentle and soothing, sometimes cool or slightly warm.",
    risks: "Skincare products can cause irritation or an allergic reaction. Tell me right away if something hurts, burns or feels wrong.", aftercare: "" },
  { id: "enh-acne-extract", group: "acne", name: "Gentle manual extractions", price: 0, procell: false, status: "live",
    desc: "Purpose: clears clogged pores (blackheads and closed bumps) that products alone can't, to help prevent new breakouts.\nWhat it may feel like: pressure and some tenderness for a few seconds at each spot.",
    risks: "You may feel pressure or tenderness and see temporary redness, swelling, small bruises or marks. Infection, changes in skin color or scarring can occur.",
    aftercare: "Avoid picking or squeezing the area while it settles." },
  { id: "enh-acne-enzyme", group: "acne", name: "Enzyme exfoliation", price: 0, procell: false, status: "live",
    desc: "Purpose: dissolves dead skin cells so pores stay clearer and your home routine works better.\nWhat it may feel like: warmth or light tingling for a few minutes.",
    risks: "You may feel tingling and have redness, dryness, sensitivity or flaking afterward. Stronger reactions can include burns, blistering, persistent changes in skin color, infection or scarring.",
    aftercare: "Check with me before restarting exfoliants or acne actives." },
  { id: "enh-acne-peel", group: "acne", name: "Superficial chemical peel", price: 0, procell: false, status: "off",
    desc: "Purpose: a light acid exfoliation that helps clear congestion and fade marks left by breakouts over a series of visits.\nWhat it may feel like: tingling, warmth or stinging that settles within minutes, then some dryness or flaking for a few days.",
    risks: "You may feel tingling and have redness, dryness, sensitivity or flaking afterward. Stronger reactions can include burns, blistering, persistent changes in skin color, infection or scarring.",
    aftercare: "Use sun protection, avoid picking or scrubbing, and check with me before restarting exfoliants or acne actives." },
];

/* ── the shared visit consent: inside each acne form, once per visit ── */
const DECISION = ["I agree to the plan shown above", "I’d like to discuss or change the plan", "I decline treatment today"];
const visitConsent = () => [
  { ...H("v_plan", "Your plan for this visit", "The plan for your upcoming visit is shown below: the steps and any added cost. I’ve reviewed the proposed steps, their purpose and what they may feel like. I can ask for a gentler option, skip any step, postpone treatment or ask Evelyn to stop at any time.\n\nFor every visit: skincare products can cause irritation or an allergic reaction. Tell me right away if something hurts, burns or feels wrong."), addonsHere: true },
  H("v_after", "Aftercare", "I’ll follow the aftercare Evelyn gives me for today’s treatment, use sun protection, avoid picking or scrubbing, and check when to restart exfoliants or acne actives. If a home-care product causes significant burning or a rash, I’ll rinse it off, stop using it and reach out. For blistering, worsening pain, spreading redness or signs of infection, I’ll seek medical care promptly. For trouble breathing or swelling of my tongue or throat, I’ll call 911."),
  C("v_decision", "Your decision", DECISION, { ...req, ...fresh, flag: ["I’d like to discuss or change the plan", "I decline treatment today"],
    help: "Only “I agree” records consent. If the plan changes, you'll see the new details and be asked again before anything new is done." }),
  L("v_discuss", "What would you like to ask, discuss or change?", { ...req, ...fresh, ...when("v_decision", "I’d like to discuss or change the plan") }),
  L("v_decline", "Anything you'd like me to know? (Optional)", { ...fresh, ...when("v_decision", "I decline treatment today") }),
  A("v_accurate", "My answers are accurate to the best of my knowledge. I have had the opportunity to ask questions, and the choice recorded above is mine."),
];
const ACNE_STAFF = [
  S("p_steps_done", "Steps performed (and anything changed on the day, with the client's agreement)"),
  S("p_response", "Skin response"),
  S("p_next", "Next visit or check-in agreed", "short"),
];

/* ════ FORM 1 — Acne Bootcamp | First Visit Intake & Consent ════ */
const ACNE_COND = ["Eczema, psoriasis, rosacea or recurring rashes", "Cold sores", "Recurring skin infections, including staph or MRSA", "Skin cancer or a lesion being monitored",
  "Diabetes or slow healing", "Easy bleeding or a bleeding disorder", "Immune condition or cancer treatment", "Hormonal or thyroid condition", "Raised scars or dark or light marks after irritation",
  "Implanted electronic device or metal near the treatment area", "Another relevant condition", "None", "Unsure or prefer to discuss privately"];
const ACNE_PREG = ["Pregnant", "Possibly pregnant", "Trying to conceive", "Breastfeeding", "None apply", "Prefer to discuss privately"];
const ACNE_PROC = ["Waxing, threading or electrolysis", "Facial, peel, dermaplaning or resurfacing", "Laser or IPL", "Microneedling or microchanneling", "Injections",
  "Surgery, biopsy or lesion removal", "Other", "None", "Unsure"];
const ACNE_TODAY = ["Sunburn or windburn", "Open, picked or healing skin", "Cold sore or possible infection", "Rash, swelling or unusual irritation", "Other", "None", "Unsure"];
const IMPROVE = ["Fewer new breakouts", "Fewer clogged pores", "Less visible redness or dark marks after breakouts", "Smoother-looking texture", "A routine I can stick with", "Other"];
const acneFirst = {
  id: "form_acne_first", title: "Acne Bootcamp — First Visit Intake & Consent", kind: "consent", sign: true, status: "draft", version: 1, addons: true, steps: "acne",
  reuse: ["form_first_facial"], services: ACNE_SERVICES_FIRST, linkNote: NOTE, guardian: GUARDIAN,
  intro: TIMING + "\n\nWelcome to Acne Bootcamp. I’d like to understand what you’ve tried, how your skin responds and what you’d most like help with. Your answers help me choose what’s appropriate for your first visit and build a home routine you can realistically follow. — Evelyn",
  questions: [
    H("h_you", "About you", "Please confirm your details and correct anything that's out of date."),
    ...ABOUT,
    M("improve", "What would you most like to improve?", IMPROVE, req),
    T("improve_other", "What else would you like to improve?", when("improve", "Other")),
    T("pattern", "Where do you break out, when did it start, and have you noticed a pattern?", { ...req, help: "For example: face, chest or back; occasional or persistent; cycle-related; painful or deep breakouts." }),
    T("tried_acne", "What have you tried for acne, including Face Reality products? What helped or irritated your skin?", { ...req, help: "Or write “This is my first acne program.”" }),
    H("h_health", "Your skin and health history"),
    C("acne_allergy", "Do you have allergies, sensitivities or past reactions to skincare or treatments?", YNU, { ...req, flag: ["Yes", "Unsure"] }),
    L("acne_allergy_d", "Which product or ingredient, and what happened? Examples include benzoyl peroxide, salicylic acid or aspirin, sulfur, latex, adhesives and fragrance.", { ...req, ...when("acne_allergy", "Yes", "Unsure") }),
    M("acne_cond", "Which apply to you now or have affected your skin or healing in the past?", ACNE_COND, { ...req, exclusive: ["None"], flag: except(ACNE_COND, "None") }),
    L("acne_cond_d", "What should I know, and does it affect the area today?", { ...req, ...when("acne_cond", ...except(ACNE_COND, "None")), help: "You can write “discuss at visit.”" }),
    M("acne_preg", "Are you pregnant, possibly pregnant, trying to conceive or breastfeeding?", ACNE_PREG, { ...req, exclusive: ["None apply"], flag: except(ACNE_PREG, "None apply") }),
    L("acne_meds", "What medications, acne products or supplements have you used in the past two years that may be relevant to your skin?", { ...req,
      help: "Names, when you started or stopped, and whether you still use them. For example: oral isotretinoin such as Accutane, topical retinoids such as tretinoin or adapalene, benzoyl peroxide, antibiotics, spironolactone, steroids, blood thinners, thyroid or hormone medicines, birth control, vitamins and workout supplements. “None” or “Unsure” is fine." }),
    C("acne_iso", "Have you taken oral isotretinoin, such as Accutane?", YNU, { ...req, flag: ["Yes", "Unsure"] }),
    T("iso_last", "When was your most recent dose?", { ...req, ...when("acne_iso", "Yes"), help: "Your best estimate is fine." }),
    C("acne_care", "Are you currently receiving medical care for anything that may affect your facial or home routine?", ["No", "Yes"], { ...req, flag: ["Yes"] }),
    L("acne_care_d", "What care are you receiving, and were you given any restrictions?", { ...req, ...when("acne_care", "Yes") }),
    T("acne_care_who", "Clinician's name and phone (optional)", when("acne_care", "Yes")),
    M("acne_proc", "In the last 90 days, what treatments or procedures have you had on the area we’ll work on?", ACNE_PROC, { ...req, exclusive: ["None"], flag: except(ACNE_PROC, "None") }),
    L("acne_proc_d", "What, where, the approximate date, and has the area healed?", { ...req, ...when("acne_proc", ...except(ACNE_PROC, "None")) }),
    M("acne_today", "Is there anything on your skin today that I should look at before we begin?", ACNE_TODAY, { ...req, ...fresh, exclusive: ["None"], flag: except(ACNE_TODAY, "None") }),
    T("acne_today_d", "Where, and when did it start?", { ...req, ...fresh, ...when("acne_today", ...except(ACNE_TODAY, "None")) }),
    H("h_routine", "Your routine"),
    L("routine_am", "Walk me through a typical morning.", { ...req, help: "Product names and how often, including cleanser, acne actives, moisturizer and SPF. “None” is a valid answer." }),
    L("routine_pm", "And a typical evening.", { ...req, help: "Product names and how often. “None” is a valid answer." }),
    T("acne_actives_last", "When did you last use a retinoid, exfoliating acid, scrub or benzoyl peroxide on the treatment area?", { ...req, ...fresh, help: "The product and roughly when, “I don’t use these”, or “Unsure”." }),
    L("acne_consider", "Anything else you’d like me to consider when planning your routine? (Optional)", { help: "Makeup or hair products touching your skin, shaving, picking, swimming, work exposures, stress or sleep, laundry products, food or protein shakes you associate with flares, or time constraints." }),
    H("h_plan", "Planning your home routine", "Your first visit includes your consultation and facial. Home-care products are priced separately and aren’t included in the service fee. Is there a budget you’d like me to keep in mind for your starter routine?"),
    C("acne_budget", "Your starter routine (optional)", ["I have a budget in mind.", "I’d like to start with the essentials and build from there.", "I’d like to hear your recommendations and pricing first, then decide."]),
    T("acne_budget_d", "What amount or range feels comfortable for you?", when("acne_budget", "I have a budget in mind.")),
    H("h_expect", "What to expect", "Your first visit includes a consultation and a facial tailored to what your skin can tolerate. I may suggest gentle extractions for clogged pores, an enzyme treatment, a superficial peel or a calming facial. We’ll decide together before we begin. As your licensed esthetician and acne specialist, I’ll guide you through your home routine and adjust your facials as your skin changes. I don’t diagnose medical conditions. If your acne appears severe, I may suggest seeing a dermatologist for additional support.\n\nProgress usually takes consistent care over several months and varies from person to person. I’ll give you a written routine in your Acne Blueprint. We’ll agree on your next visit or check-in. If you come in monthly, I may suggest a check-in between visits to see how your skin is tolerating the routine."),
    A("acne_program", "I’ll follow my written routine, use sunscreen daily and reach out if I’m getting irritated, running out of a product or having trouble keeping up. I’ll tell Evelyn about new products, medication changes, pregnancy and planned waxing, laser or other skin services so we can adjust my care. I’ll check with my prescriber before changing a prescription."),
    ...visitConsent(),
    ...ACNE_STAFF,
  ],
  review: "Draft built from your Acne Forms request (Form 1, Dec 8 2026). It goes with the Acne Program Consultation + Treatment.\n\n• Sending it: open the appointment, tap Forms, tick it, then tick the steps planned for this visit (cleansing and hydration, gentle extractions, enzyme exfoliation; the superficial peel step is off until you set its price in Settings → Enhancements). Write the areas to treat in the note. For another step, add an enhancement and tick “An acne visit step”: you write its purpose, risks and aftercare before it can be sent.\n\n• The client agrees to or skips each step, then chooses: agree, discuss or change, or decline. Only “I agree” records consent; a question or a decline still reaches you, flagged.\n\n• If the plan changes at the visit, send the form again with the new steps: they agree again before you do anything new.\n\n• Answers from the First Visit Facial form (name, birthday, routine) fill in automatically.\n\n• Before you approve, it's worth having the consent wording reviewed by a California attorney.",
};

/* ════ FORM 2 — Monthly Acne Treatment | Check-In & Consent ════ */
const FEEL = ["Comfortable", "Dry, tight or peeling", "Stinging or burning", "Itchy, red or swollen", "New or more painful breakouts", "New dark or light marks", "Other"];
const M_CHANGES = ["Medication or supplements, including isotretinoin, topical retinoids or antibiotics", "Birth control or hormones", "Pregnancy, possible pregnancy, trying to conceive or breastfeeding",
  "Allergy, health condition or clinician instructions", "Waxing, peel, laser, injections or another procedure on the area", "None of these", "Unsure or prefer to discuss privately"];
const acneMonthly = {
  id: "form_acne_monthly", title: "Monthly Acne Treatment — Check-In & Consent", kind: "consent", sign: true, status: "draft", version: 1, everyVisit: true, addons: true, steps: "acne",
  reuse: ["form_acne_first"], services: ACNE_SERVICES_MONTHLY, linkNote: NOTE, guardian: GUARDIAN,
  intro: TIMING + "\n\nHow has your skin been since I last saw you? A quick update helps me decide what to keep, what to adjust and what feels right for today. — Evelyn",
  questions: [
    D("dob", "Date of birth", { ...req, prefill: "dob" }),
    C("m_breakouts", "Since your last visit, how have your breakouts been?", ["Better", "About the same", "Worse", "Mixed or unsure"], { ...req, ...fresh }),
    T("m_focus", "What would you like me to focus on today? (Optional)", fresh),
    M("m_feel", "How did your skin feel after your last treatment and with your home routine?", FEEL, { ...req, ...fresh, exclusive: ["Comfortable"], flag: except(FEEL, "Comfortable") }),
    L("m_feel_d", "What triggered it, how long did it last, and is it still happening?", { ...req, ...fresh, ...when("m_feel", ...except(FEEL, "Comfortable")) }),
    C("m_follow", "How often were you able to follow your routine?", ["Most days", "Some days", "Paused", "Haven’t started"], { ...req, ...fresh }),
    L("m_follow_why", "What got in the way? (Optional)", { ...fresh, ...when("m_follow", "Paused", "Haven’t started") }),
    C("m_prod", "Have you added, stopped, changed or run out of any products?", ["No", "Yes"], { ...req, ...fresh }),
    L("m_prod_d", "Which products, and how often are you using them?", { ...req, ...fresh, ...when("m_prod", "Yes") }),
    M("m_changes", "Since your last update, has anything changed in these areas?", M_CHANGES, { ...req, ...fresh, exclusive: ["None of these"], flag: except(M_CHANGES, "None of these") }),
    L("m_changes_d", "What changed, when, and which area or product was involved?", { ...req, ...fresh, ...when("m_changes", ...except(M_CHANGES, "None of these")), help: "You can write “discuss at visit.”" }),
    T("m_actives", "Before today’s treatment, when did you last use an acne active or exfoliant?", { ...req, ...fresh, help: "The product and roughly when, “None”, or “Unsure”." }),
    C("m_skin", "Do you have sunburn, broken or healing skin, a cold sore, a possible infection or unusual irritation today?", YNU, { ...req, ...fresh, flag: ["Yes", "Unsure"] }),
    T("m_skin_d", "Where, and what are you noticing?", { ...req, ...fresh, ...when("m_skin", "Yes", "Unsure"), help: "If you already described it above, just write “same as above.”" }),
    H("h_onfile", "Your routine on file", "Here's the routine I have for you. Update it if anything has changed."),
    L("routine_am", "Morning routine", req),
    L("routine_pm", "Evening routine", req),
    T("m_correct", "Correct something on my chart (optional)", { ...fresh, help: "Anything on file that's out of date: allergies, medications, contact details or your routine." }),
    ...visitConsent(),
    ...ACNE_STAFF,
  ],
  review: "Draft built from your Acne Forms request (Form 2, Dec 8 2026). It goes with Monthly and Bi-Weekly Acne Treatments and is asked each visit. Its check-in questions are asked fresh every time; the routine on file fills in from their last form for them to confirm.\n\n• Send it with the steps planned for that visit, the same way as Form 1. Don't send Form 1 and Form 2 for the same visit.\n\n• An established client with no Form 1 on file: send Form 1 once instead.\n\n• Before you approve, it's worth having the consent wording reviewed by a California attorney.",
};

/* ════ ProCell Microchanneling | Intake & Consent ════ */
const yns = (id, label, detail, o = {}) => [C(id, label, YNS, { ...req, flag: ["Yes", "Not sure"], ...o }), L(id + "_d", detail, { ...req, ...when(id, "Yes", "Not sure"), ...(o.fresh ? fresh : {}) })];
const PRIV = ["No", "Yes", "Not sure", "I’d rather discuss privately"];
const PC_MEDS = ["Anti-inflammatory medications (like ibuprofen)", "Steroids", "Immune-suppressing medicines", "Vitamin A or vitamin E supplements", "Another relevant medication", "None of these", "Not sure"];
const COMFORT_COPY = "I’ll do what I can to make your visit feel calm and comfortable. ProCell feels different from my relaxing facials. Topical numbing cream is optional. Even with numbing, you may feel repeated tapping, prickling or stinging, and some areas can feel more tender than others. You can ask for a break or ask to stop at any point.";
const procell = {
  id: "form_procell_intake", title: "ProCell Microchanneling — Intake & Consent", kind: "consent", sign: true, status: "draft", version: 1, everyVisit: true, addons: true,
  reuse: ["form_first_facial", "form_return_facial"], services: PROCELL, linkNote: NOTE.replace("before your facial", "before your appointment") + "\n\n" + COMFORT_COPY,
  intro: "Welcome. ProCell is a little different from my facials, so this form takes a few minutes. Short questions, answered on your phone, help me decide whether today is the right time for your skin and how to make your visit comfortable.\n\nIdeally, please fill it in within the 24 hours before your appointment or the morning of your visit. If you've been in before, your last answers are filled in: just tell me what's changed.",
  questions: [
    H("h_you", "Welcome and visit details", "Please confirm your details and correct anything that's out of date."),
    ...ABOUT,
    T("pc_area", "What area would you like addressed?", req),
    T("pc_goal", "What change are you hoping to see?", req),
    C("pc_before", "Have you had ProCell or microchanneling before?", ["No", "Yes"], req),
    T("pc_before_d", "How did your skin respond?", { ...req, ...when("pc_before", "Yes") }),
    L("pc_since", "What has changed since your last session?", { ...fresh, ...when("pc_before", "Yes") }),
    C("robe", "What robe size would you feel most comfortable in? (Optional)", ["XS", "S", "M", "L", "XL", "2XL", "3XL", "No preference", "I’d rather tell you in person"], { appt: "Robe" }),
    H("h_screen", "Health and skin screening", "A yes answer doesn’t automatically rule you out. It helps me understand what’s going on with your skin and whether the timing is right for you. I’ll look at where the concern is, how active or severe it is, and how you’ve been healing. Some answers mean we’ll need to wait or choose a different service. If you’re unsure, select ‘Not sure’ and we can talk it through privately."),
    C("pc_preg", "Are you pregnant, or could you be pregnant?", YNS, { ...req, flag: ["Yes", "Not sure"] }),
    C("pc_nurse", "Are you nursing?", YNS, { ...req, flag: ["Yes", "Not sure"] }),
    { ...H("pc_preg_note", "About pregnancy and nursing", "The ProCell instructions advise against treatment during pregnancy or while nursing. I'll reach out to talk about timing and other options."), ...when("pc_preg", "Yes", "Not sure") },
    { ...H("pc_nurse_note", "About nursing", "The ProCell instructions advise against treatment while nursing. I'll reach out to talk about timing and other options."), ...when("pc_nurse", "Yes", "Not sure") },
    C("pc_cs_now", "Right now, do you have an active cold sore or fever blister, or the tingling that comes before one, in or near the treatment area?", YNS, { ...req, ...fresh, flag: ["Yes", "Not sure"] }),
    C("pc_cs_hist", "Have you had cold sores (herpes simplex) in or near the area in the past?", YNS, { ...req, flag: ["Yes", "Not sure"] }),
    T("pc_cs_when", "When and where was your last outbreak?", { ...req, ...when("pc_cs_hist", "Yes", "Not sure") }),
    C("pc_cs_plan", "Do you have a plan from your prescriber for cold sores before skin treatments?", YNS, when("pc_cs_hist", "Yes", "Not sure")),
    T("pc_cs_plan_d", "What is it?", when("pc_cs_plan", "Yes")),
    ...yns("pc_skin_now", "In the treatment area, do you have any current infection, open skin, sunburn, rash, inflamed breakout, eczema, psoriasis or dermatitis?", "What does your skin look or feel like there today?", fresh),
    ...yns("pc_sensitive", "Is your skin very dry, cracked, irritated or unusually sensitive right now?", "Where, and what are you noticing?", fresh),
    ...yns("pc_skin_hist", "Do you have an ongoing skin condition or a history of reactions?", "Which condition or reaction, and when?"),
    ...yns("pc_diabetes", "Do you have diabetes, or concerns about your blood sugar control?", "Please share a little more, including how well controlled it is right now."),
    ...yns("pc_heal", "Do you heal slowly, bruise or bleed easily, or have hemophilia or another bleeding disorder?", "Please share the details."),
    ...yns("pc_scar", "Do you have a history of raised scars or keloids, especially above the neck, or dark or light spots that linger after an injury?", "Where, and how have previous cuts or procedures healed?"),
    ...yns("pc_heart", "Do you have a heart condition, immune suppression, current chemotherapy or radiation, or another condition that affects healing?", "Please share the details."),
    C("pc_hep", "Have you ever had hepatitis?", PRIV, { ...req, flag: except(PRIV, "No"), help: "Your answer is private, and it isn't an automatic no. I follow the same infection-control steps for every client." }),
    C("pc_hiv", "Have you ever tested positive for HIV?", PRIV, { ...req, flag: except(PRIV, "No"), help: "Your answer is private, and it isn't an automatic no. I follow the same infection-control steps for every client." }),
    C("pc_smoke", "Do you smoke, or have you smoked in the past?", ["No", "Yes, currently", "In the past", "I’d rather discuss privately"], { ...req, flag: ["Yes, currently", "I’d rather discuss privately"] }),
    ...yns("pc_blood7", "Have you taken aspirin or a blood thinner in the last seven days?", "Which, and when did you last take it?", { help: "Please don't stop a prescribed medication for this visit.", fresh: true }),
    M("pc_meds", "Do you take any of these?", PC_MEDS, { ...req, exclusive: ["None of these"], flag: except(PC_MEDS, "None of these") }),
    L("pc_meds_d", "Their names, and when you last took them", { ...req, ...when("pc_meds", ...except(PC_MEDS, "None of these")) }),
    C("pc_iso", "Are you taking oral isotretinoin (Accutane) now, or have you taken it in the past two years?", ["No", "Yes, now", "In the past two years", "Not sure"], { ...req, flag: ["Yes, now", "In the past two years", "Not sure"], help: "This is a history question, not a waiting period." }),
    T("pc_iso_last", "When was your last dose?", { ...req, ...when("pc_iso", "In the past two years", "Not sure"), help: "Your best estimate is fine." }),
    ...yns("pc_actives", "Are you using, or have you recently used, Retin-A/tretinoin, other retinoids, AHA/BHA acids, benzoyl peroxide, scrubs, peels or other exfoliants?", "Which, where, and when did you last use them?", fresh),
    ...yns("pc_proc", "Have you recently had a chemical peel, laser or resurfacing, Botox or another neuromodulator, filler, microchanneling, waxing, surgery or another procedure in or near the area?", "The exact area, date, any symptoms still there, and any restrictions from the provider who treated you", fresh),
    C("pc_upcoming", "Do you have any procedures coming up?", ["No", "Yes"], { ...req, ...fresh, flag: ["Yes"] }),
    T("pc_upcoming_d", "What, where and when?", { ...req, ...fresh, ...when("pc_upcoming", "Yes") }),
    ...yns("pc_allergy", "Do you have any allergy or sensitivity to aloe vera, latex, metals (including steel or nickel), adhesives, or a product proposed for this visit?", "What happened, and which ingredient or product was involved?"),
    C("pc_numb_allergy", "Do you have a known allergy to a numbing cream or local anesthetic such as lidocaine, or have you ever had an unexpected reaction to one?", ["Yes", "No", "Not sure"], { ...req, flag: ["Yes", "Not sure"] }),
    L("pc_numb_allergy_d", "Which product or ingredient was involved, if you know, and what happened?", { ...req, ...when("pc_numb_allergy", "Yes", "Not sure") }),
    C("pc_derm", "Are you receiving dermatology or other care for this area?", ["No", "Yes"], { ...req, flag: ["Yes"] }),
    L("pc_derm_d", "What does it concern, and were you given any instructions?", { ...req, ...when("pc_derm", "Yes") }),
    T("pc_derm_who", "The clinician's name, if you know it (optional)", when("pc_derm", "Yes")),
    C("pc_alert", "Privately: on the day of your visit, is alcohol, a sedating substance or a medication taken in the last eight hours affecting how alert you feel or your ability to decide today?", YNS,
      { ...req, ...fresh, flag: ["Yes", "Not sure"], help: "Taking your usual prescribed medication isn't a problem by itself. I'll check with you again when you arrive." }),
    L("pc_else", "Is there anything else about your skin, health or comfort you’d like me to know before your visit?", { help: "If you'd rather talk about something privately, write “privately” and I'll make time for it." }),
    H("h_expect", "What to expect", "ProCell microchanneling is an elective cosmetic procedure. A device with a sterile, single-use tip creates tiny openings in the skin to support its natural renewal, with the goal of improving the look of your skin in the area you chose. Results vary and may build gradually over a series of sessions.\n\nOther options include a gentler facial or a home-care plan, and you can always choose to wait or decline.\n\n" + COMFORT_COPY),
    C("pc_numbing", "Would you like topical numbing cream for this visit?", ["Yes, I’d like numbing", "No, I prefer to skip it", "I’d like to discuss it first"], { ...req, ...fresh, appt: "Numbing",
      help: "Before I use it, I'll show you the product, its ingredients and any charge, and confirm with you. You can change your mind." }),
    H("h_risks", "What you may notice afterward", "Redness, warmth, tightness, tenderness, swelling, pinpoint bleeding, bruising, dryness, flaking or scabbing can happen and usually settle as your skin heals. Changes in skin color can last longer. Cold sores, infection and scarring are possible.\n\nI'll go over your before- and aftercare with you, and you can message me anytime. Get prompt medical care for spreading redness, worsening pain, pus or fever. Call 911 for trouble breathing."),
    H("h_permission", "Permission for today’s treatment"),
    A("pc_ok_history", "My health history is accurate and complete to the best of my knowledge."),
    A("pc_ok_info", "I understand the treatment, its risks, the alternatives (a gentler facial, home care, waiting or declining), the fees and the aftercare, and I've had the chance to ask questions."),
    A("pc_ok_choice", "I choose this treatment voluntarily, and I can ask for a break or ask Evelyn to stop at any point."),
    H("h_photo", "Photos", "Sharing photos publicly is a separate decision: I'd only ask with a Model Release you can say no to, and saying no never affects your treatment."),
    C("pc_photo", "May we take photos of the treatment area before and after your visit to document your skin and follow your progress? These photos stay in your private client chart.", ["Yes", "No"], { ...req, flag: ["No"], appt: "Chart photos" }),
    S("p_numbing_ok", "Numbing: reviewed and confirmed with the client before use", "yesno"),
    S("p_area", "Area treated", "short"),
    S("p_details", "Treatment details"),
    S("p_response", "Skin response"),
    S("p_aftercare", "Aftercare given"),
  ],
  review: "Draft built from your ProCell Intake & Consent request (Dec 8 2026). Your three-page ProCell consent PDF hasn't reached me yet, so this follows your written instructions; please compare it with that form and your device's current manufacturer instructions before approving.\n\nPlease check:\n• Robe sizes: remove any you don't stock.\n• Numbing: add the product, its ingredients and any charge (as an add-on in Settings → Enhancements works).\n• Your reviewed before- and aftercare: add it in “What you may notice afterward”.\n• The visit's fee and included items aren't shown on the form yet.\n\nWhat you'll see: a current cold sore (“Right now…”) and a past one (“in the past”) are separate questions, so they flag separately; a declined chart photo is flagged so you talk first; everything flagged shows on their signed form and their appointment. Your review records proceed / with changes / more info / postpone / another service, your note and the date, separate from their signature. Under 18 is flagged for your age policy.\n\nThe comfort paragraph is also in the email with the link; the appointment reminder email itself isn't changed yet.",
};

/* ════ Consultation forms (shared sections) ════ */
const CONSULT_INTRO = "My approach to skincare goes beyond recommending products based on your skin type. I take a deeper look at your skin history, current routine, lifestyle, habits, sensitivities, and personal goals to better understand what may be influencing your skin.\n\nThe more I know about you and your skin, the better I can personalize my recommendations. Please answer these questions as accurately and honestly as possible. There are no right or wrong answers.\n\nMy goal is to help you build a realistic, effective, and sustainable approach to caring for your skin.\n\nPlease complete this form ideally 24 hours before your consultation or the morning of your appointment so I have the most accurate and up-to-date information.";
const MODE = ["In person", "Online"];
const consultGeneral = () => [
  C("c_mode", "How are we meeting for your consultation?", MODE, { ...req, ...fresh }),
  H("h_general", "General information", "Please confirm your details and correct anything that's out of date."),
  ...ABOUT,
  T("occupation", "Occupation and typical work environment (optional)"),
  C("heard", "How did you hear about Lumevina?", ["Instagram", "Google search", "A friend or family member", "Another social media site", "Other"]),
  C("c_esth", "Have you worked with an esthetician before?", ["No", "Yes"]),
  C("c_guidance", "Have you received professional skincare guidance before?", ["No", "Yes"]),
  C("c_first", "Is this your first consultation with me?", ["Yes", "No"], fresh),
];
const consultGoals = () => [
  H("h_goals", "Skin goals & expectations"),
  L("c_top3", "What are your top three skin concerns?", req),
  T("c_priority", "Which concern would you like to prioritize?", req),
  C("concern_since", "How long have you been experiencing these concerns?", ["Less than 6 months", "6 months to a year", "1–3 years", "More than 3 years"]),
  C("concern_trend", "Have your concerns recently improved, worsened or stayed the same?", ["Improved", "Worsened", "Stayed the same", "It goes up and down"]),
  L("tried", "What have you already tried to address them?"),
  L("helped", "What has helped your skin in the past?"),
  L("worse", "What has made your skin worse?"),
  L("c_success", "What would you consider a successful outcome from working together?", req),
  C("event", "Do you have an upcoming event, vacation, or specific timeline you’re working toward?", ["No", "Yes"]),
  T("event_d", "What, and when?", when("event", "Yes")),
  L("c_frustration", "Are there any concerns or frustrations about your skin you'd like me to understand? (Optional)"),
];
const consultRoutine = () => [
  H("h_routine", "Your current skincare routine", "This part is especially important: I want to review everything you're using before recommending changes. For each product: the brand, product name, how often you use it, and roughly how long you've used it. If listing everything is a hassle, list what you remember and bring your products (or photos of them) to your consultation."),
  L("routine_am", "Your morning routine", { ...req, help: "Cleansers, toners and essences, serums, moisturizers, sunscreen, and anything else." }),
  L("routine_pm", "Your evening routine", { ...req, help: "Exfoliants, retinol or prescription retinoids, acne treatments, masks, spot treatments, facial oils, at-home devices, and anything else." }),
  C("consistent", "How consistent are you with your current routine?", ["Very consistent", "Mostly", "On and off", "Not really"]),
  C("c_switch", "Do you frequently switch skincare products?", ["No", "Sometimes", "Often"]),
  C("prod_irritate", "Do any products cause burning, itching, dryness, redness, or breakouts?", ["No", "Yes", "Unsure"], { ...req, flag: ["Yes", "Unsure"] }),
  T("prod_irritate_d", "Which ones, and what happens?", { ...req, ...when("prod_irritate", "Yes", "Unsure") }),
  C("c_double", "Do you double cleanse?", ["Yes", "Sometimes", "No", "Not sure what that is"]),
  C("exfoliate", "How often do you exfoliate?", ["Daily", "A few times a week", "Weekly", "Rarely", "Never", "Not sure"]),
  C("spf", "How consistently do you wear sunscreen?", ["Every day", "Most days", "Sometimes", "Rarely or never"], req),
  T("c_keep", "Are there any products you love or prefer not to discontinue? (Optional)"),
  C("irritation_now", "Are you currently experiencing irritation or sensitivity?", ["No", "Yes", "Unsure"], { ...req, ...fresh, flag: ["Yes", "Unsure"] }),
  T("irritation_now_d", "Where, and since when?", { ...req, ...fresh, ...when("irritation_now", "Yes", "Unsure") }),
];
const YNSP = ["No", "Yes", "Not sure", "Prefer to discuss privately"];
const yp = (id, label, detail) => [C(id, label, YNSP, { ...req, flag: ["Yes", "Not sure", "Prefer to discuss privately"] }), L(id + "_d", detail, { ...req, ...when(id, "Yes", "Not sure") })];
const consultHealth = () => [
  H("h_health", "Health, skin history & safety", "Answering yes does not automatically disqualify you from receiving skincare recommendations or future services. It allows me to review your individual circumstances and determine appropriate next steps."),
  ...HEALTH, ...MEDICATIONS,
  ...yp("c_topicals", "Do you use, or have you used, prescription topical treatments?", "Which, and when?"),
  ...yp("c_hormonal", "Do you take hormonal medication or birth control, or have you recently changed it?", "What, and when did it change?"),
  ...yp("c_hormone_cond", "Do you have a known hormonal condition?", "Which?"),
  ...yp("c_recent", "Have you recently had an allergic reaction, rash, infection, or unexplained skin change?", "What happened, and when?"),
  ...yp("c_procs", "Have you recently had surgery, a procedure, or a significant health change?", "What, and when?"),
  ...yp("c_pro_tx", "Have you recently had a professional facial, chemical peel, laser treatment, microneedling, waxing, or injectables?", "What, where, and when?"),
  L("c_health_other", "Anything else medical or skin-related that may affect my recommendations or future treatments? (Optional)"),
];
const consultLife = () => [
  ...LIFESTYLE,
  C("c_water", "About how much water do you drink a day?", ["Less than 4 glasses", "4–8 glasses", "More than 8 glasses", "Prefer not to answer"]),
  C("c_alcohol", "How often do you drink alcohol?", ["Rarely or never", "A few times a month", "A few times a week", "Most days", "Prefer not to answer"]),
  C("c_sweat", "After a workout or sweating, how soon do you cleanse?", ["Right away", "Within a few hours", "Later in the day", "I don't work out"]),
  C("c_travel", "Do you travel often?", ["No", "Sometimes", "Often"]),
  M("c_climate", "Are you often in heat, dry air, or air conditioning?", ["Heat", "Dry air", "Air conditioning", "None of these"], { exclusive: ["None of these"] }),
  C("c_makeup", "How often do you wear makeup?", ["Daily", "A few times a week", "Rarely", "Never"]),
  C("c_makeup_off", "How do you usually remove it?", ["Cleanser", "Makeup wipes", "Micellar water", "Double cleanse", "Sometimes I sleep in it"], when("c_makeup", "Daily", "A few times a week", "Rarely")),
  C("c_brushes", "How often do you clean your makeup brushes and sponges?", ["Weekly", "Every few weeks", "Rarely", "I don't use them"], when("c_makeup", "Daily", "A few times a week", "Rarely")),
  C("c_hair", "Do hair products regularly touch your face?", ["No", "Yes", "Not sure"]),
  L("c_factors", "Anything else you think may be affecting your skin? (Optional)"),
];
const consultBudget = () => [
  H("h_budget", "Skincare preferences & budget", "Your consultation fee covers your personalized skin assessment, professional guidance, and recommendations. Skincare products are not included in the consultation fee and are purchased separately.\n\nI will explain my recommendations, why I am recommending each product, and its pricing so you can make an informed decision. If you have a budget in mind, I am happy to take that into consideration and help prioritize your routine.\n\nThere is no obligation to purchase products during your consultation."),
  C("c_budget", "Do you have a budget in mind for your recommended skincare routine?", ["Yes, I would like to stay within a specific budget.", "I would prefer to start with the essentials and gradually build my routine.",
    "I do not have a specific budget and would like to hear all recommendations and pricing during my consultation before deciding.", "I would prefer to discuss my budget privately during my consultation."]),
  T("c_budget_d", "Your preferred amount or range", when("c_budget", "Yes, I would like to stay within a specific budget.")),
  C("c_style", "Would you prefer a simple routine, or are you comfortable with a more comprehensive routine?", ["A simple routine", "A more comprehensive routine", "Not sure"]),
  C("c_time", "About how much time can you give your skincare each morning and evening?", ["Under 5 minutes", "5–10 minutes", "10–15 minutes", "More than 15 minutes"]),
  T("c_prefs", "Any product preferences, textures, ingredients, or restrictions I should consider? (Optional)"),
  C("c_replace", "Are you open to replacing your current products if necessary?", ["Yes", "Some of them", "No"]),
  C("c_future", "Are you interested in discussing future professional treatments and their pricing?", ["Yes", "Maybe", "No"]),
];
const consultPhotos = () => [
  { ...H("h_photos_online", "Skin photos", "Please have clear photos ready of:\n" + bullets("The front of your face", "Your left side", "Your right side", "Close-ups of your main concerns, if any") +
    "\n\nTake them in natural or bright light, without makeup, filters, or beauty mode. I'll ask you for them before your consultation. They help me assess visible concerns, document your starting point, personalize my recommendations and follow your progress. They stay private and are never shared publicly without your separate permission."), ...when("c_mode", "Online") },
  C("c_photo_ok", "Are you comfortable sharing these photos?", ["Yes", "I'd like to talk about alternatives"], { ...req, ...fresh, ...when("c_mode", "Online"), flag: ["I'd like to talk about alternatives"],
    help: "No problem if not: we'll talk about alternatives, though limited visibility can limit the detail of an online assessment." }),
  { ...H("h_photos_in", "Photos", "With your permission, I'll take photos for your private client chart. They help me assess visible concerns, document your starting point and follow your progress. They're never used publicly: that would only ever be with a separate Model Release you can say no to."), ...when("c_mode", "In person") },
  { ...PHOTO, ...when("c_mode", "In person") },
  { ...H("h_testing", "In-person product testing", "This appointment is a consultation and does not include a facial or professional corrective treatment. During your consultation, I may apply or demonstrate selected skincare products to help assess your skin’s response, introduce recommended products, or explain proper application.\n\nAlthough precautions are taken, skincare products may cause temporary redness, tingling, dryness, irritation, itching, or an allergic reaction. Some reactions may develop after the appointment. Tolerating a product during the consultation does not guarantee that a reaction will not occur with future use.\n\nPlease inform me immediately if you experience discomfort and notify me of any delayed reactions."), ...when("c_mode", "In person") },
  C("c_testing", "Product testing", ["I consent to the application and demonstration of skincare products during my consultation.", "I prefer to discuss product testing before consenting.", "I decline product application during my consultation."],
    { ...req, ...fresh, ...when("c_mode", "In person"), help: "Declining product testing doesn't change your consultation." }),
  { ...H("h_online_ack", "Online consultation", "My recommendations are based on the information you provide, the photos you submit, your visible skin concerns, and our conversation.\n\nAn online consultation does not include a hands-on skin assessment, product application, or a facial. Recommendations may need to be adjusted based on how your skin responds to products or on additional information.\n\nPlease tell me about any unexpected irritation, sensitivity, or changes in your skin."), ...when("c_mode", "Online") },
  A("c_online_ok", "I understand how an online consultation works.", { ...fresh, ...when("c_mode", "Online") }),
];
const consultTerms = () => [
  H("h_terms", "Consultation terms & acknowledgment", "I acknowledge that:\n\n" + bullets(
    "The information I've provided is accurate and complete to the best of my knowledge.",
    "The consultation provides professional esthetic assessment, education, and personalized skincare recommendations.",
    "Evelyn does not medically diagnose skin conditions or prescribe medication. If a concern needs medical evaluation, she may recommend seeking appropriate medical guidance.",
    "Individual results vary, and specific outcomes or timelines cannot be guaranteed.",
    "Skincare products are not included in the consultation fee.",
    "I'm responsible for telling Evelyn about changes in my health, medications, skincare routine, or skin reactions.",
    "Recommendations may be adjusted as my skin progresses.",
    "I have had, or will have, the opportunity to ask questions before proceeding with recommendations or product application.")),
  A("c_terms_ok", "I have read and agree to these consultation terms."),
];
const CONSULT_STAFF = [
  ...PROVIDER.filter((q) => !["p_treatment", "p_enh", "p_mods"].includes(q.id)),
  S("p_acne_char", "Visible acne characteristics, when applicable"),
  S("p_factors", "Potential contributing factors to explore"),
  S("p_current", "Current products: continue, discontinue or gradually replace"),
  S("p_routine", "Recommended morning and evening routine"),
  S("p_actives", "Active ingredient introduction schedule"),
  S("p_essential", "Essential product recommendations"),
  S("p_optional", "Optional product recommendations"),
  S("p_cost", "Estimated routine cost", "short"),
  S("p_pro_tx", "Recommended professional treatments and suggested frequency"),
  S("p_followup_date", "Recommended follow-up date", "date"),
];
const CONSULT_REVIEW = "\n\n• Clients answer “How are we meeting?” first: online shows the photo instructions and the online acknowledgment; in person shows chart photos and product testing.\n\n• Not built yet: photo uploads (online clients are told you'll ask for their photos), the summary you publish to their profile or Acne Blueprint, progress tracking over time, an AI summary of their answers, and save-and-finish-later on another device (it works on the same phone).\n\n• “Only you see this” is your provider assessment: fill it in when you review their form. It stays private.\n\n• Before you approve, it's worth having the terms reviewed by a California attorney.";

/* ════ Acne & Acne Bootcamp Consultation ════ */
const BREAKOUT_AREAS = ["Face", "Jawline", "Neck", "Chest", "Shoulders", "Back", "Other"];
const BREAKOUT_TYPES = ["Blackheads", "Whiteheads", "Small bumps", "Inflamed pimples", "Deep or painful breakouts"];
const acneConsult = {
  id: "form_acne_consult", title: "Acne & Acne Bootcamp Consultation", kind: "intake", sign: true, status: "draft", version: 1,
  reuse: ["form_first_facial", "form_acne_first"], services: [], linkNote: "Please complete this form ideally 24 hours before your consultation or the morning of your appointment.",
  intro: CONSULT_INTRO,
  questions: [
    ...consultGeneral(), ...consultGoals(), ...consultRoutine(), ...consultHealth(), ...consultLife(),
    H("h_acne", "Your acne", "These questions help me spot possible patterns. I won't assume any one food, supplement or habit is causing your acne."),
    T("a_age", "At what age did your acne begin?"),
    T("a_cycle", "When did your current breakout cycle begin?"),
    M("a_where", "Where do you typically break out?", BREAKOUT_AREAS, req),
    M("a_types", "What types of breakouts do you notice?", BREAKOUT_TYPES, req),
    C("a_persist", "Are your breakouts persistent or occasional?", ["Persistent", "Occasional", "It varies"]),
    M("a_flux", "Do they change around any of these?", ["My menstrual cycle", "Stress", "Travel", "Other changes", "Not that I've noticed"], { exclusive: ["Not that I've noticed"] }),
    C("a_discomfort", "Do you experience itching, tenderness, or discomfort?", ["No", "Sometimes", "Often"]),
    M("a_after", "Do your breakouts leave behind any of these?", ["Redness", "Dark marks", "Textural scarring", "None of these"], { exclusive: ["None of these"] }),
    C("a_pick", "Do you pick or try to extract your breakouts?", ["No", "Sometimes", "Often"]),
    C("a_family", "Is there a family history of acne?", ["No", "Yes", "Not sure"]),
    C("a_program", "Have you been in an acne program before?", ["No", "Yes"]),
    C("a_rx", "Have you used prescription acne medications, antibiotics, spironolactone, isotretinoin, or prescription retinoids?", ["No", "Yes", "Not sure"], { ...req, flag: ["Yes", "Not sure"] }),
    L("a_rx_d", "Which, when, and how did your skin respond?", { ...req, ...when("a_rx", "Yes", "Not sure") }),
    L("a_tried", "What acne treatments have you tried, and how did your skin respond?"),
    C("a_bc", "Have you recently started or stopped birth control or hormonal medication?", ["No", "Yes", "Not applicable"], { flag: ["Yes"] }),
    L("a_patterns", "Do you notice any patterns between your breakouts and certain foods, supplements, or lifestyle habits? (Optional)"),
    M("a_supps", "Do you consume any of these?", ["Whey protein", "Dairy", "Pre-workout", "High-dose B12", "Biotin", "Other workout supplements", "None of these"], { exclusive: ["None of these"] }),
    C("a_friction", "Do you regularly wear hats, helmets, headbands, or anything that rubs against your skin?", ["No", "Yes"]),
    C("a_safe", "Are your makeup, skincare and hair products acne-safe?", ["Yes", "No", "Unsure"]),
    H("h_ready", "Acne Bootcamp readiness"),
    C("a_interest", "Are you interested in joining Acne Bootcamp, or exploring your options?", ["I'm interested in joining", "I'm exploring my options"]),
    C("a_open", "Are you open to adjusting or replacing parts of your current routine?", ["Yes", "Somewhat", "No"]),
    C("a_follow", "Are you willing to follow a personalized morning and evening routine consistently?", ["Yes", "I'll try", "Not sure"]),
    C("a_gradual", "Are you comfortable gradually introducing active ingredients as directed?", ["Yes", "Not sure"]),
    C("a_communicate", "Are you willing to tell me if you experience irritation or changes in your skin?", ["Yes", "Not sure"]),
    C("a_followups", "Are you able to attend recommended follow-up appointments or virtual check-ins?", ["Yes", "Sometimes", "Not sure"]),
    L("a_barriers", "Any financial, scheduling, or lifestyle concerns that could make consistency difficult? (Optional)"),
    L("a_challenge", "What has been your biggest challenge in managing your acne?"),
    H("h_expect", "Acne Bootcamp expectations", "Acne management is a gradual, individualized process. Progress may fluctuate, and some clients have temporary dryness, sensitivity, or changes in breakouts while adjusting to their routine.\n\nConsistent home care, communication, and recommended follow-ups are important. Please tell me about unexpected reactions rather than increasing or changing active ingredients on your own.\n\nThere is no guaranteed clearing timeline or permanent cure for acne.\n\nCompleting an acne consultation does not automatically enroll you in Acne Bootcamp or commit you to purchasing products."),
    A("a_expect_ok", "I understand these expectations."),
    ...consultBudget(), ...consultPhotos(), ...consultTerms(),
    ...CONSULT_STAFF,
  ],
  review: "Draft built from your Consultation Forms request (Acne & Acne Bootcamp Consultation, Dec 8 2026). Your booking menu has one In-Person and one Virtual consultation (not an acne one), so this form isn't attached to a service: send it from the appointment (Forms) when the consultation is about acne." + CONSULT_REVIEW,
};

/* ════ Personalized Skincare Consultation (non-acne) ════ */
const NON_ACNE = ["Hyperpigmentation", "Sun damage", "Uneven skin tone", "Melasma or previously diagnosed pigmentation concerns", "Post-inflammatory discoloration", "Acne scarring without active acne",
  "Fine lines and wrinkles", "Loss of firmness", "Enlarged-looking pores", "Uneven texture", "Dullness", "Dehydration", "Excess oil production", "Dryness or flaking", "Redness", "Sensitivity",
  "Compromised skin barrier", "Preventative skincare and healthy aging", "Overall skin maintenance", "Other"];
const PIG = ["Hyperpigmentation", "Sun damage", "Uneven skin tone", "Melasma or previously diagnosed pigmentation concerns", "Post-inflammatory discoloration"];
const SENS = ["Redness", "Sensitivity", "Compromised skin barrier"];
const DRY = ["Dehydration", "Dryness or flaking"];
const TEXT = ["Acne scarring without active acne", "Uneven texture", "Enlarged-looking pores"];
const AGE = ["Fine lines and wrinkles", "Loss of firmness", "Preventative skincare and healthy aging"];
const personalConsult = {
  id: "form_personal_consult", title: "Personalized Skincare Consultation", kind: "intake", sign: true, status: "draft", version: 1,
  reuse: ["form_first_facial"], services: ["in-person-consultation"], linkNote: "Please complete this form ideally 24 hours before your consultation or the morning of your appointment.",
  intro: CONSULT_INTRO,
  questions: [
    ...consultGeneral(), ...consultGoals(),
    H("h_concerns", "Your skin concerns"),
    M("n_concerns", "Which of these would you like help with?", NON_ACNE, req),
    T("n_other", "What's the other concern?", when("n_concerns", "Other")),
    T("n_pig_when", "Pigmentation: when did it develop?", when("n_concerns", ...PIG)),
    M("n_pig_worse", "Does it get worse with any of these?", ["Sun exposure", "Heat", "Hormonal changes", "Inflammation or breakouts", "Not sure"], when("n_concerns", ...PIG)),
    T("n_pig_tried", "Have brightening products helped or caused irritation?", when("n_concerns", ...PIG)),
    M("n_sens", "Does your skin often do any of these?", ["Sting", "Burn", "Flush", "Itch", "React to products", "None of these"], { exclusive: ["None of these"], ...when("n_concerns", ...SENS) }),
    T("n_sens_triggers", "Are there known triggers?", when("n_concerns", ...SENS)),
    C("n_tight", "Does your skin feel tight after cleansing?", ["Yes", "Sometimes", "No"], when("n_concerns", ...DRY)),
    C("n_flake", "Do you have flaking or discomfort during the day?", ["Yes", "Sometimes", "No"], when("n_concerns", ...DRY)),
    T("n_text_since", "Texture or scarring: how long has it been there?", when("n_concerns", ...TEXT)),
    T("n_text_tx", "Have you had treatments for it before? Which?", when("n_concerns", ...TEXT)),
    T("n_age_which", "Which changes would you most like to address?", when("n_concerns", ...AGE)),
    C("n_age_type", "Are you interested in preventative care, corrective treatments, or both?", ["Preventative care", "Corrective treatments", "Both"], when("n_concerns", ...AGE)),
    C("n_interest", "Are you interested in home care only, professional treatments, or a combination of both?", ["Home care only", "Professional treatments", "A combination of both", "Not sure yet"]),
    ...consultRoutine(), ...consultHealth(), ...consultLife(), ...consultBudget(), ...consultPhotos(), ...consultTerms(),
    ...CONSULT_STAFF.filter((q) => q.id !== "p_acne_char"),
  ],
  review: "Draft built from your Consultation Forms request (Personalized Skincare Consultation, Dec 8 2026). It goes with the In-Person Consultation; the Online Skin Consultation form goes with Virtual Consultations, so a client gets one or the other. You can also send it from any appointment." + CONSULT_REVIEW,
};

/* ════ Online Skin Consultation — Comprehensive Intake ════ */
const onlineConsult = {
  id: "form_online_consult", title: "Online Skin Consultation — Comprehensive Intake", kind: "intake", sign: true, status: "draft", version: 1,
  reuse: ["form_first_facial", "form_personal_consult"], services: ["virtual-consultation"], linkNote: "Ideally, please complete this within the 24 hours before your consultation or the morning of it.",
  intro: "Let’s get to know your skin.\n\nMy approach to skincare goes beyond what I see on the surface. I take the time to understand your skin history, lifestyle, current routine, sensitivities, previous treatments and personal goals so I can make informed decisions about your skin.\n\nThe more I know, the better I can personalize your recommendations. Every question has a purpose, and I encourage you to answer as openly and accurately as possible.\n\nThere is no judgment here. Whether you’re completely new to skincare or have tried everything, we’ll work together to determine what makes the most sense for you.\n\nIdeally, please complete this within the 24 hours before your consultation or the morning of it.",
  questions: [
    H("h_you", "About you"),
    ...ABOUT,
    T("occupation", "Occupation, if you're comfortable sharing"),
    C("heard", "How did you hear about Lumevina?", ["Instagram", "Google search", "A friend or family member", "Another social media site", "Other"]),
    H("h_online", "Your online consultation"),
    T("o_reason", "What is your primary reason for scheduling an online consultation?", req),
    M("o_looking", "What are you looking for?", ["A personalized skincare routine", "Help addressing specific concerns", "Guidance with my existing products", "Long-term skincare support"], req),
    C("c_esth", "Have you previously worked with an esthetician?", ["No", "Yes"]),
    C("o_elsewhere", "Are you currently receiving professional treatments elsewhere?", ["No", "Yes"]),
    T("o_elsewhere_d", "Which treatments, and how often?", when("o_elsewhere", "Yes")),
    C("o_inperson", "Are you interested in in-person treatments in the future?", ["Yes", "Maybe", "No", "Not applicable"]),
    C("o_homeplan", "Are you comfortable following a personalized home care plan?", ["Yes", "Mostly", "Not sure"]),
    C("o_followups", "Are you interested in virtual follow-up appointments?", ["Yes", "Maybe", "No"]),
    ...SKIN_GOALS,
    H("h_health", "Health & medical history", "These questions help me determine which products and ingredients are appropriate for your skin.\n\nAnswering yes to any of these questions does not automatically disqualify you. Your answers allow me to review your individual circumstances and decide what's right for you."),
    ...HEALTH,
    C("surgery", "Have you recently had surgery or a medical procedure?", ["No", "Yes"], { ...req, flag: ["Yes"] }),
    L("surgery_d", "What was it, when, and has it healed?", { ...req, ...when("surgery", "Yes") }),
    C("physician", "Are you currently under the care of a physician for a condition that may affect your skin?", ["No", "Yes"], { ...req, flag: ["Yes"] }),
    L("physician_d", "What care are you receiving, and were you given any restrictions?", { ...req, ...when("physician", "Yes") }),
    H("h_meds", "Medications & supplements", "Please include what you take now and anything you've stopped recently. Please don't stop or change a prescription on your own: if anything matters for your routine, we'll plan around it."),
    ...MEDICATIONS,
    C("meds_change", "Have you recently started, stopped or changed any medication or supplement?", ["No", "Yes"], { ...req, flag: ["Yes"] }),
    T("meds_change_d", "What changed, and when?", { ...req, ...when("meds_change", "Yes") }),
    ...ROUTINE.map((q) => q.id === "h_routine" ? H("h_routine", "Your current skincare routine", "This part is especially important to me. I want to understand exactly what you're using, not just whether you have a routine. If typing every product is a hassle, list what you remember: I may ask for photos of your products before we meet.") : q),
    H("h_treat", "Previous & upcoming treatments"),
    M("treatments", "Have you recently had, or do you have coming up, any of these?", ["Professional facials", "Chemical peels", "Dermaplaning", "Microneedling or microchanneling", "Laser or IPL treatments", "Radiofrequency treatments", "Botox or other neuromodulators",
      "Dermal fillers", "Facial waxing, threading or hair removal", "Permanent makeup", "Cosmetic surgery", "Another advanced skin treatment", "None of these"], { ...req, exclusive: ["None of these"] }),
    L("treatments_d", "For each: the treatment, the date, the area treated, and any complications", { ...req, ...when("treatments", "Professional facials", "Chemical peels", "Dermaplaning", "Microneedling or microchanneling", "Laser or IPL treatments", "Radiofrequency treatments", "Botox or other neuromodulators", "Dermal fillers", "Facial waxing, threading or hair removal", "Permanent makeup", "Cosmetic surgery", "Another advanced skin treatment") }),
    T("actives_last", "When did you last use exfoliating products or retinoids?", { ...req, help: "The product and roughly when. “I don't use these” is a fine answer." }),
    ...LIFESTYLE,
    H("h_home", "Home care & skincare budget", "Consistent home care supports your skin goals, and I'll recommend products based on your skin’s needs and your existing routine.\n\nSkincare products are not included in the consultation fee. Purchasing recommended products is completely optional. Sharing a budget helps me prioritize my recommendations."),
    ...BUDGET_QS,
    H("h_photos", "Skin photos", "Please have clear photos ready of:\n" + bullets("The front of your face", "Your left side", "Your right side", "Close-ups of specific concerns, when applicable") +
      "\n\nPlease take your photos in natural lighting, without makeup, filters or beauty effects. Clear photos help me better evaluate your visible skin concerns and provide more personalized recommendations. I'll ask you for them before your consultation. They're used privately for your consultation and will not be published without your separate permission."),
    C("o_photos_ok", "Are you comfortable sharing these photos?", ["Yes", "I'd like to talk about alternatives"], { ...req, ...fresh, flag: ["I'd like to talk about alternatives"] }),
    H("h_ack", "Online consultation acknowledgment", bullets(
      "I understand that my online consultation consists of personalized skincare education, a review of my skin history and routine, and recommendations based on the information and photographs I provide.",
      "I understand that a virtual consultation has limitations because my esthetician cannot physically examine or test my skin in person.",
      "Recommendations are not a medical diagnosis, and individual skin responses and results may vary.",
      "Skincare products are not included in the consultation fee. Purchasing recommended products is optional.",
      "I understand that I should communicate any unexpected reactions or changes in my skin and follow the product instructions and recommendations provided.")),
    A("o_ack", "I have read and agree to the acknowledgment above."),
    ...PROVIDER.filter((q) => !["p_treatment", "p_enh", "p_mods", "p_tested", "p_reactions"].includes(q.id)),
  ],
  review: "Draft built from your Online Skin Consultation request (Dec 8 2026). It goes with Virtual Consultations and uses the same skin, health, medication, routine, lifestyle, treatment and budget questions as the First Visit Facial form (answers fill in from either form), without the robe, massage, appointment-style and in-person consent sections.\n\n• Photo uploads aren't built yet: the form asks clients to have their photos ready and you ask for them before the consultation.\n\n• “Only you see this” is your provider section.\n\n• Before you approve, it's worth having the acknowledgment reviewed by a California attorney.",
};

export const MORE_FORMS = [acneFirst, acneMonthly, procell, acneConsult, personalConsult, onlineConsult];
