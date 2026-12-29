# clean photographic base skins: remove baked hair, lid/mouth fringe colour and streaks; bald, evenly lit, tileable to any fighter
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import numpy as np; from PIL import Image; from scipy import ndimage as ni; import os
S=where.WORK; O=where.ROOT+'/assets/skin'; os.makedirs(O,exist_ok=True)
def hairline(p):   # height above the natural hairline in metres (p: rest pos, z-up, facing -y)
    az=np.degrees(np.arctan2(np.abs(p[...,0]),-(p[...,1]+.028))); h=np.interp(az,[0,18,34,46,56,64,72,80,92,104,116,128,145,180],[1.6505,1.6515,1.6475,1.640,1.632,1.606,1.570,1.566,1.592,1.594,1.566,1.532,1.510,1.503]); return p[...,2]-h
def pushpull(img,w,levels=9):   # weighted pyramid fill
    P=[(img*w[...,None],w)]
    for _ in range(levels):
        a,b=P[-1]; h,k=a.shape[0]//2,a.shape[1]//2
        if min(h,k)<2: break
        P.append((a[:h*2,:k*2].reshape(h,2,k,2,3).mean((1,3)),b[:h*2,:k*2].reshape(h,2,k,2).mean((1,3))))
    o=P[-1][0]/np.maximum(P[-1][1],1e-6)[...,None]
    for a,b in P[-2::-1]:
        z=(a.shape[0]/o.shape[0],a.shape[1]/o.shape[1],1); up=ni.zoom(o,z,order=1); c=a/np.maximum(b,1e-6)[...,None]; t=np.clip(b*4,0,1)[...,None]; o=c*t+up*(1-t)
    return o
bh=np.load(S+'/work/bk_head.npz'); bb=np.load(S+'/work/bk_body.npz'); hp=bh['pos'][::2,::2].astype(float); hm=bh['mask'][::2,::2]; bp=bb['pos'][::2,::2].astype(float); bm=bb['mask'][::2,::2]
g=np.load(S+'/work/geo.npz'); H=np.load(S+'/work/mhc_head.npz'); B=np.load(S+'/work/mhc_body.npz'); hl=hairline(hp)
from rz import raster,interp
uv=g['head_uv']; Q=g['head_q']; T=np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]); ch=g['head_ch'].astype(float); id_,bc,_=raster(np.c_[uv[:,0]*1024,(1-uv[:,1])*1024,np.zeros(len(uv))],T,1024,1024); chart=np.where(id_>=0,ch[T[np.maximum(id_,0),0]],-1)
eye=np.minimum(np.linalg.norm(hp-np.array([.03288,-.12143,1.57385]),axis=-1),np.linalg.norm(hp-np.array([-.03288,-.12143,1.57385]),axis=-1))
rng=np.random.default_rng(5); out=[]
for k in ('young_african_male','middleage_african_male','young_caucasian_male','middleage_caucasian_male','young_asian_male','middleage_asian_male'):
    a=H[k].astype(np.float32)/255; main=chart==0; ear=(chart==1)|(chart==2); lum=a.mean(-1)
    skin=main&(hl<-.012)&(eye>.026); ref=np.median(a[skin],0); rl=ref.mean()
    good=main&(hl<-.004)&(eye>.0150)&hm&(a.sum(-1)>.06); lipz=np.exp(-((hp[...,0]/.026)**2+((hp[...,2]-1.508)/.010)**2)); good&=~((lipz>.62)&(np.abs(hp[...,2]-1.5075)<.0022))
    # african photo source has dark hair down the temples/nape -> reject by luminance there
    if 'african' in k: good&=~((hl>-.045)&(lum<rl*.80)); good&=~((hp[...,1]>.0)&(lum<rl*.86))
    w=ni.binary_erosion(good,iterations=2).astype(np.float32); base=pushpull(a,w); f=ni.gaussian_filter(w,2.0)[...,None]*w[...,None]; b=a*f+base*(1-f)
    # soften the fill, then put back fine pigment noise so filled areas match photographed ones
    n=sum(ni.gaussian_filter(rng.standard_normal((1024,1024,1)),(s,s,0))*s*v for s,v in((.8,.020),(2.5,.016),(9,.012))); b=b*(1+n*(1-f)*.9)
    er=a.copy(); el=ear&(lum>np.median(lum[ear])*.72)&(np.abs(a[...,0]-a[...,1])>.045); ew=ni.binary_erosion(el,iterations=1).astype(np.float32); eb=pushpull(a,ew); ef=ni.gaussian_filter(ew,1.5)[...,None]*ew[...,None]; er=a*ef+eb*(1-ef); t=ref/np.maximum(np.median(er[ear],0),1e-3); er=er*(.45+.55*t)   # ears matched to face tone
    c=np.where(main[...,None],b,np.where(ear[...,None],er,0)); pk=(chart==3)|(chart==4); c=np.where(pk[...,None],ref*np.array([1.02,.80,.74]),c); mt=chart==5; mc=np.array([.52,.20,.19]) if rl>.35 else np.array([.36,.15,.14]); c=np.where(mt[...,None],mc,c)
    v=chart>=0; c=pushpull(c,ni.binary_erosion(v,iterations=1).astype(np.float32)); Image.fromarray((np.clip(c,0,1)*255+.5).astype(np.uint8)).save(f'{O}/{k[:-5]}_h.jpg',quality=88,subsampling=0)
    bd=B[k].astype(np.float32)/255; bv=bm&(bd.sum(-1)>.05); r2=np.median(bd[bv],0); bad=(np.abs(bd-r2).sum(-1)>.55)|((bd.mean(-1)<r2.mean()*.62)&(np.abs(bp[...,0])<.2)&(bp[...,2]<1.0)); bw=ni.binary_erosion(bv&~bad,iterations=2).astype(np.float32); bo=pushpull(bd,bw); bf=ni.gaussian_filter(bw,1.5)[...,None]*bw[...,None]; bo=bd*bf+bo*(1-bf); Image.fromarray((np.clip(bo,0,1)*255+.5).astype(np.uint8)).save(f'{O}/{k[:-5]}_b.jpg',quality=86,subsampling=0)
    out.append(np.concatenate([c,bo],0)); print(k,'face ref',(ref*255).astype(int),'body ref',(r2*255).astype(int))
Image.fromarray((np.clip(np.concatenate(out,1),0,1)*255).astype(np.uint8)).resize((2100,700),3).save(S+'/work/sk.png'); os.system('ls -la '+O)
