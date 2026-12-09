# Count the cloud belt's base steps: in each layer (as many clouds as show), a column's shaded runs (bottoms) against
# the next column's, where a run's bottom moves by 1 to 15 texels from one column to the next with cloud on both.
#   python3 beltsteps.py <raw> [layered]   (old texture: red holds the shade for every layer)
import sys
W, H = 1024, 128
b = open(sys.argv[1], 'rb').read()
layered = len(sys.argv) > 2
for name, ci, need in (('26 clouds', 0, 1), ('17 clouds', 1, 170), ('9 clouds', 2, 255)):
    ch = ci if layered else 0
    def bottoms(x):
        out = []; y = 0
        while y < H:
            i = (y * W + x) * 4
            if b[i + 3] >= need and b[i + ch] == 0:
                out.append(y)
                while y < H and b[(y * W + x) * 4 + 3] >= need and b[(y * W + x) * 4 + ch] == 0: y += 1
            else: y += 1
        return out
    cols = [bottoms(x) for x in range(W)]
    steps = 0
    for x in range(W):
        a, c = cols[x], cols[(x + 1) % W]
        for y in a:
            if y in c: continue
            if any(0 < abs(y - z) < 16 for z in c): steps += 1
    print(name, 'steps', steps)
