import json,struct,numpy as np
def load(p):
    b=open(p,'rb').read()
    L=struct.unpack('<I',b[12:16])[0]
    j=json.loads(b[20:20+L]); bin0=b[20+L+8:]
    def acc(i,dt,n):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
        o=bv['byteOffset']+a.get('byteOffset',0)
        return np.frombuffer(bin0,dtype=dt,count=a['count']*n,offset=o).reshape(-1,n) if n>1 else np.frombuffer(bin0,dtype=dt,count=a['count'],offset=o)
    pr=j['meshes'][0]['primitives'][0]
    P=acc(pr['attributes']['POSITION'],np.float32,3).copy()
    N=acc(pr['attributes']['NORMAL'],np.float32,3).copy()
    I=acc(pr['indices'],np.uint32,1).copy().reshape(-1,3)
    return P,N,I
