// Lumevina — the Journal's articles (lumevina.com/journal/<slug>/), built into pages by scripts/build-product-pages.mjs.
//
// Each one answers a question people search for, in Evelyn's words, and leads to the products it talks about
// (their own pages link back here). Evelyn reads each one before it goes live and changes anything that isn't how
// she'd say it or what she sees in her room.
//
// Rewritten Dec 11 2026 to an editorial contract, against Evelyn's playbook answers (knowledge/routine.md,
// client-questions/, concerns/, treatments/, hard-lines.md, shelf-answers.json) and her product guide: nothing here may
// contradict them, promise results, call a reaction normal, name another brand or quote a price. knowledge/general/ is
// used only to explain what something is. Where she hasn't decided yet (the mandelic serums morning or night; where a
// patch goes in a routine; whether Brilliant Defense is mineral), the guide says so once and sends the reader to her.
//
// Fields:
//   slug (the address) · kicker (the small label) · headline (the display headline; "Hook: plain line" sets in two voices)
//   title (the plain words people search: the page's <title>) · short · description (Google's snippet, 155 characters at most)
//   dek (the standfirst under the headline) · lede (the opening paragraph; it answers the title's question)
//   takeaways (3 or 4 lines shown as "The short answer")
//   products (catalog ids, shown as cards where the body has <!--products-->)
//   published / updated (YYYY-MM-DD)
//   photos: two { src, alt, w, h, by, byUrl, url, unsplashId } from Unsplash, credited under each. photos[0] is the lead
//     image under the header; photos[1] fills <!--photo:1--> in the body.
//   body (HTML): h2 h3 p ul ol, at most one <blockquote class="jr-pull">, at most two
//     <aside class="jr-callout" data-kind="ask|doctor|tip">, at most one <div class="jr-table-wrap"><table class="jr-table">
//     (3 columns at most), <sup class="jr-cite"><a href="#src-N">N</a></sup> pointing at sources[N-1]. Links only to
//     another guide (journal/<slug>/), ./#contact or ./#services. No em dashes.
//   faq ([question, answer] pairs, plain text) · sources ({ title, publisher, url }: pages that were opened and read)

export const AUTHOR = {
  name: "Evelyn Romero",
  title: "Licensed esthetician and acne specialist",
  where: "Lumevina Aesthetics Spa, Woodland Hills",
};

export const ARTICLES = [
  {
    slug: "face-feels-tight-after-washing",
    kicker: "Face wash",
    headline: "Squeaky Clean Isn't Clean: Why Your Face Feels Tight After Washing",
    title: "Why your face feels tight after washing (and how to wash acne-prone skin)",
    short: "Why your face feels tight after washing",
    description: "Tight after washing means your skin lost water, not that it is cleaner. What strips skin, how to wash acne-prone skin, and which cleanser fits your skin.",
    dek: "Tight is your skin losing water, not proof that it is clean. Here is what causes it, how I wash acne-prone skin, and which cleanser I use for which skin type.",
    lede: "Your face usually feels tight after washing because the wash took more than dirt. Skin keeps its own oils to hold water in. Take off too much, with a strong cleanser, hot water or scrubbing, and water evaporates from the surface. That pull is skin short on water, not a deeper clean. The first things to change are at the sink.",
    takeaways: [
      "Tight means your wash took oil your skin needed, so water is escaping. It says nothing about how clean you are.",
      "Wash morning and night with lukewarm water and your fingertips, then pat dry. Double cleanse at night after makeup or SPF.",
      "In my routines: a gel cleanser for oily or combination skin, a creamy one for dry skin. Normal skin can use either.",
      "A wash that leaves your face comfortable is one to keep. If anything burns or stings, tell me right away.",
    ],
    products: ["fr-ultra-gentle-cleanser", "fr-barrier-cream-cleanser"],
    published: "2026-12-11",
    updated: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1560752683-ebd21f87048b?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYwfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A white bathroom sink in soft daylight", w: 1600, h: 1067,
        by: "Annie Spratt", byUrl: "https://unsplash.com/@anniespratt?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "3gB3_HgJQOg" },
      { src: "https://images.unsplash.com/photo-1760722974657-f64bce2f9cc5?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYwfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A stack of clean white towels", w: 1600, h: 1067,
        by: "Mads Leif Hansen", byUrl: "https://unsplash.com/@mads_leif_hansen?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "qPNgpYUCW0c" },
    ],
    body: `
<h2>What tight actually is</h2>
<p>Your skin's outermost layer, with the oils in it, is its barrier: it keeps water in and irritants out. Tightness shows up a few minutes after you wash, as water evaporates from skin that just lost some of that oil.<sup class="jr-cite"><a href="#src-1">1</a></sup></p>
<p>That is why a face can be tight and oily on the same day. Dry skin makes less oil. Dehydrated skin is short on water, so it can pull after every wash and still be shiny by lunch. Most acne treatments are drying on their own, which is why a gentle wash matters more when you break out, not less.<sup class="jr-cite"><a href="#src-1">1</a></sup></p>

<blockquote class="jr-pull"><p>Clean skin feels comfortable. Squeaky usually means stripped.</p></blockquote>

<h2>What strips skin at the sink</h2>
<ul>
  <li><strong>A wash that is too strong.</strong> Lots of foam feels thorough, but a strong wash lifts more oil than your skin can spare.</li>
  <li><strong>Hot water.</strong> It wears the barrier down. Lukewarm is enough.</li>
  <li><strong>Scrubbing.</strong> Washcloths and gritty scrubs add friction, and harsh scrubbing can compromise that barrier.</li>
  <li><strong>Washing too often.</strong> Morning and night, plus a gentle cleanse after a workout. More than that tends to irritate skin, not clear it.<sup class="jr-cite"><a href="#src-2">2</a></sup></li>
  <li><strong>A wash that also exfoliates.</strong> A cleanser with an acid in it counts as an exfoliant, and I don't put two exfoliants on the same night. Unless I gave you an active wash on purpose, let your cleanser clean and your treatment products treat.</li>
</ul>

<h2>How to wash acne-prone skin</h2>
<ol>
  <li>Start with clean hands.</li>
  <li>Wet your face with lukewarm water and work the cleanser in with your fingertips.<sup class="jr-cite"><a href="#src-3">3</a></sup></li>
  <li>Rinse well. In the shower, wash your face after you rinse out shampoo and conditioner, so no residue stays on your hairline.</li>
  <li>Pat dry with a clean towel. Don't rub.</li>
  <li>Follow with a <a href="journal/hydrating-toner-acne-prone-skin/">hydrating toner</a>, the next step in my routines.</li>
</ol>
<p>Never sleep in makeup or <a href="journal/sunscreen-for-acne-prone-skin/">sunscreen</a>. At night, double cleanse if you wore either: the first wash takes them off, the second cleans your skin.</p>

<!--photo:1-->
<h2>Which cleanser fits which skin</h2>
<p>My routines use one of two cleansers. Both are labeled acne-safe and both go on morning and night. Skin type decides which one I start with.</p>
<div class="jr-table-wrap"><table class="jr-table">
  <thead><tr><th>Your skin type</th><th>Cleanser in my routines</th><th>Why that kind</th></tr></thead>
  <tbody>
    <tr><td>Oily or combination</td><td><strong>Ultra Gentle Gel Cleanser</strong></td><td>Gel cleansers lift oil well</td></tr>
    <tr><td>Dry</td><td><strong>Barrier Balance Creamy Cleanser</strong></td><td>Cream cleansers are gentler</td></tr>
    <tr><td>Normal</td><td>Either one</td><td>Normal skin is on both of my lists</td></tr>
  </tbody>
</table></div>
<p>These are starting points: I've marked both for all skin types, sensitive included, and I do mix routines around. Both take off makeup, and the gel can be your first cleanse at night. A full-size bottle lasts about 3 to 4 months. If yours lasts much longer, you may be using too little.</p>
<!--products-->

<h2>When a gentler wash is not enough</h2>
<p>A cleanser is only one cause. Over-exfoliating, heat, wind and dry air can dehydrate skin too. Dryness, burning, persistent redness or excessive peeling can mean irritation or an impaired barrier, and that calls for a change to the routine, not a new bottle.</p>
<aside class="jr-callout" data-kind="ask"><p class="jr-callout-k">Message me if</p>
<ul>
  <li>Anything burns, stings or feels sensitive. Right away, so we can make changes.</li>
  <li>You have eczema, dermatitis, psoriasis or an unusual flare-up. Stop your actives first.</li>
  <li>You're on Accutane or a prescription for your skin. Tell me before you change your routine.</li>
  <li>Your skin is oily and tight at once, or still tight after these changes. Send me a photo of what you use. Which wash fits then is a call I make with you, not one a table can make.</li>
</ul></aside>
<aside class="jr-callout" data-kind="doctor"><p class="jr-callout-k">See a doctor for</p>
<p>A rash that spreads, blisters or weeps, hives, or anything that gets worse after the first day. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.</p></aside>

<h2>If your wash already works, keep it</h2>
<p>If your face feels comfortable after you wash, with no tug when you smile, keep the wash you have. There is no reason to switch something that is working, and I would rather not add products you don't need.</p>
`,
    faq: [
      ["Is it bad if my face feels tight after washing?", "It is usually a sign that washing is taking more of your skin's own oil than it needs to. A gentler wash, lukewarm water and fingertips are the first things I'd change."],
      ["Can oily skin feel tight after washing?", "Yes. Oil and water are different things: skin can make plenty of oil and still be short on water, which is what tightness is."],
      ["Can a gentle cleanser clean acne-prone skin well enough?", "Yes. A face wash only needs to remove oil, sweat, makeup and sunscreen. Treating breakouts is the job of the products you put on after it."],
      ["How often should I wash my face if I have acne?", "Morning and night, plus a gentle cleanse after a workout when you can. Washing more often than that tends to irritate skin."],
    ],
    sources: [
      { title: "Cleansers and their role in various dermatological disorders", publisher: "Indian Journal of Dermatology, via PubMed Central (NIH)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3088928/" },
      { title: "10 skin care habits that can worsen acne", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/skin-care/habits-stop" },
      { title: "Face washing 101", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/everyday-care/skin-care-basics/care/face-washing-101" },
    ],
  },

  {
    slug: "mandelic-acid-5-vs-8",
    kicker: "Mandelic acid",
    headline: "5% vs 8% Mandelic Acid: What Changes, and When to Move Up",
    title: "5% vs 8% mandelic acid serum: the difference, and when to move up",
    short: "5% vs 8% mandelic acid",
    description: "8% mandelic acid exfoliates more than 5% and is more likely to irritate. How I pick a starting strength, when I move clients up, and how to use either.",
    dek: "Same acid, same label, a different dose. What 8% does that 5% doesn't, where each sits in my routines, and what I look for before I move you up.",
    lede: "The 8% serum has more mandelic acid than the 5%, so it exfoliates more and is more likely to sting or flake. That is the whole difference: both labels say the same thing, “Exfoliates and brightens.” Moving up comes after a few weeks on your current strength with no stinging or flaking, and it is my call.",
    takeaways: [
      "8% is the same acid at a higher dose: more exfoliation and more chance of stinging or flaking. It is not a different product.",
      "You start on the strength I give you, usually the lowest. Dry or normal skin: 5% or 8%. Oily or combination: 8% to 15%.",
      "Moving up is my call, after a few weeks of steady use with no stinging or flaking.",
      "Never on the same night as a retinoid or a second exfoliant. SPF 30 or higher every morning.",
    ],
    products: ["fr-8pct-mandelic-serum", "fr-5pct-mandelic-serum"],
    published: "2026-12-11",
    updated: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1515521761069-02158f96cac7?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Sheer white curtains with warm sun coming through", w: 1600, h: 1067,
        by: "Tycho Atsma", byUrl: "https://unsplash.com/@tychoa?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "Zw7RTlb43xc" },
      { src: "https://images.unsplash.com/photo-1589137081110-aa454195e447?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A small desk calendar on white linen", w: 1600, h: 1067,
        by: "Syh", byUrl: "https://unsplash.com/@sarch?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "wxSH2vo0si8" },
    ],
    body: `
<h2>What 8% does that 5% doesn't</h2>
<div class="jr-table-wrap"><table class="jr-table">
  <thead><tr><th>Side by side</th><th>5%</th><th>8%</th></tr></thead>
  <tbody>
    <tr><td>On the label</td><td>Exfoliates and brightens</td><td>Exfoliates and brightens</td></tr>
    <tr><td>Exfoliation</td><td>Gentlest of my four strengths</td><td>More</td></tr>
    <tr><td>Chance of stinging or flaking</td><td>Lowest</td><td>Higher</td></tr>
    <tr><td>In my usual routines for</td><td>Dry or normal skin</td><td>Dry or normal skin; oily or combination skin</td></tr>
    <tr><td>Next strength up</td><td>8%</td><td>11%, then 15%</td></tr>
  </tbody>
</table></div>
<p>Same acid, same job. Only the dose changes. How much an alpha hydroxy acid (AHA) exfoliates depends on its concentration, along with pH and formula, and the more serious reactions tend to come from the products that exfoliate most.<sup class="jr-cite"><a href="#src-1">1</a></sup> So 8% is not a better serum than 5%. It is a stronger one.</p>
<p>Mandelic acid is an AHA with a large molecule that moves into skin slowly, which is why it is generally better tolerated than glycolic acid.<sup class="jr-cite"><a href="#src-2">2</a></sup> It loosens the dead skin cells that clog pores, and it can help reduce the red and brown marks breakouts leave behind.</p>

<h2>Which strength you start on</h2>
<p>The one I give you, usually the lowest, depending on what your skin tolerates. My shelf has four strengths: 5%, 8%, 11% and 15%. In my usual routines:</p>
<ul>
  <li><strong>Dry or normal skin:</strong> 5% or 8%.</li>
  <li><strong>Oily or combination skin:</strong> 8%, 11% or 15%.</li>
</ul>
<p>The <strong>5% L-Mandelic Serum</strong> is the lowest. The <strong>8% L-Mandelic Serum</strong> sits in both ranges: the top of one, the bottom of the other. A bottle of either lasts about 2 to 3 months.</p>
<!--products-->

<h2>When I move you up to 8%</h2>
<p>Moving up a strength is my call. I look for two things:</p>
<ul>
  <li>A few weeks of steady use on your current strength.</li>
  <li>No stinging and no flaking in that time.</li>
</ul>
<p>If both are true, bring it up at your next visit or <a href="./#contact">message me</a>. It is not the time if your skin is dry, burning, red or peeling, or if you just added another active or had a facial or peel.</p>
<blockquote class="jr-pull"><p>More exfoliation does not mean faster results.</p></blockquote>

<!--photo:1-->
<h2>How to use either strength</h2>
<p>Start a few times a week and build up as your skin allows. The order is the same for 5% and 8%:</p>
<ol>
  <li>Cleanse, pat dry, then <a href="journal/hydrating-toner-acne-prone-skin/">toner</a>.</li>
  <li>Mandelic serum. Keep it away from your eyes, eyelids, the corners of your nose and your lips.</li>
  <li>Wash your hands so the acid stays out of your eye area, then eye gel and moisturizer.</li>
  <li>Every morning, finish with <a href="journal/sunscreen-for-acne-prone-skin/">SPF 30 or higher</a>. AHAs can make skin burn more easily.<sup class="jr-cite"><a href="#src-1">1</a></sup></li>
</ol>
<aside class="jr-callout" data-kind="ask"><p class="jr-callout-k">Message me if</p>
<ul>
  <li><strong>You're not sure whether yours is a morning or a night step.</strong> This guide can't settle that for you. Use it at the time I gave you with your routine.</li>
  <li><strong>Anything burns, stings or feels sensitive, or a skin condition flares.</strong> Stop the serum right away so we can make changes.</li>
  <li><strong>You're pregnant or breastfeeding, under 18, on a prescription, have ever taken Accutane, or have eczema, rosacea or psoriasis.</strong> Check with me before you start.</li>
</ul></aside>

<h2>What not to mix it with, and when to pause</h2>
<ul>
  <li><strong>Retinol or retinal.</strong> Never on the same night as an acid.</li>
  <li><strong>A second exfoliant.</strong> Two exfoliants don't go on the same night, and scrubs and at-home peels count. Over-exfoliating can leave skin red and irritated.<sup class="jr-cite"><a href="#src-3">3</a></sup></li>
  <li><strong>A treatment.</strong> Pause the serum 3 to 5 days before a facial. Go back to it 2 or 3 days after, or about a week after a peel or microchanneling, once any flaking has stopped.</li>
  <li><strong>A wax.</strong> Nothing active goes on freshly waxed skin.</li>
</ul>
<p>After a treatment, or any break of a week or more, start back at a few times a week and build up again.</p>

<h2>When a stronger serum is not the answer</h2>
<p>If your skin is calm on 5% and the bumps are still there, the next step is not always 8%. I tell everyone to give a routine 90 days to start seeing real results, and an active breakout does not mean your routine isn't working. Some things need more than a serum.</p>
<aside class="jr-callout" data-kind="doctor"><p class="jr-callout-k">See a dermatologist for</p>
<ul>
  <li>Deep, painful bumps, or breakouts that leave scars.</li>
  <li>Acne that hasn't moved after months of following the routine properly, or breakouts clearly tied to your cycle.</li>
  <li>Anything that looks infected, or a reaction that spreads fast, blisters or swells.</li>
</ul></aside>
`,
    faq: [
      ["Is 8% mandelic acid stronger than 5%?", "Yes. 8% has more mandelic acid, so it exfoliates more and is more likely to sting or flake. Stronger is not better: the right strength is the one your skin tolerates."],
      ["How long should I use 5% mandelic acid before moving up to 8%?", "A few weeks of steady use with no stinging or flaking is what I look for. Moving up is my call, and it depends on your tolerance, not on a date."],
      ["Can I use mandelic acid every day?", "Not at first. Start a few times a week and build up as your skin allows. After a break of a week or more, go back to a few times a week first."],
      ["Can I use mandelic acid with retinol?", "Not on the same night: retinol or retinal never goes on with an acid. A prescription retinoid like tretinoin is one I answer personally before you start."],
    ],
    sources: [
      { title: "Alpha Hydroxy Acids", publisher: "U.S. Food and Drug Administration", url: "https://www.fda.gov/cosmetics/cosmetic-ingredients/alpha-hydroxy-acids" },
      { title: "Chemical peels in the treatment of acne: patient selection and perspectives", publisher: "Clinical, Cosmetic and Investigational Dermatology, via PubMed Central (NIH)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6053170/" },
      { title: "How to safely exfoliate at home", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/safely-exfoliate-at-home" },
    ],
  },

  {
    slug: "hydrating-toner-acne-prone-skin",
    kicker: "Toner",
    headline: "The Thirst Is Real: Does Acne-Prone Skin Need a Hydrating Toner?",
    title: "Do you need a hydrating toner for acne-prone skin? What it does and how to use it",
    short: "Do you need a hydrating toner?",
    description: "A toner is optional. For skin on drying acne products, a hydrating one can help. How it differs from an astringent, where it goes and how to apply it.",
    dek: "Three different products are sold as toner, and only one adds water. What a hydrating toner does for skin on acne products, where it goes in my routines, and when it won't help.",
    lede: "Not always. In general, a toner is an optional step. I still put a hydrating one in my usual routines, morning and night, because acne treatments tend to dry skin out and a hydrating toner puts water back right after you cleanse. It is not the stinging astringent you may remember, and it is not an exfoliant.",
    takeaways: [
      "Not everyone needs one. It earns its place when acne products leave skin short on water, which is why my usual routines include it.",
      "Hydrating toners add water. Astringents strip oil. Exfoliating toners contain an acid and count as an active.",
      "Apply it right after cleansing, morning and night, then seal it in with moisturizer.",
      "Burning, stinging or peeling is not a job for a toner. It means the routine itself needs changing.",
    ],
    products: ["fr-moisture-balance-toner", "fr-soothing-radiance-toner"],
    published: "2026-12-11",
    updated: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1592296429945-93008c7e5a59?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Green leaves with water droplets on a white surface", w: 1600, h: 1067,
        by: "okeykat", byUrl: "https://unsplash.com/@okeykat?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "tgxqpsVG-0A" },
      { src: "https://images.unsplash.com/photo-1626436628995-6d12a6fb115b?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A glass of water and an apple on linen", w: 1600, h: 1067,
        by: "Camille Brodard", byUrl: "https://unsplash.com/@kmile_ch?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "BnDFlf6Mbj4" },
    ],
    body: `
<h2>Three products share one name</h2>
<p>Toner is one name for three products that do very different jobs.</p>
<div class="jr-table-wrap"><table class="jr-table">
  <thead><tr><th>Kind of toner</th><th>What it does</th><th>For acne-prone skin</th></tr></thead>
  <tbody>
    <tr><td>Astringent</td><td>Removes oil, and is often drying</td><td>Can dry skin and make acne look worse</td></tr>
    <tr><td>Exfoliating</td><td>An acid loosens dead skin</td><td>Counts as an active, with an active's rules</td></tr>
    <tr><td>Hydrating</td><td>Puts water back after cleansing</td><td>The kind in my routines</td></tr>
  </tbody>
</table></div>
<p>The first two can dry skin out, which is why dermatologists' usual advice for acne is alcohol-free products, and no astringents, toners or exfoliants that irritate.<sup class="jr-cite"><a href="#src-1">1</a></sup> A hydrating toner is made to do the reverse.</p>
<p>Check your shelf for the exfoliating kind: a bottle that promises to exfoliate, or names an acid (glycolic, lactic, salicylic, mandelic) on the front. I don't put two exfoliants on the same night, or an acid with a retinoid, so an acid toner over a <a href="journal/mandelic-acid-5-vs-8/">mandelic serum</a> is doubling up.</p>
<p>The hydrating kind is the gentle one. It stays in the routine I give for the week after microchanneling, when every active comes out.</p>

<h2>Dry or dehydrated: the difference that matters</h2>
<ul>
  <li><strong>Dry skin makes less oil.</strong> It tends to feel rough or flaky most of the time and usually wants a richer moisturizer.</li>
  <li><strong>Dehydrated skin is short on water, not oil.</strong> It can feel tight after cleansing, look dull, and be oily at the same time.</li>
</ul>
<blockquote class="jr-pull"><p>Oily skin can still be thirsty skin.</p></blockquote>
<p>Over-cleansing, over-exfoliating, heat, wind and dry air commonly dehydrate skin. Acne treatments tend to dry and irritate it too.<sup class="jr-cite"><a href="#src-2">2</a></sup> That is what a hydrating toner is for. If the tightness starts at the sink, start with <a href="journal/face-feels-tight-after-washing/">how you wash</a>.</p>

<!--photo:1-->
<h2>Where it goes, and how to apply it</h2>
<p>In my order of steps, toner comes right after cleansing, morning and night:</p>
<ul>
  <li><strong>Morning:</strong> cleanser, toner, serum, eye gel, moisturizer, <a href="journal/sunscreen-for-acne-prone-skin/">SPF</a>.</li>
  <li><strong>Night:</strong> cleanse (double cleanse if you wore makeup or SPF), toner, your treatment product, serum, eye gel, moisturizer.</li>
</ul>
<p>I haven't written my own application notes for these two toners yet, so this is the standard method for a hydrating toner. If your bottle or my instructions to you say otherwise, follow those.</p>
<ol>
  <li>Cleanse, then pat your face with a clean towel until it is just damp. Don't rub.</li>
  <li>With clean hands, press a small amount of toner over your face. A soft cotton round works too.</li>
  <li>Let it absorb before the next step, especially before a stronger acne treatment at night.</li>
  <li>Finish with moisturizer every time. Water-binding ingredients work best with a moisturizer over them. Left bare in dry air, they can leave skin feeling tighter.<sup class="jr-cite"><a href="#src-3">3</a></sup></li>
</ol>

<h2>The two toners in my routines</h2>
<ul>
  <li><strong>Moisture Balance Toner</strong>, for oily or combination skin. The label says it hydrates and replenishes. My tip: use it on dehydrated skin to combat the dryness from active acne products.</li>
  <li><strong>Soothing Radiance Toner</strong>, for dry or normal skin. The label says it calms and nourishes, and its maker describes it as non-comedogenic. I've also marked it for sensitive and dehydrated skin.</li>
</ul>
<!--products-->
<p>Those are starting points, not rules. I've marked both for all skin types, and routines get mixed around from client to client.</p>

<h2>What a toner won't fix</h2>
<p>A hydrating toner is not a fix for a routine that is too strong. Dryness, burning, persistent redness or excessive peeling can mean irritation or an impaired skin barrier, and that calls for a change to your routine, not another layer on top.</p>
<p>You also don't have to buy everything at once. On a budget, we can start with the essentials and add steps as you're ready, though progress may be slower. Whether a toner makes your first set, we decide together. In my Acne Program, I recommend starting with the complete routine.</p>
<aside class="jr-callout" data-kind="ask"><p class="jr-callout-k">Message me if</p>
<ul>
  <li>Anything burns, stings or feels sensitive. <a href="./#contact">Reach out</a> right away so we can make changes.</li>
  <li>You can't tell whether your skin is dry or dehydrated, or which toner fits. That depends on your skin, so I answer it personally.</li>
  <li>You already own a toner. A photo of what you use lets me say what stays, what goes and what waits.</li>
  <li>You're pregnant or breastfeeding, under 18, on a prescription, have ever taken Accutane, or have eczema, rosacea or psoriasis. Check with me before you start anything.</li>
</ul></aside>
<aside class="jr-callout" data-kind="doctor"><p class="jr-callout-k">See a doctor for</p>
<p>A reaction that spreads, blisters, weeps or brings hives, or one that gets worse after the first day. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.</p></aside>
`,
    faq: [
      ["Do I need a toner if I have acne?", "Not everyone does: a toner is the optional step in a routine. For acne-prone skin I use a hydrating one, because the products that treat breakouts tend to dry skin out."],
      ["Can oily skin be dehydrated?", "Yes. Oil and water are different things. Skin can make plenty of oil and still be short on water, especially on drying acne products."],
      ["Does toner go before or after serum?", "Before. Toner goes on right after cleansing. At night your treatment product comes next, then serum, eye gel and moisturizer."],
      ["Can I drink more water instead of using a hydrating toner?", "Drinking water supports your general health, but it does not replace the hydration you put on your skin, or your acne treatment."],
    ],
    sources: [
      { title: "Acne: Tips for managing", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/skin-care/tips" },
      { title: "Moisturizer: Why you may need it if you have acne", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/skin-care/moisturizer" },
      { title: "Moisturizers: The Slippery Road", publisher: "Indian Journal of Dermatology, via PubMed Central (NIH)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4885180/" },
    ],
  },

  {
    slug: "how-to-use-pimple-patches",
    kicker: "Spot patches",
    headline: "Hands Off: How to Use Pimple Patches (and When to Skip Them)",
    title: "How to use pimple patches (and when they don't help)",
    short: "How to use pimple patches",
    description: "Pimple patches go on clean, dry skin with nothing under them and work best on a spot with a white head. The steps, the limits, and when to see a doctor.",
    dek: "A patch helps one kind of spot and keeps your fingers off the rest. How to put one on so it works, which spots to skip, and which ones need a doctor.",
    lede: "Put a pimple patch on clean, completely dry skin with nothing under it, press it flat, and leave it on for as long as your pack says. It works best on a spot with a white or yellow head, where there is fluid near the surface for it to absorb. It won't fix a deep, sore bump, blackheads or breakouts across your face.",
    takeaways: [
      "A patch goes on clean, dry, bare skin. Over moisturizer or a spot treatment it can't grip, and it can't absorb.",
      "It does the most on a spot with a white or yellow head. On other spots, all it does is keep your fingers off.",
      "It does nothing for blackheads or small closed bumps, and it can't draw anything out of a deep bump with no head.",
      "Breakouts all over need a routine, not patches. A hot, worsening spot or deep bumps that keep coming back need a doctor.",
    ],
    products: ["fr-invisiclear"],
    published: "2026-12-11",
    updated: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1564019472017-b51398323027?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Soft white pillows on an unmade bed", w: 1600, h: 1067,
        by: "Priscilla Du Preez", byUrl: "https://unsplash.com/@priscilladupreez?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "LpZMZXXpRcM" },
      { src: "https://images.unsplash.com/photo-1611668190893-5131136df0a8?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A warm bedside lamp beside white pillows at night", w: 1600, h: 1067,
        by: "samira sadeqi", byUrl: "https://unsplash.com/@samisa?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "ur4desGm6vY" },
    ],
    body: `
<h2>How to put one on</h2>
<ol>
  <li>Wash your hands, then <a href="journal/face-feels-tight-after-washing/">wash your face</a>.</li>
  <li>Pat the spot completely dry with a clean towel. A patch only sticks to clean, dry skin.</li>
  <li>Place the patch over the spot, with nothing between it and your skin, and press it flat for a few seconds, edges included.</li>
  <li>Leave it alone for the wear time printed on your pack.</li>
  <li>Peel it off slowly and throw it away. A patch is single use.</li>
</ol>
<p>Why bare skin: a patch has to grip, and it can only absorb from skin it touches. So whatever else is in your routine, that spot stays bare until the patch is on.</p>
<aside class="jr-callout" data-kind="ask"><p class="jr-callout-k">Message me if</p>
<ul>
  <li><strong>You want to know where a patch fits among your other products.</strong> In my routines a spot treatment goes on last, only on the spot, and a patch needs that spot bare. This guide can't settle the order: I'll answer it for your routine.</li>
  <li><strong>The skin under a patch burns, stings, itches or turns red.</strong> Take the patch off first.</li>
  <li><strong>You are under 18, pregnant or breastfeeding, or on Accutane or a prescription for your skin.</strong> I answer those questions personally.</li>
</ul></aside>

<h2>What a patch is doing</h2>
<p>Most pimple patches are hydrocolloid, a material long used in wound dressings. An inner layer absorbs fluid and turns into a gel. An outer layer shields what is underneath.<sup class="jr-cite"><a href="#src-1">1</a></sup> On a spot with a head, fluid near the surface moves into the patch, which helps the spot flatten. The cloudy white dot on a used patch is that gel.</p>
<p>The research behind patches for acne is still thin: a few small studies.<sup class="jr-cite"><a href="#src-1">1</a></sup> And a patch works only on the spot it covers. It does nothing to stop the next one.</p>
<blockquote class="jr-pull"><p>Never pick, squeeze or pop. A patch makes that rule easier to keep.</p></blockquote>
<p>The other half of its job is plainer: the spot is covered. Picking, squeezing or popping a breakout raises the risk of inflammation, infection and scarring,<sup class="jr-cite"><a href="#src-2">2</a></sup> and of dark marks that take months to fade. Under a patch, your fingers can't get to it.</p>

<!--photo:1-->
<h2>The patches on my shelf</h2>
<p>I carry <strong>invisiClear Hydrocolloid Spot Patches</strong> by Face Reality. The label describes professional-grade patches that visibly flatten and drain breakouts, and that cover and protect. They are translucent, and I've marked them for all skin types, as a spot treatment.</p>
<!--products-->

<h2>Which spots a patch helps</h2>
<p>One test decides every row: is there fluid near the surface?</p>
<div class="jr-table-wrap"><table class="jr-table">
  <thead><tr><th>The spot</th><th>What a patch does</th><th>Use one?</th></tr></thead>
  <tbody>
    <tr><td>White or yellow head</td><td>Absorbs fluid near the surface and helps it flatten</td><td>Yes</td></tr>
    <tr><td>Red bump you keep touching</td><td>Covers it. There is nothing to absorb</td><td>Yes, to keep your hands off</td></tr>
    <tr><td>Deep, sore bump with no head</td><td>Covers it. It can't draw from that deep</td><td>Not as a fix</td></tr>
    <tr><td>Blackheads, small closed bumps</td><td>Nothing. These are clogged pores, not fluid</td><td>No</td></tr>
    <tr><td>Breakouts across your face</td><td>Works on one spot at a time</td><td>No. This needs a routine</td></tr>
  </tbody>
</table></div>

<h2>When to skip the patch</h2>
<p>Breakouts across your face need a routine and time, not more patches: I tell everyone to give a routine 90 days to start seeing real results. New clients with acne concerns start with my <a href="./#services">Acne Program</a>.</p>
<aside class="jr-callout" data-kind="doctor"><p class="jr-callout-k">See a doctor for</p>
<ul>
  <li>A spot that is hot and getting more painful, with redness spreading around it, red streaks or a fever. Those can be signs of infection.</li>
  <li>Deep, painful bumps that don't go away or keep coming back,<sup class="jr-cite"><a href="#src-3">3</a></sup> or breakouts that leave scars.</li>
  <li>A rash under or around a patch that spreads, blisters or weeps, or hives.</li>
  <li>A spot that bleeds, itches or keeps changing. That needs a doctor, not a product.</li>
</ul></aside>
<p>If you are my client, <a href="./#contact">send me a photo</a> too, but don't wait on my reply. When acne needs a dermatologist alongside me, I say so.</p>
`,
    faq: [
      ["Should I pop a pimple before putting a patch on?", "No. Never pick, squeeze or pop a breakout: it raises the risk of inflammation, dark marks and scarring. The patch goes on the spot as it is."],
      ["How long should I leave a pimple patch on?", "For the wear time printed on your pack. Then peel it off slowly and throw it away: a patch is single use."],
      ["Can I put a pimple patch over moisturizer or a spot treatment?", "No. A patch needs clean, dry, bare skin to stick and to absorb, so nothing goes under it."],
      ["Do pimple patches work on cystic acne?", "Not as a fix. A deep, sore bump has no fluid near the surface for a patch to absorb. If deep, painful bumps keep coming back, see a dermatologist."],
      ["Do pimple patches actually work?", "On a spot with a white or yellow head, a patch absorbs fluid and helps it flatten, and it keeps you from picking. The research so far is a few small studies."],
    ],
    sources: [
      { title: "Narrative Review of the Use of Hydrocolloids in Dermatology: Applications and Benefits", publisher: "Journal of Clinical Medicine, via PubMed Central (NIH)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11856799/" },
      { title: "Pimple popping: Why only a dermatologist should do it", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/skin-care/popping" },
      { title: "Tips to treat a deep, painful pimple", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/diy/treat-deep-painful-pimple" },
    ],
  },

  {
    slug: "sunscreen-for-acne-prone-skin",
    kicker: "Sunscreen",
    headline: "Rain or Shine: Sunscreen for Acne-Prone Skin",
    title: "Sunscreen for acne-prone skin: how much to use, when to reapply, and which kind",
    short: "Sunscreen for acne-prone skin",
    description: "How much sunscreen acne-prone skin needs, when to reapply, when I choose mineral, and which of the three SPF 50s in my routines are mineral.",
    dek: "How much to put on, when to reapply and when I choose mineral: my sunscreen rules for acne-prone skin, and which of the three SPF 50s I use are mineral.",
    lede: "My sunscreen rule for acne-prone skin doesn't change with the weather: broad spectrum, SPF 30 or higher, every morning, rain or shine. Use about two finger-lengths for your face and neck as the last step of your routine, and reapply every 2 to 3 hours outside. I choose mineral for skin that is sensitive, acne-prone or freshly treated.",
    takeaways: [
      "Broad spectrum, SPF 30 or higher, every morning, rain or shine. It goes on last, after moisturizer.",
      "Two finger-lengths covers face and neck. If a 2 oz tube lasts much longer than a month, you may be using too little.",
      "Outside, reapply every 2 to 3 hours and after swimming or sweating. A room with windows counts: UVA passes through glass.",
      "I choose mineral for sensitive, acne-prone or freshly treated skin. Two of the three SPF 50s I use are labeled mineral.",
    ],
    products: ["fr-powdermineral-spf-50", "fr-brilliant-defense-50", "mx-spf-50-mineral-spf"],
    published: "2026-12-11",
    updated: "2026-12-11",
    photos: [
      { src: "https://images.unsplash.com/photo-1772550835513-6dce280e7f3f?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "Café chairs and a table in bright sunlight", w: 1600, h: 1067,
        by: "Zhen Yao", byUrl: "https://unsplash.com/@rex_filmer?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "BQ58QRplx9U" },
      { src: "https://images.unsplash.com/photo-1718909603336-62fb533e6027?ixid=M3wxMTU5NTAwfDB8MXxhbGx8fHx8fHx8fHwxNzk2OTY3NzYxfA&w=1600&h=1067&fit=crop&q=80&auto=format", alt: "A straw hat resting on a bed", w: 1600, h: 1067,
        by: "Michael Schofield", byUrl: "https://unsplash.com/@coachpotatoes?utm_source=lumevina&utm_medium=referral", url: "https://unsplash.com/?utm_source=lumevina&utm_medium=referral", unsplashId: "6Tiy9BBCRKM" },
    ],
    body: `
<h2>Why it matters more when you are treating acne</h2>
<blockquote class="jr-pull"><p>Sunscreen is the one product that protects everything else we're doing.</p></blockquote>
<p>Every active makes you burn more easily, <a href="journal/mandelic-acid-5-vs-8/">mandelic serums</a> and retinoids included, and sun is what brings dark spots back. Dermatologists warn that some acne medications make skin very sensitive to UV, too.<sup class="jr-cite"><a href="#src-1">1</a></sup> Sun protection is especially important if you are treating acne marks or having chemical peels.</p>

<h2>How much to use</h2>
<p>About two finger-lengths for your face and neck: one line of sunscreen along your index finger, one along your middle finger. Adjust until everything is covered. Many people apply only 20 to 50 percent of the amount it takes to get the SPF on the label.<sup class="jr-cite"><a href="#src-2">2</a></sup></p>
<p>A simple check: used properly on the face, a 2 oz sunscreen lasts about a month. If yours is lasting much longer, you may be using too little.</p>

<h2>When to put it on, and when to reapply</h2>
<ul>
  <li><strong>Every morning, last.</strong> Cleanser, toner, serum, eye gel, moisturizer, then SPF. Cloudy days count.</li>
  <li><strong>Outside.</strong> Reapply every 2 to 3 hours, and after swimming or sweating. The FDA's own direction is at least every two hours,<sup class="jr-cite"><a href="#src-3">3</a></sup> so don't go past three. In strong sun, wear a hat too.</li>
  <li><strong>In a room with windows.</strong> Reapply there as well. Window glass blocks UVB, the burning rays, but UVA passes through.<sup class="jr-cite"><a href="#src-2">2</a></sup></li>
  <li><strong>At night.</strong> Take it off properly before bed. If you wore SPF or makeup, that means a <a href="journal/face-feels-tight-after-washing/">double cleanse</a>.</li>
</ul>

<!--photo:1-->
<h2>When I choose mineral</h2>
<p>Mineral if your skin is sensitive, acne-prone or freshly treated. A mineral sunscreen filters UV with zinc oxide, titanium dioxide or both.<sup class="jr-cite"><a href="#src-2">2</a></sup> Chemical sunscreens use other filters: often lighter in texture, but more likely to sting on skin that has just been treated. Dermatologists recommend mineral for sensitive skin,<sup class="jr-cite"><a href="#src-2">2</a></sup> and for acne-prone skin they say to look for “non-comedogenic” or “won't clog pores” on the label.<sup class="jr-cite"><a href="#src-1">1</a></sup></p>
<p>After a treatment:</p>
<ul>
  <li><strong>Facial or dermaplaning:</strong> SPF goes back on in the morning. Dermaplaned skin is extra bare, so it burns easily.</li>
  <li><strong>Peel:</strong> SPF every morning, a hat if you are out, and stay out of the sun.</li>
  <li><strong>Microchanneling:</strong> mineral SPF only. Your aftercare instructions come first: they may hold sunscreen back right after the treatment.</li>
</ul>

<h2>The three SPF 50s in my routines</h2>
<p>All three go on in the morning, and all three are in my usual routines, for dry skin and oily skin alike. Two are mineral by their labels.</p>
<div class="jr-table-wrap"><table class="jr-table">
  <thead><tr><th>Sunscreen</th><th>Mineral?</th><th>I've marked it for</th></tr></thead>
  <tbody>
    <tr><td><strong>PowerMineral SPF 50</strong> (Face Reality)</td><td>Yes: 100% mineral</td><td>All skin types, acne-prone, sensitive, redness</td></tr>
    <tr><td><strong>Mineral SPF 50</strong> (Mixi Skincare)</td><td>Yes</td><td>All skin types, dry, combination, acne-prone</td></tr>
    <tr><td><strong>Brilliant Defense SPF 50</strong> (Face Reality)</td><td>Not stated on the label</td><td>All skin types, pigmentation</td></tr>
  </tbody>
</table></div>
<p>Both Face Reality sunscreens are labeled acne-safe. By the brand's description, PowerMineral's CalmShield Complex soothes, and Brilliant Defense is a brightening formula made for every skin tone.</p>
<!--products-->
<aside class="jr-callout" data-kind="ask"><p class="jr-callout-k">Message me if</p>
<ul>
  <li>You can't tell which of the three fits you.</li>
  <li>You need mineral and want Brilliant Defense. Its label doesn't say whether it is mineral, so this guide doesn't either.</li>
  <li>A sunscreen burns, stings or leaves your skin feeling sensitive. Reach out right away so we can make changes.</li>
  <li>You have a sunburn or a fresh tan and a visit coming up. I don't treat sunburned or freshly tanned skin.</li>
  <li>You are pregnant or breastfeeding, under 18, on Accutane or a prescription, or have a condition such as rosacea or eczema. <a href="./#contact">I answer those personally</a>.</li>
</ul></aside>

<h2>What sunscreen can't do</h2>
<p>It won't clear a breakout, and it won't fade a mark by itself. Dark marks fade with time, protection and gentle, consistent care, and that takes months. Raised or pitted scars are texture, not pigment, so sunscreen doesn't change them. It doesn't cancel strong sun either: if a trip will keep you in the sun, ease off your actives that week.</p>
<aside class="jr-callout" data-kind="doctor"><p class="jr-callout-k">See a doctor for</p>
<ul>
  <li>A dark patch that is new, growing, uneven or changing, or a spot that bleeds or itches. That needs a doctor, not a product.</li>
  <li>Large, symmetrical patches on the cheeks or upper lip. They can be melasma, which we manage together with a doctor.</li>
  <li>A reaction that spreads, blisters or weeps, or hives. Swelling of the lips, tongue, throat or around the eyes, or trouble breathing, is an emergency: call 911.</li>
</ul></aside>
`,
    faq: [
      ["Does sunscreen cause breakouts?", "It depends on the sunscreen. Dermatologists say to look for “non-comedogenic” or “won't clog pores” on the label, and the Face Reality sunscreens I carry are labeled acne-safe. Take it off properly before bed."],
      ["How much sunscreen should I put on my face?", "About two finger-lengths for your face and neck. Used that way, a 2 oz sunscreen lasts about a month."],
      ["Do I need sunscreen indoors or on cloudy days?", "Yes. Sunscreen is important even when it's cloudy, and I tell clients to reapply in a room with windows: UVA passes through window glass."],
      ["Is mineral sunscreen better for acne-prone skin?", "It is what I choose for sensitive, acne-prone or freshly treated skin. Dermatologists recommend mineral, meaning zinc oxide or titanium dioxide filters, for sensitive skin."],
      ["Does sunscreen fade acne marks?", "Not by itself. Dark marks fade with time, protection and gentle, consistent care, and that takes months. Sunscreen is the protection."],
    ],
    sources: [
      { title: "Acne: Tips for managing", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/diseases/acne/skin-care/tips" },
      { title: "Sunscreen FAQs", publisher: "American Academy of Dermatology", url: "https://www.aad.org/public/everyday-care/sun-protection/sunscreen-patients/sunscreen-faqs" },
      { title: "Sunscreen: How to Help Protect Your Skin from the Sun", publisher: "U.S. Food and Drug Administration", url: "https://www.fda.gov/drugs/understanding-over-counter-medicines/sunscreen-how-help-protect-your-skin-sun" },
    ],
  },
];
