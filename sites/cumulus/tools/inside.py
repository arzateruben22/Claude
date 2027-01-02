# the car without its glass and roof, from above: a look at the seats. usage: inside.py w samples out base [list]
import sys
src=open('work/car.py').read()
src=src.replace("tidy()\n","tidy()\nGLASS=[o for o in bpy.data.objects if o.type=='MESH' and (any(m and m.name=='Glass' for m in o.data.materials) or o.name in ('BodyRoofPanel','InteriorCage','BodyWindshieldGasket','BodyRearwindowGasket','InteriorPillar','InteriorRearHatch') or 'Gasket' in o.name)]\nfor o in bpy.data.objects:\n    if o.type=='MESH': print('OBJ',o.name,[m.name for m in o.data.materials if m],[round(v,2) for v in o.dimensions],round(o.matrix_world.translation.z,2))\nfor o in GLASS: bpy.data.objects.remove(o,do_unlink=True)\n",1)
src=src.replace("S.render.threads=3;","S.render.threads=3; S.render.use_border=True; S.render.use_crop_to_border=True; S.render.border_min_x=.14; S.render.border_max_x=.86; S.render.border_min_y=1-.85; S.render.border_max_y=1-.25;")
# a warm lamp over the cabin
src=src.replace("bpy.ops.mesh.primitive_plane_add(","area((0,.1,2.6),(0,.1,0),1.2,1.8,95,(1,.93,.84)); bpy.ops.mesh.primitive_plane_add(",1)
exec(src)
