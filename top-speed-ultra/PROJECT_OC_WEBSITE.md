# Project OC: the public website (OC Ultra on its own site)

Owner, 2026-12-10: "let's focus on launching this on a website for right now and then start the process to enroll in
the Apple play store". This is LAUNCH_90 **F4** (the game's own GitHub Pages site in a **public** repo, away from the
client site; fallback Cloudflare Pages) and the hosting half of **B9** (a second host and a rollback drill). The same
site hosts the privacy policy and support page App Store Connect needs (APP_STORE **B4**) and, later, `app-ads.txt`
(**B8**, `PROJECT_OC_ADS.md` part 5).

Nothing is live yet: no hosting account exists. Everything below that says "owner" is a step only you can do.

## What you do (about 10 minutes, $0)

### Option A (recommended): GitHub Pages

1. **Make a home for the game on GitHub.** Either use your own account, or (better, LAUNCH_90 F3) create a **free
   organization**: github.com > your picture > Your organizations > New organization > Free. Use the game's handle,
   for example `ocultra` (if it's taken, one fallback everywhere, such as `ocultragame`).
2. **Create a PUBLIC repository** in it (New repository > Public > tick "Add a README file" so it has a `main`
   branch). Free GitHub Pages needs a public repo. It will hold only the built site, never the game's source.
   - **Name it `<org>.github.io`** (for example `ocultra.github.io`) and the site is at the root,
     `https://ocultra.github.io/`. This is the better choice: `app-ads.txt` and `robots.txt` only work at a
     domain's root.
   - Or name it anything (for example `ocultra`) and the site is at `https://ocultra.github.io/ocultra/`. Fine for
     playing and for the privacy/support links, but AdMob's `app-ads.txt` can't live there; you'd need the custom
     domain below before AdMob.
3. **Tell Claude the repo's name** (for example "ocultra/ocultra.github.io"). Claude attaches it to the session with
   push access, builds, deploys and pushes. You never share a password.
4. **Turn Pages on**: in the repo, Settings > Pages > "Build and deployment" > Source: **Deploy from a branch** >
   Branch: **main**, folder **/ (root)** > Save. Tick **Enforce HTTPS** once it's offered. The address appears at the
   top of that page about a minute after the first push.
5. **Test on your phone over cellular** (the F4 checklist below).

### Option B (the fallback, and B9's second host): Cloudflare Pages

1. Create a free Cloudflare account (2FA on).
2. Workers & Pages > Create > Pages, then either
   - **Connect to Git**: pick the same public deploy repo; framework preset **None**, build command **empty**, build
     output directory **/**. Every push Claude makes deploys here too, so you have two hosts from one push; or
   - **Upload assets**: drag the `dist/site` folder in (Claude can make a zip).
3. The address is `https://<project>.pages.dev/` (a domain root, so `app-ads.txt` works there).
4. Rollback on Cloudflare: the project's Deployments list > a previous deployment > **Rollback to this deployment**.

### The address you get

| Choice | Game | Privacy policy (App Store Connect) | Support URL |
| --- | --- | --- | --- |
| repo `ocultra.github.io` in org `ocultra` | `https://ocultra.github.io/` | `https://ocultra.github.io/privacy.html` | `https://ocultra.github.io/support.html` |
| repo `ocultra` in org `ocultra` | `https://ocultra.github.io/ocultra/` | `…/ocultra/privacy.html` | `…/ocultra/support.html` |
| Cloudflare project `ocultra` | `https://ocultra.pages.dev/` | `https://ocultra.pages.dev/privacy.html` | `https://ocultra.pages.dev/support.html` |
| a domain later | `https://ocultra.com/` (example) | `https://ocultra.com/privacy.html` | `https://ocultra.com/support.html` |

### A domain later (~$11 a year)

Buy one at Cloudflare Registrar, Porkbun or Namecheap (a `.com` is about $10 to $12 a year at cost; avoid "first year
$1" offers that renew high). Then:
- **GitHub Pages**: repo Settings > Pages > Custom domain, enter it (GitHub writes a `CNAME` file; the deploy script
  keeps it). At the registrar add the DNS records GitHub shows (for `www`: a CNAME to `<org>.github.io`; for the bare
  domain: GitHub's four A records). Tick Enforce HTTPS when offered. Verify the domain in your GitHub org settings so no
  one else can claim it.
- **Cloudflare Pages**: the project > Custom domains > Set up a domain.
- Tell Claude the domain; the next build uses `npm run site -- --domain=<domain> --url=https://<domain>/`.
- The App Store listing's Marketing URL should be on this same domain, because AdMob looks for `app-ads.txt` on the
  domain of the developer website in the store listing.

## What Claude runs

```
npm run site                                  # public build + dist/site/ (about 40 s here)
npm run test:site                             # Playwright checks of dist/site (about 1 min here)
npm run site:deploy -- <path-to-deploy-checkout>   # copy dist/site into the deploy repo's checkout and commit
git -C <path-to-deploy-checkout> push origin main  # the script prints this; it never pushes by itself
```

- `npm run site` options: `--url=https://…/` (the live address: makes the share-card image URL absolute, which
  Facebook, iMessage and X previews want, and adds a sitemap), `--domain=…` (writes `CNAME`), `--admob-pub=pub-…`
  (writes `app-ads.txt`), `--skip-build`.
- `npm run site` rebuilds `dist/` as the public build. Run `npm run build` before republishing the owner's test artifact
  (`dist/artifact.html`). `npm run build` empties `dist/`, `dist/site` included, so deploy before rebuilding.
- The deploy script refuses a checkout of the source repo (its Pages site is the Los Güeros client site), a dirty
  checkout, or the wrong branch. It replaces the checkout's whole tree with `dist/site` (only `.git`, and a `CNAME` set
  in the Pages settings, stay).
- `build.json` on the live site names the source commit and build time, so anyone can see which build is live:
  `https://<address>/build.json`.

### Rollback (B9's drill: the live URL back one build in under 5 minutes)

```
node scripts/deploy-site.mjs <path-to-deploy-checkout> --rollback   # a revert commit: the previous build's files
git -C <path-to-deploy-checkout> push origin main
```
Then reload `https://<address>/build.json` until `source` shows the previous build (GitHub Pages usually updates in
about a minute). A revert is a normal commit, so no force-push is needed and the bad build stays in history. Rolling
back again (`--rollback` twice) re-applies it. On Cloudflare, use its Rollback button (above). Tested locally on
2026-12-09 PT against a throwaway repo (deploy, deploy, rollback: the tree went back to the first build).

## What's in `dist/site/`

Measured 2026-12-09 ~5:30 PM PT (source f15d34e plus this change): 28 files, 12.63 MiB.

| File | Size | What |
| --- | --- | --- |
| `index.html` | 12.25 MiB (7.3 MiB gzipped) | the game: the public build (owner mode off, no test switches, the store a "coming soon" preview), with the site's head: title "OC Ultra", description, Open Graph/Twitter share card, manifest, icons, and its fonts from this site |
| `fonts/` | 12 woff2 (~190 KiB) + 4 OFL licences | Big Shoulders Display, Chakra Petch, JetBrains Mono, Saira Semi Condensed (SIL OFL; the same files as the app). The page asks no other company for anything (Google Fonts is not used on the site) |
| `privacy.html` | 9.9 KiB | privacy policy for the web game and the iPhone app (from `site/privacy.html`) |
| `support.html` | 5.1 KiB | support page for both (from `site/support.html`) |
| `og-image.jpg` | 105 KiB | 1200x630 share card, cropped from the App Store drive screenshot |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | 10, 40, 9 KiB | from the app icon (`scripts/site-images.py`) |
| `manifest.webmanifest` | 0.5 KiB | "Add to Home Screen": name OC Ultra, fullscreen, the icons. No service worker yet (offline play is F5) |
| `404.html` | 1 KiB | "Wrong exit." with links back |
| `robots.txt`, `.nojekyll`, `build.json` | tiny | allow all; no Jekyll pass on GitHub; which build is live |
| `CNAME` | not written | only with `--domain=` (no domain yet) |
| `app-ads.txt` | **not written** | left out on purpose: it needs your real AdMob publisher id (`pub-` + 16 digits, AdMob > Settings > Account information), and a fake id is worse than none. Once you have it: `npm run site -- --admob-pub=pub-…` writes the one line Google gives (`google.com, pub-…, DIRECT, f08c47fec0942fa0`) |

**Host limits:** GitHub Pages: 1 GB per site, 100 MB per file (and a soft 100 GB a month of bandwidth: about 13,000
first visits a month at 7.3 MiB each; past that, add Cloudflare). Cloudflare Pages free: 25 MiB per file, 20,000 files.
The largest file, `index.html`, is 49% of Cloudflare's per-file limit. `npm run site` prints this table and fails if any
limit is crossed.

The game links its privacy policy and support page from **Settings**, beside Feedback (site build only:
`VITE_SITE_LINKS=true`; the artifact, the page opened from disk and the app show no links, because those pages aren't
beside them).

## TODOs only you can fill

- `site/privacy.html`: **the "Last updated" date** (the day it goes live), **the support email address**, **the
  developer's legal name and country** (as on the App Store). Three TODO markers on the page.
- `site/support.html`: **the support email address** (one TODO marker).
- The site's **address** (once Pages is on) and later a **domain**, so the build can use `--url` and `--domain`.
- Your **AdMob publisher id**, for `app-ads.txt` (only once the AdMob account exists; B7/B8).
- Decide: the **More menu's "Loop Lab" link** points to a claude.ai artifact
  (`https://claude.ai/artifact/FDj9Q6S961SLYBg1hMaqd1`). If that artifact isn't shared publicly, players on the site
  get a sign-in page. Keep, share it, or hide it on the site.

The older drafts in `ios-app/pages/` are the app-only versions; the site's pages (`site/`) cover both and are the ones
to host and to give App Store Connect.

## The F4 checklist (the owner, on the phone)

- [ ] Wi-Fi **off**: open the address over cellular. The loading screen moves and the menu appears.
- [ ] Start a Free Drive; drive for a minute.
- [ ] Settings > **Privacy** and **Support** open; the support email is real (no "TODO" left).
- [ ] More > Store: every item says "Coming soon"; there is no Buy button and no card form.
- [ ] Share > **Add to Home Screen**: the OC icon, and it opens full screen.
- [ ] Paste the address in a message: the preview shows the red car and "OC Ultra" (needs the `--url` build).
- [ ] `https://<address>/build.json` names the build Claude deployed.
- [ ] B9 drill (before launch): Claude rolls back one build and the live `build.json` changes in under 5 minutes.

Not part of this kit (still open): F5's boot diagnostics, safe mode, the service worker for offline play; analytics
(Cloudflare Web Analytics would need a line in the privacy policy first).
