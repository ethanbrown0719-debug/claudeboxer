import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import numpy as np,scipy.sparse as sp,sys,os
S=where.WORK; import rz
from concurrent.futures import ThreadPoolExecutor
def adj(li,n):
    q=li.reshape(-1,4); a=np.concatenate([q[:,k] for k in range(4)]);b=np.concatenate([q[:,(k+1)%4] for k in range(4)])
    A=sp.coo_matrix((np.ones(2*len(a),np.float32),(np.r_[a,b],np.r_[b,a])),shape=(n,n)).tocsr(); A.data[:]=1; return A
def smoother(A):
    W=A+sp.eye(A.shape[0],format='csr',dtype=np.float32); W=sp.diags((1/np.asarray(W.sum(1)).ravel()).astype(np.float32))@W; return W.tocsr().astype(np.float32)
def smooth(W,x,n):
    x=x.astype(np.float32); one=x.ndim==1
    if one:x=x[:,None]
    with ThreadPoolExecutor(4) as ex:
        def run(c):
            v=x[:,c]
            for _ in range(n): v=W@v
            return v
        x=np.stack(list(ex.map(run,range(x.shape[1]))),1)
    return x[:,0] if one else x
def base_ids(lt0): n1=np.where(lt0==4,4,3); return np.repeat(np.arange(len(lt0)),n1),np.repeat(np.arange(len(lt0)),n1*4),np.repeat(np.arange(len(lt0)),n1*16)
