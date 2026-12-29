# Tattoo atlas: 4 x 2 cells of 512 px, white ink on black, original drawings only
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import numpy as np, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
Q=3; C=512*Q; F='/usr/share/fonts/truetype/freefont/'; OUT=where.ROOT+'/assets/tex/tattoo.jpg'
def cell(): i=Image.new('L',(C,C),0); return i,ImageDraw.Draw(i)
def P(d,pts,f=255): d.polygon([(x*C,y*C) for x,y in pts],fill=f)
def L(d,pts,w=.012,f=255):
    pts=[(x*C,y*C) for x,y in pts]; W=int(w*C); d.line(pts,fill=f,width=W,joint='curve')
    for x,y in (pts[0],pts[-1]): d.ellipse([x-W/2,y-W/2,x+W/2,y+W/2],fill=f)
def shade(im,box,ang=0,lo=0,hi=255,mask=None):   # whip shading: dotted gradient inside a mask
    a=np.asarray(im).astype(float); y,x=np.mgrid[0:C,0:C]/C; g=np.clip((x*math.cos(ang)+y*math.sin(ang)-box[0])/(box[1]-box[0]),0,1); r=np.random.default_rng(3).random((C//Q,C//Q)); r=np.asarray(Image.fromarray((r*255).astype(np.uint8)).resize((C,C),Image.BILINEAR))/255.; k=(g*.9>r).astype(float)*np.asarray(mask)/255.; return Image.fromarray(np.clip(np.maximum(a,k*hi),0,255).astype(np.uint8))
def text(d,s,y,size,font='FreeSerifBoldItalic.ttf',arch=0,track=0,x0=.5):
    f=ImageFont.truetype(F+font,int(size*C)); w=[d.textlength(c,font=f)+track*C for c in s]; W=sum(w); x=x0*C-W/2; im=Image.new('L',(C,C),0)
    for c,cw in zip(s,w):
        u=(x+cw/2-x0*C)/(W/2+1e-6); t=Image.new('L',(C,C),0); ImageDraw.Draw(t).text((x+cw/2,y*C+arch*C*u*u),c,font=f,fill=255,anchor='mm'); t=t.rotate(-arch*u*2*C/(W/2)*57.3*.98,center=(x+cw/2,y*C+arch*C*u*u),resample=Image.BICUBIC); im=Image.fromarray(np.maximum(np.asarray(im),np.asarray(t))); x+=cw
    return im
mx=lambda a,b:Image.fromarray(np.maximum(np.asarray(a),np.asarray(b)))
cells=[]
# 0 anvil in a rope ring
i,d=cell(); P(d,[(.17,.36),(.40,.36),(.40,.33),(.80,.33),(.80,.41),(.70,.45),(.62,.52),(.60,.60),(.72,.68),(.72,.74),(.30,.74),(.30,.68),(.42,.60),(.41,.52),(.34,.46),(.24,.43)])
P(d,[(.44,.37),(.76,.37),(.76,.385),(.44,.385)],0); P(d,[(.46,.54),(.56,.54),(.555,.60),(.465,.60)],0)
for k in range(56):
    a=k/56*2*math.pi; r=.445; p=lambda t,r:(.5+math.cos(a+t)*r,.53+math.sin(a+t)*r); L(d,[p(-.055,r-.018),p(.0,r),p(.055,r+.018)],.012)
cells.append(mx(i,text(d,'GALWAY',.225,.090,'FreeSerifBold.ttf',arch=.03,track=.008)))
# 1 compass rose
i,d=cell(); 
for k in range(16):
    a=k/16*2*math.pi-math.pi/2; R=(.46,.20,.32,.20)[k%4]; w=.055 if k%4==0 else .04 if k%2==0 else .02; c=(.5,.5); t=(.5+math.cos(a)*R,.5+math.sin(a)*R); l=(.5+math.cos(a+1.57)*w,.5+math.sin(a+1.57)*w); r=(.5-math.cos(a+1.57)*w,.5-math.sin(a+1.57)*w)
    P(d,[c,l,t]); L(d,[c,r,t],.005)
for r,w in ((.355,.006),(.375,.003),(.235,.004)): d.ellipse([(.5-r)*C,(.5-r)*C,(.5+r)*C,(.5+r)*C],outline=255,width=int(w*C))
for k in range(72): a=k/72*2*math.pi; q=.02 if k%6==0 else .010; L(d,[(.5+math.cos(a)*.375,.5+math.sin(a)*.375),(.5+math.cos(a)*(.375+q),.5+math.sin(a)*(.375+q))],.004)
cells.append(i)
# 2 geometric sleeve panel
i,d=cell(); y=.03
for row in range(9):
    h=.103; n=(6,8,5,8,6,10,5,8,6)[row]
    for k in range(-1,n+1):
        x=k/n; w=1/n
        if row%3==0: P(d,[(x,y+h),(x+w/2,y+.012),(x+w,y+h)]); P(d,[(x+w*.28,y+h-.004),(x+w/2,y+.055),(x+w*.72,y+h-.004)],0)
        elif row%3==1: L(d,[(x,y+.02),(x+w/2,y+h-.02),(x+w,y+.02)],.016); L(d,[(x,y+.052),(x+w/2,y+h+.006),(x+w,y+.052)],.006)
        else: P(d,[(x+w*.5,y+.012),(x+w*.86,y+h/2),(x+w*.5,y+h-.012),(x+w*.14,y+h/2)]); P(d,[(x+w*.5,y+.040),(x+w*.66,y+h/2),(x+w*.5,y+h-.040),(x+w*.34,y+h/2)],0)
    L(d,[(0,y+h+.003),(1,y+h+.003)],.006); y+=h+.004
cells.append(i)
# 3 script across the chest
i,d=cell(); im=text(d,'La Familia',.50,.200,'FreeSerifBoldItalic.ttf',arch=.030); d=ImageDraw.Draw(im); 
for s in (-1,1):
    L(d,[(.5+s*(.02+.42*t),.70+.05*math.sin(t*3.1)-.02*t) for t in np.linspace(0,1,30)],.008); L(d,[(.5+s*(.44-.05*math.sin(t*4.4)*(1-t*.3)),.685-.06*(1-math.cos(t*4.4))*.6) for t in np.linspace(0,1,30)],.007)
P(d,[(.5,.665),(.525,.70),(.5,.735),(.475,.70)]); cells.append(im)
# 4 city arch for the upper back
i,d=cell(); im=text(d,'DETROIT',.44,.190,'FreeSerifBold.ttf',arch=.070,track=.008); d=ImageDraw.Draw(im); 
W=Image.new('L',(C,C),0); d=ImageDraw.Draw(W)   # laurel under it, one half mirrored
for k in range(9): t=k/8; x=.53+.33*t; y=.80-.16*t*t; a=-.5-.75*t; P(d,[(x,y),(x+math.cos(a)*.035-.004,y+math.sin(a)*.055-.012),(x+math.cos(a)*.058,y+math.sin(a)*.085),(x+math.cos(a)*.030+.010,y+math.sin(a)*.030+.004)]); P(d,[(x,y),(x+.040,y+.020),(x+.068,y+.012),(x+.036,y-.004)])
L(d,[(.51+.36*t,.803-.16*t*t) for t in np.linspace(0,1,20)],.006); im=mx(im,mx(W,W.transpose(Image.FLIP_LEFT_RIGHT)))
cells.append(im)
# 5 roman numerals line
i,d=cell(); im=text(d,'XIV · IX · MCMXCV',.5,.105,'FreeSerif.ttf',track=.004); d=ImageDraw.Draw(im); L(d,[(.06,.585),(.94,.585)],.0045); L(d,[(.06,.415),(.94,.415)],.0045); cells.append(im)
# 6 swallow
i,d=cell(); P(d,[(.50,.40),(.60,.34),(.70,.36),(.76,.40),(.70,.42),(.63,.50),(.52,.62),(.40,.74),(.30,.90),(.33,.74),(.20,.84),(.30,.68),(.40,.55)]); P(d,[(.52,.44),(.46,.28),(.32,.14),(.12,.08),(.22,.18),(.18,.20),(.28,.28),(.25,.31),(.35,.38),(.34,.42),(.44,.50)]); P(d,[(.60,.46),(.76,.52),(.90,.66),(.94,.84),(.84,.74),(.82,.78),(.74,.68),(.71,.71),(.64,.60),(.58,.60),(.54,.54)])
for a,b in (((.42,.42),(.20,.13)),((.45,.44),(.27,.24)),((.62,.54),(.90,.76)),((.60,.57),(.80,.72))): L(d,[a,b],.007,0)
d.ellipse([.685*C,.372*C,.700*C,.387*C],fill=0); cells.append(i)
# 7 crown
i,d=cell(); P(d,[(.14,.40),(.30,.56),(.38,.30),(.50,.54),(.62,.30),(.70,.56),(.86,.40),(.80,.74),(.20,.74)]); P(d,[(.20,.66),(.80,.66),(.80,.678),(.20,.678)],0)
for x,y in ((.14,.375),(.38,.27),(.62,.27),(.86,.375)): d.ellipse([(x-.028)*C,(y-.028)*C,(x+.028)*C,(y+.028)*C],fill=255)
for x in (.30,.40,.50,.60,.70): P(d,[(x,.69),(x+.018,.708),(x,.726),(x-.018,.708)],0)
cells.append(i)
A=Image.new('L',(2048,1024)); 
for k,c in enumerate(cells): A.paste(c.resize((500,500),Image.LANCZOS).filter(ImageFilter.GaussianBlur(.8)),(512*(k%4)+6,512*(k//4)+6))
A.save(OUT,quality=88,optimize=True); print(A.size); A.convert('RGB').resize((1600,800)).save(where.WORK+'/work/m.png')
