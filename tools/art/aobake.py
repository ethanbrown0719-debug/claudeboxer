import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *; import time; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from scipy.spatial import cKDTree
t0=time.time(); d=np.load(S+'/work/body.npz'); P3=np.load(S+'/work/sculpt_b.npz')['P'].astype(np.float64); m2=cKDTree(d['p3']).query(d['p2'])[1]; P=P3[m2]; q=d['li2'].reshape(-1,4); T=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]).astype(np.int32); N=rz.vnormals(P,T)
sc=rs.EmbreeScene(); TriangleMesh(sc,P.astype(np.float32),T); n=len(P); rng=np.random.default_rng(0)
def cast(dirs,org,far): 
    r=sc.run(org.astype(np.float32),dirs.astype(np.float32),query='DISTANCE',dists=np.full(len(org),far,np.float32)); return r
t_=np.cross(N,[0.3,.5,.81]);t_/=np.linalg.norm(t_,axis=1,keepdims=True);b_=np.cross(N,t_)
K=72; ao=np.zeros(n);aol=np.zeros(n)
for k in range(K):
    u1=(k+.5)/K;ph=k*2.399963+rng.random(n)*.9; r=np.sqrt(u1); D=t_*(r*np.cos(ph))[:,None]+b_*(r*np.sin(ph))[:,None]+N*np.sqrt(1-u1)
    h=cast(D,P+N*.0006,.30); ao+=np.clip(h/.05,0,1)**.7; aol+=np.clip(h/.28,0,1)**.6
ao/=K;aol/=K; print('ao',time.time()-t0)
th=np.zeros(n);K2=24
for k in range(K2):
    u1=(k+.5)/K2*.75;ph=k*2.399963; r=np.sqrt(u1); D=-(t_*(r*np.cos(ph))+b_*(r*np.sin(ph))+N*np.sqrt(1-u1)); th+=np.clip(cast(D,P-N*.0008,.08),0,.08)
th/=K2; np.savez(S+'/work/ao2.npz',ao=ao.astype(np.float32),aol=aol.astype(np.float32),th=th.astype(np.float32),m2=m2); print('done',round(time.time()-t0,1),'thick mm pct',(np.percentile(th,[1,10,50,90])*1000).round(1))
