#!/usr/bin/env python3
"""OC Chad: the rig review's proof sheets, from tests/chad-glb-shoot.mjs's frames (tests/out/chad-glb) and the owner's
references (02_Original_References, only read).

  python3 chad_sheets.py <frames dir> <out dir> [tier=ultra] [suffix=]

  poses_vs_reference.jpg   the reference's front / three-quarter / profile / back beside the GLB in the same views at
                           rest, then T, A, idle, walk, sit, talk and drive (front and three-quarter)
  joints.jpg               the close-ups the deformation review reads: shoulders, elbow, hands, neck, hips, knees, seat
  likeness.jpg             head front / three-quarter / profile beside the reference crops
"""
import os, sys
from PIL import Image, ImageDraw

frames, out = sys.argv[1], sys.argv[2]; tier = sys.argv[3] if len(sys.argv) > 3 else 'ultra'; suf = sys.argv[4] if len(sys.argv) > 4 else ''
REF = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '02_Original_References')
os.makedirs(out, exist_ok=True)


def tile(label, path, h, crop=None, note=None):
    if not os.path.exists(path):
        im = Image.new('RGB', (h // 2, h), (60, 60, 60)); ImageDraw.Draw(im).text((6, h // 2), 'missing', fill=(255, 255, 255))
    else:
        im = Image.open(path).convert('RGB')
        if crop: w, hh = im.size; im = im.crop((int(crop[0] * w), int(crop[1] * hh), int(crop[2] * w), int(crop[3] * hh)))
        im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    d = ImageDraw.Draw(im); d.rectangle([0, 0, 6.2 * len(label) + 8, 14], fill=(0, 0, 0)); d.text((4, 1), label, fill=(255, 255, 255))
    return im


def row(tiles):
    h = max(t.height for t in tiles); W = sum(t.width for t in tiles); S = Image.new('RGB', (W, h), (255, 255, 255)); x = 0
    for t in tiles: S.paste(t, (x, 0)); x += t.width
    return S


def stack(rows, path, q=84):
    W = max(r.width for r in rows); S = Image.new('RGB', (W, sum(r.height for r in rows)), (255, 255, 255)); y = 0
    for r in rows: S.paste(r, (0, y)); y += r.height
    while True:
        S.save(path, quality=q, optimize=True)
        if os.path.getsize(path) <= 400_000 or q <= 50: break
        q -= 6
    print(path, S.size, os.path.getsize(path))


f = lambda pose, view: os.path.join(frames, f'{tier}-{pose}-{view}{suf}.png')
body = (0.2, 0.17, 0.8, 0.85)          # the figure in a 600 x 900 frame
# the four-view sheet: front, profile, three-quarter, back as four equal columns
sheet = os.path.join(REF, 'Chad_Original_Four_View_Sheet.png')
H = 520
r1 = row([tile('REF front', sheet, H, (0.0, 0, 0.25, 1)), tile('GLB rest front', f('rest', 'front'), H, body), tile('REF 3/4', sheet, H, (0.5, 0, 0.75, 1)), tile('GLB rest 3/4', f('rest', 'three'), H, body),
          tile('REF profile', sheet, H, (0.25, 0, 0.5, 1)), tile('GLB rest side', f('rest', 'side'), H, body), tile('REF back', sheet, H, (0.75, 0, 1, 1)), tile('GLB rest back', f('rest', 'back'), H, body)])
r2 = row([tile(f'{p} front', f(p, 'front'), H, (0.02, 0.1, 0.98, 0.85) if p in ('T', 'A') else body) for p in ('T', 'A', 'idle', 'walk')] + [tile(f'{p} 3/4', f(p, 'three'), H, body) for p in ('walk', 'talk')])
seat = (0.15, 0.3, 0.92, 0.9)
r3 = row([tile(f'{p} {v}', f(p, v), H, seat) for p in ('sit', 'drive') for v in ('front', 'three', 'side')])
stack([r1, r2, r3], os.path.join(out, 'poses_vs_reference.jpg'))
c = lambda pose, name: os.path.join(frames, f'{tier}-{pose}-{name}{suf}.png')
J = 330
stack([row([tile(f'shoulder {p}', c(p, 'shoulderR'), J) for p in ('rest', 'A', 'T', 'cheer')] + [tile('shoulders back T', c('T', 'shoulderBack'), J)]),
       row([tile('elbow rest', c('rest', 'elbowR'), J), tile('elbow talk', c('talk', 'elbowR'), J), tile('hands talk', c('talk', 'handsFront'), J), tile('hands drive', c('drive', 'seatHands'), J), tile('neck look', c('look', 'neck'), J)]),
       row([tile('hip rest', c('rest', 'hipSide'), J), tile('hip walk', c('walk', 'hipSide'), J), tile('knees walk', c('walk2', 'kneesFront'), J), tile('seat side', c('sit', 'seatSide'), J), tile('seat front', c('sit', 'seatFront'), J)])], os.path.join(out, 'joints.jpg'))
K = 430
stack([row([tile('REF front', os.path.join(REF, 'Chad_Original_Front.png'), K), tile('GLB front', f('idle', 'head'), K), tile('REF 3/4', os.path.join(REF, 'Chad_Original_Three_Quarter.png'), K), tile('GLB 3/4', f('idle', 'headThree'), K),
            tile('REF profile', os.path.join(REF, 'Chad_Original_Profile.png'), K), tile('GLB profile', f('idle', 'headSide'), K)]),
       row([tile('REF profile, sunglasses', os.path.join(REF, 'Chad_Profile_Sunglasses.png'), K, (0, 0, 1, 0.667)), tile('GLB profile', f('idle', 'headSide'), K), tile('REF 3/4, sunglasses', os.path.join(REF, 'Chad_Three_Quarter_Sunglasses.png'), K, (0.25, 0.0, 0.75, 0.25)),
            tile('GLB 3/4', f('idle', 'headThree'), K), tile('sunglasses concept (optional)', os.path.join(REF, 'Sunglasses_Concept_Optional.png'), K)])], os.path.join(out, 'likeness.jpg'))
