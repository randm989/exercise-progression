import numpy as np
from load import load
def normed(p='body-7.glb'):
    P,N,I=load(p)
    P=np.stack([-P[:,2],P[:,1],P[:,0]],1); N=np.stack([-N[:,2],N[:,1],N[:,0]],1)
    P[:,1]-=P[:,1].min(); s=1.8/P[:,1].max(); P*=s
    P[:,0]-=(P[:,0].max()+P[:,0].min())/2
    return P,N,I
def clusters(vals,gap=0.012):
    v=np.sort(vals); out=[]; st=v[0]
    for a,b in zip(v[:-1],v[1:]):
        if b-a>gap: out.append((round(st,3),round(a,3))); st=b
    out.append((round(st,3),round(v[-1],3))); return out
