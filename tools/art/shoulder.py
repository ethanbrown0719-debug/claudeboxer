# split the upper-arm bone into swing (shoulder girdle side) + twist (arm side), tighten armpit influence, recompute rotation centres -> work/rig2.npz
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import xfer; from xfer import *; _W=xfer._W; from skinlib import *
from scipy.spatial import cKDTree
r=np.load(S+'/work/rig1.npz'); r0=np.load(S+'/work/rig0.npz'); names=[str(x) for x in r0['names']]; ix={n:i for i,n in enumerate(names)}; H=r0['heads']; W=r['W'].copy(); m1=np.load(S+'/work/l1to3.npy'); B1=np.load(S+'/work/sculpt_b.npz')['P'][m1].astype(float)
P0=d['p0'].astype(float); t0,_,_=rz.quads2tris(d['lt0'],d['li0'])
q=q1; fn=np.cross(P1[q[:,2]]-P1[q[:,0]],P1[q[:,3]]-P1[q[:,1]]); N=np.zeros_like(P1); [np.add.at(N,q[:,k],fn) for k in range(4)]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); N=smooth(_W,N,6); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); W2=np.concatenate([W,np.zeros((len(W),2))],1)
for s_,g,ni in(('L',1,22),('R',-1,23)):
    a,e=H[ix['uparm'+s_]],H[ix['fore'+s_]]; u=(e-a); L=np.linalg.norm(u); u/=L; q_=P1-a; t=q_@u/L; rd=q_-np.outer(t*L,u); dd=np.linalg.norm(rd,axis=1); rn=rd/np.maximum(dd,1e-9)[:,None]
    T=ss(.25,-.35,np.einsum('ij,ij->i',N,rn))*ss(-.02,.22,t)*ss(.035,.06,dd); T=np.maximum(T,ss(.10,.16,dd)*ss(.0,.3,t)); T=np.where(P1[:,0]*g<.02,1,T); T=smooth(_W,T.astype(float),6)
    w=W[:,ix['uparm'+s_]]; low=ss(-.05,.35,t); keep=1-T*(.20+.62*low); wn=w*keep; wn=smooth(_W,wn,5); wn=np.minimum(wn,w)
    oth=[i for i in range(len(names)) if names[i] not in('uparm'+s_,)]; res=w-wn; tb=[ix['chest'],ix['spine2'],ix['clav'+s_]]; base=W2[:,tb]+np.array([.02,.02,.004]); base[:,1]*=1+3*low; W2[:,tb]+=res[:,None]*base/base.sum(1,keepdims=True)
    k=ss(.12,.82,t)*(1-T); k=smooth(_W,k,4); W2[:,ix['uparm'+s_]]=wn*k; W2[:,ni]=wn*(1-k)
W2/=W2.sum(1,keepdims=True); o=np.sort(W2,1)[:,::-1]; W2=np.clip(W2-o[:,4:5],0,None); W2/=W2.sum(1,keepdims=True)
WV=W2[cKDTree(P1).query(P0)[1]]; CR,ok=cor(B1,t0,W2,PT=P0,WV=WV); mk=r['mk']*ok; mk=smooth(_W,mk,4); np.savez(S+'/work/rig2.npz',W=W2,CR=CR,mk=mk); print('ok',ok.mean(),'max swing',W2[:,22].max(),W2[:,7].max())
from PIL import Image; col=np.stack([.15+.8*W2[:,22],.15+.8*W2[:,ix['uparmL']],.15+.6*W2[:,ix['clavL']]],1); Image.fromarray(shade(P1,[((1.6,-2.2,1.35),(.10,0,1.22),17),((1.8,1.9,1.35),(.10,0,1.22),17)],W=420,H=460,eyes=False,col=col)).save(S+'/work/wt.png')
