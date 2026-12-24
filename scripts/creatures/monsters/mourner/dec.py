# blender -b hi.blend -P dec.py -- out.npz triangles : the light body, still without its new mouth. More triangles where the eye goes (weight() below).
import bpy,bmesh,sys,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
a=sys.argv[sys.argv.index('--')+1:]; T=int(a[1]); S=bpy.context.scene; d_=np.load('w/g3m.npz'); me=bpy.data.meshes.new('body'); me.from_pydata(d_['P'].tolist(),[],d_['F'].tolist()); L=bpy.data.objects.new('body',me); S.collection.objects.link(L)
bpy.ops.object.select_all(action='DESELECT'); L.select_set(True); bpy.context.view_layer.objects.active=L; me=L.data
b=bmesh.new(); b.from_mesh(me)
lips=lambda p: abs(p[0]-.007)<.034 and p[1]<-.055 and (.2<p[2]<.258 or .268<p[2]<.286)
bd=lambda: [v for v in b.verts if any(e.is_boundary for e in v.link_edges)]
bmesh.ops.remove_doubles(b,verts=b.verts,dist=3e-5); bmesh.ops.remove_doubles(b,verts=[v for v in bd() if not lips(v.co)],dist=.0011); bmesh.ops.dissolve_degenerate(b,edges=b.edges,dist=1e-5)
n0=len([e for e in b.edges if e.is_boundary]); bmesh.ops.holes_fill(b,edges=[e for e in b.edges if e.is_boundary and not lips(e.verts[0].co)],sides=60); bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3]); print('open edges',n0,'->',len([e for e in b.edges if e.is_boundary])); b.to_mesh(me); b.free()
def dec(n,vg=None):
    t=len(me.polygons); m=L.modifiers.new('d','DECIMATE'); m.ratio=n/t; m.use_collapse_triangulate=True
    if vg: m.vertex_group=vg; m.vertex_group_factor=1.0; m.invert_vertex_group=True
    bpy.ops.object.modifier_apply(modifier='d')
dec(70000)
tr=BVHTree.FromObject(L,bpy.context.evaluated_depsgraph_get()); rng=np.random.default_rng(1); D=rng.normal(size=(90,3)); D/=np.linalg.norm(D,axis=1)[:,None]; dirs=[Vector(d) for d in D]; bad=[]
for p in me.polygons:
    c,n=p.center,p.normal; seen=0
    for d in dirs:
        if d.dot(n)>.08 and tr.ray_cast(c+n*3e-4,d,3)[0] is None:
            seen+=1
            if seen>=5: break
    if seen<5: bad.append(p.index)
b=bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bs=set(bad); kill=[b.faces[i] for i in bad if all(f.index in bs for v in b.faces[i].verts for f in v.link_faces)]; bmesh.ops.delete(b,geom=kill,context='FACES')
b.verts.ensure_lookup_table(); seen=set(); cr=[]
for v0 in b.verts:
    if v0 in seen: continue
    st=[v0]; comp=[]; seen.add(v0)
    while st:
        x=st.pop(); comp.append(x)
        for e in x.link_edges:
            y=e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if len(comp)<60: cr+=comp
bmesh.ops.delete(b,geom=cr,context='VERTS'); b.to_mesh(me); b.free(); print('hidden',len(kill),'crumbs',len(cr),'left',len(me.polygons))
def weight(p,n):
    x,y,z=p; ax=abs(x)
    if abs(x-.007)<.036 and y<-.045 and .197<z<.262: return 'mouth',.80
    if abs(x-.007)<.034 and y<-.055 and .262<=z<.292: return 'eyes',.95
    if .052<ax<.118 and .212<z<.292 and y<.03: return 'sideface',.78
    if z>.21 and ax<.112 and y<.045: return 'hair',.52
    if ax>.165 and -.115<z<.02 and y<.03 : return 'hand',.62
    if abs(x-.022)<.045 and .005<z<.13 and y<-.045: return 'wound',.62
    if z<-.315 : return 'feet',.68
    if ax<.10 and y<-.03 and z>-.0: return 'chest',.42
    if ax>.10 and y>.0 and z>.0: return ('wingedge' if False else 'wingfront',.30) if n[1]<0 else ('wingback',.10)
    if .07<ax<.24 and -.1<z<.17: return 'arm',.30
    return ('robefront',.26) if n[1]<.2 else ('robeback',.17)
vg=L.vertex_groups.new(name='keep')
for v in me.vertices: vg.add([v.index],weight(v.co,v.normal)[1],'REPLACE')
dec(T,'keep'); import collections; ar=collections.Counter(); ct=collections.Counter()
for p in me.polygons: k=weight(p.center,p.normal)[0]; ct[k]+=1; ar[k]+=p.area
print('SHARE',{k:(ct[k],round(ar[k],3)) for k in ct},'open',sum(1 for _ in ()))
P=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',P); F=np.empty(len(me.polygons)*3,np.int32); me.polygons.foreach_get('vertices',F); np.savez(a[0],P=P.reshape(-1,3),F=F.reshape(-1,3)); print('BODY',len(F)//3)
bpy.context.preferences.filepaths.save_version=0
