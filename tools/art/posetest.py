import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import xfer; from xfer import *; _W=xfer._W; from skinlib import *; import igl; from PIL import Image
r=np.load(S+'/work/rig0.npz'); W0=r['W'];names=list(r['names']);H=r['heads'];TL=r['tails'];par=r['par']; ix={n:i for i,n in enumerate(names)}
P0=d['p0'].astype(float); t0,_,_=rz.quads2tris(d['lt0'],d['li0']); _,I,C=igl.point_mesh_squared_distance(P1,P0,t0.astype(np.int64))[:3]
a,b,c=[P0[t0[I,k]] for k in range(3)]; bc=igl.barycentric_coordinates(C,a,b,c) if hasattr(igl,'barycentric_coordinates') else None
W=np.einsum('nk,nkb->nb',np.clip(bc,0,1),W0[t0[I]]); W=smooth(_W,W,3).astype(float); nm=ix
# smoother torso: relax weights strongly away from joints, then drop far-side clavicle/arm influence
tor=np.clip(1-W[:,[ix[k+s] for k in('uparm','fore','hand') for s in 'LR']].sum(1)*1.6,0,1)*np.clip((P1[:,2]-.95)/.1,0,1)*np.clip((1.50-P1[:,2])/.05,0,1); tor=smooth(_W,tor,10); Ws=smooth(_W,W,46).astype(float); W=W+(Ws-W)*tor[:,None]
for s_,g in(('L',1),('R',-1)):
    f=np.clip((P1[:,0]*g+.055)/.08,0,1); f=f*f*(3-2*f)
    for k in('clav','uparm','fore','hand'): W[:,ix[k+s_]]*=f
W/=W.sum(1,keepdims=True)
def sparse4(W):  # soft top-4: subtract 5th weight so dropping is continuous
    o=np.sort(W,1)[:,::-1]; W=np.clip(W-o[:,4:5],0,None); return W/W.sum(1,keepdims=True)
W=sparse4(W); limb=W[:,[ix[k+s] for k in('uparm','fore','hand','thigh','calf','foot','toe') for s in 'LR']].sum(1); mk=np.clip((limb-.15)/.6,0,1); mk=smooth(_W,(mk*mk*(3-2*mk)),8).astype(float)
sc=np.load(S+'/work/sculpt_a.npz')['P']; from scipy.spatial import cKDTree; m=cKDTree(d['p3']).query(d['p1'])[1]; np.save(S+'/work/l1to3.npy',m); B1=sc[m].astype(float)
W0s=np.einsum('nk,nkb->nb',np.eye(3)[np.zeros(len(P0),int)],W[cKDTree(P1).query(P0)[1]][:,None].repeat(3,1)); CR,ok=cor(B1,t0,W,PT=P0,WV=W0s); mk=mk*ok; mk=smooth(_W,mk,4); np.savez(S+'/work/rig1.npz',W=W,CR=CR,mk=mk)
E_=np.concatenate([q1[:,[0,1]],q1[:,[1,2]]]); L0=np.linalg.norm(B1[E_[:,0]]-B1[E_[:,1]],axis=1)
def pose(kind):
    R=[np.eye(3)]*len(names); p=[None]*len(names)
    yaw={'guard':-.55,'jab':-.75,'hook':.35,'upper':.1}[kind]; hips=ry(0)@rzz(yaw*.8); 
    R=dict();pp={}
    pp['hips']=H[0]+np.array([0,0,-.05]); R['hips']=hips; cur=hips
    for a,b_,f,tw in(('hips','spine1',.05,.15*yaw),('spine1','spine2',.10,.15*yaw),('spine2','chest',.12,.2*yaw)):
        pp[b_]=pp[a]+R[a]@(H[ix[b_]]-H[ix[a]]); cur=R[a]@rzz(tw)@rx(f); R[b_]=cur
    pp['neck']=pp['chest']+R['chest']@(H[ix['neck']]-H[ix['chest']]); R['neck']=rzz(-.12)@rx(.25); pp['head']=pp['neck']+R['neck']@(H[ix['head']]-H[ix['neck']]); R['head']=rzz(-.05)@rx(.12)
    hd=pp['head']
    for s,g in(('L',1),('R',-1)):
        c='clav'+s;u='uparm'+s;f='fore'+s;h='hand'+s; Rc=R['chest']@rzz(g*-.12)@ry(-g*.08)
        ext=dict(jab='L',hook='R',upper='R').get(kind)==s
        if ext and kind=='jab': Rc=R['chest']@rzz(g*-.42)@ry(-g*.12)
        pp[c]=pp['chest']+R['chest']@(H[ix[c]]-H[ix['chest']]); R[c]=Rc; pp[u]=pp[c]+Rc@(H[ix[u]]-H[ix[c]])
        l1=np.linalg.norm(H[ix[f]]-H[ix[u]]);l2=np.linalg.norm(H[ix[h]]-H[ix[f]])
        tgt=hd+np.array([g*.075,-.17,-.03]); pole=np.array([g*.45,.1,-1.])
        if ext and kind=='jab': tgt=hd+np.array([.02,-.80,.02]); pole=np.array([.5,0,-1.])
        if ext and kind=='hook': tgt=hd+np.array([.05,-.36,.0]); pole=np.array([-1.,-.1,.15])
        if ext and kind=='upper': tgt=hd+np.array([-.02,-.34,.05]); pole=np.array([-.25,.2,-1.])
        E,Wr=ik2(pp[u],tgt,l1,l2,pole); d0u=H[ix[f]]-H[ix[u]];d0f=H[ix[h]]-H[ix[f]]; n0=np.cross(d0u,d0f); n1=np.cross(E-pp[u],Wr-E); 
        if np.linalg.norm(n1)<1e-3: n1=np.cross(E-pp[u],-pole)
        R[u]=frame(E-pp[u],n1)@frame(d0u,n0).T; R[f]=frame(Wr-E,n1)@frame(d0f,n0).T; pp[f]=E; pp[h]=Wr; R[h]=R[f]
        th='thigh'+s;ca='calf'+s;fo='foot'+s;to='toe'+s; pp[th]=pp['hips']+R['hips']@(H[ix[th]]-H[ix['hips']]); foot=np.array([g*.13,(-.22 if s=='L' else .24),.085 if s=='L' else .11]); 
        l1=np.linalg.norm(H[ix[ca]]-H[ix[th]]);l2=np.linalg.norm(H[ix[fo]]-H[ix[ca]]); K,An=ik2(pp[th],foot,l1,l2,np.array([g*.35-.35,-1.,0])); d0u=H[ix[ca]]-H[ix[th]];d0f=H[ix[fo]]-H[ix[ca]]; n0=np.array([1.,0,0]) ; n1=np.cross(np.cross(K-pp[th],np.array([g*.3-.4,-1.,0])),K-pp[th]); hinge=np.cross(K-pp[th],An-K); hinge=-hinge if hinge[0]<0 else hinge
        R[th]=frame(K-pp[th],hinge)@frame(d0u,n0).T; R[ca]=frame(An-K,hinge)@frame(d0f,n0).T; pp[ca]=K; pp[fo]=An; R[fo]=rzz(-.35); pp[to]=An+R[fo]@(H[ix[to]]-H[ix[fo]]); R[to]=R[fo]
    return np.stack([R[n] for n in names]),np.stack([pp[n] for n in names])
ims=[]
for k in('guard','jab','hook','upper'):
    R,pp=pose(k); Q,_=skin(B1,W,R,H,pp,CR,mk); L=np.linalg.norm(Q[E_[:,0]]-Q[E_[:,1]],axis=1); rr=L/np.maximum(L0,.0015); print(k,'stretch p99.9/max',np.percentile(rr,99.9).round(2),rr.max().round(2),'n>3:',(rr>3).sum()); np.save(S+f'/work/pose_{k}.npy',Q); im=shade(Q,[((.0,-4.6,1.25),(0,-.1,1.12),17),((3.2,-3.0,1.3),(0,-.15,1.12),17),((-3.6,2.4,1.3),(0,-.1,1.12),17)],W=330,H=420,eyes=False); ims.append(im)
Image.fromarray(np.concatenate([np.concatenate(ims[:2],1),np.concatenate(ims[2:],1)],0)).save(S+'/work/pose.png')
