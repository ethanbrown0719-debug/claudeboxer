# small software rasteriser (raster.c, compiled into the work folder on first use) and mesh helpers
import numpy as np,ctypes,os,subprocess,where
_s=os.path.join(where.WORK,'libraster.so')
if not os.path.exists(_s): os.makedirs(where.WORK,exist_ok=True); subprocess.run(['cc','-O3','-shared','-fPIC',os.path.join(where.ROOT,'tools/art/raster.c'),'-o',_s,'-lm'],check=True)
_l=ctypes.CDLL(_s)
def raster(v,t,W,H,iw=None):
    v=np.ascontiguousarray(v,np.float64);t=np.ascontiguousarray(t,np.int32);id=np.full(W*H,-1,np.int32);b=np.zeros(W*H*3,np.float32);z=np.full(W*H,1e30)
    p=lambda a,c:a.ctypes.data_as(ctypes.POINTER(c))
    _l.raster(p(v,ctypes.c_double),p(np.ascontiguousarray(iw,np.float64),ctypes.c_double) if iw is not None else None,p(t,ctypes.c_int),len(t),W,H,p(id,ctypes.c_int),p(b,ctypes.c_float),p(z,ctypes.c_double))
    return id.reshape(H,W),b.reshape(H,W,3),z.reshape(H,W)
def interp(attr,t,id,b,fill=0):
    m=id>=0;o=np.full(id.shape+attr.shape[1:],fill,np.float32); q=t[id[m]]
    o[m]=np.einsum('nk,nk...->n...',b[m],attr[q].astype(np.float32)); return o
def quads2tris(lt,li,extra=None):
    st=np.r_[0,np.cumsum(lt)][:-1];a=[];L=[]
    q=lt==4;s=st[q];L.append(np.stack([s,s+1,s+2],1));L.append(np.stack([s,s+2,s+3],1));fi=np.where(q)[0];f=[fi,fi]
    s=st[lt==3];L.append(np.stack([s,s+1,s+2],1));f.append(np.where(lt==3)[0])
    L=np.concatenate(L);return li[L].astype(np.int32),L.astype(np.int32),np.concatenate(f)   # vertex tris, loop tris, face index
def vnormals(P,t):
    n=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]);N=np.zeros_like(P)
    for k in range(3):
        for c in range(3):N[:,c]+=np.bincount(t[:,k],n[:,c],len(P))
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def look(eye,tgt,up=(0,0,1),fov=20,W=800,H=800):
    eye=np.array(eye,float);f=np.array(tgt,float)-eye;f/=np.linalg.norm(f);r=np.cross(f,up);r/=np.linalg.norm(r);u=np.cross(r,f);s=H/2/np.tan(np.radians(fov/2))
    def pr(P):
        q=P-eye;z=q@f;return np.stack([W/2+q@r/z*s,H/2-q@u/z*s,z],1),1/z
    return pr
def dilate(img,mask,n=8):
    img=img.copy();m=mask.copy()
    for _ in range(n):
        if m.all():break
        acc=np.zeros_like(img);c=np.zeros(m.shape,np.float32)
        for dy,dx in((0,1),(0,-1),(1,0),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)):
            mm=np.roll(m,(dy,dx),(0,1));acc+=np.roll(img,(dy,dx),(0,1))*(mm[...,None] if img.ndim==3 else mm);c+=mm
        g=(~m)&(c>0);img[g]=(acc[g]/(c[g][:,None] if img.ndim==3 else c[g]));m|=g
    return img
