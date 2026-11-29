import bpy, bmesh, sys
bpy.ops.wm.open_mainfile(filepath=sys.argv[sys.argv.index('--')+1])
ob=bpy.data.objects['geometry_0']; bm=bmesh.new(); bm.from_mesh(ob.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bm.verts.ensure_lookup_table(); seen=set(); parts=[]
for v in bm.verts:
    if v.index in seen: continue
    st=[v]; comp=[]
    while st:
        x=st.pop()
        if x.index in seen: continue
        seen.add(x.index); comp.append(x.co.copy()); st.extend(e.other_vert(x) for e in x.link_edges)
    mn=[min(c[i] for c in comp) for i in range(3)]; mx=[max(c[i] for c in comp) for i in range(3)]
    parts.append((len(comp),mn,mx))
parts.sort(key=lambda p:-p[0])
for n,mn,mx in parts[:12]: print('PART',n,'min',[round(x,3) for x in mn],'max',[round(x,3) for x in mx])
print('PARTS_TOTAL',len(parts),'small(<50v)',sum(1 for p in parts if p[0]<50))
