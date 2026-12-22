"""Layover's light, one layer at a time. venv/bin/python passes.py <kind> <list> [w] [spp] [threads]
kinds: static (low,top,lamp,g0..g3)  bounce (hours)  first (hours). Linear half-float EXR in passes/<w>/."""
import sys, time; from scene import *
kind, items = sys.argv[1], sys.argv[2].split(','); w = int(sys.argv[3]) if len(sys.argv) > 3 else 1536; spp = int(sys.argv[4]) if len(sys.argv) > 4 else 16; th = int(sys.argv[5]) if len(sys.argv) > 5 else 4
build('sea', 'oldenglish.ttf', 1.42); shot(w); cycles(spp, 0 if kind == 'first' else 6)
s = bpy.context.scene; s.render.threads_mode = 'FIXED'; s.render.threads = th; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'
if kind == 'first': s.cycles.max_bounces = 4; s.cycles.diffuse_bounces = 0; s.cycles.glossy_bounces = 3; s.cycles.transmission_bounces = 3
out = os.path.join(HERE, 'passes', str(w)); os.makedirs(out, exist_ok=True)
for it in items:
    f = os.path.join(out, '%s-%s.exr' % (kind, it))
    if os.path.exists(f): continue
    t = time.time(); no_lights(); z = (0, 0, 0)
    if kind == 'static':
        sky((1, 1, 1) if it == 'low' else z, (1, 1, 1) if it == 'top' else z)
        if it == 'lamp': streetlamp(1)
        if it[0] == 'g': globes(1, int(it[1]))
    else: sky(z, z); sunlamp(float(it), only=kind)
    s.render.filepath = f + '.part'; bpy.ops.render.render(write_still=True)
    p = [x for x in (f + '.part', f + '.part.exr') if os.path.exists(x)][0]; os.rename(p, f); print('DONE', kind, it, '%.1fs' % (time.time() - t), flush=True)
