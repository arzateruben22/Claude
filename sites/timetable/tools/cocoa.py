"""The room was rendered with green tile. This turns the green into glazed cocoa, the gray of the walls into chrome and the red
leather into oxblood, one color at a time, so that the light in the pictures stays what it was. Run on the green originals only
(git show 396195e4:sites/timetable/img/<file>):   python3 cocoa.py <from> <to>   and for the film: python3 cocoa.py --cube out.cube"""
import sys, os, glob
import numpy as np
from PIL import Image

def ramp(x, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(x, xs, [s[1][c] for s in stops]) for c in range(3)], -1)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

COCOA = [(0, (0, 0, 0)), (.10, (.125, .073, .050)), (.22, (.262, .162, .115)), (.40, (.465, .32, .24)), (.65, (.75, .60, .50)), (1, (1, .97, .94))]
LEATHER = [(0, (0, 0, 0)), (.12, (.24, .045, .06)), (.25, (.44, .10, .115)), (.45, (.68, .29, .27)), (1, (1, .95, .93))]

def turn(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    top = np.maximum(rgb.max(-1), 1e-4)
    light = .30 * r + .59 * g + .11 * b
    out = rgb.copy()
    # walls and floor: what is nearly gray loses its green and gets the cool of polished metal; lamp light stays warm
    sat = (top - rgb.min(-1)) / top
    w = (1 - smooth(.10, .24, sat))[..., None] * .85
    metal = light[..., None] * np.array([.985, 1.0, 1.03])
    out = out * (1 - w) + metal * w
    # green: more green than red and not less than blue
    lead = (g - r) / top - .9 * np.maximum(0, (b - g) / top - .02)
    w = smooth(.07, .24, lead)[..., None]
    # under the lamps the tile is olive: green over blue, and hardly under red
    olive = smooth(.10, .25, (g - b) / top) * smooth(-.14, -.03, (g - r) / top) * smooth(.3, .45, sat)
    w = np.maximum(w, olive[..., None])
    lamp = smooth(.15, .5, (g - b) / top)[..., None]
    out = out * (1 - w) + ramp(light, COCOA) * (1 + lamp * np.array([.10, 0, -.42])) * w
    # red leather
    w = (smooth(.38, .56, (r - g) / top) * (1 - smooth(.10, .2, (g - b) / top)))[..., None]
    out = out * (1 - w) + ramp(light, LEATHER) * w
    return np.clip(out, 0, 1)

def cube(path, n=48):
    b, g, r = np.meshgrid(*[np.linspace(0, 1, n)] * 3, indexing="ij")
    with open(path, "w") as f:
        f.write(f"LUT_3D_SIZE {n}\n" + "\n".join("%.5f %.5f %.5f" % tuple(p) for p in turn(np.stack([r, g, b], -1)).reshape(-1, 3)))

if __name__ == "__main__":
    if sys.argv[1] == "--cube": cube(sys.argv[2]); sys.exit()
    for f in sorted(glob.glob(os.path.join(sys.argv[1], "*.webp"))):
        im = Image.open(f).convert("RGB")
        out = turn(np.asarray(im, np.float32) / 255)
        Image.fromarray((out * 255 + .5).astype("uint8")).save(os.path.join(sys.argv[2], os.path.basename(f)), quality=84, method=6)
        print(os.path.basename(f))
