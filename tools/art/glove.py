# pro lace-up boxing glove (left hand). local mm frame: +y wrist->knuckles, +z back of hand, +x thumb side
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
from gearlib import *; from PIL import Image,ImageDraw,ImageFont
def parts(p):
    x,y,z=p[...,0],p[...,1],p[...,2]
    back=ell(p,(-1,84,8),(59,86,42)); front=ell(p,(-1,132,-15),(63,49,55)); roll=cap(p,(-37,103,-53),(33,103,-53),31); heel=ell(p,(0,44,-13),(49,56,37))
    m=smin(smin(back,front,26),heel,18); m=smin(m,roll,9)
    th=smin(smin(cap(p,(43,26,-10),(63,64,-24),25,25),cap(p,(63,64,-24),(58,104,-40),25,22),7),cap(p,(58,104,-40),(42,128,-50),22,18),7)
    t=np.clip((y+92)/104,0,1); rx=47-7*sst(0,1,t); rz_=42-6.5*sst(0,1,t); q=np.sqrt((x/rx)**2+((z+2)/rz_)**2); cu=(q-1)*np.minimum(rx,rz_); cu=smax(cu,np.maximum(-92-y,y-16),7)
    return m,th,cu
def f0(p):
    m,th,cu=parts(p); a=smin(m,th,7); return smin(a,cu,13)
def seams(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; s1=smax(z+22,y-74,16); s2=(z+27)-.34*(y-70)*0+ (x-58)*.55; s3=y-11; return s1,s2,s3
def fd(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; m,th,cu=parts(p); d=smin(smin(m,th,5),cu,11); g=np.exp(-((m-th)/3.2)**2)*sst(2,24,y); d=d+g*2.6
    s1,s2,s3=seams(p); onm=(m<th-2)&(y>11); onth=(th<m-1.5)&(y>14)
    ln_=lambda s,w:np.exp(-(s/w)**2); gro=np.where(onm,ln_(s1,1.1),0)*1.15+np.where(onth,ln_(s2,1.1),0)*1.0+ln_(s3,1.3)*1.2*(y<60); puf=np.where(onm,ln_(np.abs(s1)-5,3.6),0)*.55+np.where(onth,ln_(np.abs(s2)-4.5,3.2),0)*.45
    along=np.where(onm,np.where(y>66,x,y),y); dash=(np.mod(along,4.4)<2.7)*1.; st=(np.where(onm,ln_(np.abs(s1)-3.4,.62),0)+np.where(onth,ln_(np.abs(s2)-3.4,.62),0)+ln_(s3-3.6,.62)*(y<60)*0)*dash
    # wrinkles: pulled leather at the palm crease, thumb web and wrist; broad dents over the padding
    q=np.stack([x*.055,y*.02,z*.055],-1); w1=noise(q+7.1); cre=np.exp(-((y-72)/22)**2)*sst(-18,-42,z); web=np.exp(-(((x-40)/18)**2+((y-34)/30)**2)); wr=np.exp(-((y-14)/16)**2); fold=np.abs(noise(np.stack([x*.05,y*.16+w1*.6,z*.05],-1)+3)); fine=np.abs(noise(np.stack([x*.11,y*.30,z*.11],-1)+11)); d=d+(np.exp(-(fold/.16)**2)*1.25+np.exp(-(fine/.2)**2)*.45)*(cre*.9+web*.8+wr*.9+.04)
    kn=np.exp(-((y-150)/40)**2)*sst(-40,10,z); d=d+noise(p*.030)*.75+noise(p*.075+5)*.28*(1+kn)+np.exp(-(np.abs(noise(p*.05+21))/.07)**2)*.30*kn
    # tape round the cuff, slightly spiralled layers, and rolled rim
    e=y+.035*x; tape=sst(-73,-71.6,e)*sst(-15,-16.4,e); lay=sum(ln_(e-k,.7) for k in(-58,-44,-31)); d=d-tape*(1.35+.25*noise(np.stack([x*.08,y*.25,z*.08],-1)))-tape*lay*.35+tape*np.exp(-(np.abs(noise(np.stack([x*.06,y*.10,z*.06],-1)+40))/.10)**2)*.45; d=d-ln_(y+89,3.4)*1.6
    return d-gro*-1.0-puf-st*.42
def logo(txt,size,W=1024,H=256):
    im=Image.new('L',(W,H),0); f=ImageFont.truetype(S+'/dl/fonts/Anton-Regular.ttf',size); dr=ImageDraw.Draw(im); b=dr.textbbox((0,0),txt,font=f); dr.text(((W-b[2]-b[0])/2,(H-b[3]-b[1])/2),txt,font=f,fill=255); im=im.transform(im.size,Image.AFFINE,(1,.22,-.11*H,0,1,0),Image.BICUBIC); return np.asarray(im)/255.
def samp(img,u,v): H,W=img.shape; return ni.map_coordinates(img,[np.clip(v,0,1)*(H-1),np.clip(u,0,1)*(W-1)],order=1)*((u>0)&(u<1)&(v>0)&(v<1))
L1=logo('HALLOWAY',190); L2=logo('H',230,256,256)
def mask(p,n):   # R main leather, G second colour (palm, thumb, cuff), B trim / tape / print
    x,y,z=p[:,0],p[:,1],p[:,2]; m,th,cu=parts(p); s1,s2,s3=seams(p); e=y+.035*x; tape=sst(-73,-72.4,e)*sst(-15,-15.6,e); onth=th<m; pan=np.where(onth,np.where(s2<0,1.,0.),np.where(s1<0,1.,0.))*(y>11); cuff=(y<=11)*1.; G=np.clip(pan+cuff,0,1); B=tape.copy(); G=G*(1-tape); R=1-np.clip(G+B,0,1)
    # printed wordmark across the back of the hand, small mark on the cuff above the tape
    k=samp(L1,(x+46)/90,1-(y-62)/22.5)*(n[:,2]>.25); k2=samp(L2,(x+9)/18,1-(y+11)/18)*(n[:,2]>.3)*0; pr=np.clip(k+k2,0,1)*0; R*=1-pr;G*=1-pr;B=np.maximum(B,pr); st=np.where(onth,np.exp(-((np.abs(s2)-3.4)/.62)**2),np.exp(-((np.abs(s1)-3.4)/.62)**2))*(np.mod(np.where((~onth)&(y>66),x,y),4.4)<2.7)*(y>13); B=np.maximum(B,st*.75); return np.c_[R,G,B]
if __name__=='__main__':
    v,t=polygonize(f0,(-86,-104,-104),(104,196,72),2.2); print('mc',len(v)); V,F,uvl,r=remesh_uv(v,t,3000,angle=58); print(r,len(V),len(F)); 
    for _ in range(6): n=nz(grad(f0,V,1.)); V=V-n*f0(V)[:,None]
    N0=nz(grad(f0,V,1.6)); vi,U,T=split(V,F,uvl); X=V[vi]; N=N0[vi]; fn=np.cross(X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]); 
    if (fn*N[T[:,0]]).sum()<0: T=T[:,::-1]
    TT,sg=tangents(X,N,U,T); print('verts',len(X),'tris',len(T),'uv sign',sg.mean()); 
    W=1024; o,c,m=bake(X,N,TT,U,T,W,f0,fd,1,30,mask); print('coverage',m.mean()); O=where.ROOT+'/assets/'
    Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(O+'tex/glove_n.jpg',quality=90,subsampling=0); Image.fromarray((np.clip(c,0,1)*255+.5).astype(np.uint8)).save(O+'tex/glove_c.jpg',quality=88,subsampling=0)
    packj(O+'geo/glove.json',pos=(X/1000,'q16'),nrm=(np.round(N*127),'i8'),uv=(U,'q16'),idx=(T,'u16')); print('uv sign flips',(sg<0).mean()); os.system('ls -la '+O+'tex | grep glove'); np.savez(S+'/work/glove.npz',X=X,N=N,U=U,T=T)
    # quick preview with the baked maps
    ims=[]
    for eye in((-330,190,560),(480,120,-420),(560,260,240)):
        w,h=520,620; pr,iw=rz.look(eye,(5,42,-8),up=(0,1,0),fov=25,W=w,H=h)(X); T2=T; id_,b,_=rz.raster(pr,T2,w,h,iw); mm=id_>=0; uu=rz.interp(U.astype(np.float32),T2,id_,b); ii=(np.clip((1-uu[...,1])*W,0,W-1).astype(int),np.clip(uu[...,0]*W,0,W-1).astype(int)); no=o[ii]; cc=c[ii]; n=nz(rz.interp(N.astype(np.float32),T2,id_,b)); tt=nz(rz.interp(TT.astype(np.float32),T2,id_,b)); bb=np.cross(n,tt); nx=no[...,0]*2-1; ny=no[...,1]*2-1; nn=nz(tt*nx[...,None]+bb*ny[...,None]+n*np.sqrt(np.clip(1-nx**2-ny**2,.05,1))[...,None]); P=rz.interp(X.astype(np.float32),T2,id_,b); vd=nz(np.array(eye)-P); L=nz(np.array([-.4,.7,.6])); alb=cc[...,:1]*[.55,.02,.02]+cc[...,1:2]*[.03,.03,.035]+cc[...,2:3]*[.85,.83,.8]; dl=np.clip(nn@L,0,1); H=nz(L+vd); sp=np.clip((nn*H).sum(-1),0,1)**60; im=(alb*(dl*1.1+.18)[...,None]*no[...,2:3]+.5*sp[...,None]*no[...,2:3]); ims.append(np.where(mm[...,None],np.clip(im,0,1)**(1/2.2),.12))
    Image.fromarray((np.concatenate(ims,1)*255).astype(np.uint8)).save(S+'/work/gl.png')
