# shared normal/AO + mask maps, with pore / lip / wrinkle micro detail computed per texel
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from sculptlib import *; import time; from PIL import Image; from scipy.spatial import cKDTree; from scipy import ndimage as nd
part=sys.argv[1]; OUT=where.ROOT+'/assets/tex/'; t0=time.time(); z=np.load(S+f'/work/bk_{part}.npz'); mk=z['mask']; p=z['base'][mk].astype(np.float64); ts=z['ts'].copy(); R=mk.shape[0]; rng=np.random.default_rng(5)
tg,bt=z['tg'][mk],z['bt'][mk]; nh=z['nh'][mk]
g=lambda c,s:np.exp(-(((p-np.array(c))/np.array(s))**2).sum(1)); gs=lambda c,s:g(c,s)+g([-c[0],c[1],c[2]],s)
def vnoise(q,seed):   # value noise, trilinear
    r=np.random.default_rng(seed).random((64,64,64),np.float32); i=np.floor(q).astype(int); f=(q-i).astype(np.float32); f=f*f*(3-2*f); i&=63; o=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1): o=o+r[(i[:,0]+dx)&63,(i[:,1]+dy)&63,(i[:,2]+dz)&63]*(f[:,0] if dx else 1-f[:,0])*(f[:,1] if dy else 1-f[:,1])*(f[:,2] if dz else 1-f[:,2])
    return o*2-1
if part=='head':
    c=np.load(S+'/work/mhc_head.npz')['middleage_caucasian_male'].astype(np.float32)/255; red=(c[...,0]-c[...,1]); red=nd.zoom(red,2,order=1)[mk]; lipz=np.clip(1-np.hypot(p[:,0]/.034,(p[:,2]-1.5015)/.016)**4,0,1)*(p[:,1]<-.115); lip=np.clip((red-.27)/.07,0,1)*lipz
    pore=np.clip(1.25*gs((.016,-.15,1.545),(.013,.02,.016))+.95*gs((.036,-.125,1.535),(.022,.03,.022))+.6*g((0,-.13,1.62),(.05,.05,.03))+.75*g((0,-.14,1.475),(.026,.03,.016))+.16,0,1.3)*(1-lip)
    pore*=np.clip(1-gs((.033,-.128,1.573),(.017,.03,.010)),0,1)
    # pore centres on the surface: sample texels
    sel=rng.random(len(p))<.085; ctr=p[sel]; ctr=ctr+rng.normal(size=ctr.shape)*.00006; tr=cKDTree(ctr); D,k=tr.query(p,k=1); sz=(.00034+.00024*rng.random(len(ctr)))[k]; dep=(.35+.9*rng.random(len(ctr))**2)[k]
    prof=-np.exp(-(D/sz)**2)*dep*.000105*pore
    def H(q):
        h=np.zeros(len(q)); 
        # lip creases: radial-ish vertical lines with wobble
        w=vnoise(q*[260,260,260],3); h+=lip*.00011*(np.abs(vnoise(np.c_[q[:,0]*1050+w*1.1,q[:,1]*90,q[:,2]*150],4))-.4)
        # forehead lines, crow's feet, under-eye creases (faint)
        fh=np.exp(-((q[:,2]-1.628)/.024)**2)*np.exp(-(q[:,0]/.042)**2)*(q[:,1]<-.08); wv=vnoise(q*[45,45,60],6)*.0024; h+=-fh*.00016*np.clip(np.cos((q[:,2]+wv)*2*np.pi/.0098),.55,1)*1.0
        cf=gs((.0545,-.108,1.5735),(.011,.02,.012)); an=np.arctan2(q[:,2]-1.5735,np.abs(q[:,0])-.041)+vnoise(q*150,7)*.12; h+=-cf*.00017*np.clip(np.cos(an*11),.5,1)
        ue=gs((.034,-.125,1.5595),(.013,.02,.0045)); h+=-ue*.00012*np.clip(np.cos((q[:,2]+vnoise(q*120,8)*.0012)*2*np.pi/.0031),.4,1)
        h+=.000022*vnoise(q*1400,9)+.000030*vnoise(q*620,10); return h
else:
    lip=np.zeros(len(p)); prof=0
    def H(q):
        h=.000040*vnoise(q*560,9)+.00005*vnoise(q*240,10); return h
e=.00016 if part=='head' else .0004; h0=H(p); dt=(H(p+tg*e)-h0)/e; db=(H(p+bt*e)-h0)/e
if part=='head':   # pores: gradient by re-evaluating the distance field
    def pr(q): Dq=np.linalg.norm(q-ctr[k],axis=1); return -np.exp(-(Dq/sz)**2)*dep*.000105*pore
    dt+=(pr(p+tg*e)-pr(p))/e; db+=(pr(p+bt*e)-pr(p))/e
q=ts[mk]; q[:,0]-=np.clip(dt,-.6,.6)*q[:,2]; q[:,1]-=np.clip(db,-.6,.6)*q[:,2]; q[:,2]=np.maximum(q[:,2],.2); q/=np.linalg.norm(q,axis=1,keepdims=True)
cav=z['cav'][mk]; ao=np.clip(z['ao'][mk],0,1); aol=np.clip(z['aol'][mk],0,1); cv=np.clip(1+cav[:,0]*900,.55,1.12); A=np.clip(ao**.9*.75+aol*.25,0,1)*np.clip(cv,0,1); 
if part=='head': A*=1+np.clip(prof/.0001,-1,0)*.28
o=np.zeros((R,R,3),np.float32); o[...,:2]=.5; o[...,2]=1; o[mk]=np.c_[q[:,0]*.5+.5,q[:,1]*.5+.5,A]; o=rz.dilate(o,mk,14); Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(OUT+part+'_n.jpg',quality=93,subsampling=0,optimize=True)
# mask: R thickness/translucency, G oil (specular/sweat zones), B cavity-ish micro occlusion for diffuse
th=np.exp(-z['th'][mk]/.011); 
if part=='head': th=np.clip(th*1.25+gs((.078,-.036,1.555),(.012,.02,.026))*.55,0,1); oil=np.clip(.42+.5*g((0,-.15,1.55),(.022,.03,.03))+.42*g((0,-.13,1.62),(.05,.05,.025))+.25*g((0,-.14,1.475),(.02,.03,.012))+.2*gs((.04,-.12,1.555),(.02,.03,.012))+.14*vnoise(p*150,21)+.08*vnoise(p*420,22),0,1)
else: oil=np.clip(.45+.18*np.exp(-((p[:,0])/.05)**2)*(p[:,1]<0)+.16*vnoise(p*60,21)+.1*vnoise(p*190,22),0,1)
m2=np.zeros((R,R,3),np.float32); m2[mk]=np.c_[th,oil,lip if part=='head' else np.clip(cav[:,1]*120+.5,0,1)]; m2=rz.dilate(m2,mk,14); im=Image.fromarray((np.clip(m2,0,1)*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS); im.save(OUT+part+'_m.jpg',quality=90,subsampling=0,optimize=True)
np.savez(S+f'/work/lip_{part}.npz',lip=lip.astype(np.float32)); print(part,round(time.time()-t0,1))
