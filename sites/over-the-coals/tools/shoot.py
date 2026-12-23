"""Pinquito: takes the pictures of pit.py that the page puts together again. Two of everything: by day, and by nothing but the fire.
   python shoot.py <coals|grate|roast 0 to 7> <out folder> <samples> <threads>
   coals and grate are tiles: 900 mm wide, and they repeat both ways. A roast stands in a cell of its own."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pit import *
WIDE, PIX, HIGH = 900., 1280, 336; SCALE = PIX / WIDE; LONG = HIGH / SCALE / math.sin(R(TILT))          # LONG: how deep one tile is
CELL, CELL_W, CELL_H, LIFT = 260., 370, 242, 28.                                                          # one roast: millimetres, pixels, pixels, and how far over the bars the middle of the cell is
ROASTS = [(0, 3, 10), (1, 8, -172), (2, 5, 20), (3, 6, -12), (0, 9, 187), (1, 4, 7), (2, 12, -160), (3, 14, 169)]
def unseen(o): o.visible_camera = False; return o
def plate(z, m, half=3000.): return unseen(mesh('plate', [(-half * MM, -half * MM, z * MM), (half * MM, -half * MM, z * MM), (half * MM, half * MM, z * MM), (-half * MM, half * MM, z * MM)], [(0, 1, 2, 3)], m))
def dark(): return principled('dark', (.012, .009, .008, 1), .9)[0]
def hot(power=3.):
    m, t, b = principled('hot', (0, 0, 0, 1), 1.); b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = power; return m
def day(): g = world(AMBER, (.80, .88, 1, 1), .75); return g, sunlight(4.2)
def night(g, *lights):
    g.inputs[1].default_value = 0.
    for o in lights: o.hide_render = True
if __name__ == '__main__':
    what, folder, spp = sys.argv[1], sys.argv[-3], int(sys.argv[-2]); threads = int(sys.argv[-1]); path = lambda n: os.path.join(folder, n); clear()
    if what == 'coals':
        coals(WIDE, LONG, 3, 585, plain=True); e = bpy.data.materials['ember'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; g = world((.55, .48, .42, 1), (.9, .95, 1, 1), .9); l = sunlight(1.6, size=40.); flat_view((WIDE / 2, LONG / 2, -DEEP), WIDE, PIX, HIGH)
        e.default_value = 0.; out(path('coals-day.png'), spp, threads, png=True); night(g, l); e.default_value = 1.; out(path('coals-fire.exr'), spp, threads)
    if what == 'grate':
        grate(WIDE, LONG, 4, pitch=25., cross=LONG / 2); p = plate(-DEEP, dark()); g, l = day(); flat_view((WIDE / 2, LONG / 2, 0), WIDE, PIX, HIGH); out(path('grate-day.png'), spp, threads, alpha=True, png=True); night(g, l); p.data.materials[0] = hot(); out(path('grate-fire.exr'), spp, threads)
    if what == 'roast':
        for i in [int(q) for q in sys.argv[2:-3]]:
            clear(); k, s, a = ROASTS[i]; h = at(roast(k, s), (0, 0, 0), a); p = plate(-8., dark()); g, l = day(); flat_view((0, 0, LIFT), CELL, CELL_W, CELL_H); out(path('roast%d-day.png' % i), spp, threads, alpha=True, png=True)
            catch = plate(-1., dark()); catch.visible_camera = True; catch.is_shadow_catcher = True; kids = [o for o in h.children]; [setattr(o, 'visible_camera', False) for o in kids]; p.hide_render = True; out(path('roast%d-shade.exr' % i), max(16, spp // 3), threads, alpha=True); bpy.data.objects.remove(catch); [setattr(o, 'visible_camera', True) for o in kids]; p.hide_render = False
            night(g, l); p.location.z = -(DEEP - 8.) * MM; p.data.materials[0] = hot(); out(path('roast%d-fire.exr' % i), spp, threads)
