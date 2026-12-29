# arena beds (seamless loops) and crowd reactions (stereo sprite)
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import numpy as np,subprocess,json,sys
sys.argv=['x']; S=where.WORK+'/'; src=open(where.ROOT+'/tools/sound/sfx.py').read().split('OUT={}')[0]; exec(src)
def st(i,a=0,b=None): return load(i,a,b,2)
def P2(x,r): return np.stack([pitch(x[:,0],r),pitch(x[:,1],r)],1)
def rms(x): return np.sqrt((x**2).mean())
def lvl(x,d): return x*(10**(d/20)/rms(x))
def wide(x,w=1.3): m=(x[:,0]+x[:,1])/2; s=(x[:,0]-x[:,1])/2*w; return np.stack([m+s,m-s],1)
def decor(x,k): # turn a narrow recording into a wide one: different delays and phases left and right
    d=int(k*SR); a=np.pad(x[:,0],(0,d)); b=np.pad(x[:,1],(d,0)); return np.stack([a,b],1)
def ir(t,lo,hi,pre=.018): n=int(t*SR); r=np.random.default_rng(8).standard_normal((n,2))*np.exp(-np.arange(n)/SR/(t/6.2))[:,None]; r=bq(bq(r,'lp',hi),'hp',lo); r[:int(pre*SR)]=0; return r/np.sqrt((r**2).sum(0))
HALL=ir(2.4,160,4200)
def hall(x,w): y=np.stack([signal.fftconvolve(x[:,c],HALL[:,c]) for c in (0,1)],1); y[:len(x)]*=w; z=y; z[:len(x)]+=x*(1-w*.5); return z
def lim(x,c=.92): # soft limiter
    e=np.abs(x).max(1); k=int(.004*SR); from_=signal.lfilter([1],[1],e); e=np.maximum.reduce([np.roll(from_,s) for s in range(-k,k,max(1,k//8))]); g=np.minimum(1,c/np.maximum(e,1e-6)); g=np.convolve(g,np.ones(k*2)/(k*2),'same'); return np.clip(x*g[:,None],-.97,.97)
def loop(x,L,X): # x: at least L+X seconds -> loop body with its head crossfaded into the tail, plus a guard copy at both ends
    n,m=int(L*SR),int(X*SR); y=x[:n+m].copy(); t=np.linspace(0,1,m)[:,None]; y[:m]=y[:m]*np.sin(t*np.pi/2)+y[n:n+m]*np.cos(t*np.pi/2); y=y[:n]; g=int(.25*SR); return np.concatenate([y[-g:],y,y[:g]]),.25,L
def save(x,f,br): x.astype(np.float32).tofile(S+'snd/t.f32'); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i',S+'snd/t.f32','-c:a','libmp3lame','-b:a',br,'-joint_stereo','1',where.ROOT+f'/assets/snd/{f}.mp3'])
def fd(x,i,o): x=x.copy(); a,b=int(i*SR),int(o*SR); x[:a]*=np.linspace(0,1,a)[:,None]; x[len(x)-b:]*=(np.linspace(1,0,b)**1.6)[:,None]; return x
def add(L):
    n=max(len(a)+int(o*SR) for a,o in L); y=np.zeros((n,2))
    for a,o in L: k=int(o*SR); y[k:k+len(a)]+=a
    return y
META={}
# murmur of a full arena waiting for something to happen
a=st('268932',84,122); b=st('360699',8,46); c=st('398258',12,28); n=int(37*SR); m=lvl(wide(a[:n],1.5),-24)+lvl(bq(b[:n],'hs',3000,.7,-4),-29); m=bq(m,'hp',70); L,o,l=loop(m,33,4); save(lim(L*1.6),'bed','88k'); META['bed']=[o,l]
# the same arena on its feet
a=st('130568',1.5,18.8); b=st('438404',4,40); c=st('629884',.3,15.8); d=st('645337',31,55); n=int(26*SR)
def tile(x,n,X=1.5):
    y=x.copy(); m=int(X*SR)
    while len(y)<n: t=np.linspace(0,1,m)[:,None]; y=np.concatenate([y[:-m],y[-m:]*np.cos(t*np.pi/2)+x[:m]*np.sin(t*np.pi/2),x[m:]])
    return y[:n]
m=lvl(decor(tile(a,n),.013)[:n],-20)+lvl(tile(wide(P2(b,.96),1.6),n),-24)+lvl(tile(c,n),-27)+lvl(tile(P2(d,1.03),n),-24); m=bq(bq(m,'hp',90),'pk',1100,.8,2); L,o,l=loop(m,22,4); save(lim(L*1.5),'roar','88k'); META['roar']=[o,l]
# reactions
O=st('264499'); R=st('675056'); M=lambda a,b:st('398258',a,b); G=st('486199',26.2,40); C=st('645337',55.4,62); H=st('130568',0,9); Q=st('480774')
seg=lambda x,a,b:x[int(a*SR):int(b*SR)]
def ooh(parts,rates,tail,big=0):
    L=[]
    for i,(a,b) in enumerate(parts):
        for j,r in enumerate(rates): x=P2(seg(O,a,b),r*(1+.013*i)); x=decor(x if (i+j)%2 else x[:,::-1],.007+.006*((i*3+j)%4)); L.append((lvl(fd(x,.04,.4),-20),.018*((i*5+j*3)%7)))
    y=add(L); y=hall(bq(bq(y,'hp',180),'lp',6500),.55); y=lvl(y,-18)
    if big: s=lvl(fd(big[0],.12,1.6),-19); y=add([(y,0),(s,.10)])
    return fd(y[:int(tail*SR)],.03,min(1.4,tail*.5))
E={}
E['ooh1']=ooh([(2.2,4.2),(8.4,9.9)],[.84,.95],2.7); E['ooh2']=ooh([(11.2,13.0),(0,1.8)],[.86,.97],2.6); E['ooh3']=ooh([(14.0,15.8),(8.4,9.9)],[.82,.92],2.7)
E['ooh4']=ooh([(6.0,7.6),(11.2,13.0),(2.2,4.2)],[.80,.90,1.0],3.6,(M(28.4,32.2),)); E['ooh5']=ooh([(6.0,7.6),(14.0,15.8),(0,1.8)],[.82,.93,1.03],3.6,(M(254.9,258.8),)); E['ooh6']=ooh([(6.0,7.6),(8.4,9.9)],[.78,.88,.97],3.4,(M(309.2,312.2),))
E['cheer1']=fd(add([(lvl(M(303.8,309.2),-18),0),(lvl(P2(seg(R,14.0,18.0),.93),-22),.1)]),.15,1.6); E['cheer2']=fd(add([(lvl(M(87.2,93.5),-18),0),(lvl(P2(seg(R,60.0,64.5),.92),-22),.2)]),.2,1.8); E['cheer3']=fd(add([(lvl(M(50.4,56.5),-18),0),(lvl(C[:int(4.5*SR)],-22),.05)]),.12,2.0)
E['roar1']=fd(hall(add([(lvl(G[:int(9*SR)],-17),0),(lvl(C,-17),.05),(lvl(decor(H,.011),-18),.0),(lvl(M(28.4,33.5),-19),.0),(lvl(P2(seg(R,60,69),.9),-22),.2)]),.35)[:int(10*SR)],.10,4.5); E['roar2']=fd(hall(add([(lvl(P2(G[int(1*SR):int(8*SR)],1.04),-17),0),(lvl(P2(C,.95),-17),.0),(lvl(st('629884',6,16),-20),.1)]),.35)[:int(7.5*SR)],.10,3.2)
E['rise']=fd(add([(lvl(st('645337',34,42),-19),0),(lvl(P2(seg(R,30,37.5),.94),-23),0)]),2.0,2.4); E['clap']=fd(lvl(st('396549',6,12),-19),.5,2.6)
gap=int(.08*SR); y=[np.zeros((int(.2*SR),2))]; y[0][int(.1*SR)]=.99; pos=int(.2*SR); T={}
for k,x in E.items(): x=lim(x*(10**(3/20))); x=x*min(1,.9/np.abs(x).max()); T[k]=[round(pos/SR,4),round(len(x)/SR,4)]; y+=[x,np.zeros((gap,2))]; pos+=len(x)+gap; print(k,round(len(x)/SR,2),'s rms',round(20*np.log10(rms(x)),1))
y=np.concatenate(y); save(y,'crowd','96k'); json.dump(dict(loops=META,crowd=T),open(S+'snd/crowd.json','w')); print(round(len(y)/SR,1),'s',META)
