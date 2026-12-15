# Components the owner pasted from 21st.dev

Each file has the owner's note, what it became in Spot Me, and the original prompt and code word for word. The app is
vanilla JS, so these were ported (see `docs/handoff/DESIGN.md` → "When the owner pastes a component").

| File | Component | Became |
|---|---|---|
| `1-gateway-flow.md` | GatewayFlow | "the gate" on the Locked in card: one stream per person into the countdown plate (`js/gate.js`) |
| `2-testimonials-marquee-3d.md` | 3D testimonials marquee | 3D wall of real partner reviews (`js/reviews.js`) |
| `3-expandable-tabs.md` | Expandable tabs | phone bottom bar (`.bn-expand`) |
| `4-onboarding-stepper.md` | Onboarding stepper | 4-step partner review sheet (`js/reviews.js`) |
| `5-liquid-glass-helix-carousel.md` | Liquid-glass helix carousel | "This week's PRs" (`js/helix.js`) |

GatewayFlow is used once, where it shows real people: the top of each Locked in card on Sessions. It is not a step flow
(the original is dotted lines converging on a point), so the Feed welcome, a post confirmation and streams on the Feed card
were left out as decoration. The open-seat version for an empty Sessions tab is still open (KNOWN_ISSUES).
