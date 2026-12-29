import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,time,numpy as np; S=where.WORK; from sculptlib import *
t0=time.time(); d=np.load(S+'/work/body.npz'); P=d['p3'].astype(np.float32); li=d['li3']; n=len(P); fs=d['faceset']; _,_,f3=base_ids(d['lt0'])
A=adj(li,n);W=smoother(A); t=li.reshape(-1,4); T=np.concatenate([t[:,[0,1,2]],t[:,[0,2,3]]])
def region(g):
    m=np.zeros(n,np.float32); q=np.isin(fs[f3],g); m[np.unique(t[q])]=1; return m
head=region([17,22,4,5,2,3,7,8]); keep=[1,2,3,4,5,7,8,17,22,18,19,21,12,24,15,20,11,23,16]; hf=region([g for g in np.unique(fs) if g not in keep])
neck=np.clip((1.47-P[:,2])/.06,0,1)*head   # lower neck part of head set
hm=smooth(W,np.clip(head-neck,0,1),60); hfm=smooth(W,hf,60)
Ps=smooth(W,P,14); Pm=smooth(W,Ps,150); Pl=smooth(W,Pm,520); print('smoothed',round(time.time()-t0,1))
N=rz.vnormals(Pm.astype(float),T).astype(np.float32); N0=rz.vnormals(P.astype(float),T).astype(np.float32)
fine=((P-Ps)*N).sum(1); mid=((Ps-Pm)*N).sum(1); lar=((Pm-Pl)*N).sum(1)
print('rms mm fine/mid/large',[round(float(np.sqrt((x*x).mean())*1000),3) for x in(fine,mid,lar)])
body=np.clip(1-hm-hfm,0,1)
kf,km,kl=[float(x) for x in sys.argv[1:4]]
Q=P+N*(body*(kf*fine+km*mid+kl*np.clip(lar,-.006,.006)))[:,None]
np.savez(S+'/work/sculpt_'+sys.argv[4]+'.npz',P=Q,body=body,hm=hm,hfm=hfm); print('done',round(time.time()-t0,1))
