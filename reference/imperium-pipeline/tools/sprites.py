import json,hashlib
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
d=json.load(open('/home/user/src/cards_db.json'))
CW,CH=340,480; COLS,ROWS=8,8; PER=COLS*ROWS
LW,LH=600,396; LC,LR=4,8
port=[];land=[];backs={};imap={}
def load(p):
    im=Image.open(p).convert('RGB'); return im
for e in d:
    f=f"/home/user/src/crops/{e['img']}_f.png"
    im=Image.open(f); w,h=im.size
    (land if w>h else port).append(('f',e['id'],f,w>h))
    bp=f"/home/user/src/crops/{e['img']}_b.png"
    try:
        b=Image.open(bp).convert('RGB').resize((34,48))
        hsh=hashlib.md5(b.tobytes()).hexdigest()[:10]
        # coarse dedupe: quantize
        q=bytes(x//16 for x in b.tobytes()); hsh=hashlib.md5(q).hexdigest()[:10]
        if hsh not in backs: backs[hsh]=(bp,Image.open(bp).size)
        e['back']=hsh
    except FileNotFoundError: pass
for h,(bp,sz) in backs.items():
    (land if sz[0]>sz[1] else port).append(('b',h,bp,sz[0]>sz[1]))
print('portrait',len(port),'landscape',len(land),'backs',len(backs))
def build(items,cw,ch,cols,rows,prefix):
    per=cols*rows
    for s in range(0,len(items),per):
        chunk=items[s:s+per]
        n=len(chunk); r=(n+cols-1)//cols
        G=Image.new('RGB',(cw*cols,ch*r),(20,20,20))
        def one(j):
            kind,key,path,_=chunk[j]
            im=load(path).resize((cw,ch),Image.LANCZOS)
            return j,im
        with ThreadPoolExecutor(4) as ex:
            for j,im in ex.map(one,range(n)):
                G.paste(im,((j%cols)*cw,(j//cols)*ch))
                kind,key,_,_=chunk[j]
                imap[(kind+':'+key)]=[f'{prefix}{s//per}',j%cols,j//cols,cols,r]
        G.save(f'/home/user/build/img/{prefix}{s//per}.webp',quality=74,method=4)
        print(prefix,s//per,G.size)
build(port,CW,CH,COLS,ROWS,'c')
build(land,LW,LH,LC,LR,'l')
json.dump(imap,open('/home/user/build/imgmap.json','w'))
json.dump(d,open('/home/user/build/cards_db_b.json','w'))
