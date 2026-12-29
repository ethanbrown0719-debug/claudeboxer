# Sculpts lean-athlete muscle relief into the baked body normal map: a height field in rest space, differentiated along the tangent frame.
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys, time, numpy as np
from PIL import Image
from scipy import ndimage as nd
S=where.WORK; 
import anat_view as av
t0=time.time(); D=av.data(); m=D['m']; P=D['p'].astype(np.float32); T=D['t'].astype(np.float32); B=D['b'].astype(np.float32); NH=D['nh'].astype(np.float32)
def vn(q,seed):
    r=np.random.default_rng(seed).random((32,32,32)).astype(np.float32); i=np.floor(q).astype(np.int32); f=(q-i).astype(np.float32); f=f*f*(3-2*f); i&=31; o=0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1): o=o+r[(i[:,0]+dx)&31,(i[:,1]+dy)&31,(i[:,2]+dz)&31]*(f[:,0] if dx else 1-f[:,0])*(f[:,1] if dy else 1-f[:,1])*(f[:,2] if dz else 1-f[:,2])
    return o*2-1
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); ga=lambda x,w:np.exp(-(x/w)**2); lut=lambda x,X,Y:np.interp(x,X,Y)
def seg(ax,y,a,b):   # signed distance to a 2D line a-b and the position along it
    d=np.array(b)-np.array(a); L=np.hypot(*d); d=d/L; u=(ax-a[0])*d[0]+(y-a[1])*d[1]; v=(ax-a[0])*-d[1]+(y-a[1])*d[0]; return v,u/L
def arm(q):   # position along upper arm / forearm and angle round it (0 = outward, + = front, - = back)
    s=np.sign(q[:,0]); ax=np.abs(q[:,0]); X=np.stack([ax,q[:,1],q[:,2]],1); out=[]
    for a,b in (((.163,1.363,-.006),(.294,1.0905,-.004)),((.294,1.0905,-.004),(.376,.8816,.0635))):
        a=np.array(a,np.float32); b=np.array(b,np.float32); d=b-a; L=np.linalg.norm(d); d/=L; r=X-a; t=(r@d)/L; r=r-(r@d)[:,None]*d; e1=np.array([d[1]*-1,d[0],0]); e1=np.array([-d[1],d[0],0],np.float32); e1/=np.linalg.norm(e1); e2=np.cross(d,e1); e2=e2 if e2[2]>0 else -e2; out+=[t,np.degrees(np.arctan2(r@e2,r@e1)),np.linalg.norm(r,axis=1)]
    return out
def H(q0):
    w=np.stack([vn(q0*22,1),vn(q0*22+5,2),vn(q0*22+9,3)],1)*.0030+np.stack([vn(q0*60,4),vn(q0*60+5,5),vn(q0*60+9,6)],1)*.0011; q=q0+w; sx=np.sign(q0[:,0]); ax=np.abs(q[:,0]); y=q[:,1]; z=q[:,2]; h=np.zeros(len(q),np.float32); var=.80+.35*vn(q0*13,7)
    onT=ss(.02,-.02,np.abs(q0[:,0])-lut(y,[1.0,1.1,1.2,1.26,1.33,1.40],[.24,.21,.185,.165,.175,.19]))   # torso, not arm
    F=onT*ss(-.005,.035,z); Bk=onT*ss(.012,-.03,z)
    # --- rectus abdominis: three rows above the belt, one below
    yo=y+sx*.0052*np.sin(y*31.+.7)+.0075*(ax/.06)**2-.0035*np.sin(ax*70); rows=[1.181,1.140,1.097,1.052,1.006]; wid=lut(y,[1.0,1.05,1.10,1.15,1.19],[.052,.060,.064,.061,.050]); inA=F*ss(1.190,1.172,y)*ss(.99,1.02,y)
    pk=0
    for a,b,k in zip(rows[1:],rows[:-1],(1.,1.,.92,.7)):
        v=(yo-(a+b)/2)/((b-a)/2); u=(ax-wid*.53)/(wid*.485); r4=(np.abs(u)**2.7+np.abs(v)**2.7)**(1/2.7); pk=pk+k*np.clip(1-r4**2.3,0,1)
    h+=inA*pk*.0040*var
    h-=F*ga(ax,.0075)*.0012*ss(1.02,1.05,y)*ss(1.20,1.17,y)
    h-=F*ga(ax-wid*1.10,.0140)*.0026*ss(1.0,1.03,y)*ss(1.185,1.15,y)            # semilunar line
    # costal arch under the chest
    v,u=seg(ax,y,(.012,1.186),(.118,1.105)); arch=v-.012*np.sin(np.clip(u,0,1)*3.14); h+=F*(ga(arch-.006,.010)*.0022-ga(arch+.008,.008)*.0018)*ss(-.02,.18,u)*ss(1.08,.80,u)
    # --- serratus anterior and external oblique, on the side wall
    th=np.degrees(np.arctan2(z+.012,ax)); side=onT*ss(-14,8,th)*ss(66,48,th)
    for i,(yc,a0,a1,k) in enumerate(((1.232,2,34,.8),(1.200,4,44,1.),(1.168,6,50,1.),(1.137,8,54,.85))):
        c=yc-(th-20)*.00062+.004*np.sin(th*.09+i); wv=lut(th,[a0-14,a0+8,a1-6,a1+6],[.006,.0112,.0098,.0035]); d=(y-c)/wv; h+=side*k*np.clip(1-d*d,0,1)**1.3*.0034*var*ss(a0-16,a0,th)*ss(a1+7,a1-5,th)
    ob=onT*ss(8,24,th)*ss(72,58,th)*ss(1.030,1.05,y)*ss(1.150,1.120,y); st=np.sin((y*1.0+ (ax-.1)*1.15+z*.55)*2*np.pi/.0155+vn(q0*40,8)*1.4); h+=ob*st*.00016*(.6+.5*vn(q0*30,9))
    v,u=seg(ax,y,(.140,1.075),(.062,1.000)); h+=onT*ss(-20,20,th)*(ga(v+.010,.015)*.0028-ga(v-.007,.011)*.0024)*ss(-.15,.1,u)*ss(1.15,.9,u)   # hip crest line
    # --- chest: two heads, sternal fibres, crisp lower border
    pc=F*ss(1.185,1.215,y)*ss(1.375,1.35,y)*ss(.165,.140,ax); v,u=seg(ax,y,(.010,1.338),(.150,1.268)); h-=pc*ga(v-.004*np.sin(u*4),.0085)*.0008*ss(0,.12,u)*ss(1.05,.7,u)
    an=np.arctan2(y-1.262,ax-.178+1e-6); h+=pc*np.sin(an*62+vn(q0*34,10)*1.5)*.00012*ss(.095,.025,ax)*(1+.4*vn(q0*25,11)); h-=F*ga(ax,.0085)*.0022*ss(1.20,1.23,y)*ss(1.36,1.33,y)
    v,u=seg(ax,y,(.098,1.372),(.166,1.262)); h-=ss(-.03,.03,z)*ga(v,.0135)*.0034*ss(-.05,.15,u)*ss(1.1,.85,u)      # groove between shoulder and chest
    # --- shoulder and arm
    t,f,r,t2,f2,r2=arm(q); A=ss(-.10,.04,t)*ss(1.06,.98,t)*ss(.115,.09,r)*(1-onT*ss(.02,-.12,t)); de=A*ss(.60,.44,t+np.abs(f-2)*.0016)
    for fc,k in ((36,1.),(-34,1.15)): h-=de*ga(f-fc*(1-.45*np.clip(t,0,.5)/.5),12)*.0019*k*ss(-.08,.06,t)
    h+=de*(ga(f,17)*.0016+ga(f-62,18)*.0012+ga(f+62,18)*.0014); h+=de*np.sin(f*.30+vn(q0*30,12)*2.2)*.00010
    e=t-(.565-np.abs(f-2)*.0032); h-=A*ga(e,.045)*.0026*ss(78,50,np.abs(f-2))                                          # lower point of the deltoid
    up=A*ss(.40,.52,t); h-=up*ga(f-22-14*(t-.5),12)*.0030*ss(1.0,.86,t); h-=up*ga(f+24+10*(t-.5),12)*.0022*ss(1.0,.86,t)     # brachialis strip between biceps and triceps
    h+=A*ga(f-88,34)*ga(t-.64,.20)*.0040
    tr=A*ss(-20,-50,f)*ss(.30,.44,t); U=(t-.86)-((f+92)/46)**2*-.26; h-=tr*ga(U,.050)*.0026*ss(.98,.90,t); h+=tr*(ga(f+58,20)*ga(t-.56,.17)+ga(f+128,22)*ga(t-.54,.18))*.0034; h-=tr*ga(f+94,9)*.0020*ss(.80,.62,t)
    fo=ss(-.02,.06,t2)*ss(.94,.80,t2)*ss(.075,.055,r2)*ss(.98,1.02,t); ff=f2+t2*46; h+=fo*(ga(ff-52,20)*ga(t2-.20,.22)*.0030-ga(ff-22,7)*.0022*ss(.75,.5,t2)-ga(ff+18,7)*.0018-ga(ff+56,7)*.0016+np.sin(ff*.24+vn(q0*30,13)*2.)*.00016)
    # --- back
    h+=Bk*(np.clip(1-((ax-.034)/.021)**2,0,1)**.8*.0044*ss(1.24,1.12,y)*ss(.97,1.0,y)-ga(ax-.059,.0130)*.0022*ss(1.20,1.10,y)); h-=Bk*ga(ax,.0075)*.0020*ss(1.0,1.03,y)*ss(1.38,1.34,y)
    v,u=seg(ax,y,(.010,1.135),(.098,1.335)); tz=v+.010*np.sin(np.clip(u,0,1)*3.14); h-=Bk*ga(tz,.0125)*.0022*ss(.0,.2,u)*ss(1.05,.85,u); h+=Bk*ga(tz-.020,.018)*.0016*ss(.0,.2,u)*ss(1.05,.85,u)   # lower trapezius edge
    v,u=seg(ax,y,(.040,1.030),(.158,1.160)); la=v-.016*np.sin(np.clip(u,0,1)*3.14); h-=Bk*ga(la,.0145)*.0032*ss(-.05,.12,u)*ss(1.15,.9,u); h+=Bk*ga(la-.018,.018)*.0022*ss(-.05,.12,u)*ss(1.15,.9,u)      # latissimus edge
    ls=Bk*ss(.062,.085,ax)*ss(1.24,1.21,y)*ss(1.06,1.10,y); h+=ls*np.sin((y*.95-ax*1.05)*2*np.pi/.0175+vn(q0*36,14)*2.2)*.00005
    v,u=seg(ax,y,(.064,1.262),(.158,1.300)); h+=Bk*(ga(v-.006,.0150)*.0026-ga(v+.013,.0095)*.0018-ga(v-.026,.0095)*.0014)*ss(-.05,.15,u)*ss(1.05,.85,u)                                                 # infraspinatus over teres major
    v,u=seg(ax,y,(.070,1.222),(.160,1.262)); h+=Bk*ga(v,.0130)*.0022*ss(-.05,.15,u)*ss(1.05,.85,u)
    v,u=seg(ax,y,(.050,1.345),(.150,1.372)); h-=Bk*ga(v+.004,.0075)*.0018*ss(0,.2,u)*ss(1.05,.85,u)
    # --- legs under the trunks: teardrop, outer sweep, calf heads
    leg=ss(.64,.60,y); lx=ax-lut(y,[.26,.45,.60],[.156,.139,.120]); lz=z-lut(y,[.26,.45,.60],[-.036,-.020,-.012]); g2=np.degrees(np.arctan2(lz,lx)); fr=leg*ss(0,60,g2)*ss(180,120,g2)
    h+=leg*(ga(np.hypot(lx+.040,(y-.525)*.62)-.0,.030)*ss(0,.03,lz)*.0040+ga(np.hypot(lx-.040,(y-.555)*.55),.034)*ss(-.01,.02,lz)*.0032); h-=leg*ga(lx+.004,.010)*ss(.01,.03,lz)*ss(.50,.53,y)*.0020
    cb=leg*ss(.0,-.02,lz)*ss(.44,.40,y); h+=cb*(ga(lx-.026,.021)*ga(y-.345,.060)+ga(lx+.026,.021)*ga(y-.330,.066))*.0050; h-=cb*ga(lx,.007)*.0030*ss(.24,.30,y)
    return h.astype(np.float32)
from multiprocessing import get_context
gain=float(sys.argv[1]) if len(sys.argv)>1 else 1.; e=.0011; rng=.011; OFF=[(0,0),(e,0),(-e,0),(0,e),(0,-e),(rng,0),(-rng,0),(0,rng),(0,-rng)]; K=np.array_split(np.arange(len(P)),24)
def job(j): i,k=j; a,b=OFF[i]; s=K[k]; return H(P[s]+T[s]*a+B[s]*b)
with get_context('fork').Pool() as pool: R=pool.map(job,[(i,k) for i in range(9) for k in range(24)],chunksize=1)
h0,a1,a2,b1,b2,c1,c2,d1,d2=[np.concatenate(R[i*24:i*24+24]) for i in range(9)]; dt=(a1-a2)/(2*e); db=(b1-b2)/(2*e); lap=(c1+c2+d1+d2)/4-h0
a=np.asarray(Image.open(S+'/work/body_n0.jpg').convert('RGB')).astype(np.float32)/255; n=a[m]; x=n[:,0]*2-1; y=n[:,1]*2-1; z=np.sqrt(np.maximum(1-x*x-y*y,.04)); lim=lambda v:np.tanh(v/.75)*.75
x-=lim(dt*gain)*z; y-=lim(db*gain)*z; l=1/np.sqrt(x*x+y*y+z*z); cav=np.clip(n[:,2]*np.clip(1-lap*gain*190,.62,1.06),0,1)
o=np.zeros(a.shape,np.float32); o[...,:2]=.5; o[...,2]=1; o[m]=np.stack([x*l*.5+.5,y*l*.5+.5,cav],1)
def dilate(o,k,n):
    k=k.copy(); o=o.copy()
    for _ in range(n):
        w=nd.uniform_filter(k.astype(np.float32),3); s=np.stack([nd.uniform_filter(o[...,c]*k,3) for c in range(3)],-1); f=(~k)&(w>0); o[f]=s[f]/w[f][:,None]; k|=f
    return o
im=Image.fromarray((np.clip(dilate(o,m,10),0,1)*255+.5).astype(np.uint8)); im.save(S+'/work/body_n1.png'); im.save(where.ROOT+'/assets/tex/body_n.jpg',quality=93,subsampling=0,optimize=True); av.views(im,S+'/work/m.png',grid=False); print('max slope',np.percentile(np.hypot(dt,db),[50,95,99.5]).round(3),round(time.time()-t0,1),'s')
