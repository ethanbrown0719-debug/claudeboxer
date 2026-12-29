# splat preview of the body surface: front, side, back with a 5 cm grid. usage: anat_view.py normalmap.jpg out.png
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys, numpy as np
from PIL import Image, ImageDraw
S=where.WORK
_d=None
def data():
    global _d
    if _d is None:
        d=np.load(S+'/work/bk_body.npz'); m=d['mask']; f=lambda k:d[k][m]
        e=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1)
        _d=dict(m=m,p=e(f('pos')),t=e(f('tg')),b=e(f('bt')),nh=e(f('nh')))
    return _d
def views(img,out,grid=True,box=(.98,1.42),sc=1500,light=(.35,.85,.55)):
    d=data(); a=np.asarray(img.convert('RGB')).astype(np.float32)/255; n=a[d['m']]; x=n[:,0]*2-1; y=n[:,1]*2-1; z=np.sqrt(np.maximum(1-x*x-y*y,.02)); nl=np.cross(d['t'],d['b']); s=np.sign((nl*d['nh']).sum(1,keepdims=True)); nl=nl*s
    N=d['t']*x[:,None]+d['b']*y[:,None]+nl*z[:,None]; N/=np.linalg.norm(N,axis=1,keepdims=True); L=np.array(light)/np.linalg.norm(light); p=d['p']; ims=[]
    for ang in (0,-50,-90,180,150):
        t=np.radians(ang); c,si=np.cos(t),np.sin(t); X=p[:,0]*c-p[:,2]*si; Z=p[:,0]*si+p[:,2]*c; Nz=N[:,0]*si+N[:,2]*c; Nx=N[:,0]*c-N[:,2]*si; k=(nl[:,0]*si+nl[:,2]*c>.05)&(p[:,1]>box[0])&(p[:,1]<box[1])&(np.abs(X)<.26)
        W=int(.52*sc); H=int((box[1]-box[0])*sc); px=((X[k]+.26)*sc).astype(int).clip(0,W-1); py=((box[1]-p[k,1])*sc).astype(int).clip(0,H-1)
        sh=np.clip(Nx[k]*L[0]+N[k,1]*L[1]+Nz[k]*L[2],0,1)*.9+.10+.25*np.clip(-Nx[k]*.8+Nz[k]*.2,0,1)**2; col=(np.clip(sh*n[k,2],0,1)**(1/2.0)*235); o=np.argsort(Z[k]); im=np.zeros((H,W),np.float32); im[py[o],px[o]]=col[o]
        from scipy import ndimage as nd
        h=im==0; f=nd.grey_dilation(im,size=3); im[h]=f[h]; I=Image.fromarray(im.astype(np.uint8)).convert('RGB'); D=ImageDraw.Draw(I)
        if grid:
            for q in np.arange(1.0,1.42,.05): D.line([(0,(box[1]-q)*sc),(W,(box[1]-q)*sc)],fill=(90,40,40)); D.text((2,(box[1]-q)*sc),'%.2f'%q,fill=(255,120,120))
            for q in np.arange(-.25,.26,.05): D.line([((q+.26)*sc,0),((q+.26)*sc,H)],fill=(40,40,90))
        ims.append(I)
    W=sum(i.width for i in ims); s=Image.new('RGB',(W,ims[0].height)); x=0
    for i in ims: s.paste(i,(x,0)); x+=i.width
    s.save(out); print(s.size)
if __name__=='__main__': views(Image.open(sys.argv[1]),sys.argv[2],grid=len(sys.argv)<4)
