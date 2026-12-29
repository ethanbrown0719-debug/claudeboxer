# master the speech and pack it into two mono sprites; write the offset tables the game reads
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import numpy as np,subprocess,json,os,sys
import soundfile as sf
S=where.WORK+'/snd/'; SR=24000; OUT=where.ROOT+'/assets/snd/'
src=open(where.ROOT+'/tools/sound/sfx.py').read().split('OUT={}')[0].replace('SR=44100','SR=24000'); exec(src); S=where.WORK+'/snd/'; SR=24000
L=json.load(open(S+'lines.json'))
def comp(x,th,ra,at=.004,re=.09):
    e=np.abs(x); a,r=np.exp(-1/(at*SR/8)),np.exp(-1/(re*SR/8)); d=np.array([e[i:i+8].max() for i in range(0,len(e),8)]); o=np.zeros(len(d)); g=0
    for i,v in enumerate(d): c=a if v>g else r; g=c*g+(1-c)*v; o[i]=g
    o=np.interp(np.arange(len(e)),np.arange(len(d))*8,o); db=20*np.log10(np.maximum(o,1e-5)); return x*10**(np.where(db>th,(th-db)*(1-1/ra),0)/20)
def trim(x,pre=.02,post=.10):
    k=int(.01*SR); e=np.sqrt(np.convolve(x**2,np.ones(k)/k,'same')); m=e.max(); w=np.where(e>m*.02)[0]; return x[max(0,w[0]-int(pre*SR)):min(len(x),w[-1]+int(post*SR))]
def loud(x): # gated, speech-weighted level
    y=bq(bq(x,'hp',200),'hs',2000,.7,4); k=int(.05*SR); p=np.array([(y[i:i+k]**2).mean() for i in range(0,max(1,len(y)-k),k//2)]); p=p[p>p.max()*.02]; return 10*np.log10(p.mean())
def lim(x,c=.93):
    from scipy.ndimage import maximum_filter1d,uniform_filter1d; k=int(.003*SR); g=np.minimum(1,c/np.maximum(maximum_filter1d(np.abs(x),2*k+1),1e-6)); return np.clip(x*uniform_filter1d(g,2*k+1),-.98,.98)
def echo(x,D):
    n=len(x)+int((max(d for d,_,_ in D)+.05)*SR); y=np.zeros(n); y[:len(x)]=x
    for d,g,f in D: k=int(d*SR); y[k:k+len(x)]+=bq(x,'lp',f)*g
    return y
def nl(x,t): return x*10**((t-loud(x))/20)
def play(x): x=bq(bq(bq(bq(x,'hp',95),'pk',250,.9,-2),'pk',3300,.9,4.5),'hs',7500,.7,2); return nl(sat(comp(nl(x,-20),-22,3.2),1.7),-17)       # broadcast booth
def anal(x): x=bq(bq(bq(x,'hp',80),'pk',300,.9,-1.5),'pk',2900,.9,3.5); return nl(sat(comp(nl(x,-20),-22,3),1.5),-18)
def ann(x): x=bq(bq(bq(bq(pitch(x,.985),'hp',150),'lp',6800),'pk',1500,.8,4),'pk',2800,1.0,3); x=sat(comp(nl(x,-18),-22,4),2.4); return nl(echo(x,[(.083,.24,3400),(.171,.17,2400),(.262,.10,1800)]),-17)   # house PA
def ref(x): x=pitch(x,1.05); x=bq(bq(bq(x,'hp',170),'pk',1250,.7,5),'pk',2700,.8,5); x=sat(comp(nl(x,-16),-24,5),3.2); return nl(echo(x,[(.031,.16,3200),(.067,.10,2200)]),-17)      # shouting across a ring
def trn(x): x=pitch(x,.97); x=bq(bq(bq(x,'hp',110),'pk',900,.8,3),'pk',2600,.9,4); x=sat(comp(nl(x,-16),-24,4.5),2.8); return nl(echo(x,[(.022,.14,2600)]),-18)
CH=dict(c=play,n=play,a=anal,r=ann,f=ref,t=trn); P={'ring':[],'talk':[]}
for l in L:
    x,sr=sf.read(S+'v/'+l['id']+'.wav'); assert sr==SR; k=l['id'].split('.')[0]; y=lim(CH[k](trim(x.astype(np.float64)))); y=fade(y,.004,.03); P['ring' if k in 'rft' else 'talk'].append((l['id'],y))
R={}
for f,A in P.items():
    gap=int(.06*SR); y=[np.zeros(int(.2*SR))]; y[0][int(.1*SR)]=.99; pos=len(y[0]); T={}
    for k,x in A: T[k]=[round(pos/SR,3),round(len(x)/SR,3)]; y+=[x,np.zeros(gap)]; pos+=len(x)+gap
    y=np.concatenate(y); y.astype(np.float32).tofile(S+f+'.f32'); subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i',S+f+'.f32','-c:a','libmp3lame','-b:a','56k',OUT+f+'.mp3'],check=True); R[f]=T; print(f,len(A),'lines',round(len(y)/SR,1),'s',os.path.getsize(OUT+f+'.mp3'))
sfx=json.load(open(S+'sfx.json')); cr=json.load(open(S+'crowd.json')); mu=json.load(open(S+'music.json'))
def js(T): return '{\n'+''.join(f"  '{k}': [{a}, {b}],\n" for k,(a,b) in T.items())+'}'
open(where.ROOT+'/src/sounds.js','w').write('// Where each sound sits inside its file: [start, length] in seconds. Written by tools/pack.py.\n'+f"export const SFX = {js(sfx)};\n\nexport const CROWD = {js(cr['crowd'])};\n\n// loops carry a short copy of their own ends, so the seam falls inside the file\nexport const LOOPS = {js({**cr['loops'],'theme':mu['theme']})};\n\n// ring announcer (r), referee (f), trainer (t)\nexport const RING = {js(R['ring'])};\n\n// play-by-play (c, n) and analyst (a)\nexport const TALK = {js(R['talk'])};\n")
D=R['ring']; print({k:v[1] for k,v in D.items() if k[0]=='r'})
