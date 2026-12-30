"""The bay behind the car. Same camera as the car picture. Usage: bay.py <wide|tall> <shut|open|door> <scale px per unit> <samples> <out.png>"""
import bpy, math, sys, random
from mathutils import Vector, Matrix
view, state, S, N, OUT = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
f,az,el,d,cx,cy=[1284.421,.546,.048,9.073,310.972,138.795]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=sc.collection
def mat(name,c,r=.5,m=0,em=None,**k):
    M=bpy.data.materials.new(name);M.use_nodes=True;b=M.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
    if em:b.inputs['Emission Color'].default_value=(*em[0],1);b.inputs['Emission Strength'].default_value=em[1]
    for a,v in k.items():b.inputs[a.replace('_',' ')].default_value=v
    return M
YAW=Matrix.Rotation(math.radians(9),4,'Z')
def box(c,s,M,room=True,bev=0):
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=s;o.location=c
    bpy.ops.object.transform_apply(location=False,scale=True)
    if bev:
        q=o.modifiers.new('b','BEVEL');q.width=bev;q.segments=2
    if room:o.matrix_world=YAW@Matrix.Translation(c)
    o.data.materials.append(M);return o
X0,X1,Y0,Y1,H=-7.6,5.6,-4.1,7.0,3.12
wall=mat('wall',(.035,.04,.05),.42);seam=mat('seam',(.006,.007,.009),.6);ceil=mat('ceil',(.012,.013,.016),.7);dark=mat('dark',(.01,.011,.013),.5)
steel=mat('steel',(.35,.37,.4),.35,1);led=mat('led',(1,1,1),1,em=((.86,.93,1),11 if state!='open' else 5.5))
floor=mat('floor',(.2,.21,.22),.16,Specular_IOR_Level=.6);t=floor.node_tree;b=t.nodes['Principled BSDF']
g=t.nodes.new('ShaderNodeNewGeometry');n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=1.1;n.inputs['Detail'].default_value=7;t.links.new(g.outputs['Position'],n.inputs['Vector'])
rr=t.nodes.new('ShaderNodeMapRange');[rr.inputs[i].__setattr__('default_value',v) for i,v in ((1,.3),(2,.7),(3,.09),(4,.27))];t.links.new(n.outputs['Fac'],rr.inputs[0]);t.links.new(rr.outputs[0],b.inputs['Roughness'])
cr=t.nodes.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].color=(.10,.105,.115,1);cr.color_ramp.elements[1].color=(.21,.215,.225,1);cr.color_ramp.elements[0].position=.3;cr.color_ramp.elements[1].position=.75;t.links.new(n.outputs['Fac'],cr.inputs[0]);t.links.new(cr.outputs[0],b.inputs['Base Color'])
box(((X0+X1)/2,(Y0+Y1)/2,-.05),(X1-X0+30,Y1-Y0+30,.1),floor)
box(((X0+X1)/2+6,(Y0+Y1)/2,H+.6),(X1-X0+12,Y1-Y0,.1),ceil)
# back wall (x = X0): graphite panels with thin gaps, a shelf of bottles
w=1.38;k=int((Y1-Y0)/w)
box((X0-.12,(Y0+Y1)/2,H/2+.3),(.1,Y1-Y0,H+.8),seam)
for i in range(k+1):
    for z0,z1 in((.12,1.55),(1.57,3.0),(3.02,3.9)):box((X0,Y0+w*(i+.5),(z0+z1)/2),(.12,w-.022,z1-z0),wall,bev=.006)
box((X0+.07,(Y0+Y1)/2,.05),(.03,Y1-Y0,.1),steel)
random.seed(4)
for z in(1.05,1.6,2.15):
    box((X0+.28,3.1,z),(.4,3.4,.035),steel);box((X0+.1,3.1,z-.03),(.02,3.3,.02),mat('strip',(1,1,1),1,em=((.8,.9,1),5)))
    y=1.55
    while y<4.7:
        h=random.uniform(.2,.33);r=random.uniform(.045,.07);bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=(X0+.28,y,z+.02+h/2));o=bpy.context.object;o.matrix_world=YAW@Matrix.Translation(o.location)
        c=random.choice([(.02,.02,.025),(.75,.78,.8),(.25,.45,.6),(.03,.03,.03),(.5,.52,.55)]);o.data.materials.append(mat('b',c,.25))
        bpy.ops.mesh.primitive_cylinder_add(radius=r*.4,depth=.09,location=(X0+.28,y,z+.05+h));o=bpy.context.object;o.matrix_world=YAW@Matrix.Translation(o.location);o.data.materials.append(dark);y+=r*2+random.uniform(.03,.16)
# left wall (y = Y0) with the garage door between DX0 and DX1
DX0,DX1,DH=-5.2,4.6,2.74
for a,c in((X0,DX0),(DX1,X1+14)):
    n_=max(1,round((c-a)/1.35));ww=(c-a)/n_
    for i in range(n_):
        for z0,z1 in((.12,1.55),(1.57,3.0),(3.02,3.9)):box((a+ww*(i+.5),Y0,(z0+z1)/2),(ww-.022,.12,z1-z0),wall,bev=.006)
    box(((a+c)/2,Y0-.12,H/2+.3),(c-a,.1,H+.8),seam)
box(((DX0+DX1)/2,Y0,(DH+H+.6)/2),(DX1-DX0,.14,H+.6-DH),wall)
for x in(DX0,DX1):box((x,Y0+.09,DH/2),(.09,.12,DH),steel)
slat=mat('slat',(.05,.055,.065),.38,.35)
if state=='shut':
    z=0.0
    while z<DH:box(((DX0+DX1)/2,Y0-.02,z+.255),(DX1-DX0,.06,.5),slat,bev=.012);z+=.515
if state=='open':
    y=Y0+.35
    for i in range(6):box(((DX0+DX1)/2,y,DH+.12),(DX1-DX0,.5,.05),slat,bev=.01);y+=.515
if state=='door':
    M=bpy.data.materials.new('g');M.use_nodes=True;T=M.node_tree;T.nodes.clear();e=T.nodes.new('ShaderNodeEmission');o=T.nodes.new('ShaderNodeOutputMaterial');G=T.nodes.new('ShaderNodeNewGeometry');s_=T.nodes.new('ShaderNodeSeparateXYZ');m_=T.nodes.new('ShaderNodeMapRange')
    [m_.inputs[i].__setattr__('default_value',v) for i,v in((1,0),(2,DH),(3,.1),(4,1))];T.links.new(G.outputs['Position'],s_.inputs[0]);T.links.new(s_.outputs[2],m_.inputs[0]);T.links.new(m_.outputs[0],e.inputs[0]);T.links.new(e.outputs[0],o.inputs[0])
    for o_ in bpy.data.objects:
        if o_.type=='MESH':o_.hide_render=True
    box(((DX0+DX1)/2,Y0,DH/2),(DX1-DX0,.02,DH),M)
# the lights: long bars down the room and two across
def bar(a,c):
    a,c=Vector(a),Vector(c);m=(a+c)/2;v=c-a;s=(abs(v.x)+.07,abs(v.y)+.07,.05);box(m,s,led);box(m+Vector((0,0,.05)),(s[0]+.05,s[1]+.05,.05),dark)
for y in(-2.9,-1.0,.9,2.8,4.7):bar((X0+.5,y,H),(4.2,y,H))
for x in(-6.0,-3.4,-.8):bar((x,-2.9,H-.002),(x,4.7,H-.002))
box((X0+.1,(Y0+Y1)/2,H-.3),(.04,Y1-Y0-.5,.05),led)
# a stand-in for the car: never seen itself, only in the floor and as shade
prof=[(.86,.22),(.9,.55),(.72,.78),(-.35,.98),(-1.05,1.36),(-1.7,1.42),(-2.6,1.28),(-3.45,1.0),(-3.72,.9),(-3.7,.35),(-3.5,.24)]
vs=[];fs=[];m=len(prof)
for s in(-1,1):
    for x,z in prof:vs.append((x,s*(.9 if z<1.0 else .9-(z-1.0)*.75),z))
fs=[tuple(range(m))[::-1],tuple(range(m,2*m))]+[(i,(i+1)%m,m+(i+1)%m,m+i) for i in range(m)]
me=bpy.data.meshes.new('car');me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new('car',me);col.objects.link(o);bpy.context.view_layer.objects.active=o
q=o.modifiers.new('b','BEVEL');q.width=.08;q.segments=4;paint=mat('paint',(.004,.004,.005),.06);me.materials.append(paint);prox=[o]
rub=mat('rub',(.01,.01,.01),.6);rim=mat('rim',(.25,.25,.26),.3,1)
for x in(0,-2.865):
    for y in(-.8,.8):
        bpy.ops.mesh.primitive_cylinder_add(radius=.355,depth=.25,location=(x,y,.355),rotation=(math.pi/2,0,0),vertices=64);o=bpy.context.object;o.data.materials.append(rub);prox.append(o)
        bpy.ops.mesh.primitive_torus_add(major_radius=.25,minor_radius=.02,location=(x,y+(.13 if y>0 else -.13),.355),rotation=(math.pi/2,0,0));o=bpy.context.object;o.data.materials.append(rim);prox.append(o)
for o in prox:
    o.visible_camera=False
    if state=='door':o.hide_render=True
W=bpy.data.worlds.new('w');sc.world=W;W.use_nodes=True;bg=W.node_tree.nodes['Background'];bg.inputs[0].default_value=(.03,.037,.05,1);bg.inputs[1].default_value=.35 if state!='door' else 0
if state=='open':
    # outside: a low sun over an empty lot
    T=W.node_tree;tc=T.nodes.new('ShaderNodeTexCoord');sp=T.nodes.new('ShaderNodeSeparateXYZ');T.links.new(tc.outputs['Generated'],sp.inputs[0]);r=T.nodes.new('ShaderNodeValToRGB');T.links.new(sp.outputs[2],r.inputs[0]);E=r.color_ramp.elements
    E[0].position=0;E[0].color=(1,.20,.022,1);E[1].position=.5;E[1].color=(.16,.2,.36,1);e=E.new(.07);e.color=(1,.29,.045,1);e=E.new(.2);e.color=(.8,.22,.09,1)
    T.links.new(r.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=1.25
    L=bpy.data.lights.new('sun','SUN');L.energy=11;L.color=(1,.36,.08);L.angle=.03;o=bpy.data.objects.new('sun',L);col.objects.link(o);v=Vector((-.62,-1,.2)).normalized();o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    L=bpy.data.lights.new('fill','AREA');L.energy=420;L.color=(1,.34,.09);L.shape='RECTANGLE';L.size=DX1-DX0;L.size_y=DH;o=bpy.data.objects.new('fill',L);col.objects.link(o);o.matrix_world=YAW@Matrix.Translation(((DX0+DX1)/2,Y0-.3,DH/2))@Matrix.Rotation(-math.pi/2,4,'X').inverted();o.visible_camera=False;o.visible_glossy=False
    blk=mat('hill',(.03,.016,.01),1);random.seed(9);lot=mat('lot',(.10,.045,.02),.7);box((0,-34,-.03),(140,60,.07),lot)
    x=-60
    while x<30:
        h=random.uniform(1.2,3.6);w_=random.uniform(4,9);box((x,-58,h/2),(w_,3,h),blk);x+=w_*random.uniform(.8,1.25)
# camera
t_=Vector((-1.2,0,.6));D=Vector((math.cos(az)*math.cos(el),math.sin(az)*math.cos(el),math.sin(el)));C=t_+D*d
x0,y0,x1,y1={'wide':(-250,-190,850,390),'tall':(-60,-600,660,800)}[view];UW,UH=x1-x0,y1-y0
cam=bpy.data.cameras.new('c');cam.sensor_fit='HORIZONTAL';cam.sensor_width=36;cam.lens=36*f/UW;cam.shift_x=((x0+x1)/2-cx)/UW;cam.shift_y=-((y0+y1)/2-cy)/UW;cam.clip_end=500
o=bpy.data.objects.new('c',cam);col.objects.link(o);o.location=C;o.rotation_euler=(-D).to_track_quat('-Z','Y').to_euler();sc.camera=o
sc.render.engine='CYCLES';sc.cycles.samples=N;sc.cycles.use_denoising=True;sc.cycles.max_bounces=6;sc.cycles.sample_clamp_indirect=4
sc.render.resolution_x=round(UW*S);sc.render.resolution_y=round(UH*S);sc.view_settings.view_transform={'shut':'AgX','open':'Filmic','door':'Raw'}[state];sc.view_settings.look={'shut':'AgX - Medium High Contrast','open':'High Contrast','door':'None'}[state]
sc.view_settings.exposure=.5 if state=='shut' else -.1
sc.render.threads_mode='FIXED';sc.render.threads=4;sc.render.filepath=OUT;sc.render.image_settings.file_format='PNG';bpy.ops.render.render(write_still=True)
