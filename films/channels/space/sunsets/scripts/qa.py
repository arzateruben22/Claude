"""QA for the delivered long film: format, duration, loudness, flashing, near-freezes, contact sheets.

    python3 -I scripts/qa.py [FILM.mp4]        # default <scratch>/final/sunsets-16x9.mp4; writes out/qa.json + out/contact-*.jpg

Flashing follows the cinema kit's qa.py rule (WCAG 2.3.1 general flash, on relative luminance): a transition is a
frame-to-frame change >= 0.1 where the darker side is < 0.8 over >= 25% of the frame in one direction; gate <= 3 flashes
in any 1 s window. Near-freeze: the longest run of frames whose mean luminance change is < 0.0004 (grain excluded by
the downscale), reported, not gated (the film is deliberately slow).
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402

OUT = film.FILM / "out"


def probe(f):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-show_streams", "-show_format", "-of", "json", str(f)],
                                  capture_output=True, text=True, check=True).stdout)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    return dict(w=int(v["width"]), h=int(v["height"]), fps=v["r_frame_rate"], frames=int(v["nb_read_packets"]),
                dur=float(j["format"]["duration"]), size_mb=round(int(j["format"]["size"]) / 1e6, 1), vcodec=v["codec_name"],
                acodec=a["codec_name"] if a else None, ar=int(a["sample_rate"]) if a else None)


def loud(f):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(f), "-map", "0:a:0", "-af",
                        "loudnorm=I=-16:TP=-1.5:LRA=20:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
    t = r.stderr
    j = json.loads(t[t.rindex("{"): t.rindex("}") + 1])
    return dict(lufs=float(j["input_i"]), true_peak=float(j["input_tp"]), lra=float(j["input_lra"]))


def lum_scan(f, w=192, h=108):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(f), "-map", "0:v:0", "-vf", f"scale={w}:{h}:flags=area,format=rgb24",
                          "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    prev = None
    trans = []
    still_run, still_max, still_at = 0, 0, 0
    means = []
    i = 0
    while True:
        b = p.stdout.read(w * h * 3)
        if len(b) < w * h * 3:
            break
        x = np.frombuffer(b, np.uint8).reshape(h, w, 3).astype(np.float32) / 255
        x = np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)
        L = x @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        means.append(float(L.mean()))
        if prev is not None:
            d = L - prev
            dark = np.minimum(L, prev) < 0.8
            up = ((d >= 0.1) & dark).mean()
            dn = ((d <= -0.1) & dark).mean()
            trans.append(1 if up >= 0.25 else (-1 if dn >= 0.25 else 0))
            md = float(np.abs(d).mean())
            if md < 0.0004:
                still_run += 1
                if still_run > still_max:
                    still_max, still_at = still_run, i
            else:
                still_run = 0
        prev = L
        i += 1
    p.wait()
    tr = np.array(trans)
    flashes = []
    idx = np.nonzero(tr)[0]
    for a, b in zip(idx[:-1], idx[1:]):
        if tr[a] == -tr[b]:
            flashes.append(b)
    worst = 0
    for k, fb in enumerate(flashes):
        worst = max(worst, sum(1 for x in flashes[k:] if x - fb < 30))
    return dict(frames=i, transitions=int(len(idx)), flashes_max_per_s=worst, longest_near_static_s=round(still_max / 30, 2),
                near_static_ends_s=round(still_at / 30, 2), mean_lum_min=round(min(means), 4))


def grab(f, t, w=640):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", str(f), "-frames:v", "1", "-vf", f"scale={w}:-2", "-f", "image2pipe",
                        "-vcodec", "png", "-"], capture_output=True, check=True)
    import io
    return Image.open(io.BytesIO(r.stdout)).convert("RGB")


def sheets(f):
    font = ImageFont.truetype(str(film.REPO / "films/channels/space/fonts/Lexend-VF.ttf"), 20)
    tw, th = 640, 360
    # one frame per chapter
    cs = film.CHAPTERS
    cols = 5
    rows = (len(cs) + cols - 1) // cols
    sh = Image.new("RGB", (cols * tw, rows * (th + 34)), (8, 10, 28))
    d = ImageDraw.Draw(sh)
    for k, c in enumerate(cs):
        t = c["start"] + c["dur"] * (0.5 if c["n"] != 9 else 0.45)
        im = grab(f, t, tw)
        x, y = (k % cols) * tw, (k // cols) * (th + 34)
        sh.paste(im, (x, y + 34))
        d.text((x + 8, y + 6), f"{c['n']:02d} {c['title']}  @{int(t) // 60}:{int(t) % 60:02d}", fill=(238, 240, 255), font=font)
    sh.save(OUT / "contact-chapters.jpg", quality=86)
    # detail: 5 frames per chapter (start of swap, after swap, mid, setting, end)
    tw2, th2 = 384, 216
    sh2 = Image.new("RGB", (5 * tw2, len(cs) * (th2 + 4)), (8, 10, 28))
    for k, c in enumerate(cs):
        for j, u in enumerate((1.3 / c["dur"], 0.12, 0.45, 0.75, 0.96)):
            t = c["start"] + c["dur"] * u
            sh2.paste(grab(f, t, tw2), (j * tw2, k * (th2 + 4)))
    sh2.save(OUT / "contact-detail.jpg", quality=82)


def main():
    f = Path(sys.argv[1]) if len(sys.argv) > 1 else film.SCRATCH / "final" / "sunsets-16x9.mp4"
    OUT.mkdir(exist_ok=True)
    q = dict(file=str(f), probe=probe(f), loudness=loud(f), picture=lum_scan(f))
    q["gates"] = dict(duration_ok=q["probe"]["dur"] >= 480, duration_in_target=510 <= q["probe"]["dur"] <= 570,
                      lufs_ok=-19 <= q["loudness"]["lufs"] <= -14, true_peak_ok=q["loudness"]["true_peak"] <= -1.4,
                      flashing_ok=q["picture"]["flashes_max_per_s"] <= 3, size_1080=q["probe"]["w"] == 1920 and q["probe"]["h"] == 1080)
    sheets(f)
    (OUT / "qa.json").write_text(json.dumps(q, indent=1) + "\n")
    print(json.dumps(q, indent=1))


if __name__ == "__main__":
    main()
