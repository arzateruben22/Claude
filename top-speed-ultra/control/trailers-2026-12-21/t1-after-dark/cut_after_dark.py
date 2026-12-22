"""T1 "After Dark": the cut. Follows cut.json (picture, cuts, bars, fades, the card) and captions.json; the sound is sound.py's.

    python3 cut_after_dark.py --frames=<capture.mjs --out dir> --sound=<mix.wav from sound.py> --work=<scratch dir> --out=<file.mp4>
        [--sheet=<contact sheet.jpg>] [--swap=ad9-door:ad9b-arrival] [--from=ad8-skyline:6] [--grade=ad2-eclipse] [--root=<top-speed-ultra>]

A shot that is not captured yet is a dark card with its name, so the cut runs before every shot exists. It reads each shot's
capture.json and says so when a shot has the wrong length, a page error, a collision, or a lens flare left on.
"""
import argparse, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
for k in ('frames', 'sound', 'work', 'out'): ap.add_argument('--' + k, required=True)
ap.add_argument('--sheet', default=''); ap.add_argument('--swap', default=''); ap.add_argument('--grade', default=''); ap.add_argument('--from', dest='src', default=''); ap.add_argument('--root', default=os.path.normpath(os.path.join(HERE, '../../..')))
a = ap.parse_args(); os.makedirs(a.work, exist_ok=True)
C = json.load(open(os.path.join(HERE, 'cut.json'))); K = json.load(open(os.path.join(HERE, 'captions.json')))
W, H = C['size']; FPS, N = C['fps'], C['frames']
SWAP = dict(x.split(':') for x in a.swap.split(',') if x); SRC = {k: int(v) for k, v in (x.split(':') for x in a.src.split(',') if x)}
FONTS = os.path.join(a.root, 'ios-app/fonts/big-shoulders-display-latin-%d-normal.woff2'); PLAIN = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
GRADE = {k: np.interp(np.arange(256), *np.array(C['picture']['grade'][k]['curve'], float).T).round().astype(np.uint8) for k in a.grade.split(',') if k}
clamp01 = lambda k: min(1.0, max(0.0, k)); ease_out = lambda k: 1 - (1 - clamp01(k)) ** 3
rgb = lambda t: tuple(int(K['tokens'][t][i:i + 2], 16) for i in (1, 3, 5))

# ------------------------------------------------------------------------------------------------------------ words
def set_line(text, font, size, track, colour, x, y, img):
    """one tracked line drawn letter by letter (kerned), its left end at x and its capitals centred on y; returns its right end"""
    d = ImageDraw.Draw(img); f = ImageFont.truetype(font, size); top, bot = f.getbbox('H', anchor='ls')[1], f.getbbox('H', anchor='ls')[3]; base = y - (top + bot) / 2
    for i, ch in enumerate(text):
        d.text((x, base), ch, font=f, fill=colour + (255,), anchor='ls'); x += f.getlength(text[i:i + 2]) - (f.getlength(text[i + 1]) if i + 1 < len(text) else 0) + track
    return x - track
def width(text, font, size, track): f = ImageFont.truetype(font, size); return f.getlength(text) + track * (len(text) - 1)
def caption_layers(c):
    """a caption as (first frame, RGBA) layers in their final places: one, or one a word"""
    s = K['styles'][c['style']]; font = FONTS % s['weight']; tr = s['letter_spacing_em'] * s['size']; cx, cy = c['position']['x'], c['position']['y']; out = []
    if 'words' in c:
        x = cx - width(c['text'], font, s['size'], tr) / 2; f = ImageFont.truetype(font, s['size']); pos = 0
        for w in c['words']:
            i = c['text'].index(w['text'], pos); im = Image.new('RGBA', (W, H)); x0 = x + (f.getlength(c['text'][:i]) + tr * i if i else 0); set_line(w['text'], font, s['size'], tr, rgb(s['colour']), x0, cy, im); out.append((w['start'], im)); pos = i + len(w['text'])
        return out
    im = Image.new('RGBA', (W, H)); w1 = width(c['text'], font, s['size'], tr); w2 = width(c['text2'], font, s['size'], tr) if 'text2' in c else 0; gap = s.get('gap_px', 0) if w2 else 0
    x = cx - (w1 + gap + w2) / 2; set_line(c['text'], font, s['size'], tr, rgb(s['colour']), x, cy, im)
    if w2: set_line(c['text2'], font, s['size'], tr, rgb(s['text2_colour']), x + w1 + gap, cy, im)
    return [(c['start'], im)]
CAPS = [(c, [(f, np.asarray(im, np.float32) / 255) for f, im in caption_layers(c)]) for c in K['captions']]
boxes = {c['id']: [int(v) for v in Image.fromarray((np.max([l[..., 3] for _, l in ls], axis=0) * 255).astype(np.uint8)).getbbox()] for c, ls in CAPS}

# ------------------------------------------------------------------------------------------------------------ the shots
def shot_of(e): return SWAP.get(e['shot'], e['shot'])
def path_of(e, k): return os.path.join(a.frames, shot_of(e), f"f{e['source'][0] + SRC.get(e['shot'], 0) + k:04d}.jpg")
report = {'missing': [], 'warnings': [], 'captions': boxes, 'graded': list(GRADE)}
for e in C['edits']:
    if not e['shot'].startswith('ad'): continue
    n = e['cut'][1] - e['cut'][0] + 1; gone = [k for k in range(n) if not os.path.exists(path_of(e, k))]
    if gone: report['missing'].append(f"{shot_of(e)}: {len(gone)} of {n} frames")
    j = os.path.join(a.frames, shot_of(e), 'capture.json')
    if os.path.exists(j):
        q = json.load(open(j)); log = q.get('log') or {}
        if q.get('frames', n) < n: report['warnings'].append(f"{shot_of(e)}: captured {q['frames']} frames, the cut wants {n}")
        if q.get('errors'): report['warnings'].append(f"{shot_of(e)}: page errors {q['errors'][:2]}")
        if log.get('collisions'): report['warnings'].append(f"{shot_of(e)}: {log['collisions']} collision(s), first at frame {log.get('firstHit')}")
def placeholder(e, k):
    im = Image.new('RGB', (W, H), (14, 18, 30)); d = ImageDraw.Draw(im); d.text((W / 2, H / 2 - 30), f"{e['n']}  {shot_of(e)}", font=ImageFont.truetype(PLAIN, 54), fill=(150, 170, 200), anchor='mm'); d.text((W / 2, H / 2 + 40), f"not captured yet   frame {k}", font=ImageFont.truetype(PLAIN, 26), fill=(90, 105, 130), anchor='mm'); return im
def window(f):
    for w in C['picture']['window']:
        if w['cut'][0] <= f <= w['cut'][1]:
            if 'box' in w: return w['box']
            k = ease_out((f - w['cut'][0] + 1) / (w['cut'][1] - w['cut'][0] + 1)); return [int(round(p + (q - p) * k)) for p, q in zip(w['box_from'], w['box_to'])]
    return [0, 0, W, H]

# ------------------------------------------------------------------------------------------------------------ the owner's end card at its own size
def card_frames(e):
    n = e['cut'][1] - e['cut'][0] + 1; p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(e['source'][0] / FPS), '-i', os.path.join(a.root, e['source_file']), '-frames:v', str(n), '-vf',
        'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
    x0, y0, x1, y1 = e['fill']; h, w = y1 - y0, x1 - x0; held = None
    sm = lambda v, m=21: np.stack([np.convolve(np.pad(v[:, c], m // 2, mode='edge'), np.ones(m) / m, 'valid') for c in range(3)], 1)
    while True:
        raw = p.stdout.read(W * H * 3)
        if len(raw) == W * H * 3:
            im = np.frombuffer(raw, np.uint8).reshape(H, W, 3).astype(np.float32).copy(); T_, B_, L_, R_ = sm(im[y0 - 1, x0:x1]), sm(im[y1, x0:x1]), sm(im[y0:y1, x0 - 1]), sm(im[y0:y1, x1])
            v = (np.arange(h) / (h - 1))[:, None, None]; u = (np.arange(w) / (w - 1))[None, :, None]; c00, c10, c01, c11 = T_[0], T_[-1], B_[0], B_[-1]
            im[y0:y1, x0:x1] = (1 - v) * T_[None] + v * B_[None] + (1 - u) * L_[:, None] + u * R_[:, None] - ((1 - u) * (1 - v) * c00 + u * (1 - v) * c10 + (1 - u) * v * c01 + u * v * c11); held = im
        yield held
# ------------------------------------------------------------------------------------------------------------ frame by frame
PIC = os.path.join(a.work, 'picture.mp4')
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '16', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', PIC], stdin=subprocess.PIPE)
thumbs, card = [], None
for f in range(N):
    e = next(x for x in C['edits'] if x['cut'][0] <= f <= x['cut'][1]); k = f - e['cut'][0]; arr = np.zeros((H, W, 3), np.float32)
    if e['shot'] == 'card': card = card or card_frames(e); arr = next(card).copy()
    elif e['shot'] != 'black':
        p = path_of(e, k); im = Image.open(p).convert('RGB') if os.path.exists(p) else placeholder(e, k); x, y, w, h = window(f)
        if e['shot'] in GRADE: im = Image.fromarray(GRADE[e['shot']][np.asarray(im)])
        if im.size == (W, H) and h < H: arr[y:y + h] = np.asarray(im, np.float32)[y:y + h]                       # a full frame under bars that are still opening
        else:
            if im.size != (w, h): report['warnings'].append(f"{shot_of(e)}: a frame is {im.size[0]}x{im.size[1]}, the window {w}x{h}: scaled") if k == 0 else None; im = im.resize((w, h), Image.LANCZOS)
            arr[y:y + h, x:x + w] = np.asarray(im, np.float32)
    if 'fade_out' in e and f >= e['fade_out'][0]: arr *= 1 - (f - e['fade_out'][0] + 1) / (e['fade_out'][1] - e['fade_out'][0] + 1)
    for c, layers in CAPS:
        if not c['start'] <= f <= c['end']: continue
        for start, L in layers:
            al = clamp01((f - start + 1) / c['in']) * (clamp01((c['end'] - f + 1) / (c['out'] + 1)) if c['out'] else 1)
            if e['shot'] == 'card' and f >= e['fade_out'][0]: al *= 1 - (f - e['fade_out'][0] + 1) / (e['fade_out'][1] - e['fade_out'][0] + 1)
            if al > 0: A = L[..., 3:4] * al; arr = arr * (1 - A) + L[..., :3] * 255 * A
    out = np.clip(arr + 0.5, 0, 255).astype(np.uint8); enc.stdin.write(out.tobytes())
    if f % 15 == 0 or f in (537, 543, 899): thumbs.append((f, Image.fromarray(out).resize((320, 180), Image.LANCZOS)))
enc.stdin.close(); assert enc.wait() == 0
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', PIC, '-i', a.sound, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', f'{N / FPS}', '-movflags', '+faststart', a.out], check=True)
pr = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,nb_read_frames,width,height,duration', '-of', 'json', a.out], capture_output=True, text=True).stdout)
report['file'] = {'video': [(s.get('width'), s.get('height'), s.get('nb_read_frames'), s.get('duration')) for s in pr['streams'] if s['codec_type'] == 'video'], 'audio_s': [s.get('duration') for s in pr['streams'] if s['codec_type'] == 'audio'], 'mb': round(os.path.getsize(a.out) / 1e6, 1)}
if a.sheet:
    cols = 6; rows = -(-len(thumbs) // cols); S = Image.new('RGB', (cols * 324, rows * 200), (30, 30, 34)); d = ImageDraw.Draw(S); f14 = ImageFont.truetype(PLAIN, 13)
    for i, (f, t) in enumerate(thumbs): x, y = (i % cols) * 324, (i // cols) * 200; S.paste(t, (x, y)); d.text((x + 4, y + 182), f'{f / FPS:5.2f} s   frame {f}', font=f14, fill=(225, 225, 225))
    S.save(a.sheet, quality=88)
print(json.dumps(report, indent=1))
