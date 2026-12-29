# photographic colour projection (1024) with interior islands excluded
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *; import mh,igl,time,glob; from PIL import Image; import scipy.sparse.csgraph as cg
part=sys.argv[1]; R=1024; t0=time.time(); d=np.load(S+'/work/body.npz'); g=np.load(S+'/work/geo.npz'); P1=d['p1'].astype(float); q=g[part+'_q']; v=g[part+'_v']; U=g[part+'_uv']; T=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]); X=P1[v]
id,b,_=rz.raster(np.c_[U[:,0]*R,(1-U[:,1])*R,np.zeros(len(U))],T,R,R); m=id>=0; pos=rz.interp(X,T,id,b)[m].astype(float); qq=d['li1'].reshape(-1,4); Tn=np.concatenate([qq[:,[0,1,2]],qq[:,[0,2,3]]]); nr=rz.interp(rz.vnormals(P1,Tn)[v],T,id,b)[m].astype(float)
if part=='head': r=np.load(S+'/work/reg.npz')
else: r=np.load(S+'/work/corrbody.npz')
Y,u=r['Y'],r['u']; V,VT,F,FT,G=mh.loadobj(); um={int(a):i for i,a in enumerate(u)}; tv=[];tu=[]
for f,ft,gg in zip(F,FT,G):
    if gg=='body' and all(a in um for a in f):
        for k in range(1,len(f)-1): tv.append([um[f[0]],um[f[k]],um[f[k+1]]]);tu.append([ft[0],ft[k],ft[k+1]])
tv=np.array(tv);tu=np.array(tu); nT=len(VT); A=sp.coo_matrix((np.ones(3*len(tu)),(tu.ravel(),np.roll(tu,-1,1).ravel())),shape=(nT,nT)); _,cc=cg.connected_components(A,directed=False); ct=cc[tu[:,0]]; uq,cnt=np.unique(ct,return_counts=True); o=np.argsort(-cnt); print('islands',[(int(cnt[i]),VT[tu[ct==uq[i]]].reshape(-1,2).mean(0).round(2).tolist()) for i in o[:9]])
keep=np.isin(ct,uq[o[:(1 if part=='head' else 1)]]); keepc=uq[o[0]]
if part=='body': keep=np.isin(ct,uq[o[:8]])&(cnt[np.searchsorted(uq,ct)]>700)
tv=tv[keep];tu=tu[keep]; D2,I,C=igl.point_mesh_squared_distance(pos,Y,tv.astype(np.int64))[:3]; Yn=np.cross(Y[tv[:,1]]-Y[tv[:,0]],Y[tv[:,2]]-Y[tv[:,0]]); Yn/=np.maximum(np.linalg.norm(Yn,axis=1,keepdims=True),1e-12)
bad=((Yn[I]*nr).sum(1)<.1)|(D2>.007**2 if part=='head' else D2>.03**2); a,bb,c=[Y[tv[I,k]] for k in range(3)]; B=np.clip(igl.barycentric_coordinates(C,a,bb,c),0,1); uvt=np.einsum('nk,nkc->nc',B,VT[tu[I]]); print('bad',bad.mean().round(3))
def one(nm):
    f=glob.glob(f'{S}/dl/mh/sys/skins/{nm}/*diffuse*.png')[0]; im=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)/255; H,W=im.shape[:2]; x=uvt[:,0]*W-.5;y=(1-uvt[:,1])*H-.5; x0=np.clip(np.floor(x).astype(int),0,W-2);y0=np.clip(np.floor(y).astype(int),0,H-2);fx=(x-x0)[:,None];fy=(y-y0)[:,None]
    s=im[y0,x0]*(1-fx)*(1-fy)+im[y0,x0+1]*fx*(1-fy)+im[y0+1,x0]*(1-fx)*fy+im[y0+1,x0+1]*fx*fy
    o=np.zeros((R,R,3),np.float32);o[m]=s;ok=np.zeros((R,R),bool);ok[m]=~bad;o=rz.dilate(o*ok[...,None],ok,14); return nm,(np.clip(o,0,1)*255).astype(np.uint8)
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(2) as ex: out=dict(ex.map(one,['young_african_male','middleage_african_male','young_caucasian_male','middleage_caucasian_male','young_asian_male','middleage_asian_male','old_caucasian_male','old_african_male']))
np.savez(S+f'/work/mhc_{part}.npz',mask=m,**out); print(part,round(time.time()-t0,1))
