# lid-edge vertex loops (upper / lower) for lashes, tear line and lid shadow; mouth landmarks for mouthguard
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,json; import lids; from lids import *
out={}
for s in 'LR':
    C=EC[s]; sg=1 if s=='L' else -1; xs=np.linspace(-.0105,.0112,34); ph=np.radians(np.linspace(-50,50,401)); X,F=np.meshgrid(xs,ph,indexing='ij'); D0=.035; o_=np.stack([X*sg,-D0*np.cos(F),D0*np.sin(F)],-1).reshape(-1,3)+C; dr=np.stack([0*X,np.cos(F),-np.sin(F)],-1).reshape(-1,3)
    loc,ir,_=RI.intersects_location(o_,dr,multiple_hits=True); t=np.einsum('ij,ij->i',loc-o_[ir],dr[ir]); ts=np.full(len(o_),1e9); np.minimum.at(ts,ir,t); rb=np.sqrt(np.maximum(RE**2-X.ravel()**2,0)); vis=((np.abs(X.ravel())<RE*.985)&(D0-rb<ts+1e-5)).reshape(X.shape); sk=np.unique(q1[fs1==17])
    U=[];L=[];M=[]
    for i,x in enumerate(xs):
        if vis[i].sum()<2: continue
        a,b=ph[vis[i]].max(),ph[vis[i]].min(); r=np.sqrt(max(RE**2-x*x,0))+.0009
        for ang,l in((a,U),(b,L)):
            p=C+np.array([x*sg,-r*np.cos(ang),r*np.sin(ang)]); d2=np.linalg.norm(P1[sk]-p,axis=1); l.append(int(sk[d2.argmin()]))
        M.append([round(float(x),5),round(float(a),4),round(float(b),4)])
    ded=lambda l:[v for i,v in enumerate(l) if i==0 or v!=l[i-1]]; out[s]=dict(u=ded(U),l=ded(L),m=M); print(s,len(out[s]['u']),len(out[s]['l']),M[0],M[len(M)//2],M[-1])
# mouth: lip line & interior extents
lip=np.unique(q1[np.isin(fs1,[7,8])]); print('mouth interior bbox',P1[lip].min(0),P1[lip].max(0)); skin=np.unique(q1[fs1==22]); loop=np.intersect1d(lip,np.unique(q1[np.isin(fs1,[17,22])])); print('lip loop',len(loop),P1[loop].min(0),P1[loop].max(0)); o=loop[np.argsort(P1[loop][:,0])]; print(P1[o][::max(1,len(o)//14)].round(4).tolist())
f=where.ROOT+'/assets/geo/fighter.json'; j=json.load(open(f)); j['meta']['lids']=out; json.dump(j,open(f,'w'),separators=(',',':'))
