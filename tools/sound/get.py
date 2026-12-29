# download the recordings listed in recordings.json (all CC0) into WORK/dl/fs/raw
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','art')); import where
import json,subprocess,concurrent.futures as cf
OUT=os.path.join(where.WORK,'dl/fs/raw'); os.makedirs(OUT,exist_ok=True)
def get(r):
    p=os.path.join(OUT,f"{r['id']}.mp3")
    if not os.path.exists(p): subprocess.run(['curl','-fsSL','--retry','3','--max-time','100','-o',p,r['preview']],check=True)
    return r['id'],os.path.getsize(p),r['title'][:60]
with cf.ThreadPoolExecutor(6) as pool:
    for x in pool.map(get,json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'recordings.json')))): print(*x)
