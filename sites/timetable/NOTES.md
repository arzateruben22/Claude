# Why the code is the way it is

The longer explanations stand here and not in the scripts, so that no visitor downloads them. Each is under its file, with the name of the function it stands before; where a first sentence was short it is still there in the code.

## shop.js

- The file: Every fact of the shop, once: names, prices, minutes, hours, people, terms. The page, the booking and the owner's console all read from here. Prices are whole cents. Ids stay the same for good, even when a name changes. Layover Barbers is made up, and so is everything below. The page says so on every screen.

## shared.js

- The file: What the first screen and the page behind the emailed links both need: times and names in the shop’s words, the sheet that opens over the page, its form fields, the payment step, and the line that shows one visit. window.LayoverShared(core) gives them back. Nothing in here knows which page it is on.
- `bigTime`: The time in big figures: what a screen reader says, the digits one by one, and AM or PM.
- `MINE`: So that someone who booked yesterday finds it today without the email: when, who with and the key of its link. No name, no email. A visit leaves the list when it is over, canceled, or the shop does not know it any more. A signed-in client's next visits are kept too, wherever they were booked (theirs: true), until they sign out.
- `packWords`: "Five haircuts for $170 instead of $190. Any barber, no expiry."
- `first`: index.html has the first cut and the prices written out, so that the first frame is whole. They are a copy, and the owner can change a price in the console. So the device keeps them as they are now, and the few lines after the names in index.html put them in before the next first frame. owner.html keeps them too, the moment a price goes on the site.
- `fetched`: The other page is fetched the moment a finger goes down on a link to it, so that it is there when the finger lifts.
- `makeSheet`: One dialog for everything that opens over the page. The phone’s Back button undoes the last step and then closes it, like Close and Escape do. backTo() is where the keyboard goes when what opened it is gone.
- `opts`: fill(dialog) puts it together. more: { closed() }
- `back`: A step further inside the same sheet. undo() puts the one before back.
- `back`: Back to its first step, without undoing the others one by one.
- `check`: True when every field with a rule passes. If not, the first one that does not gets the keyboard.
- `dollars`: "45", "$45" and "45.00" are 4500 cents. "3,50", "1e3", "45.50" and anything outside the shop's limits are not an amount.
- `keepMe`: Only after something was really booked or bought, and only what the box said.
- `refuse`: An error that belongs to the whole form stands right above its button. more: buttons that lead on.
- `working`: One press, one call. The button says that it works, and can not be pressed again until the answer is in.
- `errorWords`: What a refusal means here, in the shop’s words. The core’s own sentence is fine for the rest.
- `payStep`: Drawn by the core: a labelled preview here, Stripe’s own field on a live site. This gives it the words, and the type and colors Stripe needs to know. The promise answers when it is paid, or when it can not be paid any more.
- `trip`: The time before the visit, the time in the chair, and out. The middle part is as long as the visit.
- `directions`: A made-up street has no map: the demo leads to the address on this site.
- `mailLine`: There is no email in a demo, so the page hands over the link that would have been in it.

## stage.js

- The file: The picture at the top. One photograph of the four chairs in daylight, relit in a fragment shader: what each lamp throws on the wall, the counter and the leather, its glow, the light the window gives by the hour of the time that is chosen, and the street in the mirrors. The words in the mirrors are real text in `#words`, a layer the size of the photograph that follows the camera, so they can be read, selected and pressed. Everything is measured in pixels of the photograph (1890 x 832).
- `aim`: Where the camera stands for a chair. On a wide screen all four are in view and it only leans towards the one that was picked; on a phone one mirror fills the width. The lamps stay under the bar and the headrest over the controls, whatever the height.
- `closer`: While a sheet is open the camera goes up to the mirror, in the part of the screen the sheet leaves free.
- `sky`: How high the sun stands over Fullerton at that minute of that day, and the light that makes: day, the low sun, dusk, the street lamps.
- `tick`: Draws only while something moves. At rest nothing is drawn and the battery is left alone.
- Lamps flicker on, as old ones do. With reduced motion they are simply on, the camera cuts, and nothing leans with the pointer.
- `webglcontextlost`: The phone took the graphics card back: the still picture with all lamps on takes its place.
- A sheet over a canvas: some browsers leave out the part of the canvas that a solid sheet hides and then take out the wrong part. So an open sheet is .999 opaque (page.css).

## sheets.js

- The file: What opens over the first screen: the services, the days, and the forms for a chair, the waiting list, five cuts and a gift card, each up to the money and past it. app.js hands in what they need. The choice stays its one object, so a sheet and the page can not disagree. A time is held from the moment the form is sent. Closing the sheet, or going back and changing something, lets it go again, so nobody blocks a chair with a form they gave up on.
- `me`: Asked for when the page opens, so that the sheet does not wait for it.
- `paidCut`: The first screen says "a paid cut" where the form will. Until the shop has answered, the device remembers which cuts a signed-in client has paid for, so that the price does not change under their eyes.
- `terms`: The policy in the shop’s own words, with every number from the quote.
- `OPEN`: What is at the card step is written down on this device, so that a reload there, or a tab closed there, does not cost them their time: the next time the page opens it gives the time back at once. A tab that is still at its card step holds a lock with the booking's name, and is left alone.
- `letGo`: Lets the time go that this form holds, at once and not after ten minutes. Money that came in at that very moment is never given up: the visit stands then, the confirmation opens, and the answer is true.
- `reopen`: The page opens and a card step was left unfinished, here or in a tab that is gone: the time is free again, and still the one chosen. The sentence says which it is, because someone else may have taken it meanwhile.
- `giftBox`: A gift card stays folded away until someone has one. A code that was typed counts, pressed "Use it" or not.
- `show`: The total follows the add-ons at once. What a gift card or a paid cut takes off comes from the shop a moment later.
- `taken`: Someone was faster, or the minutes ran out. The next times are buttons, and one press goes on with the same form.
- `finish`: Booked. The heading answers what people check: the time, and who with.
- `addOns`: An add-on that takes time only goes with the booking when the chair is free that much longer. The shop is asked for each one before it can be ticked, and again when it is.
- `free`: A form that still holds the chair would be told that it is taken.
- `wish`: One key for one wish: the same form sent twice is one booking, a changed one is a new one.
- `buy`: The form, then the payment step in its place. Back brings the form back as it was.
- `afterBank`: Some banks open a page of their own. back is what core.pay.resume() made of the return.

## app.js

- The file: The page: the days, the names, the dial, the button, and the lists under them. Everything the visitor has chosen is in one object, `choice`. What the shop answered for it is in `seen`. paint() draws the first screen from those two and from nothing else, so nothing of an earlier choice can stay behind. A time is only ever drawn from an opening the core returned. sheets.js has what opens over the page.
- `who`: choice.who is null for anyone, or one barber. With anyone, the dial has every time at least one chair has, and the lamps say which; with one barber it has theirs.
- `slotAt`: The dial stops at a time, not at a chair. It keeps the chair you were at when that one is free then, or takes the free one nearest to it.
- `paintDial`, `roll`: A row that scrolls, with the time in the middle taken: a thumb, a wheel, a mouse that drags it, the arrow keys. What a finger does is heard when the row rests, so that a long pull is one choice.
- `board`: What the four mirrors say, for stage.js: the time taken, who is free then too, when the others are next free, and why one is not.
- `topWords`: The small line over the time: "Free in 20 min", "Next opening", "You’re booked".
- `ask`: The question behind every look at the shop. A visit that is being moved does not stand in its own way.
- `price`: What the choice costs with this person, by the shop’s own rules. Null when they do not do it.
- `cost`: The same in words. A visit that a paid cut covers costs "a paid cut", and only its extras have a price. brief: for under a name, where there is room for two words.
- `shift`: The hours someone is in on a date: [from, to] in ms, or null. The shop’s own hours that day cut them short.
- `isOffered`: Moving keeps the price that was agreed, so a chair with another price is a new booking, and not offered. A paid cut covers the cut with anyone: there only the extras have a price to compare.
- `look`: why: "service", "day", "clock" or "taken": what made us ask, so that the block can say what happened.
- `soonest`: Nobody finishes in time: the soonest finish of the day, and a sentence that says so.
- `goToBlock`: From a price, a name or "Your usual": sets the choice and goes up to it. Back returns to where the visitor was.
- `pickSlot`: A slot of any day becomes the choice, with the day around it.
- `paint`: how: "words" leaves the color to the caller, "flood" lets it run in, anything else sets it at once.
- `keepFirst`: The first line and the prices as they are now go into the device's copy for the next first frame (shared.js).
- `showsMine`: A visit of their own comes before the next open chair: it is what they open the page for.
- `watchable`: The list takes someone for a day with nothing left, or for a person with nothing left on it. With openings all over the day there is nothing to wait for.
- `paintHours`: Days with the same hours stand together, and the next three weeks' odd days are named with their date.
- `weekOrder`: The week begins after the day the shop is closed, so that the lines run through.
- `paintWeek`: The next seven days as they will be: a day the shop is closed or closes early shows here as it does in the hours.
- `findUsual`: This device was here before: the same service with the same person, one tap away.
- `MOVE`: account.html sends someone here with their visit, because this is where the times are: the same lines, theirs first, and only the button does something else. The link’s token stays in this tab.
- `pickUp`: "Same again" from the account, or a time from the waiting list: the choice waits on this device for this page.
- `checkMine`: The shop is asked whether the visit this device remembers still stands, and where.
- `early`: A press made before this file was in (the page’s first lines listen for it): the button waits for the shop’s answer, the list of cuts opens now.
- ``: An early press on the button is not kept for later: it opens the time they came back to, or nothing.

## account.js

- The file: The page behind every link the shop emails, and the client’s own page. A visit, the sign-in and the client’s page are drawn here. A pay link, a gift card, what was bought and a place on the waiting list are the core’s own parts, with this page’s words. The link’s key is taken out of the address by the core; the history entry remembers which kind of link it was, so a reload shows the same thing again.
- `screen`: The shape every screen of this page has: the time in the barber's own mirror with only that lamp on, the buttons under it, and the rest beside it. Without a time the row of lamps stands over the words.
- `waiting`: Until the shop has answered: the name of the page and the place of the time. No word about waiting.
- `fromMemory`: A visit this device booked is drawn from what it remembers, and the shop's answer follows.
- `showVisit`: The time is what someone opens this link for, so it is the biggest thing on the page, in the same mirror they booked it in.
- `move`: The times are on the first screen, so that is where a visit is moved: the same lines, theirs first.
- `doneWords`: After: what was charged, what is on its way back, and where to.
- `kind`: A gift card is drawn by style.css; what is left on it is the thick part of its line.
- `credit`: Paid cuts stand on the card they were sold on: a circle for each, punched when it is used.
- ``: Another link to this same page only changes the part after the #. The core’s parts follow that by themselves, but only from one of theirs to another.
