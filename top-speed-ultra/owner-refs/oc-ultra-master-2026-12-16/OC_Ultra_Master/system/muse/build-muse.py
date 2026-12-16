"""Rebuild the original OC Ultra hair ornament with Blender 4.3 in background mode."""
import bpy
from math import sin, cos, pi
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
out = Path(__file__).with_name('muse-bow.glb')
# Design in +Y-up glTF space. The Blender glTF exporter reverses this conversion.
def to_blender(p):
    x,y,z=p
    return (x,-z,y)
def material(name, color, metal, rough, sheen=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    if sheen:
        p.inputs['Sheen Weight'].default_value=sheen
        p.inputs['Sheen Tint'].default_value=(.62,.065,.11,1)
        p.inputs['Sheen Roughness'].default_value=.38
    return m
ruby=material('Black cherry satin',(.237,.004,.023),.18,.32,.26)
gold=material('Champagne gold',(.95,.51,.146),.91,.225)
crystal=material('Crystal',(.96,.945,1),.22,.125)
ice=material('Brilliant cut',(.64,.76,.98),.26,.105)
meshes={}
def part(name, mat, points, faces, smooth=True):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(list(map(to_blender,points)), [], faces)
    mesh.update()
    mesh.materials.append(mat)
    for face in mesh.polygons:
        face.use_smooth=smooth
    o=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(o)
    meshes.setdefault(name,[]).append(o)
    return o
def sheet(name,mat,n,m,fn,period=False):
    verts=[fn(i/n,j/m) for i in range(n+int(not period)) for j in range(m+1)]
    faces=[]
    for i in range(n):
        for j in range(m):
            a=i*(m+1)+j
            b=(a+m+1)%len(verts)
            faces.append((a,b,b+1,a+1))
    return part(name,mat,verts,faces)
# A loop is folded back onto the knot with its outer lip closer to camera.
for sign in (-1,1):
    def loop(u,v):
        t=2*pi*u
        h=sin(t/2)
        w=2*v-1
        gather=.29+.71*h**.74
        pleat=(.022*sin(2.6*pi*w+.7)+.008*cos(4*pi*w))*(1-h)**1.7
        x=.023+(.548-.061*w+.033*(1-w*w))*h
        y=.04*h+.102*sin(t)+(.037+.104*h)*w+.012*h*sign
        z=.016+.081*sin(t)-.146*w*gather+pleat+.019*(1-w*w)
        return (sign*x,y,z)
    sheet('Bow',ruby,32,12,loop)
# Rounded, compressed gathered knot.
def knot(u,v):
    t=2*pi*u
    h=(v-.5)*pi
    return (.117*cos(t)*cos(h),.093*sin(h),.089*sin(t)*cos(h))
sheet('Bow',ruby,14,8,knot,True)
# Tails have separate pivot nodes. Their rest positions already clear the knot.
origin=(-.033,-.021,-.04)
for short in [False,True]:
    def ribbon(t,v):
        q=2*v-1
        length=1.46 if short else 1.85
        phase=.18 if short else 1.17
        amp=.054 if short else .075
        t=t+q*.033*t**6
        wave=4.3*pi*t+phase
        height=.72 if short else 1.22
        x=-length*t
        y=-height*t-amp*sin(wave)*sin(pi*t)**2-.055*sin(2*pi*t)
        z=-.39*(1-(1-min(t,1))**3) - (.18 if short else 0)*t+.118*sin(wave)*sin(pi*t)
        twist=.84*sin(3.7*pi*t+phase)+.29
        width=(.05+.073*min(4*t,1)+.032*t*t)*q
        return (x-width*.48*cos(twist), y+width*.89*cos(twist),
                z+width*sin(twist)+.024*(1-q*q))
    obj=sheet('Tail_Short' if short else 'Tail_Long',ruby,36,5,ribbon)
    obj.location=to_blender(origin)
# 3D wirework tiara, fixed to the knot. The open arches join a common central boss.
def tube(fn,r,n,closed=False,m=7):
    verts=[]
    faces=[]
    for i in range(n+int(not closed)):
        u=i/n
        p=Vector(fn(u))
        d=(Vector(fn(u+.0001))-Vector(fn(u-.0001))).normalized()
        a=d.cross(Vector((.13,.99,0)) if closed else Vector((0,0,1))).normalized()
        b=d.cross(a)
        for j in range(m):
            theta=2*pi*j/m
            verts.append(p+r*(cos(theta)*a+sin(theta)*b))
            k=i*m+j
            l=i*m+(j+1)%m
            if i<n:
                faces.append((k,l,(l+m)%(n*m if closed else (n+1)*m),(k+m)%(n*m if closed else (n+1)*m)))
    part('Crown_Pin',gold,verts,faces)
for y in [-.017,.008]:
    tube(lambda t:(.103*cos(2*pi*t),y,.077+.047*sin(2*pi*t)),.0085,24,True)
sheet('Crown_Pin',gold,24,1,lambda u,v:(.103*cos(2*pi*u),.008-.025*v,.077+.047*sin(2*pi*u)),True)
for x,z in [(-1,0),(-.64,.74),(0,1),(.64,.74),(1,0),(0,-1)]:
    def arch(t):
        r=(1-t)**2+2*(1-t)*t*1.76
        return (.102*x*r,.006+.22*t-.107*t*t,.077+.048*z*r)
    tube(arch,.009 if x==0 and z==1 else .006,12)
def stone(x,y,z,r,h):
    v=[(x,y+h,z),(x,y-h,z)]
    for j in range(6):
        t=pi*j/3
        v.append((x+r*cos(t),y,z+r*sin(t)))
    o=part('Crown_Pin',crystal,v,
           [(0,(j+1)%6+2,j+2) for j in range(6)]+[(1,j+2,(j+1)%6+2) for j in range(6)],False)
    o.data.materials.append(ice)
    for j,p in enumerate(o.data.polygons):
        p.material_index=j%2
stone(0,.157,.077,.045,.056)
for j in range(-3,4):
    a=j*.415
    stone(.103*sin(a),-.004,.079+.048*cos(a),.010,.011)
# Join components by transform group. glTF can preserve double-sided folded cloth.
for name,objects in meshes.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    if len(objects)>1:
        bpy.ops.object.join()
    objects[0].name=name
    objects[0].data.name=name
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True, export_animations=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
obs={o.name:o for o in bpy.context.scene.objects}
assert set(obs)=={'Bow','Crown_Pin','Tail_Short','Tail_Long'}
assert (obs['Tail_Short'].location-Vector(to_blender(origin))).length < .0001
assert (obs['Tail_Long'].location-Vector(to_blender(origin))).length < .0001
for o in obs.values():
    assert len(o.data.polygons)>100
    print(o.name,len(o.data.polygons),'triangles',list(o.location))
print(out.stat().st_size,'bytes')
