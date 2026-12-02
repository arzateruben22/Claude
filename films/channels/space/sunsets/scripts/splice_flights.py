"""Replace the flight windows in the joined picture with re-rendered flights (render_flights.sh), one encode.

    python3 -I scripts/splice_flights.py      # <scratch>/seg/picture.mp4 + flights/flightNN.mp4 -> seg/picture.mp4 (old kept as picture-pre-splice.mp4)

Used after a fix that only touches the flights, so the whole film need not be composited again. Frame-exact: pieces
are cut by frame number (trim=start_frame/end_frame) and concatenated; the result must have the same frame count.
"""
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402
import motion  # noqa: E402

S = film.SCRATCH


def main():
    pic = S / "seg" / "picture.mp4"
    old = S / "seg" / "picture-pre-splice.mp4"
    if not old.exists():
        pic.rename(old)
    W, H = film.W, film.H
    fsz = W * H * 3
    windows = {}
    for c in film.CHAPTERS[1:]:
        f0 = int(round((c["start"] - motion.FLIGHT_PRE) * film.FPS))
        f1 = int(round((c["start"] + motion.FLIGHT_POST) * film.FPS))
        windows[f0] = (f1, S / "flights" / f"flight{c['n']:02d}.mp4")
    total = int(round(film.TOTAL * film.FPS))
    dec = lambda f: subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(f), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)   # noqa: E731
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(film.FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-x264-params", "aq-mode=3:deblock=-1,-1", "-threads", "3",
                            "-pix_fmt", "yuv420p", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709",
                            "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", str(pic)], stdin=subprocess.PIPE)
    base = dec(old)                                   # streamed: no frames held in memory
    i = 0
    while i < total:
        if i in windows:
            f1, fp = windows[i]
            fl = dec(fp)
            for _ in range(f1 - i):
                enc.stdin.write(fl.stdout.read(fsz))
                base.stdout.read(fsz)                 # skip the old flight frame
            fl.stdout.close()
            fl.wait()
            i = f1
        else:
            enc.stdin.write(base.stdout.read(fsz))
            i += 1
    base.stdout.close()
    base.wait()
    enc.stdin.close()
    if enc.wait() != 0:
        raise SystemExit("encode failed")
    n = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(pic)],
                       capture_output=True, text=True).stdout.strip()
    print("spliced", pic, n, "frames (expected", total, ")")


if __name__ == "__main__":
    main()
