# pack fighter geometry -> assets/geo/fighter.json   (base64(deflate) typed arrays; frame converted to Y-up, facing +Z)
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,json,zlib,base64,os; import numpy as np
S=where.WORK; O=where.ROOT+'/assets/geo'; os.makedirs(O,exist_ok=True)
g=np.load(S+'/work/geo.npz'); r=np.load(S+'/work/rig2.npz'); r0=np.load(S+'/work/rig0.npz'); mo=np.load(S+'/work/morphs.npz'); li=np.load(S+'/work/lids.npz'); m1=np.load(S+'/work/l1to3.npy'); P1=np.load(S+'/work/sculpt_b.npz')['P'][m1].astype(float); d=np.load(S+'/work/body.npz')
yup=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)
A={}; M={}
def put(n,a,t,planar=True,delta=False,**kw):   # planar byte layout + optional delta coding compress far better
    a=np.asarray(a); f=a.reshape(len(a),-1); x=f.T if planar else f
    if delta: x=np.diff(x.astype(np.int64),axis=-1,prepend=0)
    dt={'u8':np.uint8,'i8':np.int8,'u16':np.uint16,'i16':np.int16,'u32':np.uint32}[t]; x=x.astype(np.int64).astype(dt) if not delta else (x.astype(np.int64)&(0xffff if t=='u16' else 0xff)).astype(dt)
    b=x.tobytes(); 
    if dt().itemsize==2: b=np.frombuffer(b,np.uint8).reshape(-1,2).T.tobytes()     # split hi/lo bytes
    z=zlib.compress(b,9); A[n]=dict(t=t,n=int(f.shape[0]),c=int(f.shape[1]),dl=int(delta),d=base64.b64encode(z).decode(),**kw); return len(z)
def quant(n,a,bits=16,delta=False):
    lo,hi=a.min(0),a.max(0); s=np.maximum(hi-lo,1e-9)/(2**bits-1); return put(n,np.round((a-lo)/s),'u16' if bits>8 else 'u8',delta=delta,o=[round(float(x),7) for x in lo],s=[float(f'{x:.9g}') for x in s])
def snorm(n,a):
    s=float(np.abs(a).max())/127; return put(n,np.round(a/s),'i8',s=float(f'{s:.9g}'))
sz={}
# --- shared per L1 vertex
P=yup(P1); sz['pos']=quant('pos',P); W=r['W'].copy()
names=[str(x) for x in r0['names']]; hi=names.index('head'); fsv=np.zeros(len(P1),bool); q1=d['li1'].reshape(-1,4); fs1=np.repeat(d['faceset'],np.where(d['lt0']==4,4,3)); fsv[np.unique(q1[np.isin(fs1,[22,4,5,2,3,7,8])])]=1
zp=np.interp(P1[:,1],[-.10,-.05,.07],[1.450,1.462,1.505]); t=np.clip((P1[:,2]-zp+.050)/.054,0,1); wh=t*t*(3-2*t); up=(P1[:,2]>1.38)&(np.abs(P1[:,0])<.10+.4*np.clip(P1[:,2]-1.44,0,1)); wh=np.where(up,wh,0); wh=np.where(fsv&(P1[:,2]>zp-.012),1,wh); rest=W.copy(); rest[:,hi]=0; z0=rest.sum(1,keepdims=True); rest=np.where(z0>1e-4,rest/np.maximum(z0,1e-4),np.eye(W.shape[1])[names.index('neck')]); W=np.where(up[:,None],rest*(1-wh)[:,None]+np.eye(W.shape[1])[hi]*wh[:,None],W)
ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); w/=w.sum(1,keepdims=True); q=np.floor(w*255+1e-6).astype(int); q[:,0]+=255-q.sum(1); sz['wi']=put('wi',ix,'u8'); sz['ww']=put('ww',q,'u8'); sz['cor']=quant('cor',yup(r['CR']),12); sz['mk']=put('mk',np.round(np.clip(r['mk'],0,1)*255)[:,None],'u8')
n0=len(d['p0'])
for part in ('head','body','ext'):
    v=g[part+'_v']; uv=g[part+'_uv'].copy(); Q=g[part+'_q']; bf=g[part+'_bf']; ch=g[part+'_ch']
    sz[part+'_v']=put(part+'_v',v[:,None],'u16',delta=True); sz[part+'_uv']=quant(part+'_uv',np.clip(uv,0,1) if part!='ext' else uv,16)
    # order quads by base face -> good locality. LOD quads from the four child quads sharing a base face
    o=np.argsort(bf,kind='stable'); Q=Q[o]; bf=bf[o]; sz[part+'_q']=put(part+'_q',Q,'u16',delta=True)
    cnt=np.bincount(bf); L=[]
    st=np.r_[0,np.where(np.diff(bf))[0]+1]; 
    for s_ in st:
        k=cnt[bf[s_]]; ch4=Q[s_:s_+k]; isb=v[ch4]<n0; 
        if (isb.sum(1)==1).all(): c=ch4[np.arange(k),isb.argmax(1)]; L.append(np.r_[c,c[-1]] if k==3 else c[:4])
    L=np.array(L); X=P[v]; n=np.cross(X[L[:,1]]-X[L[:,0]],X[L[:,2]]-X[L[:,0]]); q4=Q[st]; n1=np.cross(X[q4[:,1]]-X[q4[:,0]],X[q4[:,2]]-X[q4[:,0]]); ag=(np.einsum('ij,ij->i',n,n1[:len(n)])>0).mean() if len(n)==len(q4) else -1
    sz[part+'_l']=put(part+'_l',L,'u16',delta=True); sz[part+'_ch']=put(part+'_ch',ch[:,None],'u8'); print(part,'verts',len(v),'quads',len(Q),'lod',len(L),'winding agree',round(float(ag),3))
# --- morphs
hv=np.where(sum(np.abs(mo[k]).max(1) for k in mo.files if k[:3] in('id_','ex_'))>2e-5)[0]; put('mv',hv[:,None],'u16',delta=True); print('morph verts',len(hv))
idn=[k[3:] for k in mo.files if k[:3]=='id_']; exn=[k[3:] for k in mo.files if k[:3]=='ex_']; sz['id']=sum(snorm('id_'+k,yup(mo['id_'+k][hv])) for k in idn); sz['ex']=sum(snorm('ex_'+k,yup(mo['ex_'+k][hv])) for k in exn)
import xbody; bv=np.where((P1[:,2]<1.52))[0]; put('bv',bv[:,None],'u16',delta=True); JD={}
for k in ('muscle','thin','heavy','bulk'):
    D,Jd=xbody.bodydelta(xbody.SPEC[k]); D=D*xbody.ffade[:,None]; sz['bd']=sz.get('bd',0)+snorm('bd_'+k,yup(D[bv])); JD[k]=np.round(yup(Jd),5).tolist()
lv=np.where((np.abs(li['angL'])>1e-4)|(np.abs(li['angR'])>1e-4)|(np.abs(li['pushL'])>1e-6)|(np.abs(li['pushR'])>1e-6))[0]; put('lv',lv[:,None],'u16',delta=True); snorm('lang',(li['angL']+li['angR'])[lv][:,None]); snorm('lpush',(li['pushL']+li['pushR'])[lv][:,None])
M=dict(bones=[str(x) for x in r0['names']],par=[int(x) for x in r0['par']],heads=np.round(yup(r0['heads']),5).tolist(),tails=np.round(yup(r0['tails']),5).tolist(),idm=idn,exm=exn,joints=JD,eye=dict(L=[.03288,1.57385,.12143],R=[-.03288,1.57385,.12143],r=.01172))
import os.path
try: M['lids']=json.load(open(O+'/fighter.json'))['meta']['lids']
except Exception as e: print('no lids',e)
json.dump(dict(meta=M,arrays=A),open(O+'/fighter.json','w'),separators=(',',':')); print(sz,'file KB',os.path.getsize(O+'/fighter.json')//1024)
