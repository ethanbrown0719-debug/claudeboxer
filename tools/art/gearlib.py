# implicit-surface modelling -> quad remesh -> UV -> baked normal/AO/mask maps
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,os,json,zlib,base64; import numpy as np; S=where.WORK; import rz; from scipy import ndimage as ni
ln=lambda p:np.sqrt((p*p).sum(-1)); nz=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(p,c,r): c=np.array(c,float);r=np.array(r,float); q=(p-c); k0=ln(q/r); k1=ln(q/(r*r)); return k0*(k0-1)/np.maximum(k1,1e-9)
def cap(p,a,b,ra,rb=None):
    a=np.array(a,float);b=np.array(b,float); rb=ra if rb is None else rb; ba=b-a; h=np.clip(((p-a)@ba)/(ba@ba),0,1); return ln(p-a-h[...,None]*ba)-(ra+(rb-ra)*h)
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
_rng=np.random.default_rng(3); _L=_rng.standard_normal((32,32,32)); _L=ni.gaussian_filter(_L,.55,mode='wrap'); _L/=_L.std()
def noise(p): return ni.map_coordinates(_L,[np.mod(p[...,i],32) for i in range(3)],order=1,mode='grid-wrap')
def grad(f,p,e): return np.stack([f(p+np.eye(3)[i]*e)-f(p-np.eye(3)[i]*e) for i in range(3)],-1)/(2*e)
def polygonize(f,lo,hi,h):
    from skimage.measure import marching_cubes
    ax=[np.arange(lo[i],hi[i]+h,h) for i in range(3)]; G=np.stack(np.meshgrid(*ax,indexing='ij'),-1); V=np.concatenate([f(G[i:i+24]) for i in range(0,len(G),24)]); v,t,_,_=marching_cubes(V,0,spacing=(h,)*3); return v+np.array(lo),t[:,::-1]
def remesh_uv(v,t,faces,angle=66,margin=.006,seamf=None):
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('a'); me.from_pydata(v.tolist(),[],t.tolist()); ob=bpy.data.objects.new('a',me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    r=bpy.ops.object.quadriflow_remesh(target_faces=faces,use_preserve_sharp=False,use_preserve_boundary=False,use_mesh_symmetry=False,smooth_normals=False,seed=1); me=ob.data
    n=len(me.vertices); V=np.empty(n*3,np.float32); me.vertices.foreach_get('co',V); V=V.reshape(-1,3).astype(float)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    if seamf is not None:
        import bmesh; bm=bmesh.from_edit_mesh(me); 
        for e in bm.edges: e.seam=bool(seamf(np.array(e.verts[0].co),np.array(e.verts[1].co)))
        bmesh.update_edit_mesh(me); bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=margin); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=margin)
    else: bpy.ops.uv.smart_project(angle_limit=np.radians(angle),island_margin=margin,area_weight=.5)
    bpy.ops.object.mode_set(mode='OBJECT'); me=ob.data; F=[list(p.vertices) for p in me.polygons]; uvl=np.empty(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uvl); return V,F,uvl.reshape(-1,2),r
def split(V,F,uvl):
    lv=np.concatenate([np.array(f) for f in F]); key=np.c_[lv,np.round(uvl*2e5)].astype(np.int64); u,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); T=[];o=0
    for f in F:
        for k in range(1,len(f)-1): T.append([inv[o],inv[o+k],inv[o+k+1]])
        o+=len(f)
    return u[:,0],uvl[fi],np.array(T)
def tangents(X,N,U,T):
    e1,e2=X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]; d1,d2=U[T[:,1]]-U[T[:,0]],U[T[:,2]]-U[T[:,0]]; r=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]; tg=(e1*d2[:,1:2]-e2*d1[:,1:2])*np.sign(r)[:,None]; TT=np.zeros_like(X)
    for k in range(3):
        for c in range(3): TT[:,c]+=np.bincount(T[:,k],tg[:,c],len(X))
    TT-=N*(TT*N).sum(1,keepdims=True); return nz(TT),np.sign(r)
def bake(X,N,TT,U,T,W,f,fd,scale,ao_r,mask,h=.35):
    """f base sdf, fd detailed sdf (mm). returns normal map (rg), ao, mask rgb"""
    id_,b,_=rz.raster(np.c_[U[:,0]*W,(1-U[:,1])*W,np.zeros(len(U))],T,W,W); m=id_>=0; p=rz.interp(X.astype(np.float32),T,id_,b)[m].astype(float); n=nz(rz.interp(N.astype(np.float32),T,id_,b)[m].astype(float)); t=rz.interp(TT.astype(np.float32),T,id_,b)[m].astype(float); t=nz(t-n*(t*n).sum(1,keepdims=True)); bt=np.cross(n,t)
    for _ in range(5): p=p-n*np.clip(fd(p),-1.5,1.5)[:,None]*.8
    g=nz(grad(fd,p,h)); nt=np.stack([(g*t).sum(1),(g*bt).sum(1),(g*n).sum(1)],1); ao=np.ones(len(p)); 
    for i,s in enumerate(np.array([.08,.2,.45,1.])*ao_r): ao-=np.clip(s-f(p+n*s),0,None)/s*.36*.72**i
    M=mask(p,n); o=np.zeros((W,W,3)); o[m]=np.c_[nt[:,:2]*.5+.5,np.clip(ao,0,1)]; c=np.zeros((W,W,M.shape[1])); c[m]=M; o=rz.dilate(o.astype(np.float32),m,10); c=rz.dilate(c.astype(np.float32),m,10); o[~(o.sum(-1)>0)]=[.5,.5,1]; return o,c,m
def packj(path,**a):
    out={}
    for k,(x,t) in a.items():
        x=np.asarray(x); f=x.reshape(len(x),-1); kw={}
        if t=='q16': lo,hi=f.min(0),f.max(0); s=np.maximum(hi-lo,1e-9)/65535; f=np.round((f-lo)/s); kw=dict(o=[round(float(v),6) for v in lo],s=[float(f'{v:.8g}') for v in s]); t='u16'
        dt=dict(u8=np.uint8,u16=np.uint16,i8=np.int8)[t]; y=f.T.astype(np.int64); dl=k=='idx'
        if dl: y=np.diff(y,axis=-1,prepend=0)&0xffff
        b=y.astype(dt).tobytes(); 
        if dt().itemsize==2: b=np.frombuffer(b,np.uint8).reshape(-1,2).T.tobytes()
        out[k]=dict(t=t,n=int(f.shape[0]),c=int(f.shape[1]),dl=int(dl),d=base64.b64encode(zlib.compress(b,9)).decode(),**kw)
    json.dump(dict(meta={},arrays=out),open(path,'w'),separators=(',',':')); print(path,os.path.getsize(path)//1024,'KB')
