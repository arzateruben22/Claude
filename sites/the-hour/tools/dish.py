"""Back by One: the clock is a dish. A shallow one, molded in the color of the page, with the sixty minutes pressed into its brim.
   python dish.py <out.exr> <pixels per unit> <samples> [threads] [small]
   small is one of the little dishes that hold the seven steps, half as wide and without marks. steps.py fills them.
   One unit is the radius of the clock face. The picture is SPAN units wide, the pin in its middle. Around the dish there is only its
   shadow, so that it can lie on any color."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'timetable', 'tools')); sys.path.insert(1, os.path.join(HERE, '..', '..', 'paint-code', 'tools'))
from trade import *
SPAN = 2.64
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def dish():
    """Height over radius, then the marks pressed in: a slot for every five minutes, a dimple for the others."""
    r = np.unique(np.concatenate([np.linspace(0, .9, 24), np.linspace(.9, 1.03, 90), np.linspace(1.03, 1.125, 90), np.linspace(1.125, 1.158, 40)])); a = np.linspace(0, 2 * math.pi, 5400, endpoint=False); z = np.interp(r, [0, .955, .972, .985, .994, 1.002, 1.012, 1.026, 1.075, 1.124, 1.138, 1.147, 1.153, 1.156, 1.158, 1.20], [0, 0, .003, .012, .030, .052, .064, .070, .0715, .070, .064, .052, .030, .006, -.028, -.030])
    from scipy.ndimage import gaussian_filter1d
    fine = np.linspace(0, 1.2, 4801); z = np.interp(r, fine, gaussian_filter1d(np.interp(fine, r, z), 9)); R, A = np.meshgrid(r, a); Z = np.repeat(z[None], len(a), 0); m = A / (2 * math.pi) * 60; k = np.round(m); across = (m - k) * 2 * math.pi / 60 * R; big = np.mod(k, 5) == 0
    slot = smooth(.0085, .0055, np.abs(across)) * smooth(.039, .035, np.abs(R - 1.0755)); dot = smooth(.0086, .0056, np.hypot(across, R - 1.0755)); ink = np.where(big, slot, dot); Z = Z - .016 * ink
    n, w = R.shape; x, y = R * np.sin(A), R * np.cos(A); V = np.stack([x, y, Z], -1).reshape(-1, 3); i = np.arange(n * w).reshape(n, w); j = np.roll(i, -1, 0); f = np.stack([i[:, :-1], j[:, :-1], j[:, 1:], i[:, 1:]], -1).reshape(-1, 4)[:, ::-1]
    m_, t, b = principled('dish', hexa('#FFAE73'), .42, Subsurface_Weight=.12, Subsurface_Scale=.02, Subsurface_Radius=(1, .6, .4), Specular_IOR_Level=.38); at = node(t, 'ShaderNodeAttribute'); at.attribute_name = 'ink'; t.links.new(mix(t, at.outputs['Fac'], hexa('#FFAE73'), hexa('#3A1230')), b.inputs['Base Color'])
    o = mesh('dish', V, f, m_, smooth=True); d = o.data.attributes.new('ink', 'FLOAT', 'POINT'); d.data.foreach_set('value', smooth(.35, .8, ink).ravel().astype(np.float32)); return o
def small():
    """Turned from the same clay: a round wall, a flat floor."""
    from scipy.ndimage import gaussian_filter1d
    fine = np.linspace(0, .62, 3101); z = gaussian_filter1d(np.interp(fine, [0, .452, .464, .474, .484, .497, .520, .545, .558, .566, .570, .574, .62], [0, 0, .008, .030, .070, .088, .092, .088, .070, .030, -.010, -.028, -.030]), 11); r = np.unique(np.concatenate([np.linspace(0, .44, 12), np.linspace(.44, .574, 140)])); z = np.interp(r, fine, z); R, A = np.meshgrid(r, np.linspace(0, 2 * math.pi, 900, endpoint=False)); n, w = R.shape; Z = np.repeat(z[None], n, 0)
    V = np.stack([R * np.sin(A), R * np.cos(A), Z], -1).reshape(-1, 3); i = np.arange(n * w).reshape(n, w); j = np.roll(i, -1, 0); f = np.stack([i[:, :-1], j[:, :-1], j[:, 1:], i[:, 1:]], -1).reshape(-1, 4)[:, ::-1]; mesh('small', V, f, principled('small', hexa('#FFAE73'), .42, Subsurface_Weight=.12, Subsurface_Scale=.02, Subsurface_Radius=(1, .6, .4), Specular_IOR_Level=.38)[0], smooth=True)
if __name__ == '__main__':
    out, ppu, spp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); LITTLE = 'small' in sys.argv; SPAN = 1.36 if LITTLE else SPAN; sc = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
    small() if LITTLE else dish(); f = mesh('floor', [(-9, -9, -.03), (9, -9, -.03), (9, 9, -.03), (-9, 9, -.03)], [(0, 1, 2, 3)], principled('floor', hexa('#FFAE73'), .9, Specular_IOR_Level=0.)[0]); f.is_shadow_catcher = True; sc.render.film_transparent = True
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; c.type = 'ORTHO'; c.ortho_scale = SPAN; o.location = (0, 0, 6); sc.render.resolution_x = sc.render.resolution_y = round(SPAN * ppu)
    bg = bpy.data.worlds.new('w'); sc.world = bg; bg.use_nodes = True; bg.node_tree.nodes['Background'].inputs[0].default_value = (.97, .98, 1, 1); bg.node_tree.nodes['Background'].inputs[1].default_value = .62
    k = lamp((-4.6, 5.6, 6.9), (2.0, 2.0), 900, (0, 0, 0), (1, .985, .96)); k.data.shape = 'SQUARE'
    cycles(spp, 10); sc.render.threads_mode = 'FIXED'; sc.render.threads = int(sys.argv[4]) if len(sys.argv) > 4 else 4; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'; sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('done', out)
