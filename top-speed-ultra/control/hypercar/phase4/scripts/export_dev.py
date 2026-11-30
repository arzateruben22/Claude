# Dev export of OC_Hypercar_P4.blend to GLB for the cabin binder (src/preview/cabin-glb.ts) and its proof frames. Not the
# Phase 5/6 export: no material bake, no LODs, no meshopt. The root is turned 180 degrees about Blender Z, so the car faces
# the game's -Z (phase3/README.md); custom properties go out as extras (the display slots' px, the eye's note).
#   python3 export_dev.py -- <P4.blend> <out_full.glb> <out_cabin.glb>      (bpy 5.3: pip install bpy)
# out_full: the whole car, 9.7 MB (not kept in the repo). out_cabin: the cockpit, the steering column, the door cards and
# the eye, 0.44 MB: tests/fixtures/oc-hypercar-p4-cabin.glb, the suite's fixture.
import bpy, sys, math
from mathutils import Matrix
a = sys.argv[sys.argv.index('--') + 1:]; SRC, FULL, CABIN = a[0], a[1], a[2]
bpy.ops.wm.open_mainfile(filepath=SRC)
O = bpy.data.objects
root = O['OC_Hypercar']
# the game faces -Z with Y up: turn the root 180 deg about Blender Z (phase3/README.md)
root.rotation_euler = (0, 0, math.pi)
bpy.context.view_layer.update()
for n in ('collision_box', 'collision_hull', 'neckprof', 'neckprof.001'):
    if n in O: O[n].hide_set(True); O[n].hide_viewport = True
def export(path, pick):
    bpy.ops.object.select_all(action='DESELECT')
    for o in O:
        if o.hide_viewport: continue
        if pick(o):
            o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_extras=True,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_cameras=False, export_lights=False,
                              export_animations=False, export_skins=False, export_morph=False)
def chain(o):
    c = []
    while o: c.append(o.name); o = o.parent
    return c
export(FULL, lambda o: True)
CAB = ('cockpit', 'steer_column', 'door_L_hinge', 'door_R_hinge', 'eye')
def cabin(o):
    c = chain(o)
    if o.name == 'OC_Hypercar': return True
    if any(k in c for k in ('cockpit', 'steer_column', 'eye')): return True
    if o.name in ('door_L_hinge', 'door_R_hinge'): return True
    if ('door_L_hinge' in c or 'door_R_hinge' in c) and any(k in o.name for k in ('card', 'ambient', 'pull')): return True
    return False
export(CABIN, cabin)
print('EXPORTED')
