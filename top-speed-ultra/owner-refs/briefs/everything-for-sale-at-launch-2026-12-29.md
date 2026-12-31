# Everything for sale from the first launch (2026-12-29)

The owner: "I want everything live and up for sale from the very first launch." It replaces the Dec 28 plan (three items in version 1).

**On sale at launch, in the iPhone app, through Apple's In-App Purchase:** the three that are done (OC Hypercar $9.99, Ultra graphics $9.99, Founders
Package $4.99) and, new: OC Hypercar Founder Edition $24.99 (333, numbered by our server), Ultra Gems packs, Starter, OC Ultra Club (renews), California
Nights Ultra Pass, paid cases (bought with gems), the Chad pack. Prices are the catalogs' own (`src/store/catalog.json`, `src/ultra/rules.ts` PRODUCTS).

**What must be true first**
1. The server runs in production, not sandbox alone: production receipts verified, `ULTRA_CHECKOUT` has a live value, every table's rules checked, a player's
   age and country set by a sound path (today a missing `ultra_policy` row blocks every purchase and nothing writes one).
2. Sign in with Apple, cloud save, account deletion and Restore work in the store build (`cloudEnabled` is for the sandbox alone today).
3. Signed-in players still earn gems (no trusted reporter exists today, so an online wallet earns nothing).
4. The Swift plugin sells consumables, the subscription and the Pass, and never finishes a transaction the server has not written down.
5. Every product is in `ios-app/store/products.md` and `OCUltra.storekit`, with the words Apple needs.

**Rules that do not move:** real gems only once the server's ledger and cloud save are live; odds 60/30/9/1 %, shown before paying, no hints of a guarantee; no
power, no credits for money; paid cases need an adult or a parent's yes as the rules say now; nothing sells until the owner says live; no key, address of the
project or account detail in this public repository; no test loosened.
