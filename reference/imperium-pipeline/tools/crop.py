import json
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
cards=json.load(open('/home/user/src/cards_raw.json'))
cache={}
def sheet(hh):
    if hh not in cache:
        if len(cache)>6: cache.clear()
        cache[hh]=Image.open('/home/user/src/img/'+hh).convert('RGB')
    return cache[hh]
def crop(hh,w,hgt,i):
    im=sheet(hh); W,H=im.size; cw=W/w; ch=H/hgt
    x=i%w; y=i//w
    return im.crop((round(x*cw),round(y*ch),round((x+1)*cw),round((y+1)*ch)))
cards.sort(key=lambda c:c['img']['face'])
for idx,c in enumerate(cards):
    im=c['img']; cid=c['guid']
    f=crop(im['face'],im['w'],im['hh'],im['i']); f.save(f'/home/user/src/crops/{cid}_f.png')
    c['size']=f.size
    if im.get('back'):
        if im.get('uniqueBack'): b=crop(im['back'],im['w'],im['hh'],im['i'])
        elif im.get('tile'): b=sheet(im['back'])
        else:
            b=Image.open('/home/user/src/img/'+im['back']).convert('RGB')
            # shared back: TTS uses the whole back image
        b.save(f'/home/user/src/crops/{cid}_b.png')
json.dump(cards,open('/home/user/src/cards_raw.json','w'),indent=0)
