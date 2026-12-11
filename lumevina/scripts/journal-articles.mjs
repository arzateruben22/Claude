// Lumevina — the Journal's articles (lumevina.com/journal/<slug>/), built into pages by scripts/build-product-pages.mjs.
//
// Each one answers a question people search for, in Evelyn's words, and leads to the products it talks about
// (their own pages link back here). Written Dec 11 2026 from the five product guides; Evelyn reads each one before
// it goes live and changes anything that isn't how she'd say it or what she sees in her room.
//
// Fields: slug (the address), title (what people search; the page's <h1> and <title>), description (Google's
// snippet, under ~155 characters), kicker (the small label), hook (the guide's own headline, kept as the opening),
// lede (the first paragraph), products (catalog ids: the first is the main one, with its photo and buy box),
// body (HTML: h2 sections), faq ([question, answer] pairs, plain text), published / updated (YYYY-MM-DD).

export const AUTHOR = {
  name: "Evelyn Romero",
  title: "Licensed esthetician and acne specialist",
  where: "Lumevina Aesthetics Spa, Woodland Hills",
};

// headline: the guide's own title on the page and its cards, in the journal's voice ("Squeaky Clean Isn't Clean").
// title stays the plain words people search for: it is the page's <title> and Google's headline.
// Rewritten Dec 11 2026 against Evelyn's playbook answers (knowledge/routine.md, client-questions/, concerns/,
// hard-lines.md) and her product guide: nothing here may contradict them, promise results or call a reaction normal.
// photos: up to two { src, alt, w, h, by, byUrl, url, unsplashId } that fill the <!--photo:0--> and <!--photo:1--> slots in body
// (free-license stock, credited under each). A slot with no photo is left out.
// Where she hasn't decided yet (mandelic morning or night; where patches go), the guide sends the reader to her.

export const ARTICLES = [
  {
    slug: "face-feels-tight-after-washing",
    headline: "Squeaky Clean Isn't Clean: Why Your Face Feels Tight After Washing",
    title: "Why your face feels tight after washing (and the gentle cleanser I use for acne-prone skin)",
    short: "Why your face feels tight after washing",
    description: "That tight, squeaky feeling after washing isn't “clean.” Why it happens, how to wash acne-prone skin gently, and the cleanser I use in my routines.",
    kicker: "Face wash",
    hook: "That tug when you smile",
    lede: "You've just washed your face. You smile at the mirror and your cheeks pull a little. If that feels like a normal morning, I'd take a look at the wash by your sink.",
    products: ["fr-ultra-gentle-cleanser", "fr-barrier-cream-cleanser"],
    published: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1560752683-ebd21f87048b?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYwfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A white bathroom sink in soft daylight", w: 1600, h: 1067,
        by: "Annie Spratt", byUrl: "https://unsplash.com/@anniespratt?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "3gB3_HgJQOg" },
      { src: "https://images.unsplash.com/photo-1760722974657-f64bce2f9cc5?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYwfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A stack of clean white towels", w: 1600, h: 1067,
        by: "Mads Leif Hansen", byUrl: "https://unsplash.com/@mads_leif_hansen?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "qPNgpYUCW0c" },
    ],
    body: `
<h2>Is tight the same as clean?</h2>
<p>A lot of my clients tell me they like that squeaky, tight feeling after washing because it means their face is really clean. It usually means something else: the wash took off more than dirt and oil. It also took some of the oils and water your skin keeps for itself.</p>
<p>When that happens twice a day, skin can feel dry and oily at the same time: tight after you wash, shiny by lunch. For acne-prone skin that's a frustrating loop, and it makes the products that actually treat breakouts harder to put up with.</p>

<!--photo:0-->
<h2>What makes a wash too harsh?</h2>
<ul>
  <li><strong>Strong foaming cleansers.</strong> Lots of foam can feel thorough, but many high-foam washes use stronger cleansing ingredients (sulfates are the best-known) that can leave skin stripped.</li>
  <li><strong>Hot water.</strong> It feels nice, but it pulls more oil off than lukewarm water does.</li>
  <li><strong>Scrubbing.</strong> Washcloths, brushes and gritty scrubs add friction on skin that's already irritated by breakouts.</li>
  <li><strong>Washing too often.</strong> Morning and night is plenty. Wash after a workout, but don't over-cleanse.</li>
  <li><strong>Asking your wash to treat your acne.</strong> Unless I've given you an active wash on purpose, your cleanser's job is to clean. Your treatment products do the rest.</li>
</ul>

<h2>How do I wash acne-prone skin?</h2>
<ol>
  <li>Wet your face with lukewarm water.</li>
  <li>Use a nickel-size amount of your cleanser.</li>
  <li>Massage it in with your fingertips, including around the hairline and jaw where breakouts like to hide.</li>
  <li>Rinse well, then pat dry with a clean towel. Don't rub.</li>
  <li>Go straight on to your toner and the rest of your routine.</li>
</ol>
<p>At night, double cleanse if you wore makeup or SPF: the first wash takes them off, the second one cleans your skin.</p>

<h2>Which cleanser do I use?</h2>
<p>For oily and combination skin, the <strong>Face Reality Ultra Gentle Gel Cleanser</strong> is the one in my routines. It's a sulfate-free antioxidant gel that's acne-safe, takes off makeup and the day's oil, and works morning and night. My tip: you can use it as your first cleanse to remove makeup.</p>
<p>If your skin runs dry or normal, I usually use the <strong>Barrier Balance Creamy Cleanser</strong> instead. Either way, a 6 oz cleanser lasts about 3 to 4 months.</p>

<h2>When is it more than your cleanser?</h2>
<p>If your skin still feels tight, or it burns or stings after you switch, message me right away. It's usually something else in your routine, like an exfoliant or too many active products at once, and I'd rather change it now than have you wait for your next visit. I look at the whole routine, not just one bottle.</p>

<!--photo:1-->
<h2>So… is switching worth it?</h2>
<p>If your face pulls every time you smile, yes. A gentle wash should leave you clean, without the tug. And if your face already feels good after you wash it, keep the wash you have. There's no reason to switch something that's working.</p>
`,
    faq: [
      ["Is it bad if my face feels tight after washing?", "It's a sign the wash is taking off more of your skin's own oils than it needs to. A gentler wash and lukewarm water are the first things I'd change. If it burns or stings, message me."],
      ["Can a gentle cleanser clean acne-prone skin well enough?", "Yes. A face wash only needs to remove oil, sweat, makeup and sunscreen. Treating breakouts is the job of the products you use after it."],
      ["How often should I wash my face if I have acne?", "Morning and night, plus after a workout. Washing more often than that tends to irritate skin rather than clear it."],
      ["Does Face Reality Ultra Gentle Gel Cleanser remove makeup?", "Yes. It removes makeup, and it works well as the first cleanse at night."],
    ],
  },

  {
    slug: "mandelic-acid-5-vs-8",
    headline: "Moving On Up: 5% vs 8% Mandelic Acid",
    title: "5% vs 8% mandelic acid: when to move up",
    short: "5% vs 8% mandelic acid",
    description: "On 5% mandelic serum and wondering about 8%? What mandelic acid does, how I decide when you move up, how to use it, and what not to mix with it.",
    kicker: "Serum",
    hook: "Those little chin bumps. Still.",
    lede: "You've stuck with the 5% serum. Your skin feels calm, but the bumps on your chin are still there. Here's how I decide when it's time for 8%.",
    products: ["fr-8pct-mandelic-serum", "fr-5pct-mandelic-serum"],
    published: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1515521761069-02158f96cac7?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Sheer white curtains with warm sun coming through", w: 1600, h: 1067,
        by: "Tycho Atsma", byUrl: "https://unsplash.com/@tychoa?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "Zw7RTlb43xc" },
      { src: "https://images.unsplash.com/photo-1589137081110-aa454195e447?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A small desk calendar on white linen", w: 1600, h: 1067,
        by: "Syh", byUrl: "https://unsplash.com/@sarch?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "wxSH2vo0si8" },
    ],
    body: `
<h2>What is mandelic acid?</h2>
<p>Mandelic acid is an alpha hydroxy acid (an AHA), like glycolic acid, but with a bigger molecule. Because it's bigger, it works its way into skin more slowly, so it tends to be gentler. That's why I like it for acne-prone skin.</p>
<p>It helps loosen the dead skin cells that build up and clog pores, and it can help reduce the red and brown marks breakouts leave behind.</p>

<!--photo:0-->
<h2>Which strength do you start on?</h2>
<p>I start you on the strength that fits your skin, usually the lowest. For dry or normal skin that's often 5%. Oily and combination skin may start higher, depending on how your skin handles it.</p>

<h2>When do you move up to 8%?</h2>
<p>Moving up a strength is my call, and here's what I look for:</p>
<ul>
  <li>You've used your serum consistently for a few weeks.</li>
  <li>No stinging, and no flaking.</li>
  <li>The rest of your routine is gentle: your cleanser, toner, moisturizer and SPF every morning.</li>
</ul>
<p>If that sounds like you, bring it up at your next visit or message me, and we'll decide together.</p>

<h2>How do you use it?</h2>
<ol>
  <li>Wash and pat dry, then your toner.</li>
  <li>Apply your mandelic serum at the step we set for your routine. Not sure whether yours is a morning or a night step? Message me and I'll tell you exactly where it goes.</li>
  <li>Then eye gel and moisturizer.</li>
  <li>In the morning, finish with SPF. Every active makes you burn more easily, so this step isn't optional.</li>
</ol>
<p>Start a few days a week and build up as your skin allows. If it ever burns or stings, or your skin feels sensitive, stop and message me.</p>

<h2>What shouldn't you mix it with?</h2>
<ul>
  <li><strong>Retinol or retinal.</strong> Never on the same night as an acid. If you're on a prescription retinoid, message me before you start mandelic.</li>
  <li><strong>Other exfoliants.</strong> Two exfoliants don't go on the same night, and that includes scrubs and peel pads.</li>
  <li><strong>Before a facial.</strong> Pause it 3 to 5 days before your facial. Afterward, wait 2 or 3 days before going back to it, and about a week after a peel, dermaplaning or microchanneling.</li>
  <li><strong>Freshly treated or waxed skin.</strong> Nothing active goes on skin that was just treated or waxed.</li>
</ul>

<h2>This may not be the right time for 8% if you:</h2>
<ul>
  <li>Still feel any stinging or see flaking on your current strength.</li>
  <li>Just started a new product, or just had a facial or peel.</li>
  <li>Have deep, painful bumps or breakouts that scar. Those need a plan, not a stronger serum, so let's look at your skin together. Sometimes that plan includes a dermatologist.</li>
</ul>

<!--photo:1-->
<h2>So… is moving up worth it?</h2>
<p>When your skin is ready, it can be. When it isn't, more exfoliation doesn't mean faster results. I tell everyone to give a routine 90 days to start seeing real results, and it depends on your skin and how consistent you are. The right strength is the one your skin handles every day.</p>
`,
    faq: [
      ["Is 8% mandelic acid stronger than 5%?", "Yes. It has more mandelic acid, so it exfoliates more. I move clients up after a few weeks with no stinging or flaking."],
      ["How long should I use 5% mandelic acid before 8%?", "At least a few weeks of consistent use, with no stinging or flaking. Moving up is something we decide together."],
      ["Can I use mandelic acid every day?", "Start a few days a week and build up as your skin allows. If it burns, stings or your skin feels sensitive, stop and message me."],
      ["Do I need sunscreen with mandelic acid?", "Yes. SPF 30 or higher every morning: acids make your skin burn more easily."],
      ["Can I use mandelic acid with retinol?", "Not on the same night. Never put a retinol or retinal on the same night as an acid. If you're on a prescription retinoid, message me first."],
    ],
  },

  {
    slug: "hydrating-toner-acne-prone-skin",
    headline: "The Thirst Is Real: Why Every Routine I Build Has a Toner",
    title: "Do you need a hydrating toner? When acne-prone skin feels dry",
    short: "Do you need a hydrating toner?",
    description: "Why I put a hydrating toner in every acne routine, how to use it, and which one fits oily, combination or dry skin.",
    kicker: "Toner",
    hook: "Does your face cream need a hand?",
    lede: "Face wash off. Face cream on. Done? Not in my routines. Here's why a toner always comes right after you wash.",
    products: ["fr-moisture-balance-toner", "fr-soothing-radiance-toner"],
    published: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1592296429945-93008c7e5a59?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Green leaves with water droplets on a white surface", w: 1600, h: 1067,
        by: "okeykat", byUrl: "https://unsplash.com/@okeykat?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "tgxqpsVG-0A" },
      { src: "https://images.unsplash.com/photo-1626436628995-6d12a6fb115b?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A glass of water and an apple on linen", w: 1600, h: 1067,
        by: "Camille Brodard", byUrl: "https://unsplash.com/@kmile_ch?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "BnDFlf6Mbj4" },
    ],
    body: `
<h2>Aren't toners the stinging stuff?</h2>
<p>A lot of people remember toner as the alcohol-heavy liquid you wiped on after washing. The toners I use are the opposite: thin, watery layers that put hydration back in before the rest of your routine.</p>

<!--photo:0-->
<h2>Why is it in every routine I build?</h2>
<p>Acne products work, but many of them dry skin out. Mandelic and other acids, acne meds and retinoids can leave skin feeling tight or dull, even when it's oily. That's dehydration: skin short on water, not necessarily on oil.</p>
<p>A hydrating toner puts that water back right after you wash, so your serum and moisturizer go on comfortable skin. That's why, morning and night, my routines go: cleanser, toner, then everything else.</p>

<h2>Which toner fits your skin?</h2>
<p>For oily and combination skin, it's usually the <strong>Face Reality Moisture Balance Toner</strong>. It's made to replenish hydration and help hold in moisture, and my tip is to use it on dehydrated skin to fight the dryness from your acne products.</p>
<p>For dry or normal skin, I usually use the <strong>Soothing Radiance Toner</strong> instead.</p>

<h2>How do you use it?</h2>
<ol>
  <li>Wash and pat your face until it's just damp.</li>
  <li>Apply the toner as the label directs. Pressing it in with clean hands wastes less than a cotton pad.</li>
  <li>Follow with your serum, eye gel and moisturizer, thin to thick, and SPF in the morning.</li>
</ol>

<h2>Message me first if:</h2>
<ul>
  <li>Your acne products are leaving you flaky, red or peeling.</li>
  <li>Anything burns or stings.</li>
  <li>Your skin is still dry after you add hydration.</li>
</ul>
<p>Dryness like that can mean a product is too strong or used too often. A toner isn't the fix for that, and I'd rather adjust your routine first.</p>

<!--photo:1-->
<h2>So… is a toner worth it?</h2>
<p>In my routines, yes. It's a small step, but hydrated skin is usually more comfortable with acne treatments, which makes it easier to stay consistent. And consistency is what gets results.</p>
`,
    faq: [
      ["Do I need a toner if I have acne?", "In every routine I build, a toner comes right after you wash. A hydrating one helps with the dryness acne products can cause."],
      ["Can oily skin be dehydrated?", "Yes. Oil and water are different things. Skin can make plenty of oil and still be short on water, especially when you use drying acne products."],
      ["When do I apply toner in my routine?", "Right after washing, morning and night, before your serum and moisturizer."],
      ["Which toner is right for my skin?", "For oily or combination skin I usually use the Moisture Balance Toner, and for dry or normal skin the Soothing Radiance Toner. Ask me if you're not sure."],
    ],
  },

  {
    slug: "how-to-use-pimple-patches",
    headline: "Hands Off: How to Use Pimple Patches (and When to Skip Them)",
    title: "How to use pimple patches (and when they don't help)",
    short: "How to use pimple patches",
    description: "Hydrocolloid pimple patches work best on spots with a white head. How to put them on, how long to leave them, and when to message me instead.",
    kicker: "Spot patches",
    hook: "Step away from the mirror",
    lede: "One spot. Three trips past the mirror. If it has a white tip and your fingers keep finding it, I'd put a patch on it and call it a night.",
    products: ["fr-invisiclear"],
    published: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1564019472017-b51398323027?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Soft white pillows on an unmade bed", w: 1600, h: 1067,
        by: "Priscilla Du Preez", byUrl: "https://unsplash.com/@priscilladupreez?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "LpZMZXXpRcM" },
      { src: "https://images.unsplash.com/photo-1611668190893-5131136df0a8?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A warm bedside lamp beside white pillows at night", w: 1600, h: 1067,
        by: "samira sadeqi", byUrl: "https://unsplash.com/@samisa?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "ur4desGm6vY" },
    ],
    body: `
<h2>What does a pimple patch do?</h2>
<p>Most pimple patches are made of hydrocolloid, a material first used to cover wounds. It soaks up fluid and keeps the spot covered. On a pimple, that means it can help draw out what's near the surface and help it flatten, and it keeps your fingers, your pillowcase and the day's dirt off it.</p>
<p>Honestly, that second part matters just as much. Never pick, squeeze or pop: picking is what turns a pimple into a mark that sticks around. A patch makes it much harder to pick.</p>

<!--photo:0-->
<h2>When do patches work best?</h2>
<ul>
  <li><strong>Spots with a white or yellow head.</strong> There's fluid near the surface for the patch to absorb.</li>
  <li><strong>Spots you can't stop touching.</strong> Even if it doesn't come to a head, it keeps your hands off.</li>
</ul>

<h2>How do you put one on?</h2>
<ol>
  <li>Wash your face and dry the spot completely.</li>
  <li>A spot treatment goes on last, only on the spot. Keep moisturizer off that one spot so the patch can stick.</li>
  <li>Press it down for a few seconds, especially the edges.</li>
  <li>Leave it on as the pack directs, usually several hours or overnight.</li>
  <li>When it turns white or cloudy, peel it off slowly and use a fresh one if you need to.</li>
</ol>

<h2>Skip the patch and message me if:</h2>
<ul>
  <li>The bump is deep and sore with no head. Patches can't reach that deep.</li>
  <li>It's hot, painful or spreading. Send me a photo.</li>
  <li>You're breaking out all over. That needs a routine, not more patches.</li>
  <li>The same deep bumps keep coming back. We'll plan it together, and I'll bring in a dermatologist when it needs one.</li>
</ul>
<p>Blackheads and tiny closed bumps don't respond to patches either. They need the right exfoliant, and I'll pick that for you.</p>

<h2>Which patches do I keep on hand?</h2>
<p><strong>Face Reality invisiClear</strong>: professional-grade, transparent hydrocolloid patches that help drain and visibly flatten pimples and protect them from dirt. They're clear enough to wear during the day, and there are 24 in a pack.</p>

<!--photo:1-->
<h2>So… are pimple patches worth it?</h2>
<p>For the right spot, yes. They help a spot with a head flatten, and they keep your hands off it, which protects your skin from the marks picking leaves. Keep a pack in your bag for the spot you can't stop touching.</p>
`,
    faq: [
      ["Do pimple patches actually work?", "They work best on spots with a white head, where they absorb fluid and help the spot flatten. They also stop picking. They don't reach deep, painful bumps."],
      ["How long should I leave a pimple patch on?", "As the pack directs, usually several hours or overnight, until it turns white or cloudy."],
      ["When does a pimple patch go on in my routine?", "Last, and only on the spot. Keep moisturizer off that spot so the patch sticks."],
      ["Do pimple patches help cystic acne?", "No. Cysts are too deep for a surface patch. If a bump is deep, painful or keeps coming back, message me."],
    ],
  },

  {
    slug: "sunscreen-for-acne-prone-skin",
    headline: "Rain or Shine: Sunscreen for Acne-Prone Skin",
    title: "Sunscreen for acne-prone skin: how much and when",
    short: "Sunscreen for acne-prone skin",
    description: "How much sunscreen your face needs, when to put it on and reapply, and which ones I use for acne-prone skin. From a licensed esthetician in Woodland Hills.",
    kicker: "Sunscreen",
    hook: "The quick coffee that turned into lunch",
    lede: "You meant to be out for ten minutes. Now you're picking a table outside. That's the sort of day I'd put sunscreen on before the first stop.",
    products: ["fr-powdermineral-spf-50", "fr-brilliant-defense-50", "mx-spf-50-mineral-spf"],
    published: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1772550835513-6dce280e7f3f?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Café chairs and a table in bright sunlight", w: 1600, h: 1067,
        by: "Zhen Yao", byUrl: "https://unsplash.com/@rex_filmer?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "BQ58QRplx9U" },
      { src: "https://images.unsplash.com/photo-1718909603336-62fb533e6027?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A straw hat resting on a bed", w: 1600, h: 1067,
        by: "Michael Schofield", byUrl: "https://unsplash.com/@coachpotatoes?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "6Tiy9BBCRKM" },
    ],
    body: `
<h2>Why does sunscreen matter more with acne?</h2>
<p>It's the one product that protects everything else we're doing. Every active makes you burn more easily, and sun is what brings dark spots back.</p>
<ul>
  <li><strong>It helps keep acne marks from getting darker.</strong> The red and brown marks a breakout leaves behind darken in the sun.</li>
  <li><strong>It protects skin that's using acne treatments.</strong> Acids like mandelic, and retinoids, make skin more sensitive to sunlight.</li>
</ul>
<p>Here in the Valley, that's most days of the year.</p>

<!--photo:0-->
<h2>How much do you need?</h2>
<p>More than most people use: about two thin fingers' worth for your face and neck. Squeeze it along your index and middle fingers. Using less gives you less protection than the number on the bottle. Used properly, a 2 oz sunscreen on the face lasts about a month.</p>

<h2>When do you put it on?</h2>
<ol>
  <li>Every morning, rain or shine, as the last step of your routine.</li>
  <li>Don't forget your ears, neck and hairline.</li>
  <li>Reapply every two hours while you're outside, and after swimming or sweating.</li>
  <li>Sitting by a sunny window counts too: reapply if you're in a room with windows.</li>
</ol>
<p>At night, wash it off. Double cleanse if you wore SPF.</p>

<h2>What should you look for?</h2>
<ul>
  <li><strong>Broad spectrum, SPF 30 or higher.</strong> “Broad spectrum” means it protects against both UVA and UVB.</li>
  <li><strong>Mineral if your skin is sensitive, acne-prone or freshly treated.</strong></li>
  <li><strong>One you'll actually wear.</strong> The best sunscreen is the one you put on every single morning.</li>
</ul>

<h2>Which ones do I use?</h2>
<p>The SPFs in my routines are <strong>Face Reality PowerMineral SPF 50</strong>, <strong>Brilliant Defense SPF 50</strong> and the <strong>Mixi Skincare Mineral SPF 50</strong>. The ones I carry are the ones I trust, so ask me which fits you.</p>

<!--photo:1-->
<h2>So… is daily sunscreen worth it?</h2>
<p>Every single morning, yes. It protects your skin while your treatments work, and it helps keep the marks old breakouts leave from getting darker. Pick the one you like enough to wear on a regular Tuesday, not only at the beach.</p>
`,
    faq: [
      ["How much sunscreen should I put on my face?", "About two thin fingers' worth for the face and neck."],
      ["Does sunscreen cause breakouts?", "Some heavy formulas can. If your skin is acne-prone or sensitive, I lean mineral, and wash it off fully at night."],
      ["Do I need sunscreen if I'm inside all day?", "If you're in a room with windows, yes, and reapply. Light through glass can still darken acne marks."],
      ["How often should I reapply sunscreen?", "Every two hours while you're outside, and after swimming or sweating."],
      ["Does sunscreen help acne marks?", "It helps keep the red and brown marks from breakouts from getting darker. Raised or pitted scars need professional treatment, so ask me."],
    ],
  },
];
