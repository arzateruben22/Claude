import sys, subprocess, importlib.util, numpy as np
from PIL import Image
spec = importlib.util.spec_from_file_location('cta', sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
ch, video, at, out = sys.argv[2], sys.argv[3], float(sys.argv[4]), sys.argv[5]
st = dict(m.STYLES[ch]); dur = 3.2 if st['soft'] else 2.6
L = m.Layout(1080, 1920, st, 'follow'); st['y'] = m.auto_y(video, at, dur, 1080, 1920, L, st['y']); L = m.Layout(1080, 1920, st, 'follow')
tiles = []
for dt in (0.6, 1.3, 2.2):
    b = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", f"{at+dt:.3f}", "-i", video, "-frames:v", "1", "-vf", "scale=1080:1920", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    bg = Image.frombytes('RGB', (1080, 1920), b).convert('RGBA'); bg.alpha_composite(m.frame(L, dt, dur)); tiles.append(bg.convert('RGB').resize((216, 384)))
o = Image.new('RGB', (3 * 220, 384), 'white')
for i, t in enumerate(tiles): o.paste(t, (i * 220, 0))
o.save(out); print(round(st['y'], 2))
