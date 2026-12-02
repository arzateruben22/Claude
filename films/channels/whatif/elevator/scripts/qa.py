"""QA of a rendered film: duration, loudness, freezes/black, contact sheets.
  python3 -I qa.py <film_dir> <film.mp4> <out_dir>
Writes <out_dir>/qa-contact.jpg (one frame per chapter, mid-chapter), qa-contact-2.jpg (a second frame per chapter)
and prints a JSON summary.
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent)); sys.path.insert(0, str(Path(__file__).parent / 'rework'))
import plan3 as plan  # noqa: E402  (v3 chapters)

film = Path(sys.argv[1]); mp4 = sys.argv[2]; out = Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
pr = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", mp4], capture_output=True, text=True).stdout)
dur = float(pr["format"]["duration"])
v = next(s for s in pr["streams"] if s["codec_type"] == "video")
res = dict(file=mp4, duration_s=round(dur, 2), size_mb=round(int(pr["format"]["size"]) / 1e6, 1), video=f"{v['width']}x{v['height']} {v['r_frame_rate']}")
if any(s["codec_type"] == "audio" for s in pr["streams"]):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    tail = r[r.rfind("Summary:"):]
    res["lufs_integrated"] = float(tail.split("I:")[1].split("LUFS")[0]); res["true_peak_dbtp"] = float(tail.split("Peak:")[1].split("dBFS")[0])
r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-vf", "scale=480:-2,freezedetect=n=0.0008:d=2,blackdetect=d=0.5:pix_th=0.06", "-an", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
res["freezes"] = [l.split("] ")[1] for l in r.splitlines() if "freeze_start" in l or "freeze_duration" in l]
res["black"] = [l.split("] ")[1] for l in r.splitlines() if "black_start" in l]
# flash check: frame-to-frame jumps of mean luma > 10% of full scale; a flash = such a pair of opposite jumps within 0.5 s;
# fail if 3 or more flashes fall in any 1 s window (WCAG general-flash style). Also lists every big jump.
r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-vf", "scale=320:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-an", "-f", "null", "-"],
                   capture_output=True, text=True).stdout
ys = [float(l.split("=")[1]) for l in r.splitlines() if "YAVG=" in l]
fps = 30.0; jumps = [(i / fps, ys[i] - ys[i - 1]) for i in range(1, len(ys)) if abs(ys[i] - ys[i - 1]) > 25.5]
flashes = [a for (a, da), (b, db) in zip(jumps, jumps[1:]) if b - a < 0.5 and da * db < 0]
res["big_luma_jumps"] = [round(a, 2) for a, _ in jumps]
res["flash_windows_3_per_s"] = sum(1 for f in flashes if sum(1 for g in flashes if f <= g < f + 1.0) >= 3)
res["flashes"] = [round(f, 2) for f in flashes]
fnt = ImageFont.truetype(str(film / "../fonts/JetBrainsMono-VF.ttf"), 22)
for name, frac in (("qa-contact.jpg", 0.5), ("qa-contact-2.jpg", 0.2)):
    tiles = []
    with tempfile.TemporaryDirectory() as d:
        for c, title, s in plan.CH:
            t = s + (min(plan.ch_end(c), dur) - s) * frac
            if t >= dur - 0.1:
                continue
            p = Path(d) / f"{c}.png"
            subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", mp4, "-frames:v", "1", "-vf", "scale=640:360", str(p)], check=True)
            im = Image.open(p).convert("RGB"); dr = ImageDraw.Draw(im)
            dr.rectangle((0, 330, 640, 360), fill=(0, 0, 0)); dr.text((8, 333), f"{c} {t:6.1f}s {title}"[:52], font=fnt, fill=(255, 255, 255))
            tiles.append(im)
    S = Image.new("RGB", (640 * 3, 360 * ((len(tiles) + 2) // 3)), (20, 20, 20))
    for i, im in enumerate(tiles):
        S.paste(im, ((i % 3) * 640, (i // 3) * 360))
    S.save(out / name, quality=82)
print(json.dumps(res, indent=1))
