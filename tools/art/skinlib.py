import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import where
import numpy as np,sys,os; S=where.WORK; import rz
def nz(v): return v/max(np.linalg.norm(v),1e-12)
def frame(d,n): # columns: x=hinge axis, y=bone dir, z
    y=nz(d);x=nz(n-y*(n@y));return np.stack([x,y,np.cross(x,y)],1)
def quat(R):
    m=R;t=np.trace(m)
    if t>0:s=np.sqrt(t+1)*2;return np.array([.25*s,(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s])
    i=int(np.argmax(np.diag(m)));j,k=(i+1)%3,(i+2)%3;s=np.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2;q=np.zeros(4);q[0]=(m[k,j]-m[j,k])/s;q[1+i]=.25*s;q[1+j]=(m[j,i]+m[i,j])/s;q[1+k]=(m[k,i]+m[i,k])/s;return q
def q2R(q):
    q=q/np.linalg.norm(q,axis=-1,keepdims=True);w,x,y,z=np.moveaxis(q,-1,0)
    return np.moveaxis(np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]),(0,1),(-2,-1))
def rx(a):c,s=np.cos(a),np.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rzz(a):c,s=np.cos(a),np.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def ik2(a,t,l1,l2,pole):
    d=t-a;L=np.linalg.norm(d);L2=min(max(L,abs(l1-l2)+1e-4),(l1+l2)*.9995);u=d/L;p=nz(pole-u*(pole@u));c=(l1*l1+L2*L2-l2*l2)/(2*l1*L2);return a+u*l1*c+p*l1*np.sqrt(max(0,1-c*c)),a+u*L2
def cor(P,T,W,sig=.1,PT=None,WV=None):
    PT=P if PT is None else PT;WV=W if WV is None else WV
    C=PT[T].mean(1);A=np.linalg.norm(np.cross(PT[T[:,1]]-PT[T[:,0]],PT[T[:,2]]-PT[T[:,0]]),axis=1)/2;WT=WV[T].mean(1);n,b=W.shape;num=np.zeros((n,3));den=np.zeros(n)
    pr=[(j,k) for j in range(b) for k in range(j+1,b) if ((W[:,j]>.01)&(W[:,k]>.01)).any()]
    for j,k in pr:
        vi=np.where((W[:,j]>.004)&(W[:,k]>.004))[0];ti=np.where((WT[:,j]>.004)&(WT[:,k]>.004))[0]
        if not len(ti):continue
        for c in range(0,len(vi),2000):
            v=vi[c:c+2000];a1,a2=W[v,j][:,None],W[v,k][:,None];b1,b2=WT[ti,j][None],WT[ti,k][None];s=a1*a2*b1*b2*np.exp(-((a1*b2-a2*b1)**2)/sig**2)*A[ti][None];num[v]+=s@C[ti];den[v]+=s.sum(1)
    ok=den>1e-12;o=P.copy();o[ok]=num[ok]/den[ok][:,None];return o,ok
def skin(P,W,R,p0,p1,CR,mk):   # R[b] global rot, p0 rest joint, p1 posed joint
    M=np.einsum('vb,bij->vij',W,R);t=p1-np.einsum('bij,bj->bi',R,p0);tr=W@t;L=np.einsum('vij,vj->vi',M,CR)+tr
    q=np.stack([quat(r) for r in R]);dom=q[np.argmax(W,1)];sg=np.sign(np.einsum('vk,bk->vb',dom,q));sg[sg==0]=1;Q=np.einsum('vb,vb,bk->vk',W,sg,q);RQ=q2R(Q);out=L+np.einsum('vij,vj->vi',RQ,P-CR)
    lb=np.einsum('vij,vj->vi',M,P)+tr;return lb+(out-lb)*mk[:,None],RQ
