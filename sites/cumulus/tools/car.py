# the clean car from above, in linear light, without the tubes. usage: layer.py w samples out base
import bpy,math,sys,numpy as np
P='work/'
w,samples,out,base=int(sys.argv[-4]),int(sys.argv[-3]),sys.argv[-2],[float(x) for x in sys.argv[-1].split(',')]
if len(base)==1: base=base*3
bpy.ops.wm.open_mainfile(filepath=P+'car.blend'); exec(open(P+'common.py').read()); tidy()
def remake(nm,**k):
    m=bpy.data.materials[nm]; m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); p=nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(p.outputs[0],o.inputs[0])
    for a,v in k.items(): p.inputs[a.replace('_',' ')].default_value=v
    return m,nt,p
m,nt,p=remake('Paint 1 Carmine',Base_Color=(*base,1),Metallic=.65,Roughness=.36,Coat_Weight=1,Coat_Roughness=.012,Coat_IOR=1.6)
remake('Paint 2 Carmine',Base_Color=(.008,.008,.009,1),Metallic=0,Roughness=.3,Coat_Weight=1,Coat_Roughness=.03)
for nm,c in (('Interior 3 Carmine',(.33,.16,.075,1)),('Interior 1',(.03,.03,.032,1)),('Interior 2',(.045,.043,.042,1))):
    m=bpy.data.materials.get(nm)
    if m: remake(nm,Base_Color=c,Roughness=.55)
# glass: dark, clear, sharp
m=bpy.data.materials['Glass']; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); mix=nt.nodes.new('ShaderNodeMixShader'); t=nt.nodes.new('ShaderNodeBsdfTransparent'); g=nt.nodes.new('ShaderNodeBsdfGlossy'); fr=nt.nodes.new('ShaderNodeFresnel'); fr.inputs[0].default_value=1.55
t.inputs[0].default_value=(.34,.36,.37,1); g.inputs['Roughness'].default_value=.0; nt.links.new(fr.outputs[0],mix.inputs[0]); nt.links.new(t.outputs[0],mix.inputs[1]); nt.links.new(g.outputs[0],mix.inputs[2]); nt.links.new(mix.outputs[0],o.inputs[0])
def area(loc,to,sx,sy,power,col=(1,1,1),cam=False):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=power; l.color=col
    a=bpy.data.objects.new('a',l); a.location=loc; a.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(a); a.visible_camera=cam; return a
# a studio ceiling: two long tubes along the car and a soft bank to one side
area((4.6,-2.2,3.2),(0,0,.5),3.5,5,420,(1,.985,.97)); area((-4.8,1.5,3.4),(0,0,.5),1.2,6,160,(.86,.93,1))
bpy.ops.mesh.primitive_plane_add(size=40,location=(0,0,0)); f=bpy.context.object; fm=bpy.data.materials.new('floor'); fm.use_nodes=True; q=fm.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value=(.275,.527,.823,1); q.inputs['Roughness'].default_value=.55; f.data.materials.append(fm); nt=fm.node_tree; lp=nt.nodes.new('ShaderNodeLightPath'); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=(.045,.07,.10,1); mx.inputs[7].default_value=(.275,.527,.823,1); nt.links.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); nt.links.new(mx.outputs[2],q.inputs['Base Color'])
wd=bpy.data.worlds.new('w'); S.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.75,.83,.92,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.28
cam_top(w,w*2); S.render.engine='CYCLES'; S.cycles.samples=samples; S.cycles.use_denoising=True; S.cycles.denoiser='OPENIMAGEDENOISE'; S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='16'; S.render.filepath=P+out; S.render.threads_mode='FIXED'; S.render.threads=3; S.cycles.max_bounces=8; S.cycles.transparent_max_bounces=12
bpy.ops.render.render(write_still=True)
