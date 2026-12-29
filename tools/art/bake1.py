import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *; import mh,igl,time,glob; from PIL import Image; from scipy.spatial import cKDTree
part=sys.argv[1]; a=0 if part=='head' else 1; R=2048; t0=time.time()
d=np.load(S+'/work/body.npz'); g=np.load(S+'/work/geo.npz'); P3=np.load(S+'/work/sculpt_b.npz')['P'].astype(np.float64); li=d['li3'].reshape(-1,4); T3all=np.concatenate([li[:,[0,1,2]],li[:,[0,2,3]]]); N3=rz.vnormals(P3,T3all); _,_,f3=base_ids(d['lt0'])
m=d['atlas'][f3]==a; L=np.where(m)[0][:,None]*4+np.arange(4); uv=d['uv3']; ul=uv[L.ravel()]; k=len(L); tl=np.arange(4*k).reshape(-1,4); T=np.concatenate([tl[:,[0,1,2]],tl[:,[0,2,3]]]); vi=li[m].ravel()
px=np.c_[ul[:,0]*R,(1-ul[:,1])*R,np.zeros(len(ul))]; id,b,_=rz.raster(px,T,R,R); mk=id>=0
def I(x): return rz.interp(x[vi].astype(np.float32),T,id,b)
pos=I(P3); nh=I(N3); base0=I(d['p3']); z=np.load(S+'/work/ao2.npz'); tr2=cKDTree(P3[z['m2']]); 
q=tr2.query(P3,k=3); w=1/np.maximum(q[0],1e-5); w/=w.sum(1,keepdims=True); up=lambda x:(x[q[1]]*w).sum(1); ao=I(up(z['ao'])[:,None])[...,0]; aol=I(up(z['aol'])[:,None])[...,0]; th=I(up(z['th'])[:,None])[...,0]
W=smoother(adj(d['li3'],len(P3))); Ps=smooth(W,P3,10); cav=((P3-Ps)*N3).sum(1); Pm=smooth(W,Ps,90); cav2=((Ps-Pm)*N3).sum(1); cavt=I(np.stack([cav,cav2],1)); print('raster',round(time.time()-t0,1),mk.mean().round(3))
# low tangent frame
Q=g[part+'_q']; T1=np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]); U=g[part+'_uv']; id1,b1,_=rz.raster(np.c_[U[:,0]*R,(1-U[:,1])*R,np.zeros(len(U))],T1,R,R); nl=rz.interp(g[part+'_n'],T1,id1,b1); tg=rz.interp(g[part+'_t'],T1,id1,b1)
nm=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9); nl=nm(nl);tg=nm(tg);nh=nm(nh); bt=np.cross(nl,tg)
ts=np.stack([(nh*tg).sum(-1),(nh*bt).sum(-1),(nh*nl).sum(-1)],-1); ok=mk&(id1>=0); ts[~ok]=[0,0,1]; print('nz min',ts[ok][:,2].min(),'pct',np.percentile(ts[ok][:,2],[.1,1,5]).round(3))
np.savez(S+f'/work/bk_{part}.npz',mask=ok,ts=ts.astype(np.float32),pos=pos.astype(np.float32),base=base0.astype(np.float32),nh=nh.astype(np.float32),ao=ao,aol=aol,th=th,cav=cavt.astype(np.float32),tg=tg.astype(np.float32),bt=bt.astype(np.float32)); print('geom maps',round(time.time()-t0,1))
