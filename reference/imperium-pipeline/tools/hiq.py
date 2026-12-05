# One full-resolution WebP per card face/back, replacing the 340x480 sprite sheets.
import json, hashlib, os, sys
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
Image.MAX_IMAGE_PIXELS = None
OUT = '/home/user/imperium-repo/assets/img'
Q = 88; CAP_P = 1100; CAP_L = 1600
d = json.load(open('/home/user/src/cards_db.json'))
old = json.load(open('/home/user/build/imgmap.json'))
items = {}; backs = {}
for e in d:
    f = f"/home/user/src/crops/{e['img']}_f.png"
    items['f:' + e['id']] = f
    bp = f"/home/user/src/crops/{e['img']}_b.png"
    if os.path.exists(bp):
        b = Image.open(bp).convert('RGB').resize((34, 48))
        q = bytes(x // 16 for x in b.tobytes()); hsh = hashlib.md5(q).hexdigest()[:10]
        if hsh not in backs: backs[hsh] = bp
for h, bp in backs.items(): items['b:' + h] = bp
def one(kv):
    key, path = kv
    im = Image.open(path).convert('RGB'); w, h = im.size
    land = w > h; cap = CAP_L if land else CAP_P; L = max(w, h)
    if L > cap: im = im.resize((round(w * cap / L), round(h * cap / L)), Image.LANCZOS)
    name = ('l' if land else '') + key.replace(':', '_')
    im.save(f'{OUT}/{name}.webp', 'webp', quality=Q, method=6)
    return key, name, im.size
mapping = {}
with ProcessPoolExecutor(8) as ex:
    for key, name, size in ex.map(one, items.items(), chunksize=8):
        if key in old: mapping[json.dumps(old[key], separators=(',', ':'))] = [name, 0, 0, 1, 1]
json.dump(mapping, open('/home/user/build/hiq_map.json', 'w'))
print(len(items), 'images,', len(mapping), 'mapped')
