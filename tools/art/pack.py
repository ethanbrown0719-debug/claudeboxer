import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; S=where.WORK; import rz
d=np.load(S+'/work/hbm.npz'); z=np.load(S+'/work/uvslim.npz'); uv=z['uv'].copy(); ch=z['chart']; P=d['p0'].astype(float); lt=d['lt0'];li=d['li0']; lch=np.repeat(ch,lt); LP=P[li]
def orient(m,sel=None,axis=2):
    U=uv[m]; s=np.ones(len(U),bool) if sel is None else sel; A=U[s]; k=np.linalg.svd(A-A.mean(0),full_matrices=False)[2][0]
    if np.corrcoef(A@k,LP[m][s][:,axis])[0,1]<0:k=-k
    U=np.stack([U@np.array([k[1],-k[0]]),U@k],1); return U
def fixmirror(U,x):   # keep positive orientation: area sign must stay + ; here just center
    return U-U.min(0)
out={}
m=lch==0; h=LP[m]; U=orient(m,(np.abs(h[:,0])<1.2e-3)&(h[:,1]<-.05)); nose=np.argmin(h[:,1]+10*np.abs(h[:,0])); 
print('x corr',np.corrcoef(U[:,0],h[:,0])[0,1]); c=U[nose]+[0,.018]; q=U-c; r=np.hypot(*q.T)[:,None]; U=c+q*(1+.75*np.exp(-(r/.105)**2)); out[0]=U-U.min(0); print('head',np.ptp(U,0))
for c in range(1,11):
    m=lch==c; U=orient(m) if c in(6,7,8,9,10) else uv[m]; out[c]=U-U.min(0); print(c,np.ptp(U,0).round(3))
np.save(S+'/work/packin.npy',out,allow_pickle=True)
def tris(m): pass
place={}  # chart -> (atlas,x,y,scale)
hw,hh=np.ptp(out[0],0); pad=.008
sh=(1-2*pad)/hw; 
place[0]=(0,pad,1-pad-hh*sh,sh)
rest=1-2*pad-hh*sh; print('head scale',sh,'remaining strip',rest)
ew,eh=np.ptp(out[1],0); se=min((rest-pad)/eh,.24/ew); x=pad
for c in(1,2): place[c]=(0,x,pad,se); x+=np.ptp(out[c],0)[0]*se+pad
mw,mh=np.ptp(out[5],0); sm=min((rest-pad)/mh,.22/mw); place[5]=(0,x,pad,sm); x+=mw*sm+pad
for c in(3,4): w,hh_=np.ptp(out[c],0); s_=min((rest-pad)/hh_,.12/w); place[c]=(0,x,pad,s_); x+=w*s_+pad
print('strip used x',x)
# body atlas
tw,th=np.ptp(out[6],0); aw,ah=np.ptp(out[7],0); lw,lh=np.ptp(out[9],0)
st=.80; place[6]=(1,pad,1-pad-th*st,st); X=pad+tw*st+pad; W=1-X-pad; sa=min((W-pad)/2/aw,.5/ah); 
place[7]=(1,X,1-pad-ah*sa,sa); place[8]=(1,X+aw*sa+pad,1-pad-ah*sa,sa); remh=1-3*pad-ah*sa; sl=min((W-pad)/2/lw,remh/lh); place[9]=(1,X,pad,sl); place[10]=(1,X+lw*sl+pad,pad,sl)
print('scales torso',st,'arm',sa,'leg',sl)
res=np.zeros_like(uv)-1; atlas=np.full(len(ch),-1)
for c,(a,x,y,s) in place.items(): res[lch==c]=out[c]*s+[x,y]; atlas[ch==c]=a
np.savez(S+'/work/uvfinal.npz',uv=res,atlas=atlas,chart=ch)
from PIL import Image,ImageDraw
W=900;im=Image.new('RGB',(W*2,W),(20,22,28));dr=ImageDraw.Draw(im);stt=np.r_[0,np.cumsum(lt)];col=np.random.default_rng(2).integers(90,255,(20,3))
for f in range(len(lt)):
    if atlas[f]>=0: dr.polygon([((a+atlas[f])*W,W-b*W) for a,b in res[stt[f]:stt[f+1]]],outline=tuple(int(c) for c in col[ch[f]]))
im.save(S+'/work/uvp.png'); tv,tl,tf=rz.quads2tris(lt,li); k=atlas[tf]>=0; a=res[tl[k]]; ar=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0]); print('neg area by chart',{int(c):int(((ar<0)&(ch[tf[k]]==c)).sum()) for c in range(11)})
