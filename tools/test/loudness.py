# Loudness of a recorded bout, track by track: python3 loudness.py <prefix> (record it with record.mjs first)
import numpy as np, wave, json, sys
from scipy.signal import bilinear_zpk, sosfilt, butter
W=sys.argv[1]
def rd(k):
    w=wave.open(f'{W}_{k}.wav'); r=w.getframerate(); d=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,2).astype(np.float32)/32768; return r,d
def kw(d,r): # K-weighting approx: high shelf + highpass
    from scipy.signal import lfilter
    f0,G,Q=1681.97,3.99984,.7071752; K=np.tan(np.pi*f0/r); Vh=10**(G/20); Vb=Vh**.49966677
    a0=1+K/Q+K*K; b=[(Vh+Vb*K/Q+K*K)/a0,2*(K*K-Vh)/a0,(Vh-Vb*K/Q+K*K)/a0]; a=[1,2*(K*K-1)/a0,(1-K/Q+K*K)/a0]; y=lfilter(b,a,d,axis=0)
    f0,Q=38.135,.5003; K=np.tan(np.pi*f0/r); a=[1,2*(K*K-1)/(1+K/Q+K*K),(1-K/Q+K*K)/(1+K/Q+K*K)]; return lfilter([1,-2,1],a,y,axis=0)
def lufs(d,r,win=.4,hop=.1):
    y=kw(d,r); p=(y**2).sum(1); c=np.concatenate([[0],np.cumsum(p)]); n=int(win*r); h=int(hop*r); i=np.arange(0,len(p)-n,h); return -.691+10*np.log10((c[i+n]-c[i])/n+1e-12)
S={k:rd(k) for k in ['mix','talk','crowd','fx','ring','music']}; r=S['mix'][0]
m=S['mix'][1]; print('seconds',len(m)/r,'peak',np.abs(m).max().round(3),'samples at full scale',int((np.abs(m)>.999).sum()))
L={k:lufs(S[k][1],r) for k in S}; n=min(map(len,L.values())); L={k:v[:n] for k,v in L.items()} # the tracks can end a block apart
g=L['mix'][L['mix']>-70]; g2=g[g>-0.691+10*np.log10(np.mean(10**((g+.691)/10)))-10]; print('integrated',(-.691+10*np.log10(np.mean(10**((g2+.691)/10)))).round(1))
ev=json.load(open(W+'_ev.json')); 
ph=[(e[0]/1000,e[2]) for e in ev if e[1]=='phase']; print('phases',[(round(a,1),b) for a,b in ph])
print('kd',[(round(e[0]/1000,1),e[1]) for e in ev if e[1] in('knockdown','resume','ko','stop')])
n=len(L['mix'])
print('  t   mix  talk crowd  fx   ring music')
for t in range(0,int(n*.1),3):
    a=slice(t*10,t*10+30); print('%4d '%t+' '.join('%5.1f'%(-.691+10*np.log10(np.mean(10**((np.maximum(L[k][a],-90)+.691)/10)))) for k in ['mix','talk','crowd','fx','ring','music']))
tk=(L['talk']>-45); rest=10*np.log10(sum(10**(L[k]/10) for k in ['crowd','fx','music','ring'])); print('talk active %.0f%%  talk level %.1f  rest while talking %.1f  margin median %.1f p10 %.1f'%(tk.mean()*100,np.median(L['talk'][tk]),np.median(rest[tk]),np.median((L['talk']-rest)[tk]),np.percentile((L['talk']-rest)[tk],10)))
rg=(L['ring']>-45); rr=10*np.log10(sum(10**(L[k]/10) for k in ['crowd','fx','music','talk'])); print('ring voices active %.0f%% level %.1f rest %.1f'%(rg.mean()*100,np.median(L['ring'][rg]),np.median(rr[rg])))
