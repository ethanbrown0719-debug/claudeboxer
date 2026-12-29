import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *; import mh,igl,json,time; from skinlib import frame; from scipy.sparse.linalg import splu; from scipy.spatial import cKDTree
t0=time.time(); V,VT,F,FT,G=mh.loadobj(); n=len(V); T=mh.target
M=mh.conv(V+(T('macrodetails/caucasian-male-young')+T('macrodetails/african-male-young')+T('macrodetails/asian-male-young'))/3+T('macrodetails/universal-male-young-averagemuscle-averageweight'))
jv={}
for f,g in zip(F,G):
    if g.startswith('joint-'): jv.setdefault(g[6:],set()).update(f)
JM=lambda k,A=M:A[list(jv[k])].mean(0)
r=np.load(S+'/work/rig0.npz'); H={k:h for k,h in zip(r['names'],r['heads'])}; TL={k:h for k,h in zip(r['names'],r['tails'])}
wj=json.load(open(mh.R+'/rigs/standard/weights.default.json'))['weights']
def grp(b):
    s=b[-1] if b.endswith(('.L','.R')) else ''; k=b.split('.')[0]
    if k.startswith('upperarm'):return 'uparm'+s
    if k.startswith('lowerarm'):return 'fore'+s
    if k.startswith(('wrist','metacarpal','finger')):return 'hand'+s
    if k.startswith('upperleg'):return 'thigh'+s
    if k.startswith('lowerleg'):return 'calf'+s
    if k.startswith(('foot','toe')):return 'foot'+s
    if k.startswith(('neck','head','jaw')) or any(x in k for x in('oris','tongue','levator','oculi','orbic','risor','tempor','special','eye')):return 'head'
    return 'torso'
gs=['torso','head']+[a+s for s in 'LR' for a in('uparm','fore','hand','thigh','calf','foot')]; W=np.zeros((n,len(gs)))
for b,l in wj.items():
    for v,w in l: W[v,gs.index(grp(b))]+=w
body=np.unique(np.concatenate([f for f,g in zip(F,G) if g=='body'])); W[W.sum(1)<1e-6,0]=1; W/=W.sum(1,keepdims=True)
# joint pairs
P={'shoulder':'uparm','elbow':'fore','hand':'hand','upper-leg':'thigh','knee':'calf','ankle':'foot'}
A=np.zeros((len(gs),3,3)); b_=np.zeros((len(gs),3))
hipM=(JM('l-upper-leg')+JM('r-upper-leg'))/2;hipB=(H['thighL']+H['thighR'])/2; shM=(JM('l-shoulder')+JM('r-shoulder'))/2;shB=(H['uparmL']+H['uparmR'])/2
sz=(shB-hipB)[2]/(shM-hipM)[2]; sx=(H['uparmL'][0]/JM('l-shoulder')[0]+H['thighL'][0]/JM('l-upper-leg')[0])/2; A[0]=np.diag([sx,1.0,sz]); b_[0]=(hipB+shB)/2-A[0]@((hipM+shM)/2); print('torso scale',sx,sz)
z=np.load(S+'/work/reglm.npz'); A[1]=np.eye(3)*1.02; b_[1]=(z['Lb']-z['Lm']*1.02).mean(0)
def seg(i,a0,a1,h0,b0,b1,g0):
    s=np.linalg.norm(b1-b0)/np.linalg.norm(a1-a0); R=frame(b1-b0,g0)@frame(a1-a0,h0).T; ax=(a1-a0)/np.linalg.norm(a1-a0); Sx=np.eye(3)*1.0+(s-1)*np.outer(ax,ax); A[i]=R@Sx; b_[i]=b0-A[i]@a0
for s,l in(('L','l-'),('R','r-')):
    g=1 if s=='L' else -1; ex=np.array([g*1.,0,0]); fw=np.array([0,-1.,0])
    seg(gs.index('uparm'+s),JM(l+'shoulder'),JM(l+'elbow'),fw,H['uparm'+s],H['fore'+s],fw); seg(gs.index('fore'+s),JM(l+'elbow'),JM(l+'hand'),fw,H['fore'+s],H['hand'+s],fw); i=gs.index('hand'+s); A[i]=A[gs.index('fore'+s)]; b_[i]=H['hand'+s]-A[i]@JM(l+'hand')
    seg(gs.index('thigh'+s),JM(l+'upper-leg'),JM(l+'knee'),fw,H['thigh'+s],H['calf'+s],fw); seg(gs.index('calf'+s),JM(l+'knee'),JM(l+'ankle'),fw,H['calf'+s],H['foot'+s],fw); i=gs.index('foot'+s); c,q=np.cos(-g*.0),np.sin(-g*.0); A[i]=np.eye(3); b_[i]=H['foot'+s]-JM(l+'ankle')
LM=np.einsum('vg,gij->vij',W,A); X=np.einsum('vij,vj->vi',LM,M)+W@b_
d=np.load(S+'/work/body.npz'); P1=d['p1'].astype(float); fs1=np.repeat(d['faceset'],np.where(d['lt0']==4,4,3)); q1=d['li1'].reshape(-1,4); tq=q1[~np.isin(fs1,[2,3,7,8])]; TT=np.concatenate([tq[:,[0,1,2]],tq[:,[0,2,3]]]); TN=np.cross(P1[TT[:,1]]-P1[TT[:,0]],P1[TT[:,2]]-P1[TT[:,0]]); TN/=np.maximum(np.linalg.norm(TN,axis=1,keepdims=True),1e-15)
fb=[f for f,g in zip(F,G) if g=='body']; tr=np.array([[f[0],f[k],f[k+1]] for f in fb for k in range(1,len(f)-1)]); u,inv=np.unique(tr,return_inverse=True); t=inv.reshape(tr.shape); Y=X[u].copy(); np.savez(S+'/work/rb0.npz',Y=Y,t=t)
m=len(u); e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0); Ad=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(m,m)).tocsr(); Lp=sp.diags(np.asarray(Ad.sum(1)).ravel())-Ad; LL=(Lp.T@Lp).tocsc()
for it,(st,ang,mx) in enumerate([(200,.4,.06)]*5+[(60,.5,.05)]*5+[(12,.55,.035)]*6+[(2,.6,.025)]*6+[(.4,.65,.015)]*6):
    N=rz.vnormals(Y,t); D2,I,C=igl.point_mesh_squared_distance(Y,P1,TT.astype(np.int64))[:3]; ds=np.sqrt(D2); ok=((N*TN[I]).sum(1)>ang)&(ds<mx); w=ok*1.; off=np.where(ok[:,None],C-Y,0); lu=splu((sp.diags(w)+st*LL+sp.eye(m)*1e-6).tocsc()); Y=Y+np.stack([lu.solve(w*off[:,k]) for k in range(3)],1)
    if it%7==0 or it==27: print(it,'ok',ok.mean().round(3),'med mm',(np.median(ds[ok])*1000).round(2),'p95',(np.percentile(ds[ok],95)*1000).round(1))
# correspondence for all L1 verts
Tq=np.concatenate([q1[:,[0,1,2]],q1[:,[0,2,3]]]); vn=rz.vnormals(P1,Tq); Yn=np.cross(Y[t[:,1]]-Y[t[:,0]],Y[t[:,2]]-Y[t[:,0]]); Yn/=np.maximum(np.linalg.norm(Yn,axis=1,keepdims=True),1e-12); ce=np.array([(1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)]); pts=np.concatenate([np.einsum('k,nkc->nc',c,Y[t]) for c in ce]); lam=.02
_,j=cKDTree(np.c_[pts,np.tile(Yn,(4,1))*lam]).query(np.c_[P1,vn*lam]); ti=np.tile(np.arange(len(t)),4)[j]; a,b,c=[Y[t[ti,k]] for k in range(3)]; B=igl.barycentric_coordinates(P1-Yn[ti]*((P1-a)*Yn[ti]).sum(1,keepdims=True),a,b,c); B=np.clip(B,0,1); B/=B.sum(1,keepdims=True); er=np.linalg.norm(np.einsum('nk,nkc->nc',B,Y[t[ti]])-P1,axis=1); print('corr err mm',(np.percentile(er,[50,90,99])*1000).round(2))
np.savez(S+'/work/corrbody.npz',vi=u[t[ti]],B=B,LM=LM,Y=Y,t=t,u=u,ti=ti); json.dump({k:sorted(int(x) for x in v) for k,v in jv.items()},open(S+'/work/mhjoints.json','w')); print(round(time.time()-t0,1))
