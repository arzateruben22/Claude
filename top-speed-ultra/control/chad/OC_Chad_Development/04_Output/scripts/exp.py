import bpy, sys
a=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.open_mainfile(filepath=a[0])
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB', export_image_format='WEBP', export_image_quality=90)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[1])
ms=[o for o in bpy.data.objects if o.type=='MESH']
print('REIMPORT meshes',[(o.name,len(o.data.polygons),[m.name for m in o.data.materials]) for o in ms])
print('REIMPORT images',[(i.name,tuple(i.size)) for i in bpy.data.images])
