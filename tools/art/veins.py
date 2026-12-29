import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *; import time; from scipy.sparse.csgraph import dijkstra; from scipy.spatial import cKDTree
t0=time.time(); d=np.load(S+'/work/body.npz'); z=np.load(S+'/work/sculpt_a.npz'); P=z['P'].astype(np.float64); li=d['li3']; q=li.reshape(-1,4); T=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]); N=rz.vnormals(P,T); r=np.load(S+'/work/rig0.npz'); H={n:h for n,h in zip(r['names'],r['heads'])}
rng=np.random.default_rng(11); disp=np.zeros(len(P)); a=np.concatenate([q[:,0],q[:,1],q[:,2],q[:,3]]);b=np.concatenate([q[:,1],q[:,2],q[:,3],q[:,0]])
def limbpaths(sel,specs,pt):
    idx=np.where(sel)[0]; mp=np.full(len(P),-1); mp[idx]=np.arange(len(idx)); m=(mp[a]>=0)&(mp[b]>=0); ia,ib=mp[a[m]],mp[b[m]]
    # smooth random cost field -> wandering vessels
    f=np.zeros(len(idx)); X=P[idx]
    for fr,am in((38,1.),(85,.8),(190,.5)):
        k=rng.normal(size=(6,3))*fr; f+=am*np.sin(X@k.T+rng.random(6)*6.28).sum(1)/2.4
    w=np.linalg.norm(X[ia]-X[ib],axis=1)*np.exp(1.15*(f[ia]+f[ib])/2); G=sp.csr_matrix((w,(ia,ib)),shape=(len(idx),)*2); tr=cKDTree(X); out=[]
    for s,e,wd,h in specs:
        i,j=tr.query(pt(*s))[1],tr.query(pt(*e))[1]; D,pr=dijkstra(G,indices=i,return_predecessors=True,directed=False); p=[j]
        while p[-1]!=i and pr[p[-1]]>=0:p.append(pr[p[-1]])
        Y=X[p]; 
        for _ in range(90): Y[1:-1]=(Y[:-2]+2*Y[1:-1]+Y[2:])/4
        out.append((Y,wd,h))
    return out
def stamp(paths,sel):
    idx=np.where(sel)[0]
    for Y,wd,h in paths:
        L=np.linspace(0,1,len(Y)); D,k=cKDTree(Y).query(P[idx],distance_upper_bound=wd*4); ok=np.isfinite(D); kk=np.minimum(k,len(Y)-1); taper=np.clip(np.minimum(L[kk],1-L[kk])*7,0,1); mod=.72+.28*np.sin(L[kk]*37+h*9000); v=np.where(ok,h*np.exp(-(np.minimum(D,1)/wd)**2)*taper*mod,0); disp[idx]=np.maximum(disp[idx],v)
for g,s in((1,'L'),(-1,'R')):
    sh,el,wr=H['uparm'+s],H['fore'+s],H['hand'+s]; 
    def pt(t,ang,sh=sh,el=el,wr=wr,g=g):   # t:0 shoulder 1 elbow 2 wrist ; ang 0=front(-y) 90=outer
        c=sh+(el-sh)*t if t<1 else el+(wr-el)*(t-1); ax=(el-sh if t<1 else wr-el); ax=ax/np.linalg.norm(ax); fr=np.array([0,-1,0.]); fr-=ax*(fr@ax); fr/=np.linalg.norm(fr); ou=np.array([g,0,.5]); ou-=ax*(ou@ax)+fr*(ou@fr); ou/=np.linalg.norm(ou); an=np.radians(ang); return c+(fr*np.cos(an)+ou*np.sin(an))*.055
    sel=(P[:,0]*g>.13)&(P[:,2]>.86)&(P[:,2]<1.42)
    J=lambda x:x+rng.normal()*9
    specs=[((1.95,J(35)),(1.05,J(20)),.0021,.00085),((1.05,J(20)),(.12,J(28)),.0022,.00085),((1.9,J(-50)),(1.02,J(-22)),.0019,.0007),((1.55,J(-8)),(1.02,J(4)),.0017,.0006),((1.75,J(80)),(1.2,J(40)),.0016,.0006),((1.5,J(-75)),(1.1,J(-40)),.0015,.0005),((1.3,J(60)),(1.0,J(95)),.0014,.00045),((.75,J(-15)),(.35,J(10)),.0015,.0005),((.9,J(30)),(.4,J(70)),.0014,.00045),((1.85,J(5)),(1.4,J(25)),.0014,.00055),((1.8,J(-20)),(1.35,J(-45)),.0013,.0005)]
    stamp(limbpaths(sel,specs,pt),sel)
    # neck / shoulder : external jugular, clavicle branches
    nk=(P[:,0]*g>.012)&(P[:,2]>1.36)&(P[:,2]<1.50)&(P[:,1]<.03)
    pn=lambda x,y,zz:np.array([g*x,y,zz]); stamp(limbpaths(nk,[((.055,-.05,1.49),(.05,-.055,1.385),.0026,.00042),((.045,-.075,1.47),(.03,-.07,1.39),.0019,.00028)],pn),nk)
    # temple vein, calf + shin
    tm=(P[:,0]*g>.03)&(P[:,2]>1.565)&(P[:,2]<1.67)&(P[:,1]<-.03); stamp(limbpaths(tm,[((.069,-.062,1.578),(.052,-.10,1.632),.0014,.00042),((.066,-.08,1.60),(.06,-.055,1.645),.0012,.00035)],pn),tm)
    lg=(P[:,0]*g>.05)&(P[:,2]>.1)&(P[:,2]<.44); stamp(limbpaths(lg,[((.11,-.0,.12),(.10,.02,.40),.0019,.0006),((.19,.03,.15),(.18,.05,.36),.0017,.0005)],pn),lg)
    # lower abdomen / chest faint
    ch=(P[:,0]*g>.03)&(P[:,2]>1.2)&(P[:,2]<1.4)&(P[:,1]<-.02); stamp(limbpaths(ch,[((.13,-.1,1.34),(.06,-.13,1.27),.0018,.00035),((.10,-.11,1.36),(.12,-.12,1.25),.0016,.0003)],pn),ch)
W=smoother(adj(li,len(P))); disp=smooth(W,disp,1); np.save(S+'/work/veins.npy',disp.astype(np.float32)); Q=P+N*disp[:,None]
# mid-frequency skin irregularity (breaks the CG-smooth look)
f=np.zeros(len(P))
for fr,am in((260,.5),(520,.35),(1050,.25)):
    k=rng.normal(size=(9,3)); k/=np.linalg.norm(k,axis=1,keepdims=True); k*=fr*rng.uniform(.7,1.3,(9,1)); f+=am*np.sin(P@k.T+rng.random(9)*6.28).sum(1)/3
Q+=N*(f*.000085)[:,None]
np.savez(S+'/work/sculpt_b.npz',P=Q.astype(np.float32)); print('t',round(time.time()-t0,1),'vein max mm',disp.max()*1000)
