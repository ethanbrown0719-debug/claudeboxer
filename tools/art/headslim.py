import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; S=where.WORK; import rz,igl
d=np.load(S+'/work/hbm.npz'); z=np.load(S+'/work/uvrel.npz'); uv=z['uv'].copy(); ch=z['chart']; P=d['p0'].astype(float); lt=d['lt0'];li=d['li0']
raw=np.load(S+'/work/uvraw.npz')['uv']; tv,tl,tf=rz.quads2tris(lt,li)
def solve(c,src,it=60):
    m=ch[tf]==c; T=tl[m]; L=np.unique(T); key=np.c_[li[L],np.round(src[L]*2e5)].astype(np.int64); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    n=inv.max()+1; mp=np.full(len(src),-1);mp[L]=inv; Q=mp[T].astype(np.int64); V=np.zeros((n,3)); V[inv]=P[li[L]]
    # fill holes w/ fan vertices so tutte is flip free
    e=np.concatenate([Q[:,[0,1]],Q[:,[1,2]],Q[:,[2,0]]]); s=set(map(tuple,e)); bd=[(a,b) for a,b in s if (b,a) not in s]; nx={a:b for a,b in bd}
    loops=[];seen=set()
    for a in list(nx):
        if a in seen: continue
        l=[a];seen.add(a);v=nx[a]
        while v!=a: l.append(v);seen.add(v);v=nx[v]
        loops.append(l)
    loops.sort(key=lambda l:-sum(np.linalg.norm(V[l[i]]-V[l[i-1]]) for i in range(len(l)))); outer=np.array(loops[0]); F2=[Q]; V2=[V]; k=n
    for l in loops[1:]:
        V2.append(V[l].mean(0)[None]); F2.append(np.array([[l[(i+1)%len(l)],l[i],k] for i in range(len(l))])); k+=1
    V2=np.concatenate(V2);F2=np.concatenate(F2); print('chart',c,'loops',[len(l) for l in loops])
    seg=np.linalg.norm(V2[outer]-V2[np.roll(outer,-1)],axis=1); a=2*np.pi*np.r_[0,np.cumsum(seg)[:-1]]/seg.sum(); r=np.sqrt(igl.doublearea(V2,F2.astype(np.int32)).sum()/2/np.pi); bc=np.stack([np.cos(a),np.sin(a)],1)*r
    # uniform-weight tutte
    import scipy.sparse as sp; from scipy.sparse.linalg import spsolve
    ee=np.unique(np.sort(np.concatenate([F2[:,[0,1]],F2[:,[1,2]],F2[:,[2,0]]]),1),axis=0); A=sp.coo_matrix((np.ones(2*len(ee)),(np.r_[ee[:,0],ee[:,1]],np.r_[ee[:,1],ee[:,0]])),shape=(k,k)).tocsr(); Lp=(sp.diags(np.asarray(A.sum(1)).ravel())-A).tocsr()
    inn=np.setdiff1d(np.arange(k),outer); U=np.zeros((k,2)); U[outer]=bc; rhs=-Lp[inn][:,outer]@bc
    for q in(0,1): U[inn,q]=spsolve(Lp[inn][:,inn].tocsc(),rhs[:,q])
    ar=lambda U:(U[F2[:,1],0]-U[F2[:,0],0])*(U[F2[:,2],1]-U[F2[:,0],1])-(U[F2[:,1],1]-U[F2[:,0],1])*(U[F2[:,2],0]-U[F2[:,0],0])
    print('  tutte flips',(ar(U)<=0).sum())
    a3=igl.doublearea(V2,F2.astype(np.int32)); f32=np.asfortranarray(F2.astype(np.int32))
    sl=igl.slim_precompute(np.asfortranarray(V2),f32,np.asfortranarray(U),igl.MappingEnergyType.SYMMETRIC_DIRICHLET,np.zeros(0,np.int32),np.asfortranarray(np.zeros((0,2))),0.0)
    U=igl.slim_solve(sl,it)[:,:2]; rr=ar(U)/a3; print('  slim flips',(ar(U)<=0).sum(),'ratio',np.percentile(rr,[0,1,25,50,75,99,100]).round(2))
    return L,inv,U[:n],V
for c,src in((0,raw),(1,raw),(2,raw),(5,raw),(3,raw),(4,raw)):
    L,inv,U,V=solve(c,src)
    if c==0:
        # orient: symmetry axis vertical, chin down
        mid=np.abs(V[:,0])<1.2e-3; mid&=V[:,1]<-.05; A=U[mid]; g=V[mid][:,2]; k=np.linalg.lstsq(np.c_[A-A.mean(0),np.ones(len(A))],g,rcond=None)[0][:2]; k/=np.linalg.norm(k); U=np.stack([U@np.array([k[1],-k[0]]),U@k],1)
        if np.corrcoef(U[:,0],V[:,0])[0,1]<0: U[:,0]*=-1
        U-=U[mid].mean(0)*[1,0]; 
    uv[L]=U[inv]
np.savez(S+'/work/uvslim.npz',uv=uv,chart=ch)
from PIL import Image,ImageDraw
W=1000;im=Image.new('RGB',(W,W),(20,22,28));dr=ImageDraw.Draw(im);st=np.r_[0,np.cumsum(lt)];m=np.where(ch==0)[0];q=np.concatenate([uv[st[f]:st[f+1]] for f in m]);lo=q.min(0);sc=(W-10)/np.ptp(q,0).max();print('head size',np.ptp(q,0))
for f in m: dr.polygon([((a-lo[0])*sc+5,W-5-(b-lo[1])*sc) for a,b in uv[st[f]:st[f+1]]],outline=(240,140,110))
im.save(S+'/work/uvh.png')
