# tileable micro-detail textures: skin pores/micro-relief, sweat beads, leather grain, canvas weave, satin weave
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,os; import numpy as np; from PIL import Image; from scipy.spatial import cKDTree; from scipy import ndimage as ni
O=where.ROOT+'/assets/tex'; rng=np.random.default_rng(11); N=512
def grid(n=N): y,x=np.mgrid[0:n,0:n]/n; return np.stack([x+.5/n,y+.5/n],-1)
def tile(p): return np.concatenate([p+np.array([i,j]) for i in(-1,0,1) for j in(-1,0,1)])
def relax(n,it=12):   # blue-noise points on the torus (Lloyd by sampling)
    p=rng.random((n,2)); s=rng.random((n*60,2))
    for _ in range(it):
        d,i=cKDTree(tile(p)).query(s); i%=n; acc=np.zeros((n,2)); c=np.bincount(i,minlength=n)[:,None]; dv=s-p[i]; dv-=np.round(dv)
        for k in range(2): acc[:,k]=np.bincount(i,dv[:,k],n)
        p=(p+acc/np.maximum(c,1))%1
    return p
def F(p,g,k=2): d,i=cKDTree(tile(p)).query(g.reshape(-1,2),k=k); return d.reshape(g.shape[:2]+(k,)),i.reshape(g.shape[:2]+(k,))%len(p)
wblur=lambda a,s:ni.gaussian_filter(a,s,mode='wrap')
def nrm(h,s): gx=(np.roll(h,-1,1)-np.roll(h,1,1))*.5*s; gy=-(np.roll(h,-1,0)-np.roll(h,1,0))*.5*s; l=np.sqrt(gx*gx+gy*gy+1); return -gx/l,-gy/l   # green up
def save(n,r,g,b,q=90): Image.fromarray((np.clip(np.stack([r*.5+.5,g*.5+.5,b],-1),0,1)*255+.5).astype(np.uint8)).save(f'{O}/{n}.jpg',quality=q,subsampling=0); print(n,os.path.getsize(f'{O}/{n}.jpg')//1024,'KB')
g=grid()
def warp(g,a,s): 
    n1=wblur(rng.standard_normal((N,N)),s);n2=wblur(rng.standard_normal((N,N)),s); return g+np.stack([n1/n1.std(),n2/n2.std()],-1)*a
# skin: two scales of polygonal micro-relief with pores at some junctions
d1,_=F(relax(700),warp(g,.004,6)); d2,_=F(relax(2600),warp(g,.002,4)); e1=d1[...,1]-d1[...,0]; e2=d2[...,1]-d2[...,0]
h=-np.exp(-(e1/.0048)**2)*1.0-np.exp(-(e2/.0030)**2)*.55; dp,ip=F(relax(420),warp(g,.0015,3),1); r=.0045+.0045*rng.random(420)[ip[...,0]]; pore=np.exp(-(dp[...,0]/r)**2.4); h-=pore*2.3; h+=wblur(rng.standard_normal((N,N)),1.1)*1.1+wblur(rng.standard_normal((N,N)),9)*9*.35; h=wblur(h,.7); nx,ny=nrm(h,1.25); cav=np.clip(.62+h*.22,0,1); save('micro',nx,ny,cav,88)
# beads: non-overlapping domes with random appearance threshold in blue
pts=[];rad=[]; tr=None
for R,n in((.030,16),(.021,46),(.014,150),(.0088,420),(.0055,900)):
    for _ in range(n*14):
        if sum(1 for q in rad if q==R)>=n: break
        c=rng.random(2); 
        if pts:
            dv=np.array(pts)-c; dv-=np.round(dv); 
            if (np.hypot(*dv.T)<np.array(rad)+R*1.12).any(): continue
        pts.append(c);rad.append(R)
pts=np.array(pts);rad=np.array(rad)*rng.uniform(.8,1.1,len(rad)); thr=np.clip(rng.random(len(rad))*.86+.12-(rad<.008)*.0,0,1)
nx=np.zeros((N,N));ny=np.zeros((N,N));b=np.zeros((N,N)); asp=1+rng.random(len(rad))*.35; yy,xx=np.mgrid[0:N,0:N]/N
for c,r,t,a in zip(pts,rad,thr,asp):
    dx=xx-c[0];dx-=np.round(dx);dy=yy-c[1];dy-=np.round(dy); wob=1+.10*np.sin(np.arctan2(dy,dx)*2+t*20)+.06*np.sin(np.arctan2(dy,dx)*3+t*50); q=np.hypot(dx,dy/a)/(r*wob); m=q<1; s=np.where(m,q,0); prof=np.minimum(s*1.05,1)**1.35*.93; an=np.arctan2(-dy/a,dx); nx[m]=(prof*np.cos(an))[m]; ny[m]=(prof*np.sin(an))[m]; b[m]=t
print('beads',len(rad),'coverage',(b>0).mean().round(3)); save('bead',nx,ny,b,93)
# leather: pebbled grain, fine wrinkles
d1,_=F(relax(1500),warp(g,.006,5)); e=d1[...,1]-d1[...,0]; h=np.clip(e/.012,0,1)**.6; cr=np.abs(wblur(rng.standard_normal((N,N)),7)); cr/=cr.std(); h-=np.exp(-(cr/.10)**2)*.35; h=wblur(h,.8)+wblur(rng.standard_normal((N,N)),1.4)*.35; nx,ny=nrm(h,1.6); save('leather',nx,ny,np.clip(.35+.65*h,0,1),88)
# canvas weave (plain weave, slightly irregular)
u=g[...,0]*64;v=g[...,1]*64; wob=wblur(rng.standard_normal((N,N)),10); wob/=wob.std(); u=u+wob*.10; v=v+np.roll(wob,100,0)*.10; cu=np.floor(u);cv=np.floor(v); over=((cu+cv)%2)==0; fu=u-cu-.5;fv=v-cv-.5; hw=np.sqrt(np.clip(1-(fv*1.9)**2,0,1))*(.6+.4*np.cos(fu*np.pi)); hf=np.sqrt(np.clip(1-(fu*1.9)**2,0,1))*(.6+.4*np.cos(fv*np.pi)); h=np.where(over,hw,hf); h=wblur(h,.7)+wblur(rng.standard_normal((N,N)),1.2)*.25; nx,ny=nrm(h,1.5); save('weave',nx,ny,np.clip(.3+.7*h,0,1),86)
s=Image.new('RGB',(2048,512)); [s.paste(Image.open(f'{O}/{n}.jpg'),(i*512,0)) for i,n in enumerate(('micro','bead','leather','weave'))]; s.save(where.WORK+'/work/tiles.png')
