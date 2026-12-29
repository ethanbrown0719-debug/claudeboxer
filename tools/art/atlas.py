import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; from PIL import Image; from scipy.ndimage import distance_transform_edt
S=where.WORK; W,H=176,256; A=np.zeros((H*8,W*12,4),np.float32)
for c in range(24):
    for p in range(4):
        im=Image.open(f'{S}/work/crowd/c{c:02d}_{p}.png').convert('RGBA'); a=np.asarray(im).astype(np.float32)/255; a[...,:3]*=a[...,3:]; b=np.stack([np.asarray(Image.fromarray(a[...,k]).resize((W,H),Image.LANCZOS)) for k in range(4)],-1); i=c*4+p; y,x=i//12,i%12; A[y*H:y*H+H,x*W:x*W+W]=np.clip(b,0,1)
al=A[...,3]; rgb=A[...,:3]/np.maximum(al,1e-3)[...,None]; ok=al>.6; ix=distance_transform_edt(~ok,return_distances=False,return_indices=True); rgb=np.where(ok[...,None],rgb,rgb[ix[0],ix[1]])
Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).save(where.ROOT+'/assets/tex/crowd.jpg',quality=80); Image.fromarray((al*255).astype(np.uint8)).save(where.ROOT+'/assets/tex/crowd_a.jpg',quality=80)
v=np.clip(rgb*al[...,None]+np.array([.10,.11,.13])*(1-al[...,None]),0,1); Image.fromarray((v*255).astype(np.uint8)).resize((1584,1536)).save(S+'/work/atlas.png')
