# Lumevina website: standing notes for Claude

## Product pages: keep them in step with the products (the owner asked to always be reminded)

Every product has its own page (`shop/<brand>-<product>/`), plus `shop/`, `sitemap.xml` and `js/product-pages.js`,
all made by `scripts/build-product-pages.mjs`. They do not update themselves.

- At the start of any work on this site, run `node scripts/check-product-pages.mjs` (from `lumevina/`).
  If it lists products without a page, tell the owner first thing, before anything else.
- Whenever `js/catalog.js`, `js/product-details.js` or `index.html` changes, rebuild before publishing:
  `node scripts/build-product-pages.mjs --site https://lumevina.com`, then commit the regenerated files with the change.
- A product Evelyn added only in Studio has no photo or description in `js/catalog.js`: add it there, then rebuild.
- Pushing to the branch `claude/landing-page-redesign-payments-mqp9sd` publishes the live site: only with the owner's OK.

## Working rules the owner set (Dec 2026)

- Nothing changes on lumevina.com, in Supabase or in Studio without the owner's OK for that specific change.
  Work on `claude/keen-wright-54a14d`, show it (screenshots, the preview artifact
  https://claude.ai/artifact/FqvGrgUkWGCYw75xaWTgpa), then ask.
- Going live: cherry-pick the approved commits onto a worktree of `claude/landing-page-redesign-payments-mqp9sd`
  (`git cherry -v FETCH_HEAD HEAD` lists what live lacks), rebuild product pages, deploy any changed edge functions
  (`npx supabase functions deploy <fn> --project-ref jvyfpinskbcuojpbvrhu --use-api`), push, then watch the
  Cloudflare build check-runs on that commit.
- Never put a key or token in chat or in the repo. Measure and test before saying something works; say what's unverified.
- Skin guides (`scripts/journal-articles.mjs`) speak in Evelyn's voice: every line must match her answers in
  `knowledge/` (routine.md, client-questions/, concerns/, hard-lines.md) and her product guide. No results promises,
  never call a reaction "normal", no other brands. The studio is described as Woodland Hills.
