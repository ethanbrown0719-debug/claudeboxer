# build split (vertex,uv) game meshes for head and body at L1 and L0, with normals+tangents
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *
d=np.load(S+'/work/body.npz'); P3=np.load(S+'/work/sculpt_b.npz')['P'].astype(np.float64); m1=np.load(S+'/work/l1to3.npy'); P1=P3[m1]; q1=d['li1'].reshape(-1,4); T1=np.concatenate([q1[:,[0,1,2]],q1[:,[0,2,3]]]); N1=rz.vnormals(P1,T1); f1,l1,_=base_ids(d['lt0']); ch1=d['chart'][f1]; uv=d['uv1'].astype(np.float64)
out={}
for nm,cs in(('head',range(0,6)),('body',range(6,11)),('ext',[11])):
    m=np.isin(ch1,list(cs)); L=(np.where(m)[0][:,None]*4+np.arange(4)); vi=q1[m]; key=np.stack([vi.ravel().astype(np.int64),*np.round(uv[L.ravel()]*1e6).astype(np.int64).T, np.repeat(ch1[m],4)],1); u,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); Q=inv.reshape(-1,4); v=u[:,0]; U=uv[L.ravel()][fi]; T=np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]); X=P1[v]
    e1,e2=X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]; d1,d2=U[T[:,1]]-U[T[:,0]],U[T[:,2]]-U[T[:,0]]; r=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]; sg=np.where(np.abs(r)<1e-14,1e-14,r); tg=(e1*d2[:,1:2]-e2*d1[:,1:2])/sg[:,None]; tg/=np.maximum(np.linalg.norm(tg,axis=1,keepdims=True),1e-12); ar=np.linalg.norm(np.cross(e1,e2),axis=1); TT=np.zeros_like(X)
    for k in range(3):
        for c in range(3): TT[:,c]+=np.bincount(T[:,k],tg[:,c]*ar,len(X))
    N=N1[v]; TT-=N*(TT*N).sum(1,keepdims=True); TT/=np.maximum(np.linalg.norm(TT,axis=1,keepdims=True),1e-12)
    out[nm+'_v']=v;out[nm+'_uv']=U;out[nm+'_q']=Q;out[nm+'_n']=N;out[nm+'_t']=TT;out[nm+'_p']=X;out[nm+'_ch']=u[:,3]; out[nm+'_bf']=f1[m]; print(nm,'verts',len(v),'quads',len(Q),'uv sign',np.sign(r).mean().round(3))
np.savez(S+'/work/geo.npz',**out)
