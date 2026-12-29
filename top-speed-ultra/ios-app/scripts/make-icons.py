"""The app icon and the launch screen, from the game's own OC mark (PROJECT_OC_APP_STORE.md A4).

    python3 scripts/make-icons.py      (from ios-app/; needs Pillow)

The letterform is the game's mask (../src/ui/assets/oc-mask.png, 960 x 343: the owner's sunset wordmark's alpha, the
same mask the menu fills with chrome), filled here with the wordmark's own sunset colours (../src/ui/assets/
oc-theme.css: --amber, --sunset, --ember) over the loading screen's night blue (#060d18, ../src/ui/styles.css), with a
low sunset glow on the horizon. Apple's rules for the master: 1024 x 1024, square corners (iOS rounds them), no
transparency, sRGB.

Writes:
  assets/icon-1024.png                                       the master (App Store Connect takes this one)
  ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png   the same file, the Xcode project's one icon size
  assets/splash-2732.png and the Splash image set's three files   the launch screen: the mark, centred, on the blue
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent.parent
MASK = HERE.parent / 'src' / 'ui' / 'assets' / 'oc-mask.png'
NIGHT = (6, 13, 24)            # #060d18
AMBER, SUNSET, EMBER = (254, 188, 49), (253, 145, 35), (238, 30, 10)


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def vgrad(w, h, stops):
    """a vertical gradient through (position 0..1, colour) stops"""
    im = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
            if p0 <= t <= p1:
                im.putpixel((0, y), lerp(c0, c1, (t - p0) / max(1e-6, p1 - p0)))
                break
    return im.resize((w, h))


def mark(width):
    """the OC letterform at this width, filled with the sunset: an RGBA image"""
    m = Image.open(MASK).convert('LA').split()[-1]
    h = round(width * m.height / m.width)
    alpha = m.resize((width, h), Image.LANCZOS)
    fill = vgrad(width, h, [(0, AMBER), (0.45, SUNSET), (1, EMBER)]).convert('RGBA')
    fill.putalpha(alpha)
    return fill


def scene(size, mark_w, glow_y):
    bg = vgrad(size, size, [(0, (4, 9, 18)), (0.55, NIGHT), (1, (10, 20, 38))]).convert('RGBA')
    # a low sunset glow behind the mark, soft
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    gw, gh = size * 0.9, size * 0.34
    d.ellipse([size / 2 - gw / 2, glow_y - gh / 2, size / 2 + gw / 2, glow_y + gh / 2], fill=SUNSET + (120,))
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.09))
    bg = Image.alpha_composite(bg, glow)
    mk = mark(mark_w)
    # a dark drop shadow so the letters stand off the glow
    sh = Image.new('RGBA', mk.size, (0, 0, 0, 0))
    sh.putalpha(mk.split()[-1].point(lambda a: int(a * 0.55)))
    sh = sh.filter(ImageFilter.GaussianBlur(mark_w * 0.012))
    x, y = (size - mk.width) // 2, (size - mk.height) // 2
    bg.alpha_composite(sh, (x, y + round(mark_w * 0.012)))
    bg.alpha_composite(mk, (x, y))
    return bg.convert('RGB')     # no transparency


def main():
    (HERE / 'assets').mkdir(exist_ok=True)
    # The icon is the owner's pick (2026-12-28: the police lights in the mirror,
    # owner-refs/images/chatgpt-launch-2026-12-28/05-4-in-pursuit.png). It is copied, never drawn here.
    src = HERE.parent / 'owner-refs' / 'images' / 'chatgpt-launch-2026-12-28' / '05-4-in-pursuit.png'
    icon = Image.open(src).convert('RGB').resize((1024, 1024))
    icon.save(HERE / 'assets' / 'icon-1024.png', optimize=True)
    appicon = HERE / 'ios' / 'App' / 'App' / 'Assets.xcassets' / 'AppIcon.appiconset' / 'AppIcon-512@2x.png'
    if appicon.parent.exists():
        icon.save(appicon, optimize=True)
    # the launch screen: aspect-fill on a 2732 square, so the mark is sized to survive the crop of an upright phone
    # (about 1260 px of the width show) and of a sideways one (about 1260 px of the height)
    # the owner's launch picture (2026-12-28, the car in the police lights) when it is there: fitted to the full height,
    # centred on black, so an upright phone shows all of it; otherwise the mark on the blue
    launch = HERE.parent / 'owner-refs' / 'images' / 'chatgpt-launch-2026-12-28' / '07-launch-screen' / 'launch-1290x2796.png'
    if launch.exists():
        src = Image.open(launch).convert('RGB')
        w = round(src.width * 2732 / src.height)
        splash = Image.new('RGB', (2732, 2732), (0, 0, 0))
        splash.paste(src.resize((w, 2732), Image.LANCZOS), ((2732 - w) // 2, 0))
    else:
        splash = Image.new('RGB', (2732, 2732), NIGHT)
        mk = mark(900)
        splash.paste(mk, ((2732 - mk.width) // 2, (2732 - mk.height) // 2), mk)
    splash.save(HERE / 'assets' / 'splash-2732.png', optimize=True)
    sets = HERE / 'ios' / 'App' / 'App' / 'Assets.xcassets' / 'Splash.imageset'
    if sets.exists():
        for n in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
            splash.save(sets / n, optimize=True)
    print('icon-1024.png', icon.size, icon.mode, '| splash-2732.png', splash.size)


if __name__ == '__main__':
    main()
