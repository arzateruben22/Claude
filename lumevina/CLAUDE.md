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
