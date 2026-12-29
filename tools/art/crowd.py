# render crowd sprites (clothed MakeHuman people, 4 poses) with Cycles.   crowd.py <S> <first> <last>
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,os,re,json,glob; import numpy as np,mh; import bpy; from mathutils import Vector
S=where.WORK; a0,a1=int(sys.argv[1]),int(sys.argv[2]); SYS=S+'/dl/mh/sys/'; W_,H_=176,256; out=S+'/work/crowd/'
V0,VT,F,FT,G=mh.loadobj(); GI={}; [GI.setdefault(g,[]).append(i) for i,g in enumerate(G)]
jt={g:np.unique(np.concatenate([F[i] for i in ix])) for g,ix in GI.items() if g.startswith('joint-')}
rig=json.load(open(S+'/dl/mh/mpfb/data/rigs/standard/rig.game_engine.json'))['bones'] if 'bones' in json.load(open(S+'/dl/mh/mpfb/data/rigs/standard/rig.game_engine.json')) else json.load(open(S+'/dl/mh/mpfb/data/rigs/standard/rig.game_engine.json')); wj=json.load(open(S+'/dl/mh/mpfb/data/rigs/standard/weights.game_engine.json'))['weights']; BN=list(rig); WB=np.zeros((len(V0),len(BN)))
for b in BN:
    for v,w in wj.get(b,[]): WB[v,BN.index(b)]=w
s=WB.sum(1); WB[s<1e-5,BN.index('pelvis')]=1; WB/=WB.sum(1,keepdims=True)
def mhclo(p):
    d=dict(verts=[],dele=set()); mode=''
    for l in open(p,encoding='utf8',errors='ignore'):
        t=l.split()
        if not t or l[0]=='#': continue
        if t[0]=='obj_file': d['obj']=t[1]
        elif t[0] in('x_scale','y_scale','z_scale'): d[t[0][0]]=(int(t[1]),int(t[2]),float(t[3]))
        elif t[0]=='material': d['mat']=t[1]
        elif t[0]=='verts': mode='v'
        elif t[0]=='delete_verts': mode='d'
        elif mode=='v' and re.match(r'^-?\d',t[0]):
            if len(t)==1: d['verts'].append((int(t[0]),0,0,1,0,0,0,0,0))
            else: d['verts'].append((int(t[0]),int(t[1]),int(t[2]),*map(float,t[3:9])))
        elif mode=='d' and re.match(r'^\d',t[0]):
            i=0
            while i<len(t):
                if i+2<len(t) and t[i+1]=='-': d['dele'].update(range(int(t[i]),int(t[i+2])+1)); i+=3
                elif t[i]=='-': i+=1
                else: d['dele'].add(int(t[i])); i+=1
        elif mode=='v' and not re.match(r'^-?\d',t[0]): mode=''
    d['dir']=os.path.dirname(p); return d
def obj(p):
    V=[];T=[];F=[];FT=[]
    for l in open(p):
        if l.startswith('v '):V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '):T.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '): q=[x.split('/') for x in l.split()[1:]]; F.append([int(x[0])-1 for x in q]); FT.append([int(x[1])-1 if len(x)>1 and x[1] else 0 for x in q])
    return np.array(V),np.array(T),F,FT
def tex(c,ext='_diffuse'):
    m=os.path.join(c['dir'],c.get('mat','')); 
    if os.path.exists(m):
        for l in open(m,errors='ignore'):
            if l.startswith('diffuseTexture'): return os.path.normpath(os.path.join(c['dir'],l.split(None,1)[1].strip()))
    g=glob.glob(c['dir']+'/*diffuse*'); return g[0] if g else None
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=26; sc.cycles.use_denoising=True; sc.cycles.max_bounces=4; sc.cycles.transparent_max_bounces=12; sc.render.threads_mode='FIXED'; sc.render.threads=1; sc.render.film_transparent=True; sc.render.resolution_x=W_*3//2; sc.render.resolution_y=H_*3//2; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.view_settings.view_transform='Standard'; sc.render.use_persistent_data=False
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=1.70; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); co.location=(0,-6,1.47+.5); co.rotation_euler=(np.pi/2-.083,0,0); sc.camera=co
def area(loc,size,e,col):
    l=bpy.data.lights.new('l','AREA'); l.size=size; l.energy=e; l.color=col; o=bpy.data.objects.new('l',l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector((0,0,1.4))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((1.2,-4.2,3.6),2.6,210,(1,.95,.88)); area((-2.6,-2.6,2.4),2.,60,(.72,.84,1)); area((1.4,2.4,3.4),1.6,150,(.55,.72,1)); area((-1.6,2.2,3.0),1.4,70,(1,.7,.5))
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.05,.06,.085,1); w.node_tree.nodes['Background'].inputs[1].default_value=1
def mat(name,img,rough=.7,tint=(1,1,1),alpha=False,sss=0,hsv=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links; b=n['Principled BSDF']; b.inputs['Roughness'].default_value=rough; t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(img,check_existing=True); src=t.outputs[0]
    if hsv: h=n.new('ShaderNodeHueSaturation'); h.inputs['Hue'].default_value=hsv[0]; h.inputs['Saturation'].default_value=hsv[1]; h.inputs['Value'].default_value=hsv[2]; L.new(src,h.inputs['Color']); src=h.outputs[0]
    x=n.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; x.inputs[7].default_value=(*tint,1); L.new(src,x.inputs[6]); L.new(x.outputs[2],b.inputs['Base Color'])
    if alpha: L.new(t.outputs[1],b.inputs['Alpha'])
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.012,.005,.003)
    return m
def mesh(name,P,F,uv,FT,m):
    me=bpy.data.meshes.new(name); me.from_pydata(P.tolist(),[],F); u=me.uv_layers.new(); u.data.foreach_set('uv',np.array([uv[t] for f in FT for t in f],float).ravel()); me.materials.append(m); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.update(); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def rotab(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c+1e-9)
def ax(a,t):
    a=np.array(a,float)/np.linalg.norm(a);K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
r=np.random.RandomState
men=['male_casualsuit01','male_casualsuit02','male_casualsuit03','male_casualsuit04','male_casualsuit05','male_casualsuit06','male_elegantsuit01','male_worksuit01']; wom=['female_casualsuit01','female_casualsuit02','female_elegantsuit01','female_sportsuit01']; hm=['short01','short02','short03','short04','afro01','short02','short04']; hw=['long01','bob01','bob02','ponytail01','braid01','long01']; sk={'young':'young','old':'old'}
for ci in range(a0,a1):
    q=r(100+ci); male=ci%5 not in(1,3); g='male' if male else 'female'; race=['caucasian','african','asian','caucasian','african'][(ci*3+ci//5)%5]; age='old' if q.rand()<.22 else 'young'; V=V0.copy()
    V=V+mh.target(f'macrodetails/{race}-{g}-young',len(V0))*(1 if age=='young' else .35)+(mh.target(f'macrodetails/{race}-{g}-old',len(V0))*.65 if age=='old' else 0)
    wt=q.choice(['averageweight','maxweight','averageweight','minweight']); wv=q.uniform(.5,1); ag='young'; V=V+mh.target(f'macrodetails/universal-{g}-{ag}-averagemuscle-averageweight',len(V0))*(1-wv*(wt!='averageweight'))+(mh.target(f'macrodetails/universal-{g}-{ag}-averagemuscle-{wt}',len(V0))*wv if wt!='averageweight' else 0)
    J={b:(V[jt[rig[b]['head']['cube_name']]].mean(0) if rig[b]['head'].get('cube_name') in jt else V[BN.index(b)]) for b in BN if rig[b]['head']['strategy']=='CUBE'}
    cl=mhclo(glob.glob(SYS+'clothes/'+(men[(ci*5+ci//8)%len(men)] if male else wom[(ci*3+ci//5)%len(wom)])+'/*.mhclo')[0]); hr=mhclo(glob.glob(SYS+'hair/'+((hm if male else hw)[(ci*2+ci//7)%len(hm if male else hw)] if race!='african' or not male else ['afro01','short03','short04'][ci%3])+'/*.mhclo')[0]); eb=mhclo(glob.glob(SYS+'eyebrows/eyebrow00%d/*.mhclo'%(1+ci%9))[0]); ey=mhclo(glob.glob(SYS+'eyes/low-poly/*.mhclo')[0]); bald=male and q.rand()<.14; cap=male and q.rand()<.10
    parts=[]
    def fit(c):
        o=obj(os.path.join(c['dir'],c['obj'])); T=np.array(c['verts']); ix=T[:,:3].astype(int); w=T[:,3:6]; of=T[:,6:9]; sx=abs(V[c['x'][0],0]-V[c['x'][1],0])/c['x'][2]; sy=abs(V[c['y'][0],1]-V[c['y'][1],1])/c['y'][2]; sz=abs(V[c['z'][0],2]-V[c['z'][1],2])/c['z'][2]
        P=np.einsum('nk,nkc->nc',w,V[ix])+of*[sx,sy,sz]; W=np.einsum('nk,nkb->nb',np.clip(w,0,1),WB[ix]); W/=np.maximum(W.sum(1,keepdims=True),1e-9); return P,W,o
    skd=SYS+f"skins/{'middleage' if age=='old' else 'young'}_{race}_{g}"; skf=glob.glob(skd+'/*diffuse*.png')[0]; body=[i for i in GI['body']]; dele=cl['dele']|(hr['dele'] if not bald else set()); bf=[i for i in body if not all(v in dele for v in F[i])]
    hue=(.5+q.uniform(-.5,.5)*(q.rand()<.75),q.uniform(.5,1.25),q.uniform(.55,1.25)); hc=[(.9,.9,.9),(.45,.4,.36),(1.6,1.2,.8),(.3,.28,.27)][q.randint(4)] if race=='caucasian' else (.35,.32,.30)
    if age=='old': hc=(2.2,2.2,2.2) if q.rand()<.6 else hc
    items=[('b',V,WB,([F[i] for i in bf],[FT[i] for i in bf],VT),mat('skin',skf,.48,sss=.12))]
    for c,m in [(cl,mat('cl',tex(cl),.85,hsv=hue)),(eb,mat('eb',tex(eb),.8,alpha=True,tint=(.5,.45,.4))),(ey,mat('ey',(glob.glob(SYS+'eyes/materials/brown_eye.png')+glob.glob(SYS+'eyes/materials/*.png'))[0],.15,alpha=True))]+([] if bald else [(hr,mat('hr',tex(hr),.55,alpha=True,tint=hc))]):
        P,W,o=fit(c); items.append((c['obj'],P,W,(o[2],o[3],o[1]),m))
    z0=V[jt['joint-l-ankle']].mean(0)[1]; 
    for po in range(4):
        R={b:np.eye(3) for b in BN}; R['Root']=np.eye(3); up=np.array; lean=ax([1,0,0],q.uniform(-.02,.10)); tw=ax([0,1,0],q.uniform(-.38,.38)); tilt=ax([0,0,1],q.uniform(-.05,.05)); base=tw@lean@tilt
        for b in BN: R[b]=base.copy()
        hd=ax([0,1,0],q.uniform(-.35,.35))@ax([1,0,0],q.uniform(-.10,.12)); 
        for b in('head','neck_01'): R[b]=base@hd
        def d(s,x,y,z): return base@np.array([x*s,y,z],float)
        def aim(b,ch,tgt,s): a=J['lowerarm_'+s]-J['upperarm_'+s] if b=='upperarm' else J['hand_'+s]-J['lowerarm_'+s]; R0=rotab(a,tgt); R[b+'_'+s]=R0; return R0
        for s,sg in(('l',1),('r',-1)):
            if po==0: k=q.rand(); ua=d(sg,.16,-1,.12+.25*k); fa=d(sg,-.35,-.35-.3*k,.9)
            elif po==1: ua=d(sg,.22,-.80,.55); fa=d(sg,-.62,.42+q.uniform(-.1,.2),.72)
            elif po==2: ua=d(sg,.52+q.uniform(-.1,.2),.80,.25); fa=d(sg,.05+q.uniform(-.3,.2),1,.12)
            else:
                if sg>0: ua=d(sg,.28,.10,.95); fa=d(sg,-.30,.95,.30)
                else: ua=d(sg,.18,-1,.25); fa=d(sg,-.30,.1,.9)
            aim('upperarm','l',ua,s); fr=aim('lowerarm','h',fa,s); 
            for b in BN:
                if b.endswith('_'+s) and b.split('_')[0] in('hand','index','middle','ring','pinky','thumb'): R[b]=fr
        for b in BN:
            if b.startswith('clavicle') and po==2: R[b]=base@ax([0,0,1],(.35 if b.endswith('l') else -.35))
        # forward kinematics from pelvis
        X={}; par={b:rig[b]['parent'] for b in BN}
        def pos(b):
            if b in X: return X[b]
            p=par[b]
            if not p or p=='Root' or b=='pelvis': X[b]=J.get(b,V.mean(0)).copy(); return X[b]
            X[b]=pos(p)+R[p]@(J[b]-J[p]); return X[b]
        for b in BN: J.setdefault(b,V.mean(0)); pos(b)
        Tm=np.stack([X[b]-R[b]@J[b] for b in BN]); Rm=np.stack([R[b] for b in BN])
        objs=[]
        for nm,P,W,(f,ft,uv),m in items:
            Q=np.einsum('vb,bij,vj->vi',W,Rm,P,optimize=True)+W@Tm; Q=np.stack([Q[:,0],-Q[:,2],Q[:,1]-z0],-1)/10.0+[0,0,.08]; objs.append(mesh(nm,Q,f,uv,ft,m))
        sc.render.filepath=out+f'c{ci:02d}_{po}.png'; bpy.ops.render.render(write_still=True)
        for o in objs: me=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    for im in list(bpy.data.images): bpy.data.images.remove(im)
    print('done',ci,flush=True)
