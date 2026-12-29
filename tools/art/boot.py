# high-top boxing boot (left), modelled around the fighter's own lower leg. rest-space mm, z-up, facing -y
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from gearlib import *; from PIL import Image,ImageDraw,ImageFont; import igl
d=np.load(S+'/work/body.npz'); m1=np.load(S+'/work/l1to3.npy'); P1=np.load(S+'/work/sculpt_b.npz')['P'][m1].astype(float)*1000; q1=d['li1'].reshape(-1,4); T1=np.concatenate([q1[:,[0,1,2]],q1[:,[0,2,3]]]).astype(np.int64)
use=(P1[T1][:,:,0].min(1)>60)&(P1[T1][:,:,2].max(1)<430); T_=T1[use]; vs,inv=np.unique(T_,return_inverse=True); LV=P1[vs]; LT=inv.reshape(-1,3); print('leg patch',LV.shape,LV.min(0),LV.max(0))
lo=np.array([58.,-176.,-14.]); hi=np.array([318.,146.,342.]); h=3.0; ax=[np.arange(lo[i],hi[i]+h,h) for i in range(3)]; G=np.stack(np.meshgrid(*ax,indexing='ij'),-1); sh=G.shape[:3]
D=igl.signed_distance(G.reshape(-1,3),LV,LT.astype(np.int64),sign_type=igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0].reshape(sh); print('sd',D.min(),D.max())
ank=np.array([171.94,54.95]); f_=np.array([.438,-.899]); f_/=np.linalg.norm(f_); l_=np.array([-f_[1],f_[0]]); knee=np.array([138.9,21.3])
X,Y,Z=G[...,0],G[...,1],G[...,2]; s_=(X-ank[0])*f_[0]+(Y-ank[1])*f_[1]
# close over the toes: inflate, blur, deflate in the forefoot, tighter up the leg
toe=sst(20,85,s_)*sst(95,40,Z); Dt=ni.gaussian_filter(D-13,3.6)+13-1.5; Dm=ni.gaussian_filter(D,1.4); base=Dm*(1-toe)+Dt*toe; base=base-(4.2+2.2*sst(110,30,Z)); 
base=smax(base,-(Z-2),6)                       # flat underside
fp=np.min(np.where(Z<46,base,1e3),axis=2); fp=ni.gaussian_filter(fp,1.2)[...,None]*np.ones(sh); arch=6.5*np.exp(-((s_-22)/30)**2)*((X-ank[0])*l_[0]+(Y-ank[1])*l_[1]<8); sole=np.maximum(fp-3.6+arch*.6,np.maximum(-8-Z+1.2*sst(75,140,s_)*0,Z-9)); sole=smax(fp-3.4+arch*.5,np.abs(Z-1.5)-9.0,3.0)
base=smin(base,sole,2.2); base=smax(base,Z-318,5); base=smin(base,np.sqrt(np.maximum(np.abs(Dm-4.2)-1.5,0)**2+(Z-314)**2)-4.0,4)
I0=lambda F,p:ni.map_coordinates(F,[(p[...,i]-lo[i])/h for i in range(3)],order=1,mode='nearest'); B3=ni.spline_filter(base,3); f0=lambda p:ni.map_coordinates(B3,[(p[...,i]-lo[i])/h for i in range(3)],order=3,mode='nearest',prefilter=False)
def loc(p): x,y,z=p[...,0],p[...,1],p[...,2]; k=np.clip((z-75)/373,0,1); cx=ank[0]+(knee[0]-ank[0])*k; cy=ank[1]+(knee[1]-ank[1])*k; s=(x-ank[0])*f_[0]+(y-ank[1])*f_[1]; w=(x-cx)*l_[0]+(y-cy)*l_[1]; r=(x-cx)*f_[0]+(y-cy)*f_[1]; return s,w,r,z
LSP=17.5
def feat(p):
    s,w,r,z=loc(p); front=sst(6,18,np.where(z>90,r,s+0*r)); t=z-s*.62; reg=sst(-14,-8,t)*sst(303,297,z)*front*(np.abs(w)<30)*sst(108,100,s); sol=sst(11.5,9.5,z)
    i=t/LSP; v=i-np.floor(i); a=13.2; dl1=np.abs(w-a*(1-2*v)); dl2=np.abs(w+a*(1-2*v)); lw=2.6; lace=np.maximum(np.clip(1-dl1/lw,0,1),np.clip(1-dl2/lw,0,1))*(np.abs(w)<a+1.5)*reg; over=np.where((np.floor(i)%2)==0,dl1<lw,dl2<lw)*1.
    ev=np.minimum(np.abs(v),np.abs(1-v))*LSP; er=np.hypot(np.abs(w)-(a+3.6),ev); eye=er; tongue=sst(12.4,11.4,np.abs(w))*reg; edge=np.exp(-((np.abs(w)-21.5)/1.0)**2)*reg
    toec=s-88+.0035*w*w*.35; heel=np.minimum(-(s+14)-.10*z,96-z+.25*(s+30)); band=np.abs((z-150)-(-w*0+r*.95))-17                 # side chevron
    return dict(s=s,w=w,r=r,z=z,t=t,reg=reg,sol=sol,lace=lace,over=over,eye=eye,tongue=tongue,edge=edge,toec=toec,heel=heel,band=band)
def fd(p):
    q=feat(p); d=f0(p); s,w,z,r=q['s'],q['w'],q['z'],q['r']; up=1-q['sol']; ln_=lambda a,b:np.exp(-(a/b)**2); d=d+q['tongue']*1.7; d=d-np.sqrt(np.clip(1-(1-np.clip(q['lace'],0,1))**2,0,1))*2.6*(1+.25*q['over']); d=d-(ln_(q['eye']-3.0,.9)*.9-sst(2.4,1.6,q['eye'])*1.3)*q['reg']
    sm=lambda a:ln_(a,.8)*.8*up-ln_(np.abs(a)-2.6,1.6)*.22*up; d=d+sm(q['toec'])*(z>10)+sm(q['band']/1.0)*(np.abs(w)>21.5)*(z>40)+sm(q['heel'])*1.+ln_(z-296,1.0)*.9; st=lambda a,c:ln_(np.abs(a)-2.4,.5)*(np.mod(c,3.4)<2.1); d=d-(st(q['toec'],w)+st(q['band'],z+r)*(np.abs(w)>21.5)*(z>40)+st(q['heel'],z)*1.)*.35*up-(st(np.abs(w)-21.5+2.4,z+0*s)*q['reg'])*.3
    # ankle creases and general softness of thin leather
    n1=noise(np.stack([w*.03,z*.13,s*.03],-1)+4); n2=noise(np.stack([w*.05,z*.26,s*.05],-1)+17); an=np.exp(-((z-105)/42)**2)*up; d=d+(np.exp(-(np.abs(n1)/.20)**2)*1.5+np.exp(-(np.abs(n2)/.22)**2)*.6)*an*(1-q['reg']*.8)+noise(p*.045)*.5*up; n3=noise(np.stack([w*.04,z*.07,s*.10],-1)+29); d=d+np.exp(-(np.abs(n3)/.16)**2)*.9*np.exp(-((s-62)/20)**2)*sst(20,40,z)*up
    rib=(np.mod(z+0*s,3.2)-1.6); d=d+q['sol']*(ln_(rib,.5)*.35)*(z>-4); return d
def mask(p,n):
    q=feat(p); w,z,s,r=q['w'],q['z'],q['s'],q['r']; sol=q['sol']; G=np.clip(sol+(q['toec']>0)*(z>10)*1.+((q['heel']>0))*1.+(z>297)*1.,0,1); stitch=(np.exp(-((np.abs(q['toec'])-2.4)/.5)**2)+np.exp(-((np.abs(q['heel'])-2.4)/.5)**2)*1.)*(np.mod(w+z,3.4)<2.1)*(z>12); B=np.clip((q['lace']>.08)*1.+(q['band']<0)*(np.abs(w)>21.5)*(z>40)*1.+(np.exp(-((q['eye']-3.)/.9)**2)>.5)*q['reg']+stitch*.7,0,1)*(1-sol); G=G*(1-B); R=np.clip(1-G-B,0,1)*(1-.35*q['tongue']); return np.c_[R,G,B]
if __name__=='__main__':
    from skimage.measure import marching_cubes
    v,t,_,_=marching_cubes(base,0,spacing=(h,)*3); v=v+lo; t=t[:,::-1]; import trimesh; tm=trimesh.Trimesh(v,t,process=False); cs=tm.split(only_watertight=False); cs=sorted(cs,key=lambda c:-len(c.vertices)); v,t=np.array(cs[0].vertices),np.array(cs[0].faces); print('mc',len(v),v.min(0),v.max(0)); V,F,uvl,r=remesh_uv(v,t,2600,angle=60); print(r,len(V))
    for _ in range(5): n=nz(grad(f0,V,1.2)); V=V-n*np.clip(f0(V),-3,3)[:,None]
    N0=nz(grad(f0,V,2.0)); vi,U,T=split(V,F,uvl); Xv=V[vi]; N=N0[vi]; fn=np.cross(Xv[T[:,1]]-Xv[T[:,0]],Xv[T[:,2]]-Xv[T[:,0]]); 
    if (fn*N[T[:,0]]).sum()<0: T=T[:,::-1]
    TT,sg=tangents(Xv,N,U,T); W=1024; o,c,m=bake(Xv,N,TT,U,T,W,f0,fd,1,24,mask); print('verts',len(Xv),'coverage',m.mean()); O=where.ROOT+'/assets/'; Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(O+'tex/boot_n.jpg',quality=88,subsampling=0); Image.fromarray((np.clip(c,0,1)*255+.5).astype(np.uint8)).save(O+'tex/boot_c.jpg',quality=86,subsampling=0)
    # skin weights: analytic blend calf / foot / toe
    z,s=Xv[:,2],loc(Xv)[0]; wc=sst(52,128,z+np.clip(-s,0,40)*.0-np.clip(s,0,60)*.35); wt=sst(62,104,s)*(1-wc); wf=1-wc-wt; ww=np.round(np.c_[wc,wf,wt]*255).astype(int); ww[:,1]+=255-ww.sum(1); yup=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1)
    packj(O+'geo/boot.json',pos=(yup(Xv)/1000,'q16'),nrm=(np.round(yup(N)*127),'i8'),uv=(U,'q16'),idx=(T,'u16'),ww=(ww,'u8')); os.system('ls -la '+O+'tex | grep boot')
    ims=[]
    for eye in((620,-560,260),(-420,-640,330),(520,620,240)):
        w,hh=520,620; pr,iw=rz.look(eye,(195,-30,155),up=(0,0,1),fov=26,W=w,H=hh)(Xv); id_,b,_=rz.raster(pr,T,w,hh,iw); mm=id_>=0; uu=rz.interp(U.astype(np.float32),T,id_,b); ii=(np.clip((1-uu[...,1])*W,0,W-1).astype(int),np.clip(uu[...,0]*W,0,W-1).astype(int)); no=o[ii]; cc=c[ii]; n=nz(rz.interp(N.astype(np.float32),T,id_,b)); tt=nz(rz.interp(TT.astype(np.float32),T,id_,b)); bb=np.cross(n,tt); nx=no[...,0]*2-1; ny=no[...,1]*2-1; nn=nz(tt*nx[...,None]+bb*ny[...,None]+n*np.sqrt(np.clip(1-nx**2-ny**2,.05,1))[...,None]); P=rz.interp(Xv.astype(np.float32),T,id_,b); vd=nz(np.array(eye)-P); L=nz(np.array([.3,-.5,.8])); alb=cc[...,:1]*[.75,.75,.76]+cc[...,1:2]*[.05,.05,.06]+cc[...,2:3]*[.6,.03,.03]; dl=np.clip(nn@L,0,1); H=nz(L+vd); sp=np.clip((nn*H).sum(-1),0,1)**40; im=alb*(dl*1.0+.2)[...,None]*no[...,2:3]+.18*sp[...,None]*no[...,2:3]; ims.append(np.where(mm[...,None],np.clip(im,0,1)**(1/2.2),.12))
    Image.fromarray((np.concatenate(ims,1)*255).astype(np.uint8)).save(S+'/work/bt.png')
