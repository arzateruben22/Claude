import bpy,math
from mathutils import Vector,Matrix
S=bpy.context.scene
LEN=5.2; WID=2.6; CY=-.22          # what the picture covers, in metres, and its middle
def group(o):
    n=o.name; ms=[m.name for m in (o.data.materials if o.type=='MESH' else []) if m]
    if any(m.startswith('Paint 1') for m in ms): return 1
    if any(m.startswith('Paint 2') for m in ms): return 2
    if 'Glass' in ms: return 3
    if n.startswith('Mesh_') or n.startswith('Wheel'): return 4
    if n.startswith('Interior'): return 5
    return 6
def tidy():
    for o in list(bpy.data.objects):
        if 'Wiper' in o.name: bpy.data.objects.remove(o,do_unlink=True)
    # front wheels straight
    for n in ('WheelFrontL','WheelFrontR'):
        o=bpy.data.objects[n]; m=o.matrix_world.copy(); e=m.to_euler(); e.z=0
        o.matrix_world=Matrix.LocRotScale(m.translation,e,m.to_scale())
    bpy.context.view_layer.update()
def cam_top(w,h):
    c=bpy.data.cameras.new('top'); o=bpy.data.objects.new('top',c); S.collection.objects.link(o)
    o.location=(0,CY,9); o.rotation_euler=(0,0,math.pi)     # nose up in the picture
    c.type='ORTHO'; c.ortho_scale=LEN; c.clip_end=30; S.camera=o; S.render.resolution_x=w; S.render.resolution_y=h; S.render.resolution_percentage=100
    return o
