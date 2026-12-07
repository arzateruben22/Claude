"""The trailer update's cut (control/trailer-update-2026-12-07/README.md): the owner's own 25 s edit with its middle
re-shot on the current build, every cut on a measured beat of the owner's music, the music in place of the old sound.

    python3 tools/trailer/cut_update.py --owner=<owner-trailer-update.mp4> --music=<Midnight_Runout...mp4>
        --frames=<capture.mjs out dir> --lt=<lower-thirds.mjs out dir> --out=<file.mp4> --work=<scratch dir>
        [--drift-from=N]

The timeline, in frames at 30 fps (750 = 25.000 s). The cuts sit on the music's measured beats: its kick lands about
5 ms after every half second from the groove at 2.0 s (onset analysis of the low band, folded over a 0.5 s beat), so
the beats at 4.0, 6.0, 9.5, 12.0, 14.0, 16.0, 18.0 and 20.0 s fall on frames 120, 180, 285, 360, 420, 480, 540, 600.

    new frames   source
      0 - 119    the owner's frames 0-119 (his wheel opening, kept as it is)
    120 - 179    u1-405, with the owner's fade up from his black flash (x0.459 rising 0.122 a frame) and his
                 lower third "THE REAL 405" (in over frames 124-128, out over 174-178, as his)
    180 - 284    u2-stage
    285 - 359    u3-seat
    360 - 419    u4-chase
    420 - 479    u5-drift, frames drift_from .. drift_from+59; the lower third "SUNRISE TO MIDNIGHT" in over 432-434
                 (his frames) and out over 503-505 (his: out 23-25 frames after the cut into the night shot)
    480 - 539    u6-rovente
    540 - 599    u7-tail, the last four frames dipping to black as his tail shot did into the end card
                 (x0.855, 0.542, 0.229, 0.107)
    600 - 749    the owner's end card: his frames 660-749 (its fade up included), then his last frame held

A shot's frames are read from <frames>/<shot>/f0000.jpg ... or, once pack_shot.py has packed them, from
<frames>/<shot>.mkv, unpacked into <work>/unpack/<shot>/ for that shot only and removed after it (the machine is short
of disk). The owner's frames are streamed from his file, decoded with the BT.709 matrix it is tagged with; no frame
folder is written for them. Output: H.264 High,
yuv420p, CRF 18, 30 fps, faststart; the music from its own 0.0 s, AAC 48 kHz stereo, cut at 25.0 s with a 0.4 s fade.
"""
import argparse, json, os, shutil, subprocess, sys
import numpy as np
from PIL import Image

FPS, W, H, N = 30, 1920, 1080, 750
FF = '/usr/bin/ffmpeg'

ap = argparse.ArgumentParser()
ap.add_argument('--owner', required=True); ap.add_argument('--music', required=True)
ap.add_argument('--frames', required=True); ap.add_argument('--lt', required=True)
ap.add_argument('--out', required=True); ap.add_argument('--work', required=True)
ap.add_argument('--drift-from', type=int, default=21)   # f17-20 carry a white particle square at the rear wheel
a = ap.parse_args()

# (shot, first new frame, frame count, first source frame)
SEGS = [('owner', 0, 120, 0), ('u1-405', 120, 60, 0), ('u2-stage', 180, 105, 0), ('u3-seat', 285, 75, 0),
        ('u4-chase', 360, 60, 0), ('u5-drift', 420, 60, a.drift_from), ('u6-rovente', 480, 60, 0),
        ('u7-tail', 540, 60, 0), ('owner', 600, 150, 660)]
GAIN = {120 + k: min(1.0, 0.459 + 0.122 * k) for k in range(5)}
GAIN.update({596: 0.855, 597: 0.542, 598: 0.229, 599: 0.107})
def ramp(f, i0, i1, o0, o1):
    if f < i0 or f > o1: return 0.0
    if f < i1: return (f - i0) / (i1 - i0)
    if f > o0: return (o1 - f) / (o1 - o0)
    return 1.0
LTS = [('lt-405.png', (124, 128, 174, 178)), ('lt-sun.png', (432, 434, 503, 505))]

OWN_VF = 'scale=in_color_matrix=bt709:in_range=tv:out_range=full:flags=accurate_rnd+full_chroma_int,format=rgb24'
def owner_frames(s0, n):
    """His frames s0 .. s0+n-1 (the last, 749, held past the end), streamed from his file."""
    dec = subprocess.Popen([FF, '-hide_banner', '-loglevel', 'error', '-i', a.owner, '-vf', OWN_VF, '-vsync', '0',
                            '-frames:v', str(min(s0 + n, 750)), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    last = None
    for i in range(s0 + n):
        if i <= 749:
            buf = dec.stdout.read(W * H * 3)
            if len(buf) < W * H * 3: sys.exit(f'the owner\'s file ended at frame {i}')
            last = buf
        if i >= s0:
            yield np.frombuffer(last, np.uint8).reshape(H, W, 3).astype(np.float32)
    dec.stdout.close(); dec.wait()

def shot_dir(shot):
    """The shot's frame folder, unpacking its clip if the loose frames are gone; (folder, unpacked?)."""
    d = os.path.join(a.frames, shot)
    if os.path.exists(os.path.join(d, 'f0000.jpg')): return d, False
    clip = os.path.join(a.frames, shot + '.mkv')
    if not os.path.exists(clip): sys.exit(f'{shot}: no frames and no clip in {a.frames}')
    u = os.path.join(a.work, 'unpack', shot)
    shutil.rmtree(u, ignore_errors=True); os.makedirs(u)
    subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', clip, '-c:v', 'copy', '-start_number', '0',
                    os.path.join(u, 'f%04d.jpg')], check=True)
    return u, True

def shot_frames(shot, s0, n):
    d, unpacked = shot_dir(shot)
    srcs = [os.path.join(d, f'f{s0 + k:04d}.jpg') for k in range(n)]
    missing = [p for p in srcs if not os.path.exists(p)]
    if missing: sys.exit(f'{shot}: missing {len(missing)} source frames, first {missing[0]}')
    for p in srcs:
        img = np.asarray(Image.open(p).convert('RGB'), dtype=np.float32)
        if img.shape != (H, W, 3): sys.exit(f'{p} is {img.shape}, not {H}x{W}')
        yield img
    if unpacked: shutil.rmtree(d)

ovl = []
for name, r in LTS:
    im = np.asarray(Image.open(os.path.join(a.lt, name)).convert('RGBA')).astype(np.float32) / 255
    ovl.append((im[..., :3] * 255, im[..., 3:4], r))
assert [f0 + k for _, f0, n, _ in SEGS for k in range(n)] == list(range(N)), 'the timeline has a gap or an overlap'
for shot, _, n, s0 in SEGS:   # every shot's source is there before anything is encoded
    if shot != 'owner' and not (os.path.exists(os.path.join(a.frames, shot, f'f{s0 + n - 1:04d}.jpg')) or os.path.exists(os.path.join(a.frames, shot + '.mkv'))):
        sys.exit(f'{shot}: no frames and no clip in {a.frames}')

enc = subprocess.Popen([FF, '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-i', a.music, '-map', '0:v', '-map', '1:a',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:in_range=full:flags=accurate_rnd+full_chroma_int,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS),
    '-colorspace', 'bt709', '-color_range', 'tv',
    '-af', 'atrim=0:25,afade=t=out:st=24.6:d=0.4', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2',
    '-t', '25', '-movflags', '+faststart', a.out], stdin=subprocess.PIPE)
f = 0
for shot, f0, n, s0 in SEGS:
    assert f == f0
    for img in (owner_frames(s0, n) if shot == 'owner' else shot_frames(shot, s0, n)):
        if f in GAIN: img = img * GAIN[f]
        for rgb, al, r in ovl:
            k = ramp(f, *r)
            if k > 0: img = img * (1 - al * k) + rgb * (al * k)
        enc.stdin.write(np.clip(img + 0.5, 0, 255).astype(np.uint8).tobytes())
        f += 1
    if f != f0 + n: sys.exit(f'{shot}: {f - f0} frames, not {n}')
enc.stdin.close()
if enc.wait() != 0: sys.exit('ffmpeg failed')
with open(os.path.splitext(a.out)[0] + '-plan.json', 'w') as fh:
    json.dump({'segments': [{'shot': s, 'newFrames': [f0, f0 + n - 1], 'sourceFrames': [s0, s0 + n - 1] if s != 'owner' or s0 == 0 else [660, 749], 'heldLastFrame': s == 'owner' and s0 == 660}
                            for s, f0, n, s0 in SEGS], 'gain': GAIN, 'lowerThirds': {n: r for n, r in LTS}}, fh, indent=1)
print(json.dumps({'out': a.out, 'frames': N}))
