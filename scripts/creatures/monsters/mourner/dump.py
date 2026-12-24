import bpy,bmesh,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0])
m=next(o for o in bpy.context.scene.objects if o.type=='MESH'); bpy.context.view_layer.objects.active=m; m.select_set(True); bpy.ops.object.transform_apply(); me=m.data
im=[i for i in bpy.data.images]; print([ (i.name,tuple(i.size)) for i in im]); mt=me.materials[0].node_tree; bs=next(x for x in mt.nodes if x.type=='BSDF_PRINCIPLED'); ic=bs.inputs['Base Color'].links[0].from_node.image
T=ic.size[0]; px=np.empty(T*T*4,np.float32); ic.pixels.foreach_get(px); px=px.reshape(T,T,4)
b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=2e-5); b.to_mesh(me); b.free()
n=len(me.vertices); P=np.empty(n*3,np.float32); me.vertices.foreach_get('co',P); N=np.empty(n*3,np.float32); me.vertices.foreach_get('normal',N)
F=np.empty(len(me.polygons)*3,np.int32); me.polygons.foreach_get('vertices',F); U=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',U); U=U.reshape(-1,3,2)
c=U.mean(1); col=px[(c[:,1]*T).astype(int).clip(0,T-1),(c[:,0]*T).astype(int).clip(0,T-1),:3]
E=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',E)
np.savez(a[1],P=P.reshape(-1,3),N=N.reshape(-1,3),F=F.reshape(-1,3),U=U,col=col,E=E.reshape(-1,2)); print('verts',n,'faces',len(F)//3)
