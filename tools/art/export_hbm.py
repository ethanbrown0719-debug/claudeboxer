import bpy,sys,numpy as np
B,out=sys.argv[1:3]
bpy.ops.wm.open_mainfile(filepath=B)
o=bpy.data.objects['GEO-body_male_realistic']
mr=[m for m in o.modifiers if m.type=='MULTIRES'][0]
print('uv_smooth',mr.uv_smooth,'quality',mr.quality,'crease',mr.use_creases, 'vgroups',[v.name for v in o.vertex_groups][:20],'facesets', [a.name for a in o.data.attributes])
d={}
me=o.data
d['P']=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',d['P']); d['P']=d['P'].reshape(-1,3)
for lv in range(4):
    mr.levels=lv; mr.render_levels=lv; mr.show_viewport=True
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); ev=o.evaluated_get(dg); m=ev.to_mesh()
    n=len(m.vertices); p=np.empty(n*3,np.float64); m.vertices.foreach_get('co',p)
    lt=np.empty(len(m.polygons),np.int32); m.polygons.foreach_get('loop_total',lt)
    li=np.empty(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',li)
    uv=np.empty(len(m.loops)*2,np.float64); m.uv_layers[0].data.foreach_get('uv',uv)
    d[f'p{lv}']=p.reshape(-1,3).astype(np.float32); d[f'lt{lv}']=lt; d[f'li{lv}']=li; d[f'uv{lv}']=uv.reshape(-1,2).astype(np.float32)
    print(lv,n,len(lt),np.unique(lt,return_counts=True))
    ev.to_mesh_clear()
if '.sculpt_face_set' in me.attributes:
    fs=np.empty(len(me.polygons),np.int32); me.attributes['.sculpt_face_set'].data.foreach_get('value',fs); d['faceset']=fs; print('facesets',np.unique(fs,return_counts=True))
for s in 'LR':
    e=bpy.data.objects['GEO-body_male_realistic.eye.'+s]; m=e.data; p=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',p); M=np.array(e.matrix_world); Mo=np.array(o.matrix_world)
    p=p.reshape(-1,3)@M[:3,:3].T+M[:3,3]; p=(p-Mo[:3,3])@np.linalg.inv(Mo[:3,:3]).T; d['eye'+s]=p
    li=np.empty(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',li); lt=np.empty(len(m.polygons),np.int32); m.polygons.foreach_get('loop_total',lt); uv=np.empty(len(m.loops)*2); m.uv_layers[0].data.foreach_get('uv',uv)
    d['eyeli'+s]=li; d['eyelt'+s]=lt; d['eyeuv'+s]=uv.reshape(-1,2); print('eye',s,p.mean(0),p.min(0),p.max(0))
np.savez_compressed(out,**d)
