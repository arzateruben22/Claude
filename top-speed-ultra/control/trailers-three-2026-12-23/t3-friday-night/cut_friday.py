#!/usr/bin/env python3
"""T3 "Friday Night in OC": the cut. It follows cut.json and captions.json beside it and holds no times of its own.

  python3 -B cut_friday.py --frames=<capture.mjs --out dir> --sound=<friday-night.wav from sound.py> --work=<scratch dir> --out=<file.mp4>
      [--sheet=<one picture a cut, .jpg>] [--stills=30,80,...] [--swap=fn1-wing:fn1b-wing-shut]
      [--label=<words across the top>] [--height=1920]

--frames holds <shot>/f0000.jpg ... and <shot>/capture.json. The bubbles hang over the heads its walk log gives. A shot with no frames is a
dark card with its name, so the cut runs before every shot exists. It says so when a capture is short, had a page error, a collision, a flare,
a run that ended or not exactly one patrol car, when the party guest is not the same person in every shot, and when a bubble covers a face.
Tried on previs frames only (the animatic): no real capture has been through it yet."""
import argparse, functools, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
from words import Words
ap = argparse.ArgumentParser()
ap.add_argument('--frames', required=True); ap.add_argument('--work', required=True)
for k in ('sound', 'out', 'sheet', 'stills', 'swap', 'label'): ap.add_argument('--' + k, default='')
ap.add_argument('--cut', default='cut.json')
ap.add_argument('--height', type=int, default=1920); a = ap.parse_args(); os.makedirs(a.work, exist_ok=True)
C = json.load(open(os.path.join(HERE, a.cut))); K = json.load(open(os.path.join(HERE, C['captions'])))
W, H = C['size']; FPS, N, SEGS = C['fps'], C['frames'], C['segments']; SWAP = dict(x.split(':') for x in a.swap.split(',') if x); PLAIN = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
seg_at = [s for s in SEGS for _ in range(s['frames'])]; assert len(seg_at) == N
def src_of(f):
    """the shot and the capture frame that the cut shows on frame f (segments: src and step)"""
    s = seg_at[f]; k = f - s['out'][0]; st = s['step']
    if isinstance(st, int): return s['shot'], s['src'][0] + (k // st if st else 0)
    n, t = s['src'][0], 0
    while True:
        d = [q for at, q in st if n >= at][-1]
        if k < t + d: return s['shot'], n
        t += d; n += 1

# ---------------------------------------------------------------- the captures, and what is wrong with them
folder = lambda shot: os.path.join(a.frames, SWAP.get(shot, shot)); heads, notes, missing = {}, [], []
party = {}
for q in C['captures']:
    shot, want = q['id'], q['frames']; d = folder(shot); got = sum(os.path.exists(os.path.join(d, f'f{i:04d}.jpg')) for i in range(want))
    if got < want: missing.append(f'{shot}: {want - got} of {want} frames')
    j = os.path.join(d, 'capture.json')
    if not os.path.exists(j): continue
    c = json.load(open(j)); log = c.get('log') or {}; walk = log.get('walk')
    if c.get('errors'): notes.append(f"{shot}: page errors {c['errors'][:2]}")
    if log.get('collisions'): notes.append(f"{shot}: {log['collisions']} collisions")
    if log.get('flareFrames'): notes.append(f"{shot}: a lens flare on {len(log['flareFrames'])} frames")
    rows = log.get('trace') or []; cops = {r['cops'] for r in rows if isinstance(r, dict) and r.get('cops') is not None}
    if shot in ('fn10-siren', 'fn12a-run', 'fn12b-picture') and cops and cops != {1}: notes.append(f'{shot}: patrol cars {sorted(cops)}, not always one')
    if any(isinstance(r, dict) and r.get('over') for r in rows): notes.append(f'{shot}: the run ended while it was filmed')
    if walk:
        heads[shot] = walk['log']
        for m in walk['notes']:
            if m['what'].startswith('the party guest is'): party[shot] = m['what'][19:]
            if m['what'].startswith('press') and not m['what'].endswith('start'): notes.append(f"{shot}: {m['what']}")
if len(set(party.values())) > 1: notes.append(f'the party guest changes: {party}')
words = Words(heads, src_of, os.path.join(HERE, C['captions'])); notes += words.warn

# ---------------------------------------------------------------- the picture
@functools.lru_cache(6)
def load(shot, n):
    p = os.path.join(folder(shot), f'f{n:04d}.jpg')
    if os.path.exists(p): im = Image.open(p).convert('RGB'); return im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS)
    im = Image.new('RGB', (W, H), (3, 9, 21)); d = ImageDraw.Draw(im); d.text((90, 900), shot, font=ImageFont.truetype(PLAIN, 64), fill=(139, 214, 255)); d.text((90, 990), f'frame {n}: not captured yet', font=ImageFont.truetype(PLAIN, 36), fill=(255, 189, 61)); return im
def zoom(im, z, at):
    x = min(max(at[0] - at[0] / z, 0), W - W / z); y = min(max(at[1] - at[1] / z, 0), H - H / z); return im.resize((W, H), Image.LANCZOS, box=(x, y, x + W / z, y + H / z))
@functools.lru_cache(2)
def print_of(shot, n, tilt):
    """the still as a photograph: the print (its white border, tilted) and what lies behind it (itself, blurred and dark)"""
    im = load(shot, n); back = Image.fromarray((np.asarray(im.resize((W // 4, H // 4), Image.BOX).filter(ImageFilter.GaussianBlur(10)).resize((W, H), Image.BICUBIC), np.float32) * 0.35).astype(np.uint8))
    p = ImageOps.expand(im.resize((round(W * 0.9), round(H * 0.9)), Image.LANCZOS), 22, (250, 250, 248)).convert('RGBA'); return p.rotate(tilt, Image.BICUBIC, expand=True), back
def photo(shot, n, tilt, k):
    p, back = print_of(shot, n, tilt); z = (1.06, 1.025, 0.995, 1.0)[min(3, k)]; q = p if z == 1 else p.resize((round(p.width * z), round(p.height * z)), Image.BICUBIC); out = back.convert('RGBA'); x, y = (W - q.width) // 2, (H - q.height) // 2
    sh = Image.new('L', (W, H), 0); sh.paste(q.getchannel('A').point(lambda v: int(v * 0.6)), (x, y + 18)); out.paste((0, 0, 0, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(24))); layer = Image.new('RGBA', (W, H), (0, 0, 0, 0)); layer.paste(q, (x, y)); out.alpha_composite(layer); return out.convert('RGB')
@functools.lru_cache(1)
def end_card():
    """the owner's own card (the v60 trailer's last frames), re-set at 9:16 as cut_promo.py's EndCard does: his background with his words filled in, stretched
    to the tall frame, his logo and its TOP SPEED line 840 px wide round (504, 820); and how far up his own fade is on each frame"""
    src = os.path.join(ROOT, C['end_card']['from'].split(',')[0])
    get = lambda at, n, vf: subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(at), '-i', src, '-frames:v', str(n), '-vf', vf, '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    card = np.frombuffer(get(24.95, 1, 'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24'), np.uint8).reshape(1080, 1920, 3).astype(np.float32); lum = card.mean(2)
    soft = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).resize((240, 135), Image.BOX).resize((1920, 1080), Image.BILINEAR), np.float32); ink = np.abs(lum - soft) > 6; rows = np.unique(np.where(ink)[0]); cut = rows[int(np.argmax(np.diff(rows)))]; clean = card.copy(); boxes = []
    for part in (ink & (np.arange(1080)[:, None] <= cut), ink & (np.arange(1080)[:, None] > cut)):
        ys, xs = np.where(part); x0, y0, x1, y1 = xs.min() - 24, ys.min() - 24, xs.max() + 25, ys.max() + 25; boxes.append((x0, y0, x1, y1)); v = np.linspace(0, 1, y1 - y0)[:, None, None]; u = np.linspace(0, 1, x1 - x0)[None, :, None]
        T, B, L, R = card[y0 - 1, x0:x1].mean(0), card[y1, x0:x1].mean(0), card[y0:y1, x0 - 1].mean(0), card[y0:y1, x1].mean(0); clean[y0:y1, x0:x1] = ((1 - v) * T + v * B + (1 - u) * L + u * R) / 2
    x0, y0, x1, y1 = boxes[0]; box, bg = card[y0:y1, x0:x1], clean[y0:y1, x0:x1]; al = np.clip(((box - bg).max(2) - 7) / 28, 0, 1)[..., None]; col = np.where(al > 0, (box - bg * (1 - al)) / np.maximum(al, 0.05), 0)
    logo = Image.fromarray(np.concatenate([np.clip(col, 0, 255), al * 255], 2).astype(np.uint8), 'RGBA'); logo = logo.resize((840, round(logo.height * 840 / logo.width)), Image.LANCZOS); im = Image.fromarray(np.clip(clean, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).convert('RGBA'); im.alpha_composite(logo, (504 - 420, 820 - logo.height // 2))
    lv = np.frombuffer(get(20.0, 30, 'scale=96:54:flags=area,format=gray'), np.uint8).reshape(-1, 54 * 96).mean(1); return np.asarray(im.convert('RGB'), np.float32), np.minimum(1, lv / lv[-1])
def picture(f):
    s = seg_at[f]; k = f - s['out'][0]
    if s['shot'] == 'end-card': im, up = end_card(); lv = up[min(k, len(up) - 1)]; return Image.fromarray(np.clip(im * lv + 0.5, 0, 255).astype(np.uint8))
    shot, n = src_of(f); fx = {q['fx']: q for q in s['fx']}
    if 'photo' in fx: im = photo(shot, n, fx['photo']['tilt'], k)
    else:
        im = load(shot, n)
        if 'push' in fx: q = fx['push']; im = zoom(im, q['from'] + (q['to'] - q['from']) * k / max(1, s['frames'] - 1), q['at'])
    if s['transition'] == 'flash' and k < 3: im = Image.blend(im, Image.new('RGB', (W, H), (255, 255, 255)), (0.70, 0.34, 0.12)[k])
    return im
def frame(f):
    im = words.draw(picture(f), f); f0, f1 = C['end_card']['fade_out']
    if f >= f0: im = Image.fromarray((np.asarray(im, np.float32) * (1 - (f - f0 + 1) / (f1 - f0 + 1))).astype(np.uint8))
    if a.label: d = ImageDraw.Draw(im, 'RGBA'); d.rectangle([0, 0, W, 92], fill=(0, 0, 0, 170)); d.text((W / 2, 46), a.label, font=ImageFont.truetype(PLAIN, 34), fill=(255, 255, 255, 235), anchor='mm')
    return im

# ---------------------------------------------------------------- out
if a.stills:
    for f in map(int, a.stills.split(',')): frame(f).save(os.path.join(a.work, f'still-{f:04d}.jpg'), quality=92)
if a.sheet:
    cols, w, h = 8, 270, 480; sh = Image.new('RGB', (cols * (w + 8) + 8, -(-len(SEGS) // cols) * (h + 44) + 44), (9, 11, 16)); d = ImageDraw.Draw(sh); fo = ImageFont.truetype(PLAIN, 13); d.text((10, 14), a.label or 'T3 "Friday Night in OC"', font=ImageFont.truetype(PLAIN, 16), fill=(235, 238, 245))
    for i, s in enumerate(SEGS):
        said = [c['start'] for c in K['captions'] if c['style'] == 'bubble' and s['out'][0] <= c['start'] <= s['out'][1]]; f = min(s['out'][1], max(said) + 8) if said else s['out'][0] + (s['frames'] - 1) * 3 // 4; x, y = 8 + (i % cols) * (w + 8), 40 + (i // cols) * (h + 44)
        sh.paste(frame(f).resize((w, h), Image.LANCZOS), (x, y)); d.text((x + 2, y + h + 4), f"{s['n']} {s['name']}  {s['out_s'][0]:.2f} s", font=fo, fill=(235, 238, 245)); d.text((x + 2, y + h + 21), f"{src_of(f)[0]} {src_of(f)[1]}", font=fo, fill=(140, 150, 170))
    sh.save(a.sheet, quality=86)
if a.out:
    ow = round(W * a.height / H / 2) * 2; raw = os.path.join(a.work, 'picture.mp4')
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{ow}x{a.height}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-threads', '2',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', raw], stdin=subprocess.PIPE)
    for f in range(N): im = frame(f); enc.stdin.write((im if im.size == (ow, a.height) else im.resize((ow, a.height), Image.LANCZOS)).tobytes())
    enc.stdin.close(); assert enc.wait() == 0
    snd = ['-i', a.sound, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000'] if a.sound else []
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, *snd, '-c:v', 'copy', '-t', str(N / FPS), '-movflags', '+faststart', a.out], check=True)
print(json.dumps({'frames': N, 'seconds': round(N / FPS, 3), 'missing': missing, 'to look at': notes, 'bubbles': {k: list(v[0]) for k, v in words.at.items()}}, indent=1))
