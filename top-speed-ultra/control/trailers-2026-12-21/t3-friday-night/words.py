#!/usr/bin/env python3
"""T3's words, drawn from captions.json on a finished 1080 x 1920 frame (PIL, numpy; the game's own font files).

  from words import Words
  w = Words(heads, src_of)            # the captures' own logs of where every head is; w.warn says if a bubble covers a face
  frame = w.draw(frame, f)            # f: the frame of the cut

bubble    the game's words in its coming glass (G1 "Clear", control/ui/chat-glass-2026-12-21/g1.css) at 3.2 times its size: the
          picture itself behind the slab, blurred, its darks lifted and its brights held back, colour put back; a ring of the
          untouched picture lit a little; a thin rim of light, bright at the top left; a drip of a tail
glass     the two cards: the same glass, bigger type, no tail, where captions.json puts them
end       the end card's words: Big Shoulders Display 900, leaning -8 degrees, a dark edge, no plate"""
import json, os, math, functools
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
HERE = os.path.dirname(os.path.abspath(__file__)); FONTS = os.path.join(HERE, '..', '..', '..', 'ios-app', 'fonts')
FACE = {'display': os.path.join(FONTS, 'big-shoulders-display-latin-900-normal.woff2'), 'ui': os.path.join(FONTS, 'chakra-petch-latin-700-normal.woff2'), 'inter': '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf'}
W, H = 1080, 1920
SK = math.tan(math.radians(8))
@functools.lru_cache(None)
def font(face, size): return ImageFont.truetype(FACE[face], size)
hexa = lambda c, a=255: tuple(int(c.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)) + (a,)
def bez(x):                                                              # cubic-bezier(.2, 1.15, .35, 1), the glass's own arrival
    t = x
    for _ in range(8): t -= ((3 * (1 - t) ** 2 * t * 0.2 + 3 * (1 - t) * t * t * 0.35 + t ** 3) - x) / max(1e-3, 3 * (1 - t) ** 2 * 0.2 + 6 * (1 - t) * t * 0.15 + 3 * t * t * 0.65)
    return 3 * (1 - t) ** 2 * t * 1.15 + 3 * (1 - t) * t * t + t ** 3

def middle(v): v = sorted(v); return v[len(v) // 2]
def place(c, rows, safe, others=(), near=()):
    """where a bubble goes for the whole of its line, so it holds still while it is read: its tail just over the hair of whoever says it (rows:
    [x, eyes y, hair y] a frame, from the capture's log; without them, where it was planned), inside the safe area, over any taller head beside
    it (near), and up out of the way of a bubble that is already there. Returns its box and its tail's tip"""
    x0, y0, x1, y1 = c['box']; w, h = x1 - x0, y1 - y0; tx, ty = c['tail']
    if rows: tx = middle([r[0] for r in rows]); ty = sorted(r[2] for r in rows)[len(rows) // 10] - 6; x0 = tx + c.get('lean', 0) - w / 2; y0 = ty - 34 - h
    x0 = min(max(x0, safe[0]), safe[2] - w)
    for x, e, t in near:
        if x0 < x + 0.72 * (e - t) and x - 0.72 * (e - t) < x0 + w: y0 = min(y0, t - 8 - h)
    y0 = min(max(y0, safe[1]), safe[3] - h)
    for b in others:
        if x0 < b[2] + 10 and b[0] < x0 + w + 10 and y0 < b[3] + 10 and b[1] < y0 + h + 10:
            if b[1] - 12 - h >= safe[1]: y0 = b[1] - 12 - h
            else: y0 = b[3] + 12
    x0, y0 = round(x0), round(y0); return (x0, y0, x0 + w, y0 + h), (round(min(max(tx, x0 + 50), x0 + w - 50)), y0 + h + 34)

class Words:
    """heads: {shot: walk.log of its capture.json}; src_of(f): the (shot, capture frame) the cut shows on frame f"""
    def __init__(self, heads=None, src_of=None, captions=None):
        self.C = json.load(open(captions or os.path.join(HERE, 'captions.json'))); sf = self.C['safe']; self.safe = (sf['x'][0], sf['y'][0], sf['x'][1], sf['y'][1]); self.heads = heads or {}; self.src_of = src_of; self.at = {}; self.warn = []
        for c in self.C['captions']:
            if c['style'] == 'glass': self.at[c['id']] = (tuple(c['box']), (0, 0))
            if c['style'] != 'bubble': continue
            a = c['anchor']; log = self.rows(c); mine = [r['heads'][a['track']] for r in log if a.get('track') and r['heads'].get(a['track'])]
            up = [self.at[b['id']][0] for b in self.C['captions'] if b['id'] in self.at and b['start'] <= c['end'] and c['start'] <= b['end']]
            names = {k for r in log for k, v in r['heads'].items() if v and k != a.get('track')} if mine else (); near = [[middle([r['heads'][k][i] for r in log if r['heads'].get(k)]) for i in (0, 1, 2)] for k in names]
            self.at[c['id']] = place(c, mine, self.safe, up, near); self.check(c, mine, log)
    def rows(self, c):
        a, log = c.get('anchor') or {}, self.heads.get((c.get('anchor') or {}).get('shot')); out = []
        if log and self.src_of:
            for f in range(c['start'], c['end'] + 1):
                shot, k = self.src_of(f)
                if shot == a['shot'] and k < len(log): out.append(log[k])
        return out
    def check(self, c, mine, log):
        """says so when a bubble covers a face or hangs far from the one who says it"""
        (x0, y0, x1, y1), tip = self.at[c['id']]; hit = 0
        for r in log:
            for x, e, t in [v for v in r['heads'].values() if v] + r.get('faces', []):
                k = e - t; hw, top, low = 0.72 * k, t + 0.2 * k, e + 0.55 * k           # (the hair starts there; 0.32 m over the eyes is k)
                if k > 24 and x0 < x + hw and x - hw < x1 and y0 < low and top < y1: hit += 1; break
        if hit: self.warn.append(f"{c['id']}: over a face on {hit} of {len(log)} frames")
        if mine and tip[1] > min(r[2] for r in mine) + 40: self.warn.append(f"{c['id']}: no room over the head, its tail is {tip[1] - min(r[2] for r in mine)} px too low")
    def draw(self, img, f):
        img = img.convert('RGB')
        for c in self.C['captions']:
            if c['start'] <= f <= c['end']: img = (self.bubble if c['style'] in ('bubble', 'glass') else self.end if c['style'].startswith('end') else self.card)(img, c, f)
        return img
    def bubble(self, img, c, f):
        box, tail = self.at[c['id']]; k = f - c['start']; e = bez(min(1, (k + 1) / 5)); al = min(1, (k + 1) / 4) * min(1, (c['end'] - f + 1) / 2); up = round(18 * (1 - e)); x0, y0, x1, y1 = box; y0 += up; y1 += up; w, h = x1 - x0, y1 - y0; R = min(66, h // 2)
        S = 3; pad = 60; X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad + 20); gw, gh = X1 - X0, Y1 - Y0
        def mask(draw): m = Image.new('L', (gw * S, gh * S), 0); draw(ImageDraw.Draw(m)); return m.resize((gw, gh), Image.LANCZOS)
        rr = lambda d, g, fill=255: d.rounded_rectangle([(x0 - X0 - g) * S, (y0 - Y0 - g) * S, (x1 - X0 + g) * S - 1, (y1 - Y0 + g) * S - 1], radius=(R + g) * S, fill=fill)
        tx, ty = tail[0] - X0, y1 - Y0; tl = 83 / 26
        drip = [(tx + (px - 13) * tl, ty + 3 + py * tl) for px, py in [(0, -2), (0, 1), (4.5, 1.6), (7, 3.2), (9, 5.8), (11, 8.9), (13, 10.2), (15, 8.9), (17, 5.8), (19, 3.2), (21.5, 1.6), (26, 1), (26, -2)]]
        body = mask(lambda d: rr(d, 0)); ring = mask(lambda d: rr(d, 5)); rim = ImageChops.subtract(mask(lambda d: rr(d, 6.5)), mask(lambda d: rr(d, 3.5))); dm = mask(lambda d: d.polygon([(a * S, b * S) for a, b in drip], fill=255) if c['style'] == 'bubble' else None)
        base = img.crop((X0, Y0, X1, Y1)); p = np.asarray(base, np.float32) / 255
        b = np.asarray(img.crop((max(0, X0 - 60), max(0, Y0 - 60), min(W, X1 + 60), min(H, Y1 + 60))).filter(ImageFilter.GaussianBlur(16)), np.float32) / 255; ox, oy = X0 - max(0, X0 - 60), Y0 - max(0, Y0 - 60); b = b[oy:oy + gh, ox:ox + gw]
        b = ((b - 0.5) * 0.62 + 0.5) * 0.57; g = (b @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]; b = np.clip(g + (b - g) * 2.6, 0, 1)
        yy = np.arange(gh)[:, None] - (y0 - Y0); b += (np.interp(yy, [0, 38, 190], [0.13, 0.045, 0.02]) * np.ones((1, gw)))[..., None].astype(np.float32) * (1 - b)
        M = lambda m: (np.asarray(m, np.float32) / 255 * al)[..., None]
        sh = np.asarray(ring.filter(ImageFilter.GaussianBlur(22)), np.float32) / 255; sh = np.roll(sh, 16, 0)[..., None] * 0.34 * al
        out = p * (1 - sh * (1 - M(ring) / max(al, 1e-3))); out = out * (1 - M(ring) * 0.1) + M(ring) * 0.1; out = out * (1 - M(body)) + np.clip(b, 0, 1) * M(body)
        tone = np.array([0.32, 0.325, 0.345], np.float32); dd = M(dm) * (1 - M(body) / max(al, 1e-3)) * 0.62; out = out * (1 - dd) + tone * dd
        u = np.clip((np.arange(gw)[None, :] / gw + np.arange(gh)[:, None] / gh) / 2, 0, 1); rl = np.interp(u, [0, 0.22, 0.5, 1], [0.9, 0.55, 0.3, 0.16])[..., None].astype(np.float32) * M(rim); out = out * (1 - rl) + rl
        im = Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)); fo = font('inter', c['size']); lines = c['text'].split('\n'); lh = c['size'] * 1.2
        glow = Image.new('L', (gw, gh), 0); ink = Image.new('L', (gw, gh), 0)
        for m in (glow, ink):
            d = ImageDraw.Draw(m)
            for i, t in enumerate(lines): d.text((x0 - X0 + (w - fo.getlength(t)) / 2, y0 - Y0 + 24 + lh * i + lh / 2), t, font=fo, fill=255, anchor='lm')
        q = np.asarray(im, np.float32) / 255; dk = (np.clip(np.asarray(glow.filter(ImageFilter.GaussianBlur(5)), np.float32) / 255 * 0.45 + np.asarray(glow.filter(ImageFilter.GaussianBlur(16)), np.float32) / 255 * 0.6, 0, 0.75) * al)[..., None]; q = q * (1 - dk) + np.array([0.03, 0.04, 0.07], np.float32) * dk; iq = M(ink); q = q * (1 - iq) + iq
        img = img.copy(); img.paste(Image.fromarray(np.clip(q * 255 + 0.5, 0, 255).astype(np.uint8)), (X0, Y0)); return img
    def _ink(self, l, skew=True, edge=True):
        fo = font(l['face'], l['size']); e = round(l['size'] * 0.045) if edge and l['face'] == 'display' else 0; tw = fo.getlength(l['text']) + l['track'] * (len(l['text']) - 1); hh = round(l['size'] * 1.5); im = Image.new('RGBA', (round(tw + hh * SK) + 4 * e + 80, hh + 4 * e), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        for pas in (0, 1):
            x = 2 * e + 30
            for i, ch in enumerate(l['text']):
                if pas == 0 and e: d.text((x, 2 * e), ch, font=fo, fill=hexa('#030915'), stroke_width=e, stroke_fill=hexa('#030915'))
                if pas == 1: d.text((x, 2 * e), ch, font=fo, fill=hexa(l['color']))
                x += (fo.getlength(l['text'][i:i + 2]) - fo.getlength(l['text'][i + 1]) if i + 1 < len(l['text']) else 0) + l['track']
        if l['face'] == 'display': im = im.transform(im.size, Image.AFFINE, (1, SK, -im.height * SK * 0.6, 0, 1, 0), Image.BICUBIC)
        return im.crop(im.getbbox())
    def card(self, img, c, f, al=1.0, still=False):
        k = f - c['start']; z = 1 if still else (1.10, 1.04, 0.99, 1.0)[min(3, k)]; x0, y0, x1, y1 = c['box']; ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for l in c['lines']: im = self._ink(l); ov.alpha_composite(im, (min(max(0, l['box'][0]), W - im.width), l['box'][1]))
        if z != 1: cx, cy = x0, y0; ov = ov.transform((W, H), Image.AFFINE, (1 / z, 0, cx - cx / z, 0, 1 / z, cy - cy / z), Image.BICUBIC)
        a = ov.getchannel('A'); sh = a.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * 0.55 * al)); img = img.copy(); img.paste((3, 9, 21), (0, 8), sh); ov.putalpha(a.point(lambda v: int(v * al))); img.paste(ov, (0, 0), ov); return img
    def end(self, img, c, f): return self.card(img, c, f, al=min(1, (f - c['start'] + 1) / 6), still=True)

if __name__ == '__main__':                                               # every caption once, over a flat grey, with the safe area: python3 words.py <out.jpg>
    import sys
    w = Words(); caps = w.C['captions']; cols = 5; sh = Image.new('RGB', (cols * 270, math.ceil(len(caps) / cols) * 500), (12, 12, 14))
    for i, c in enumerate(caps):
        im = Image.fromarray(np.tile((np.linspace(60, 190, H)[:, None, None] * np.array([0.9, 0.85, 1.0])).astype(np.uint8), (1, W, 1))); im = w.draw(im, (c['start'] + c['end']) // 2); d = ImageDraw.Draw(im); d.rectangle(w.safe, outline=(255, 60, 60), width=3); sh.paste(im.resize((270, 480), Image.LANCZOS), ((i % cols) * 270, i // cols * 500))
    sh.save(sys.argv[1], quality=90)
