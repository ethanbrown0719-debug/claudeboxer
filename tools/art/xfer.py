import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,os,numpy as np; S=where.WORK; import mh,rz,functools; from sculptlib import *
d=np.load(S+'/work/body.npz'); P1=d['p1'].astype(np.float64); q1=d['li1'].reshape(-1,4); T1=np.concatenate([q1[:,[0,1,2]],q1[:,[0,2,3]]]); n1=np.where(d['lt0']==4,4,3); fs1=np.repeat(d['faceset'],n1)
cr=np.load(S+'/work/corr.npz'); hall,vi,B=cr['hall'],cr['vi'],cr['B']; _A=adj(d['li1'],len(P1)); _W=smoother(_A)
# keep smoothing from bridging the lips / lids: remove edges between upper & lower parts via face sets (they are only linked through interior)
hm=np.zeros(len(P1),bool); hm[hall]=True
fall=np.clip((P1[:,2]-1.385)/.05,0,1); fall=fall*fall*(3-2*fall)     # fade morphs out into the neck base
@functools.lru_cache(None)
def raw(name):
    D=mh.conv(mh.target(name)); o=np.zeros_like(P1); o[hall]=np.einsum('nk,nkc->nc',B,D[vi]); return o
def xf(name,it=3,scale=1.04): 
    o=raw(name)*scale; o=smooth(_W,o,it) if it else o; o[~hm]=0; return o*fall[:,None]
def shade(P,views,W=420,H=520,tris=None,col=None,eyes=True):
    t=T1 if tris is None else tris; N=rz.vnormals(P,t); out=[]
    EP=[];ET=[];b=len(P)
    if eyes:
        for s in 'LR':
            q=d['eyeli'+s];lt=d['eyelt'+s]; et,_,_=rz.quads2tris(lt,q); EP.append(d['eye'+s]);ET.append(et+b);b+=len(d['eye'+s])
    PA=np.concatenate([P]+EP); TA=np.concatenate([t]+ET); NA=np.concatenate([N]+[rz.vnormals(e,te-te.min()) for e,te in zip(EP,ET)]) if eyes else N
    for eye,tgt,fov in views:
        v,iw=rz.look(eye,tgt,fov=fov,W=W,H=H)(PA); id,bc,z=rz.raster(v,TA,W,H,iw); n=rz.interp(NA,TA,id,bc); n/=np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-6); p=rz.interp(PA,TA,id,bc); vd=np.array(eye)-p; vd/=np.linalg.norm(vd,axis=-1,keepdims=True)
        im=np.zeros((H,W,3))+.05; m=id>=0; isE=TA[np.maximum(id,0),0]>=len(P); base=np.where(isE[...,None],[.8,.8,.8],[.58,.38,.29]) if col is None else rz.interp(col,TA,id,bc)
        for L,c,s in[((.5,-.75,.75),(1,.97,.92),1.0),((-.8,-.3,.5),(.5,.6,.8),.5),((0,.5,1),(.8,.85,1),.5)]:
            L=np.array(L)/np.linalg.norm(L); nl=np.clip(n@L,0,1); h=L+vd;h/=np.linalg.norm(h,axis=-1,keepdims=True); sp_=np.clip((n*h).sum(-1),0,1)**38; im+=np.where(m[...,None],(base*nl[...,None]+.22*sp_[...,None]*(nl[...,None]>0))*np.array(c)*s,0)
        im=np.where(m[...,None],im+base*.10,im); out.append((np.clip(im/(im*.35+1),0,1)**(1/2.2)*255).astype(np.uint8))
    return np.concatenate(out,1)
HF=((0,-1.5,1.56),(0,-.03,1.555),13.5); HQ=((.95,-1.15,1.58),(0,-.03,1.555),13.5); HS=((1.5,-.05,1.56),(0,-.05,1.555),13.5)
