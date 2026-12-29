# eyelid closure as a true rotation about each eyeball's horizontal axis: per vertex (angle, radial push)
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import xfer; from xfer import *; _W=xfer._W
from scipy.sparse.csgraph import dijkstra; import scipy.sparse as sp
EC={'L':np.array([.03288,-.12143,1.57385]),'R':np.array([-.03288,-.12143,1.57385])}; RE=.01172
def edgelen(P):
    a=np.concatenate([q1[:,[0,1]],q1[:,[1,2]],q1[:,[2,3]],q1[:,[3,0]]]); l=np.linalg.norm(P[a[:,0]]-P[a[:,1]],axis=1); m=sp.coo_matrix((l,(a[:,0],a[:,1])),shape=(len(P),)*2).tocsr(); return m.maximum(m.T)
G=edgelen(P1)
import trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector; RI=RayMeshIntersector(trimesh.Trimesh(P1,T1,process=False))
def fit(s):
    C=EC[s]; sg=1 if s=='L' else -1; pk=np.unique(q1[fs1==(2 if s=='L' else 3)]); sk=np.unique(q1[fs1==17]); loop=np.intersect1d(pk,sk)
    v=P1-C; x=v[:,0]*sg; phi=np.arctan2(v[:,2],-v[:,1]); rho=np.hypot(v[:,1],v[:,2]); r=np.linalg.norm(v,axis=1)
    # visible opening measured by casting rays at the ball's horizontal axis : exact lid edges phi(x), then a smooth fit pinned at both canthi
    xs=np.linspace(-.0150,.0150,121)*1.0; ph=np.radians(np.linspace(-60,60,241)); X,F=np.meshgrid(xs,ph,indexing='ij'); D0=.035; o_=np.stack([X*sg,-D0*np.cos(F),D0*np.sin(F)],-1).reshape(-1,3)+C; dr=np.stack([0*X,np.cos(F),-np.sin(F)],-1).reshape(-1,3)
    loc,ir,_=RI.intersects_location(o_,dr,multiple_hits=True); t=np.einsum('ij,ij->i',loc-o_[ir],dr[ir]); ts=np.full(len(o_),1e9); np.minimum.at(ts,ir,t); rb=np.sqrt(np.maximum(RE**2-X.ravel()**2,0)); vis=((np.abs(X.ravel())<RE*.985)&(D0-rb<ts+1e-5)).reshape(X.shape)
    E=[(xs[i],ph[vis[i]].max(),ph[vis[i]].min()) for i in range(len(xs)) if vis[i].sum()>1]; E=np.array(E); xl,xr=E[:,0].min(),E[:,0].max(); c0=(xl+xr)/2; h=(xr-xl)/2; u=(x-c0)/h; ue=(E[:,0]-c0)/h
    def fitc(y): M=np.c_[np.ones(len(ue)),ue]; M=np.c_[M,*[(1-ue**2)*ue**k for k in range(5)]]; return np.linalg.lstsq(np.r_[M,np.eye(7)*3e-3],np.r_[y,np.zeros(7)],rcond=None)[0]
    ev=lambda c,t:c[0]+c[1]*t+(1-t*t)*sum(c[2+k]*t**k for k in range(5)); t=np.clip(u,-1,1); U=ev(fitc(E[:,1]),t); L=ev(fitc(E[:,2]),t); gap=np.maximum(U-L,0); ex=np.clip((1.10-np.abs(u))/.16,0,1); ex=ex*ex*(3-2*ex); U=L+gap; lx=np.array([xl,xr]); print(s,'opening mm',(xr-xl)*1000,'gap deg centre',np.degrees(gap[np.abs(u)<.05].max()),'fit err deg',np.degrees(np.abs(ev(fitc(E[:,1]),ue)-E[:,1]).max()))
    dist=dijkstra(G,indices=loop,min_only=True,limit=.06); near=np.isfinite(dist)&(v[:,1]<.006)&(np.abs(v[:,0])<.032)&(np.abs(v[:,2])<.034)
    isp=np.zeros(len(P1),bool); isp[pk]=True
    upper=phi>(U+L)/2; ru=np.radians(62); rl=np.radians(50); wu=np.clip(1-np.maximum(phi-U,0)/ru,0,1)**1.35; wl=np.clip(1-np.maximum(L-phi,0)/rl,0,1)**1.6
    lat=np.clip(1-(np.abs(x-(lx.min()+lx.max())/2)-(lx.max()-lx.min())/2)/.010,0,1); lat=lat*lat*(3-2*lat)*np.where(np.abs(u)<1,1,ex)
    C_=L+.12*gap; ang=np.where(upper,-(U-C_)*wu,(C_-L)*wl)*lat; ang[isp]=np.where(upper,-(U-C_),(C_-L))[isp]*np.clip(1-dist[isp]/.012,0,1); ang[~near]=0
    # radius needed after rotation : ball + corneal bulge + lid thickness growing with distance from the margin
    def rot(a): c,s_=np.cos(phi+a),np.sin(phi+a); return np.stack([v[:,0],-rho*c,rho*s_],1)
    q=rot(ang); th=np.clip(dist/.0016,0,1); th=th*th*(3-2*th); ca=np.arccos(np.clip(-q[:,1]/np.maximum(np.linalg.norm(q,axis=1),1e-9),-1,1)); bul=.00075*np.exp(-(ca/.42)**2); need=RE+bul+.00125*th-.0002*(1-th); rq=np.linalg.norm(q,axis=1); push=np.where(~isp&near&(np.abs(ang)>1e-4),np.maximum(need-rq,0),0); push[isp&near]=np.minimum(0,(RE-.0004)-rq[isp&near])*np.clip(dist[isp&near]/.0012,0,1)
    a2=smooth(_W,ang[:,None],2)[:,0]; p2=smooth(_W,push[:,None],2)[:,0]; a2[~near&(ang==0)]=0
    return a2,np.maximum(p2,push*.9)*(~isp)+p2*isp
def apply(P,b):   # b = {'L':w,'R':w}
    P=P.copy()
    for s,w in b.items():
        C=EC[s]; a,p=LID[s]; m=(np.abs(a)>1e-5)|(np.abs(p)>1e-6); v=P[m]-C; t=a[m]*w; c,s_=np.cos(t),np.sin(t); y,z=v[:,1],v[:,2]; ny=y*c+z*s_; nz=z*c-y*s_   # +angle raises (phi increases)
        q=np.stack([v[:,0],ny,nz],1); q*=(1+p[m]*w/np.maximum(np.linalg.norm(q,axis=1),1e-6))[:,None]; P[m]=q+C
    return P
LID={s:fit(s) for s in 'LR'}; LID={s:(a*1.10,p*1.04) for s,(a,p) in LID.items()}
if __name__=='__main__':
    from PIL import Image,ImageDraw
    np.savez(S+'/work/lids.npz',**{k+s:LID[s][i].astype(np.float32) for s in 'LR' for i,k in enumerate(('ang','push'))}); print({s:(np.degrees(LID[s][0].min()),np.degrees(LID[s][0].max()),LID[s][1].max()*1000,LID[s][1].min()*1000) for s in 'LR'})
    V=[((.0,-1.2,1.575),(0,-.03,1.572),5.0),((.75,-.95,1.58),(.01,-.05,1.572),5.0)]; ims=[]
    for w in (0,.25,.5,.75,1.):
        im=Image.fromarray(shade(apply(P1,{'L':w,'R':w}),V,W=380,H=230)); ImageDraw.Draw(im).text((6,4),f'blink {w}',fill=(255,255,120)); ims.append(np.asarray(im))
    Image.fromarray(np.concatenate(ims,0)).save(S+'/work/lids.png')
