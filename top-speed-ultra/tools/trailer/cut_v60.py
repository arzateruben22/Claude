"""The v60 trailer's cut (control/trailer-v60-2026-12-14/README.md): the 2026-12-07 trailer with its middle eight
seconds (6.0-14.0 s) re-shot on the v60 build for what the game has gained since: the Anaheim streets, the seat on a
city street, Pursuit, and the two venues on foot. Every cut stays on a beat of the owner's music (a kick every 0.5 s =
15 frames); the opening, the Real 405, the drift, the night car, the tail on the 18.0 s hit and the owner's end card
are the 12-07 trailer's own frames, and its sound track is copied as it is.

    python3 tools/trailer/cut_v60.py --base=<control/trailer-update-2026-12-07/oc-ultra-trailer.mp4>
        --frames=<capture.mjs out dir> --lt=<lower-thirds.mjs out dir> --out=<file.mp4>

    new frames   source
      0 - 179    the 12-07 trailer's frames 0-179 (the owner's opening, the Real 405)
    180 - 239    v1-harbor     "ANAHEIM STREETS" in over 186-190, out over 231-235
    240 - 284    v2-seat
    285 - 329    v3c-pursuit   "PURSUIT" in over 290-294, out over 321-325
    330 - 374    v4-vv         "PARK. WALK IN." in over 336-340 ...
    375 - 419    v5b-diamond   ... out over 408-412
    420 - 749    the 12-07 trailer's frames 420-749 (drift, night car, tail, end card)
"""
import argparse, os, subprocess
import numpy as np
from PIL import Image

FPS, W, H, N = 30, 1920, 1080, 750
FF = '/usr/bin/ffmpeg'
ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True); ap.add_argument('--frames', required=True)
ap.add_argument('--lt', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--from', dest='src', default='v2-seat:0,v3c-pursuit:15,v4-vv:10,v5b-diamond:15')
a = ap.parse_args()
SRC = dict((k, int(v)) for k, v in (x.split(':') for x in a.src.split(',')))

# (shot, first new frame, frame count)
NEW = [('v1-harbor', 180, 60), ('v2-seat', 240, 45), ('v3c-pursuit', 285, 45), ('v4-vv', 330, 45), ('v5b-diamond', 375, 45)]
# a tighter window of a shot's frame, resized to the full frame (x, y, w, h): the pursuit's two cars sit high in its frame
ZOOM = {'v3c-pursuit': (192, 0, 1536, 864)}
LTS = [('lt-anaheim.png', (186, 190, 231, 235)), ('lt-pursuit.png', (290, 294, 321, 325)), ('lt-venues.png', (336, 340, 408, 412))]
def ramp(f, i0, i1, o0, o1):
    if f < i0 or f > o1: return 0.0
    if f < i1: return (f - i0) / (i1 - i0)
    if f > o0: return (o1 - f) / (o1 - o0)
    return 1.0
lts = [(np.asarray(Image.open(os.path.join(a.lt, n)).convert('RGBA'), dtype=np.float32) / 255, r) for n, r in LTS]

dec = subprocess.Popen([FF, '-v', 'error', '-i', a.base, '-vf',
    'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
enc = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-i', a.base, '-map', '0:v', '-map', '1:a', '-c:a', 'copy',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709',
    '-color_trc', 'bt709', '-movflags', '+faststart', a.out], stdin=subprocess.PIPE)
for f in range(N):
    raw = dec.stdout.read(W * H * 3)
    assert len(raw) == W * H * 3, f'base trailer short at {f}'
    img = np.frombuffer(raw, dtype=np.uint8).reshape(H, W, 3)
    for shot, f0, n in NEW:
        if f0 <= f < f0 + n:
            im = Image.open(os.path.join(a.frames, shot, f'f{SRC.get(shot, 0) + f - f0:04d}.jpg')).convert('RGB')
            if shot in ZOOM: x, y, w, h = ZOOM[shot]; im = im.resize((W, H), Image.LANCZOS, box=(x, y, x + w, y + h))
            img = np.asarray(im)
    for lt, r in lts:
        k = ramp(f, *r)
        if k > 0:
            al = lt[..., 3:4] * k
            img = (img.astype(np.float32) * (1 - al) + lt[..., :3] * 255 * al + 0.5).astype(np.uint8)
    enc.stdin.write(np.ascontiguousarray(img).tobytes())
enc.stdin.close(); dec.stdout.close()
assert enc.wait() == 0
print('wrote', a.out)
