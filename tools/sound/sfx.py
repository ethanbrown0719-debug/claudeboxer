# effects library: cut, layer and master one-shots, then pack them into one mono sprite
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import numpy as np,subprocess,json,sys
from scipy import signal
S=where.WORK+'/'; SR=44100; rng=np.random.default_rng(5)
def load(i,a=0,b=None,ch=1):
    c=['ffmpeg','-v','error','-ss',str(a)]+(['-t',str(b-a)] if b else [])+['-i',S+f'dl/fs/raw/{i}.mp3','-ac',str(ch),'-ar',str(SR),'-f','f32le','-']
    x=np.frombuffer(subprocess.run(c,capture_output=True).stdout,np.float32).astype(np.float64); return x if ch==1 else x.reshape(-1,ch)
def bq(x,kind,f,q=.707,g=0):
    w=2*np.pi*f/SR; A=10**(g/40); al=np.sin(w)/(2*q); c=np.cos(w)
    if kind=='lp': b=[(1-c)/2,1-c,(1-c)/2]; a=[1+al,-2*c,1-al]
    elif kind=='hp': b=[(1+c)/2,-(1+c),(1+c)/2]; a=[1+al,-2*c,1-al]
    elif kind=='bp': b=[al,0,-al]; a=[1+al,-2*c,1-al]
    elif kind=='pk': b=[1+al*A,-2*c,1-al*A]; a=[1+al/A,-2*c,1-al/A]
    elif kind=='ls': s=2*np.sqrt(A)*al; b=[A*((A+1)-(A-1)*c+s),2*A*((A-1)-(A+1)*c),A*((A+1)-(A-1)*c-s)]; a=[(A+1)+(A-1)*c+s,-2*((A-1)+(A+1)*c),(A+1)+(A-1)*c-s]
    elif kind=='hs': s=2*np.sqrt(A)*al; b=[A*((A+1)+(A-1)*c+s),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-s)]; a=[(A+1)-(A-1)*c+s,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-s]
    return signal.lfilter(np.array(b)/a[0],np.array(a)/a[0],x,axis=0)
def pitch(x,r): n=int(len(x)/r); return np.interp(np.arange(n)*r,np.arange(len(x)),x)
def env(n,a,d): t=np.arange(n)/SR; return np.minimum(1,t/max(a,1e-4))*np.exp(-np.maximum(0,t-a)/d)
def fade(x,i=.002,o=.03): n=len(x); a,b=int(i*SR),int(o*SR); x=x.copy(); x[:a]*=np.linspace(0,1,a); x[n-b:]*=np.linspace(1,0,b)**1.5; return x
def thump(f0,f1,d,n,a=.0015): t=np.arange(n)/SR; f=f1+(f0-f1)*np.exp(-t/.022); return np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,a,d)
def noise(n,lo,hi,d,a=.0006): return bq(bq(rng.standard_normal(n),'hp',lo),'lp',hi)*env(n,a,d)
def nrm(x,p=.95): return x*(p/(np.abs(x).max()+1e-9))
def sat(x,g): return np.tanh(x*g)/np.tanh(g)
def mix(*L):
    n=max(len(a)+int(o*SR) for a,o,_ in L); y=np.zeros(n)
    for a,o,g in L: k=int(o*SR); y[k:k+len(a)]+=a*g
    return y
def onsets(x,thr=.12,gap=.13,pre=.004):
    e=np.abs(signal.hilbert(bq(x,'hp',60)))[:]; k=int(.003*SR); e=np.convolve(e,np.ones(k)/k,'same'); m=e.max(); out=[]; i=0; g=int(gap*SR)
    while i<len(e):
        if e[i]>thr*m:
            j=i+int(e[i:i+int(.03*SR)].argmax()); s=i
            while s>0 and e[s]>.03*m and i-s<int(.02*SR): s-=1
            out.append((max(0,s-int(pre*SR)),e[j]/m)); i=j+g
        else: i+=1
    return out
def cuts(i,d,a=0,b=None,**k):
    x=load(i,a,b); o=onsets(x,**k); R=[]
    for q,(s,v) in enumerate(o):
        e=min(len(x),s+int(d*SR)); 
        if q+1<len(o): e=min(e,o[q+1][0]-int(.006*SR))
        if e-s>int(.06*SR): c=x[s:e]; R.append((fade(c,.001,min(.05,(e-s)/SR*.4)),v))
    return R
def bright(x): X=np.abs(np.fft.rfft(x*np.hanning(len(x))))**2; f=np.fft.rfftfreq(len(x),1/SR); return (X*f).sum()/X.sum()
OUT={}
def put(k,x,pk=.9): OUT[k]=nrm(fade(x,.0008,.02),pk)
G=cuts('637255',.34,gap=.16); G=[g for g in G if len(g[0])>.14*SR]; G.sort(key=lambda g:-bright(g[0])); print('glove punches',len(G),'brightness',int(bright(G[0][0])),int(bright(G[-1][0])))
slap=[c for c,_ in cuts('744400',.16)]; pads=[c for c,_ in cuts('753427',.24,thr=.06)]; bag=[c for c,_ in cuts('540131',.45,thr=.15,gap=.3)]; small=[c for c,_ in cuts('637252',.22,thr=.10)]; pats=[c for c,_ in cuts('734550',.16,thr=.16)]; pro=[c for c,_ in cuts('755836',.35,thr=.12,gap=.4)]
print('slaps',len(slap),'pads',len(pads),'bag',len(bag),'small',len(small),'pats',len(pats),'pro',len(pro))
hd=G[:len(G)//2]; bd=G[len(G)//2:]
# head shots: sharp leather crack over a short skull thud
for i in range(8):
    g=nrm(pitch(hd[(i*3)%len(hd)][0],rng.uniform(.96,1.1))); s=nrm(pitch(slap[(i*2)%len(slap)],rng.uniform(.72,.9))); n=int(.16*SR)
    put(f'hl{i+1}',sat(mix((bq(g,'pk',2600,1,4),0,1),(bq(s,'hp',900),.001,.28),(thump(230,95,.030,n),0,.45),(noise(n,1500,7000,.008),0,.18)),1.5),.8)
for i in range(8):
    g=nrm(pitch(hd[(i*3+1)%len(hd)][0],rng.uniform(.80,.92))); s=nrm(pitch(slap[(i*2+1)%len(slap)],rng.uniform(.6,.74))); p=nrm(pitch(pro[i%len(pro)],rng.uniform(.8,.95))); n=int(.34*SR)
    put(f'hh{i+1}',sat(mix((bq(g,'ls',160,.8,5),0,1),(bq(s,'hp',700),.0015,.42),(p,0,.45),(thump(190,58,.075,n),0,.95),(noise(n,1200,8500,.014),0,.30),(noise(n,250,1100,.045),.002,.30)),2.4),.95)
# body shots: dull and deep, the air going out
for i in range(8):
    g=nrm(pitch(bd[(i*3)%len(bd)][0],rng.uniform(.72,.86))); b=nrm(pitch(bag[i%len(bag)],rng.uniform(.85,1.0)))[:int(.3*SR)]; n=int(.32*SR)
    put(f'bo{i+1}',sat(mix((bq(g,'lp',2600),0,1),(bq(fade(b,.001,.12),'lp',1800),0,.42),(thump(150,52,.085,n),0,1.0),(noise(n,180,900,.050),.003,.32)),2.1),.92)
# blocks: glove on glove
for i in range(8):
    a=nrm(pitch(pads[(i*2)%len(pads)],rng.uniform(.95,1.15))); b=nrm(pitch(small[i%len(small)],rng.uniform(.9,1.1))); c=nrm(pitch(pats[i%len(pats)],rng.uniform(.8,1))); n=int(.12*SR)
    put(f'bk{i+1}',sat(mix((bq(a,'lp',4200),0,.9),(b,0,.55),(bq(c,'lp',5200),.002,.35),(thump(180,110,.022,n),0,.35)),1.5),.75)
# whooshes
W=[c for c,_ in cuts('875462',.30,thr=.12,gap=.5,pre=.05)]; w2=[load('719636'),load('719637'),load('389590')]; print('whoosh',len(W))
for i in range(6): put(f'wh{i+1}',fade(bq(bq(pitch(nrm(W[i%len(W)]),rng.uniform(.75,.95)),'hp',160),'lp',5200),.02,.09),.55)
for i in range(4): put(f'wb{i+1}',fade(mix((bq(pitch(nrm(w2[i%3]),rng.uniform(.55,.75)),'lp',3400),0,1),(bq(pitch(nrm(W[(i+2)%len(W)]),.6),'lp',2400),.02,.4)),.02,.12),.7)
# bodies hitting the canvas: boards underneath ring for a moment
F=[load('686711',.70,1.5),load('686711',8.15,9.1),load('841144',.18,1.2),load('250033',17.75,18.7),load('673424',1.02,1.9)]
def boards(n): t=np.arange(n)/SR; return sum(g*np.sin(2*np.pi*f*t+p)*np.exp(-t/d) for f,g,d,p in [(58,1,.20,0),(83,.7,.15,1),(121,.45,.10,2),(171,.3,.07,.5),(236,.16,.05,1.2)])
for i,f in enumerate(F): n=int(.8*SR); put(f'fa{i+1}',sat(mix((bq(nrm(pitch(f,.86)),'ls',140,.8,4),0,1),(boards(n)*env(n,.002,.5),.004,.62),(noise(n,120,700,.05),0,.35)),2.2),.95)
for i in range(3): n=int(.30*SR); put(f'st{i+1}',mix((boards(n)*env(n,.002,.12),0,.6),(noise(n,150,900,.02),0,.4)),.5)       # heavy steps
# shoe squeaks
Q=load('88502')
for i,(a,b) in enumerate([(1.58,1.80),(2.02,2.24),(3.34,3.60),(4.60,4.90),(6.92,7.20),(8.55,8.82)]): put(f'sq{i+1}',fade(bq(Q[int(a*SR):int(b*SR)],'hp',700),.006,.06),.5)
# bell: one clean strike with its natural ring
b=load('571096',279.78,286.6); o=onsets(b,.3,1)[0][0]; b=b[o:]; b=bq(bq(b,'hp',240),'pk',2900,1,2); put('bell',fade(sat(nrm(b),1.6),.0005,2.2),.95)
# ten second clapper: two pieces of wood
c=load('521010'); O=[s for s,v in onsets(c,.45,.25)][:3]; w=[fade(c[s:s+int(.25*SR)],.001,.1) for s in O]; k=[bq(nrm(pitch(x,.92)),'pk',1400,1.2,5) for x in w]; put('clap',mix((k[0],0,1),(k[1],.26,.95),(k[2%len(k)],.52,1)),.85)
# sharp breaths thrown out with each punch, and hurt grunts of air
B=load('777240')
for i,a in enumerate([.10,2.62,6.28,8.40,12.55,14.75]):
    x=B[int(a*SR):int((a+.30)*SR)]; put(f'br{i+1}',fade(bq(bq(pitch(x,rng.uniform(1.0,1.25)),'hp',700),'lp',7500)*env(int(len(x)/1.0),.012,.075)[:len(pitch(x,1.0))][:len(x)][:int(1e9)] if False else fade(bq(pitch(x,1.12),'hp',700),.012,.16),.01,.12),.5)
for i in range(3): n=int(.42*SR); x=B[int((14.75+i*.05)*SR):][:n]; f=bq(bq(x,'bp',620,1.1)*1.6+bq(x,'bp',1250,1.4)*.8,'lp',2600); put(f'gr{i+1}',fade(f*env(n,.012,.13),.004,.12),.62)
# camera shutters, rope, heart, interface
C=[c for c,_ in cuts('865191',.10,thr=.3,gap=.16)]
for i in range(4): put(f'sh{i+1}',bq(C[i*3%len(C)],'hp',900),.4)
rp=load('734598')
for i,a in enumerate([4.6,6.0,7.6]): put(f'ro{i+1}',mix((fade(bq(pitch(rp[int(a*SR):int((a+.6)*SR)],.7),'hp',150),.02,.2),0,1),(thump(120,60,.09,int(.3*SR)),0,.5)),.55)
n=int(.9*SR); put('heart',mix((thump(75,42,.07,int(.3*SR),.006),0,1),(thump(68,40,.06,int(.3*SR),.006),.26,.7),(np.zeros(n),0,0)),.8)
put('ui1',bq(small[0],'lp',3000)[:int(.09*SR)],.35); put('ui2',mix((bq(pads[3],'lp',3800)[:int(.14*SR)],0,1),(thump(160,90,.03,int(.1*SR)),0,.4)),.6); put('ui3',mix((fade(b[:int(1.1*SR)],.001,.8),0,.8),(np.zeros(100),0,0)),.42)
h=load('581334',0,2.6); put('horn',fade(bq(bq(h,'lp',2600),'hp',240),.02,.4),.6)
# sprite with a sync click so decoders that keep encoder padding can be corrected
gap=int(.05*SR); y=[np.zeros(int(.2*SR))]; y[0][int(.1*SR)]=.99; pos=int(.2*SR); T={}
for k,x in OUT.items(): T[k]=[round(pos/SR,4),round(len(x)/SR,4)]; y+= [x,np.zeros(gap)]; pos+=len(x)+gap
y=np.concatenate(y); y.astype(np.float32).tofile(S+'snd/sfx.f32'); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i',S+'snd/sfx.f32','-c:a','libmp3lame','-b:a','112k',where.ROOT+'/assets/snd/sfx.mp3']); json.dump(T,open(S+'snd/sfx.json','w')); print(len(OUT),'sounds',round(len(y)/SR,1),'s')
