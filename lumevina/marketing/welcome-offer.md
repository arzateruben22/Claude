# The welcome offer: a first order without a lower shelf

Why not a discount on the shelf price: the brands' minimum advertised price rules, and the margin (professional skincare retails at about double wholesale, so she earns at the shelf price). A first-order perk does the same job without breaking either.

## What a first-time customer gets

1. **Free pickup at the studio** (already on the site): no shipping, and a reason to book a facial.
2. **The $10 welcome reward** (v3; already built): a free profile earns $10 toward a first $75+ booking or skincare order, once. Not printed in ads (that would be an advertised price); given in the welcome email, the Instagram bio and by the chat when someone asks about a first order.

Evelyn dropped the WELCOME10 code on Dec 2 2026, so there is nothing to set up in Stripe for it. The website's checkout still accepts a promotion code if she ever makes one (`allow_promotion_codes` in `functions/create-checkout`).

## Where the offer is mentioned

- The welcome email (the client-invite email from the dashboard; it already says "$10 toward your first $75+ booking or skincare order") and the chat's answer to "do you have a first-order discount?".
- The Instagram bio: "Woodland Hills · facials, peels, waxing · her shelf online, free pickup · a free profile = $10 off a first $75+ order".
- Not in paid ads, not on the shop page.

## What it costs

$10 on a first $75+ booking or order, and only when a new client uses it, against a client who, if they come in, is worth a facial a month. If a first order is pickup, the shipping saving alone covers it.
