# python3 control/pace-2026-12-27/scripts/sheet.py <folder of v116-*.jpg> <folder of new-*.jpg>: pics.mjs's pictures, before beside after, into control/pace-2026-12-27/
import sys; from pathlib import Path; from PIL import Image
was, now = map(Path, sys.argv[1:3]); out = Path(__file__).resolve().parents[1]
for n in ('h1', 'h3', 'h3-slow', 'h5'):
    s = Image.new('RGB', (796, 739)); s.paste(Image.open(was / f'v116-{n}.jpg').resize((393, 739), Image.LANCZOS), (0, 0)); s.paste(Image.open(now / f'new-{n}.jpg').resize((393, 739), Image.LANCZOS), (403, 0))
    s.save(out / f'{n}-before-after.jpg', quality=84); print(n, (out / f'{n}-before-after.jpg').stat().st_size)
