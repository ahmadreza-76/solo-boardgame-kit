import json
from PIL import Image
import numpy as np
cards=json.load(open('/home/user/src/cards_raw.json'))
out={}
for c in cards:
    if c['kind']=='Custom_Tile' or c['set']=='bot': continue
    im=np.asarray(Image.open(f"/home/user/src/crops/{c['guid']}_f.png").convert('RGB')).astype(float)
    H,W,_=im.shape
    reg=np.concatenate([im[int(H*.045):int(H*.07), int(W*.14):int(W*.24)].reshape(-1,3), im[int(H*.045):int(H*.07), int(W*.76):int(W*.86)].reshape(-1,3)])
    med=np.median(reg,axis=0)
    out[c['guid']]=[int(x) for x in med]
json.dump(out,open('/home/user/src/banner.json','w'))
