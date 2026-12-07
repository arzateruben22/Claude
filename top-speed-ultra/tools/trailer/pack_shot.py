"""Packs one captured shot's JPEG frames into a single clip, checks it, and (with --delete) removes the frames.

    python3 tools/trailer/pack_shot.py --frames=<capture.mjs out dir> --shot=<id> [--delete]

The machine is short of disk, so only one shot's loose frames stay on disk at a time. The clip,
<frames>/<shot>.mkv, is the capture's own JPEGs stream-copied (MJPEG, 30 fps): no re-encode, the same bytes. It is
checked by unpacking it again and comparing every JPEG byte for byte with the capture's; only if all match (and
--delete is given) are the loose frames removed. capture.json stays. cut_update.py unpacks a clip a shot at a time.
"""
import argparse, filecmp, glob, json, os, shutil, subprocess, sys, tempfile

FF = '/usr/bin/ffmpeg'
ap = argparse.ArgumentParser()
ap.add_argument('--frames', required=True); ap.add_argument('--shot', required=True)
ap.add_argument('--delete', action='store_true')
a = ap.parse_args()

def unpack(clip, d):
    """The clip's JPEGs, byte for byte, as d/f0000.jpg ... (the same names as the capture's)."""
    os.makedirs(d, exist_ok=True)
    subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', clip, '-c:v', 'copy', '-start_number', '0',
                    os.path.join(d, 'f%04d.jpg')], check=True)
    return sorted(glob.glob(os.path.join(d, 'f[0-9][0-9][0-9][0-9].jpg')))

d = os.path.join(a.frames, a.shot)
jpgs = sorted(glob.glob(os.path.join(d, 'f[0-9][0-9][0-9][0-9].jpg')))
if not jpgs: sys.exit(f'no frames in {d}')
if [os.path.basename(p) for p in jpgs] != [f'f{i:04d}.jpg' for i in range(len(jpgs))]: sys.exit('the frames are not 0..n-1')
clip = os.path.join(a.frames, a.shot + '.mkv')
subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-framerate', '30', '-start_number', '0',
                '-i', os.path.join(d, 'f%04d.jpg'), '-c:v', 'copy', clip], check=True)
tmp = tempfile.mkdtemp(prefix=a.shot + '-check-', dir=a.frames)
try:
    back = unpack(clip, tmp)
    same = len(back) == len(jpgs) and all(filecmp.cmp(p, q, shallow=False) for p, q in zip(jpgs, back))
finally:
    shutil.rmtree(tmp)
res = {'shot': a.shot, 'clip': clip, 'frames': len(jpgs), 'unpacked': len(back), 'byteIdentical': same,
       'clipMB': round(os.path.getsize(clip) / 1e6, 1), 'framesMB': round(sum(os.path.getsize(p) for p in jpgs) / 1e6, 1)}
if same and a.delete:
    for p in jpgs: os.remove(p)
    res['deleted'] = len(jpgs)
print(json.dumps(res))
sys.exit(0 if same else 1)
