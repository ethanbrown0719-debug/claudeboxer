# original score: menu theme (seamless loop), win and loss cues
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import numpy as np,subprocess,struct,json,concurrent.futures as cf
S=where.WORK+'/'; src=open(where.ROOT+'/tools/sound/sfx.py').read().split('OUT={}')[0]; exec(src); rng=np.random.default_rng(11); SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'
def vlq(n):
    b=[n&127]; n>>=7
    while n: b.append((n&127)|128); n>>=7
    return bytes(b[::-1])
def midi(notes,prog,bpm,ch=0,bank=0,exprs=()): # notes: (beat,dur,pitch,vel)
    T=480; ev=[]
    for b,d,p,v in notes:
        a=max(0,b+rng.normal(0,.008)); ev.append((int(a*T),1,bytes([0x90|ch,int(p),int(np.clip(v+rng.normal(0,4),1,127))]))); ev.append((int((a+d)*T),0,bytes([0x80|ch,int(p),0])))
    for b,c,v in exprs: ev.append((int(b*T),-1,bytes([0xB0|ch,c,int(v)])))
    ev.sort(key=lambda e:(e[0],e[1])); t=0; d=b'\x00\xff\x51\x03'+struct.pack('>I',int(6e7/bpm))[1:]+b'\x00'+bytes([0xC0|ch,prog])
    for a,_,m in ev: d+=vlq(a-t)+m; t=a
    d+=b'\x00\xff\x2f\x00'; return b'MThd'+struct.pack('>IHHH',6,0,1,T)+b'MTrk'+struct.pack('>I',len(d))+d
def render(name,notes,prog,bpm,ch=0,exprs=()):
    f=S+f'snd/m_{name}'; open(f+'.mid','wb').write(midi(notes,prog,bpm,ch,0,exprs)); subprocess.run(['fluidsynth','-ni','-q','-F',f+'.wav','-O','s16','-r','44100','-g','.6','-R','0','-C','0',SF,f+'.mid'],capture_output=True)
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f+'.wav','-f','f32le','-ac','2','-ar','44100','-'],capture_output=True).stdout,np.float32).reshape(-1,2).astype(np.float64); return x
def ir(t,lo,hi,seed,pre): n=int(t*SR); r=np.random.default_rng(seed).standard_normal((n,2))*np.exp(-np.arange(n)/SR/(t/6.5))[:,None]; r=bq(bq(r,'lp',hi),'hp',lo); r[:int(pre*SR)]=0; return r/np.sqrt((r**2).sum(0))
HALL=ir(3.0,180,5200,3,.025); ROOM=ir(.9,250,7500,4,.008)
def rev(x,I,w): return np.stack([signal.fftconvolve(x[:,c],I[:,c]) for c in (0,1)],1)*w
def st2(x,p=0): return np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)],1)*1.2
def lim(x,c=.90):
    e=np.abs(x).max(1); k=int(.005*SR); from scipy.ndimage import maximum_filter1d,uniform_filter1d
    g=np.minimum(1,c/np.maximum(maximum_filter1d(e,2*k+1),1e-6)); g=uniform_filter1d(g,2*k+1); return np.clip(x*g[:,None],-.98,.98)
def comp(x,th,ra,at=.012,re=.16,mk=1): # bus compressor
    e=np.abs(x).max(1); a,r=np.exp(-1/(at*SR)),np.exp(-1/(re*SR)); d=e[::16]; o=np.zeros(len(d)); g=0; A,R=a**16,r**16
    for i,v in enumerate(d): c=A if v>g else R; g=c*g+(1-c)*v; o[i]=g
    o=np.interp(np.arange(len(e)),np.arange(len(d))*16,o); db=20*np.log10(np.maximum(o,1e-5)); gr=np.where(db>th,(th-db)*(1-1/ra),0); return x*(10**(gr/20))[:,None]*mk
def buf(sec): return np.zeros((int(sec*SR),2))
def put_(y,x,t,g=1):
    k=int(t*SR); 
    if k>=len(y): return
    m=min(len(x),len(y)-k); y[k:k+m]+=x[:m]*g
# ---- drum voices
def kick(): n=int(.42*SR); t=np.arange(n)/SR; f=47+130*np.exp(-t/.028)+60*np.exp(-t/.006); return sat(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.13)*1.2+noise(n,1800,9000,.004)*.35,2.0)
def snare(): n=int(.45*SR); b=noise(n,1100,9500,.105)*.9+noise(n,300,1500,.05)*.5; cl=sum(np.concatenate([np.zeros(int(d*SR)),noise(n,900,6500,.016)])[:n] for d in (0,.011,.021))*.5; return sat(b+cl+thump(260,185,.06,n)*.8,1.8)
def hat(d,g=1): n=int(max(.05,d*4)*SR); return bq(rng.standard_normal(n),'hp',7800)*env(n,.0008,d)*g*.5
def boom(): n=int(2.2*SR); t=np.arange(n)/SR; f=38+46*np.exp(-t/.10); return sat(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.62)*1.3+noise(n,60,500,.10)*.5,1.6)
def sub(p,d,slide=0): n=int((d+.06)*SR); t=np.arange(n)/SR; f0=440*2**((p-69)/12); f=f0*2**(slide*np.clip((t-d*.55)/(d*.4),0,1)/12)*(1+.9*np.exp(-t/.018)); x=np.sin(2*np.pi*np.cumsum(f)/SR); e=np.minimum(1,t/.004)*np.minimum(1,np.maximum(0,(d-t)/.05+1)); return np.tanh(x*2.1)*e*np.exp(-t/1.6)*.85
def riser(d): n=int(d*SR); t=np.linspace(0,1,n); x=rng.standard_normal(n); y=np.zeros(n); B=48; 
def sweep(d,up=1):
    n=int(d*SR); x=rng.standard_normal(n+4096); out=np.zeros(n+4096); w=np.hanning(2048); 
    for i in range(0,n+2048,512):
        q=np.clip(i/n,0,1); q=q if up else 1-q; X=np.fft.rfft(x[i:i+2048]*w); f=np.fft.rfftfreq(2048,1/SR); c=300*(26**q); X*=np.exp(-((np.log(np.maximum(f,1)/c))/.55)**2); out[i:i+2048]+=np.fft.irfft(X)*w*(q**2.2)
    return out[:n]/(np.abs(out).max()+1e-9)

def song():
    BPM=84; B=60/BPM; bars=24; beats=bars*4; L=beats*B; TAIL=4.5
    # harmony, one entry per bar: (root midi, chord tones)
    Dm,Bb,F,C,Gm,A,Dmc=(38,[50,53,57,62]),(34,[50,53,58,62]),(41,[53,57,60,65]),(36,[52,55,60,64]),(31,[50,55,58,62]),(33,[49,52,57,61]),(36,[50,53,57,62])
    H=[Dm,Dm,Bb,Bb,Gm,Gm,A,A, Dm,Dmc,Bb,A,Dm,Dmc,Gm,A, Dm,Bb,F,C,Dm,Bb,Gm,A]
    osti,low,brs,hrn,cho,tim,pno,trem,taik,celli=[],[],[],[],[],[],[],[],[],[]
    pat=[0,2,1,2,3,2,1,2,0,2,1,2,3,2,1,3]; acc=[1,0,0,1,0,0,1,0,1,0,0,1,0,0,1,0]
    for b,(r,ch) in enumerate(H):
        t=b*4; sec=b//8; q=b%8
        # staccato strings: quiet at first, then the engine of the piece
        for i in range(16):
            if sec==0 and b<2: continue
            v=(46 if sec==0 else 66 if sec==1 else 74)+(22 if acc[i] else 0)+(b%8)*1.2; osti.append((t+i*.25,.16,ch[pat[i]]+12,v)); 
            if sec>0 and acc[i]: osti.append((t+i*.25,.16,ch[pat[i]],v-6))
        low.append((t,3.7,r,78 if sec else 60)); low.append((t,3.7,r+12,70 if sec else 50))
        if sec==0:
            m={0:[(0,1.4,62),(1.5,.4,65),(2,1.9,69)],1:[(0,2.8,67),(3,.4,65),(3.5,.4,64)],2:[(0,1.4,62),(1.5,.4,65),(2,1.9,70)],3:[(0,3.4,69)],4:[(0,1.4,67),(1.5,.4,70),(2,1.9,74)],5:[(0,2.8,72),(3,.4,70),(3.5,.4,67)],6:[(0,1.9,69),(2,1.9,73)],7:[(0,3.4,69)]}[q]
            for s,d,p in m: pno.append((t+s,d,p,74)); pno.append((t+s,d,p-12,66))
            pno.append((t,3.8,r,70)); pno.append((t,3.8,r-12,66)); trem.append((t,3.9,ch[1]+12,34+b*3)); trem.append((t,3.9,ch[2]+12,34+b*3))
        if sec>=1:
            rh=[(0,.9),(1.5,.35),(2.5,.35),(3,.35)] if q%2==0 else [(0,.9),(1.5,.35),(2,.35),(2.75,.2),(3,.8)]
            for s,d in rh:
                for p in (r+12,r+19,r+24): brs.append((t+s,d,p,92 if s==0 else 80))
            tim+= [(t,.8,r+12 if r+12<=53 else r,100)]+([(t+3.5+i*.125,.12,r+12,60+i*12) for i in range(4)] if q in(3,7) else [])
        if sec==2:
            mel={0:[(0,1.5,69),(1.5,.5,74),(2,2,77)],1:[(0,1.5,77),(1.5,.5,74),(2,1,70),(3,1,74)],2:[(0,1.5,72),(1.5,.5,77),(2,2,81)],3:[(0,1.5,79),(1.5,.5,76),(2,1,72),(3,1,76)],4:[(0,1.5,77),(1.5,.5,76),(2,2,74)],5:[(0,1.5,74),(1.5,.5,77),(2,2,82)],6:[(0,1.5,79),(1.5,.5,77),(2,1,74),(3,1,70)],7:[(0,2,73),(2,1.9,69)]}[q]
            for s,d,p in mel: hrn.append((t+s,d*.97,p-12,98)); hrn.append((t+s,d*.97,p,80))
            for p in ch: cho.append((t,3.95,p+12,82))
        if sec==1:
            for p in ch[1:]: cho.append((t,3.95,p,56))
            cl=[(0,.9,ch[2]+12),(1,.9,ch[3]+12),(2,1.9,ch[1]+12)] if q%2==0 else [(0,1.4,ch[3]+12),(1.5,.4,ch[2]+12),(2,1.9,ch[0]+12)]
            celli+=[(t+s,d,p,84) for s,d,p in cl]
        # taikos
        T0=[(0,110),(.75,70),(1.5,92),(2,60),(2.75,74),(3,100),(3.5,72)] if sec else ([(0,96),(3,62),(3.5,74)] if b>=4 else [(0,80)] if b>=2 else [])
        taik+=[(t+s,.5,45 if i%3 else 38,v) for i,(s,v) in enumerate(T0)]
        if q==7: taik+=[(t+2+i*.25,.3,41+i%3*3,64+i*7) for i in range(8)]
    swell=[(0,11,50)]+[(b,11,60+45*np.sin(np.pi*((b%8)/8))**2) for b in range(0,beats)]
    J=[('osti',osti,48),('osti2',osti,45),('low',low,43),('cel',celli,42),('brs',brs,61),('tbn',brs,57),('tuba',[(a,d,p-12 if p>45 else p,v) for a,d,p,v in brs[::3]],58),('hrn',hrn,60),('tpt',[(a,d,p,v-14) for a,d,p,v in hrn[1::2]],56),('cho',cho,52),('tim',tim,47),('pno',pno,0),('trem',trem,44),('taik',taik,116)]
    with cf.ThreadPoolExecutor(2) as ex: R=dict(zip([j[0] for j in J],ex.map(lambda j:render(j[0],j[1],j[2],BPM,0,swell if j[0] in('cho','trem') else ()),J)))
    N=L+TAIL; Y={k:buf(N) for k in('dry','hall','drum','sub')}
    G=dict(osti=(.9,.30,('hp',180)),osti2=(.55,.25,('hp',200)),low=(1.0,.15,('lp',1800)),cel=(1.0,.35,('hp',110)),brs=(.62,.30,('hp',90)),tbn=(.80,.28,('hp',70)),tuba=(.8,.15,('lp',1400)),hrn=(1.15,.55,('hp',120)),tpt=(.42,.45,('hp',220)),cho=(.95,.60,('hp',180)),tim=(1.0,.30,('hp',45)),pno=(.95,.45,('hp',60)),trem=(.8,.5,('hp',240)),taik=(1.25,.30,('hp',38)))
    for k,(g,h,f) in G.items():
        x=bq(R[k],f[0],f[1]); 
        if k in('brs','tbn'): x=bq(np.tanh(x*2.2)/1.7,'pk',1500,.8,2)
        if k in('osti','osti2'): x=bq(x,'pk',3200,.9,4)
        put_(Y['dry'],x,0,g*2.2); put_(Y['hall'],x,0,g*h*2.2)
    K,SN,BO=kick(),snare(),boom()
    for b in range(bars):
        t0=b*4*B; sec=b//8; q=b%8; r=H[b][0]
        ks=[0] if b<4 else [0,2.5] if sec==0 else ([0,.75,2.5,3.25] if q%2==0 else [0,1.75,2.5]) 
        for s in ks: put_(Y['drum'],st2(K),t0+s*B,.95)
        if b>=4:
            for s in ([2] if sec==0 else [2]): put_(Y['drum'],st2(SN),t0+s*B,.62 if sec==0 else .85)
            if sec and q in(3,7): put_(Y['drum'],st2(SN),t0+3.75*B,.35)
            for i in range(8 if sec==0 else 16):
                s=i*(.5 if sec==0 else .25); 
                if sec and i in(6,7,14) and q%2: 
                    for z in range(3): put_(Y['drum'],st2(hat(.018),.25),t0+(s+z/12)*B,.22)
                    continue
                put_(Y['drum'],st2(hat(.022 if i%4 else .03),.25 if i%2 else -.1),t0+s*B,(.36 if i%2==0 else .20))
            if sec and q%4==2: put_(Y['drum'],st2(hat(.16),-.3),t0+3.5*B,.3)
        sp=r if r>=33 else r+12
        for s,d,sl in ([(0,3.6,0)] if sec==0 and b>=4 else [(0,1.35,0),(1.5,.9,0),(2.5,1.4,(-2 if q%4==3 else 0))] if sec else []): put_(Y['sub'],st2(sub(sp,d*B,sl)),t0+s*B,.50)
        if q==0: put_(Y['drum'],st2(BO),t0,.85)
        if q==7: put_(Y['hall'],st2(sweep(4*B),0),t0,.20)
    cr=render('crash',[(b*4,3,49,110 if b else 70) for b in (8,16)],0,BPM,9); put_(Y['hall'],cr,0,1.6)
    m=Y['dry']+Y['drum']+Y['sub']; w=rev(Y['hall'],HALL,.95); m[:len(w)]+=w[:len(m)]; w=rev(Y['drum'],ROOM,.16); m+=w[:len(m)]
    # duck the orchestra a touch under the kick, then glue and loop the tail round to the front
    m=bq(m,'hp',28); m=bq(bq(m,'ls',90,.7,1),'hs',7000,.7,2.5); m/=np.sqrt((m**2).mean())*6.2; m=comp(m,-15,2.4,mk=1.35); n=int(L*SR); y=m[:n].copy(); tl=m[n:]; y[:len(tl)]+=tl; y=lim(sat(y,1.15)*1.02); g=int(.25*SR); return np.concatenate([y[-g:],y,y[:g]]),L,B
def cue(win):
    BPM=88 if win else 66; B=60/BPM; J=[]
    if win:
        P=[(38,[62,66,69,74]),(43,[62,67,71,74]),(45,[61,64,69,73]),(38,[62,66,69,74])]; brs,cho,strs,tim,tpt=[],[],[],[],[]
        for b,(r,c) in enumerate(P):
            t=b*4; d=4 if b<3 else 6
            for p in c: cho.append((t,d,p,96)); strs.append((t,d,p,84)); strs.append((t,d,p+12,70))
            for s,l in ((0,1.4),(1.5,.4),(2,1.9)) if b<3 else ((0,5),): brs+=[(t+s,l,p,104) for p in (r+12,r+19,c[1],c[2])]
            tim+=[(t,.9,r+12 if r<41 else r,112)]+[(t+3+i*.125,.12,45,60+i*8) for i in range(8)]*(b<3)
        tpt=[(0,1.4,74,100),(1.5,.4,78,96),(2,1.9,81,108),(4,1.4,79,104),(5.5,.4,78,96),(6,1.9,74,100),(8,1.4,76,104),(9.5,.4,78,98),(10,1.9,81,110),(12,5.5,86,116)]; J=[('w1',brs,61),('w2',brs,60),('w3',tpt,56),('w4',cho,52),('w5',strs,48),('w6',tim,47)]; g=[.75,1.0,.75,1.0,.9,1.1]; dur=11.5; hits=[0,4,8,12]
    else:
        P=[(38,[62,65,69]),(34,[62,65,70]),(31,[62,67,70]),(33,[61,64,69]),(26,[62,65,69])]; pno,strs,cel=[],[],[]
        for b,(r,c) in enumerate(P[:4]):
            t=b*3; pno+=[(t,2.9,r,70),(t,2.9,r+12,64)]+[(t+i*.5+.5,.9,p,58) for i,p in enumerate(c)]; strs+=[(t,3,p,58) for p in c]
        pno+=[(12,5,38,72),(12,5,26,70),(12.1,5,62,56),(12.2,5,65,54),(12.3,5,69,52)]; strs+=[(12,4.5,p,52) for p in (50,57,62,65)]; cel=[(0,1.9,69,84),(2,1,67,78),(3,2.4,65,82),(5.5,.5,64,74),(6,1.9,62,84),(8,1,64,78),(9,2.8,61,82),(12,4.5,62,76)]; J=[('l1',pno,0),('l2',strs,48),('l3',cel,42)]; g=[1.2,.9,1.1]; dur=15; hits=[0]
    R=[render(n,no,p,BPM) for n,no,p in J]; y=buf(dur); h=buf(dur)
    for x,k in zip(R,g): put_(y,x,0,k*2); put_(h,x,0,k*1.1)
    for s in hits: put_(y,st2(boom()),s*B,.55 if win else .3)
    w=rev(h,HALL,1.0); y+=w[:len(y)]; y=bq(y,'hp',30); y/=np.sqrt((y**2).mean())*6.6; y=lim(sat(comp(y,-14,2,mk=1.2),1.1)); o=int(2.6*SR); y[-o:]*=(np.linspace(1,0,o)**1.7)[:,None]; return y
def save(x,f,br): x.astype(np.float32).tofile(S+f'snd/{f}.f32'); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i',S+f'snd/{f}.f32','-c:a','libmp3lame','-b:a',br,'-joint_stereo','1',where.ROOT+f'/assets/snd/{f}.mp3'])
y,L,B=song(); save(y,'theme','128k'); json.dump(dict(theme=[.25,round(L,5)],bar=round(B*4,5)),open(S+'snd/music.json','w')); a=cue(1); save(a,'win','112k'); b=cue(0); save(b,'lose','112k'); print(round(L,2),'s loop; rms',[round(20*np.log10(np.sqrt((q**2).mean())),1) for q in (y,a,b)],'pk',[round(float(np.abs(q).max()),2) for q in(y,a,b)])
