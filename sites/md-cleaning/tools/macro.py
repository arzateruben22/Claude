"""Black paint from a hand's breadth away: a softbox in it, and a bead of water. macro.py <bead 0|1> <scale> <samples> <out>"""
import bpy,math,sys
from mathutils import Vector
B,S,N,OUT=int(sys.argv[1]),float(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
def M(n,c,r,**k):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r
    for a,v in k.items():b.inputs[a.replace('_',' ')].default_value=v
    return m
paint=M('p',(.005,.006,.008),.27,Coat_Weight=.22,Coat_Roughness=.03)
bpy.ops.mesh.primitive_uv_sphere_add(radius=30,segments=512,ring_count=256,location=(0,0,-30));o=bpy.context.object;bpy.ops.object.shade_smooth();o.data.materials.append(paint)
def lamp(loc,size,e,c,aim=(0,0,0)):
    L=bpy.data.lights.new('a','AREA');L.shape='RECTANGLE';L.size,L.size_y=size;L.energy=e;L.color=c;o=bpy.data.objects.new('a',L);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(loc)-Vector(aim)).to_track_quat('Z','Y').to_euler();o.visible_camera=False
lamp((-2,24,15),(13,7),10500,(.86,.93,1));lamp((14,30,30),(26,1.4),3000,(.9,.95,1));lamp((-26,14,10),(1.2,20),2600,(.7,.85,1))
if B:
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1,segments=192,ring_count=96,location=(.35,-.4,.0));o=bpy.context.object
    for v in o.data.vertices:
        z=v.co.z;v.co.z=(z*.62 if z>0 else z*.55);
    o.location.z=.36;bpy.ops.object.shade_smooth();w=M('w',(1,1,1),0,Transmission_Weight=1,IOR=1.333);o.data.materials.append(w)
    import random;random.seed(3)
    for i in range(0):
        a=random.uniform(0,6.28);d=random.uniform(2.2,7);r=random.uniform(.06,.17);bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=(.35+math.cos(a)*d*1.3,-.4+math.sin(a)*d,r*.5-(d*d*1.5)/60));q=bpy.context.object;q.scale.z=.7;bpy.ops.object.shade_smooth();q.data.materials.append(w)
W=bpy.data.worlds.new('w');sc.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=(.012,.017,.026,1)
c=bpy.data.cameras.new('c');c.lens=62;o=bpy.data.objects.new('c',c);sc.collection.objects.link(o);o.location=(0,-15,6.2);t=Vector((0,.6,.2));o.rotation_euler=(o.location-t).to_track_quat('Z','Y').to_euler();sc.camera=o
c.dof.use_dof=True;c.dof.focus_distance=(o.location-Vector((.35,-1.2,.5))).length;c.dof.aperture_fstop=.022
sc.render.engine='CYCLES';sc.cycles.samples=N;sc.cycles.use_denoising=True;sc.cycles.max_bounces=12;sc.cycles.transmission_bounces=10;sc.render.resolution_x=int(1000*S);sc.render.resolution_y=int(750*S)
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.render.filepath=OUT;bpy.ops.render.render(write_still=True)
