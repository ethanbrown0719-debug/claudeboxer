# remove the printed emblem from the crowd's shirts: cover it with plain fabric taken from the same garment
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,shutil,os,numpy as np
from PIL import Image,ImageFilter
S=where.WORK+'/dl/mh/sys/clothes/'; K=2048/360
J=[('male_casualsuit02',[((561-360,60),27,(433-360,64))]),('male_casualsuit04',[((1281-1080,60),27,(1150-1080,64))]),
   ('male_casualsuit06',[((1992-1800,57),40,(1992-1800,112)),((1888-1800,50),20,(1888-1800,112)),((2068-1800,60),8,(2068-1800,100))]),
   ('female_casualsuit01',[((1003-720,443-360),31,(795-720,443-360))]),('female_casualsuit02',[((1365-1080,443-360),31,(1155-1080,443-360))])]
for n,ops in J:
    f=S+n+'/'+n+'_diffuse.png'
    if not os.path.exists(f+'.orig'): shutil.copy(f,f+'.orig')
    im=Image.open(f+'.orig'); im.load(); a=np.asarray(im.convert('RGBA')).astype(np.float32).copy(); yy,xx=np.mgrid[0:2048,0:2048]
    for (cx,cy),r,(sx,sy) in ops:
        cx,cy,r,sx,sy=[v*K for v in(cx,cy,r,sx,sy)]; dx,dy=int(round(sx-cx)),int(round(sy-cy)); m=np.clip((r-np.hypot(xx-cx,yy-cy))/14+.5,0,1)[...,None]; b=np.roll(a,(-dy,-dx),(0,1))
        ring=(np.hypot(xx-cx,yy-cy)<r+16)&(np.hypot(xx-cx,yy-cy)>r); b=b+(np.median(a[ring],0)-np.median(b[ring],0)); a=a*(1-m)+b*m
    Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(f); print(n)
