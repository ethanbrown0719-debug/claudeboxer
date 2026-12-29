# ring canvas (7.3 m square), apron skirt, corner-pad and rope textures
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import sys,numpy as np; from PIL import Image,ImageDraw,ImageFont,ImageFilter; from scipy.ndimage import gaussian_filter as gf, map_coordinates
S=where.WORK; O=where.ROOT+'/assets/tex/'; F=S+'/dl/fonts/'; rng=np.random.RandomState(5)
fnt=lambda n,s:ImageFont.truetype(F+n,s)
def noise(n,sc,seed=0):
    r=np.random.RandomState(seed); a=gf(r.randn(n,n),sc,mode='wrap'); return (a-a.mean())/a.std()
def arc_text(im,txt,font,cx,cy,R,a0,fill,inside=False,sp=1.0):   # text on a circle, a0 = centre angle in degrees (0 = up)
    w=[font.getlength(c)*sp for c in txt]; tot=sum(w)/R*57.2958; a=a0-tot/2 if not inside else a0+tot/2
    for c,wi in zip(txt,w):
        d=wi/R*57.2958; am=a+d/2 if not inside else a-d/2; g=Image.new('L',(int(font.size*2),)*2,0); ImageDraw.Draw(g).text((font.size,font.size),c,font=font,fill=255,anchor='mm'); g=g.rotate(-am+(180 if inside else 0),resample=Image.BICUBIC); t=np.radians(am); x,y=cx+R*np.sin(t),cy-R*np.cos(t); im.paste(fill,(int(x-font.size),int(y-font.size)),g); a=a+d if not inside else a-d
def ring_canvas(N=2048):
    M=N/7.3; c=N//2; base=(198,203,208); im=Image.new('RGB',(N*2,N*2),base); d=ImageDraw.Draw(im); m=M*2; c=N; navy=(24,34,52); red=(142,26,30); 
    # inner border line at the ropes
    r=3.05*m; d.rectangle([c-r,c-r,c+r,c+r],outline=navy,width=int(.05*m)); r=3.12*m; d.rectangle([c-r,c-r,c+r,c+r],outline=red,width=int(.018*m))
    # corners
    for sx,sy,col in((-1,1,red),(1,-1,(26,60,128)),(-1,-1,(238,238,236)),(1,1,(238,238,236))): d.polygon([(c+sx*3.02*m,c+sy*3.02*m),(c+sx*2.35*m,c+sy*3.02*m),(c+sx*3.02*m,c+sy*2.35*m)],fill=col)
    # centre medallion
    R=1.28*m; d.ellipse([c-R,c-R,c+R,c+R],fill=navy); R=1.21*m; d.ellipse([c-R,c-R,c+R,c+R],outline=(214,190,128),width=int(.018*m)); R=.86*m; d.ellipse([c-R,c-R,c+R,c+R],outline=(214,190,128),width=int(.012*m))
    f=fnt('Anton-Regular.ttf',int(.235*m)); arc_text(im,'THE MAN WHO BEAT THE MAN',fnt('Anton-Regular.ttf',int(.205*m)),c,c,1.03*m,0,(226,226,222),sp=1.10); arc_text(im,'WORLD CHAMPIONSHIP BOXING',fnt('Anton-Regular.ttf',int(.165*m)),c,c,1.03*m,180,(214,190,128),inside=True,sp=1.10)
    d=ImageDraw.Draw(im); d.text((c,c+.02*m),'LINEAL',font=fnt('Anton-Regular.ttf',int(.60*m)),fill=(240,240,238),anchor='mm')
    # sponsors, readable from two sides
    def lab(t,x,y,s,col,rot,fn='Anton-Regular.ttf'):
        ft=fnt(fn,int(s*m)); w=int(ft.getlength(t))+40; g=Image.new('L',(w,int(s*m*1.7)),0); ImageDraw.Draw(g).text((w//2,g.height//2),t,font=ft,fill=255,anchor='mm'); g=g.rotate(rot,expand=True,resample=Image.BICUBIC); im.paste(col,(int(c+x*m-g.width/2),int(c+y*m-g.height/2)),g)
    lab('HALLOWAY',0,2.22,.52,(120,18,22),0); lab('HALLOWAY',0,-2.22,.52,(120,18,22),180); lab('NORTHGATE',2.22,0,.44,(28,58,110),90); lab('NORTHGATE',-2.22,0,.44,(28,58,110),-90)
    for sx,sy,ro in((-1,-1,135),(1,-1,-135),(1,1,-45),(-1,1,45)): lab('IRONJAW',sx*1.86,sy*1.86,.24,navy,ro if sx*sy>0 else ro)
    a=np.asarray(im.resize((N,N),Image.LANCZOS)).astype(float)/255; a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    # wear: print cracking, scuffs, sweat rings, boot rubber, faint old blood, seams
    n1,n2,n3=noise(N,60,1),noise(N,9,2),noise(N,1.4,3); yy,xx=np.mgrid[0:N,0:N]; X=(xx-N/2)/M; Y=(yy-N/2)/M; rr=np.hypot(X,Y); use=np.exp(-(rr/2.1)**2)
    wear=np.clip((n2*.6+n3*.5-1.35)*(.5+.8*use),0,1)[...,None]; a=a*(1-wear*.55)+np.array([.50,.53,.56])*wear*.55
    sc=Image.new('L',(N,N),0); ds=ImageDraw.Draw(sc)
    for i in range(900):
        q=rng.randn(2)*1.25; L=rng.uniform(.03,.22); an=rng.uniform(0,6.28); x,y=N/2+q[0]*M,N/2+q[1]*M; pts=[(x+np.cos(an+t*rng.uniform(-.4,.4))*L*M*t,y+np.sin(an+t*.3)*L*M*t) for t in np.linspace(0,1,6)]; ds.line(pts,fill=int(rng.uniform(25,120)),width=int(rng.uniform(1,4)))
    sc=gf(np.asarray(sc).astype(float)/255,.9)*(.6+.4*np.clip(n3,-1,1)); a*=(1-sc*.55)[...,None]
    g=1-.10*np.clip(n1*.5+.4*use,0,1)-.045*np.clip(n2,0,3); a*=g[...,None]*np.array([1,.99,.965])**np.clip(n1+1,0,2)[...,None]
    bl=np.zeros((N,N)); 
    for i in range(60):
        q=rng.randn(2)*1.3; x,y,s=N/2+q[0]*M,N/2+q[1]*M,rng.uniform(1.0,5.5)*(1+2*(rng.rand()<.06)); x0,x1,y0,y1=[int(v) for v in(max(0,x-30),min(N,x+30),max(0,y-30),min(N,y+30))]; dd=np.hypot(xx[y0:y1,x0:x1]-x,(yy[y0:y1,x0:x1]-y)*rng.uniform(.8,1.2)); bl[y0:y1,x0:x1]=np.maximum(bl[y0:y1,x0:x1],np.clip((s-dd)/1.4,0,1)*rng.uniform(.10,.42))
    a=a*(1-bl[...,None])+np.array([.10,.018,.015])*bl[...,None]
    for sx in(-1.217,1.217): a*=(1-.28*np.exp(-((X-sx)/.004)**2)-.10*np.exp(-((X-sx-.02)/.004)**2))[...,None]
    e=np.maximum(np.abs(X),np.abs(Y)); a*=(1-.35*np.clip((e-3.45)/.2,0,1))[...,None]
    s=np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,1)**(1/2.4)-.055); Image.fromarray((np.clip(s,0,1)*255+rng.uniform(0,1,s.shape)).clip(0,255).astype(np.uint8)).save(O+'canvas.jpg',quality=86,subsampling=0)
    # wrinkles/tension (RG normal, B roughness)
    h=noise(N//2,26,11)*.0016+noise(N//2,9,12)*.00035; q=np.hypot(*np.meshgrid(np.linspace(-3.65,3.65,N//2),np.linspace(-3.65,3.65,N//2))); XX,YY=np.meshgrid(np.linspace(-3.65,3.65,N//2),np.linspace(-3.65,3.65,N//2))
    for sx in(-1,1):
        for sy in(-1,1): u=(XX*sx+YY*sy)/2**.5; v=(XX*sx-YY*sy)/2**.5; h+=.0014*np.sin(v*26+2*np.sin(u*2))*np.exp(-((u-4.1)/1.0)**2)*np.exp(-(v/1.1)**2)
    gy,gx=np.gradient(h,7.3/(N//2)); n=np.stack([-gx*6,-gy*6],-1); rough=.5+.12*noise(N//2,14,14)*.5; Image.fromarray((np.clip(np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,rough],-1),0,1)*255).astype(np.uint8)).save(O+'canvas_n.jpg',quality=86,subsampling=0)
def skirt():
    W,H=2048,320; im=Image.new('RGB',(W,H),(13,17,26)); d=ImageDraw.Draw(im); 
    for i in range(3): x=W*(i+.5)/3; d.text((x,H*.50),['HALLOWAY','LINEAL','NORTHGATE'][i],font=fnt('Anton-Regular.ttf',188 if i==1 else 128),fill=[(196,30,34),(236,234,228),(150,176,222)][i],anchor='mm')
    d.rectangle([0,0,W,10],fill=(150,24,28)); d.rectangle([0,H-9,W,H],fill=(150,24,28)); a=np.asarray(im).astype(float); n=gf(np.random.RandomState(3).randn(H,W),(60,7),mode='wrap'); n/=n.std(); a*=(1+.10*n)[...,None]; Image.fromarray(a.clip(0,255).astype(np.uint8)).save(O+'skirt.jpg',quality=84)
def pads():   # 4 corner pads side by side : red, blue, white, white
    W,H=1024,640; im=Image.new('RGB',(W,H)); d=ImageDraw.Draw(im)
    for i,(b,f,t) in enumerate([((132,18,22),(240,238,232),'HALLOWAY'),((20,44,104),(240,238,232),'NORTHGATE'),((206,206,202),(26,34,50),'LINEAL'),((206,206,202),(132,18,22),'IRONJAW')]):
        d.rectangle([i*256,0,i*256+255,H],fill=b); g=Image.new('L',(H,256),0); ImageDraw.Draw(g).text((H//2,128),t,font=fnt('Anton-Regular.ttf',132),fill=255,anchor='mm'); g=g.rotate(90,expand=True); im.paste(f,(i*256,0),g)
        for k in range(1,4): d.line([(i*256+8,H*k//4),(i*256+247,H*k//4)],fill=tuple(int(c*.55) for c in b),width=4)
    a=np.asarray(im).astype(float); n=gf(np.random.RandomState(4).randn(H,W),3); n/=n.std(); a*=(1+.03*n)[...,None]; Image.fromarray(a.clip(0,255).astype(np.uint8)).save(O+'pads.jpg',quality=86)
ring_canvas(); skirt(); pads()
