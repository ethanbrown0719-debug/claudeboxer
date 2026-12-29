import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import xfer; from xfer import *; import mh,json; _W=xfer._W
cb=np.load(S+'/work/corrbody.npz'); cvi,cB,LM=cb['vi'],cb['B'],cb['LM']; r0=np.load(S+'/work/rig0.npz'); names=list(r0['names']); H=r0['heads']; J=json.load(open(S+'/work/mhjoints.json'))
bodyreg=~np.isin(np.arange(len(P1)),np.unique(q1[np.isin(fs1,[17,22,4,5,2,3,7,8])])); ffade=np.clip((1.50-P1[:,2])/.09,0,1); ffade=np.where((P1[:,0]**2+(P1[:,1]+.03)**2<.13**2)&(P1[:,2]>1.36),ffade,np.where(P1[:,2]>1.5,0,1)); ffade=smooth(_W,ffade,20)
jm={'hips':'pelvis','spine1':'spine-4','spine2':'spine-3','chest':'spine-2','neck':'neck','head':'head'}
for s,l in(('L','l-'),('R','r-')): jm.update({'clav'+s:l+'clavicle','uparm'+s:l+'shoulder','fore'+s:l+'elbow','hand'+s:l+'hand','thigh'+s:l+'upper-leg','calf'+s:l+'knee','foot'+s:l+'ankle','toe'+s:l+'foot-2'})
def lin(names_w):
    D=np.zeros((19158,3))
    for k,w in names_w.items(): D+=mh.conv(mh.target(k))*w
    return D
U='macrodetails/universal-male-'
def bodydelta(spec,it=8):
    D=lin(spec); X=np.einsum('vij,vj->vi',LM,D); o=np.einsum('nk,nkc->nc',cB,X[cvi]); o=smooth(_W,o,it).astype(float)
    Jd=np.stack([(LM[J[jm[n]]]@np.eye(3)).mean(0)@D[J[jm[n]]].mean(0) if n in jm else np.zeros(3) for n in names])
    return o,Jd
SPEC={'muscle':{U+'young-maxmuscle-averageweight':1,U+'young-averagemuscle-averageweight':-1},'thin':{U+'young-averagemuscle-minweight':1,U+'young-averagemuscle-averageweight':-1},'heavy':{U+'young-averagemuscle-maxweight':1,U+'young-averagemuscle-averageweight':-1},'bulk':{U+'young-maxmuscle-maxweight':1,U+'young-averagemuscle-averageweight':-1},'old':{U+'old-averagemuscle-averageweight':1,U+'young-averagemuscle-averageweight':-1}}
if __name__=='__main__':
    from PIL import Image,ImageDraw
    cbn=np.load(S+'/work/sculpt_b.npz')['P'][np.load(S+'/work/l1to3.npy')].astype(float); ims=[]
    for k,sp_ in [('base',None)]+list(SPEC.items()):
        D=0
        if sp_: D,Jd=bodydelta(sp_); print(k,'max mm',(np.linalg.norm(D,axis=1).max()*1000).round(0),'joint d mm', {n:(Jd[i]*1000).round(0).tolist() for i,n in enumerate(names) if n in('neck','uparmL','calfL','hips')})
        im=Image.fromarray(shade(cbn+(D*ffade[:,None] if sp_ else 0),[((0,-6,1.0),(0,0,.86),18.5),((4.4,-4.1,1.0),(0,0,.86),18.5)],W=250,H=520,eyes=False)); ImageDraw.Draw(im).text((8,6),k,fill=(255,255,120)); ims.append(np.asarray(im))
    Image.fromarray(np.concatenate([np.concatenate(ims[:3],1),np.concatenate(ims[3:],1)],0)).save(S+'/work/xb.png')
