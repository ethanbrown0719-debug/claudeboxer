# render speech lines with Kokoro: python3 voice.py lines.json outdir [worker n]
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import sys,json,os,numpy as np,time
S=where.WORK+'/'; K=S+'dl/kokoro/'
def make():
    if not os.path.exists(K+'voices.npz'):
        d={f[:-4]:np.fromfile(K+'voices/'+f,np.float32).reshape(-1,1,256) for f in os.listdir(K+'voices') if f.endswith('.bin') and os.path.getsize(K+'voices/'+f)>400000}
        with open(K+'voices.npz','wb') as fh: np.savez(fh,**d)
make()
import onnxruntime as ort
from kokoro_onnx import Kokoro
import soundfile as sf
so=ort.SessionOptions(); so.intra_op_num_threads=int(os.environ.get('T','2')); so.inter_op_num_threads=1
k=Kokoro.from_session(ort.InferenceSession(K+'model.onnx',so,providers=['CPUExecutionProvider']),K+'voices.npz')
import re
PH={'Quaye':'kwˈeɪ','Dolan':'dˈoʊlən','Horeniuk':'hɔːɹˈɛnjuːk','Vadym':'vɑːdˈiːm','Ikenna':'iːkˈɛnə','Adaru':'ɐdˈɑːɹuː','Teo':'tˈeɪoʊ','Arriaga':'ˌɑːɹiˈɑːɡə','Galway':'ɡˈɔːlweɪ','Lviv':'ləvˈiːv','Harmattan':'hˌɑːɹmətˈæn','Riku':'ɹˈiːkuː'}
from kokoro_onnx.tokenizer import Tokenizer
TK=Tokenizer()
def phon(t,lang):
    o=''
    for part in re.split('('+'|'.join(PH)+')',t):
        if part in PH: o+=(' ' if o and o[-1] not in ' ' else '')+PH[part]
        elif part.strip():
            q=TK.phonemize(part.strip(),lang); lead=part[0] in ',.!?;:'
            o+=('' if lead or not o else ' ')+q
        elif part: o+=' '
    return re.sub(r'\s+',' ',o).strip()
L=json.load(open(sys.argv[1])); out=sys.argv[2]; os.makedirs(out,exist_ok=True); w=int(sys.argv[3]) if len(sys.argv)>3 else 0; n=int(sys.argv[4]) if len(sys.argv)>4 else 1
t=time.time(); tot=0
for i,l in enumerate(L):
    if i%n!=w: continue
    p=f"{out}/{l['id']}.wav"
    if os.path.exists(p): continue
    v=l['v']
    if '+' in v:
        a,b=v.split('+'); style=k.get_voice_style(a)*.5+k.get_voice_style(b)*.5
    else: style=k.get_voice_style(v)
    lg='en-gb' if v.startswith('b') else 'en-us'
    x,sr=k.create(phon(l['t'],lg),voice=style,speed=l.get('s',1.0),is_phonemes=True) if any(q in l['t'] for q in PH) else k.create(l['t'],voice=style,speed=l.get('s',1.0),lang=lg); sf.write(p,x,sr); tot+=len(x)/sr
print('done',w,round(time.time()-t,1),'s for',round(tot,1),'s audio')
