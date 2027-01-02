"""Review a fresh take from tools/chad/sequence.mjs. Never edit its frames.

  python3 tools/chad/review-reel.py tests/out/chad/sequence
  python3 tools/chad/review-reel.py tests/out/chad/walk22 --paired
  python3 tools/chad/review-reel.py tests/out/chad/sequence --follow tests/out/chad/film19.rc

Each contact sheet covers two seconds, left to right. Use --paired with
walk.mjs --quarter to inspect both silhouettes through the entire 24 fps clip.
Optional --follow reads the producer's shell exit status before validating the
film. The producer must write the status only after FFmpeg has closed.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import time

from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('take', type=Path)
parser.add_argument('--follow', type=Path)
parser.add_argument('--paired', action='store_true')
args = parser.parse_args()
root = args.take
deadline = time.monotonic() + 10800
if args.paired:
    movie, fps, seconds, width, height = root / 'Chad-three-quarter.mp4', 24, 12, 816, 608
    tile, geometry = '6x8', '204x152+1+1'
else:
    movie, fps, seconds, width, height = root / 'Chad-30s.mp4', 20, 30, 832, 468
    tile, geometry = '5x8', '192x108+1+1'
count = fps * seconds
batch = fps * 2
frames = [root / f'{i:04d}.jpg' for i in range(count)]
margins = [[width, height, width, height] for _ in range(2)]


def await_file(path):
    while args.follow and not path.exists() and not args.follow.exists():
        if time.monotonic() >= deadline:
            raise TimeoutError(str(path))
        time.sleep(6)
    if not path.is_file():
        raise FileNotFoundError(str(path))
    if args.follow and args.follow.exists():
        if args.follow.read_text().strip() != '0':
            raise RuntimeError('Capture failed. Keep the previous film.')


seen = {}
for start in range(0, count, batch):
    # A later frame on disk ensures each JPEG in the group has closed.
    await_file(frames[start + batch] if start + batch < count else args.follow or movie)
    group = frames[start:start + batch]
    for path in group:
        with Image.open(path) as image:
            assert image.size == (width, height) and image.format == 'JPEG'
            if args.paired:
                # Suits, shoes, and hair all fall below the neutral studio floor.
                dark = image.convert('L').point([255 if n < 126 else 0 for n in range(256)])
                for i, margin in enumerate(margins):
                    panel = dark.crop((i * width // 2, 0, (i + 1) * width // 2, height))
                    bounds = panel.getbbox()
                    assert bounds, f'Empty view {i} in {path}'
                    l, t, r, b = bounds
                    gap = [l, t, width // 2 - r, height - b]
                    assert min(gap) > 0, f'Clipped figure in view {i} in {path}'
                    assert b - t >= 460 and panel.histogram()[255] > 25000, f'Missing body in {path}'
                    margins[i] = list(map(min, margin, gap))
            else:
                image.verify()
        digest = hashlib.sha256(path.read_bytes()).digest()
        assert digest not in seen, f'Duplicate frame {path} also in {seen.get(digest)}'
        seen[digest] = path
    board = root / f'sheet-{start // fps:02d}.jpg'
    subprocess.run(['magick', 'montage', '-limit', 'thread', '1', *group,
                    '-tile', tile, '-geometry', geometry, '-quality', '90',
                    board], check=True)
    print(board.name, start, '..', start + batch - 1, 'distinct, complete', flush=True)

if args.paired:
    print('Minimum margins in pixels, left/top/right/bottom', margins)
assert len(seen) == count
assert sorted(root.glob('[0-9][0-9][0-9][0-9].jpg')) == frames
stream = json.loads(subprocess.check_output([
    'ffprobe', '-v', 'error', '-of', 'json', '-show_entries',
    'stream=codec_name,width,height,r_frame_rate,duration,nb_frames', movie]))
print(json.dumps(stream))
# ffprobe 8 includes a list of empty side-data records even when only
# stream fields were requested. Keep the strict single-track / format check.
for track in stream['streams']:
    if not any(track.get('side_data_list', [])):
        track.pop('side_data_list', None)
assert stream['streams'] == [dict(codec_name='h264', width=width, height=height,
                                  r_frame_rate=f'{fps}/1', duration=f'{seconds:.6f}',
                                  nb_frames=str(count))]
subprocess.run(['ffmpeg', '-nostdin', '-threads', '1', '-filter_threads', '1',
                '-v', 'error', '-xerror', '-i', movie, '-f', 'null', '-'], check=True)
print('Decode passed.', movie.stat().st_size, hashlib.sha256(movie.read_bytes()).hexdigest())
