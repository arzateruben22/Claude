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
    inputs = ["-i", str(old)]
    parts = []
    cur = 0
    k = 1
    for c in film.CHAPTERS[1:]:
        f0 = int(round((c["start"] - motion.FLIGHT_PRE) * film.FPS))
        f1 = int(round((c["start"] + motion.FLIGHT_POST) * film.FPS))
        fp = S / "flights" / f"flight{c['n']:02d}.mp4"
        inputs += ["-i", str(fp)]
        parts.append(f"[0:v]trim=start_frame={cur}:end_frame={f0},setpts=PTS-STARTPTS[p{len(parts)}]")
        parts.append(f"[{k}:v]trim=start_frame=0:end_frame={f1 - f0},setpts=PTS-STARTPTS[p{len(parts)}]")
        cur = f1
        k += 1
    total = int(round(film.TOTAL * film.FPS))
    parts.append(f"[0:v]trim=start_frame={cur}:end_frame={total},setpts=PTS-STARTPTS[p{len(parts)}]")
    fc = ";".join(parts) + ";" + "".join(f"[p{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=1:a=0[v]"
    cmd = ["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", fc, "-map", "[v]", "-r", str(film.FPS),
           "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-x264-params", "aq-mode=3:deblock=-1,-1", "-threads", "3",
           "-pix_fmt", "yuv420p", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
           "-color_range", "tv", "-movflags", "+faststart", str(pic)]
    subprocess.run(cmd, check=True)
    n = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(pic)],
                       capture_output=True, text=True).stdout.strip()
    print("spliced", pic, n, "frames (expected", total, ")")


if __name__ == "__main__":
    main()
