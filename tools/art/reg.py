import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; S=where.WORK; import mh,rz,igl,scipy.sparse as sp; from scipy.sparse.linalg import splu; from scipy.spatial import cKDTree; from scipy.interpolate import RBFInterpolator
V,VT,F,FT,G=mh.loadobj(); n=len(V); body=[i for i,g in enumerate(G) if g=='body']; ji=lambda j:np.unique(np.concatenate([F[i] for i,g in enumerate(G) if g=='joint-'+j]))
T=lambda x:mh.target(x)
M=V+(T('macrodetails/caucasian-male-young')+T('macrodetails/african-male-young')+T('macrodetails/asian-male-young'))/3+T('macrodetails/universal-male-young-averagemuscle-averageweight')
M=mh.conv(M); fb=[F[i] for i in body]; tr=np.array([[q[0],q[1],q[2]] for q in fb]+[[q[0],q[2],q[3]] for q in fb if len(q)==4]); 
bl=np.unique(tr); print('MH body verts',len(bl),'z range',M[bl].min(0).round(2),M[bl].max(0).round(2),'eye',M[ji('l-eye')].mean(0).round(3))
# --- landmarks on MH
def ext(t,side=0,k=0):
    D=np.linalg.norm(mh.conv(T(t)),axis=1); D[np.setdiff1d(np.arange(n),bl)]=0
    if side: D=D*(M[:,0]*side>0)
    return M[np.argmax(D)]
eL,eR=M[ji('l-eye')].mean(0),M[ji('r-eye')].mean(0)
d=np.load(S+'/work/body.npz'); P=d['p1'].astype(float); fs=d['faceset']; n1=np.where(d['lt0']==4,4,3); fs1=np.repeat(fs,n1); q1=d['li1'].reshape(-1,4)
HS=[17,22,4,5]; hq=q1[np.isin(fs1,HS)]; ht=np.concatenate([hq[:,[0,1,2]],hq[:,[0,2,3]]]); hv=np.unique(ht)
eye=lambda g:np.intersect1d(np.unique(q1[fs1==g]),hv)
lEye,rEye=eye(2),eye(3); mouth=np.intersect1d(np.unique(q1[np.isin(fs1,[7,8])]),hv); L=[];Lm=[]
def add(a,b,nm): L.append(a);Lm.append(b)
# eyelid loops: 4 points each. MH lid loop: use boundary between body and eye cavity -> nearest to eye corners
for sgn,ev,s in((1,lEye,'l'),(-1,rEye,'r')):
    q=P[ev]; inn=q[np.argmin(q[:,0]*sgn)];out=q[np.argmax(q[:,0]*sgn)]; cx=(inn[0]+out[0])/2; m=np.abs(q[:,0]-cx)<.004; up=q[m][np.argmax(q[m][:,2])];lo=q[m][np.argmin(q[m][:,2])]
    a,b=ext(f'eyes/{s}-eye-corner1-up'),ext(f'eyes/{s}-eye-corner2-up'); 
    if a[0]*sgn>b[0]*sgn:a,b=b,a
    add(a,inn,'in');add(b,out,'out')
    D1=np.linalg.norm(mh.conv(T(f'eyes/{s}-eye-height2-incr')),axis=1); w=np.where(D1>.35*D1.max())[0]; zc=(a[2]+b[2])/2; u=w[M[w][:,2]>zc];l=w[M[w][:,2]<zc]; print(s,'lid cand',len(u),len(l))
mc=P[mouth]; cL=mc[np.argmax(mc[:,0])];cR=mc[np.argmin(mc[:,0])]; add(ext('mouth/mouth-angles-up',1),cL,'mL');add(ext('mouth/mouth-angles-up',-1),cR,'mR')
c=np.abs(P[:,0])<1.2e-3; ch=np.array([v for v in hv if c[v]]); q=P[ch]; f=q[:,1]<-.05
nose=q[np.argmin(q[:,1])]; chin=q[(q[:,2]<1.468)&(q[:,2]>1.44)&f]; chin=chin[np.argmin(chin[:,1])]
cm=np.array([v for v in bl if abs(M[v,0])<.0015]); mq=M[cm]; mf=mq[:,1]<eL[1]; mnose=mq[np.argmin(mq[:,1]+(np.abs(mq[:,2]-eL[2]+.035)>.03)*9)]
mchin=ext('chin/chin-prominent-incr'); add(mnose,nose,'nose'); add(mchin,chin,'chin')
top=q[np.argmax(q[:,2])]; mtop=mq[np.argmax(mq[:,2])]; add(mtop,top,'top'); bk=q[(q[:,2]>1.55)&(q[:,1]>0)];bk=bk[np.argmax(bk[:,1])]; zr=(bk[2]-1.4)/(top[2]-1.4)
mb=mq[(mq[:,1]>0)&(mq[:,2]>eL[2]-.02)];mb=mb[np.argmax(mb[:,1])]; add(mb,bk,'back')
for sgn,g,s in((1,4,'l'),(-1,5,'r')):
    e=P[np.unique(q1[fs1==g])]; D=np.linalg.norm(mh.conv(T(f'ears/{s}-ear-scale-vert-incr')),axis=1); w=np.where(D>.2*D.max())[0]; w=np.intersect1d(w,bl); m=M[w]
    add(m[np.argmax(m[:,2])],e[np.argmax(e[:,2])],'eartop');add(m[np.argmin(m[:,2])],e[np.argmin(e[:,2])],'earlobe');add(m[np.argmax(m[:,1])],e[np.argmax(e[:,1])],'earback')
Lm_=np.array(L);Lb=np.array(Lm); 
for a,b in zip(Lm_,Lb): print(a.round(3),b.round(3))
np.savez(S+'/work/reglm.npz',M=M,tr=tr,Lm=Lm_,Lb=Lb,eL=eL,eR=eR,hv=hv,ht=ht,mouth=mouth,lEye=lEye,rEye=rEye)
