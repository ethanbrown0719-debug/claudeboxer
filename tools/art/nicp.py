import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; S=where.WORK; import mh,rz,igl,scipy.sparse as sp,time; from scipy.sparse.linalg import splu; from scipy.interpolate import RBFInterpolator
z=np.load(S+'/work/reglm.npz'); d=np.load(S+'/work/body.npz'); P=d['p1'].astype(float); M=z['M'];tr=z['tr'];Lm=list(z['Lm']);Lb=list(z['Lb']);ht=z['ht']
T=mh.target; conv=mh.conv
# lid + lip mids
fs1=np.repeat(d['faceset'],np.where(d['lt0']==4,4,3))
for sgn,ev,s in((1,z['lEye'],'l'),(-1,z['rEye'],'r')):
    q=P[ev];cx=q[:,0].mean(); D=conv(T(f'eyes/{s}-eye-height2-incr')); mag=np.linalg.norm(D,axis=1); mx=(Lm[0 if sgn>0 else 2][0]+Lm[1 if sgn>0 else 3][0])/2
    for up in(1,-1):
        w=np.where((mag>.6*mag[np.sign(D[:,2])==up].max())&(np.sign(D[:,2])==up)&(np.abs(M[:,0]-mx)<.0035))[0]; a=M[w][np.argmin(M[w][:,2]*up)]; m=np.abs(q[:,0]-cx)<.0035; b=q[m][np.argmax(q[m][:,2]*up)]; Lm.append(a);Lb.append(b); print(s,up,a.round(4),b.round(4))
Lm=np.array(Lm);Lb=np.array(Lb)
keep=np.where(M[:,2]>.585)[0]; k=np.isin(tr,keep).all(1); t=tr[k]; u,inv=np.unique(t,return_inverse=True); t=inv.reshape(t.shape); X=M[u]
W=RBFInterpolator(Lm,Lb,kernel='thin_plate_spline',smoothing=1e-7)(X); print('verts',len(X),'post-RBF')
hvt=ht; TN=np.cross(P[hvt[:,1]]-P[hvt[:,0]],P[hvt[:,2]]-P[hvt[:,0]]); TN/=np.linalg.norm(TN,axis=1,keepdims=True)
e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0); n=len(X); A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr(); Lp=sp.diags(np.asarray(A.sum(1)).ravel())-A; LL=(Lp.T@Lp).tocsc()
Y=W.copy()
for it,(st,ang) in enumerate([(30,.5)]*4+[(8,.6)]*5+[(2,.65)]*6+[(.5,.7)]*8+[(.15,.7)]*8):
    N=rz.vnormals(Y,t); D2,I,C=igl.point_mesh_squared_distance(Y,P,hvt.astype(np.int64))[:3]; dist=np.sqrt(D2); ok=((N*TN[I]).sum(1)>ang)&(dist<(.014 if it<9 else .008)); w=ok.astype(float)
    off=np.zeros_like(Y); off[ok]=C[ok]-Y[ok]; A_=sp.diags(w)+st*LL+sp.eye(n)*1e-6; lu=splu(A_.tocsc()); Y=Y+np.stack([lu.solve(w*off[:,k]) for k in range(3)],1)
    if it%6==0 or it==30: print(it,'ok',ok.mean().round(3),'med mm',(np.median(dist[ok])*1000).round(3),'p95',(np.percentile(dist[ok],95)*1000).round(2))
np.savez(S+'/work/reg.npz',Y=Y,t=t,u=u,X=X)
# correspondence : each of my L1 head verts (incl eye/mouth interior) -> registered MH triangle
hall=np.unique(d['li1'].reshape(-1,4)[np.isin(fs1,[17,22,4,5,2,3,7,8])]); vn=rz.vnormals(P,np.concatenate([d['li1'].reshape(-1,4)[:,[0,1,2]],d['li1'].reshape(-1,4)[:,[0,2,3]]])); Yn=np.cross(Y[t[:,1]]-Y[t[:,0]],Y[t[:,2]]-Y[t[:,0]]); Yn/=np.maximum(np.linalg.norm(Yn,axis=1,keepdims=True),1e-12)
# normal-aware nearest: search in 6D (pos + lambda*normal)
from scipy.spatial import cKDTree
g=np.random.default_rng(0); ce=[(1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)]; pts=np.concatenate([Y[t]@np.eye(3) if 0 else np.einsum('k,nkc->nc',np.array(c),Y[t]) for c in ce]); pn=np.tile(Yn,(4,1)); pi=np.tile(np.arange(len(t)),4); lam=.006
_,j=cKDTree(np.c_[pts,pn*lam]).query(np.c_[P[hall],vn[hall]*lam]); ti=pi[j]
a,b,c=[Y[t[ti,k]] for k in range(3)]; v0,v1,v2=b-a,c-a,P[hall]-a; d00=(v0*v0).sum(1);d01=(v0*v1).sum(1);d11=(v1*v1).sum(1);d20=(v2*v0).sum(1);d21=(v2*v1).sum(1);dn=d00*d11-d01*d01+1e-18; v=(d11*d20-d01*d21)/dn;w=(d00*d21-d01*d20)/dn; B=np.stack([1-v-w,v,w],1); B=np.clip(B,0,1);B/=B.sum(1,keepdims=True)
rec=np.einsum('nk,nkc->nc',B,Y[t[ti]]); er=np.linalg.norm(rec-P[hall],axis=1); print('corr err mm med/p95/max',(np.percentile(er,[50,95,100])*1000).round(2))
np.savez(S+'/work/corr.npz',hall=hall,vi=u[t[ti]],B=B)
