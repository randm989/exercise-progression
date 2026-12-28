# Splits some muscle groups of the shipped body into heads, by where each point sits: python3 heads.py ../../../src/models/body.glb
# Works on the shipped file itself (metres, feet at y=0, faces +z, palms forward), so Tripo's original isn't needed.
# Run once on a file with whole groups (seg.py's output); a file already split is left alone.
import json, struct, sys
import numpy as np

SHOULDER, HAND = np.array([0.215, 1.425]), np.array([0.525, 0.84])  # the arm's axis from the front, as in seg.py
SPLIT = {'chest': ['chestUpper', 'chestLower'], 'biceps': ['bicepsLong', 'bicepsShort'],
         'triceps': ['tricepsLong', 'tricepsLateral'], 'calves': ['gastrocnemius', 'soleus']}

path = sys.argv[1]
b = open(path, 'rb').read()
n = struct.unpack('<I', b[12:16])[0]
j, data = json.loads(b[20:20 + n]), bytearray(b[28 + n:])
mesh = j['meshes'][0]
old = mesh['extras']['muscleGroups']
if 'chest' not in old:
    sys.exit('already split')


def read(name, kind, width):
    a = j['accessors'][mesh['primitives'][0]['attributes'][name]]
    at = j['bufferViews'][a['bufferView']]['byteOffset'] + a.get('byteOffset', 0)
    return at, np.frombuffer(bytes(data), kind, a['count'] * width, at).reshape(-1, width)


_, P = read('POSITION', np.float32, 3)
at, L = read('_MUSCLE', np.uint8, 1)
label = np.array(old, dtype=object)[L[:, 0]]
x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]

along = (HAND - SHOULDER) / np.linalg.norm(HAND - SHOULDER)
arm = np.isin(label, ['biceps', 'triceps'])
rel = np.stack([x, y], 1) - SHOULDER
out = -rel[:, 0] * along[1] + rel[:, 1] * along[0]  # how far to the outer side of the arm's axis
t = rel @ along
# The arm isn't quite on that axis, so each slice is halved at its own middle.
mid = np.zeros(len(P))
for s in np.arange(t[arm].min(), t[arm].max() + 0.02, 0.02):
    near = arm & (np.abs(t - s) < 0.015)
    if near.any():
        mid[arm & (np.abs(t - s) <= 0.0101)] = (out[near].min() + out[near].max()) / 2
outer = out > mid
new = label.copy()
new[(label == 'biceps') & outer], new[(label == 'biceps') & ~outer] = 'bicepsLong', 'bicepsShort'
new[(label == 'triceps') & outer], new[(label == 'triceps') & ~outer] = 'tricepsLateral', 'tricepsLong'
upper = y > 1.375 - 0.15 * (x - 0.02)  # fibres from the collarbone fan down and out
new[(label == 'chest') & upper], new[(label == 'chest') & ~upper] = 'chestUpper', 'chestLower'
new[(label == 'calves') & (y > 0.27)], new[(label == 'calves') & (y <= 0.27)] = 'gastrocnemius', 'soleus'
# The side of the shoulder is the outer middle third, between the front and rear parts.
delt = np.isin(label, ['frontDelts', 'rearDelts'])
centre = (z[delt].min() + z[delt].max()) / 2
new[delt & (np.abs(z - centre) < 0.034) & (x > 0.2)] = 'sideDelts'
# The rotator cuff shows on the shoulder blade, below its ridge (infraspinatus and teres minor).
new[np.isin(label, ['upperBack', 'lats']) & (x > 0.065) & (x < 0.19) & (y > 1.27) & (y < 1.39)] = 'rotatorCuff'

names = [m for g in old for m in SPLIT.get(g, [g])]
names.insert(names.index('rearDelts'), 'sideDelts')
names.insert(names.index('upperBack'), 'rotatorCuff')
data[at:at + len(P)] = bytes(names.index(m) for m in new)
mesh['extras']['muscleGroups'] = names
js = json.dumps(j, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(data)) + struct.pack('<II', len(js), 0x4E4F534A) + js
                       + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
print({m: int((new == m).sum()) for m in names}, 'delt z', z[delt].min(), z[delt].max(), 'delt x', x[delt].min(), x[delt].max())
