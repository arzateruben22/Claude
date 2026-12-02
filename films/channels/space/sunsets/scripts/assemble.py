"""Join the chapter segments, add the sound bed, and make the YouTube 1440p version.

    python3 -I scripts/assemble.py [--no1440] [--keep-picture]

Inputs (scratch): seg/seg00.mp4 .. seg09.mp4 (composite.py), audio/bed.wav (sound.py).
Outputs (scratch/final): sunsets-16x9.mp4 (1920x1080 30 fps H.264 CRF 16, AAC 256k, no voice) and
sunsets-16x9-youtube1440.mp4 (Lanczos upscale, x264 slow CRF 15, sound copied), as kits/cinema/film/youtube1440.py
does for the 9:16 masters (that tool only accepts 1080x1920 masters, so the same settings are applied here).
"""
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import film  # noqa: E402

S = film.SCRATCH
FINAL = S / "final"


def run(cmd):
    print(" ".join(map(str, cmd))[:200])
    subprocess.run([str(c) for c in cmd], check=True)


def main():
    FINAL.mkdir(parents=True, exist_ok=True)
    segdir = S / (sys.argv[sys.argv.index("--segdir") + 1] if "--segdir" in sys.argv else "seg")
    segs = [segdir / f"seg{c['n']:02d}.mp4" for c in film.CHAPTERS]
    missing = [s for s in segs if not s.exists()]
    if missing:
        raise SystemExit(f"missing segments: {missing}")
    lst = segdir / "list.txt"
    lst.write_text("".join(f"file '{s}'\n" for s in segs))
    video = segdir / "picture.mp4"
    if "--keep-picture" not in sys.argv:            # --keep-picture: picture.mp4 already joined (e.g. after splice_flights.py)
        run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", video])
    master = FINAL / "sunsets-16x9.mp4"
    run(["ffmpeg", "-v", "error", "-y", "-i", video, "-i", S / "audio" / "bed.wav", "-map", "0:v:0", "-map", "1:a:0",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", master])
    if "--no1440" not in sys.argv:
        yt = FINAL / "sunsets-16x9-youtube1440.mp4"
        run(["ffmpeg", "-v", "error", "-y", "-i", master, "-map", "0:v:0", "-map", "0:a:0",
             "-vf", "scale=2560:1440:flags=lanczos+accurate_rnd+full_chroma_int",
             "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-threads", "2", "-x264-params", "aq-mode=3:deblock=-1,-1",
             "-pix_fmt", "yuv420p", "-profile:v", "high", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
             "-color_range", "tv", "-c:a", "copy", "-movflags", "+faststart", yt])
    print("done")


if __name__ == "__main__":
    main()
