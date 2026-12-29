import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import numpy as np,gzip,os,functools
R=os.path.join(where.WORK,'dl/mh/mpfb/data')
def loadobj():
    V=[];F=[];FT=[];G=[];VT=[];g=''
    for l in open(R+'/3dobjs/base.obj'):
        if l.startswith('v '):V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '):VT.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '):g=l[2:].strip()
        elif l.startswith('f '):
            p=[q.split('/') for q in l.split()[1:]]; F.append([int(q[0])-1 for q in p]);FT.append([int(q[1])-1 for q in p]);G.append(g)
    return np.array(V),np.array(VT),F,FT,G
@functools.lru_cache(None)
def target(name,n=19158):
    D=np.zeros((n,3))
    for l in gzip.open(f'{R}/targets/{name}.target.gz','rt'):
        if l[0] in '#\n':continue
        a=l.split();D[int(a[0])]=[float(x) for x in a[1:4]]
    return D
def conv(D): return np.stack([D[...,0],-D[...,2],D[...,1]],-1)/10.0   # decimetre y-up -> metre z-up facing -y
