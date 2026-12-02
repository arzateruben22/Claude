"""HUD for The Same Sunset on Every Planet: sprite jobs (rendered by hud.mjs in Chromium with the theme's fonts) and the
per-frame layout/timing used by composite.py.

    python3 -I scripts/hud.py      # writes the sprite jobs and renders them (node scripts/hud.mjs)

Layers: world label pill (● NAME, ice), live readout card "SUN: <width>x Earth's | LIGHT: <percent>" (Martian Mono numbers),
a TIME-LAPSE honesty badge, at most two chips per chapter (bottom right), and the payoff strip labels.
"""
import base64
import hashlib
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402

THEME = json.loads((film.REPO / "films/channels/space/theme.json").read_text())
TK = THEME["tokens"]
HUD_DIR = film.SCRATCH / "hud"
MARGIN_X, LABEL_Y, READ_Y = 72, 58, 128
CHIP_RIGHT, CHIP_BOTTOM = 1920 - 72, 1080 - 76
COUNT_T0, COUNT_T1 = 0.7, 2.3                        # readout counts from the old world's values to the new one's
LABEL_OUT, LABEL_IN = (0.0, 0.6), (0.9, 1.7)


def font_css():
    out = []
    for f in THEME["fonts"]:
        p = film.REPO / "films/channels/space" / f["file"]
        mime = "font/woff2" if p.suffix == ".woff2" else "font/ttf"
        b64 = base64.b64encode(p.read_bytes()).decode()
        out.append(f'@font-face{{font-family:"{f["family"]}";src:url(data:{mime};base64,{b64});font-weight:{f["weight"]};font-style:{f["style"]};}}')
    return "\n".join(out)


CSS = """
html,body{margin:0;background:transparent}
body{padding:40px;display:inline-block}
#el{display:inline-block;white-space:nowrap}
.mono{font-family:"Martian Mono",monospace;font-variation-settings:"wdth" 100;font-variant-ligatures:no-contextual no-common-ligatures}
.pill{background:rgba(21,26,61,.92);border-radius:999px;padding:12px 30px 13px 24px;color:%(text)s;
  font:600 34px/1 "Lexend",sans-serif;letter-spacing:.06em;box-shadow:0 0 0 2px rgba(143,208,255,.35) inset}
.pill .g{color:%(ice)s;font-family:"DejaVu Sans",sans-serif;font-size:26px;margin-right:14px;position:relative;top:-3px}
.card{background:rgba(8,10,28,.78);border-radius:16px;padding:14px 24px 15px 22px;color:%(text2)s;font:500 25px/1.2 "Lexend",sans-serif}
.card .v{color:%(ice)s;font-weight:600;font-size:25px}
.card .l{color:%(teal)s;font-weight:600;font-size:25px}
.card .sep{color:rgba(169,176,217,.55);margin:0 14px}
.card .note{display:block;font-size:19px;color:%(text2)s;margin-top:6px;letter-spacing:.02em}
.badge{background:rgba(8,10,28,.78);border:2px solid rgba(169,176,217,.75);border-radius:10px;padding:8px 14px 9px;color:%(text2)s;
  font-size:19px;letter-spacing:.08em}
.chip{background:rgba(21,26,61,.88);border-radius:24px;padding:18px 32px 20px 28px;color:%(text)s;font:600 38px/1.1 "Lexend",sans-serif;
  border-left:7px solid %(teal)s}
.tl{color:%(text)s;font:600 21px/1.15 "Lexend",sans-serif;text-align:center;letter-spacing:.06em;padding:4px 8px;
  text-shadow:0 1px 6px rgba(8,10,28,.95),0 0 2px rgba(8,10,28,.9)}
.tl .v{display:block;color:%(ice)s;font-size:17px;margin-top:4px}
.tl.home{color:%(teal)s}
""" % dict(text=TK["text"], text2=TK["text-2"], ice=TK["ice"], teal=TK["teal"])


def readout_html(width, light, note=None):
    n = f'<span class="note">{note}</span>' if note else ""
    return (f'<div id="el" class="card">SUN: <span class="mono v">{film.fmt_width(width)}</span> Earth\'s<span class="sep">|</span>'
            f'LIGHT: <span class="mono l">{film.fmt_light(light)}</span>{n}</div>')


def sid(html):
    return hashlib.sha1(html.encode()).hexdigest()[:16]


def sprite_path(html):
    return HUD_DIR / f"{sid(html)}.png"


def label_html(world):
    return f'<div id="el" class="pill"><span class="g">●</span>{film.WORLDS[world]["label"]}</div>'


def chip_html(text):
    return f'<div id="el" class="chip">{text}</div>'


BADGE_HTML = '<div id="el" class="badge mono">TIME-LAPSE</div>'


def strip_label_html(world):
    w = film.WORLDS[world]
    val = "no disk" if world == "venus" else film.fmt_width(w["width"])
    cls = "tl home" if world == "earth" else "tl"
    return f'<div id="el" class="{cls}">{w["label"]}<span class="v mono">{val}</span></div>'


def readout_state(T):
    """(html, alpha) for the readout at global time T."""
    c = film.chapter_at(T)
    tau = T - c["start"]
    w = film.WORLDS[c["world"]]
    if c["n"] > 0 and tau < COUNT_T1:
        p = film.WORLDS[film.CHAPTERS[c["n"] - 1]["world"]]
        s = float(np.clip((tau - COUNT_T0) / (COUNT_T1 - COUNT_T0), 0, 1))
        s = s * s * (3 - 2 * s)
        wd = math.exp(math.log(p["width"]) * (1 - s) + math.log(w["width"]) * s)
        lt = math.exp(math.log(p["light"]) * (1 - s) + math.log(w["light"]) * s)
        # quantize so the counter ticks at most every frame with stable strings
        return readout_html(float(f"{wd:.3g}"), float(f"{lt:.3g}")), 1.0
    note = c.get("note") if tau >= COUNT_T1 + 0.3 or c["n"] == 0 else None
    return readout_html(w["width"], w["light"], note), 1.0


def layers(T):
    """List of (html, x, y, anchor, alpha) for global time T. anchor 'tl' = top-left at (x, y); 'br' = bottom-right."""
    out = []
    c = film.chapter_at(T)
    tau = T - c["start"]
    hud_a = 1.0
    if c.get("strip"):
        s0, s1 = c["strip"]
        hud_a = 1 - float(np.clip((tau - (s0 - 1.0)) / 0.8, 0, 1))
    if T > film.TOTAL - film.END_FADE:
        hud_a *= 0.0
    # world label (cross-fade during the swap)
    if c["n"] > 0 and tau < LABEL_IN[1]:
        prev = film.CHAPTERS[c["n"] - 1]["world"]
        a_out = 1 - np.clip((tau - LABEL_OUT[0]) / (LABEL_OUT[1] - LABEL_OUT[0]), 0, 1)
        a_in = np.clip((tau - LABEL_IN[0]) / (LABEL_IN[1] - LABEL_IN[0]), 0, 1)
        if a_out > 0:
            out.append((label_html(prev), MARGIN_X, LABEL_Y, "tl", float(a_out)))
        if a_in > 0:
            out.append((label_html(c["world"]), MARGIN_X, LABEL_Y, "tl", float(a_in) * hud_a))
    else:
        a = float(np.clip((T - 0.8) / 0.8, 0, 1)) if c["n"] == 0 else 1.0
        out.append((label_html(c["world"]), MARGIN_X, LABEL_Y, "tl", a * hud_a))
    html, a = readout_state(T)
    a0 = float(np.clip((T - 1.2) / 0.8, 0, 1)) if c["n"] == 0 else 1.0
    out.append((html, MARGIN_X, READ_Y, "tl", a * a0 * hud_a))
    out.append((BADGE_HTML, 1920 - MARGIN_X, LABEL_Y + 6, "tr", float(np.clip((T - 2.0) / 0.8, 0, 1)) * (1.0 if T < film.TOTAL - film.END_FADE else 0.0)))
    for at, dur, text in c["chips"]:
        if at - 0.01 <= tau <= at + dur + 0.7:
            fi = np.clip((tau - at) / 0.5, 0, 1)
            fo = 1 - np.clip((tau - (at + dur)) / 0.6, 0, 1)
            a = float(min(fi, fo))
            e = 1 - (1 - fi) ** 3
            out.append((chip_html(text), CHIP_RIGHT, CHIP_BOTTOM + 16 * (1 - e), "br", a))
    return out


def all_sprites():
    htmls = {BADGE_HTML}
    for w in film.WORLDS:
        htmls.add(label_html(w))
        htmls.add(strip_label_html(w))
    for c in film.CHAPTERS:
        for _, _, tx in c["chips"]:
            htmls.add(chip_html(tx))
    for i in range(int(film.TOTAL * film.FPS) + 1):
        htmls.add(readout_state(i / film.FPS)[0])
    return sorted(htmls)


def render_sprites():
    HUD_DIR.mkdir(parents=True, exist_ok=True)
    jobs = dict(css=font_css() + CSS, sprites=[dict(out=str(sprite_path(h)), html=h) for h in all_sprites()])
    jp = film.SCRATCH / "hudjobs.json"
    jp.write_text(json.dumps(jobs))
    subprocess.run(["node", str(film.HERE / "hud.mjs"), str(jp)], check=True)
    print(len(jobs["sprites"]), "sprites")


class SpriteCache:
    PAD = 40                                           # hud.mjs renders with body padding 40; the element screenshot has no padding

    def __init__(self):
        self.c = {}

    def get(self, html):
        if html not in self.c:
            im = np.asarray(Image.open(sprite_path(html)).convert("RGBA"), np.float32) / 255.0
            a = im[..., 3:4]
            self.c[html] = (im[..., :3] * a, a)          # premultiplied
        return self.c[html]


def blit(frame, rgb_p, a, x, y, alpha):
    """Premultiplied over, at integer/subpixel-rounded position, clipped to the frame."""
    if alpha <= 0.002:
        return
    h, w = a.shape[:2]
    x, y = int(round(x)), int(round(y))
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, frame.shape[1]), min(y + h, frame.shape[0])
    if x1 <= x0 or y1 <= y0:
        return
    sp = rgb_p[y0 - y:y1 - y, x0 - x:x1 - x] * alpha
    sa = a[y0 - y:y1 - y, x0 - x:x1 - x] * alpha
    reg = frame[y0:y1, x0:x1]
    reg *= (1 - sa)
    reg += sp


def draw(frame, T, cache):
    for html, x, y, anchor, alpha in layers(T):
        rgb, a = cache.get(html)
        h, w = a.shape[:2]
        if anchor == "br":
            x, y = x - w, y - h
        elif anchor == "tr":
            x = x - w
        blit(frame, rgb, a, x, y, alpha)


if __name__ == "__main__":
    render_sprites()
