#!/bin/bash
# Everything Lumevina: the hub page and every page it opens, built fresh into one folder for the
# claude.ai preview (published with index.html as the page and the rest as files beside it):
#   index.html      the hub (docs/hub/index.html)
#   site.html       the home page, v4 (booking here, membership, Glow Points, Skin School switched on)
#   site-simple.html  the same site as v2 (booking on GlossGenius, no membership or points), so Evelyn can compare
#   school.html     Skin School; each lesson's video plays from the preview's asset store
#   dashboard.html  Evelyn's dashboard, v4 like the website beside it (a booking made on site.html is in its Calendar)
#   dashboard-simple.html  the same dashboard as v2 (clients book on GlossGenius)      app.html   the iPhone app sample
#   blueprint.html  the Growth Blueprint    plan.html      the first 90 days
#   shipping.html   the shipping kit        privacy.html   the privacy policy
#   guide.html      the product guide, with Lumevina-Product-Guide.pdf beside it
#   img/            each card's picture of the page it opens (docs/hub/img, from hub-shots.mjs)
# Run from anywhere:  scripts/preview/build-hub.sh <out dir>
set -e
OUT=${1:?usage: build-hub.sh <out dir>}
cd "$(dirname "$0")/../.."
mkdir -p "$OUT/img" "$OUT/.bp" "$OUT/.plan"
node scripts/build-single-file.mjs
node scripts/build-single-file.mjs dashboard.html dist/dashboard.html
node scripts/build-single-file.mjs checkout.html dist/checkout.html
node scripts/build-single-file.mjs shipping-kit.html dist/shipping.html
node scripts/build-single-file.mjs privacy.html dist/privacy.html
python3 scripts/preview/fold.py dist/lumevina.html "$OUT/site.html" "Lumevina" v4 file
python3 scripts/preview/fold.py dist/lumevina.html "$OUT/site-simple.html" "Lumevina" v2 file v4
python3 scripts/preview/fold-school.py school.html "$OUT/school.html" v4 hub
cp dist/privacy.html "$OUT/privacy.html"
# her dashboard: v4 like the website copy it sits beside (the two share this browser's bookings, so what a guest books on site.html is
# in the Calendar and Checkout), and the same dashboard as v2 for when clients still book on GlossGenius
python3 scripts/preview/fold.py dist/dashboard.html "$OUT/dashboard.html" "Studio" v4 file none
python3 scripts/preview/fold.py dist/dashboard.html "$OUT/dashboard-simple.html" "Studio" v2 file none
# Evelyn's checkout screen, with booking on the website (v4) so it has guests; its "Your website" tile goes to the hub's copy of the site
python3 scripts/preview/fold.py dist/checkout.html "$OUT/checkout.html" "Check out" v4 file none
sed -i 's#"Your website", "index.html"#"Your website", "site.html"#' "$OUT/checkout.html"
# the dashboard's "Your website" links go to the hub's copy of the site
sed -i 's/data-site-link href="index.html"/data-site-link href="site.html"/g' "$OUT/dashboard.html"
sed -i 's/data-site-link href="index.html"/data-site-link href="site-simple.html"/g' "$OUT/dashboard-simple.html"
python3 docs/blueprint/build.py "$OUT/.bp" >/dev/null && cp "$OUT/.bp/web.html" "$OUT/blueprint.html"
python3 docs/launch-plan/build.py "$OUT/.plan" >/dev/null && cp "$OUT/.plan/web.html" "$OUT/plan.html"
# these two were written as artifact pages (the viewer added the document around them); beside the hub they need their own
for p in "docs/app-sample/index.html:app.html" "dist/shipping.html:shipping.html"; do
  python3 - "${p%%:*}" "$OUT/${p##*:}" <<'PY'
import sys
s = open(sys.argv[1], encoding="utf-8").read()
if not s.lstrip().lower().startswith("<!doctype"):
    head = '<!doctype html>\n<style>body{margin:0}img{max-width:100%}</style>\n'
    if 'name="viewport"' not in s[:4000]: head += '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    s = head + s
open(sys.argv[2], "w", encoding="utf-8").write(s)
PY
done
# the shipping kit's links to the website go to the hub's copy of the site too
sed -i 's/data-site-link href="index.html/data-site-link href="site.html/g' "$OUT/shipping.html"
python3 scripts/preview/fold-guide.py docs/product-guide/index.html "$OUT/guide.html" && cp docs/Lumevina-Product-Guide.pdf "$OUT/"
cp docs/hub/index.html "$OUT/index.html"
# every page the hub opens gets a way back to it: a small "← Everything Lumevina" pill, bottom centre; on the site's own two pages,
# on a phone (where the menu button shows), the pill would sit over the service rows, so the way back is the last line of the menu there
python3 - "$OUT" <<'PY'
import sys, os, re
out = sys.argv[1]
BACK = ('<a href="index.html" class="hub-back" aria-label="Back to Everything Lumevina" style="position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));'
        'transform:translateX(-50%);z-index:2147483000;display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:999px;'
        'background:#171717;color:#FBFAF7;font:600 13px/1 -apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif;text-decoration:none;'
        'box-shadow:0 6px 20px rgba(0,0,0,.22);-webkit-tap-highlight-color:transparent">&larr; Everything Lumevina</a>')
HUB_MENU = '<a class="mm-hub" href="index.html" style="--i:6">&larr; Everything Lumevina</a>'
HUB_CSS = '<style>@media (max-width:900px){.hub-back{display:none!important}}</style>'
for f in sorted(os.listdir(out)):
    if not f.endswith(".html") or f == "index.html":
        continue
    path = os.path.join(out, f)
    s = open(path, encoding="utf-8").read()
    if 'class="hub-back"' in s:
        continue
    back = BACK
    if f in ("site.html", "site-simple.html"):
        m = re.search(r'(<nav class="mm-links"[^>]*>.*?)(</nav>)', s, re.S)
        if m:
            s = s[:m.end(1)] + HUB_MENU + s[m.start(2):]
            back = HUB_CSS + back
    if f == "checkout.html":   # its tab bar sits at the bottom: the way back goes top right
        back = back.replace('left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%)', 'right:12px;top:calc(10px + env(safe-area-inset-top))')
    if f in ("dashboard.html", "dashboard-simple.html"):   # as the app (on a phone) its tab bar sits at the bottom too: the way back floats just above the bar
        back = '<style>html.app .hub-back{bottom:calc(74px + env(safe-area-inset-bottom)) !important}</style>' + back
    i = s.lower().rfind("</body>")
    s = s[:i] + back + s[i:] if i != -1 else s + back
    open(path, "w", encoding="utf-8").write(s)
PY
# each card's picture of the page it opens (docs/hub/img; refresh with scripts/preview/hub-shots.mjs "$OUT")
cp docs/hub/img/*.jpg "$OUT/img/"
echo "built $OUT: $(ls "$OUT" | tr '\n' ' ')"
