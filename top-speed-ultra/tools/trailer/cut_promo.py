"""The promo trailer's cut (control/trailer-promo-2026-12-16/PLAN.md): vertical, 1080x1920, 30 fps, 28.000 s (840
frames), every cut on a 0.5 s mark of the owner's ElevenLabs score (its beats; the break at 16.015 s, the hit at
17.99 s), his narrator's lines where they fit, the captions from promo-captions.mjs. A shot whose frames are not there
yet (part B) is a dark card with its name, so the cut runs before every shot exists.

    python3 tools/trailer/cut_promo.py --frames=<capture.mjs out dir> --captions=<promo-captions.mjs out dir>
        --score=owner-refs/audio/trailer-2026-12-14/elevenlabs-score-2026-12-14.mp3
        --voice=owner-refs/audio/trailer-2026-12-14/elevenlabs-narrator-2026-12-14.mp3
        --endcard=control/trailer-v60-2026-12-14/oc-ultra-trailer-v60.mp4
        --out=<file.mp4> --work=<scratch dir> [--sheet=<contact sheet.jpg>] [--from=p3-exit:0,p3-exit@b:210]

--from moves where a shot's frames start (shot:first capture frame; shot@b for shot 3's second piece). The end card is
the owner's own, from the v60 trailer's frames 600-749 (his card, its fade up and light sweep, then his last frame
held): the logo and its TOP SPEED line are lifted off his background and set on the same background stretched to 9:16;
his small "COMING SOON / Google Play / App Store" lines are left out, and caption 12 says COMING SOON in their place.
"""
import argparse, json, os, subprocess, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FPS, W, H, N = 30, 1080, 1920, 840
FF = 'ffmpeg'
ap = argparse.ArgumentParser()
ap.add_argument('--frames', required=True); ap.add_argument('--captions', required=True)
ap.add_argument('--score', required=True); ap.add_argument('--voice', required=True); ap.add_argument('--endcard', required=True)
ap.add_argument('--out', required=True); ap.add_argument('--work', required=True); ap.add_argument('--sheet', default='')
ap.add_argument('--from', dest='src', default='')
a = ap.parse_args()
os.makedirs(a.work, exist_ok=True)
SRC = dict((k, int(v)) for k, v in (x.split(':') for x in a.src.split(',') if x))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

# ---------------------------------------------------------------------------------------------------- the timeline
# (slot, shot id, first frame of the cut, frames, first capture frame, what it is). Shot 3 is two pieces of one drive:
# the prompt and the tap, then the car taking the exit; shot 10 is two shots (the car on the hit, then the panel).
SEGS = [
    (1, 'p1-neon-hook', 0, 60, 0, 'HOOK: the futuristic Anaheim at night, wet neon street, chase cam'),
    (2, 'p2-405', 60, 60, 0, 'The Real 405 by day, the Rossini GT from the drone'),
    (3, 'p3-exit', 120, 33, 0, 'The exit prompt and the tap'),
    (3, 'p3-exit@b', 153, 27, 0, 'Taking the exit'),
    (4, 'p4-anaheim', 180, 60, 0, 'Neon Anaheim by day and dusk: buildings and signs'),
    (5, 'p5-lot', 240, 60, 0, "One drive into Vega & Vinnie's lot: no cut, no loading"),
    (6, 'p6-walkin', 300, 45, 0, 'On foot: walking in'),
    (7, 'p7-locals', 345, 45, 0, 'A talking pair turns: "Hey, what\'s up dude!"'),
    (8, 'p8-oneguy', 390, 45, 0, 'The party guest dancing up to people'),
    (9, 'p9-pursuit', 435, 105, 0, 'Pursuit at Heat 5: the film camera, two angles'),
    (10, 'p10a-hypercar', 540, 30, 0, 'The OC Hypercar a player earns, on the hit'),
    (10, 'p10b-founders', 570, 45, 0, "Founders' Road in Goals and passport"),
    (11, 'p11-retro-ultra', 615, 60, 0, 'Retro or Ultra: the same drive, split'),
    (12, 'p12-end', 675, 165, 0, "The owner's end card, 9:16"),
]
PART_B = {'p1-neon-hook', 'p4-anaheim', 'p5-lot', 'p6-walkin', 'p7-locals', 'p8-oneguy'}
# a slow push-in on a still UI shot: (zoom at its first frame, at its last, the point it closes on, x and y in the frame)
PUSH = {'p10b-founders': (1.0, 1.07, (540, 700))}
# the captions: slot -> (first frame, last frame) they are up (in over 5 frames from 2 frames after the cut, out over 4)
CAPS = {}
for slot, sid, f0, n, _, _ in SEGS:
    lo, hi = CAPS.get(slot, (f0, f0 + n - 1)); CAPS[slot] = (min(lo, f0), max(hi, f0 + n - 1))
CAPS[12] = (690, 812)          # the end card's words: in once his logo is up, out with the fade to black
FADE_OUT = (810, 839)          # the picture to black over the last second
# the narrator's lines: (source start, source end, where it lands), seconds; the take's six phrases as narrate.py
# slices them, five of them here
LINES = [
    (3.14, 5.64, 0.25),    # This... is Orange County.          over the hook, into the Real 405
    (9.49, 12.37, 9.10),   # Then park it... and walk right in.  "Then park it" as the car pulls into the lot, "and walk right in" on foot
    (5.76, 9.36, 14.50),   # Push it too far... and they will come for you.   "and they will come for you" in the break (16.06-17.88), before the hit
    (12.42, 14.97, 20.55), # Six cars. One coast.               over Retro or Ultra
    (15.03, 17.70, 23.30), # OC Ultra. Coming soon.             over the end card
]

def ramp(f, i0, i1, o0, o1):
    if f < i0 or f > o1: return 0.0
    if f < i1: return (f - i0) / (i1 - i0)
    if f > o0: return (o1 - f) / (o1 - o0)
    return 1.0

def ease(k): k = min(1.0, max(0.0, k)); return k * k * (3 - 2 * k)

# ------------------------------------------------------------------------------------------------------ the frames
def shot_dir(sid):
    base = sid.split('@')[0]
    return os.path.join(a.frames, base)

def frame_path(sid, i, sub=''):
    return os.path.join(shot_dir(sid), sub, f'f{i:04d}.jpg')

def have(sid, sub=''):
    return os.path.exists(frame_path(sid, SRC.get(sid, 0), sub))

def load(sid, i, sub=''):
    p = frame_path(sid, i, sub)
    if not os.path.exists(p):   # past the capture's end: its last frame held
        d = os.path.join(shot_dir(sid), sub); last = sorted(x for x in os.listdir(d) if x.endswith('.jpg'))[-1]; p = os.path.join(d, last)
    im = Image.open(p).convert('RGB')
    return im if im.size == (W, H) else im.resize((W, H), Image.LANCZOS)

def placeholder(slot, sid, what):
    im = Image.new('RGB', (W, H), (3, 9, 21)); d = ImageDraw.Draw(im)
    big, mid, small = ImageFont.truetype(FONT, 160), ImageFont.truetype(FONT, 44), ImageFont.truetype(FONT, 34)
    d.rectangle([72, 700, 80, 1180], fill=(64, 140, 255))
    d.text((110, 690), f'{slot:02d}', font=big, fill=(139, 214, 255))
    d.text((110, 880), sid, font=mid, fill=(246, 251, 255))
    y = 950
    words, line = what.split(), ''
    for w_ in words:
        t = (line + ' ' + w_).strip()
        if d.textlength(t, font=small) > 800: d.text((110, y), line, font=small, fill=(221, 233, 243)); y += 46; line = w_
        else: line = t
    if line: d.text((110, y), line, font=small, fill=(221, 233, 243)); y += 46
    d.text((110, y + 30), 'PART B: after the futuristic Anaheim lands' if sid in PART_B else 'not captured yet', font=small, fill=(255, 189, 61))
    return im

# the tap's mark on the exit prompt (an edit graphic): where capture.mjs pressed the button, in the frame's pixels
TAP = None
cj = os.path.join(shot_dir('p3-exit'), 'capture.json')
if os.path.exists(cj):
    t = json.load(open(cj)).get('tap')
    if t and not t.get('missing'): TAP = t

def tap_mark(img, k):
    """a touch: a soft white dot that presses in, and a ring that opens out (k: frames since the tap)"""
    if TAP is None or k < -2 or k > 14: return img
    x, y, w, h = TAP['box']; cx, cy = x + w * 0.62, y + h * 0.5
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    if k <= 6:
        r = 46 - 4 * max(0, k); al = int(150 * (1 - max(0, k - 2) / 5))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, max(0, al)))
    if k >= 0:
        r = 40 + 9 * k; al = int(200 * (1 - k / 14))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(139, 214, 255, max(0, al)), width=6)
    out = img.convert('RGBA'); out.alpha_composite(ov); return out.convert('RGB')

def pushed(im, sid, k):
    z0, z1, (px, py) = PUSH[sid]; z = z0 + (z1 - z0) * ease(k)
    w, h = W / z, H / z; x = min(max(px - w / 2, 0), W - w); y = min(max(py - h / 2, 0), H - h)
    return im.resize((W, H), Image.LANCZOS, box=(x, y, x + w, y + h))

def split(retro, ultra, k):
    """Retro or Ultra: Ultra on the right of a line that sweeps in from the right edge to the middle over 0.4 s, then holds"""
    x = int(round(W - (W - W // 2) * ease(k / 12)))
    out = np.asarray(retro).copy(); u = np.asarray(ultra); out[:, x:] = u[:, x:]
    img = Image.fromarray(out)
    if x < W:
        ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        for g, al in ((14, 40), (8, 70), (3, 255)):
            d.rectangle([x - g, 0, x + g, H], fill=(139, 214, 255, al) if g > 3 else (246, 251, 255, al))
        img = img.convert('RGBA'); img.alpha_composite(ov); img = img.convert('RGB')
    return img

# ---------------------------------------------------------------------------------------------- the owner's end card
class EndCard:
    """his card's 150 frames (the v60 trailer's 600-749, from 20.0 s), re-set at 9:16. A clean plate of his background:
    his last frame with his words filled in from the pixels round them (a Coons patch: his background is a smooth
    gradient), stretched to the tall frame (his vignette becomes a tall one). His logo and its TOP SPEED line: each frame
    minus the clean plate at the card's own fade level, set in the safe area's middle, 840 px wide. His COMING SOON and
    store lines are filled in and left out. Frames are read one at a time from a decoder."""
    def __init__(self, path):
        self.path = path
        last = self.decode(24.95, 1)[0].astype(np.float32)
        lum = last.mean(axis=2)
        smooth = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).resize((240, 135), Image.BOX).resize((1920, 1080), Image.BILINEAR), np.float32)
        ink = np.abs(lum - smooth) > 6
        rows = np.unique(np.where(ink)[0])
        # the logo block: the ink above the widest gap in the ink's rows (the gap before his COMING SOON line); the rest below it
        gaps = np.diff(rows); cut = int(rows[int(np.argmax(gaps))]) if len(gaps) else int(rows[-1])
        def bbox(m, pad):
            ys, xs = np.where(m)
            return (int(max(1, xs.min() - pad)), int(max(1, ys.min() - pad)), int(min(1919, xs.max() + pad + 1)), int(min(1079, ys.max() + pad + 1)))
        top = ink & (np.arange(1080)[:, None] <= cut); rest = ink & (np.arange(1080)[:, None] > cut)
        self.box = bbox(top, 24)
        clean = last.copy()
        for b in [self.box] + ([bbox(rest, 16)] if rest.any() else []):
            self.coons(clean, b)
        self.clean = clean
        self.bg9 = np.asarray(Image.fromarray(np.clip(clean + 0.5, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32)
        x0, y0, x1, y1 = self.box; bw, bh = x1 - x0, y1 - y0
        self.tw = 840; self.th = int(round(bh * self.tw / bw)); cx, cy = 504, 820
        self.tx, self.ty = int(cx - self.tw / 2), int(cy - self.th / 2)
        fy = np.minimum(1, np.minimum(np.arange(bh) + 1, bh - np.arange(bh)) / 12)[:, None]
        fx = np.minimum(1, np.minimum(np.arange(bw) + 1, bw - np.arange(bw)) / 12)[None, :]
        self.feather = (fy * fx)[..., None]
        dil = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).resize((480, 270), Image.BOX).resize((1920, 1080), Image.BILINEAR)) > 0
        self.samp = (~dil)[::4, ::4]; self.bgmean = clean[::4, ::4][self.samp].mean()
        # inside the logo's box his background is not quite the patch (a faint plate behind the logo): each frame's own
        # background there is estimated from its pixels off the words (24 px cells, the words masked out) and taken off
        x0, y0, x1, y1 = self.box
        ib = np.abs(last[y0:y1, x0:x1] - clean[y0:y1, x0:x1]).max(axis=2) > 5   # the words, filled (a big letter's inside too)
        self.offink = ~(np.asarray(Image.fromarray((ib * 255).astype(np.uint8)).filter(__import__('PIL.ImageFilter', fromlist=['MaxFilter']).MaxFilter(9))) > 0)
        self.dec = None; self.held = None; self.n = 0
    @staticmethod
    def coons(img, b):
        """fill box b (x0, y0, x1, y1) of img from the rows and columns just outside it (smoothed): a Coons patch"""
        x0, y0, x1, y1 = b; h, w = y1 - y0, x1 - x0
        def sm(a_, n=15):
            k = np.ones(n) / n; return np.stack([np.convolve(np.pad(a_[:, c], n // 2, mode='edge'), k, 'valid') for c in range(3)], 1)
        T, B = sm(img[y0 - 1, x0:x1]), sm(img[y1, x0:x1]); L, R = sm(img[y0:y1, x0 - 1]), sm(img[y0:y1, x1])
        v = (np.arange(h) / max(1, h - 1))[:, None, None]; u = (np.arange(w) / max(1, w - 1))[None, :, None]
        c00, c10, c01, c11 = img[y0 - 1, x0 - 1], img[y0 - 1, x1], img[y1, x0 - 1], img[y1, x1]
        img[y0:y1, x0:x1] = ((1 - v) * T[None] + v * B[None] + (1 - u) * L[:, None] + u * R[:, None]
            - ((1 - u) * (1 - v) * c00 + u * (1 - v) * c10 + (1 - u) * v * c01 + u * v * c11))
    def decode(self, at, n):
        raw = subprocess.run([FF, '-v', 'error', '-ss', str(at), '-i', self.path, '-frames:v', str(n), '-vf',
            'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'],
            capture_output=True, check=True).stdout
        return np.frombuffer(raw, dtype=np.uint8).reshape(-1, 1080, 1920, 3)
    def frame(self):
        """the next of his 150 frames re-set at 9:16 (then his last, held)"""
        if self.n >= 150 and self.held is not None: return self.held
        if self.dec is None:
            self.dec = subprocess.Popen([FF, '-v', 'error', '-ss', '20.0', '-i', self.path, '-frames:v', '150', '-vf',
                'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
        raw = self.dec.stdout.read(1920 * 1080 * 3); self.n += 1
        if len(raw) < 1920 * 1080 * 3: self.n = 150; return self.held
        f = np.frombuffer(raw, dtype=np.uint8).reshape(1080, 1920, 3).astype(np.float32)
        k = float(np.clip(f[::4, ::4][self.samp].mean() / max(1.0, self.bgmean), 0, 1.2))   # his fade up, as a level
        x0, y0, x1, y1 = self.box
        delta = (f[y0:y1, x0:x1] - self.local_bg(f[y0:y1, x0:x1])) * self.feather
        d = np.asarray(Image.fromarray(np.clip(delta + 128, 0, 255).astype(np.uint8)).resize((self.tw, self.th), Image.LANCZOS), np.float32) - 128
        o = k * self.bg9; o[self.ty:self.ty + self.th, self.tx:self.tx + self.tw] += d
        self.held = Image.fromarray(np.clip(o + 0.5, 0, 255).astype(np.uint8))
        return self.held
    def local_bg(self, fb, c=24):
        """the frame's own background under the box: the mean of its pixels off the words in c-px cells, empty cells
        filled from their neighbours, smoothly upsampled"""
        h, w = fb.shape[:2]; gh, gw = (h + c - 1) // c, (w + c - 1) // c
        pad = np.zeros((gh * c, gw * c, 3), np.float32); pad[:h, :w] = fb
        mk = np.zeros((gh * c, gw * c), np.float32); mk[:h, :w] = self.offink
        S = (pad * mk[..., None]).reshape(gh, c, gw, c, 3).sum((1, 3)); C = mk.reshape(gh, c, gw, c).sum((1, 3))
        g = np.where(C[..., None] > c * 2, S / np.maximum(C, 1)[..., None], np.nan)
        for _ in range(40):
            if not np.isnan(g).any(): break
            p_ = np.pad(g, ((1, 1), (1, 1), (0, 0)), mode='edge'); nb = np.stack([p_[:-2, 1:-1], p_[2:, 1:-1], p_[1:-1, :-2], p_[1:-1, 2:]])
            g = np.where(np.isnan(g), np.nanmean(nb, 0), g)
        g = np.nan_to_num(g, nan=float(np.nanmean(g)) if not np.isnan(g).all() else 0.0)
        up = np.stack([np.asarray(Image.fromarray(g[..., ch].astype(np.float32), mode='F').resize((gw * c, gh * c), Image.BILINEAR)) for ch in range(3)], 2)
        return up[:h, :w]
    def info(self): return {'box16': self.box, 'box9': [self.tx, self.ty, self.tx + self.tw, self.ty + self.th]}

# ----------------------------------------------------------------------------------------------------- the picture
caps = {}
for slot in CAPS:
    p = os.path.join(a.captions, f'cap-{slot:02d}.png')
    if os.path.exists(p): caps[slot] = np.asarray(Image.open(p).convert('RGBA'), dtype=np.float32) / 255

END = EndCard(a.endcard)
report = {'shots': [], 'missing': []}
for slot, sid, f0, n, s0, what in SEGS:
    if sid == 'p12-end': report['shots'].append({'slot': slot, 'shot': sid, 'frames': [f0, f0 + n - 1], 'source': 'v60 trailer 600-749, last held', **END.info()}); continue
    sub = 'ultra' if sid == 'p11-retro-ultra' else ''
    ok = have(sid, sub) and (sid != 'p11-retro-ultra' or have(sid, 'retro'))
    report['shots' if ok else 'missing'].append({'slot': slot, 'shot': sid, 'frames': [f0, f0 + n - 1], 'from': SRC.get(sid, s0)})

enc = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709',
    '-color_trc', 'bt709', os.path.join(a.work, 'picture.mp4')], stdin=subprocess.PIPE)
thumbs = []
for f in range(N):
    seg = next(s for s in SEGS if s[2] <= f < s[2] + s[3])
    slot, sid, f0, n, s0, what = seg
    k = f - f0; src = SRC.get(sid, s0) + k
    if sid == 'p12-end':
        img = END.frame()
    elif sid == 'p11-retro-ultra' and have(sid, 'ultra') and have(sid, 'retro'):
        img = split(load(sid, src, 'retro'), load(sid, src, 'ultra'), k)
    elif have(sid):
        img = load(sid, src)
        if sid in PUSH: img = pushed(img, sid, k / max(1, n - 1))
        if sid.startswith('p3-exit') and TAP is not None and '@' not in sid: img = tap_mark(img, src - TAP['f'])
    else:
        img = placeholder(slot, sid.split('@')[0], what)
    arr = np.asarray(img, dtype=np.float32)
    if slot in caps:
        c0, c1 = CAPS[slot]
        al = ramp(f, c0 + 2, c0 + 7, c1 - 4, c1)
        if al > 0:
            cap = caps[slot]; dy = int(round(28 * (1 - ease((f - c0 - 2) / 5)))) if f < c0 + 7 else 0
            if dy: cap = np.roll(cap, dy, axis=0); cap[:dy] = 0
            A = cap[..., 3:4] * al
            arr = arr * (1 - A) + cap[..., :3] * 255 * A
    fo = ramp(f, -1, 0, FADE_OUT[0], FADE_OUT[1]) if f >= FADE_OUT[0] else 1.0
    arr = np.clip(arr * fo + 0.5, 0, 255).astype(np.uint8)
    enc.stdin.write(np.ascontiguousarray(arr).tobytes())
    if f % 15 == 0: thumbs.append((f, Image.fromarray(arr).resize((180, 320), Image.LANCZOS)))
enc.stdin.close(); assert enc.wait() == 0

# -------------------------------------------------------------------------------------------------------- the sound
SR = 48000
x = np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', a.voice, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, dtype=np.float32)
vo = np.zeros(int(N / FPS * SR), dtype=np.float32)
for s0, s1, at in LINES:
    seg = x[int(s0 * SR):int(s1 * SR)].copy(); e = int(0.02 * SR)
    seg[:e] *= np.linspace(0, 1, e); seg[-e:] *= np.linspace(1, 0, e)
    i = int(at * SR); vo[i:i + len(seg)] += seg
VOICE = os.path.join(a.work, 'voice.wav')
with wave.open(VOICE, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(np.stack([vo, vo], 1), -1, 1) * 32767).astype('<i2').tobytes())
# the mix, as the v60 narrated cut: the voice (high-pass, light compression, a short room) over the score ducked under it,
# plus an unducked copy of the score that lifts its quiet open (+15 dB over 0-4 s easing to 0 by 9 s, a further +20 dB
# over 0-0.6 s easing to 0 by 2 s); the music out over 26.5-28.0 s
boost = "pow(10,(if(lt(t,4),15,if(lt(t,9),15*(9-t)/5,0))+if(lt(t,0.6),20,if(lt(t,2),20*(2-t)/1.4,0)))/20)-1"
graph = (f"[0:a]atrim=0:{N / FPS},asetpts=N/SR/TB,aresample={SR},aformat=channel_layouts=stereo,asplit=2[m][mb];"
    f"[1:a]aresample={SR},highpass=f=70,acompressor=threshold=0.1:ratio=3:attack=5:release=120,aecho=0.8:0.5:35:0.12,asplit=2[v][vs];"
    f"[m][vs]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=300[md];"
    f"[mb]volume='{boost}':eval=frame[mx];"
    f"[md][mx][v]amix=inputs=3:normalize=0,afade=t=out:st=26.5:d=1.5[mix]")
MIX = os.path.join(a.work, 'mix.wav')
subprocess.run([FF, '-v', 'error', '-y', '-i', a.score, '-i', VOICE, '-filter_complex', graph, '-map', '[mix]', '-c:a', 'pcm_s16le', MIX], check=True)
meas = subprocess.run([FF, '-hide_banner', '-i', MIX, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
m = json.loads(meas[meas.rindex('{'):meas.rindex('}') + 1])
norm = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
    f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
subprocess.run([FF, '-v', 'error', '-y', '-i', os.path.join(a.work, 'picture.mp4'), '-i', MIX, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
    '-af', norm + f',aresample={SR}', '-c:a', 'aac', '-b:a', '256k', '-ar', str(SR), '-t', f'{N / FPS}', '-movflags', '+faststart', a.out], check=True)
fin = subprocess.run([FF, '-hide_banner', '-i', a.out, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
fm = json.loads(fin[fin.rindex('{'):fin.rindex('}') + 1])
report['loudness'] = {'integrated': fm['input_i'], 'true_peak': fm['input_tp']}
report['voice'] = [(round(at, 2), round(at + s1 - s0, 2)) for s0, s1, at in LINES]

# ------------------------------------------------------------------------------------------ the contact sheet (2 fps)
if a.sheet:
    cols = 8; rows = (len(thumbs) + cols - 1) // cols
    sh = Image.new('RGB', (cols * 180, rows * 340), (12, 12, 14)); d = ImageDraw.Draw(sh); fnt = ImageFont.truetype(FONT, 14)
    for i, (f, t) in enumerate(thumbs):
        x0, y0 = (i % cols) * 180, (i // cols) * 340
        sh.paste(t, (x0, y0)); d.text((x0 + 4, y0 + 322), f'{f / FPS:5.1f} s  f{f}', font=fnt, fill=(220, 220, 220))
    sh.save(a.sheet, quality=88)
json.dump(report, open(os.path.join(a.work, 'cut.json'), 'w'), indent=1)
print(json.dumps(report, indent=1))
print('wrote', a.out)
