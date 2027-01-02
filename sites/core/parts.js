/* CoreParts: ready-made pieces of page (API.md section 10, "Parts").

   Each part is a working piece with no look of its own: it brings the markup,
   the behaviour, the keyboard and the words. The site brings the style.

     core.parts.pay(el, payment, opts)          the payment step -> { promise, destroy }
     core.parts.manage(el, opts)                one booking, from its emailed link (#m=)
     core.parts.pictures(el, token, opts)       pictures of what somebody wants, added to their booking. manage shows it by itself
     core.parts.account(el, opts)               the client's own page: sign in (#in=), visits, cards, plan
     core.parts.order(el, token, opts)          an order that updates itself (#o=)
     core.parts.purchase(el, token, opts)       a gift card or a prepaid code (#g=)
     core.parts.paylink(el, opts)               a pay link sent by the shop (#p=)
     core.parts.gift(el, opts)                  a gift card, for the person who got it (#c=)
     core.parts.wait(el, opts)                  a place on the waiting list (#w=)
     core.parts.fromLink(el, opts)              the right one of the above for the link the page was opened with

   Pieces the parts above are made of, and that a site can use for its own pages:

     core.parts.times(el, query, opts)          the days and the free times for { lines, resourceId, partySize, postal, zone }
     core.parts.fields(el, list, opts)          questions from shop.js as form fields -> { read, check, showError }
     core.parts.done(el, result, opts)          what was just booked, ordered or bought
     core.parts.problem(el, error, opts)        a refusal in words, with the next free times as buttons (opts.onNext)

   core.parts has all fourteen and loads this file when a part is first used. Until it is there the handle of a part
   stands in for the real one, and `await core.parts.load()` waits for it. A page that wants a part drawn at once may
   load parts.js with a script tag of its own. `CoreParts.make(core)` gives the same parts as core.parts.

   Every part empties `el`, puts one root element in it and gives back { destroy }.
   A second part put in the same element ends the first. An answer that comes in
   after destroy() is ignored.

   OPTIONS every part takes
     text     { key: "sentence" } replaces a sentence. The keys are in WORDS below. {name} in a
              sentence is filled in: keep it. A key "error_<code>" replaces the words for an error code.
     on       function (what, detail). What happened: see each part.
     level    the heading level of the part, 2 unless told. Headings inside it go one deeper.
     focus    true: move the keyboard to the part's heading when it is drawn. Use it when a press on
              the page opened the part. Leave it out for a part that is there when the page loads.
     inner    { pay: {...}, times: {...}, manage: {...}, fields: {...} } options for the parts this one opens
     appearance, fonts   handed to the payment step (core.pay.mount)

   CLASSES. The root is c-<part>, everything in it c-<part>__<name>. States: is-busy (working, can not
   be pressed again), is-chosen, is-error, is-done, is-off (a day with nothing free), is-printing.
   The part's root also has data-status where there is one (a booking's or an order's status).

     every part   title  status (what just happened, spoken)  error  loading  body  foot
                  button  button--main  button--quiet  button--danger  buttons  link
                  panel  panel-title (what a button opened)  facts  money  row (label and value)  state (a sentence
                  about where it stands)  lead (the sentence under the title)
     c-pay        money (the prices, with opts.quote) summary row step terms kept next error button
     c-times      days day day-name day-date day-left earlier later  chosen (the day shown)
                  part-title part part-name slots slot slot-time slot-name slot-price slot-left  none  wait
     c-manage     when lines line facts money terms forms form-item part-title actions outcome outcome-box
                  change (the form for how many)  pictures (the place of c-pictures)
     c-pictures   who (who can see them) list item picture caption missing (its file did not arrive) left (how many more)
     c-account    signin sent demo-link  section section--upcoming --past --photos --credits --plan --passes --orders
                  --receipts --cards --vehicles --details   section-title  list item item-when item-what item-money item-note
                  photos photo  pictures (what the client added to a visit)
     c-order      number when line lines money
     c-purchase   voucher code group hint qr left place about balance deliver money
     c-gift       to message sign worth code group qr until
     c-paylink    money tips tip tip-other
     c-fields     field label hint input error choices choice spot
     c-done       when facts money mail forms links
     c-problem    next
     c-wait       lines slots slot
     c-note       the lines a site can style but not leave out: c-note--preview, c-note--sample */
(function (root) {
  "use strict";

  /* ---------- the words ----------
     One object per part. A site replaces a sentence with opts.text = { key: "..." }. */

  const WORDS = {
    // Shared by all parts. A part's own word with the same key goes first.
    every: {
      working: "One moment",
      loading: "Loading",
      close: "Close",
      back: "Go back",
      again: "Try again",
      broken: "We could not reach the shop. Check your connection and try again.",
      call: "Call {phone}",
      mail: "Email {email}",
      optional: "{label} (optional)",
      day_time: "{day} at {time}",
      yes: "Yes", no: "No"
    },
    pay: {
      subtotal: "Subtotal", total: "Total", tax: "Tax", tip: "Tip", discount: "Discount", gift: "Paid from a gift card", credit: "Paid with your credit", credit_plan: "Covered by your plan", code_used: "Code {code}",
      title: "Payment",
      title_setup: "Save your card",
      title_hold: "Card hold",
      loading: "Loading the payment step",
      // By what is being paid for (opts.what) and what happens to the card.
      pay: "Pay {amount}", pay_booking: "Pay {amount} and book", pay_order: "Pay {amount} and order", pay_plan: "Pay {amount} and start",
      hold: "Hold {amount}", hold_booking: "Hold {amount} and book",
      setup: "Save card", setup_booking: "Save card and book",
      kept: "We keep this time for you for {minutes} minutes.",
      paid: "Done. {amount} is paid.",
      held: "Done. {amount} is held on your card, not charged.",
      setup_now: "Your card is kept on file. Nothing is charged now.",
      saved: "Card saved.",
      processing: "Your payment is still going through. We will email you when it is done.",
      declined: "The payment did not go through and nothing was charged. Try again, or use another card.",
      lost: "That time was just taken.",
      lost_next: "These times are still free:",
      restart: "Start again"
    },
    times: {
      title: "Pick a day and a time",
      loading: "Looking for free times",
      earlier: "Earlier days",
      later: "Later days",
      free: "{left} free",
      full: "Full", closed: "Closed", off: "None free",
      found_one: "One free time on {day}.",
      found: "{count} free times on {day}.",
      morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "After midnight",
      left: "{left} left",
      take_day: "Take {day}",
      none_other: "There is no other free time on {day}.",
      wait: "Tell me if something opens on this day",
      wait_days: "Tell me if something opens", wait_when: "Which day works for you", wait_one: "Only {day}", wait_until: "Any day up to {to}",
      none: "Nothing is free from {from} to {to}. Try later days.",
      none_ahead: "Nothing is free in the days we take bookings for.",
      reason_closed: "We are closed on {day}.",
      reason_full: "Everything on {day} is taken.",
      reason_too_soon: "It is too late to book for {day}.",
      reason_too_far: "{day} is further ahead than we take bookings.",
      reason_out_of_area: "That address is outside the area we cover.",
      reason_not_that_day: "We are not in your area on {day}. Pick another day.",
      // The shop's own sentence comes with this one, and goes first. See whyNone.
      reason_short_day: "There is not enough time left on {day} for this.",
      reason_other: "Nothing is free on {day}."
    },
    fields: {
      missing: "Please fill this in.",
      missing_check: "Please tick this to go on.",
      missing_choice: "Please choose one.",
      email: "Please check this email address.",
      number: "Please type a number.",
      pick: "Choose one",
      sign: "Type your full name to sign",
      no_mark: "Nothing"
    },
    manage: {
      title: "Your booking",
      title_past: "Your visit",
      title_cancelled: "This booking is canceled",
      title_expired: "This booking was not finished",
      title_no_show: "Missed visit",
      loading: "Looking up your booking",
      no_link: "Open the link in your confirmation email to see your booking here.",
      old_link: "This link is too old to use. Sign in with your email to see your visits.",
      wrong_link: "This link does not work. Sign in with your email to see your visits.",
      to_account: "Sign in with your email",
      status_pending: "The payment step is not finished yet, so this time is only kept for a few minutes.",
      status_arrived: "You’re checked in.",
      status_past: "This visit is in the past, so it can not be changed any more.",
      status_cancelled: "Nothing more is needed from you.",
      status_expired: "The payment step was not finished in time. Nothing was booked and nothing is charged.",
      status_no_show: "This visit was marked as missed. If that is wrong, please tell the shop.",
      what: "What", who: "With", place: "Where", party: "Guests", name: "Name", ref: "Booking number", car: "Vehicle", until: "Until",
      subtotal: "Subtotal", total: "Total", discount: "Discount", tax: "Tax", tip: "Tip", gift: "Paid from a gift card", credit: "Paid with your credit", credit_plan: "Covered by your plan", code_used: "Code {code}", extras: "Added at the visit", paid: "Paid", held: "Held on your card, not charged",
      held_later: "Held on your card from {day}", due: "Due at the visit", due_card: "Charged to your card on {day}",
      places: "{count} places", one_place: "1 place",
      forms: "Before your visit",
      form_open: "Fill in: {name}",
      form_done: "{name}: done",
      form_send: "Send this form",
      form_saved: "Thank you. {name} is filled in.",
      move: "Move",
      move_title: "Pick a new time",
      move_ask: "Move your booking from {from} to {to}?",
      move_yes: "Yes, move it",
      move_other: "Pick another time",
      moved: "Your booking is moved to {when}.",
      change: "Change how many", change_party: "Change the number of guests",
      change_title: "How many will it be?", change_title_party: "How many guests will you be?",
      change_guests: "Guests", change_count: "How many: {name}",
      change_same: "That is what you have booked now.",
      change_total: "The new total is {amount}. It was {before}.", change_total_same: "The total stays {amount}.", change_free: "This change costs nothing.",
      change_before: "The new total is {amount}, before {less}. That is taken off when you save.", change_credit: "the visits you have paid for", change_plan: "what your plan covers",
      change_yes: "Save the change",
      changed: "Your booking is changed.", changed_total: "Your booking is changed. The total is now {amount}.",
      cancel: "Cancel",
      cancel_title: "Cancel this booking?",
      cancel_yes: "Yes, cancel it",
      cancel_no: "Keep my booking",
      cancelled: "Your booking is canceled.",
      card: "Use a different card",
      card_title: "Use a different card for this booking",
      card_saved: "Your new card is saved for this booking.",
      calendar: "Add to calendar",
      directions: "Directions",
      closed_online: "This can not be changed online any more. Please ask the shop."
    },
    pictures: {
      // The title is what shop.js asks (booking.pictures.ask), unless a site gives its own `title`.
      loading: "Looking for your pictures",
      who: "Only you and the shop can see these.", who_demo: "In this preview your pictures stay on this device.",
      add: "Choose pictures", add_more: "Choose more pictures",
      adding: "Adding your picture.", adding_many: "Adding picture {number} of {count}.",
      added: "Your picture is added.", added_many: "{count} pictures are added.",
      not_added_one: "1 picture was not added.", not_added: "{count} pictures were not added.", too_many: "There was only room for {left} of the {count} you chose.",
      left_one: "You can add 1 more.", left: "You can add {left} more.", full: "That is as many as this booking takes. Take one away to add another.",
      number: "Picture {number}",
      missing: "This picture did not arrive. Take it away and add it again.", missing_past: "This picture can not be shown.",
      remove: "Take away", removed: "The picture is taken away."
    },
    account: {
      title: "Your account",
      title_named: "Hello {name}",
      loading: "Opening your account",
      signin: "Type your email and we send you a link. There is no password.",
      email: "Your email",
      send: "Email me a link",
      sent_title: "Check your email",
      sent: "If {email} is in our book, a link is on its way. It works once, for 15 minutes.",
      other: "Use another email",
      sample: "See a sample client\u2019s page",
      demo_title: "Your sign-in link",
      demo_sent: "This is a preview, so no email is sent. The button does what the link in the email would do.",
      demo_open: "Open the link",
      demo_none: "This is a preview, and nobody with that email has booked here yet. Book something first, then sign in with the same email.",
      old_link: "That sign-in link was used already or is too old. Ask for a new one below.",
      signed_out: "You are signed out.",
      ended: "You were signed out because it has been a while. Please sign in again.",
      upcoming: "Coming up", none_upcoming: "Nothing is booked right now.",
      change: "Change or cancel",
      checked_in: "You’re checked in.", left_to_pay: "{amount} is left to pay.", nothing_left: "Nothing is left to pay.",
      past: "Past visits", past_cancelled: "Past and canceled", cancelled_on: "Canceled on {day}.", again: "Book again", order_again: "Order again",
      photos: "Your photos",
      per_week: "week", per_month: "month", per_year: "year",
      credits: "Visits you have paid for", credit_left: "{left} left", until: "Use by {day}", no_end: "No end date",
      plan: "Your plan", plan_price: "{amount} every {interval}", plan_next: "The next payment is on {day}.", plan_ends: "It ends on {day}. Nothing more is charged.",
      plan_due: "The last payment did not go through. Use a different card to keep your plan.", plan_left: "{left} left this {interval}", plan_change: "From {day} on you are on {name}.",
      plan_stop: "Stop the plan", plan_stop_title: "Stop your plan?", plan_stop_ask: "You can use it until {day}. After that nothing more is charged.", plan_stop_ask_plain: "You can use it to the end of the time you have paid for. After that nothing more is charged.",
      plan_stop_yes: "Yes, stop it", plan_stop_no: "Keep my plan", plan_stopped: "Your plan is stopped. Nothing more is charged.",
      plan_switch: "Change the plan", plan_switch_title: "Pick another plan", plan_switch_note: "The new price starts with your next payment.", plan_switch_yes: "Change to {name}", plan_switched: "Your plan changes to {name} with the next payment.",
      plan_card: "Use a different card", plan_card_title: "Use a different card for your plan", plan_card_saved: "Your plan is now paid with your new card.",
      passes: "Your passes and codes", pass_show: "Show the code", pass_code: "Your code", uses: "{left} uses left", use: "1 use left",
      orders: "Orders", order_number: "Order {number}",
      receipts: "Receipts", on_its_way: "On its way back to you",
      cards: "Saved cards", card_line: "{brand} ending {last4}", card_ends: "Expires {month}/{year}", card_remove: "Remove", card_remove_title: "Remove this card?", card_remove_ask: "The card ending {last4} is no longer kept on file.", card_remove_yes: "Yes, remove it", card_remove_no: "Keep it", card_removed: "The card is removed.", card_sample: "sample card",
      vehicles: "Your vehicles", vehicle_add: "Add a vehicle", vehicle_edit: "Change", vehicle_title: "Vehicle", vehicle_save: "Save", vehicle_saved: "Your vehicle is saved.", vehicle_remove: "Remove", vehicle_remove_title: "Remove this vehicle?", vehicle_remove_ask: "{vehicle} is taken off your account.", vehicle_remove_yes: "Yes, remove it", vehicle_remove_no: "Keep it", vehicle_removed: "The vehicle is removed.",
      year: "Year", make: "Make", model: "Model", color: "Color", plate: "License plate", size: "Size",
      details: "Your details", name: "Name", phone: "Phone", line1: "Street address", city: "City", postal: "ZIP code", news: "Email me reminders and news from the shop", save: "Save", saved: "Your details are saved.",
      signout: "Sign out"
    },
    order: {
      title: "Order {number}",
      title_plain: "Your order",
      loading: "Looking up your order",
      no_link: "Open the link in your order email to see your order here.",
      old_link: "This link is too old to use. Your receipt is in your email.",
      wrong_link: "This link does not work. Please use the one in your order email.",
      status_pending: "Waiting for the payment.",
      status_received: "We have your order.",
      status_making: "We are making it now.",
      status_ready: "It is ready. You can pick it up.",
      status_picked_up: "Picked up. Thank you.",
      status_cancelled: "This order is canceled.",
      status_expired: "The payment was not finished in time. Nothing was ordered and nothing is charged.",
      pickup: "Ready about {time}",
      pickup_day: "Ready on {day} at {time}",
      ahead_one: "1 order is ahead of yours.",
      ahead: "{count} orders are ahead of yours.",
      subtotal: "Subtotal", total: "Total", paid: "Paid", tax: "Tax", tip: "Tip", discount: "Discount", gift: "Paid from a gift card", credit: "Paid with your credit", credit_plan: "Covered by your plan", code_used: "Code {code}", due: "To pay at pickup",
      cancel: "Cancel this order",
      cancel_title: "Cancel this order?",
      cancel_ask: "You get your {amount} back.",
      cancel_ask_free: "Nothing was charged.",
      cancel_yes: "Yes, cancel it",
      cancel_no: "Keep my order",
      cancelled: "Your order is canceled. {amount} is on its way back to your card.",
      cancelled_free: "Your order is canceled.",
      late: "We could not look just now. We will try again."
    },
    purchase: {
      title_gift: "Gift card", title_code: "Your code", title_pack: "Your visits", title_plan: "Your plan",
      loading: "Looking this up",
      no_link: "Open the link in your email to see it here.",
      old_link: "This link is too old to use. Please ask the shop for a new one.",
      wrong_link: "This link does not work. Please use the one in your email.",
      status_pending: "The payment is not finished yet.",
      status_cancelled: "This was canceled.",
      status_refunded: "This was refunded and can not be used.",
      worth: "Worth {amount}", worth_service: "Good for: {name}", balance: "{amount} left",
      sent_to: "For {name}", from: "From {name}", deliver: "It is emailed on {day}.", delivered: "It is emailed to {email}.",
      hint: "The code ends in {hint}. Only the person it is for gets the whole code.",
      code: "Code", copy: "Copy the code", copied: "The code is copied.", copy_self: "The code is selected. Copy it from here.",
      qr: "QR code for {code}",
      show: "Show this at the counter.",
      uses: "{left} uses left", use: "1 use left", used: "Used", frozen: "On hold. Please ask the shop.", void: "No longer valid",
      until: "Use by {day}",
      in_line_one: "You are next. About {minutes} minutes.", in_line: "{ahead} ahead of you. About {minutes} minutes.", in_line_now: "You are next.",
      place_working: "It is your turn. We are working on it.", place_ready: "It is ready.",
      pack: "{count} visits are in your account. Sign in with your email when you book, and they are used first.",
      plan: "Your plan has started. Sign in with your email when you book.",
      to_account: "Open your account",
      subtotal: "Subtotal", total: "Total", paid: "Paid", tax: "Tax", tip: "Tip", discount: "Discount", gift: "Paid from a gift card", credit: "Paid with your credit", credit_plan: "Covered by your plan", code_used: "Code {code}",
      print: "Print",
      cancel: "Cancel and get a refund", cancel_title: "Cancel and get your money back?", cancel_ask: "The code stops working and {amount} goes back to your card.", cancel_ask_plain: "The code stops working and your money goes back to your card.",
      cancel_yes: "Yes, cancel it", cancel_no: "Keep it", cancelled: "It is canceled. Your money is on its way back to your card."
    },
    gift: {
      title: "A gift from {from}", title_plain: "Your gift card",
      loading: "Opening your gift card",
      no_link: "Open the link in your email to see your gift card here.",
      old_link: "This gift card is no longer in use.",
      wrong_link: "We could not find that gift card. Please check the link in your email.",
      to: "For {name}", worth: "{amount} to spend", worth_service: "Good for: {name}", empty: "Everything on this gift card is spent.",
      until: "Use by {day}", show: "Show this at the counter, or type the code when you book.", sign: "Signed by hand by {from}", print: "Print"
    },
    paylink: {
      title: "Pay {shop}", title_for: "{what}", title_paid: "Paid",
      loading: "Looking up the payment",
      no_link: "Open the link the shop sent you to pay here.",
      old_link: "This link is closed. Please ask the shop for a new one.",
      wrong_link: "This link does not work. Please ask the shop for a new one.",
      paid: "This is paid. Nothing more is due.",
      thanks: "Thank you. {amount} is paid.",
      tip: "Would you like to add a tip?", no_tip: "No tip", tip_line: "{percent}%, {amount}", tip_other: "Another amount", tip_amount: "Tip in dollars",
      tip_bad: "Please type an amount, for example 5 or 7.50.",
      total: "To pay", go: "Go on with {amount}", change_tip: "Change the tip"
    },
    done: {
      title_booking: "You are booked", title_order: "Your order is in", title_order_number: "Order {number} is in", title_gift: "Your gift card is ready", title_purchase: "Thank you",
      processing_title: "Almost there",
      processing: "Your payment is still going through. We will email you when it is done.",
      mail: "A confirmation is on its way to {email}.",
      forms: "There is a short form to fill in before your visit. You can do it now.",
      manage: "Change or cancel this booking", order: "Follow your order", purchase: "Open it",
      gift_now: "It is on its way to {email}.", gift_later: "It is emailed to {email} on {day}."
    },
    problem: {
      next: "These times are still free:",
      restart: "Pick another time"
    },
    wait: {
      title: "Your place on the waiting list",
      loading: "Looking for free times",
      no_link: "Open the link in your email to see it here.",
      old_link: "This link is too old to use.",
      wrong_link: "This link does not work.",
      asked: "You asked for {what} on {day}.", asked_until: "You asked for {what} on any day from {day} to {until}.",
      free: "Free on {day} right now:", free_until: "Free right now:",
      none: "Nothing is free on {day} yet. We email you when something opens.", none_until: "Nothing is free from {day} to {until} yet. We email you when something opens.",
      gone: "You are off the list.",
      booked: "You have booked a time. You are off the list.",
      leave: "Take me off the list"
    },
    fromLink: {}
  };

  // Fixed on purpose: a site can style these lines but not change or remove them (API.md sections 3 and 10).
  const PREVIEW_LINE = "Preview. This is not sent to the shop. Nothing is booked or charged.";
  const SAMPLE_LINES = {
    hours: "Preview: sample times until the shop confirms its hours.",
    policy: "Preview: sample terms until the shop confirms its policy.",
    booking: "Preview: sample booking rules until the shop confirms them.",
    tips: "Preview: sample tip choices until the shop confirms them.",
    tax: "Preview: sample tax until the shop confirms it.",
    address: "Preview: sample address until the shop confirms it."
  };

  const HOUR = 60 * 60 * 1000;
  const DAYS_SHOWN = 14;
  const WAIT_DAYS = 60;              // the longest stretch wait.join takes
  const NEXT_SHOWN = 6;              // free times offered after a refusal
  const LOOK_AGAIN = 20 * 1000;      // a code that is in the live line is looked up this often
  const LIVE_BOOKING = ["pending", "confirmed", "arrived"];
  const GOOD = ["succeeded", "authorized"];
  const OVER = ["failed", "canceled", "undone"];
  // After one of these the payment step can not be used again: the customer has to start over.
  const OVER_CODES = ["expired", "slot_taken", "sold_out", "not_found", "conflict"];

  /* ---------- small pieces of page ---------- */

  let counter = 0;

  function uid(name) {
    counter += 1;
    return "c-" + name + "-" + counter;
  }

  /* An element. Text only ever goes in as text; a value never becomes markup. */
  function make(tag, attrs, children) {
    const node = document.createElement(tag);
    const given = attrs || {};
    // Safari stops calling it a list when the site takes the bullets away.
    if (tag === "ul" || tag === "ol") node.setAttribute("role", "list");
    Object.keys(given).forEach(function (key) {
      const value = given[key];
      if (value === null || value === undefined || value === false) return;
      if (key === "text") node.textContent = value;
      else if (key === "click") node.addEventListener("click", value);
      else if (key === "value") node.value = value;
      else node.setAttribute(key, value === true ? "" : String(value));
    });
    add(node, children);
    return node;
  }

  function add(node, children) {
    [].concat(children || []).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  /* Only https, phone, mail, text and pages of this same site. Anything else gives null. */
  function safeHref(href) {
    let url;
    try {
      url = new URL(String(href || ""), document.baseURI);
    } catch (err) {
      return null;
    }
    const isOwn = url.protocol === location.protocol && url.host === location.host;
    return href && (isOwn || ["https:", "tel:", "mailto:", "sms:"].includes(url.protocol)) ? url.href : null;
  }

  /* Puts the keyboard (and a screen reader) on a node, headings included. */
  function focusOn(node) {
    if (!node) return;
    if (node.tabIndex < 0 && !node.hasAttribute("tabindex")) node.setAttribute("tabindex", "-1");
    node.focus();
  }

  function fill(sentence, values) {
    return String(sentence).replace(/\{(\w+)\}/g, function (whole, name) {
      const value = values ? values[name] : undefined;
      return value === undefined || value === null ? "" : String(value);
    });
  }

  /* ---------- the frame every part stands in ---------- */

  const HOSTS = new WeakMap(); // element -> the part in it

  /* The frame: root, a line for what just happened, the body, and the lines that must show. */
  function begin(name, core, el, options) {
    if (!el || typeof el.appendChild !== "function") throw new Error("CoreParts." + name + ": give it an element to stand in");
    const before = HOSTS.get(el);
    if (before) before.destroy();
    const part = { name: name, core: core, el: el, opts: options || {}, closed: false, busy: false, offs: [], kids: new Set(), panel: null };
    part.root = make("section", { class: "c-" + name });
    part.status = make("p", { class: cls(part, "status"), role: "status" });
    part.body = make("div", { class: cls(part, "body") });
    part.foot = make("div", { class: cls(part, "foot") });
    add(part.root, [part.status, part.body, part.foot]);
    part.destroy = function () { end(part); };
    el.replaceChildren(part.root);
    HOSTS.set(el, part);
    return part;
  }

  function end(part) {
    if (part.closed) return;
    part.closed = true;
    part.kids.forEach(function (kid) { kid.destroy(); });
    part.kids.clear();
    part.offs.forEach(function (off) { off(); });
    part.offs = [];
    if (HOSTS.get(part.el) === part) HOSTS.delete(part.el);
    part.root.remove();
    if (part.ended) part.ended();
  }

  function handle(part, more) {
    return Object.assign({ destroy: part.destroy, root: part.root }, more);
  }

  function cls(part, name) {
    return "c-" + part.name + "__" + name;
  }

  function wordsFor(part, key) {
    const from = [part.opts.text || {}, WORDS[part.name], WORDS.every].find(function (words) { return Object.prototype.hasOwnProperty.call(words, key) && words[key] !== undefined; });
    return from ? from[key] : undefined;
  }

  function say(part, key, values) {
    const sentence = wordsFor(part, key);
    if (sentence === undefined) throw new Error("CoreParts." + part.name + ": no sentence called " + key);
    return fill(sentence, values);
  }

  /* For words that go with a state of the shop's: null for one this file does not know, and never the state itself. */
  function sayState(part, key, values) {
    const sentence = wordsFor(part, key);
    return sentence === undefined ? null : fill(sentence, values);
  }

  /* Words for a person: more than one, and no name with an underscore in it. A code word stays off the page. */
  function readable(text) {
    return typeof text === "string" && /^[^(]\S*\s+\S/.test(text.trim()) && !/(^|[\s("'])[a-z]+(_[a-z]+)+\b(?!\S*@)/.test(text) ? text : null;
  }

  /* On a page an hour stays on one line with its AM. */
  function tied(text) {
    return String(text || "").replace(/ (?=[AP]M\b)/g, "\u00a0");
  }

  function tell(part, what, detail) {
    if (typeof part.opts.on === "function") part.opts.on(what, detail || {});
  }

  /* Options for a part inside this one. What happens in it is told to the site too. */
  function innerOpts(part, name, more) {
    const own = (part.opts.inner || {})[name] || {};
    return Object.assign({
      level: level(part, 1), appearance: part.opts.appearance, fonts: part.opts.fonts, calendar: part.opts.calendar,
      on: function (what, detail) { tell(part, what, detail); }
    }, own, more, { within: part }); // the lines that must show stand once, in the outermost part
  }

  function nest(part, kid) {
    part.kids.add(kid);
    return kid;
  }

  function level(part, deeper) {
    return Math.min(6, (part.opts.level || 2) + (deeper || 0));
  }

  function heading(part, deeper, text, name) {
    return make("h" + level(part, deeper), { class: cls(part, name || "title"), id: uid(part.name), text: text });
  }

  /* Draws the heading of the part and gives the part its name. */
  function title(part, text) {
    const node = heading(part, 0, text);
    part.root.setAttribute("aria-labelledby", node.id);
    part.titleNode = node;
    return node;
  }

  function paragraph(part, name, text) {
    return text ? make("p", { class: cls(part, name), text: text }) : null;
  }

  function button(part, text, press, kind) {
    const node = make("button", { type: "button", class: cls(part, "button") + (kind ? " " + cls(part, "button--" + kind) : ""), text: text });
    if (press) node.addEventListener("click", function () { press(node); });
    return node;
  }

  function link(part, href, text) {
    const safe = safeHref(href);
    return safe ? make("a", { class: cls(part, "link"), href: safe, text: text }) : null;
  }

  function outsideLink(part, href, text) {
    const node = link(part, href, text);
    if (node) node.setAttribute("rel", "noopener noreferrer");
    return node;
  }

  function buttons(part, children) {
    return make("div", { class: cls(part, "buttons") }, children);
  }

  function clearBody(part, children) {
    closePanel(part, false);
    part.body.replaceChildren();
    add(part.body, children);
  }

  function loading(part) {
    part.root.classList.add("is-busy");
    clearBody(part, make("p", { class: cls(part, "loading"), role: "status", text: say(part, "loading") }));
  }

  function loaded(part) {
    part.root.classList.remove("is-busy");
  }

  function note(part, text) {
    part.status.textContent = text || "";
    part.status.classList.toggle("is-done", !!text);
  }

  /* ---------- the lines a site can style but not leave out ---------- */

  function outermost(part) {
    return part.opts.within ? outermost(part.opts.within) : part;
  }

  /* While the payment step is open its own note says all of it, so the line at the foot goes, and comes back after. */
  function footLine(part, isOn) {
    const outer = outermost(part);
    const line = Array.from(outer.foot.children).find(function (node) { return node.classList.contains("c-note--preview"); });
    if (!isOn && line) line.remove();
    if (isOn && !line && !outer.closed && outer.core.mode === "demo") outer.foot.prepend(previewLine(outer.core));
  }

  function previewLine(core) {
    return core.mode === "demo" ? make("p", { class: "c-note c-note--preview", text: PREVIEW_LINE }) : null;
  }

  function sampleLines(core, names) {
    const used = Array.isArray(core.sample) ? core.sample : [];
    return names.filter(function (name) { return used.includes(name); }).map(function (name) {
      return make("p", { class: "c-note c-note--sample", text: SAMPLE_LINES[name] });
    });
  }

  function drawFoot(part, sampleNames) {
    part.foot.replaceChildren();
    add(part.foot, [part.opts.within ? null : previewLine(part.core)].concat(sampleLines(part.core, sampleNames || [])));
  }

  /* ---------- pressing a button that takes a while ---------- */

  /* Runs `task` once, however often the button is pressed, and shows that it is working. Gives back the
     answer, or null when the part was closed in the meantime or something was already running. It never throws. */
  async function press(part, node, task) {
    if (part.busy || part.closed) return null;
    part.busy = true;
    const words = Array.from(node.childNodes);
    const label = node.getAttribute("aria-label"); // it would be read in place of the words that say it is working
    // Not `disabled`: that would throw the keyboard off the button.
    node.classList.add("is-busy");
    node.setAttribute("aria-disabled", "true");
    node.removeAttribute("aria-label");
    node.textContent = say(part, "working");
    const answer = await ask(part, task);
    part.busy = false;
    node.classList.remove("is-busy");
    node.removeAttribute("aria-disabled");
    node.replaceChildren.apply(node, words);
    if (label) node.setAttribute("aria-label", label);
    return part.closed ? null : answer;
  }

  /* An answer of the core, whatever goes wrong on the way. */
  async function ask(part, task) {
    try {
      const answer = await task();
      if (answer && typeof answer === "object") return answer.ok === undefined ? Object.assign({ ok: true }, answer) : answer;
      return { ok: true };
    } catch (err) {
      if (root.console) root.console.warn("CoreParts." + part.name + ":", err);
      return { ok: false, error: { code: "server", message: say(part, "broken"), field: null } };
    }
  }

  /* The same for looking something up without a button: null when it came too late. */
  async function look(part, task) {
    const answer = await ask(part, task);
    return part.closed ? null : answer;
  }

  function problemWords(part, error) {
    const given = error || {};
    const own = (part.opts.text || {})["error_" + given.code];
    if (own || readable(given.message)) return own || given.message;
    // A refusal without words. The core knows some for every code there is.
    return given.code && typeof part.core.sentence === "function" ? part.core.sentence({ code: given.code }) : say(part, "broken");
  }

  /* An empty line that speaks as soon as it is filled. */
  function errorLine(part) {
    return make("p", { class: cls(part, "error"), role: "alert", id: uid("error"), hidden: true });
  }

  function showProblem(line, text) {
    line.textContent = text || "";
    line.hidden = !text;
    line.classList.toggle("is-error", !!text);
  }

  /* What was just said, and the button to press next, come into view when they stand below the edge of the screen. */
  function intoView(from, to) {
    if (typeof from.scrollIntoView !== "function" || typeof from.getBoundingClientRect !== "function") return;
    const start = from.getBoundingClientRect();
    const end = to.getBoundingClientRect();
    const isTall = end.bottom - start.top > root.innerHeight;
    const calm = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    (isTall || start.top < 0 ? from : to).scrollIntoView({ block: isTall ? "start" : "nearest", behavior: calm ? "auto" : "smooth" });
  }

  /* ---------- something a button opens, below it ---------- */

  /* Opens a panel with its own heading. The keyboard goes to the heading, and back to the button when it closes. */
  function openPanel(part, opener, words, after) {
    closePanel(part, false);
    const head = heading(part, 1, words, "panel-title");
    const box = make("div", { class: cls(part, "panel"), role: "group", "aria-labelledby": head.id }, head);
    const panel = { box: box, head: head, opener: opener, kids: [], whenClosed: null };
    box.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || part.busy) return;
      event.stopPropagation();
      closePanel(part, true);
    });
    opener.setAttribute("aria-expanded", "true");
    (after || opener.parentNode).after(box);
    part.panel = panel;
    focusOn(head);
    return panel;
  }

  function closePanel(part, giveBack) {
    const panel = part.panel;
    if (!panel) return;
    part.panel = null;
    panel.kids.forEach(function (kid) { kid.destroy(); part.kids.delete(kid); });
    panel.box.remove();
    panel.opener.removeAttribute("aria-expanded");
    if (giveBack && !part.closed) {
      if (panel.whenClosed) panel.whenClosed();
      if (panel.opener.isConnected) focusOn(panel.opener);
    }
  }

  function inPanel(part, panel, kid) {
    panel.kids.push(kid);
    return nest(part, kid);
  }

  /* A question with its answer in one press, inside a panel. `task` runs on yes; `then` gets a good answer. */
  function askFirst(part, panel, words, task, then) {
    const line = errorLine(part);
    const yes = button(part, words.yes, async function (node) {
      showProblem(line, "");
      const answer = await press(part, node, task);
      if (!answer) return;
      if (answer.ok) then(answer);
      else showProblem(line, problemWords(part, answer.error));
    }, "danger");
    const no = button(part, words.no, function () { closePanel(part, true); }, "quiet");
    add(panel.box, [paragraph(part, "outcome", words.ask), line, buttons(part, [yes, no])]);
  }

  /* ---------- dates and money in words ---------- */

  const FORMATS = new Map();

  function format(core, style) {
    const shop = core.shop;
    const key = [style, shop.locale, shop.tz].join("|");
    if (!FORMATS.has(key)) {
      const parts = { day: { weekday: "long", month: "long", day: "numeric" }, dayYear: { weekday: "long", month: "long", day: "numeric", year: "numeric" }, name: { weekday: "long" }, number: { month: "long", day: "numeric" }, shortName: { weekday: "short" }, shortNumber: { month: "short", day: "numeric" } };
      FORMATS.set(key, new Intl.DateTimeFormat(shop.locale || "en-US", Object.assign({ timeZone: shop.tz }, parts[style])));
    }
    return FORMATS.get(key);
  }

  /* "Tuesday, January 5", with the year when it is not this one. Written out, so that it is also read out. */
  function dayText(core, ms) {
    const same = core.time.parts(ms).y === core.time.parts(core.time.now()).y;
    return format(core, same ? "day" : "dayYear").format(ms);
  }

  function clock(core, ms) {
    return core.time.label(ms, "time");
  }

  function whenText(part, ms) {
    return say(part, "day_time", { day: dayText(part.core, ms), time: clock(part.core, ms) });
  }

  function dateText(core, date) {
    return dayText(core, noon(core, date));
  }

  function noon(core, date) {
    return core.time.toMs(date, 12 * 60);
  }

  function timeNode(ms, text) {
    return make("time", { datetime: new Date(ms).toISOString(), text: text });
  }

  function isAmount(cents) {
    return typeof cents === "number" && cents > 0;
  }

  function serviceOf(core, id) {
    return (core.shop.services || []).find(function (service) { return service.id === id; }) || null;
  }

  /* Catering takes a day. When the shop lets people choose the hour as well, it is shown like any other visit. */
  function takesWholeDay(service) {
    return !!service && service.mode === "day" && !(service.times || []).length;
  }

  function startText(part, visit) {
    const core = part.core;
    const isDay = visit.mode === "day" && takesWholeDay(serviceOf(core, ((visit.lines || [])[0] || {}).id) || { mode: "day" });
    return isDay ? dayText(core, visit.start) : whenText(part, visit.start);
  }

  function capital(text) {
    const given = String(text || "");
    return given.charAt(0).toUpperCase() + given.slice(1);
  }

  /* "2 x Taco, Cheese, Red salsa" */
  /* Stripe's names for cards, as they stand on the card. */
  function brandName(brand) {
    const names = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay", eftpos_au: "Eftpos", cartes_bancaires: "Cartes Bancaires", link: "Link" };
    return names[String(brand || "").toLowerCase()] || (/^[a-z ]+$/i.test(brand || "") && brand !== "unknown" ? capital(brand) : "Card");
  }

  function lineText(line) {
    const extras = [].concat(line.variants || [], line.options || []).map(function (extra) { return extra && extra.name; }).filter(Boolean);
    const count = line.qty > 1 ? line.qty + " x " : "";
    return [count + (line.name || "")].concat(extras).join(", ");
  }

  function linesText(lines) {
    return (lines || []).map(lineText).join("; ");
  }

  function linesList(part, lines) {
    return make("ul", { class: cls(part, "lines") }, (lines || []).map(function (line) {
      return make("li", { class: cls(part, "line"), text: lineText(line) });
    }));
  }

  /* Label and value pairs as a list a screen reader can walk through. rows: [[label, value or node], ...] */
  function pairs(part, name, rows) {
    const kept = rows.filter(function (row) { return row && row[1] !== null && row[1] !== undefined && row[1] !== ""; });
    if (!kept.length) return null;
    return make("dl", { class: cls(part, name) }, kept.map(function (row) {
      const value = make("dd", {});
      add(value, typeof row[1] === "string" ? row[1] : [row[1]]);
      return make("div", { class: cls(part, "row") }, [make("dt", { text: row[0] }), value]);
    }));
  }

  function cash(part, cents) {
    return part.core.money(cents);
  }

  function moneyRow(part, label, cents) {
    return isAmount(cents) ? [label, cash(part, cents)] : null;
  }

  function lessRow(part, label, cents) {
    return isAmount(cents) ? [label, "\u2212" + cash(part, cents)] : null;
  }

  /* A check mark, and a word for it for someone who listens. */
  function tick(part) {
    return make("span", { role: "img", "aria-label": say(part, "yes"), text: "\u2713" });
  }

  /* What a payment is made of, as the shop wrote it down. A row without an amount says it all in its label:
     "Card saved, nothing charged now". */
  function summaryRows(part, rows) {
    return (rows || []).map(function (row) {
      return isAmount(row.cents) ? moneyRow(part, row.label, row.cents) : row.cents < 0 ? lessRow(part, row.label, -row.cents)
        : [row.label, tick(part)];
    });
  }

  /* From the prices to the total and who paid what, so that someone who adds it up gets there: what it costs before
     anything, every discount by its own name, tax, tip, the total. After the total come the credit and the gift card;
     with what was paid and what is due they make up the total again. */
  function quoteRows(part, given) {
    const quote = given || {};
    // An empty list next to a discount: the shop could not tell them apart any more, so there is one row for all of it.
    const cuts = (quote.discounts || []).length ? quote.discounts : [{ label: quote.discountLabel, cents: quote.discountCents }];
    const between = cuts.map(function (cut) { return lessRow(part, cut.kind === "code" ? say(part, "code_used", { code: cut.label }) : cut.label || say(part, "discount"), cut.cents); })
      .concat([moneyRow(part, say(part, "tax"), quote.taxCents), moneyRow(part, say(part, "tip"), quote.tipCents)]).filter(Boolean);
    const used = quote.creditUsed;
    const creditWords = say(part, (used || {}).source === "plan" ? "credit_plan" : "credit");
    return [between.length ? moneyRow(part, say(part, "subtotal"), quote.subtotalCents) : null].concat(between, [
      moneyRow(part, say(part, "total"), quote.totalCents),
      isAmount(quote.creditCents) ? moneyRow(part, creditWords, quote.creditCents)
        : used ? [creditWords, used.count > 1 ? say(borrowed(part, "manage"), "places", { count: used.count }) : tick(part)] : null,
      moneyRow(part, say(part, "gift"), quote.giftCents)
    ]);
  }

  /* The lines of a booking or an order as they were asked for, to look for times or to start again. */
  function asRequest(lines) {
    return (lines || []).map(function (line) {
      const out = { id: line.id, qty: line.qty || 1 };
      const options = (line.options || []).map(function (option) { return typeof option === "string" ? option : option.id; });
      if (options.length) out.options = options;
      if (Array.isArray(line.variants) && line.variants.length) {
        out.variants = {};
        line.variants.forEach(function (variant) { out.variants[variant.id] = variant.choice; });
      } else if (line.variants && !Array.isArray(line.variants) && Object.keys(line.variants).length) {
        out.variants = Object.assign({}, line.variants);
      }
      return out;
    });
  }

  /* The shop's phone and email, only the ones it has given. */
  function contactLinks(part) {
    const shop = part.core.shop;
    return [
      shop.phone ? link(part, "tel:" + String(shop.phone).replace(/[^\d+]/g, ""), say(part, "call", { phone: shop.phoneLabel || shop.phone })) : null,
      shop.email ? link(part, "mailto:" + shop.email, say(part, "mail", { email: shop.email })) : null
    ].filter(Boolean);
  }

  function pageLink(part, name, words) {
    const page = (part.core.shop.links || {})[name];
    return page ? link(part, page, words) : null;
  }

  /* A page that was opened without a link, or with one that is over. */
  function drawNoLink(part, error) {
    loaded(part);
    const code = error && error.code;
    const lost = !error ? "no_link" : code === "expired" ? "old_link" : code === "not_found" || code === "bad_request" ? "wrong_link" : null;
    const words = lost ? (part.opts.text || {})["error_" + code] || say(part, lost) : problemWords(part, error);
    const line = make("p", { class: cls(part, "error") + (error ? " is-error" : ""), role: error ? "alert" : null, text: words });
    const again = lost || !part.reload ? null : button(part, say(part, "again"), function () { part.reload(); });
    const toAccount = lost && WORDS[part.name].to_account ? pageLink(part, "account", say(part, "to_account")) : null;
    clearBody(part, [title(part, plainTitle(part)), line, buttons(part, [again, toAccount].concat(lost ? contactLinks(part) : []))]);
    if (part.opts.focus) focusOn(part.titleNode);
    tell(part, "nolink", { code: code || null });
  }

  function plainTitle(part) {
    const names = { order: "title_plain", purchase: "title_gift", gift: "title_plain" };
    return say(part, names[part.name] || "title", { shop: part.core.shop.name });
  }

  /* ---------- the next free times, after one was lost ---------- */

  /* Buttons for the times in an error's `next`, or for the ones found now for the same request. */
  async function nextTimes(part, next, place, words) {
    if (typeof part.opts.onNext !== "function") return;
    let slots = Array.isArray(next) ? next.slice(0, NEXT_SHOWN) : [];
    // A refusal that brings times says so itself: "Here are the next three."
    const isSaid = slots.length > 0;
    if (!slots.length && part.opts.query) {
      const found = await look(part, function () { return part.core.next(Object.assign({ count: 3 }, part.opts.query)); });
      slots = (found && found.ok && found.slots) || [];
    }
    if (part.closed || !slots.length) return;
    const list = make("ul", { class: cls(part, "next"), "aria-label": isSaid ? words : null }, slots.map(function (slot) {
      return make("li", {}, button(part, whenText(part, slot.start), function () { part.opts.onNext(slot); }));
    }));
    place.replaceChildren();
    add(place, [isSaid ? null : make("p", { text: words }), list]);
  }

  /* Why something was refused, and the way on. For what a *.start answered.
     opts: onNext(slot), onRestart(), query (to look for the next free times when the error brings none). */
  function problem(core, el, error, options) {
    const part = begin("problem", core, el, options);
    const line = errorLine(part);
    const ways = make("div", {});
    const restart = typeof part.opts.onRestart === "function" ? button(part, say(part, "restart"), function () { part.opts.onRestart(); }) : null;
    clearBody(part, [line, ways, restart ? buttons(part, restart) : null]);
    showProblem(line, problemWords(part, error));
    // `next` after a lost time, `slots` when someone asked to wait for days on which something is free.
    const free = (error || {}).next || (error || {}).slots;
    if ((error || {}).code === "slot_taken" || free) nextTimes(part, free, ways, say(part, "next"));
    if (part.opts.focus !== false) focusOn(line);
    return handle(part);
  }

  /* ---------- pay ----------

     opts: what       "booking" | "order" | "gift" | "pack" | "plan" | "code" | "link" | "card": gives the button its words
           heading    false leaves the title out, for a place that has a heading of its own
           onNext     (slot) => ...  the time was lost and the customer picked one of the next free ones
           onRestart  () => ...      the payment can not be tried again. Take the customer back to the form
           query      { lines, partySize, resourceId } to look for the next free times with
           quote      the quote the *.start answered. Its prices and discounts then stand above what is charged now
           token      the token the *.start answered. After a bank's own page core.pay.resume() gives it back, in
                      `kept`: { what, token }, for the link to the booking, the order or what was bought
     promise: the answer of core.pay.confirm() once the money is taken, held or on its way, or the card saved. When it
     can not be finished any more: { ok: false, error }, and the part itself shows why and what to do. null when it was
     closed first. A decline is not an answer: the customer tries again.
     Told to opts.on: "booked", "ordered", "bought" or "paid", and "declined", "lost". */

  const PAID_AS = { booking: "booked", order: "ordered", gift: "bought", pack: "bought", plan: "bought", code: "bought", card: "card" };

  function pay(core, el, payment, options) {
    const part = begin("pay", core, el, options);
    let settle = null;
    const promise = new Promise(function (resolve) { settle = resolve; });
    let isMounted = false;
    part.ended = function () {
      if (isMounted) core.pay.unmount();
      if (part.opts.within) footLine(part, true);
      settle(null);
    };
    // Nothing to pay and no card to keep: the core has confirmed it already.
    if (!payment) {
      settle({ ok: true, status: "none" });
      return handle(part, { promise: promise });
    }
    const what = part.opts.what || "";
    const amount = payment.mode === "hold" ? payment.holdCents : payment.amountCents;

    const step = make("div", { class: cls(part, "step") });
    const line = errorLine(part);
    const ways = make("div", {});
    const go = button(part, buttonWords(), confirm, "main");
    const restart = button(part, say(part, "restart"), function () { part.opts.onRestart(); }, "quiet");
    const again = button(part, say(part, "again"), function () { mount(true); }, "quiet");
    const row = buttons(part, [go, again, restart]);
    let ahead = [];
    let prices = null;
    again.hidden = true;
    restart.hidden = true;
    draw();
    mount(false);
    return handle(part, { promise: promise });

    function buttonWords() {
      const wanted = payment.mode + "_" + what;
      return say(part, WORDS.pay[wanted] ? wanted : payment.mode, { amount: cash(part, amount) });
    }

    function draw() {
      const titles = { setup: "title_setup", hold: "title_hold" };
      const minutes = (core.shop.booking || {}).holdMinutes;
      const words = say(part, titles[payment.mode] || "title");
      const isSetup = payment.mode === "setup";
      const sentences = Object.assign({}, payment.sentences);
      // Before the card is saved nothing says that it is. The shop's own sentence goes first.
      if (isSetup && !sentences.now) sentences.now = say(part, "setup_now");
      ahead = [
        pairs(part, "summary", summaryRows(part, notSaidYet(part, payment, sentences))),
        what === "booking" && minutes ? paragraph(part, "kept", say(part, "kept", { minutes: minutes })) : null,
        terms(part, sentences)
      ];
      prices = part.opts.quote ? pairs(part, "money", quoteRows(part, part.opts.quote)) : null;
      clearBody(part, [part.opts.heading === false ? null : title(part, words), prices, ahead[0], ahead[1], step, ahead[2], line, ways, row]);
      if (part.opts.heading === false) part.root.setAttribute("aria-label", words);
      if (!part.opts.within || what === "link") add(part.foot, sampleLines(core, ["policy"]));
      if (part.opts.focus !== false) focusOn(top());
    }

    function top() {
      return part.titleNode || part.root;
    }

    /* What is said about money that is still to be taken goes once it is taken, or can not be any more. */
    function clearAhead() {
      ahead.forEach(function (node) { if (node) node.remove(); });
    }

    async function mount(byHand) {
      go.setAttribute("aria-disabled", "true");
      again.hidden = true;
      showProblem(line, "");
      note(part, say(part, "loading"));
      part.root.classList.add("is-busy");
      isMounted = true;
      const answer = await look(part, function () { return core.pay.mount(step, payment, { appearance: part.opts.appearance, fonts: part.opts.fonts, text: part.opts.text, summary: false, legend: false, keep: { what: what || null, token: part.opts.token || null } }); });
      if (!answer) return;
      loaded(part);
      note(part, "");
      // The core's step has a note that says it is a preview, in its words or in the site's. One is enough.
      if (core.mode === "demo" && !step.querySelector(".c-paystep__note") && !step.textContent.includes(PREVIEW_LINE)) step.append(previewLine(core));
      if (part.opts.within) footLine(part, false);
      if (answer.ok) go.removeAttribute("aria-disabled");
      else {
        showProblem(line, problemWords(part, answer.error));
        again.hidden = false;
      }
      if (byHand) focusOn(answer.ok ? go : again);
    }

    async function confirm(node) {
      if (node.getAttribute("aria-disabled") === "true") return;
      showProblem(line, "");
      ways.replaceChildren();
      const answer = await press(part, node, function () { return core.pay.confirm(); });
      if (!answer) return;
      if (answer.ok && (GOOD.includes(answer.status) || answer.status === "processing")) return finished(answer);
      const code = (answer.error || {}).code;
      const isFinal = (answer.error || {}).final === true || OVER.includes(answer.status) || OVER_CODES.includes(code);
      if (isFinal) return lost(answer);
      showProblem(line, refusalWords(answer));
      intoView(line, row);
      tell(part, "declined", { what: what, status: answer.status || null, code: code || null });
    }

    function refusalWords(answer) {
      if (answer.error) return problemWords(part, answer.error);
      return readable((answer.failure || {}).message) || readable(answer.message) || say(part, "declined");
    }

    function finished(answer) {
      const waiting = answer.status === "processing";
      const words = { pay: "paid", hold: "held", setup: "saved" };
      row.remove();
      clearAhead();
      part.root.classList.add("is-done");
      note(part, waiting ? readable(answer.message) || say(part, "processing") : say(part, words[payment.mode] || "paid", { amount: cash(part, amount) }));
      focusOn(top());
      tell(part, PAID_AS[what] || "paid", { what: what, answer: answer });
      settle(answer);
    }

    /* It can not be finished any more: the time went to someone else, the time to pay ran out, or the card failed too
       often. One sentence says so, one button goes on, and nothing is left about a payment that will not be made. */
    function lost(answer) {
      const error = answer.error || { code: answer.status === "undone" ? "slot_taken" : "payment_failed", message: refusalWords(answer), field: null };
      if (isMounted) core.pay.unmount();
      isMounted = false;
      step.replaceChildren();
      clearAhead();
      if (prices) prices.remove();
      footLine(part, true);
      go.remove();
      again.hidden = true;
      restart.hidden = typeof part.opts.onRestart !== "function";
      showProblem(line, refusalWords(answer));
      // Other times only when it was the time that went. Someone who was too slow with the card may still have this one.
      if (what === "booking" && (answer.next || error.next || error.code === "slot_taken")) nextTimes(part, answer.next || error.next, ways, say(part, "lost_next"));
      focusOn(line);
      tell(part, "lost", { what: what, error: error });
      settle({ ok: false, status: answer.status || null, error: error });
    }
  }

  // What the core calls the rows that say when the card is charged. Any other row names a thing, and stays.
  const CHARGE_ROW = /charged now$|^Held on your card|^Due at the visit$|^Charged to your card before/i;

  /* The rows whose amount the terms do not say already: one sum is on the page once. Only a row goes, never a sentence. */
  function notSaidYet(part, payment, sentences) {
    const said = [sentences.now, sentences.later].filter(Boolean);
    return (payment.summary || []).filter(function (row) {
      if (payment.mode === "setup" && !row.cents) return false; // "Card saved" is not true yet
      if (!CHARGE_ROW.test(row.label)) return true;
      const amount = cash(part, row.cents);
      const at = said.findIndex(function (sentence) {
        return sentence.split(amount).slice(1).some(function (rest) { return !/^[.,]?\d/.test(rest); }); // "$2" is not in "$20"
      });
      if (at >= 0) said.splice(at, 1);
      return at < 0;
    });
  }

  /* The terms, right above the button that agrees to them. No sentence is ever left out. */
  function terms(part, sentences) {
    const given = sentences || {};
    const list = ["now", "later", "cancel"].map(function (name) { return given[name]; }).filter(Boolean);
    if (!list.length) return null;
    return make("div", { class: cls(part, "terms") }, list.map(function (sentence) { return make("p", { text: sentence }); }));
  }

  /* ---------- times ----------

     query: { lines, resourceId, partySize, postal, zone, moving }
     opts:  onPick   (slot, date) => ...  may return a promise: the button shows that it is working until it is done
            onWait   (date, until) => ...  gives a full day a button "Tell me if something opens on this day"
            waitUntil  true: the customer may also say "any day from this one to that one". `until` is that last day, or
                     null for only this one. Hand both to core.wait.join. Leave it out when onWait looks at the date alone
            without  a start (ms) that is left out: the time a visit that is being moved has now
            date     the day to open on   heading: false leaves the title out
            short    true: "Tue", "Jan 5" on the days instead of "Tuesday", "January 5". It is still read out in full
            split    true: the times stand under Morning, Afternoon and Evening. Without it they are one run
     Gives back refresh(), for when a time was lost.
     Told to opts.on: "day", "slot". */

  function times(core, el, query, options) {
    const part = begin("times", core, el, options);
    const today = core.time.today();
    const last = addDays(core, today, (core.shop.booking || {}).horizonDays || 30);
    const service = serviceOf(core, ((query.lines || [])[0] || {}).id) || {};
    const isWholeDay = takesWholeDay(service);
    let from = today;
    let turn = 0;          // only the newest answer counts
    let chosenDate = null;
    const known = new Map(); // every day that was on the page

    const line = errorLine(part);
    const list = make("ol", { class: cls(part, "days") });
    const earlier = button(part, say(part, "earlier"), function () { page(-1); }, "quiet");
    const later = button(part, say(part, "later"), function () { page(1); }, "quiet");
    earlier.classList.add(cls(part, "earlier"));
    later.classList.add(cls(part, "later"));
    const chosen = make("div", { class: cls(part, "chosen") });
    [earlier, later].forEach(function (node) { node.hidden = true; }); // until there are days
    // A page that loads calendar.js gets a month to open, with every day that can be booked. The others get two weeks at a time.
    const cal = window.CoreCalendar && part.opts.calendar !== false ? window.CoreCalendar({ core: core, last: last, onPick: function (date) { showDay(date); } }) : null;
    const shown = cal ? (core.shop.booking || {}).horizonDays + 1 || 31 : DAYS_SHOWN;
    clearBody(part, [part.opts.heading === false ? null : title(part, say(part, "title")), line, cal ? cal.node : list, cal ? null : buttons(part, [earlier, later]), chosen]);
    if (cal) part.root.classList.add("has-calendar");
    if (part.opts.heading === false) part.root.setAttribute("aria-label", say(part, "title"));
    add(part.foot, sampleLines(core, ["hours", "booking"]));
    if (part.opts.focus && part.titleNode) focusOn(part.titleNode);
    showPage(part.opts.date || null, true);
    return handle(part, { refresh: function () { return showPage(chosenDate, false); } });

    function page(way) {
      from = addDays(core, from, way * shown);
      if (from < today) from = today;
      showPage(null, false, way < 0 ? earlier : later);
    }

    /* `moving` is the one thing in the query that a shop's server may be too old to know. The times it can give without
       it are still right, there are only fewer of them. */
    async function lookUp(task, more) {
      const answer = await look(part, function () { return task(Object.assign({}, query, more)); });
      if (!answer || answer.ok || !query.moving || answer.error.code !== "bad_request") return answer;
      query = Object.assign({}, query, { moving: undefined });
      return lookUp(task, more);
    }

    /* One page of days. Opening the part goes on to the first page with something free. */
    async function showPage(wanted, seek, pressed) {
      turn += 1;
      const mine = turn;
      if (wanted && wanted > addDays(core, from, shown - 1)) from = wanted;
      part.root.classList.add("is-busy");
      note(part, say(part, "loading"));
      let answer = null;
      for (;;) {
        answer = await lookUp(core.days, { from: from, count: shown });
        if (!answer || mine !== turn) return;
        const isLast = addDays(core, from, shown) > last;
        if (!seek || !answer.ok || isLast || daysIn(answer).some(function (day) { return day.open; })) break;
        from = addDays(core, from, shown);
      }
      loaded(part);
      note(part, "");
      if (!answer.ok) return showRefusal(answer.error);
      drawDays(daysIn(answer), wanted);
      if (pressed && pressed.hidden) focusOn(list.querySelector("button:not([disabled])") || part.titleNode);
    }

    function daysIn(answer) {
      return (Array.isArray(answer.days) ? answer.days : []).filter(function (day) { return day.date <= last; });
    }

    function showRefusal(error) {
      list.replaceChildren();
      earlier.hidden = true;
      later.hidden = true;
      chosen.replaceChildren();
      showProblem(line, problemWords(part, error));
      add(chosen, buttons(part, button(part, say(part, "again"), function () { showPage(chosenDate, false); })));
    }

    function drawDays(days, wanted) {
      showProblem(line, "");
      list.replaceChildren();
      const open = days.filter(function (day) { return day.open; });
      days.forEach(function (day) { known.set(day.date, day); });
      if (cal) cal.set(days.map(function (day) {
        return { date: day.date, open: day.open, pick: canOpen(day), why: say(part, day.reason === "full" ? "full" : day.reason === "closed" ? "closed" : "off") };
      }));
      else add(list, days.map(dayItem));
      earlier.hidden = from <= today;
      later.hidden = addDays(core, from, shown) > last;
      const start = days.find(function (day) { return day.date === wanted; }) || open[0];
      if (start) return showDay(start.date);
      chosenDate = null;
      chosen.replaceChildren();
      chosen.removeAttribute("aria-labelledby");
      chosen.removeAttribute("role");
      const told = days.map(function (day) { return readable(day.message); }).filter(Boolean);
      const words = later.hidden && from <= today ? say(part, "none_ahead") : say(part, "none", { from: dateText(core, from), to: dateText(core, days.length ? days[days.length - 1].date : from) });
      add(chosen, paragraph(part, "none", words));
      // Every day that is open is too short for it: then the first one's sentence is the answer, and not that it is busy.
      const isShort = told.length > 0 && days.every(function (day) { return readable(day.message) || ["closed", "too_soon", "too_far"].includes(day.reason); });
      if (isShort) add(chosen, paragraph(part, "none", told[0]));
      part.status.textContent = isShort ? words + " " + told[0] : words;
      const full = days.find(function (day) { return day.reason === "full"; });
      if (full && part.opts.waitUntil === true) add(chosen, waitBox(full.date));
    }

    /* The last days one can wait for. Never past a day that has something free: that one can be booked now, and the
       core refuses to put anyone on the list for it. */
    function waitEnds(date) {
      const ends = [];
      for (let count = 1; count < WAIT_DAYS; count += 1) {
        const day = addDays(core, date, count);
        const seen = known.get(day) || {};
        if (day > last || seen.open) break;
        if (seen.reason !== "closed") ends.push(day);
      }
      return ends;
    }

    /* The way onto the waiting list: for this day or, when the site can take it, for any day up to a later one. */
    function waitBox(date) {
      if (typeof part.opts.onWait !== "function") return null;
      const ends = part.opts.waitUntil === true ? waitEnds(date) : [];
      if (!ends.length) return buttons(part, button(part, say(part, "wait"), function () { part.opts.onWait(date, null); }, "quiet"));
      const select = make("select", { id: uid("wait"), class: cls(part, "input") }, [make("option", { value: "", text: say(part, "wait_one", { day: dateText(core, date) }) })].concat(ends.map(function (day) {
        return make("option", { value: day, text: say(part, "wait_until", { from: dateText(core, date), to: dateText(core, day) }) });
      })));
      return make("div", { class: cls(part, "wait") }, [
        make("label", { for: select.id, text: say(part, "wait_when") }), " ", select,
        buttons(part, button(part, say(part, "wait_days"), function () { part.opts.onWait(date, select.value || null); }, "quiet"))
      ]);
    }

    // A full day can still be opened when the site offers its waiting list.
    // And one that comes with a sentence of the shop's: it says what to do instead.
    function canOpen(day) { return day.open || (day.reason === "full" && typeof part.opts.onWait === "function") || !!readable(day.message); }

    function dayItem(day) {
      const ms = noon(core, day.date);
      const words = { day: dayText(core, ms), left: day.left };
      const counts = typeof day.left === "number" && day.left > 0;
      const left = day.open ? (counts ? say(part, "free", words) : "") : say(part, day.reason === "full" ? "full" : day.reason === "closed" ? "closed" : "off");
      const isShort = part.opts.short === true;
      const name = format(core, isShort ? "shortName" : "name").format(ms);
      const number = format(core, isShort ? "shortNumber" : "number").format(ms);
      const node = make("button", {
        type: "button", class: cls(part, "day") + (day.open ? "" : " is-off"), "data-date": day.date, disabled: !canOpen(day), "aria-pressed": "false",
        // What is on the button comes first, so that someone who speaks to their computer can say what they see.
        "aria-label": isShort ? [name + " " + number + (left ? " " + left : ""), words.day].join(", ") : null,
        click: function () { showDay(day.date); }
      }, [
        make("span", { class: cls(part, "day-name"), text: name }), " ", make("span", { class: cls(part, "day-date"), text: number }), " ",
        make("span", { class: cls(part, "day-left"), text: left })
      ]);
      return make("li", {}, node);
    }

    async function showDay(date) {
      turn += 1;
      const mine = turn;
      chosenDate = date;
      if (cal) cal.choose(date);
      list.querySelectorAll("button").forEach(function (node) {
        const isIt = node.getAttribute("data-date") === date;
        node.classList.toggle("is-chosen", isIt);
        node.setAttribute("aria-pressed", String(isIt));
      });
      chosen.classList.add("is-busy");
      const answer = await lookUp(core.slots, { date: date });
      if (!answer || mine !== turn) return;
      chosen.classList.remove("is-busy");
      tell(part, "day", { date: date });
      drawSlots(date, answer);
    }

    function drawSlots(date, answer) {
      chosen.replaceChildren();
      const head = heading(part, 1, dateText(core, date), "part-title");
      chosen.setAttribute("aria-labelledby", head.id);
      chosen.setAttribute("role", "group");
      add(chosen, head);
      const given = answer.ok ? answer.slots || [] : [];
      const slots = given.filter(function (slot) { return slot.start !== part.opts.without; });
      if (!slots.length) {
        const words = given.length ? say(part, "none_other", { day: dateText(core, date) }) : answer.ok ? whyNone(answer, dateText(core, date)) : problemWords(part, answer.error);
        add(chosen, make("p", { class: cls(part, "none"), text: words }));
        // Only a day that is full can open again.
        if (answer.ok && (!answer.reason || answer.reason === "full")) add(chosen, waitBox(date));
        part.status.textContent = words;
        return;
      }
      // What it costs is said where one start costs something else than another.
      const isPriced = slots.some(function (slot) { return typeof slot.priceCents === "number" && slot.priceCents !== service.priceCents; });
      partsOfDay(date, slots).forEach(function (group) {
        const box = make("div", { class: cls(part, "part") });
        const items = make("ul", { class: cls(part, "slots") }, group.slots.map(function (slot) { return make("li", {}, slotButton(slot, date, isPriced)); }));
        if (group.name) {
          const name = heading(part, 2, say(part, group.name), "part-name");
          items.setAttribute("aria-labelledby", name.id);
          add(box, name);
        }
        add(chosen, add(box, items));
      });
      const words = { count: slots.length, day: dateText(core, date) };
      part.status.textContent = say(part, slots.length === 1 ? "found_one" : "found", words);
    }

    /* Why a day has nothing: the site's words for it, the shop's own sentence, or ours. */
    function whyNone(answer, day) {
      const key = "reason_" + (answer.reason || "full");
      const own = (part.opts.text || {})[key];
      return own ? fill(own, { day: day }) : readable(answer.message) || sayState(part, key, { day: day }) || say(part, "reason_other", { day: day });
    }

    /* One run of times, from the first to the last. With `split: true` a site gets them under Morning, Afternoon and Evening;
       whole days have neither. */
    function partsOfDay(date, slots) {
      if (!part.opts.split || isWholeDay || service.mode === "days") return [{ name: null, slots: slots }];
      const groups = [];
      slots.forEach(function (slot) {
        const at = core.time.parts(slot.start);
        const name = at.date !== date ? "night" : at.minutes < 12 * 60 ? "morning" : at.minutes < 17 * 60 ? "afternoon" : "evening";
        const group = groups.find(function (entry) { return entry.name === name; });
        if (group) group.slots.push(slot);
        else groups.push({ name: name, slots: [slot] });
      });
      return groups;
    }

    function slotButton(slot, date, isPriced) {
      const words = isWholeDay ? say(part, "take_day", { day: dateText(core, date) }) : tied(slot.label) || clock(core, slot.start);
      const shows = (service.mode === "session" || service.mode === "day") && typeof slot.left === "number";
      // "Quiet", "Family": which kind of session it is.
      const kind = slot.kind || slot.name;
      const price = isPriced && typeof slot.priceCents === "number" ? cash(part, slot.priceCents) : null;
      const node = make("button", { type: "button", class: cls(part, "slot"), "data-start": slot.start, "aria-pressed": "false" }, [
        make("span", { class: cls(part, "slot-time"), text: words }),
        kind ? " " : null, kind ? make("span", { class: cls(part, "slot-name"), text: kind }) : null,
        price ? " " : null, price ? make("span", { class: cls(part, "slot-price"), text: price }) : null,
        shows ? " " : null, shows ? make("span", { class: cls(part, "slot-left"), text: say(part, "left", { left: slot.left }) }) : null
      ]);
      node.addEventListener("click", function () { choose(node, slot, date); });
      return node;
    }

    async function choose(node, slot, date) {
      if (part.busy) return;
      chosen.querySelectorAll("button[data-start]").forEach(function (other) {
        other.classList.toggle("is-chosen", other === node);
        other.setAttribute("aria-pressed", String(other === node));
      });
      const picked = { start: slot.start, resourceId: slot.resourceId };
      tell(part, "slot", { slot: slot, date: date });
      if (typeof part.opts.onPick !== "function") return;
      const waiting = part.opts.onPick(Object.assign({}, slot, picked), date);
      if (waiting && typeof waiting.then === "function") await press(part, node, function () { return waiting; });
    }
  }

  function addDays(core, date, count) {
    return core.time.parts(core.time.toMs(date, 12 * 60) + count * 24 * HOUR).date;
  }

  /* ---------- fields ----------

     list: questions as in shop.js, { id, label, type, required, choices }, with three more types for contact details:
     "email", "phone" and "name". An entry may also have `autocomplete`, `hint` and `value`.
     opts: map(field, box) -> read()   the site's own drawing for a "map" question: field.parts, field.marks. read() gives
                                       { <part id>: <mark id> }. Without it there is a small list for each part
           sign: true                  asks for the full name as a signature
     Gives back read() -> { id: value } without the empty ones, check() -> true when complete, else the first problem is shown
     and the keyboard is on it, showError(error) -> true when the error of an operation belongs to one of the fields,
     and signedName(). */

  const INPUTS = {
    text: { type: "text" }, name: { type: "text", autocomplete: "name" }, email: { type: "email", autocomplete: "email" },
    phone: { type: "tel", autocomplete: "tel" }, number: { type: "text", inputmode: "decimal" }
  };
  const MOST_BUTTONS = 6; // more choices than this become a drop-down list
  const MOST_COUNTS = 60; // and more numbers than this a field to type in

  function fields(core, el, list, options) {
    const part = begin("fields", core, el, options);
    const all = (list || []).map(function (field) { return drawField(part, field); });
    const sign = part.opts.sign ? drawField(part, { id: "signedName", label: say(part, "sign"), type: "name", required: true, autocomplete: "name" }) : null;
    if (sign) all.push(sign);
    clearBody(part, all.map(function (entry) { return entry.box; }));

    function read() {
      const out = {};
      all.forEach(function (entry) {
        if (entry === sign) return;
        const value = entry.read();
        if (value !== "" && value !== null && value !== undefined) out[entry.field.id] = value;
      });
      return out;
    }

    function check() {
      const wrong = all.map(function (entry) {
        const words = whatIsWrong(part, entry);
        entry.complain(words);
        return words ? entry : null;
      }).filter(Boolean);
      if (wrong.length) wrong[0].focus();
      return !wrong.length;
    }

    /* "client.email", "answers.plate" and "email" all belong to the field with that last name. */
    function showError(error) {
      const name = String((error || {}).field || "").split(".").pop();
      const entry = name ? all.find(function (one) { return one.field.id === name; }) : null;
      if (!entry) return false;
      entry.complain(problemWords(part, error));
      entry.focus();
      return true;
    }

    return handle(part, { read: read, check: check, showError: showError, signedName: function () { return sign ? sign.read() : null; } });
  }

  function whatIsWrong(part, entry) {
    const field = entry.field;
    const value = entry.read();
    const isEmpty = value === "" || value === null || value === undefined || value === false;
    if (isEmpty) {
      if (!field.required) return "";
      return say(part, field.type === "check" ? "missing_check" : field.type === "choice" ? "missing_choice" : "missing");
    }
    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return say(part, "email");
    if (field.type === "number" && !Number.isFinite(value)) return say(part, "number");
    return "";
  }

  function choicesOf(field) {
    return (field.choices || []).map(function (choice) {
      return typeof choice === "object" && choice ? { value: String(choice.id), label: choice.name || choice.label || String(choice.id) } : { value: String(choice), label: String(choice) };
    });
  }

  function drawField(part, field) {
    const id = uid("field");
    const words = field.required ? field.label : say(part, "optional", { label: field.label });
    const line = make("p", { class: cls(part, "error"), id: id + "-error", role: "alert", hidden: true });
    const hint = field.hint ? make("p", { class: cls(part, "hint"), id: id + "-hint", text: field.hint }) : null;
    const about = hint ? hint.id : null;
    const entry = { field: field, box: null, read: null, focus: null, complain: null };
    const common = { id: id, name: field.id, "aria-describedby": about, required: !!field.required };

    if (field.type === "check") drawCheck();
    else if (field.type === "choice") drawChoice();
    else if (field.type === "map") drawMap();
    else drawInput();
    // A complaint goes away as soon as it is put right. A new one only comes when the form is sent.
    const recheck = function () { if (entry.box.classList.contains("is-error")) entry.complain(whatIsWrong(part, entry)); };
    entry.box.addEventListener("input", recheck);
    entry.box.addEventListener("change", recheck);

    return entry;

    function controls() {
      return Array.from(entry.box.querySelectorAll("input, select, textarea"));
    }

    function finish(box, read) {
      entry.box = box;
      entry.read = read;
      entry.focus = function () { focusOn(controls()[0] || box); };
      entry.complain = function (text) {
        showProblem(line, text);
        box.classList.toggle("is-error", !!text);
        controls().forEach(function (control) {
          if (text) control.setAttribute("aria-invalid", "true");
          else control.removeAttribute("aria-invalid");
          const ids = [about, text ? line.id : null].filter(Boolean).join(" ");
          if (ids) control.setAttribute("aria-describedby", ids);
          else control.removeAttribute("aria-describedby");
        });
      };
    }

    function drawInput() {
      const isLong = field.type === "long";
      const attrs = Object.assign({}, common, { class: cls(part, "input"), value: field.value === undefined || field.value === null ? "" : field.value });
      const kind = INPUTS[field.type] || INPUTS.text;
      if (!isLong) Object.assign(attrs, { type: kind.type, inputmode: kind.inputmode, autocomplete: field.autocomplete || kind.autocomplete || "off" });
      else attrs.rows = 3;
      const input = make(isLong ? "textarea" : "input", attrs);
      finish(make("div", { class: cls(part, "field") }, [make("label", { class: cls(part, "label"), for: id, text: words }), hint, input, line]), function () {
        const text = input.value.trim();
        if (field.type !== "number" || text === "") return text;
        return Number(text.replace(",", "."));
      });
    }

    function drawCheck() {
      const input = make("input", Object.assign({}, common, { type: "checkbox", class: cls(part, "input") }));
      input.checked = field.value === true;
      // "(optional)" says nothing next to a box that can simply stay empty.
      const label = make("label", { class: cls(part, "choice") }, [input, " ", make("span", { text: field.label })]);
      finish(make("div", { class: cls(part, "field") }, [label, hint, line]), function () { return input.checked; });
    }

    function drawChoice() {
      const choices = choicesOf(field);
      if (choices.length > MOST_BUTTONS) {
        const select = make("select", Object.assign({}, common, { class: cls(part, "input") }), [make("option", { value: "", text: say(part, "pick") })].concat(choices.map(function (choice) {
          return make("option", { value: choice.value, text: choice.label });
        })));
        select.value = field.value || "";
        finish(make("div", { class: cls(part, "field") }, [make("label", { class: cls(part, "label"), for: id, text: words }), hint, select, line]), function () { return select.value; });
        return;
      }
      const group = uid("group");
      const box = make("fieldset", { class: cls(part, "field") + " " + cls(part, "choices") }, [make("legend", { class: cls(part, "label"), text: words }), hint].concat(choices.map(function (choice) {
        const input = make("input", { type: "radio", name: group, value: choice.value, required: !!field.required });
        input.checked = field.value === choice.value;
        return make("label", { class: cls(part, "choice") }, [input, " ", make("span", { text: choice.label })]);
      }), line));
      finish(box, function () {
        const on = box.querySelector("input:checked");
        return on ? on.value : "";
      });
    }

    /* A map: one mark for each part of a body or a car. A site can draw it (opts.map). Without that it is a list of parts. */
    function drawMap() {
      const place = make("div", {});
      const box = make("fieldset", { class: cls(part, "field") }, [make("legend", { class: cls(part, "label"), text: words }), hint, place, line]);
      if (typeof part.opts.map === "function") {
        const read = part.opts.map(field, place);
        return finish(box, typeof read === "function" ? read : function () { return ""; });
      }
      const known = field.value || {};
      const selects = (field.parts || []).map(function (spot) {
        const select = make("select", { id: uid("spot"), name: field.id + "-" + spot.id, class: cls(part, "input") }, [make("option", { value: "", text: say(part, "no_mark") })].concat((field.marks || []).map(function (mark) {
          return make("option", { value: mark.id, text: mark.name });
        })));
        select.value = known[spot.id] || "";
        add(place, make("div", { class: cls(part, "spot") }, [make("label", { for: select.id, text: spot.name }), select]));
        return { id: spot.id, select: select };
      });
      finish(box, function () {
        const marked = selects.filter(function (one) { return one.select.value; });
        const out = {};
        marked.forEach(function (one) { out[one.id] = one.select.value; });
        return marked.length ? out : "";
      });
    }
  }

  /* ---------- manage ----------

     opts: token    the manage token. Without it the link the page was opened with is read (#m=)
           calendar false leaves "Add to calendar" out, for a shop that has not said how long its visits take. A function
                    (booking) => ({ title, note }) gives the entry words of the site's own
     Told to opts.on: "loaded", "moved", "changed", "cancelled", "card", "form". detail.booking is the booking as it is now.
     Also "picture" and "picture_removed", from the pictures in it. */

  function manage(core, el, options) {
    const part = begin("manage", core, el, options);
    const token = part.opts.token || core.token("m");
    let now = null; // the last answer of manage.get
    let shown = null; // the pictures part, when the shop asks for pictures
    drawFoot(part);
    part.reload = function () { return load(part.opts.focus ? "title" : null); };
    if (token) part.reload();
    else drawNoLink(part, null);
    return handle(part, { refresh: function () { return token ? load(null) : null; } });

    async function load(focus, words) {
      if (!now) loading(part);
      const answer = await look(part, function () { return core.manage.get(token); });
      if (!answer) return;
      if (!answer.ok) return drawNoLink(part, answer.error);
      loaded(part);
      now = answer;
      draw(focus);
      if (words) note(part, words);
      tell(part, "loaded", { booking: now.booking });
    }

    function isPast() {
      const booking = now.booking;
      return booking.status === "done" || (["confirmed", "arrived"].includes(booking.status) && booking.end <= core.time.now());
    }

    function stateOf() {
      return isPast() ? "past" : now.booking.status;
    }

    function draw(focus) {
      const booking = now.booking;
      const state = stateOf();
      const isComing = state === "confirmed" || state === "arrived";
      part.root.setAttribute("data-status", state);
      const words = sayState(part, "status_" + state);
      const sentences = ((booking.quote || {}).policy || {}).sentences || {};
      clearBody(part, [
        title(part, say(part, WORDS.manage["title_" + state] ? "title_" + state : "title")),
        whenLine(part, booking),
        paragraph(part, "state", words),
        linesList(part, booking.lines),
        bookingFacts(part, booking),
        pairs(part, "money", bookingMoney(part, booking, isComing)),
        isComing && sentences.cancel ? make("div", { class: cls(part, "terms") }, make("p", { text: sentences.cancel })) : null,
        isComing ? formsBox() : null,
        picturesBox(),
        actionsBox(isComing)
      ]);
      drawFoot(part, isComing ? ["hours", "policy"] : []);
      if (focus) focusOn(part.titleNode);
    }

    function picturesBox() {
      if (shown) {
        shown.destroy();
        part.kids.delete(shown);
      }
      shown = null;
      if (!Array.isArray(now.pictures)) return null;
      const place = make("div", { class: cls(part, "pictures") });
      shown = nest(part, pictures(core, place, token, innerOpts(part, "pictures", { known: now })));
      return place;
    }

    /* ---- what can be done with it ---- */

    function actionsBox(isComing) {
      const can = now.can || {};
      const row = [
        can.move ? button(part, say(part, "move"), openMove) : null,
        can.change && countsOf(now.booking).length ? button(part, say(part, now.booking.mode === "table" ? "change_party" : "change"), openChange, "quiet") : null,
        can.card ? button(part, say(part, "card"), openCard, "quiet") : null,
        can.cancel ? button(part, say(part, "cancel"), openCancel, "quiet") : null,
        isComing ? calendarLink(part, now.booking) : null,
        isComing ? directionsLink(part, now.booking) : null
      ].filter(Boolean);
      const isStuck = stateOf() === "confirmed" && !can.move && !can.cancel; // someone who is there already asks at the desk
      const ask = isStuck ? [paragraph(part, "state", say(part, "closed_online"))].concat(contactLinks(part)) : [];
      if (!row.length && !ask.length) return null;
      return make("div", { class: cls(part, "actions") }, ask.concat(row.length ? buttons(part, row) : []));
    }

    /* The money first, worked out again at this moment, and only then the question. */
    async function openCancel(opener) {
      const fresh = await press(part, opener, function () { return core.manage.get(token); });
      if (!fresh) return;
      if (!fresh.ok) return drawNoLink(part, fresh.error);
      now = Object.assign({}, now, fresh);
      if (!(fresh.can || {}).cancel) return draw("title");
      const panel = openPanel(part, opener, say(part, "cancel_title"));
      askFirst(part, panel, {
        ask: (fresh.cancelOutcome || {}).sentence, yes: say(part, "cancel_yes"), no: say(part, "cancel_no")
      }, function () { return core.manage.cancel(token); }, async function (answer) {
        const outcome = answer.outcome || {};
        tell(part, "cancelled", { booking: answer.booking, outcome: outcome });
        await load("title", [say(part, "cancelled"), outcome.sentence].filter(Boolean).join(" "));
      });
    }

    function openMove(opener) {
      const panel = openPanel(part, opener, say(part, "move_title"));
      const place = make("div", {});
      const line = errorLine(part);
      const question = make("div", { class: cls(part, "outcome-box") });
      add(panel.box, [place, question, line, buttons(part, button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet"))]);
      const booking = now.booking;
      const staff = (core.shop.resources || []).find(function (one) { return one.id === booking.resourceId && one.kind === "staff"; });
      // Its own time does not stand in the way: with the token it can also move by half an hour.
      const query = { lines: asRequest(booking.lines), moving: token };
      // The same person, when it is about a person. Any table, van or bay will do.
      if (staff) query.resourceId = staff.id;
      if ((serviceOf(core, (booking.lines[0] || {}).id) || {}).mode === "table") query.partySize = booking.partySize;
      if (booking.address && booking.address.postal) query.postal = booking.address.postal;
      const picker = inPanel(part, panel, times(core, place, query, innerOpts(part, "times", { heading: false, date: core.time.parts(booking.start).date, without: booking.start, level: level(part, 1), onPick: confirmMove })));

      function confirmMove(slot) {
        showProblem(line, "");
        question.replaceChildren();
        const ask = make("p", { class: cls(part, "outcome"), text: say(part, "move_ask", { from: startText(part, booking), to: startText(part, Object.assign({}, booking, { start: slot.start })) }) });
        const yes = button(part, say(part, "move_yes"), async function (node) {
          showProblem(line, "");
          const answer = await press(part, node, function () { return core.manage.move(token, { start: slot.start, resourceId: slot.resourceId }); });
          if (!answer) return;
          if (answer.ok) {
            tell(part, "moved", { booking: answer.booking });
            return load("title", say(part, "moved", { when: startText(part, answer.booking) }));
          }
          question.replaceChildren();
          showProblem(line, problemWords(part, answer.error));
          focusOn(line);
          picker.refresh();
        }, "main");
        const other = button(part, say(part, "move_other"), function () {
          question.replaceChildren();
          focusOn(place.querySelector("button.is-chosen[data-start]") || place.querySelector("button.is-chosen"));
        }, "quiet");
        add(question, [ask, buttons(part, [yes, other])]);
        focusOn(ask);
      }
    }

    /* ---- more or fewer of the same ---- */

    /* What there can be more or fewer of: the guests at a table, the places in a session, or things the shop sells by
       the number. A haircut is one haircut, unless the shop says otherwise. */
    function countsOf(booking) {
      const lines = booking.lines || [];
      if (booking.mode === "table") {
        const service = serviceOf(core, (lines[0] || {}).id);
        return service && service.partyMax > service.partyMin
          ? [{ id: "party", label: say(part, "change_guests"), now: booking.partySize, min: service.partyMin, max: service.partyMax, step: 1 }] : [];
      }
      return lines.map(function (line, at) {
        const service = serviceOf(core, line.id);
        const rule = (service || {}).qty;
        if (!rule || rule.max <= rule.min) return null;
        const isByNumber = ["session", "day"].includes(service.mode) || rule.label || rule.min !== 1 || rule.max !== 10 || rule.step > 1 || line.qty > 1;
        const label = rule.label && lines.length === 1 ? capital(rule.label) : say(part, "change_count", { name: line.name });
        return isByNumber ? { id: "line-" + at, line: at, label: label, now: line.qty || 1, min: rule.min, max: rule.max, step: rule.step || 1 } : null;
      }).filter(Boolean);
    }

    function countField(count) {
      const field = { id: count.id, label: count.label, required: true, value: String(count.now) };
      const steps = Math.floor((count.max - count.min) / count.step);
      if (steps >= MOST_COUNTS) return Object.assign(field, { type: "number" });
      const choices = Array.from({ length: steps + 1 }, function (none, at) { return String(count.min + at * count.step); });
      return Object.assign(field, { type: "choice", choices: choices });
    }

    /* The new total comes first. Nothing is saved before it has been on the page, for this very number. */
    function openChange(opener) {
      const booking = now.booking;
      const isTable = booking.mode === "table";
      const counts = countsOf(booking);
      const panel = openPanel(part, opener, say(part, isTable ? "change_title_party" : "change_title"));
      const place = make("div", {});
      const total = make("div", { class: cls(part, "outcome-box") });
      const sentence = make("p", { class: cls(part, "outcome"), role: "status" });
      const table = make("div", {});
      const line = errorLine(part);
      const save = make("button", { type: "submit", class: cls(part, "button") + " " + cls(part, "button--main"), text: say(part, "change_yes") });
      const form = make("form", { class: cls(part, "change"), novalidate: true, "aria-labelledby": panel.head.id }, [
        place, add(total, [sentence, table]), line, buttons(part, [save, button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet")])
      ]);
      add(panel.box, form);
      const asked = inPanel(part, panel, fields(core, place, counts.map(countField), innerOpts(part, "fields")));
      let seen = null;   // the numbers whose total is on the page
      let turn = 0;

      form.addEventListener("change", function () { showTotal(); });
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (part.busy || !asked.check()) return;
        const wanted = change();
        if (!wanted) return showProblem(line, say(part, "change_same"));
        if (seen !== JSON.stringify(wanted)) {
          await showTotal(); // typed and sent at once: the total first, and a second press saves it
          return;
        }
        showProblem(line, "");
        const answer = await press(part, save, function () { return core.manage.change(token, wanted); });
        if (!answer) return;
        if (!answer.ok) return showProblem(line, problemWords(part, answer.error));
        tell(part, "changed", { booking: answer.booking });
        const cents = (answer.quote || {}).totalCents;
        load("title", isAmount(cents) ? say(part, "changed_total", { amount: cash(part, cents) }) : say(part, "changed"));
      });

      /* What manage.change takes, or null when nothing is different. */
      function change() {
        const typed = asked.read();
        const isSame = counts.every(function (count) { return Number(typed[count.id]) === count.now; });
        if (isSame) return null;
        if (isTable) return { partySize: Number(typed.party) };
        const lines = asRequest(booking.lines);
        lines.forEach(function (one, at) { if (booking.lines[at].note) one.note = booking.lines[at].note; });
        counts.forEach(function (count) { lines[count.line].qty = Number(typed[count.id]); });
        return { lines: lines };
      }

      async function showTotal() {
        turn += 1;
        const mine = turn;
        seen = null;
        showProblem(line, "");
        sentence.textContent = "";
        table.replaceChildren();
        const wanted = change();
        if (!wanted) return;
        const request = { kind: "booking", lines: wanted.lines || asRequest(booking.lines), slot: { start: booking.start, resourceId: booking.resourceId } };
        if (isTable) request.partySize = wanted.partySize;
        if (booking.address && booking.address.postal) request.postal = booking.address.postal;
        const quote = await look(part, function () { return core.quote(request); });
        if (!quote || mine !== turn || part.panel !== panel) return;
        if (!quote.ok) return showProblem(line, problemWords(part, quote.error));
        seen = JSON.stringify(wanted);
        drawTotal(quote);
      }

      function drawTotal(quote) {
        const before = booking.quote || {};
        const less = takenOff(before);
        const values = { amount: cash(part, quote.totalCents), before: cash(part, before.totalCents || 0), less: less };
        const isSame = quote.totalCents === before.totalCents;
        sentence.textContent = say(part, less ? "change_before" : !isSame ? "change_total" : quote.totalCents ? "change_total_same" : "change_free", values);
        if (less || !quote.totalCents) return;
        const gift = Math.min(before.giftCents || 0, quote.totalCents);
        add(table, pairs(part, "money", quoteRows(part, Object.assign({}, quote, { giftCents: gift })).concat([
          moneyRow(part, say(part, "paid"), booking.paid),
          moneyRow(part, before.balanceAt ? say(part, "due_card", { day: dayText(core, before.balanceAt) }) : say(part, "due"), quote.totalCents - gift - (booking.paid || 0))
        ])));
      }

      /* A code or a credit that was agreed for this visit counts for the new number too, but only the shop can work it
         out. The page says that it is still to come off, and does not guess. */
      function takenOff(quote) {
        if (quote.creditUsed) return say(part, quote.creditUsed.source === "plan" ? "change_plan" : "change_credit");
        const code = (quote.discounts || []).find(function (cut) { return cut.kind === "code"; });
        if (code) return code.label;
        return !(quote.discounts || []).length && quote.discountCents ? quote.discountLabel || say(part, "discount") : null;
      }
    }

    async function openCard(opener) {
      const answer = await press(part, opener, function () { return core.manage.card(token); });
      if (!answer) return;
      const panel = openPanel(part, opener, say(part, "card_title"));
      openCardStep(part, panel, answer, function () {
        tell(part, "card", {});
        load("title", say(part, "card_saved"));
      });
    }

    /* ---- forms, filled in on the spot ---- */

    function formsBox() {
      const wanted = Array.isArray(now.forms) ? now.forms : [];
      if (!wanted.length) return null;
      return make("div", { class: cls(part, "forms") }, [heading(part, 1, say(part, "forms"), "part-title"), make("ul", {}, wanted.map(function (form) {
        const words = { name: form.name };
        const item = form.done ? make("span", { class: cls(part, "form") + " is-done", text: say(part, "form_done", words) })
          : button(part, say(part, "form_open", words), function (opener) { openForm(opener, form); });
        return make("li", { class: cls(part, "form-item") }, item);
      }))]);
    }

    function openForm(opener, form) {
      const known = (core.shop.forms || []).find(function (one) { return one.id === form.id; });
      const panel = openPanel(part, opener, form.name, opener);
      if (!known) return;
      const place = make("div", {});
      const line = errorLine(part);
      const send = make("button", { type: "submit", class: cls(part, "button") + " " + cls(part, "button--main"), text: say(part, "form_send") });
      const page = make("form", { novalidate: true, "aria-labelledby": panel.head.id }, [place, line, buttons(part, [send, button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet")])]);
      add(panel.box, page);
      const asked = inPanel(part, panel, fields(core, place, known.fields, innerOpts(part, "fields", { sign: known.sign === true })));
      page.addEventListener("submit", async function (event) {
        event.preventDefault();
        showProblem(line, "");
        if (!asked.check()) return;
        const answer = await press(part, send, function () { return core.manage.form(token, form.id, asked.read(), asked.signedName() || undefined); });
        if (!answer) return;
        if (answer.ok) {
          tell(part, "form", { id: form.id });
          return load("title", say(part, "form_saved", { name: form.name }));
        }
        if (!asked.showError(answer.error)) showProblem(line, problemWords(part, answer.error));
      });
    }
  }

  /* ---------- pictures ----------

     What the customer wants, or what is broken: pictures from their phone, added to a booking with its link. Nothing is
     drawn when the shop does not ask for pictures, or when the visit is over and there are none.
     opts: known    the answer of core.manage.get(token), when the page has it already. The lines of a preview are then
                    the business of whoever asked
     Told to opts.on: "picture" { picture }, "picture_removed" { id }. */

  function pictures(core, el, token, options) {
    const part = begin("pictures", core, el, options);
    const picker = make("input", { type: "file", accept: "image/*", multiple: true, hidden: true, tabindex: "-1" });
    const line = errorLine(part);
    const listed = make("ul", { class: cls(part, "list") });
    const room = make("p", { class: cls(part, "left") });
    const opener = button(part, "", function () { if (!part.busy) picker.click(); });
    const again = button(part, say(part, "again"), function () { addAll(failed); }, "quiet");
    let own = [];       // the pictures as they are now
    let failed = [];    // files the shop did not get, for one more try
    let booking = null;
    picker.addEventListener("change", function () {
      const files = Array.from(picker.files || []);
      picker.value = ""; // the same picture may be chosen again
      if (files.length) addAll(files);
    });
    if (!part.opts.known) drawFoot(part);
    if (part.opts.known) take(part.opts.known);
    else load();
    return handle(part, { refresh: load });

    async function load() {
      if (!token) { part.root.hidden = true; return; }
      if (!booking) loading(part);
      const answer = await look(part, function () { return core.manage.get(token); });
      if (!answer) return;
      loaded(part);
      if (answer.ok) return take(answer);
      if (booking) return;
      clearBody(part, [line, buttons(part, button(part, say(part, "again"), load, "quiet"))]);
      showProblem(line, problemWords(part, answer.error));
    }

    function take(answer) {
      booking = answer.booking;
      own = Array.isArray(answer.pictures) ? answer.pictures.slice() : null;
      part.root.hidden = !own || (!own.length && !isOpen());
      clearBody(part, []);
      if (part.root.hidden) return part.foot.replaceChildren();
      showProblem(line, "");
      add(part.body, [
        title(part, (part.opts.text || {}).title || asked().ask || ""),
        paragraph(part, "who", say(part, core.mode === "demo" ? "who_demo" : "who")),
        listed, line, room, buttons(part, [opener, again]), picker
      ]);
      draw();
    }

    function asked() {
      return (core.shop.booking || {}).pictures || {};
    }

    function isOver() {
      return ["done", "no_show"].includes(booking.status) || booking.end <= core.time.now();
    }

    function isOpen() {
      return booking.status === "confirmed" && !isOver();
    }

    function left() {
      return isOpen() ? Math.max(0, (asked().max || 0) - own.length) : 0;
    }

    function draw() {
      const more = left();
      drawList();
      opener.textContent = say(part, own.length ? "add_more" : "add");
      opener.hidden = !more;
      again.hidden = !failed.length || !more;
      room.textContent = !isOpen() ? "" : !more ? say(part, "full") : say(part, more === 1 ? "left_one" : "left", { left: more });
      room.hidden = !room.textContent;
    }

    function drawList() {
      listed.replaceChildren();
      add(listed, own.map(item));
      listed.hidden = !own.length;
    }

    function item(picture, at) {
      const name = say(part, "number", { number: at + 1 });
      const src = pictureSrc(picture.url);
      // Small until the site says otherwise: these are only hints, any CSS of the site is stronger.
      const high = picture.width && picture.height ? Math.round(120 * picture.height / picture.width) : null;
      const away = isOver() ? null : button(part, say(part, "remove"), function (node) { remove(node, picture); }, "quiet");
      if (away) away.setAttribute("aria-label", say(part, "remove") + ", " + (picture.caption || name));
      return make("li", { class: cls(part, "item") }, [
        src ? make("img", { class: cls(part, "picture"), src: src, alt: picture.caption || name, width: 120, height: high })
          : paragraph(part, "missing", say(part, away ? "missing" : "missing_past")),
        paragraph(part, "caption", picture.caption), away
      ]);
    }

    /* One after the other: phones have little room for several large pictures at once. */
    async function addAll(files) {
      if (part.busy || part.closed) return;
      const fits = files.slice(0, left());
      const rest = [];
      let refusal = null;
      let count = 0;
      failed = [];
      again.hidden = true;
      showProblem(line, "");
      const finished = await press(part, opener, async function () {
        for (let at = 0; at < fits.length && !part.closed; at += 1) {
          note(part, "");
          part.status.textContent = say(part, fits.length > 1 ? "adding_many" : "adding", { number: at + 1, count: fits.length });
          const answer = await ask(part, function () { return core.manage.picture.add(token, fits[at]); });
          if (part.closed) return null;
          if (answer.ok) {
            count += 1;
            own.push(answer.picture);
            drawList();
            tell(part, "picture", { picture: answer.picture });
            continue;
          }
          refusal = answer.error;
          rest.push(fits[at]);
          // One that can not be read says nothing about the next one. Anything else would only fail again.
          if (refusal.code === "bad_request") continue;
          rest.push.apply(rest, fits.slice(at + 1));
          break;
        }
        return null;
      });
      if (!finished) return;
      if (refusal && ["server", "not_ready", "rate_limited"].includes(refusal.code)) failed = rest;
      const had = document.activeElement === opener;
      draw();
      note(part, !count ? "" : say(part, count > 1 ? "added_many" : "added", { count: count }));
      showProblem(line, [
        refusal ? problemWords(part, refusal) : null,
        refusal && files.length > 1 && rest.length ? say(part, rest.length === 1 ? "not_added_one" : "not_added", { count: rest.length }) : null,
        files.length > fits.length ? say(part, "too_many", { left: fits.length, count: files.length }) : null
      ].filter(Boolean).join(" "));
      if (had && opener.hidden) focusOn(part.titleNode);
      // Somebody else with the link was faster, or the booking changed: show it as it is.
      if (refusal && ["conflict", "not_allowed"].includes(refusal.code)) lookAgain();
    }

    async function lookAgain() {
      const answer = await look(part, function () { return core.manage.get(token); });
      if (!answer || !answer.ok || !Array.isArray(answer.pictures) || part.busy) return;
      booking = answer.booking;
      own = answer.pictures.slice();
      draw();
    }

    async function remove(node, picture) {
      showProblem(line, "");
      note(part, "");
      const answer = await press(part, node, function () { return core.manage.picture.remove(token, picture.id); });
      if (!answer) return;
      if (!answer.ok && answer.error.code !== "not_found") return showProblem(line, problemWords(part, answer.error));
      own = own.filter(function (one) { return one.id !== picture.id; });
      draw();
      note(part, say(part, "removed"));
      focusOn(opener.hidden ? part.titleNode : opener);
      tell(part, "picture_removed", { id: picture.id });
    }
  }

  /* On the device a photo is a blob: address made by this page. Live it is https. Anything else gives null. */
  function pictureSrc(url) {
    const own = url ? String(url) : "";
    return own.startsWith("blob:" + location.origin) || own.startsWith("data:image/") ? own : safeHref(own);
  }

  /* The payment step in a panel, for a different card. `answer` holds the handle: { payment }. */
  function openCardStep(part, panel, answer, then) {
    if (!answer.ok) {
      const line = errorLine(part);
      add(panel.box, [line, buttons(part, button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet"))]);
      showProblem(line, problemWords(part, answer.error));
      return;
    }
    const place = make("div", {});
    add(panel.box, [place, buttons(part, button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet"))]);
    const step = inPanel(part, panel, pay(part.core, place, answer.payment, innerOpts(part, "pay", {
      // The panel has the heading, and its own way back when this can not be finished.
      what: "card", focus: false, level: level(part, 2), heading: false
    })));
    step.promise.then(function (result) {
      if (result && result.ok && !part.closed) then(result);
    });
  }

  function whenLine(part, booking) {
    if (!booking || !booking.start) return null;
    const core = part.core;
    const pieces = [timeNode(booking.start, startText(part, booking))];
    // Work that takes days: when to bring it and when it is done.
    if (booking.mode === "days" && booking.end) pieces.push(". ", timeNode(booking.end, say(part, "until") + " " + whenText(part, booking.end)));
    return make("p", { class: cls(part, "when") }, pieces);
  }

  function addressText(address) {
    if (!address) return null;
    const area = [address.region, address.postal].filter(Boolean).join(" ");
    return [address.line1, address.line2, address.city, area].filter(Boolean).join(", ") || null;
  }

  function vehicleText(vehicle) {
    if (!vehicle) return null;
    const name = [vehicle.year, vehicle.color, vehicle.make, vehicle.model].filter(Boolean).join(" ");
    return [name, vehicle.plate].filter(Boolean).join(", ") || null;
  }

  /* Which table, bay or van it is says nothing to a customer. */
  function isPerson(core, booking) {
    const resource = (core.shop.resources || []).find(function (one) { return one.id === booking.resourceId; });
    return !resource || resource.kind === "staff";
  }

  function bookingFacts(part, booking) {
    const core = part.core;
    const places = booking.mode === "session" ? (booking.lines || []).reduce(function (sum, line) { return sum + (line.qty || 1); }, 0) : 0;
    return pairs(part, "facts", [
      [say(part, "who"), isPerson(core, booking) ? booking.resourceName : null],
      [say(part, "party"), booking.mode === "table" ? String(booking.partySize) : places ? say(part, places === 1 ? "one_place" : "places", { count: places }) : null],
      [say(part, "place"), addressText(booking.address || core.shop.address)],
      [say(part, "car"), vehicleText(booking.vehicle)],
      [say(part, "name"), (booking.contact || {}).name || (booking.contact || {}).firstName],
      [say(part, "ref"), booking.ref]
    ]);
  }

  /* What it costs, what was paid, what is held and what is still due. */
  function bookingMoney(part, booking, isComing) {
    const quote = booking.quote || {};
    if (!isComing && booking.status !== "done") return [moneyRow(part, say(part, "paid"), booking.paid)];
    const day = function (ms) { return ms ? dayText(part.core, ms) : ""; };
    const isHeldNow = quote.holdWhen === "now" || (quote.holdWhen === "later" && quote.holdAt && quote.holdAt <= part.core.time.now());
    const held = typeof booking.held === "number" ? booking.held : isComing && isHeldNow ? quote.holdCents : 0;
    return quoteRows(part, quote).concat([
      moneyRow(part, say(part, "extras"), addedLater(booking)),
      moneyRow(part, say(part, "paid"), booking.paid),
      moneyRow(part, say(part, "held"), held),
      isComing && quote.holdWhen === "later" && !isHeldNow ? moneyRow(part, say(part, "held_later", { day: day(quote.holdAt) }), quote.holdCents) : null,
      moneyRow(part, quote.balanceAt && isComing ? say(part, "due_card", { day: day(quote.balanceAt) }) : say(part, "due"), booking.due)
    ]);
  }

  /* What was added at the chair is not in the price that was agreed. While something is still due, it is what the rows
     would otherwise be short of. */
  function addedLater(booking) {
    if (typeof booking.extrasCents === "number") return booking.extrasCents;
    const quote = booking.quote || {};
    if (!isAmount(booking.due) || typeof quote.creditCents !== "number") return 0;
    return booking.due + (booking.paid || 0) + quote.creditCents + (quote.giftCents || 0) - (quote.totalCents || 0);
  }

  function calendarLink(part, booking) {
    const wanted = part.opts.calendar;
    if (wanted === false) return null;
    let file = null;
    try {
      file = part.core.ics(booking, typeof wanted === "function" ? wanted(booking) : undefined);
    } catch (err) {
      return null; // a booking without a time yet has no entry
    }
    // The one address that is not https: the calendar file the core made in this page.
    if (typeof file !== "string" || !file.startsWith("data:text/calendar")) return null;
    return make("a", { class: cls(part, "link"), href: file, download: "booking-" + (booking.ref || "visit") + ".ics", text: say(part, "calendar") });
  }

  /* Only when the visit is at the shop. */
  function directionsLink(part, booking) {
    const shop = part.core.shop;
    const place = addressText(shop.address);
    if (booking.address || !place) return null;
    return outsideLink(part, shop.mapsUrl || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(shop.name + ", " + place), say(part, "directions"));
  }

  /* ---------- account ----------

     opts: onAgain   (answer, visit) => ...  gives past visits and orders a button to start the same again. answer.lines
     Told to opts.on: "signedin", "signedout", "loaded", "saved", and what the parts inside tell. */

  function account(core, el, options) {
    const part = begin("account", core, el, options);
    let me = null;
    let isStale = false;
    drawFoot(part);
    part.reload = function () { return load(null); };
    // Signed out in another tab, or the session ended: what is on the page is not theirs to see any more.
    part.offs.push(core.on("account", function () {
      if (me && !part.busy && !core.account.signedIn()) drawSignIn({ error: say(part, "ended") });
    }));
    const linkToken = core.token("in");
    if (linkToken) openLink(linkToken);
    else if (core.account.signedIn()) load(part.opts.focus ? "title" : null);
    else drawSignIn({ focus: !!part.opts.focus });
    return handle(part, { refresh: function () { return core.account.signedIn() ? load(null) : null; } });

    /* ---- signing in ---- */

    function drawSignIn(more) {
      loaded(part);
      me = null;
      const line = errorLine(part);
      const place = make("div", {});
      const send = make("button", { type: "submit", class: cls(part, "button") + " " + cls(part, "button--main"), text: say(part, "send") });
      const form = make("form", { class: cls(part, "signin"), novalidate: true }, [paragraph(part, "lead", say(part, "signin")), place, line, buttons(part, send)]);
      clearBody(part, [title(part, say(part, "title")), form, sampleWay(line)]);
      form.setAttribute("aria-labelledby", part.titleNode.id);
      const asked = nest(part, fields(core, place, [{ id: "email", type: "email", label: say(part, "email"), required: true, value: more.email }], innerOpts(part, "fields")));
      showProblem(line, more.error || "");
      if (more.focus) focusOn(part.titleNode);
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        showProblem(line, "");
        if (!asked.check()) return;
        const email = asked.read().email;
        const answer = await press(part, send, function () { return core.account.link(email); });
        if (!answer) return;
        if (answer.ok) drawSent(email, answer);
        else if (!asked.showError(answer.error)) showProblem(line, problemWords(part, answer.error));
      });
    }

    /* A demo only: what a regular sees, for a visitor who has not booked anything. opts.sample: false leaves it out. */
    function sampleWay(line) {
      if (core.mode !== "demo" || part.opts.sample === false) return null;
      const see = button(part, say(part, "sample"), async function () {
        showProblem(line, "");
        const answer = await press(part, see, function () { return core.account.sample(); });
        if (!answer) return;
        if (!answer.ok) return showProblem(line, problemWords(part, answer.error));
        tell(part, "signedin", { client: answer.client });
        load("title");
      }, "quiet");
      return make("div", { class: cls(part, "sample") }, buttons(part, see));
    }

    function drawSent(email, answer) {
      const isDemo = core.mode === "demo";
      const box = make("div", { class: cls(part, "sent") }, [title(part, say(part, isDemo ? "demo_title" : "sent_title")), isDemo ? null : paragraph(part, "lead", say(part, "sent", { email: email }))]);
      if (isDemo) {
        const token = tokenIn(answer.demoLink, "in");
        const demo = make("div", { class: cls(part, "demo-link") }, make("p", { text: say(part, answer.demoLink ? "demo_sent" : "demo_none") }));
        // Opened right here: a link to the page one is already on would do nothing.
        if (token) add(demo, buttons(part, button(part, say(part, "demo_open"), function () { openLink(token); }, "main")));
        add(box, demo);
      }
      add(box, buttons(part, button(part, say(part, "other"), function () { drawSignIn({ focus: true }); }, "quiet")));
      clearBody(part, box);
      focusOn(part.titleNode);
      tell(part, "linksent", {});
    }

    async function openLink(token) {
      loading(part);
      const answer = await look(part, function () { return core.account.open(token); });
      if (!answer) return;
      if (answer.ok) {
        tell(part, "signedin", { client: answer.client });
        return load("title");
      }
      const isOld = ["expired", "not_found", "bad_request"].includes(answer.error.code);
      drawSignIn({ focus: true, error: isOld ? say(part, "old_link") : problemWords(part, answer.error) });
    }

    /* ---- the page of someone signed in ---- */

    /* focus: "title", or the name of a section to go back to. */
    async function load(focus, words) {
      if (!me) loading(part);
      const answer = await look(part, function () { return core.account.me(); });
      if (!answer) return;
      loaded(part);
      if (!answer.ok) {
        if (answer.error.code === "sign_in") return drawSignIn({ focus: !!focus, error: say(part, "ended") });
        me = null;
        return drawNoLink(part, answer.error);
      }
      me = answer;
      isStale = false;
      draw();
      note(part, words);
      const back = focus && focus !== "title" ? part.body.querySelector("." + cls(part, "section--" + focus) + " ." + cls(part, "section-title")) : null;
      if (focus) focusOn(back || part.titleNode);
      tell(part, "loaded", { account: me });
    }

    function draw() {
      const name = (me.client || {}).firstName;
      part.root.setAttribute("data-status", "signed-in");
      clearBody(part, [
        title(part, name ? say(part, "title_named", { name: name }) : say(part, "title")),
        section("upcoming", me.upcoming, visitItem) || ((core.shop.services || []).length ? section("upcoming", [null], function () { return paragraph(part, "none", say(part, "none_upcoming")); }) : null),
        section("plan", (me.plans || []).length ? me.plans : me.plan ? [me.plan] : [], planItem),
        section("credits", me.credits, creditItem),
        section("passes", me.passes, passItem),
        section("orders", me.orders, orderItem),
        section("past", me.past, pastItem, null, pastName()),
        section("photos", (me.photos || []).length ? [me.photos] : [], photosItem),
        section("receipts", me.receipts, receiptItem),
        section("cards", me.cards, cardItem),
        vehiclesSection(),
        detailsSection(),
        buttons(part, button(part, say(part, "signout"), signOut, "quiet"))
      ]);
    }

    /* A visit that was called off is not a past visit. A site's own words for the list stay as they are. */
    function pastName() {
      const own = part.opts.text || {};
      const hasOne = (me.past || []).some(function (visit) { return visit.status === "cancelled"; });
      return hasOne && (own.past === undefined || own.past_cancelled !== undefined) ? "past_cancelled" : "past";
    }

    function section(name, list, item, more, words) {
      const items = (list || []).map(item).filter(Boolean);
      if (!items.length && !more) return null;
      const head = heading(part, 1, say(part, words || name), "section-title");
      return make("section", { class: cls(part, "section") + " " + cls(part, "section--" + name), "aria-labelledby": head.id }, [
        head, items.length ? make("ul", { class: cls(part, "list") }, items.map(function (node) { return make("li", { class: cls(part, "item") }, node); })) : null, more
      ]);
    }

    async function signOut(node) {
      const answer = await press(part, node, function () { return core.account.out(); });
      if (!answer) return;
      // The shop may not have heard it, but this device has forgotten the session either way.
      if (!answer.ok && core.account.signedIn()) return note(part, problemWords(part, answer.error));
      drawSignIn({ focus: true });
      note(part, say(part, "signed_out"));
      tell(part, "signedout", {});
    }

    /* The page behind a panel is drawn again once the panel is closed, so nothing jumps while someone reads. */
    function redrawWhenClosed(panel, name) {
      panel.whenClosed = function () { if (isStale) load(name); };
    }

    /* ---- visits and orders ---- */

    function visitWords(visit) {
      return [
        make("p", { class: cls(part, "item-when") }, timeNode(visit.start, startText(part, visit))),
        paragraph(part, "item-what", linesText(visit.lines) + (visit.resourceName && isPerson(core, visit) ? ", " + visit.resourceName : ""))
      ];
    }

    /* Someone who sits in the chair does not move or cancel any more. */
    function arrivedItem(visit) {
      const due = isAmount(visit.due) ? say(part, "left_to_pay", { amount: cash(part, visit.due) }) : visit.due === 0 && visit.paid > 0 ? say(part, "nothing_left") : null;
      return visitWords(visit).concat([paragraph(part, "state", say(part, "checked_in")), paragraph(part, "item-money", due)]);
    }

    function visitItem(visit) {
      if (visit.status === "arrived") return arrivedItem(visit);
      const token = visit.token;
      const open = !token ? null : button(part, say(part, "change"), function (opener) {
        const panel = openPanel(part, opener, say(part, "change"));
        const place = make("div", {});
        add(panel.box, [place, buttons(part, button(part, say(part, "close"), function () { closePanel(part, true); }, "quiet"))]);
        redrawWhenClosed(panel, "upcoming");
        inPanel(part, panel, manage(core, place, innerOpts(part, "manage", {
          token: token, level: level(part, 2), inner: part.opts.inner,
          on: function (what, detail) {
            if (["moved", "changed", "cancelled", "form", "card", "picture", "picture_removed"].includes(what)) isStale = true;
            tell(part, what, detail);
          }
        })));
      });
      if (open) open.setAttribute("aria-label", say(part, "change") + ", " + startText(part, visit));
      return visitWords(visit).concat(open ? buttons(part, open) : []);
    }

    function pastItem(visit) {
      const when = visit.status === "cancelled" && visit.cancelledAt ? say(part, "cancelled_on", { day: dayText(core, visit.cancelledAt) }) : null;
      const cancelled = ["cancelled", "no_show"].includes(visit.status) ? paragraph(part, "item-note", when || say(borrowed(part, "manage"), visit.status === "cancelled" ? "title_cancelled" : "title_no_show")) : null;
      const kept = (visit.visit || []).map(function (field) { return field ? [field.label, fieldText(field)] : null; });
      return visitWords(visit).concat([cancelled, pairs(part, "facts", kept.filter(Boolean)), photosItem(visit.photos), picturesItem(visit.pictures), againButton(visit, "again", [linesText(visit.lines), dayText(core, visit.start)])]);
    }

    /* What staff filled in, as words: yes and no for a tick, and the name of a choice instead of its id. */
    function fieldText(field) {
      const value = field.value;
      if (value === true || value === false) return say(part, value ? "yes" : "no");
      if (value === undefined || value === null || typeof value === "object") return null;
      const known = (core.shop.visitFields || []).find(function (one) { return one.id === field.id; }) || field;
      const choice = (known.choices || []).find(function (one) { return one && one.id === value; });
      if (choice) return choice.name;
      // An id this page knows no name for. "long_oval" is read as "Long oval".
      return field.type === "choice" && /^[a-z0-9]+([_-][a-z0-9]+)+$/.test(value) ? capital(value.replace(/[_-]/g, " ")) : String(value);
    }

    /* The ones the shop shared with this client. Those that belong to no visit on the page stand on their own. */
    function photosItem(list) {
      const photos = (list || []).map(photoOf).filter(Boolean);
      return photos.length ? make("div", { class: cls(part, "photos") }, photos) : null;
    }

    /* What the client asked for themselves, apart from what the shop shared. */
    function picturesItem(list) {
      const shown = photosItem(list);
      const words = ((core.shop.booking || {}).pictures || {}).ask;
      return shown ? make("div", { class: cls(part, "pictures") }, [paragraph(part, "item-note", words), shown]) : null;
    }

    function photoOf(photo) {
      const src = pictureSrc(photo && photo.url);
      return src ? make("img", { class: cls(part, "photo"), src: src, alt: photo.caption || "", width: photo.width, height: photo.height, loading: "lazy" }) : null;
    }

    /* Two buttons with the same words, one after the other, sound the same. When there are more of them, each one also
       says what it is about. */
    function tellApart(node, list, about) {
      if (node && (list || []).length > 1) node.setAttribute("aria-label", [node.textContent].concat(about).filter(Boolean).join(", "));
      return node;
    }

    function againButton(row, words, about) {
      if (typeof part.opts.onAgain !== "function" || !row.id) return null;
      const line = errorLine(part);
      const node = button(part, say(part, words), async function (pressed) {
        showProblem(line, "");
        const answer = await press(part, pressed, function () { return core.account.again(row.id); });
        if (!answer) return;
        if (answer.ok) part.opts.onAgain(answer, row);
        else showProblem(line, problemWords(part, answer.error));
      }, "quiet");
      tellApart(node, words === "again" ? me.past : me.orders, about);
      return make("div", {}, [line, buttons(part, node)]);
    }

    function orderItem(order) {
      const at = order.readyAt || order.pickupAt;
      const token = order.token;
      const href = token ? pageOf(core, "order", "o", token) : null;
      return [
        make("p", { class: cls(part, "item-when") }, [say(part, "order_number", { number: order.number || "" }), at ? ", " : null, at ? timeNode(at, whenText(part, at)) : null]),
        paragraph(part, "item-what", linesText(order.lines)),
        paragraph(part, "item-note", sayState(borrowed(part, "order"), "status_" + order.status)),
        paragraph(part, "item-money", cash(part, (order.quote || {}).totalCents || 0)),
        href ? buttons(part, follow(order, href)) : null,
        againButton(order, "order_again", [say(part, "order_number", { number: order.number || "" })])
      ];
    }

    function follow(order, href) {
      const words = say(borrowed(part, "done"), "order");
      return tellApart(link(part, href, words), me.orders, [say(part, "order_number", { number: order.number || "" })]);
    }

    /* ---- money ---- */

    function receiptItem(receipt) {
      return [
        make("p", { class: cls(part, "item-when") }, timeNode(receipt.at, dayText(core, receipt.at))),
        paragraph(part, "item-what", receipt.what),
        paragraph(part, "item-money", (receipt.type === "refund" ? "\u2212" : "") + core.moneyExact(receipt.cents)),
        paragraph(part, "item-note", [receipt.how, receipt.status === "on_its_way" ? say(part, "on_its_way") : null].filter(Boolean).join(". "))
      ];
    }

    function cardItem(card) {
      const words = say(part, "card_line", { brand: brandName(card.brand), last4: card.last4 });
      const remove = button(part, say(part, "card_remove"), function (opener) {
        const panel = openPanel(part, opener, say(part, "card_remove_title"));
        askFirst(part, panel, { ask: say(part, "card_remove_ask", { last4: card.last4 }), yes: say(part, "card_remove_yes"), no: say(part, "card_remove_no") },
          function () { return core.account.forgetCard(card.id); }, function () { done("card_removed", "cards"); });
      }, "quiet");
      remove.setAttribute("aria-label", say(part, "card_remove") + ", " + words);
      return [
        paragraph(part, "item-what", words),
        paragraph(part, "item-note", [card.expMonth ? say(part, "card_ends", { month: card.expMonth, year: card.expYear }) : null, core.mode === "demo" ? say(part, "card_sample") : null].filter(Boolean).join(", ")),
        buttons(part, remove)
      ];
    }

    function creditItem(credit) {
      return [
        paragraph(part, "item-what", credit.serviceName || (serviceOf(core, credit.serviceId) || {}).name || ""),
        paragraph(part, "item-money", say(part, "credit_left", { left: credit.left })),
        paragraph(part, "item-note", credit.expiresAt ? say(part, "until", { day: dayText(core, credit.expiresAt) }) : say(part, "no_end"))
      ];
    }

    function passItem(pass) {
      const shown = pass.shown || pass.code;
      const name = pass.serviceName || (pass.item || {}).name || "";
      const left = pass.usesLeft === 1 ? say(part, "use") : typeof pass.usesLeft === "number" ? say(part, "uses", { left: pass.usesLeft }) : null;
      const open = !shown ? null : button(part, say(part, "pass_show"), function (opener) {
        const panel = openPanel(part, opener, say(part, "pass_code"));
        add(panel.box, codeBox(part, shown).concat(buttons(part, button(part, say(part, "close"), function () { closePanel(part, true); }, "quiet"))));
      });
      tellApart(open, me.passes, [name]);
      return [paragraph(part, "item-what", name), isAmount(pass.balanceCents) ? paragraph(part, "item-money", cash(part, pass.balanceCents)) : null, paragraph(part, "item-note", left), open ? buttons(part, open) : null];
    }

    /* ---- the plan ---- */

    function spanWords(plan) {
      return say(part, { week: "per_week", year: "per_year" }[plan.interval] || "per_month");
    }

    /* Most people have one plan. With more of them the core has to be told which one is meant. */
    function whichPlan(plan) {
      return (me.plans || []).length > 1 ? { id: plan.id } : undefined;
    }

    /* The buttons of the second plan say which plan they are for. */
    function planButton(plan, words, open) {
      return tellApart(button(part, say(part, words), open, "quiet"), me.plans, [plan.name]);
    }

    /* plan.id is this person's own plan, plan.planId which of the shop's plans it is. */
    function planItem(plan) {
      const next = plan.nextPlan;
      const left = (plan.left || {}).period;
      const lines = [
        paragraph(part, "item-what", plan.name),
        isAmount(plan.priceCents) ? paragraph(part, "item-money", say(part, "plan_price", { amount: cash(part, plan.priceCents), interval: spanWords(plan) })) : null,
        typeof left === "number" ? paragraph(part, "item-note", say(part, "plan_left", { left: left, interval: spanWords(plan) })) : null
      ];
      if (plan.endsAt) return lines.concat(paragraph(part, "item-note", say(part, "plan_ends", { day: dayText(core, plan.endsAt) })));
      lines.push(plan.status === "past_due" ? make("p", { class: cls(part, "item-note") + " is-error", text: say(part, "plan_due") })
        : plan.nextBillAt ? paragraph(part, "item-note", say(part, "plan_next", { day: dayText(core, plan.nextBillAt) })) : null);
      if (next && plan.nextBillAt) lines.push(paragraph(part, "item-note", say(part, "plan_change", { day: dayText(core, plan.nextBillAt), name: next.name })));
      // From the next bill on, and only to a plan that is billed as often: anything else would bill at once.
      const others = (core.shop.plans || []).filter(function (one) {
        return one.interval === plan.interval && one.id !== (next ? next.planId : plan.planId);
      });
      return lines.concat(buttons(part, [
        others.length ? planButton(plan, "plan_switch", function (opener) { openSwitch(opener, plan, others); }) : null,
        planButton(plan, "plan_card", function (opener) { openPlanCard(opener, plan); }),
        planButton(plan, "plan_stop", function (opener) { openStop(opener, plan); })
      ]));
    }

    function openStop(opener, plan) {
      const end = plan.nextBillAt;
      const panel = openPanel(part, opener, say(part, "plan_stop_title"));
      askFirst(part, panel, {
        ask: end ? say(part, "plan_stop_ask", { day: dayText(core, end) }) : say(part, "plan_stop_ask_plain"), yes: say(part, "plan_stop_yes"), no: say(part, "plan_stop_no")
      }, function () { return core.account.stopPlan(whichPlan(plan)); }, function () { done("plan_stopped", "plan"); });
    }

    function openSwitch(opener, mine, others) {
      const panel = openPanel(part, opener, say(part, "plan_switch_title"));
      const line = errorLine(part);
      add(panel.box, [paragraph(part, "outcome", say(part, "plan_switch_note")), line, buttons(part, others.map(function (plan) {
        const words = say(part, "plan_switch_yes", { name: plan.name }) + ", " + say(part, "plan_price", { amount: cash(part, plan.priceCents), interval: spanWords(plan) });
        return button(part, words, async function (node) {
          showProblem(line, "");
          const answer = await press(part, node, function () { return core.account.changePlan(Object.assign({ planId: plan.id }, whichPlan(mine))); });
          if (!answer) return;
          if (answer.ok) done("plan_switched", "plan", { name: plan.name });
          else showProblem(line, problemWords(part, answer.error));
        });
      }).concat(button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet")))]);
    }

    async function openPlanCard(opener, plan) {
      const answer = await press(part, opener, function () { return core.account.planCard(whichPlan(plan)); });
      if (!answer) return;
      const panel = openPanel(part, opener, say(part, "plan_card_title"));
      openCardStep(part, panel, answer, function () { done("plan_card_saved", "plan"); });
    }

    function done(words, name, values) {
      const text = say(part, words, values);
      tell(part, "saved", { what: name });
      load(name, text);
    }

    /* ---- vehicles ---- */

    function vehiclesSection() {
      const list = me.vehicles || [];
      const asks = (core.shop.services || []).some(function (service) { return service.vehicle; });
      if (!list.length && !asks) return null;
      const more = asks ? buttons(part, button(part, say(part, "vehicle_add"), function (opener) { openVehicle(opener, {}); }, "quiet")) : null;
      return section("vehicles", list, vehicleItem, more);
    }

    function vehicleItem(vehicle) {
      const words = vehicleText(vehicle) || say(part, "vehicle_title");
      const change = button(part, say(part, "vehicle_edit"), function (opener) { openVehicle(opener, vehicle); }, "quiet");
      const canRemove = typeof core.account.removeVehicle === "function";
      const remove = !canRemove ? null : button(part, say(part, "vehicle_remove"), function (opener) {
        const panel = openPanel(part, opener, say(part, "vehicle_remove_title"));
        askFirst(part, panel, { ask: say(part, "vehicle_remove_ask", { vehicle: words }), yes: say(part, "vehicle_remove_yes"), no: say(part, "vehicle_remove_no") },
          function () { return core.account.removeVehicle(vehicle.id); }, function () { done("vehicle_removed", "vehicles"); });
      }, "quiet");
      change.setAttribute("aria-label", say(part, "vehicle_edit") + ", " + words);
      if (remove) remove.setAttribute("aria-label", say(part, "vehicle_remove") + ", " + words);
      return [paragraph(part, "item-what", words), buttons(part, [change, remove])];
    }

    function openVehicle(opener, vehicle) {
      const sizes = (core.shop.variants || []).find(function (variant) { return variant.id === "size"; });
      const list = ["year", "make", "model", "color", "plate"].map(function (id) {
        return { id: id, type: id === "year" ? "number" : "text", label: say(part, id), value: vehicle[id], required: id === "make" };
      });
      if (sizes) list.push({ id: "size", type: "choice", label: say(part, "size"), value: vehicle.size, choices: sizes.choices });
      openForm(opener, say(part, "vehicle_title"), list, say(part, "vehicle_save"), function (typed) {
        // An emptied field is sent as null, which empties it in the book. One that is left out stays as it was.
        const next = vehicle.id ? { id: vehicle.id } : {};
        list.forEach(function (field) { next[field.id] = typed[field.id] === undefined ? null : typed[field.id]; });
        return core.account.saveVehicle(next);
      }, function () { done("vehicle_saved", "vehicles"); });
    }

    /* A small form in a panel. */
    function openForm(opener, words, list, saveWords, task, then) {
      const panel = openPanel(part, opener, words);
      const place = make("div", {});
      const line = errorLine(part);
      const save = make("button", { type: "submit", class: cls(part, "button") + " " + cls(part, "button--main"), text: saveWords });
      const form = make("form", { novalidate: true, "aria-labelledby": panel.head.id }, [place, line, buttons(part, [save, button(part, say(part, "back"), function () { closePanel(part, true); }, "quiet")])]);
      add(panel.box, form);
      const asked = inPanel(part, panel, fields(core, place, list, innerOpts(part, "fields")));
      wire(form, asked, line, save, task, then);
    }

    function wire(form, asked, line, save, task, then) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        showProblem(line, "");
        if (!asked.check()) return;
        const answer = await press(part, save, function () { return task(asked.read()); });
        if (!answer) return;
        if (answer.ok) then(answer);
        else if (!asked.showError(answer.error)) showProblem(line, problemWords(part, answer.error));
      });
    }

    /* ---- details and choices ---- */

    function detailsSection() {
      const client = me.client || {};
      const address = client.address || {};
      const asksAddress = !!client.address || (core.shop.services || []).some(function (service) { return service.address; });
      const list = [
        { id: "name", type: "name", label: say(part, "name"), value: client.name, required: true },
        { id: "phone", type: "phone", label: say(part, "phone"), value: client.phone }
      ];
      if (asksAddress) {
        list.push({ id: "line1", type: "text", label: say(part, "line1"), value: address.line1, autocomplete: "address-line1" },
          { id: "city", type: "text", label: say(part, "city"), value: address.city, autocomplete: "address-level2" },
          { id: "postal", type: "text", label: say(part, "postal"), value: address.postal, autocomplete: "postal-code" });
      }
      const choices = core.shop.preferences || [];
      choices.forEach(function (choice) {
        list.push({ id: "pref-" + choice.id, type: "check", label: choice.label, value: (client.prefs || {})[choice.id] === true });
      });
      list.push({ id: "news", type: "check", label: say(part, "news"), value: client.marketingOk === true });
      const place = make("div", {});
      const line = errorLine(part);
      const save = make("button", { type: "submit", class: cls(part, "button"), text: say(part, "save") });
      const form = make("form", { novalidate: true }, [paragraph(part, "item-note", client.email), place, line, buttons(part, save)]);
      const asked = nest(part, fields(core, place, list, innerOpts(part, "fields")));
      wire(form, asked, line, save, function (typed) {
        const patch = { name: typed.name, phone: typed.phone || null, marketingOk: typed.news === true };
        if (choices.length) {
          patch.prefs = {};
          choices.forEach(function (choice) { patch.prefs[choice.id] = typed["pref-" + choice.id] === true; });
        }
        if (asksAddress) patch.address = typed.line1 ? Object.assign({}, address, { line1: typed.line1, city: typed.city || null, postal: typed.postal || null }) : null;
        return core.account.save(patch);
      }, function () { done("saved", "details"); });
      const box = section("details", [], function () { return null; }, form);
      form.setAttribute("aria-labelledby", box.getAttribute("aria-labelledby"));
      return box;
    }
  }

  /* The token in a link the core made: "...#in=abc" -> "abc". */
  function tokenIn(href, mark) {
    const found = new RegExp("#(?:.*&)?" + mark + "=([^&]+)").exec(String(href || ""));
    return found ? decodeURIComponent(found[1]) : null;
  }

  /* A page of this site with its token, or null when the site has no such page. */
  function pageOf(core, name, mark, token) {
    const page = (core.shop.links || {})[name];
    return page && token ? page + "#" + mark + "=" + encodeURIComponent(token) : null;
  }

  /* ---------- order ----------

     token: the order's token. Without it the link the page was opened with is read (#o=).
     Told to opts.on: "status", "cancelled". */

  function order(core, el, token, options) {
    const part = begin("order", core, el, options);
    const key = token || core.token("o");
    let shown = null;     // what is on the page, so that a look that brings nothing new changes nothing
    let status = null;
    let current = null;
    let can = {};
    drawFoot(part);
    part.reload = function () { watch(); };
    if (key) watch();
    else drawNoLink(part, null);
    return handle(part);

    function watch() {
      stopWatching();
      loading(part);
      // The core looks again by itself, only while the page can be seen.
      part.offs.push(core.order.watch(key, arrived));
    }

    function stopWatching() {
      part.offs.forEach(function (off) { off(); });
      part.offs = [];
    }

    function arrived(answer) {
      if (part.closed || !answer) return;
      if (answer.ok === false) {
        // A page that already shows the order keeps showing it.
        if (current && !["expired", "not_found"].includes(answer.error.code)) return note(part, say(part, "late"));
        stopWatching();
        return drawNoLink(part, answer.error);
      }
      current = answer.order;
      can = answer.can || {};
      const next = JSON.stringify([answer.order, answer.line || null, answer.can || null]);
      if (next === shown) return;
      // Someone who is about to cancel is not interrupted, unless it can not be cancelled any more.
      if (part.panel && can.cancel) {
        part.panel.whenClosed = function () { arrived(answer); };
        return;
      }
      const hadFocus = part.panel ? true : part.body.contains(document.activeElement);
      shown = next;
      const isNew = status !== null && status !== current.status;
      status = current.status;
      loaded(part);
      draw(answer.line);
      if (hadFocus) focusOn(part.titleNode);
      if (isNew) note(part, sayState(part, "status_" + status));
      tell(part, "status", { order: current });
    }

    /* place: where this order stands, { ahead, readyAt }. Null once it is over. */
    function draw(place) {
      part.root.setAttribute("data-status", current.status);
      const isOpen = ["received", "making"].includes(current.status);
      const at = (place && place.readyAt) || current.readyAt || current.pickupAt;
      const isToday = at && core.time.parts(at).date === core.time.today();
      const time = isOpen && at ? make("p", { class: cls(part, "when") }, timeNode(at, say(part, isToday ? "pickup" : "pickup_day", { time: clock(core, at), day: dayText(core, at) }))) : null;
      const ahead = place ? place.ahead : 0;
      const isLive = isOpen || current.status === "ready";
      clearBody(part, [
        title(part, current.number ? say(part, "title", { number: current.number }) : say(part, "title_plain")),
        paragraph(part, "state", sayState(part, "status_" + current.status)),
        time,
        current.status === "received" && ahead > 0 ? paragraph(part, "line", say(part, ahead === 1 ? "ahead_one" : "ahead", { count: ahead })) : null,
        linesList(part, current.lines),
        pairs(part, "money", quoteRows(part, current.quote).concat([
          moneyRow(part, say(part, "paid"), current.paid), isLive ? moneyRow(part, say(part, "due"), current.due) : null
        ])),
        placeOf(),
        buttons(part, [can.cancel ? button(part, say(part, "cancel"), openCancel, "quiet") : null].concat(isLive ? contactLinks(part) : []))
      ]);
    }

    function placeOf() {
      const where = addressText(core.shop.address);
      return where && ["received", "making", "ready"].includes(current.status) ? paragraph(part, "place", where) : null;
    }

    function openCancel(opener) {
      const panel = openPanel(part, opener, say(part, "cancel_title"));
      const back = isAmount(current.paid) ? say(part, "cancel_ask", { amount: cash(part, current.paid) }) : say(part, "cancel_ask_free");
      askFirst(part, panel, { ask: back, yes: say(part, "cancel_yes"), no: say(part, "cancel_no") }, function () { return core.order.cancel(key); }, function (answer) {
        closePanel(part, false);
        arrived({ ok: true, order: answer.order, line: null });
        note(part, isAmount(answer.refundedCents) ? say(part, "cancelled", { amount: cash(part, answer.refundedCents) }) : say(part, "cancelled_free"));
        focusOn(part.titleNode);
        tell(part, "cancelled", { order: answer.order, refundedCents: answer.refundedCents });
      });
    }
  }

  /* ---------- a code to show at the counter ---------- */

  /* The code in its groups, a button to copy it and the QR. Used by the account, a purchase and a gift. */
  function codeBox(part, shown) {
    const words = borrowed(part, "purchase");
    const groups = String(shown).split("-");
    const code = make("p", { class: cls(part, "code") }, groups.reduce(function (all, group, at) {
      return all.concat(at ? "-" : [], make("span", { class: cls(part, "group"), text: group }));
    }, []));
    const copy = button(part, say(words, "copy"), async function () {
      try {
        await navigator.clipboard.writeText(String(shown));
        if (!part.closed) note(part, say(words, "copied"));
      } catch (err) {
        // No permission, or a page that is not on https. Select it, so that one press copies it.
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = root.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        note(part, say(words, "copy_self"));
      }
    }, "quiet");
    return [code, buttons(part, copy), qrOf(part, shown, say(words, "qr", { code: shown }))];
  }

  function qrOf(part, text, label) {
    let picture = null;
    try {
      picture = part.core.qr(text);
    } catch (err) {
      return null; // the code itself is on the page
    }
    if (!picture) return null;
    picture.setAttribute("role", "img");
    picture.setAttribute("aria-label", label);
    return make("div", { class: cls(part, "qr") }, picture);
  }

  /* ---------- purchase ----------

     A gift card, a prepaid code, a pack or a plan, from its link (#g=).
     Print puts is-printing on the root and c-printing on the html element until it is done, for the site's print styles.
     Told to opts.on: "loaded", "cancelled". */

  function purchase(core, el, token, options) {
    const part = begin("purchase", core, el, options);
    const key = token || core.token("g");
    let now = null;
    let shown = null;
    let timer = null;
    let money = null;    // the prices and what was paid
    drawFoot(part);
    part.reload = function () { return load(null); };
    part.offs.push(function () { clearTimeout(timer); });
    part.offs.push(core.on("line", function () { if (now && hasPlace()) refresh(); }));
    const seen = function () { if (!document.hidden && now && hasPlace()) refresh(); };
    document.addEventListener("visibilitychange", seen);
    part.offs.push(function () { document.removeEventListener("visibilitychange", seen); });
    onPrint(part, function () { return now && now.purchase.kind === "gift" ? money : null; });
    if (key) load(part.opts.focus ? "title" : null);
    else drawNoLink(part, null);
    return handle(part, { refresh: function () { return key ? load(null) : null; } });

    async function load(focus) {
      if (!now) loading(part);
      const answer = await look(part, function () { return core.purchase.get(key); });
      if (!answer) return;
      if (!answer.ok) {
        if (now && !["expired", "not_found"].includes(answer.error.code)) return again(); // keep the code on the page
        return drawNoLink(part, answer.error);
      }
      loaded(part);
      const next = JSON.stringify([answer.purchase, answer.vouchers]);
      const isSame = next === shown;
      now = answer;
      shown = next;
      if (!isSame && !part.panel) draw(focus);
      if (!isSame) tell(part, "loaded", { purchase: answer.purchase, vouchers: answer.vouchers });
      again();
    }

    function refresh() {
      clearTimeout(timer);
      return load(null);
    }

    /* A code that is in the live line is looked up again while the page can be seen. */
    function again() {
      clearTimeout(timer);
      if (hasPlace()) timer = setTimeout(function () { if (!document.hidden) load(null); }, LOOK_AGAIN);
    }

    function hasPlace() {
      return ((now || {}).vouchers || []).some(function (voucher) { return voucher.place && voucher.place.status !== "ready"; });
    }

    function draw(focus) {
      const bought = now.purchase;
      const vouchers = now.vouchers || [];
      const hadFocus = part.body.contains(document.activeElement);
      part.root.setAttribute("data-status", bought.status);
      part.root.setAttribute("data-kind", bought.kind);
      const isPaid = bought.status === "paid";
      const words = sayState(part, "status_" + bought.status);
      money = isPaid ? pairs(part, "money", quoteRows(part, bought.quote).concat([moneyRow(part, say(part, "paid"), bought.paid)])) : null;
      clearBody(part, [
        title(part, say(part, WORDS.purchase["title_" + bought.kind] ? "title_" + bought.kind : "title_code")),
        paragraph(part, "state", words),
        about(bought),
        isPaid ? vouchers.map(voucherBox) : null,
        isPaid ? kindWords(bought, vouchers) : null,
        money,
        buttons(part, [
          isPaid && vouchers.some(function (voucher) { return voucher.shown || voucher.code; }) ? button(part, say(part, "print"), function () { printPart(part); }, "quiet") : null,
          now.canCancel ? button(part, say(part, "cancel"), openCancel, "quiet") : null
        ])
      ].reduce(function (all, one) { return all.concat(one); }, []));
      if (focus || hadFocus) focusOn(part.titleNode);
    }

    function about(bought) {
      const detail = bought.detail || {};
      if (bought.kind !== "gift") return null;
      const service = detail.serviceId ? serviceOf(core, detail.serviceId) : null;
      const total = detail.amountCents || (bought.quote || {}).totalCents;
      const to = detail.to || {};
      const isLater = detail.deliverAt && detail.deliverAt > core.time.now();
      return make("div", { class: cls(part, "about") }, [
        paragraph(part, "worth", service ? say(part, "worth_service", { name: service.name }) : total ? say(part, "worth", { amount: cash(part, total) }) : null),
        to.name ? paragraph(part, "to", say(part, "sent_to", { name: to.name })) : null,
        (detail.from || {}).name ? paragraph(part, "from", say(part, "from", { name: detail.from.name })) : null,
        paragraph(part, "message", detail.message),
        bought.status === "paid" && (isLater || to.email) ? paragraph(part, "deliver", isLater ? say(part, "deliver", { day: dayText(core, detail.deliverAt) }) : say(part, "delivered", { email: to.email })) : null
      ]);
    }

    function voucherBox(voucher) {
      const code = voucher.shown || voucher.code;
      const isActive = !voucher.status || voucher.status === "active";
      const name = (voucher.item || {}).name || voucher.serviceName;
      const left = typeof voucher.usesLeft === "number" && isActive ? (voucher.usesLeft === 1 ? say(part, "use") : say(part, "uses", { left: voucher.usesLeft })) : null;
      return make("div", { class: cls(part, "voucher") + (isActive ? "" : " is-off"), "data-status": voucher.status || "active" }, [
        name && now.purchase.kind !== "gift" ? heading(part, 1, name, "part-title") : null,
        isActive ? null : paragraph(part, "state", say(part, WORDS.purchase[voucher.status] ? voucher.status : "void")),
        isAmount(voucher.balanceCents) ? paragraph(part, "balance", say(part, "balance", { amount: cash(part, voucher.balanceCents) })) : null,
        paragraph(part, "left", left),
        voucher.place ? paragraph(part, "place", placeWords(voucher.place)) : null
      ].concat(code && isActive ? codeBox(part, code).concat(paragraph(part, "hint", say(part, "show")))
        : !code && voucher.hint ? paragraph(part, "hint", say(part, "hint", { hint: voucher.hint })) : []).concat(
        voucher.expiresAt ? paragraph(part, "until", say(part, "until", { day: dayText(core, voucher.expiresAt) })) : []));
    }

    function placeWords(place) {
      if (place.status === "working") return say(part, "place_working");
      if (place.status === "ready") return say(part, "place_ready");
      if (!place.ahead && !place.waitMinutes) return say(part, "in_line_now");
      return say(part, place.ahead ? "in_line" : "in_line_one", { ahead: place.ahead, minutes: place.waitMinutes || 0 });
    }

    /* Packs and plans live in the account, not in a code (unless the shop sells them as one). */
    function kindWords(bought, vouchers) {
      if (vouchers.length || !["pack", "plan"].includes(bought.kind)) return null;
      const pack = (core.shop.packs || []).find(function (one) { return one.id === (bought.detail || {}).packId; });
      return make("div", {}, [
        paragraph(part, "state", say(part, bought.kind, { count: pack ? pack.count : "" })),
        buttons(part, pageLink(part, "account", say(part, "to_account")))
      ]);
    }

    function openCancel(opener) {
      const panel = openPanel(part, opener, say(part, "cancel_title"));
      const paid = now.purchase.paid;
      askFirst(part, panel, {
        ask: isAmount(paid) ? say(part, "cancel_ask", { amount: cash(part, paid) }) : say(part, "cancel_ask_plain"), yes: say(part, "cancel_yes"), no: say(part, "cancel_no")
      }, function () { return core.purchase.cancel(key); }, async function (answer) {
        closePanel(part, false);
        tell(part, "cancelled", { purchase: answer.purchase || null });
        await load("title");
        note(part, say(part, "cancelled"));
      });
    }
  }

  /* ---------- gift: what the person who got it sees ----------

     opts: code   the gift card's code. Without it the link the page was opened with is read (#c=)
     Told to opts.on: "loaded". */

  function gift(core, el, options) {
    const part = begin("gift", core, el, options);
    const code = part.opts.code || core.token("c");
    drawFoot(part);
    part.reload = function () { return load(); };
    if (code) load();
    else drawNoLink(part, null);
    return handle(part, { refresh: function () { return code ? load() : null; } });

    async function load() {
      loading(part);
      const answer = await look(part, function () { return core.gift.open(code); });
      if (!answer) return;
      // A wrong code is a link that does not work, here where nobody types it.
      if (!answer.ok) return drawNoLink(part, answer.error.code === "gift_invalid" ? Object.assign({}, answer.error, { code: "not_found" }) : answer.error);
      loaded(part);
      draw(answer);
      if (part.opts.focus) focusOn(part.titleNode);
      tell(part, "loaded", {});
    }

    function draw(card) {
      const from = nameOf(card.from);
      const to = nameOf(card.to);
      const service = card.service ? (typeof card.service === "string" ? (serviceOf(core, card.service) || { name: card.service }).name : card.service.name) : null;
      const shown = card.shown || code;
      part.root.setAttribute("data-design", card.design || "plain");
      clearBody(part, [
        title(part, from ? say(part, "title", { from: from }) : say(part, "title_plain")),
        to ? paragraph(part, "to", say(part, "to", { name: to })) : null,
        paragraph(part, "message", card.message),
        signature(part, card.sign, say(part, "sign", { from: from || "" })),
        paragraph(part, "worth", service ? say(part, "worth_service", { name: service }) : isAmount(card.balanceCents) ? say(part, "worth", { amount: cash(part, card.balanceCents) }) : say(part, "empty"))
      ].concat(codeBox(part, shown), [
        paragraph(part, "hint", say(part, "show")),
        card.expiresAt ? paragraph(part, "until", say(part, "until", { day: dayText(core, card.expiresAt) })) : null,
        buttons(part, button(part, say(part, "print"), function () { printPart(part); }, "quiet"))
      ]));
    }
  }

  function nameOf(person) {
    return person && typeof person === "object" ? person.name || null : person || null;
  }

  /* A signature drawn with a finger: strokes of points from 0 to 1000. */
  function signature(part, strokes, label) {
    if (!Array.isArray(strokes) || !strokes.length) return null;
    const NS = "http://www.w3.org/2000/svg";
    const picture = document.createElementNS(NS, "svg");
    picture.setAttribute("viewBox", "0 0 1000 1000");
    picture.setAttribute("role", "img");
    picture.setAttribute("aria-label", label);
    strokes.forEach(function (stroke) {
      const points = (Array.isArray(stroke) ? stroke : []).filter(function (point) { return Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]); });
      const drawn = document.createElementNS(NS, "polyline");
      drawn.setAttribute("points", points.map(function (point) { return point[0] + "," + point[1]; }).join(" "));
      drawn.setAttribute("fill", "none");
      drawn.setAttribute("stroke", "currentColor");
      drawn.setAttribute("stroke-width", "8");
      drawn.setAttribute("stroke-linecap", "round");
      picture.appendChild(drawn);
    });
    return make("div", { class: cls(part, "sign") }, picture);
  }

  /* Marks the part and the page while the print window is open, so that a site can print the part alone. */
  /* Leaves one thing off the paper, however the page is printed: a gift is handed over without its receipt.
     `which` gives the element, or null. It is taken out of the page, because hiding it is up to the site's styles. */
  function onPrint(part, which) {
    let gone = null;
    let place = null;
    const before = function () {
      gone = which();
      if (!gone || !gone.isConnected) return;
      place = document.createComment("");
      gone.replaceWith(place);
    };
    const after = function () {
      if (place && place.isConnected) place.replaceWith(gone);
      place = null;
    };
    root.addEventListener("beforeprint", before);
    root.addEventListener("afterprint", after);
    part.offs.push(function () {
      root.removeEventListener("beforeprint", before);
      root.removeEventListener("afterprint", after);
    });
  }

  function printPart(part) {
    const page = document.documentElement;
    const after = function () {
      page.classList.remove("c-printing");
      part.root.classList.remove("is-printing");
      root.removeEventListener("afterprint", after);
    };
    part.offs.push(after);
    root.addEventListener("afterprint", after);
    page.classList.add("c-printing");
    part.root.classList.add("is-printing");
    root.print();
  }

  /* ---------- pay link ----------

     opts: token   the pay link's token. Without it the link the page was opened with is read (#p=)
     Told to opts.on: "loaded", "tip", "paid". */

  function paylink(core, el, options) {
    const part = begin("paylink", core, el, options);
    const token = part.opts.token || core.token("p");
    let shown = null;
    let choice = null; // { cents } once the customer chose
    let step = null;   // the payment step, while it is open
    drawFoot(part);
    part.reload = function () { return load(part.opts.focus ? "title" : null); };
    if (token) part.reload();
    else drawNoLink(part, null);
    return handle(part);

    function endStep() {
      if (!step) return;
      step.destroy();
      part.kids.delete(step);
      step = null;
    }

    async function load(focus) {
      endStep();
      loading(part);
      const answer = await look(part, function () { return core.pay.link(token); });
      if (!answer) return;
      if (!answer.ok) return drawNoLink(part, answer.error);
      loaded(part);
      shown = answer;
      tell(part, "loaded", { payment: answer.payment });
      if (answer.paid || GOOD.includes((answer.payment || {}).status)) return drawPaid(readable(answer.message), focus);
      if ((answer.tips || []).length) return drawTips(focus);
      drawStep(0, null, focus);
    }

    /* One heading: what is paid for, unless the site has a title of its own. */
    function head() {
      const what = isNamed() ? shown.summary[0].label : null;
      return title(part, what ? say(part, "title_for", { what: what, shop: core.shop.name }) : say(part, "title", { shop: core.shop.name }));
    }

    function isNamed() {
      const own = part.opts.text || {};
      return (own.title === undefined || own.title_for !== undefined) && !!((shown.summary || [])[0] || {}).label;
    }

    /* The heading has said what it is, so the one amount is only "To pay". With a tip there are two, by their names. */
    function rowsToPay(rows) {
      return isNamed() && (rows || []).length === 1 ? [Object.assign({}, rows[0], { label: say(part, "total") })] : rows;
    }

    function summary(rows) {
      return pairs(part, "money", summaryRows(part, rows));
    }

    function drawPaid(words, focus) {
      endStep();
      part.root.setAttribute("data-status", "paid");
      clearBody(part, [title(part, say(part, "title_paid", { shop: core.shop.name })), summary(shown.summary), paragraph(part, "state", words || say(part, "paid"))]);
      if (focus) focusOn(part.titleNode);
    }

    /* The amount without a tip: a tip chosen the last time the link was open is in the payment already. */
    function plainCents() {
      return shown.payment.amountCents - (shown.payment.tipCents || 0);
    }

    function drawTips(focus) {
      endStep();
      const base = plainCents();
      const before = choice ? choice.cents : shown.payment.tipCents || 0;
      const group = uid("tip");
      const line = errorLine(part);
      const other = make("input", { type: "text", inputmode: "decimal", autocomplete: "off", id: uid("tip-other"), class: cls(part, "tip-other"), "aria-label": say(part, "tip_amount") });
      const list = [{ cents: 0, words: say(part, "no_tip") }].concat(shown.tips.map(function (tip) {
        return { cents: tip.cents, words: say(part, "tip_line", { percent: tip.percent, amount: core.moneyExact(tip.cents) }) };
      }));
      const radios = list.map(function (tip) { return radio(tip.words, String(tip.cents)); });
      const own = radio(say(part, "tip_other"), "other");
      const known = list.findIndex(function (tip) { return tip.cents === before; });
      (known < 0 ? own : radios[known]).input.checked = true;
      if (known < 0) other.value = (before / 100).toFixed(2);
      const go = make("button", { type: "submit", class: cls(part, "button") + " " + cls(part, "button--main") });
      const form = make("form", { novalidate: true }, [
        make("fieldset", { class: cls(part, "tips") }, [make("legend", { text: say(part, "tip") })].concat(radios.map(function (one) { return one.box; }), own.box, other)),
        line, buttons(part, go)
      ]);
      other.addEventListener("input", function () { own.input.checked = true; words(); });
      form.addEventListener("change", words);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const cents = chosenCents();
        showProblem(line, cents === null ? say(part, "tip_bad") : "");
        if (cents === null) {
          other.setAttribute("aria-invalid", "true");
          other.setAttribute("aria-describedby", line.id);
          return focusOn(other);
        }
        choice = { cents: cents };
        tell(part, "tip", { cents: cents });
        drawStep(cents, go, "step");
      });
      clearBody(part, [head(), summary(rowsToPay([{ label: (shown.summary[0] || {}).label || say(part, "total"), cents: base }])), form]);
      words();
      if (focus) focusOn(part.titleNode);

      function radio(text, value) {
        const input = make("input", { type: "radio", name: group, value: value });
        return { input: input, box: make("label", { class: cls(part, "tip") }, [input, " ", make("span", { text: text })]) };
      }

      function chosenCents() {
        const on = form.querySelector("input:checked");
        if (!on || on.value !== "other") return on ? Number(on.value) : 0;
        const text = other.value.trim().replace(",", ".").replace(/^\$/, "");
        return /^\d{1,5}(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : null;
      }

      function words() {
        const cents = chosenCents();
        if (cents !== null) {
          showProblem(line, "");
          other.removeAttribute("aria-invalid");
          other.removeAttribute("aria-describedby");
        }
        radios.concat(own).forEach(function (one) { one.box.classList.toggle("is-chosen", one.input.checked); });
        go.textContent = say(part, "go", { amount: cash(part, base + (cents || 0)) });
      }
    }

    async function drawStep(tipCents, pressed, focus) {
      const start = function () { return core.pay.linkStart(token, tipCents); };
      const answer = pressed ? await press(part, pressed, start) : await look(part, start);
      if (!answer) return;
      if (!answer.ok) return refused(answer.error);
      if (!answer.payment) return drawPaid(readable(answer.message), "title");
      const place = make("div", {});
      const change = (shown.tips || []).length ? button(part, say(part, "change_tip"), function () { drawTips("title"); }, "quiet") : null;
      clearBody(part, [head(), place, change ? buttons(part, change) : null]);
      step = nest(part, pay(core, place, Object.assign({}, answer.payment, { summary: rowsToPay(answer.payment.summary) }), innerOpts(part, "pay", {
        what: "link", heading: false, focus: focus === "step", onRestart: function () { load("title"); },
        on: function (what, detail) {
          if (what === "lost" && change) change.parentNode.remove(); // there is nothing left to add a tip to
          tell(part, what, detail);
        }
      })));
      if (focus === "title") focusOn(part.titleNode);
      const result = await step.promise;
      if (!result || !result.ok || part.closed) return;
      if (change) change.parentNode.remove();
      if (result.status === "processing") return;
      shown = Object.assign({}, shown, { summary: answer.payment.summary });
      drawPaid(say(part, "thanks", { amount: cash(part, answer.payment.amountCents) }), "title");
    }

    /* A closed or changed link is over. Anything else can be tried again from the same page. */
    function refused(error) {
      drawNoLink(part, error);
      focusOn(part.titleNode);
    }
  }

  /* ---------- done: what was just booked, ordered or bought ----------

     result: the answer of core.pay.confirm(), or of a *.start that needed no payment.
     opts: token   the token of the booking, order or purchase (from the *.start), for the link to its page
           page    the page to link to, when it is not the one in shop.links
           calendar  as in manage */

  function done(core, el, result, options) {
    const part = begin("done", core, el, Object.assign({ focus: true }, options));
    const given = result || {};
    const isWaiting = given.status === "processing";
    const token = part.opts.token || given.token || null;
    const kind = given.booking ? "booking" : given.order ? "order" : "purchase";
    const row = given[kind] || {};
    const email = (row.contact || {}).email;
    part.root.setAttribute("data-kind", kind);
    const mail = email && core.mode === "live" && !isWaiting ? paragraph(part, "mail", say(part, "mail", { email: email })) : null;
    const draws = { booking: drawBooking, order: drawOrder, purchase: drawPurchase };
    clearBody(part, [title(part, isWaiting ? say(part, "processing_title") : titleOf()), isWaiting ? paragraph(part, "state", readable(given.message) || say(part, "processing")) : null].concat(draws[kind](), mail, links()));
    drawFoot(part, kind === "booking" ? ["hours", "policy"] : []);
    if (part.opts.focus) focusOn(part.titleNode);
    return handle(part);

    function titleOf() {
      if (kind === "order" && row.number) return say(part, "title_order_number", { number: row.number });
      if (kind === "purchase" && row.kind === "gift") return say(part, "title_gift");
      return say(part, "title_" + kind);
    }

    function drawBooking() {
      const facts = borrowed(part, "manage");
      return [
        whenLine(facts, row), linesList(part, row.lines), bookingFacts(facts, row),
        isWaiting ? null : pairs(part, "money", bookingMoney(facts, row, true)),
        formsNeeded() && !isWaiting ? paragraph(part, "forms", say(part, "forms")) : null
      ];
    }

    function formsNeeded() {
      return (row.lines || []).some(function (line) { return ((serviceOf(core, line.id) || {}).forms || []).length > 0; });
    }

    function drawOrder() {
      const at = row.readyAt || row.pickupAt;
      const isToday = at && core.time.parts(at).date === core.time.today();
      const words = at ? say(borrowed(part, "order"), isToday ? "pickup" : "pickup_day", { time: clock(core, at), day: dayText(core, at) }) : null;
      return [at ? make("p", { class: cls(part, "when") }, timeNode(at, words)) : null, linesList(part, row.lines),
        pairs(part, "money", paidRows())];
    }

    function drawPurchase() {
      const detail = row.detail || {};
      const to = detail.to || {};
      const isLater = detail.deliverAt && detail.deliverAt > core.time.now();
      const line = ((row.quote || {}).lines || [])[0];
      const known = (core.shop.packs || []).concat(core.shop.plans || []).find(function (one) { return one.id === (detail.packId || detail.planId); });
      return [
        paragraph(part, "what", line ? line.name : (known || {}).name),
        row.kind === "gift" && to.email && !isWaiting ? paragraph(part, "state", say(part, isLater ? "gift_later" : "gift_now", { email: to.email, day: isLater ? dayText(core, detail.deliverAt) : "" })) : null,
        pairs(part, "money", paidRows())
      ];
    }

    function paidRows() {
      const facts = borrowed(part, "order");
      return quoteRows(facts, row.quote).concat([moneyRow(facts, say(facts, "paid"), row.paid), isWaiting ? null : moneyRow(facts, say(facts, "due"), kind === "order" ? row.due : 0)]);
    }

    function links() {
      const pages = { booking: ["manage", "m"], order: ["order", "o"], purchase: ["gift", "g"] };
      const page = pages[kind];
      const href = part.opts.page && token ? part.opts.page + "#" + page[1] + "=" + encodeURIComponent(token) : pageOf(core, page[0], page[1], token);
      const names = { booking: "manage", order: "order", purchase: "purchase" };
      return make("div", { class: cls(part, "links") }, [
        kind === "booking" && !isWaiting && row.start ? calendarLink(borrowed(part, "manage"), row) : null,
        kind === "booking" && !isWaiting ? directionsLink(borrowed(part, "manage"), row) : null,
        href ? link(part, href, say(part, names[kind])) : null
      ]);
    }
  }

  /* The same part, speaking and drawing with another part's words, under its own class names. A sentence the site
     replaced for that other part (inner) or for this one counts here too. */
  function borrowed(part, name) {
    const words = Object.assign({}, WORDS[name], ((part.opts.inner || {})[name] || {}).text, part.opts.text);
    return Object.assign({}, part, { opts: Object.assign({}, part.opts, { text: words }) });
  }

  /* ---------- wait ----------

     opts: token    the token of the place on the list. Without it the link the page was opened with is read (#w=)
           onPick   (slot, wait) => ...  the customer picked one of the free times: start the booking with wait.lines
     Told to opts.on: "loaded", "left". */

  function wait(core, el, options) {
    const part = begin("wait", core, el, options);
    const token = part.opts.token || core.token("w");
    drawFoot(part, ["hours"]);
    part.reload = function () { return load(part.opts.focus); };
    if (token) part.reload();
    else drawNoLink(part, null);
    return handle(part, { refresh: function () { return token ? load(false) : null; } });

    async function load(focus) {
      loading(part);
      const answer = await look(part, function () { return core.wait.get(token); });
      if (!answer) return;
      if (!answer.ok) return drawNoLink(part, answer.error);
      loaded(part);
      draw(answer);
      if (focus) focusOn(part.titleNode);
      tell(part, "loaded", { wait: answer.wait });
    }

    function draw(answer) {
      const entry = answer.wait;
      const isOver = entry.status === "gone" || entry.status === "booked";
      // For one day, or for any day up to another one.
      const isSpan = !!entry.until && entry.until > entry.date;
      const words = { what: linesText(withNames(entry.lines)), day: dateText(core, entry.date), until: isSpan ? dateText(core, entry.until) : "" };
      const own = function (key) { return isSpan ? key + "_until" : key; };
      const free = answer.slots || [];
      const canPick = typeof part.opts.onPick === "function";
      part.root.setAttribute("data-status", entry.status);
      clearBody(part, [
        title(part, say(part, "title")), paragraph(part, "lines", say(part, own("asked"), words)),
        isOver ? paragraph(part, "state", say(part, entry.status)) : paragraph(part, "state", (!free.length && readable(answer.message)) || say(part, own(free.length ? "free" : "none"), words)),
        isOver || !free.length ? null : make("ul", { class: cls(part, "slots") }, free.map(function (slot) {
          const text = isSpan ? whenText(part, slot.start) : tied(slot.label) || clock(core, slot.start);
          return make("li", { class: cls(part, "slot") }, canPick ? button(part, text, function () { part.opts.onPick(slot, entry); }) : timeNode(slot.start, text));
        })),
        isOver ? null : buttons(part, button(part, say(part, "leave"), leave, "quiet"))
      ]);
    }

    function withNames(lines) {
      return (lines || []).map(function (line) { return Object.assign({}, line, { name: line.name || (serviceOf(core, line.id) || {}).name, options: [], variants: [] }); });
    }

    async function leave(node) {
      const answer = await press(part, node, function () { return core.wait.leave(token); });
      if (!answer) return;
      if (!answer.ok) return note(part, problemWords(part, answer.error));
      clearBody(part, [title(part, say(part, "title")), paragraph(part, "state", say(part, "gone"))]);
      part.root.setAttribute("data-status", "gone");
      focusOn(part.titleNode);
      tell(part, "left", {});
    }
  }

  /* ---------- the page behind the emailed links ----------

     One page of a site can hold them all. This picks the part for the link it was opened with:
     #p= a pay link, #m= a booking, #w= the waiting list, #o= an order, #g= a gift card or a code one bought, #c= a gift card one got, and the account for #in= or no link.
     opts: what every part takes, plus options for one of them under its name: { manage: {...}, account: {...} } */

  function fromLink(core, el, options) {
    const opts = options || {};
    let shown = null;
    const again = function () { if (markIn(location.hash)) show(); };
    // Another link to the page one is already on changes only the part after the #.
    root.addEventListener("hashchange", again);
    show();
    return {
      destroy: function () { root.removeEventListener("hashchange", again); shown.destroy(); },
      get name() { return shown.name; }
    };

    function show() {
      const mark = currentMark();
      const name = LINK_PARTS[mark] || "account";
      const own = Object.assign({}, opts, opts[name]);
      const made = name === "order" || name === "purchase" ? CoreParts[name](core, el, core.token(mark), own) : CoreParts[name](core, el, own);
      shown = { name: name, destroy: made.destroy };
    }
  }

  const LINK_PARTS = { p: "paylink", m: "manage", w: "wait", o: "order", g: "purchase", c: "gift", in: "account" };

  function markIn(hash) {
    const found = /^#(?:.*&)?(p|m|w|o|g|c|in)=/.exec(hash || "");
    return found ? found[1] : null;
  }

  /* Which link this page was opened with. The core takes the token out of the address and keeps it for the tab, so a
     look at the tokens alone can not tell a reload from someone who came back for their account. The history entry can:
     it survives a reload and the back button, and a new visit starts without it. */
  function currentMark() {
    const state = root.history.state;
    const kept = state && typeof state === "object" ? state.corePart : null;
    const mark = markIn(location.hash) || kept || null;
    if (mark && mark !== kept) root.history.replaceState(Object.assign({}, state, { corePart: mark }), "");
    return mark && LINK_PARTS[mark] ? mark : null;
  }

  const CoreParts = {
    pay: pay, manage: manage, pictures: pictures, account: account, order: order, purchase: purchase, gift: gift, paylink: paylink,
    times: times, fields: fields, problem: problem, done: done, wait: wait, fromLink: fromLink,
    /* The same parts for one core: make(core).pay(el, payment, opts). This is what core.parts is. */
    make: function (core) {
      const own = {};
      Object.keys(CoreParts).forEach(function (name) {
        if (name === "make" || name === "words") return;
        own[name] = function () { return CoreParts[name].apply(null, [core].concat(Array.from(arguments))); };
      });
      return own;
    },
    /* The words with their keys, for a site that wants to see what it can replace. */
    words: function (name) { return Object.assign({}, WORDS.every, WORDS[name]); }
  };

  root.CoreParts = CoreParts;
})(typeof globalThis !== "undefined" ? globalThis : this);
