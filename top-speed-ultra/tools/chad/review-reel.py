"""Review a fresh take from tools/chad/sequence.mjs. Never edit its frames.

  python3 tools/chad/review-reel.py tests/out/chad/sequence
  python3 tools/chad/review-reel.py tests/out/chad/sequence --follow tests/out/chad/film19.rc

Each contact sheet covers two seconds at the encoded 20 fps, left to right.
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
args = parser.parse_args()
root = args.take
deadline = time.monotonic() + 10800
movie = root / 'Chad-30s.mp4'
frames = [root / f'{i:04d}.jpg' for i in range(600)]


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
for start in range(0, 600, 40):
    # A later frame on disk ensures each JPEG in the group has closed.
    await_file(frames[start + 40] if start < 560 else args.follow or movie)
    group = frames[start:start + 40]
    for path in group:
        with Image.open(path) as image:
            assert image.size == (832, 468) and image.format == 'JPEG'
            image.verify()
        digest = hashlib.sha256(path.read_bytes()).digest()
        assert digest not in seen, f'Duplicate frame {path} also in {seen.get(digest)}'
        seen[digest] = path
    board = root / f'sheet-{start // 20:02d}.jpg'
    subprocess.run(['magick', 'montage', '-limit', 'thread', '1', *group,
                    '-tile', '5x8', '-geometry', '192x108+1+1', '-quality', '90',
                    board], check=True)
    print(board.name, start, '..', start + 39, 'distinct, complete', flush=True)

assert len(seen) == 600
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
assert stream['streams'] == [dict(codec_name='h264', width=832, height=468,
                                  r_frame_rate='20/1', duration='30.000000',
                                  nb_frames='600')]
subprocess.run(['ffmpeg', '-nostdin', '-threads', '1', '-filter_threads', '1',
                '-v', 'error', '-xerror', '-i', movie, '-f', 'null', '-'], check=True)
print('Decode passed.', movie.stat().st_size, hashlib.sha256(movie.read_bytes()).hexdigest())
