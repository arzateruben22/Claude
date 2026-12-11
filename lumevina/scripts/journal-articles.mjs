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

export const ARTICLES = [
  {
    slug: "face-feels-tight-after-washing",
    title: "Why your face feels tight after washing (and the gentle cleanser I use for acne-prone skin)",
    short: "Why your face feels tight after washing",
    description: "That tight, squeaky feeling after washing isn't “clean.” Why it happens, how to wash acne-prone skin gently, and what to look for in a face wash.",
    kicker: "Face wash",
    hook: "That tug when you smile",
    lede: "You've just washed your face. You smile at the mirror and your cheeks pull a little. If that feels like a normal morning, I'd take a look at the wash by your sink.",
    products: ["fr-ultra-gentle-cleanser"],
    published: "2026-12-11",
    body: `
<h2>Tight isn't the same as clean</h2>
<p>A lot of my clients tell me they like that squeaky, tight feeling after washing because it means their face is really clean. It usually means something else: the wash took off more than dirt and oil. It also took some of the oils and water your skin keeps for itself.</p>
<p>When that happens twice a day, skin can feel dry and oily at the same time. It's tight after you wash, then shiny by lunch. For acne-prone skin that's a frustrating loop, and it makes the products that actually treat breakouts harder to put up with.</p>

<h2>What usually makes a wash too harsh</h2>
<ul>
  <li><strong>Strong foaming cleansers.</strong> Lots of foam can feel thorough, but many high-foam washes are made with stronger cleansing ingredients (sulfates are the best-known) that can leave skin stripped.</li>
  <li><strong>Hot water.</strong> It feels nice, but it pulls more oil off than lukewarm water does.</li>
  <li><strong>Scrubbing.</strong> Washcloths, brushes and gritty scrubs add friction on skin that's already irritated by breakouts.</li>
  <li><strong>Washing too often.</strong> Morning and night is plenty for most people. After a workout, a quick rinse or a gentle wash is enough.</li>
  <li><strong>Treating your wash like a treatment.</strong> If your serum or spot treatment does the heavy lifting, your cleanser doesn't need to.</li>
</ul>

<h2>How I'd wash acne-prone skin</h2>
<ol>
  <li>Wet your face with lukewarm water.</li>
  <li>Use a small amount of a gentle gel wash, about the size of a nickel.</li>
  <li>Massage it in with your fingertips for 30 to 60 seconds, including around the hairline and jaw where breakouts like to hide.</li>
  <li>Rinse well, then pat dry with a clean towel. Don't rub.</li>
  <li>Go straight on to the rest of your routine while your skin is still a little damp.</li>
</ol>
<p>If you wear makeup or sunscreen, wash twice at night: the first wash breaks down makeup and sunscreen, the second one cleans your skin.</p>

<h2>The wash I reach for: Face Reality Ultra Gentle Gel Cleanser</h2>
<p>This is the cleanser I keep coming back to for acne-prone skin. It's a sulfate-free antioxidant gel that removes makeup and the day's oil without that tight feeling afterward, and it's acne-safe. It works morning and night, and it's gentle enough to use as the first wash at night.</p>
<p>It doesn't treat breakouts on its own, and it isn't supposed to. It gets your skin clean and calm so the products that do treat breakouts, like a mandelic serum, can do their job without your skin already being irritated.</p>

<h2>What it gives you</h2>
<p>A face that feels clean and comfortable, not tight, every time you wash. That matters more than it sounds: skin that isn't stripped twice a day stays calmer, handles your treatment products better and is less likely to swing into dry, flaky patches. A nickel-size amount is all you need, so one bottle goes a long way. If your face already feels good after you wash it, finish the bottle you have. There's no reason to switch something that's working.</p>

<h2>When it's more than your cleanser</h2>
<p>If your skin still feels tight or stings after switching to a gentle wash, the cause may be something else in your routine, like a strong exfoliant, a retinoid, or too many active products at once. That's a good thing to bring to a visit. I look at the whole routine, not just one bottle.</p>
`,
    faq: [
      ["Is it bad if my face feels tight after washing?", "It's a sign the wash is taking off more of your skin's own oils than it needs to. It isn't dangerous, but over time it can leave skin dry, irritated and sometimes oilier. A gentler wash and lukewarm water usually fix it."],
      ["Can a gentle cleanser clean acne-prone skin well enough?", "Yes. A face wash only needs to remove oil, sweat, makeup and sunscreen. Treating breakouts is the job of the products you use after it."],
      ["How often should I wash my face if I have acne?", "Morning and night is enough for most people, plus a rinse or gentle wash after a workout. Washing more often tends to irritate skin rather than clear it."],
      ["Does Face Reality Ultra Gentle Gel Cleanser remove makeup?", "Yes. It removes makeup and impurities, and it works well as the first wash at night before a second cleanse."],
    ],
  },

  {
    slug: "mandelic-acid-5-vs-8",
    title: "5% vs 8% mandelic acid: when to move up",
    short: "5% vs 8% mandelic acid",
    description: "Started with 5% mandelic serum and still have bumps? How to tell when you're ready for 8%, how to use it, and what to avoid while you step up.",
    kicker: "Serum",
    hook: "Those little chin bumps. Still.",
    lede: "You've stuck with the 5% serum. Your skin feels calm, but the bumps on your chin are still there. That's when I'd talk about trying 8%.",
    products: ["fr-8pct-mandelic-serum", "fr-5pct-mandelic-serum"],
    published: "2026-12-11",
    body: `
<h2>What mandelic acid does</h2>
<p>Mandelic acid is an alpha hydroxy acid (an AHA), like glycolic acid, but with a bigger molecule. Because it's bigger, it works its way into skin more slowly, so it tends to be gentler. That's why I like it for acne-prone and sensitive skin, and for deeper skin tones that are more likely to get dark marks after irritation.</p>
<p>It helps loosen the dead skin cells that build up and clog pores. Over time that can mean fewer of those small, rough bumps, smoother texture, and help with the red or brown marks old breakouts leave behind.</p>

<h2>Why start with 5%</h2>
<p>Almost everyone I work with starts at 5%. It gives your skin time to get used to an exfoliating acid without the peeling, stinging or extra breakouts that come from doing too much too fast. Many people do well at 5% for a long time.</p>

<h2>Signs you may be ready for 8%</h2>
<p>I'd think about moving up when all of these are true:</p>
<ul>
  <li>You've used the 5% consistently for at least a few weeks.</li>
  <li>It no longer stings, and your skin isn't peeling, red or flaky.</li>
  <li>You're seeing some improvement, but it's stalled, and the bumps or clogged pores are still there.</li>
  <li>The rest of your routine is gentle: a mild wash, a moisturizer, and sunscreen every day.</li>
</ul>
<p>If 5% is still stinging or your skin feels raw, stay where you are. Moving up won't fix irritation. It adds to it.</p>

<h2>How to use the 8% serum</h2>
<ol>
  <li>Wash with a gentle cleanser and pat dry.</li>
  <li>Apply a thin layer as the label directs. Face Reality's mandelic serums are made for the morning routine.</li>
  <li>Follow with your moisturizer.</li>
  <li>Finish with sunscreen. AHAs make skin more sensitive to the sun, so this step isn't optional.</li>
</ol>
<p>When you first switch, it's normal to feel a little tingle. Stinging that lasts, peeling, or redness means your skin needs a break: go back to every other day, or back to 5% for a while.</p>

<h2>What to avoid while you step up</h2>
<ul>
  <li><strong>Doubling up on exfoliants.</strong> Skip scrubs, peel pads and other acids while your skin adjusts.</li>
  <li><strong>Retinoids at the same time.</strong> If you also use a retinol or prescription retinoid, ask before combining them. Many people can use both, but not on the same night at first.</li>
  <li><strong>Waxing on treated areas.</strong> Pause the serum for a few days before facial waxing, and tell your esthetician you use it.</li>
  <li><strong>Broken or sunburned skin.</strong> Don't apply it over open spots, cuts or a sunburn.</li>
</ul>

<h2>What moving up gives you</h2>
<p>Smoother skin and fewer of those stubborn little bumps, without starting over with something harsher. Mandelic acid keeps working on clogged pores and on the marks old breakouts leave behind, so the skin you see in a few months is clearer and more even. If 5% is already doing the job, stick with it. Stronger isn't automatically better. The right strength is the one your skin handles every day.</p>

<h2>When to get help</h2>
<p>Deep, painful bumps, cysts, or breakouts that leave scars need more than a stronger serum. That's when a visit makes sense, so we can look at your skin together and build a plan, and sometimes that plan includes a dermatologist.</p>
`,
    faq: [
      ["Is 8% mandelic acid stronger than 5%?", "Yes. It has more mandelic acid, so it exfoliates more. Most people start at 5% and move up once their skin handles it comfortably."],
      ["How long should I use 5% mandelic acid before 8%?", "At least a few weeks of consistent use, with no stinging, peeling or redness. If 5% still irritates your skin, stay at 5%."],
      ["Can I use mandelic acid every day?", "Many people use it daily once their skin is used to it. Start slowly, and cut back if your skin stings, peels or turns red."],
      ["Do I need sunscreen with mandelic acid?", "Yes. Exfoliating acids make skin more sensitive to the sun, so wear sunscreen every morning while you use it."],
      ["Is mandelic acid good for darker skin tones?", "It's often a good choice, because it works more gently than many other acids, and irritation is what tends to cause dark marks. Start at a low strength either way."],
    ],
  },

  {
    slug: "hydrating-toner-acne-prone-skin",
    title: "Do you need a hydrating toner? When acne-prone skin feels dry",
    short: "Do you need a hydrating toner?",
    description: "Most routines don't need a toner. When acne treatments leave skin dry, a hydrating toner can help. Here's when to use one and how.",
    kicker: "Toner",
    hook: "Does your face cream need a hand?",
    lede: "Face wash off. Face cream on. Done? Most days, that may be all you need. If your skin still feels dry, here's where I'd think about a toner.",
    products: ["fr-moisture-balance-toner"],
    published: "2026-12-11",
    body: `
<h2>Toners aren't what they used to be</h2>
<p>A lot of people remember toner as the stinging, alcohol-heavy liquid you wiped on after washing. Many toners today are the opposite: thin, watery layers that add hydration before your moisturizer. They're not a required step. But they can help in one common situation.</p>

<h2>When a hydrating toner helps</h2>
<p>Acne treatments work, but many of them dry skin out. Mandelic and other acids, benzoyl peroxide and retinoids can all leave skin feeling tight or flaky, even if it's oily. That's dehydration: skin short on water, not necessarily on oil.</p>
<p>A hydrating toner puts water back in before your moisturizer seals it in. I'd consider one if:</p>
<ul>
  <li>Your skin feels tight or looks dull even though it gets oily during the day.</li>
  <li>Your acne products leave dry or flaky patches.</li>
  <li>You'd rather not switch to a heavier cream that might feel greasy.</li>
</ul>

<h2>When you can skip it</h2>
<p>If your skin feels comfortable after your moisturizer and stays that way, you don't need a toner. A short routine you actually follow beats a long one.</p>

<h2>How to use it</h2>
<ol>
  <li>Wash and pat your face until it's just damp.</li>
  <li>Apply the toner as the label directs. I like to press it in with clean hands instead of wiping it on with cotton, so less ends up on the pad.</li>
  <li>Follow with your serum, if you use one, then your moisturizer.</li>
</ol>
<p>You can use it morning and night. On days your skin is especially dry, a second layer before moisturizer is fine.</p>

<h2>The one I use: Face Reality Moisture Balance Toner</h2>
<p>It's a skin-conditioning toner made to replenish hydration, help hold in moisture and soothe dry skin. It works for oily and combination skin too, which is exactly who tends to get dehydrated from acne products. It comes in a 6 oz bottle, and a 2 oz size if you want to try it first.</p>

<h2>What it gives you</h2>
<p>Skin that feels comfortable and looks fresh instead of tight, dull or flaky, while you keep the moisturizer you already like. Well-hydrated skin also tends to put up with acne treatments better, which means fewer breaks from the products that are clearing you up. If your skin already feels good, you don't need it.</p>

<h2>If dryness doesn't improve</h2>
<p>If your skin is still dry, red or flaking after adding hydration, your treatment products may be too strong or used too often. That's worth a conversation before you add anything else.</p>
`,
    faq: [
      ["Do I need a toner if I have acne?", "Not necessarily. A toner is optional. A hydrating toner helps most when acne treatments leave your skin dry or tight."],
      ["Can oily skin be dehydrated?", "Yes. Oil and water are different things. Skin can make plenty of oil and still be short on water, especially when you use drying acne products."],
      ["When do I apply toner in my routine?", "Right after washing, while your skin is still a little damp, before serum and moisturizer."],
      ["Should I use a cotton pad for toner?", "You can, but pressing a hydrating toner in with clean hands wastes less product."],
    ],
  },

  {
    slug: "how-to-use-pimple-patches",
    title: "How to use pimple patches (and when they don't help)",
    short: "How to use pimple patches",
    description: "Hydrocolloid pimple patches work best on spots with a white head. How to put them on so they stick, how long to leave them, and when to skip them.",
    kicker: "Spot patches",
    hook: "Step away from the mirror",
    lede: "One spot. Three trips past the mirror. If it has a white tip and your fingers keep finding it, I'd put a patch on it and call it a night.",
    products: ["fr-invisiclear"],
    published: "2026-12-11",
    body: `
<h2>What a pimple patch does</h2>
<p>Most pimple patches are made of hydrocolloid, a material first used to cover wounds. It soaks up fluid and keeps the spot covered. On a pimple, that means it can draw out some of what's inside and help it flatten, and it keeps your fingers, your pillowcase and the day's dirt off it.</p>
<p>Honestly, that second part may matter just as much. A lot of the marks my clients worry about come from picking, not from the pimple itself. A patch makes it much harder to pick.</p>

<h2>When patches work best</h2>
<ul>
  <li><strong>Spots with a white or yellow head.</strong> There's fluid near the surface for the patch to absorb.</li>
  <li><strong>A spot that's already opened.</strong> A patch keeps it covered and protected while it heals.</li>
  <li><strong>Spots you can't stop touching.</strong> Even if it doesn't come to a head, it keeps your hands off.</li>
</ul>

<h2>When they don't help much</h2>
<ul>
  <li><strong>Deep, sore bumps with no head.</strong> Cysts and nodules sit too deep for a surface patch to reach.</li>
  <li><strong>Blackheads and tiny closed bumps.</strong> Those respond better to steady exfoliation, like a mandelic serum.</li>
  <li><strong>Breakouts all over.</strong> Patches are for a few spots. Lots of breakouts need a routine, not more stickers.</li>
</ul>

<h2>How to put one on so it sticks</h2>
<ol>
  <li>Wash your face and dry the spot completely.</li>
  <li>Put the patch on before any serum, moisturizer or sunscreen, so it sticks to bare skin.</li>
  <li>Press it down for a few seconds, especially the edges.</li>
  <li>Leave it on for several hours or overnight. Check the pack for exact timing.</li>
  <li>When it turns white or cloudy, it's absorbed what it can. Peel it off slowly and use a fresh one if you need to.</li>
</ol>
<p>Don't squeeze the spot before you patch it. If it opens on its own, clean it gently, let it dry, then patch it.</p>

<h2>The ones I keep on hand: Face Reality invisiClear</h2>
<p>These are professional-grade, transparent hydrocolloid patches. They help drain and flatten pimples, protect spots from dirt, and are clear enough to wear during the day. There are 24 in a pack.</p>

<h2>What they give you</h2>
<p>A spot that heals faster and flatter, and hands that stay off it. Picking is what turns a pimple into a mark that lingers for weeks, so a patch on a spot you're tempted to touch is really protecting the skin you'll have next month. There are 24 in a pack, so keep one handy. For deep, sore bumps that keep coming back, talk with a skin doctor.</p>
`,
    faq: [
      ["Do pimple patches actually work?", "They work best on spots with a white head, where they absorb fluid and help the spot flatten. They also stop picking, which helps prevent marks. They don't do much for deep, painful bumps."],
      ["How long should I leave a pimple patch on?", "Several hours or overnight, until it turns white or cloudy. Check your pack's directions for exact timing."],
      ["Can I put a pimple patch on a popped pimple?", "Yes. Clean the spot gently, let it dry, then patch it to keep it covered while it heals."],
      ["Should I put a pimple patch on before or after moisturizer?", "Before. Patches stick best to clean, dry, bare skin."],
      ["Do pimple patches help cystic acne?", "Not much. Cysts are too deep for a surface patch. Deep, painful or recurring bumps are a reason to see a professional."],
    ],
  },

  {
    slug: "sunscreen-for-acne-prone-skin",
    title: "Sunscreen for acne-prone skin: how much and when",
    short: "Sunscreen for acne-prone skin",
    description: "How much sunscreen your face needs, when to put it on and reapply, and why it matters for acne marks. From a licensed esthetician in Woodland Hills.",
    kicker: "Sunscreen",
    hook: "The quick coffee that turned into lunch",
    lede: "You meant to be out for ten minutes. Now you're picking a table outside. That's the sort of day I'd put sunscreen on before the first stop.",
    products: ["fr-daily-spf-30"],
    published: "2026-12-11",
    body: `
<h2>Why sunscreen matters more when you have acne</h2>
<p>Sunscreen isn't only for beach days. If you have acne, it does two jobs that matter every day:</p>
<ul>
  <li><strong>It helps keep acne marks from getting darker.</strong> The red, pink or brown marks a breakout leaves behind tend to darken and last longer in the sun.</li>
  <li><strong>It protects skin that's using acne treatments.</strong> Exfoliating acids like mandelic acid, and retinoids, make skin more sensitive to sunlight.</li>
</ul>
<p>Here in the Valley, that's most days of the year.</p>

<h2>How much to use</h2>
<p>Most people use far too little. A good rule for the face is about a quarter teaspoon. Another way to measure: two finger-lengths, squeezed along your index and middle fingers, covers your face and neck. Using less than that gives you less protection than the number on the bottle.</p>

<h2>When to put it on</h2>
<ol>
  <li>Make it the last step of your morning routine, after moisturizer.</li>
  <li>Put it on about 15 minutes before you go outside.</li>
  <li>Don't forget your ears, neck and hairline.</li>
  <li>Reapply every two hours while you're outside, and after swimming, sweating or towel-drying. Follow the label for water resistance.</li>
</ol>
<p>Sitting by a sunny window or driving counts too. UVA light comes through glass.</p>

<h2>What to look for if you break out easily</h2>
<ul>
  <li><strong>Broad spectrum, SPF 30 or higher.</strong> “Broad spectrum” means it protects against both UVA and UVB.</li>
  <li><strong>Made for acne-prone skin.</strong> Look for formulas labeled as not clogging pores or acne-safe.</li>
  <li><strong>A texture you'll actually wear.</strong> The best sunscreen is the one you put on every morning. If it feels heavy or greasy, you'll skip it.</li>
</ul>

<h2>The one I recommend: Face Reality Daily SPF 30 Plus</h2>
<p>It's a lightweight, broad-spectrum SPF 30 made for acne-prone skin, with ingredients that add acne-clearing support. It's acne-safe, and it's the last step of every morning routine I put together for clients. It comes in a 2 oz tube.</p>

<h2>What it gives you</h2>
<p>The skin you'll have in ten years. Daily sun is the biggest reason skin ages early: fine lines, uneven tone and dark spots. For acne-prone skin it also keeps the marks old breakouts leave from darkening and sticking around. Wearing sunscreen every morning is one of the simplest ways to keep looking like yourself, just younger for longer. The best one is the one you like enough to wear on a regular Tuesday, not only at the beach.</p>
`,
    faq: [
      ["How much sunscreen should I put on my face?", "About a quarter teaspoon for the face, or two finger-lengths for the face and neck."],
      ["Does sunscreen cause breakouts?", "Some can, especially heavy formulas. Choose a broad-spectrum sunscreen made for acne-prone skin, and wash it off fully at night."],
      ["Do I need sunscreen if I'm inside all day?", "If you sit near windows or drive, yes. UVA light passes through glass, and it can darken acne marks."],
      ["How often should I reapply sunscreen?", "Every two hours while you're outside, and after swimming, sweating or towel-drying."],
      ["Does sunscreen help acne scars?", "It helps keep the red and brown marks from breakouts from getting darker, so they fade sooner. Raised or pitted scars need professional treatment."],
    ],
  },
];
