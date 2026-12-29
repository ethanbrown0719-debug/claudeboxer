import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import bpy,sys,numpy as np,bmesh
S=where.WORK; import rz
import scipy.sparse as sp; from scipy.sparse.csgraph import dijkstra
d=np.load(S+'/work/hbm.npz'); P=d['p0'].astype(float); lt=d['lt0'];li=d['li0'];st=np.r_[0,np.cumsum(lt)]; fs=d['faceset']
F=[li[st[f]:st[f+1]].tolist() for f in range(len(lt))]; t,_,_=rz.quads2tris(lt,li); N=rz.vnormals(P,t)
fv={}
def verts(gs):
    s=set()
    for f in np.where(np.isin(fs,gs))[0]: s.update(F[f])
    return s
R={'arm':[21,12],'armR':None}
ctr={g:P[list(verts([g]))].mean(0) for g in np.unique(fs)}
def mirror(g):
    c=ctr[g]*[-1,1,1]; return min(ctr,key=lambda k:np.linalg.norm(ctr[k]-c))
UA,FA,TH,CA=21,12,24,15; UAr,FAr,THr,CAr=[mirror(g) for g in(UA,FA,TH,CA)]; print('mirror',UAr,FAr,THr,CAr)
HANDFEET=[g for g in ctr if g not in(1,2,3,4,5,7,8,17,22,18,19,UA,FA,TH,CA,UAr,FAr,THr,CAr)]
chart=np.full(len(F),-1)
def setc(gs,i): chart[np.isin(fs,gs)]=i
setc([17,22],0);setc([4],1);setc([5],2);setc([2],3);setc([3],4);setc([7,8],5);setc([1,19],6);setc([UA,FA],7);setc([UAr,FAr],8)
setc([TH,CA,18],9)   # split pelvis by side
pel=np.where(fs==18)[0]
for f in np.where(np.isin(fs,[THr,CAr]))[0]: chart[f]=10
for f in pel: chart[f]=9 if P[F[f]][:,0].mean()>0 else 10
setc(HANDFEET,11)
E={}
for f,q in enumerate(F):
    for a,b in zip(q,q[1:]+q[:1]): E.setdefault((min(a,b),max(a,b)),[]).append(f)
seams=set(e for e,fl in E.items() if len(fl)==2 and chart[fl[0]]!=chart[fl[1]])
def bverts(c1,c2=None):
    s=set()
    for e,fl in E.items():
        if len(fl)==2:
            cs={chart[fl[0]],chart[fl[1]]}
            if len(cs)==2 and c1 in cs and (c2 is None or c2 in cs): s.update(e)
    return s
def path(c,src,dst,cost):
    ed=[e for e,fl in E.items() if any(chart[f]==c for f in fl)]; a=np.array([e[0] for e in ed]);b=np.array([e[1] for e in ed]); w=np.linalg.norm(P[a]-P[b],axis=1)*np.array([cost(e) for e in ed])
    G=sp.csr_matrix((np.r_[w,w],(np.r_[a,b],np.r_[b,a])),shape=(len(P),)*2); D,pr=dijkstra(G,indices=src,return_predecessors=True)
    dst=min(dst,key=lambda v:D[v]); r=[]; v=dst
    while v!=src: r.append((min(v,pr[v]),max(v,pr[v]))); v=pr[v]
    return r
# head: back midline from high crown to neck base
mid=[v for v in range(len(P)) if abs(P[v,0])<1.2e-3]
hv=set(np.concatenate([F[f] for f in np.where(chart==0)[0]]))
back=[v for v in mid if v in hv and P[v,1]>-.09 and P[v,2]>1.62]
top=min(back,key=lambda v:abs(P[v,1]-float(sys.argv[1])))
print('mid count',len(mid),'head seam start',P[top]); nb=[v for v in bverts(0,6)]; end=min(nb,key=lambda v:abs(P[v,0])*10-P[v,1])
seams.update(path(0,top,[end],lambda e:1+3000*max(abs(P[e[0],0]),abs(P[e[1],0]))))
# torso sides: from armpit (lowest vertex of arm hole) down to waist boundary
for sgn,ca,cl in((1,7,9),(-1,8,10)):
    hole=list(bverts(6,ca)); s=min(hole,key=lambda v:P[v,2]); w=[v for v in bverts(6,cl)]
    seams.update(path(6,s,w,lambda e:1+3*abs(N[e[0],1])+1.0*(P[e[0],0]*sgn<.08)))
    # arm: from armpit along the underside/back to wrist
    wr=list(bverts(ca,11)); ax=P[wr].mean(0)-P[hole].mean(0); ax/=np.linalg.norm(ax); under=np.array([-sgn*.75,.35,-.55]); under-=ax*(under@ax); under/=np.linalg.norm(under)
    seams.update(path(ca,s,wr,lambda e:1+4*(1-np.clip(N[e[0]]@under,-1,1))))
    # leg: inner side from crotch to ankle, and crotch line is already chart border
    an=list(bverts(cl,11)); bd=list(bverts(9,10)); cr=min(bd,key=lambda v:P[v,2]); inn=np.array([-sgn*.8,.6,0]);inn/=np.linalg.norm(inn)
    seams.update(path(cl,cr,an,lambda e:1+4*(1-np.clip(N[e[0]]@inn,-1,1))))
    # pelvis outer side dart to relieve hip
print('seams',len(seams))
# build blender mesh and unwrap
me=bpy.data.meshes.new('b'); me.from_pydata(P.tolist(),[],F); me.update(); ob=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
for e in me.edges:
    if (min(e.vertices),max(e.vertices)) in seams: e.use_seam=True
me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',iterations=60,no_flip=True,margin=.002,correct_aspect=False)
def getuv():
    bpy.ops.object.mode_set(mode='OBJECT'); uv=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',uv); return uv.reshape(-1,2).copy()
uv=getuv()
# head + ears: angle based, then relax stretch
bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
sel=np.isin(chart,[0,1,2,3,4,5])
for f in bm.faces: f.select=bool(sel[f.index])
bm.to_mesh(me); bm.free(); bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.uv.unwrap(method='ANGLE_BASED',fill_holes=True,margin=.002,correct_aspect=False)
u2=getuv(); lch=np.repeat(chart,lt); m=np.isin(lch,[1,2,3,4,5]); uv[m]=u2[m]; np.savez(S+'/work/uvabf.npz',uv=u2,chart=chart)
np.savez(S+'/work/uvraw.npz',uv=uv,chart=chart); print('uv',uv.min(0),uv.max(0))
