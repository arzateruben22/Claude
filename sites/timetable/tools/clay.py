"""The moving sun on white clay: one frame per hour given. venv/bin/python clay.py <hours,..> [w] [spp] [threads]; also: clay.py albedo [w]"""
import sys, time; from scene import *
items = sys.argv[1].split(','); w = int(sys.argv[2]) if len(sys.argv) > 2 else 1536; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 12; th = int(sys.argv[4]) if len(sys.argv) > 4 else 4
build('sea', 'oldenglish.ttf', 1.42); shot(w); cycles(spp, 0, denoise=True)
s = bpy.context.scene; vl = bpy.context.view_layer; s.render.threads_mode = 'FIXED'; s.render.threads = th; s.cycles.max_bounces = 0; s.cycles.transparent_max_bounces = 4
s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; out = os.path.join(HERE, 'passes', str(w)); os.makedirs(out, exist_ok=True); no_lights(); sky((0, 0, 0), (0, 0, 0))
if items != ['albedo']:
    m = bpy.data.materials.new('clay'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); d = t.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (1, 1, 1, 1); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(d.outputs[0], o.inputs[0]); vl.material_override = m
    for o in bpy.data.objects:
        if o.type == 'MESH' and any(sl.material and sl.material.name.startswith(('clear', 'glass', 'pane', 'blue')) for sl in o.material_slots): o.visible_shadow = False
    for it in items:
        f = os.path.join(out, 'clay-%s.exr' % it)
        if os.path.exists(f): continue
        t0 = time.time(); no_lights(); sunlamp(float(it)); s.render.filepath = f; bpy.ops.render.render(write_still=True); print('DONE clay', it, '%.1fs' % (time.time() - t0), flush=True)
else:
    vl.use_pass_diffuse_color = True; vl.cycles.denoising_store_passes = False; s.render.image_settings.media_type = 'MULTI_LAYER_IMAGE' if hasattr(s.render.image_settings, 'media_type') else s.render.image_settings.file_format
    s.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; s.render.filepath = os.path.join(out, 'albedo.exr'); bpy.ops.render.render(write_still=True); print('DONE albedo', flush=True)
