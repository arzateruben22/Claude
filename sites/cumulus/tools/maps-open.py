# height and normals of the clean car from above. Writes maps.npz: z (metres), n (3), id (object index groups)
import bpy,math,sys,numpy as np
bpy.ops.wm.open_mainfile(filepath='work/car.blend')
exec(open('work/common.py').read())
W,H=int(sys.argv[-2]),int(sys.argv[-1])
tidy(); cam_top(W,H)
S.render.engine='CYCLES'; S.cycles.samples=1; S.cycles.use_denoising=False; S.render.film_transparent=True; S.cycles.pixel_filter_type='BOX'; S.cycles.filter_width=.01
vl=S.view_layers[0]; mo=bpy.data.materials.new('plain'); mo.use_nodes=True; vl.material_override=mo; vl.use_pass_z=True; vl.use_pass_normal=True; vl.use_pass_object_index=True; vl.use_pass_position=True
for o in bpy.data.objects: o.pass_index=9 if (o.type=='MESH' and (any(k and k.name=='Glass' for k in o.data.materials) or o.name in ('BodyRoofPanel','InteriorCage','InteriorPillar','InteriorRearHatch') or 'Gasket' in o.name)) else 1
S.render.image_settings.media_type='MULTI_LAYER_IMAGE'; S.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth='32'; S.render.filepath='work/'+(sys.argv[-3] if len(sys.argv)>3 else 'maps')+'.exr'
bpy.ops.render.render(write_still=True)
