# garment shells: smoothed, inflated versions of the body surface stored as deltas -> assets/geo/cloth.json
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,json,zlib,base64,os; import numpy as np, scipy.sparse as sp
S=where.WORK; O=where.ROOT+'/assets/geo'
g=np.load(S+'/work/geo.npz'); m1=np.load(S+'/work/l1to3.npy'); P1=np.load(S+'/work/sculpt_b.npz')['P'][m1].astype(float); yup=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1); P=yup(P1); n=len(P)
Q=np.concatenate([g[p+'_v'][g[p+'_q']] for p in ('head','body','ext')]).astype(int); print('quads',Q.shape,P.min(0),P.max(0))
def normals(X):
    N=np.zeros_like(X); a,b,c,d=(X[Q[:,i]] for i in range(4)); f=np.cross(c-a,d-b)
    for i in range(4): np.add.at(N,Q[:,i],f)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
E=np.concatenate([Q[:,[0,1]],Q[:,[1,2]],Q[:,[2,3]],Q[:,[3,0]]]); E=np.concatenate([E,E[:,::-1]]); A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)).tocsr(); A.data[:]=1; deg=np.maximum(np.asarray(A.sum(1)).ravel(),1); L=sp.diags(1/deg)@A
N0=normals(P)
sm=lambda X,k,mask=None:(lambda Y:Y)(X) if k==0 else None
def smooth(X,k,w): 
    Y=X.copy()
    for _ in range(k): Y+=w[:,None]*(L@Y-Y)
    return Y
def garment(off,it,mind,w,shape=None):
    X=P+N0*off[:,None]; X=smooth(X,it,w)
    for _ in range(6):
        if shape is not None: X=shape(X)
        d=((X-P)*N0).sum(1); X+=N0*np.maximum(mind-d,0)[:,None]; X=smooth(X,4,w*.6)
    d=((X-P)*N0).sum(1); X+=N0*np.maximum(mind-d,0)[:,None]; return X
x,y,z=P.T; ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
# --- shirt : loose at the waist (bloused over the belt), roomy sleeves
arm=np.abs(x)>.20; el=ss(1.15,1.0,y)*arm; off=np.where(arm,.013+.007*el,.012); off+=.012*ss(1.10,.98,y)*(~arm)*ss(.86,.95,y); w=np.full(n,.55); neck=ss(1.40,1.46,y)*(np.abs(x)<.13); off=np.where(neck>0,off*(1-neck)+.006*neck,off)
def torso(X):
    cz=-.012; Y=X.copy(); m=(np.abs(x)<.205)&(y>.90)&(y<1.36); a=np.arctan2(X[:,0],X[:,2]-cz); r=np.hypot(X[:,0],X[:,2]-cz); NB=48; bi=np.round((a+np.pi)/(2*np.pi)*NB).astype(int)%NB
    ch=np.zeros(NB); sel=(np.abs(x)<.205)&(y>1.17)&(y<1.27); np.maximum.at(ch,bi[sel],r[sel]); ch=np.maximum(ch,.5*(np.roll(ch,1)+np.roll(ch,-1)))
    for _ in range(3): ch=.25*np.roll(ch,1)+.5*ch+.25*np.roll(ch,-1)
    u=(a+np.pi)/(2*np.pi)*NB; i0=np.floor(u).astype(int)%NB; f=u-np.floor(u); c=ch[i0]*(1-f)+ch[(i0+1)%NB]*f
    k=np.interp(y,[.93,.985,1.03,1.12,1.22,1.30,1.36],[.90,.905,.965,.975,.985,.95,.0]); rm=c*k; g=np.where(m,np.maximum(r,rm)/np.maximum(r,1e-6),1); g=1+(g-1)*(1-ss(.17,.205,np.abs(x))*ss(1.05,1.2,y)); Y[:,0]=X[:,0]*g; Y[:,2]=cz+(X[:,2]-cz)*g; return Y
sh=garment(off,46,np.full(n,.0055),w,torso)
# bridge the chest / spine grooves : horizontal convex-ish fill through extra smoothing already done; sleeve end widens slightly
# --- trousers : straight leg from the thigh, soft break on the shoe
heads=json.load(open(O+'/fighter.json'))['meta']['heads']; hip=np.array(heads[10]); kn=np.array(heads[11]); an=np.array(heads[12])
def legs(X):
    Y=X.copy(); 
    for s in (1,-1):
        m=(np.sign(x)==s)&(y<.84); t1=np.clip((hip[1]-y)/(hip[1]-kn[1]),0,1); t2=np.clip((kn[1]-y)/(kn[1]-an[1]),0,1); cx=np.where(y>kn[1],hip[0]+(kn[0]-hip[0])*t1,kn[0]+(an[0]-kn[0])*t2)*s; cz=np.where(y>kn[1],hip[2]+(kn[2]-hip[2])*t1,kn[2]+(an[2]+.012-kn[2])*t2)
        dx=X[:,0]-cx; dz=X[:,2]-cz; r=np.hypot(dx,dz)+1e-9; rm=np.interp(y,[.02,.10,.25,.45,.62,.80],[.098,.094,.086,.084,.086,.0]); f=np.where(m,np.maximum(r,rm)/r,1); f=1+(f-1)*ss(.80,.66,y); Y[:,0]=cx+dx*f; Y[:,2]=cz+dz*f; Y=np.where(m[:,None],Y,X) if s==1 else np.where(m[:,None],Y,Y)
        X=Y.copy()
    return X
off=.010+.004*ss(.9,.6,y); tr=garment(off,50,np.full(n,.0055),w,legs)
# --- tee / track top for the corner teams: shorter sleeve, boxier
sel=np.where((y>.0)&(y<1.52))[0]; bodyv=np.zeros(n,bool); bodyv[np.unique(np.concatenate([g['body_v'],g['head_v']]))]=1; sel=np.where(bodyv&(y<1.54))[0]
A_={}
def put(name,a,t,delta=False,**kw):
    a=np.asarray(a); f=a.reshape(len(a),-1); xx=f.T
    if delta: xx=np.diff(xx.astype(np.int64),axis=-1,prepend=0)
    dt={'u8':np.uint8,'i8':np.int8,'u16':np.uint16,'i16':np.int16}[t]; xx=xx.astype(np.int64)
    if delta: xx=xx&(0xffff if t=='u16' else 0xff)
    b=xx.astype(dt).tobytes()
    if dt().itemsize==2: b=np.frombuffer(b,np.uint8).reshape(-1,2).T.tobytes()
    A_[name]=dict(t=t,n=int(f.shape[0]),c=int(f.shape[1]),dl=int(delta),d=base64.b64encode(zlib.compress(b,9)).decode(),**kw)
put('v',sel[:,None],'u16',True)
for nm,X in (('shirt',sh),('trousers',tr)):
    D=(X-P)[sel]; s=float(np.abs(D).max())/32767; print(nm,'max delta',np.abs(D).max()); q=np.round(D/s).astype(np.int64); put(nm,(np.round(D/ (np.abs(D).max()/127))).astype(int),'i8',s=float(f'{np.abs(D).max()/127:.9g}'))
json.dump(dict(meta={},arrays=A_),open(O+'/cloth.json','w'),separators=(',',':')); print('KB',os.path.getsize(O+'/cloth.json')//1024)
np.savez(S+'/work/cloth.npz',sh=sh,tr=tr,P=P,Q=Q)
