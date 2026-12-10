# The public website's images (PROJECT_OC_WEBSITE.md), made once from files already in the repo and committed in site/:
#   site/og-image.jpg        1200x630 share card: the App Store drive shot (ios-app/store/screenshots/6.5/landscape-2-drive.png)
#   site/icon-512.png, icon-192.png, apple-touch-icon.png (180): the app icon (ios-app/assets/icon-1024.png)
# Rerun after either source changes:  python3 scripts/site-images.py
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent.parent
out = root / 'site'
out.mkdir(exist_ok=True)
shot = Image.open(root / 'ios-app/store/screenshots/6.5/landscape-2-drive.png').convert('RGB')
w, h = shot.size
cw = round(h * 1200 / 630)                      # 1.905:1, centred (trims the edge of the touch controls)
x = (w - cw) // 2
shot.crop((x, 0, x + cw, h)).resize((1200, 630), Image.LANCZOS).save(out / 'og-image.jpg', quality=84, optimize=True, progressive=True)
icon = Image.open(root / 'ios-app/assets/icon-1024.png').convert('RGB')
for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180)):
    icon.resize((size, size), Image.LANCZOS).save(out / name, optimize=True)
for f in sorted(out.iterdir()):
    if f.suffix in ('.jpg', '.png'): print(f'{f.name}: {f.stat().st_size // 1024} KB')
