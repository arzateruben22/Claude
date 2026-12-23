"""The windshield of the yellow car, from where the greeter stands.  python glass.py <out.png> <px> <samples> [threads]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import car as C; C.GRID = .0021; from car import *
clear(); s = car('sedan', (.86, .47, .008), dirt=.13, seed=3, seats=(.20, .165, .12)); o = sky(sun=2.7); F = s['k']['L'] / 2
bpy.ops.mesh.primitive_plane_add(size=80); bpy.context.object.data.materials.append(material('ground', Base_Color=(.036, .038, .043), Roughness=.9)); px = int(sys.argv[2]); at = (F + .62, 0, 3.05); render(sys.argv[1], 1.6, 1.0, px, int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 2, persp=(at, (s['xc'] - .33, 0, 1.13), 51), clear_film=False)
