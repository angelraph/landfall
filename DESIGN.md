# Design research: three reference products

Studied live on 14 Dec 2026 (desktop, Chrome). We borrow **patterns**, never assets, copy or branding.

## 1. Stripe (stripe.com): payments, data in motion
- **Live metric in the hero.** "Global GDP running on Stripe: 1.766…%" ticks continuously. The product proves itself before you read a word.
- **Two-tone headline.** A strong statement in ink, then the same sentence continues in a muted slate tone. Light weight (300), tight negative tracking (−0.02em).
- **Animated gradient ribbon** (WebGL) behind the hero: motion without clutter.
- **Bento grid of product cards**, each holding a *miniature live UI* (checkout, billing meter, fraud scan) instead of an illustration.
- **Stats band**: 4 big numbers with one-line captions.
- Logo marquee and customer stories for proof.

## 2. Mercury (mercury.com): finance you trust
- **Cinematic, calm hero**: a centred headline (weight ~480), one line of subtext, a **pill input + primary CTA** and a secondary **"Launch demo"** you can try without signing up.
- **Plain disclaimer bar** right under the hero ("Mercury is a fintech company, not a bank…"). Honesty is part of the design.
- **Short verb-first feature titles**: "Watch bills pay themselves", "Get paid without a patchwork of tools".
- A **security/control section** ("Controls at your fingertips") and a stats row.
- Deep navy-charcoal dark surfaces (#171721), soft gradients and generous spacing.

## 3. Linear (linear.app): precision and speed
- **Dark canvas inset as a rounded panel** on a light page edge, with an announcement bar above it ("Introducing … →").
- Inter Variable, weight ~590, **line-height 1.0**, −0.01em tracking: dense and confident.
- **The real product is the hero image**: a full app frame (sidebar, tabs, live composer), not a mock-up graphic.
- **Two-line section headings**: bold claim, then a muted explanation.
- A "New · feature →" pill, crisp 1px borders, subtle inner glow, and instant page transitions.

## What Landfall takes from each
| Pattern | Source | Where in Landfall |
|---|---|---|
| Live on-chain counter in the hero (Stellar ledger, Landfall contract totals) | Stripe | Landing hero, /network |
| Two-tone headlines | Stripe + Linear | All page headers |
| Bento cards with live mini-UIs (invoice card flipping to Paid, cross-chain arc) | Stripe | Landing "three ways to pay" |
| Pill CTA + "Try the live demo" without sign-up | Mercury | Landing hero, /pay |
| Honest disclaimer bar (testnet, unaudited) | Mercury | Under the hero, footer |
| Verb-first feature titles ("Watch invoices settle themselves") | Mercury | /product |
| Dark inset product frame showing the real Desk | Linear | Landing, /product |
| Announcement pill ("New · Protocol 30 W addresses →") | Linear | Top of the landing page |
| Inter, tight tracking, 1px borders, instant route prefetch | Linear | Global |

Brand: logo 1 (navy #0A1F44 → #0B3D91, teal #12D6B0 → cyan #22C3E6). Ink on white for trust, navy for depth, teal only for "arrival" moments (Paid, settled, CTA).
