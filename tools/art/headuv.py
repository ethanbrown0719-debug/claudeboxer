# ARAP/symmetric-Dirichlet relaxation of the head island with symmetry + face-weighted density
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; S=where.WORK; import rz
import scipy.sparse as sp; from scipy.sparse.linalg import splu
d=np.load(S+'/work/hbm.npz'); z=np.load(S+'/work/uvraw.npz'); uv=z['uv'].copy(); ch=z['chart']; P=d['p0'].astype(float); lt=d['lt0'];li=d['li0']
tv,tl,tf=rz.quads2tris(lt,li)
def relax(c,it=40,dens=None):
    m=ch[tf]==c; T=tl[m]; V=tv[m]
    # weld loops sharing vertex+uv
    L=np.unique(T); key=np.c_[li[L],np.round(uv[L]*1e5)].astype(np.int64); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel(); n=inv.max()+1; mp=np.full(len(uv),-1); mp[L]=inv; Q=mp[T]; U=np.zeros((n,2)); U[inv]=uv[L]
    a,b,c3=[P[V[:,k]] for k in range(3)]; e1=b-a;l1=np.linalg.norm(e1,axis=1);x=e1/l1[:,None];nn=np.cross(e1,c3-a);A2=np.linalg.norm(nn,axis=1);y=np.cross(nn/A2[:,None],x)
    s=np.ones(len(T)) if dens is None else dens((a+b+c3)/3)
    X=np.stack([np.zeros((len(T),2)),np.stack([l1,0*l1],1),np.stack([((c3-a)*x).sum(1),((c3-a)*y).sum(1)],1)],1)*s[:,None,None]
    area=lambda U:(U[Q[:,1],0]-U[Q[:,0],0])*(U[Q[:,2],1]-U[Q[:,0],1])-(U[Q[:,1],1]-U[Q[:,0],1])*(U[Q[:,2],0]-U[Q[:,0],0])
    if area(U).sum()<0: U[:,0]*=-1
    U*=np.sqrt((A2*s*s).sum()/np.abs(area(U)).sum()); 
    # cot weights
    rows=[];cols=[];vals=[];W=np.zeros((len(T),3))
    for k in range(3):
        i,j,o=(k+1)%3,(k+2)%3,k; u=X[:,i]-X[:,o];v=X[:,j]-X[:,o]; cot=(u*v).sum(1)/np.maximum(np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0]),1e-12); W[:,k]=np.clip(cot,.02,8)/2
    Lp=sp.lil_matrix((n,n)); I=[];J=[];VV=[]
    for k in range(3):
        i,j=Q[:,(k+1)%3],Q[:,(k+2)%3]; w=W[:,k]; I+=[i,j,i,j];J+=[i,j,j,i];VV+=[w,w,-w,-w]
    Lp=sp.csc_matrix((np.concatenate(VV),(np.concatenate(I),np.concatenate(J))),shape=(n,n)); lu=splu(Lp+sp.eye(n,format='csc')*1e-8)
    for _ in range(it):
        Sg=np.zeros((len(T),2,2))
        for k in range(3):
            i,j=(k+1)%3,(k+2)%3; Sg+=W[:,k][:,None,None]*np.einsum('ni,nj->nij',U[Q[:,i]]-U[Q[:,j]],X[:,i]-X[:,j])
        u,sv,vt=np.linalg.svd(Sg); dt=np.linalg.det(u@vt); u[:,:,1]*=dt[:,None]; Rm=u@vt; B=np.zeros((n,2))
        for k in range(3):
            i,j=(k+1)%3,(k+2)%3; g=W[:,k][:,None]*np.einsum('nij,nj->ni',Rm,X[:,i]-X[:,j]); 
            for q in(0,1): B[:,q]+=np.bincount(Q[:,i],g[:,q],n)-np.bincount(Q[:,j],g[:,q],n)
        U=lu.solve(B); U-=U.mean(0)
    ar=area(U)/ (A2*s*s); print('chart',c,'flips',(area(U)<0).sum(),'area ratio pct',np.percentile(ar,[1,25,50,75,99]).round(2))
    uv[L]=U[inv]; return L
def hd(c):   # face front gets ~1.9x linear density, scalp back less
    f=np.exp(-(((c[:,0])/.075)**2+((c[:,2]-1.545)/.085)**2))*np.clip((-c[:,1]-.03)/.07,0,1); return .8+1.05*f
for c in range(11):
    L=relax(c,60,hd if c==0 else None)
np.savez(S+'/work/uvrel.npz',uv=uv,chart=ch)
# preview head
from PIL import Image,ImageDraw
W=1000;im=Image.new('RGB',(W,W),(20,22,28));dr=ImageDraw.Draw(im);st=np.r_[0,np.cumsum(lt)];m=np.where(ch==0)[0];q=np.concatenate([uv[st[f]:st[f+1]] for f in m]);lo=q.min(0);sc=(W-10)/np.ptp(q,0).max();print('head size',np.ptp(q,0))
for f in m: dr.polygon([((a-lo[0])*sc+5,W-5-(b-lo[1])*sc) for a,b in uv[st[f]:st[f+1]]],outline=(240,140,110))
im.save(S+'/work/uvh.png')
