"""The cars that wait.  python lanes.py <name> <out.png> <px per metre> <samples> [threads] [turn in degrees]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from car import *; import car as C
Y = (.86, .47, .008)
CARS = {'sedan-white': ('sedan', (.74, .75, .75), 0, .45, 1), 'suv-black': ('suv', (.010, .011, .013), 0, .50, 2), 'hatch-red': ('hatch', (.47, .010, .012), 0, .30, 3), 'pickup-silver': ('pickup', (.36, .37, .39), .55, .40, 4), 'sedan-blue': ('sedan', (.020, .085, .27), .2, .35, 5),
  'van-white': ('van', (.76, .77, .77), 0, .45, 6), 'hatch-green': ('hatch', (.012, .085, .055), .2, .25, 7), 'suv-silver': ('suv', (.42, .43, .45), .55, .40, 8), 'hatch-sky': ('hatch', (.23, .46, .60), 0, .35, 9),
  'mine-car': ('sedan', Y, 0, .10, 3), 'mine-suv': ('suv', Y, 0, .10, 3), 'mine-oversize': ('van', Y, 0, .10, 3)}
kind, paint, metal, dirt, seed = CARS[sys.argv[1]]; ppm = int(sys.argv[3]); C.PLAIN = sys.argv[1].startswith('mine'); clear(); car(kind, paint, metal, dirt=dirt, seed=seed, sunroof=sys.argv[1] in ('suv-black', 'sedan-blue')); turn = float(sys.argv[6]) if len(sys.argv) > 6 else 0
if turn:
    from mathutils import Matrix
    bpy.context.view_layer.update()
    for o in list(bpy.context.scene.objects): o.matrix_world = Matrix.Rotation(math.radians(turn), 4, 'Z') @ o.matrix_world
wide, tall = (7.2, 7.2) if turn else (7.2, 3.6); catcher(); sky(); render(sys.argv[2], wide, tall, round(7.2 * ppm), int(sys.argv[4]), int(sys.argv[5]) if len(sys.argv) > 5 else 1)
