# path traced foam from above. usage: foamrender.py step samples w out [light]
import bpy,math,sys,numpy as np
P='work/'
step,samples,w,out=int(sys.argv[-4]),int(sys.argv[-3]),int(sys.argv[-2]),sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True); exec(open(P+'common.py').read())
d=np.load(P+'foam.npz'); h=d['h'][::step,::step]; z=d['z']; H,W=h.shape
ys,xs=np.mgrid[0:H,0:W]
# picture: x to the right is -X of the world (the camera is turned by 180 degrees), down is +Y
X=-( (xs+.5)/W-.5)*WID; Y=((ys+.5)/H-.5)*LEN+CY
V=np.stack([X,Y,h],-1).reshape(-1,3).astype(np.float32)
i=np.arange(H*W).reshape(H,W); q=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
me=bpy.data.meshes.new('foam'); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index',q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype=np.int32)); me.polygons.foreach_set('use_smooth',np.ones(len(q),bool)); me.update(); me.validate()
o=bpy.data.objects.new('foam',me); S.collection.objects.link(o)
m=bpy.data.materials.new('foam'); m.use_nodes=True; nt=m.node_tree; p=nt.nodes['Principled BSDF']
p.inputs['Base Color'].default_value=(.94,.94,.94,1); p.inputs['Roughness'].default_value=.55; p.inputs['Subsurface Weight'].default_value=0; p.inputs['Subsurface Radius'].default_value=(1,1,1); p.inputs['Subsurface Scale'].default_value=.018; p.subsurface_method='BURLEY'; p.inputs['Specular IOR Level'].default_value=.35
tc=nt.nodes.new('ShaderNodeTexCoord'); 
def bump(tex,strength,dist,prev=None):
    b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=strength; b.inputs['Distance'].default_value=dist; nt.links.new(tex,b.inputs['Height'])
    if prev: nt.links.new(prev,b.inputs['Normal'])
    return b.outputs[0]
v=nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=210; v.feature='SMOOTH_F1'; v.inputs['Smoothness'].default_value=.4; nt.links.new(tc.outputs['Object'],v.inputs['Vector'])
n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=75; n.inputs['Detail'].default_value=6; nt.links.new(tc.outputs['Object'],n.inputs['Vector'])
b=bump(n.outputs[0],.28,.004); b=bump(v.outputs[0],.22,.002,b); nt.links.new(b,p.inputs['Normal']); me.materials.append(m)
def area(loc,to,sx,sy,power,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=power; l.color=col
    a=bpy.data.objects.new('a',l); a.location=loc; a.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(a)
# key from the upper left of the picture: +X is left in the picture, -Y is up
area((6.2,-5.0,3.3),(0,0,.4),3.4,3.4,470,(1,1,1)); area((-3,2,7),(0,0,0),7,7,210,(1,1,1))
w_=bpy.data.worlds.new('w'); S.world=w_; w_.use_nodes=True; w_.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w_.node_tree.nodes['Background'].inputs[1].default_value=.72
cam_top(w,w*2); S.render.engine='CYCLES'; S.cycles.samples=samples; S.cycles.use_denoising=True; S.cycles.denoiser='OPENIMAGEDENOISE'; S.view_settings.view_transform='Standard'; S.view_settings.exposure=-.55; S.render.filepath=P+out; S.cycles.max_bounces=5
bpy.ops.render.render(write_still=True)
