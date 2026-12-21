# The START-against-final compare sheets for the futuristic Anaheim frames (run from anywhere):
#   python3 control/gfx/anaheim-cyberpunk/scripts/sheets.py
# compare-ultra / compare-retro: one row per spot: START day, final day, START night, final night.
# compare-extra: night rain. compare-phone: the phone. compare-more: the review's frames, START left, final right.
import os
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def im(kind, name, size):
    return Image.open(os.path.join(D, kind, f'{kind}-{name}.jpg')).convert('RGB').resize(size, Image.LANCZOS)
def sheet(out, rows, size):
    w, h = size
    s = Image.new('RGB', (w * len(rows[0]), h * len(rows)))
    for r, row in enumerate(rows):
        for c, (kind, name) in enumerate(row):
            s.paste(im(kind, name, size), (c * w, r * h))
    s.save(os.path.join(D, out), quality=82)
    print(out, s.size)
SPOTS = ['lincoln', 'harbor', 'ballpark', 'side']
for g in ['ultra', 'retro']:
    sheet(f'compare-{g}.jpg', [[('start', f'{p}-day-{g}'), ('final', f'{p}-day-{g}'), ('start', f'{p}-night-{g}'), ('final', f'{p}-night-{g}')] for p in SPOTS], (480, 270))
sheet('compare-extra.jpg', [[('start', 'lincoln-night-rain-ultra'), ('final', 'lincoln-night-rain-ultra')]], (640, 360))
sheet('compare-phone.jpg', [[('start', 'phone-lincoln-night-retro'), ('final', 'phone-lincoln-night-retro')]], (375, 812))
MORE = ['dusk-lincoln-sunset-ultra', 'dusk-lincoln-sunset-retro', 'towers-lincoln-night-ultra', 'towers-lincoln-night-retro',
        'towers-statecollege-night-ultra', 'junction-orangewood-night-ultra', 'cockpit-lincoln-night-ultra',
        'vv-day-ultra', 'vv-night-ultra', 'vv-night-retro', 'diamond-day-ultra', 'diamond-night-ultra', 'diamond-night-retro']
sheet('compare-more.jpg', [[('start', n), ('final', n)] for n in MORE], (640, 360))
# the venue rows alone, larger (for a close look at the windows)
sheet('compare-venues.jpg', [[('start', n), ('final', n)] for n in MORE[7:]], (960, 540))
