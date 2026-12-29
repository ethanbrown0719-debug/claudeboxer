import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import bpy,sys,numpy as np; S=where.WORK; import rz,json
from mathutils import Vector
d=np.load(S+'/work/body.npz'); P=d['p0'].astype(float); lt=d['lt0'];li=d['li0'];st=np.r_[0,np.cumsum(lt)]; fs=d['faceset']; F=[li[st[f]:st[f+1]].tolist() for f in range(len(lt))]
vs=lambda g:set(np.concatenate([F[f] for f in np.where(np.isin(fs,g))[0]]))
def loop(a,b): 
    v=np.array(list(vs(a)&vs(b))); q=P[v]; return q.mean(0),q.min(0),q.max(0)
el,_,_=loop([21],[12]); hs=[g for g in np.unique(fs) if g not in(1,2,3,4,5,7,8,17,22,18,19,21,12,24,15,20,11,23,16)]
wr,_,_=loop([12],hs); kn,_,_=loop([24],[15]); an,_,_=loop([15],hs); sh,a,b=loop([1],[21]); print('elbow',el.round(3),'wrist',wr.round(3),'knee',kn.round(3),'ankle',an.round(3),'shoulderloop',sh.round(3),a.round(3),b.round(3))
hand=P[[v for v in vs(hs) if P[v,0]>.3 and P[v,2]>.6]]; foot=P[[v for v in vs(hs) if P[v,0]>.0 and P[v,2]<.15]]; print('hand',hand.min(0).round(3),hand.max(0).round(3),'foot',foot.min(0).round(3),foot.max(0).round(3))
J={}
J['hips']=np.array([0,.012,.925]);J['spine1']=np.array([0,.022,1.01]);J['spine2']=np.array([0,.028,1.12]);J['chest']=np.array([0,.03,1.235]);J['neck']=np.array([0,.030,1.405]);J['head']=np.array([0,-.012,1.525]);J['headtop']=np.array([0,-.03,1.684])
S_=np.array([.163,.006,1.363]); H_=np.array([.088,-.004,.875]); el=el+[0,.004,0]
J['clavL']=np.array([.022,-.045,1.375]);J['uparmL']=S_;J['foreL']=el;J['handL']=wr;J['handendL']=wr+(wr-el)/np.linalg.norm(wr-el)*.1
J['thighL']=H_;J['calfL']=kn+[0,.004,0];J['footL']=np.array([an[0],an[1]-.004,.075]);J['toeL']=np.array([.232,-.045,.018]);J['toeendL']=np.array([.25,-.105,.012])
for k in list(J):
    if k.endswith('L'): J[k[:-1]+'R']=J[k]*[-1,1,1]
B=[('hips','hips','spine1',None),('spine1','spine1','spine2','hips'),('spine2','spine2','chest','spine1'),('chest','chest','neck','spine2'),('neck','neck','head','chest'),('head','head','headtop','neck')]
for s in 'LR': B+=[('clav'+s,'clav'+s,'uparm'+s,'chest'),('uparm'+s,'uparm'+s,'fore'+s,'clav'+s),('fore'+s,'fore'+s,'hand'+s,'uparm'+s),('hand'+s,'hand'+s,'handend'+s,'fore'+s),('thigh'+s,'thigh'+s,'calf'+s,'hips'),('calf'+s,'calf'+s,'foot'+s,'thigh'+s),('foot'+s,'foot'+s,'toe'+s,'calf'+s),('toe'+s,'toe'+s,'toeend'+s,'foot'+s)]
bpy.ops.wm.read_factory_settings(use_empty=True)
me=bpy.data.meshes.new('b'); me.from_pydata(P.tolist(),[],F); ob=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(ob)
ar=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',ar); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for n,h,t,p in B:
    e=ar.edit_bones.new(n); e.head=Vector(J[h]); e.tail=Vector(J[t]); 
    if p: e.parent=ar.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
names=[b[0] for b in B]; W=np.zeros((len(P),len(names))); gi={g.index:names.index(g.name) for g in ob.vertex_groups}
for v in me.vertices:
    for g in v.groups: W[v.index,gi[g.group]]=g.weight
print('unweighted',(W.sum(1)<1e-4).sum()); W/=np.maximum(W.sum(1,keepdims=True),1e-9)
np.savez(S+'/work/rig0.npz',W=W,names=np.array(names),heads=np.array([J[b[1]] for b in B]),tails=np.array([J[b[2]] for b in B]),par=np.array([names.index(b[3]) if b[3] else -1 for b in B])); print(names)
