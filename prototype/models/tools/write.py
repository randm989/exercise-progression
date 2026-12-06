import json,struct,numpy as np,sys
from norm import normed; from seg import G, segment
P,N,I=normed(); L=segment(*normed()).astype(np.uint8)
P=P.astype(np.float32); N=(N/np.linalg.norm(N,axis=1,keepdims=True)).astype(np.float32); I=I.astype(np.uint16).ravel()
def pad(b): return b+b'\0'*((-len(b))%4)
parts=[pad(I.tobytes()),P.tobytes(),N.tobytes(),pad(L.tobytes())]
offs=np.cumsum([0]+[len(p) for p in parts]).tolist()
bvs=[{"buffer":0,"byteOffset":offs[i],"byteLength":len(parts[i])} for i in range(4)]
bvs[0]["byteLength"]=I.nbytes; bvs[3]["byteLength"]=L.nbytes
acc=[{"bufferView":0,"componentType":5123,"count":len(I),"type":"SCALAR"},
 {"bufferView":1,"componentType":5126,"count":len(P),"type":"VEC3","min":P.min(0).tolist(),"max":P.max(0).tolist()},
 {"bufferView":2,"componentType":5126,"count":len(P),"type":"VEC3"},
 {"bufferView":3,"componentType":5121,"count":len(P),"type":"SCALAR"}]
j={"asset":{"version":"2.0","generator":"exercise-progression seg.py from Tripo task bc938acc-f88a-4cd5-95e0-78bee72c0977"},
 "scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],
 "meshes":[{"primitives":[{"attributes":{"POSITION":1,"NORMAL":2,"_MUSCLE":3},"indices":0,"mode":4}],
   "extras":{"muscleGroups":G,"units":"metres, feet at y=0, faces +z, 1.8 tall"}}],
 "buffers":[{"byteLength":offs[-1]}],"bufferViews":bvs,"accessors":acc}
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((-len(js))%4)
binb=b''.join(parts)
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(binb))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(binb),0x004E4942)+binb
open(sys.argv[1],'wb').write(out); print(len(out))
