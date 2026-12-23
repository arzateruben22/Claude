"""Damson: photograph the room once for every kind of light. python passes.py <folder> [what ...]
   what: house street lamp-1 .. lamp-11 far-1 .. far-11 stuff. Without a list, everything that is not there yet.
   DAMSON_CLOTH is the folder cloth.py wrote. DRAFT=1 is quick and rough. Then: python sheet.py <folder>"""
import sys, os, time
from room import *
import sheet
out = os.path.abspath(sys.argv[1]); os.makedirs(out, exist_ok=True); crops = sheet.crops(); th = int(os.environ.get('THREADS', 4)); fine = 1 if not os.environ.get('DRAFT') else .25
what = sys.argv[2:] or ['house', 'street'] + ['lamp-%d' % n for n in crops] + ['far-%d' % n for n in crops] + ['stuff']
build()
def stuff(f, ppu):
    """What everything is made of, and how high it is, for the sun."""
    s = bpy.context.scene; vl = bpy.context.view_layer; vl.use_pass_diffuse_color = True; vl.use_pass_position = True; lights('street')
    i = s.render.image_settings; save = s.render.filepath; picture(f + '.tmp.exr', ppu, 1); os.remove(f + '.tmp.exr'); s.cycles.use_denoising = False; s.cycles.samples = 24
    if hasattr(i, 'media_type'): i.media_type = 'MULTI_LAYER_IMAGE'
    i.file_format = 'OPEN_EXR_MULTILAYER'; s.render.filepath = f; bpy.ops.render.render(write_still=True)
for k in what:
    f = os.path.join(out, k + '.exr'); t = time.time()
    if os.path.exists(f): continue
    kind, n = (k.split('-') + [''])[:2]
    if kind == 'stuff': stuff(f, 1.6); print('DONE', k, '%.0fs' % (time.time() - t), flush=True); continue
    lights(int(n) if n else kind); g = f[:-4] + '.part.exr'
    if kind == 'lamp': a, b, w, h = crops[int(n)]; picture(g, 3.2, round(112 * fine), (a, b, a + w, b + h), th)
    elif kind == 'far': picture(g, .5, round(220 * fine), None, th)
    else: picture(g, 3.2 if kind == 'house' else 1.6, round((104 if kind == 'house' else 96) * fine), None, th)
    os.rename(g, f); print('DONE', k, '%.0fs' % (time.time() - t), flush=True)
