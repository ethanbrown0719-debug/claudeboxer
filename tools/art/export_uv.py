import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import bpy,sys,numpy as np
S=where.WORK; B=S+'/dl/hbm/x/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
bpy.ops.wm.open_mainfile(filepath=B); o=bpy.data.objects['GEO-body_male_realistic']; mr=o.modifiers[0]; mr.uv_smooth='NONE'
z=np.load(S+'/work/uvfinal.npz'); o.data.uv_layers[0].data.foreach_set('uv',z['uv'].astype(np.float32).ravel()); o.data.update()
old=np.load(S+'/work/hbm.npz'); d={k:old[k] for k in old.files}
for lv in range(4):
    mr.levels=lv; mr.render_levels=lv; bpy.context.view_layer.update(); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=ev.to_mesh()
    uv=np.empty(len(m.loops)*2,np.float32); m.uv_layers[0].data.foreach_get('uv',uv); d[f'uv{lv}']=uv.reshape(-1,2)
    li=np.empty(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',li); assert (li==d[f'li{lv}']).all(); ev.to_mesh_clear()
    # per-face base face id via order: each base face expands contiguously
d['chart']=z['chart'];d['atlas']=z['atlas']; np.savez(S+'/work/body.npz',**d); print({k:v.shape for k,v in d.items()})
