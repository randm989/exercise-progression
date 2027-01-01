"""Builds src/models/body.glb: a skeleton with every muscle as its own solid piece, from BodyParts3D.

  pip install numpy scipy trimesh fast-simplification
  git clone --depth 1 https://github.com/Kevin-Mattheus-Moerman/BodyParts3D   (1.3 GB)
  python3 build.py <BodyParts3D>/assets/BodyParts3D_data ../../src/models/body.glb

One mesh per muscle group and side, one for the bones, one for the muscles the app doesn't track ("other").
Each node's extras say { group, side, dir }: dir is the way the piece lifts off the bone beneath it.
Positions are int16 (KHR_mesh_quantization), no normals: src/body.js works them out on load.
"""
import json, os, re, struct, sys
import numpy as np, trimesh, fast_simplification
from scipy.spatial import cKDTree

SRC, OUT = sys.argv[1], sys.argv[2]
HEIGHT = 1.8
BUDGET = {'muscle': 72000, 'bone': 44000, 'other': 14000}  # triangles

# First match wins. Names are BodyParts3D's, with "left"/"right" taken out.
GROUPS = [
    ('chestUpper', r'^clavicular part of pectoralis major'),
    ('chestLower', r'^(sternocostal|abdominal) part of pectoralis major'),
    ('frontDelts', r'^clavicular part of deltoid'), ('sideDelts', r'^acromial part of deltoid'),
    ('rearDelts', r'^spinal part of deltoid'),
    ('rotatorCuff', r'^(infraspinatus muscle|supraspinatus|teres minor|subscapularis)$'),
    ('trapsUpper', r'^descending part of trapezius$'), ('trapsLower', r'^ascending part of trapezius$'),
    ('upperBack', r'^transverse part of trapezius$|^rhomboid'),
    ('lats', r'^(latissimus dorsi|teres major)$'),
    ('lowerBack', r'^(iliocostalis (lumborum|thoracis)|longissimus thoracis|spinalis thoracis|multifidus|quadratus lumborum)$'),
    ('abs', r'^(rectus abdominis|pyramidalis)$'), ('obliques', r'^(external|internal) oblique$'), ('serratus', r'^serratus anterior$'),
    ('bicepsLong', r'^long head of biceps brachii'), ('bicepsShort', r'^short head of biceps brachii'),
    ('tricepsLong', r'^long head of triceps'), ('tricepsLateral', r'^(lateral|medial) head of triceps'),
    ('forearms', r'^(brachioradialis|anconeus|supinator|palmaris longus|pronator quadratus)$|carpi|pronator teres|'
                 r'^(extensor|flexor) (digitorum|digiti minimi|indicis|pollicis longus|pollicis brevis)$|'
                 r'^flexor digitorum (profundus|superficialis)|head of flexor digitorum superficialis|^abductor pollicis longus$|'
                 r'^extensor pollicis'),
    ('abductors', r'^(gluteus (medius|minimus)|tensor fasciae latae)$'), ('glutes', r'^gluteus'),
    ('hipFlexors', r'^(iliacus|psoas major)$'), ('adductors', r'^(adductor (brevis|longus|magnus|minimus)|gracilis|pectineus)$'),
    ('quads', r'^(rectus femoris|vastus \w+)$'),
    ('hamstrings', r'biceps femoris|^semitendinosus$|^semimembranosus$'),
    ('gastrocnemius', r'head of gastrocnemius'), ('soleus', r'^soleus$'),
    ('shins', r'^tibialis anterior$'),
    ('neckFront', r'^(sternocleidomastoid|scalenus \w+)$'),
    ('neckBack', r'^(splenius \w+|semispinalis (capitis|cervicis)|longissimus (cervicis|capitis)|iliocostalis cervicis|levator scapulae)$'),
]
BONE = (r'vertebra$|^(atlas|axis|sacrum|mandible|manubrium|maxilla|vomer|ethmoid|hyoid bone|xiphoid process|body of sternum)$|'
        r' bone$| bone of foot$|rib$|costal cartilage$|phalanx|intervertebral disk|tooth$|^(clavicle|scapula|humerus|radius|ulna|'
        r'femur|tibia|fibula|patella|calcaneus|talus|capitate|hamate|lunate|scaphoid|pisiform|trapezium|trapezoid|triquetral|'
        r'inferior nasal concha|thyroid cartilage)$')
# The nose's cartilage is left out: a bare skull has an opening there, with only the short nasal bones at the bridge.
# Skeletal muscle and tendon the app doesn't track: drawn, not coloured. Face and pelvic floor are left out.
OTHER = (r'^(brachialis|coracobrachialis|pectoralis minor|subclavius|'
         r'sartorius|iliotibial tract|'
         r'piriformis|tibialis posterior|fibularis \w+|popliteus|plantaris|calcaneal tendon|'
         r'extensor (digitorum|hallucis) (longus|brevis)|flexor (digitorum|hallucis) longus|flexor digitorum brevis|'
         r'abductor hallucis|semispinalis \w+|'
         r'external intercostal muscle|omohyoid|sternohyoid|linea alba|'
         r'abductor pollicis brevis|opponens pollicis|set of dorsal interossei of (hand|foot)|set of lumbricals of hand|'
         r'abductor digiti minimi of (hand|foot)|.*head of flexor pollicis brevis|.*head of adductor pollicis|'
         r'flexor digiti minimi brevis of hand|temporalis|'
         r'superficial part of masseter)$')
# The way each group lifts off the bones, for the body's left side (x is mirrored for the right): +x out to the side, +z forward.
LIFT = {
    'chestUpper': (0.25, 0.1, 1), 'chestLower': (0.25, 0, 1), 'frontDelts': (0.5, 0.15, 0.85), 'sideDelts': (1, 0.15, 0),
    'rearDelts': (0.5, 0.15, -0.85), 'rotatorCuff': (0.3, 0, -1), 'upperBack': (0.1, 0, -1), 'trapsUpper': (0.25, 0.5, -0.8), 'trapsLower': (0.1, 0, -1), 'lats': (0.6, 0, -0.8),
    'lowerBack': (0.05, 0, -1), 'abs': (0.1, 0, 1), 'obliques': (1, 0, 0.5), 'serratus': (0.5, 0, 1), 'bicepsLong': (0.6, 0, 0.8), 'bicepsShort': (0.1, 0, 1),
    'tricepsLong': (0.1, 0, -1), 'tricepsLateral': (0.8, 0, -0.6), 'forearms': (1, 0, 0), 'glutes': (0.25, 0, -1), 'abductors': (0.7, 0.45, -0.7), 'adductors': (0.2, 0, 1), 'hipFlexors': (0.25, 0, 1),
    'quads': (0.25, 0, 1), 'hamstrings': (0.15, 0, -1), 'gastrocnemius': (0.1, 0, -1), 'soleus': (0.1, 0, -1), 'shins': (0.35, 0, 1),
    'neckFront': (0.5, 0, 1), 'neckBack': (0.5, 0, -1),
}

def classify(name):
    for g, rx in GROUPS:
        if re.search(rx, name): return g
    if re.search(BONE, name): return 'bone'
    if re.search(OTHER, name): return 'other'
    return None

names = dict(l.rstrip('\n').split('\t') for l in open(os.path.join(SRC, 'parts_list_e.txt')) if '\t' in l)
parts, skipped = [], []
for f in sorted(os.listdir(os.path.join(SRC, 'stl'))):
    full = names[f[:-4]]
    bare = re.sub(r'\b(left|right) ', '', full)
    g = classify(bare)
    if not g: skipped.append(bare); continue
    m = trimesh.load(os.path.join(SRC, 'stl', f), process=True)
    m.merge_vertices()
    parts.append({'name': full, 'group': g, 'v': np.asarray(m.vertices, float), 'f': np.asarray(m.faces), 'area': m.area})
if '--list' in sys.argv:
    print('left out:', '; '.join(sorted(set(skipped))))

# BodyParts3D is millimetres, z up, facing -y, the body's left at +x. The app wants metres-ish, y up, facing +z.
allv = np.vstack([p['v'] for p in parts if p['group'] == 'bone'])
zmin = min(p['v'][:, 2].min() for p in parts); k = HEIGHT / (allv[:, 2].max() - zmin)
sacrum = next(p for p in parts if p['name'] == 'sacrum')['v'].mean(0)
ymid = (allv[:, 1].min() + allv[:, 1].max()) / 2
def place(v): return np.c_[(v[:, 0] - sacrum[0]) * k, (v[:, 2] - zmin) * k, -(v[:, 1] - ymid) * k]

kind = lambda g: g if g in ('bone', 'other') else 'muscle'
weight = lambda p: p['area'] ** 0.75  # small bones keep more than their share
total = {}
for p in parts: total[kind(p['group'])] = total.get(kind(p['group']), 0) + weight(p)
for p in parts:
    want = max(40, int(BUDGET[kind(p['group'])] * weight(p) / total[kind(p['group'])]))
    if len(p['f']) > want:
        v, f = fast_simplification.simplify(p['v'].astype(np.float32), p['f'], target_count=want, agg=7)
        p['v'], p['f'] = np.asarray(v, float), np.asarray(f)

# The scanned man is lean (about 5'5" and slight). Josh's target is a fit 6'4" at about 215 lb, which at the same
# height means limbs about a sixth bigger around. So muscle is pushed out from the bone under it: nothing where it
# attaches, more the further a point sits from bone, up to BULK_MAX. One smooth field for all muscles keeps layers in order.
BULK, BULK_MAX = 0.5, 15.0  # share of the distance to bone, and the most, in the scan's millimetres
GAIN = {'abs': 0.3, 'hipFlexors': 0.3, 'obliques': 0.3, 'lowerBack': 0.6, 'quads': 0.85, 'hamstrings': 0.85}  # a waist should not grow like an arm
# Untracked muscles grow like the tracked ones they lie under or beside, or they would poke through.
CORE, THIGH = r'internal oblique|linea alba|psoas|iliacus|intercostal', r'adductor (brevis|longus|magnus|minimus)|gracilis|sartorius|pectineus'
cloud = np.vstack([p['v'] for p in parts if p['group'] == 'bone'])
tree = cKDTree(cloud)
def bulk(v, gain):
    dist, _ = tree.query(v)
    out = v.copy()
    for i, near in enumerate(tree.query_ball_point(v, dist + 30)):
        away = v[i] - cloud[near].mean(0)
        out[i] += away / (np.linalg.norm(away) or 1) * gain * min(BULK * dist[i], BULK_MAX)
    return out
for p in parts:
    under = 'abs' if re.search(CORE, p['name']) else 'quads' if re.search(THIGH, p['name']) else p['group']
    if p['group'] != 'bone': p['v'] = bulk(p['v'], GAIN.get(under, 1))
if '--measure' in sys.argv:
    from scipy.spatial import ConvexHull
    def girth(rx, bone, frac):
        b = next(p for p in parts if p['name'] == bone)['v']; z = b[:, 2].min() + frac * np.ptp(b[:, 2])
        pts = np.vstack([p['v'] for p in parts if re.search(rx, p['name']) and 'right' in p['name']] + [b])
        return ConvexHull(pts[np.abs(pts[:, 2] - z) < 8][:, :2]).area
    print('upper arm', round(girth(r'biceps brachii|brachialis|triceps', 'right humerus', 0.45)),
          'thigh', round(girth(r'femoris|vastus|semi|adductor|gracilis|sartorius', 'right femur', 0.5)),
          'calf', round(girth(r'gastrocnemius|soleus|tibialis|fibularis', 'right tibia', 0.7)))
for p in parts:
    p['v'] = place(p['v'])
    p['side'] = 0 if p['group'] in ('bone', 'other') else (1 if p['v'][:, 0].mean() > 0 else -1)

pieces = {}
for p in parts: pieces.setdefault((p['group'], p['side']), []).append(p)

Q = 1 / 16000  # one int16 step, in model units
nodes, meshes, accessors, views, blob = [], [], [], [], bytearray()
def push(arr, target):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes, 'target': target})
    blob.extend(arr.tobytes()); return len(views) - 1
order = ['bone', 'other'] + [g for g, _ in GROUPS]
for (g, side), ps in sorted(pieces.items(), key=lambda kv: (order.index(kv[0][0]), kv[0][1])):
    v = np.vstack([p['v'] for p in ps]); off = np.cumsum([0] + [len(p['v']) for p in ps])
    f = np.vstack([p['f'] + off[i] for i, p in enumerate(ps)])
    extras = {'group': g, 'side': side, 'parts': sorted({re.sub(r'\b(left|right) ', '', p['name']) for p in ps})}
    if side:
        d = np.array(LIFT[g], float) * [side, 1, 1]
        extras['dir'] = [round(float(x), 3) for x in d / np.linalg.norm(d)]
    q = np.round(v / Q).astype(np.int16)
    idx = f.astype(np.uint16 if len(v) < 65536 else np.uint32).ravel()
    accessors.append({'bufferView': push(q, 34962), 'componentType': 5122, 'count': len(q), 'type': 'VEC3',
                      'min': q.min(0).tolist(), 'max': q.max(0).tolist()})
    accessors.append({'bufferView': push(idx, 34963), 'componentType': 5123 if idx.dtype == np.uint16 else 5125,
                      'count': len(idx), 'type': 'SCALAR'})
    meshes.append({'primitives': [{'attributes': {'POSITION': len(accessors) - 2}, 'indices': len(accessors) - 1}]})
    nodes.append({'name': g + ('' if not side else 'L' if side > 0 else 'R'), 'mesh': len(meshes) - 1, 'scale': [Q, Q, Q], 'extras': extras})
    print(f"{nodes[-1]['name']:16} {len(v):6} verts {len(f):6} tris  {extras.get('dir', '')}")

gltf = {'asset': {'version': '2.0', 'generator': 'tools/body/build.py',
                  'copyright': 'BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution-Share Alike 2.1 Japan. '
                               'Simplified, regrouped and repositioned; this file is under the same licence.'},
        'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
while len(blob) % 4: blob.append(0)
with open(OUT, 'wb') as o:
    o.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
    o.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
print(os.path.getsize(OUT), 'bytes')
