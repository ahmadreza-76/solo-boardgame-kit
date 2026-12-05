import json,subprocess,sys,re,os
from PIL import Image, ImageOps
from concurrent.futures import ThreadPoolExecutor
cards=json.load(open('/home/user/src/cards_raw.json'))
def ocr(g):
    im=Image.open(f'/home/user/src/crops/{g}_f.png').convert('L')
    W,H=im.size
    out=[]
    for (x0,x1) in [(0.0,0.55),(0.3,0.75)]:
        c=im.crop((int(W*x0),int(H*0.915),int(W*x1),int(H*0.985)))
        c=c.resize((c.size[0]*4,c.size[1]*4),Image.LANCZOS)
        c=ImageOps.invert(ImageOps.autocontrast(c))
        p=f'/tmp/claude-0/ocr/{g}_{x0}.png'; c.save(p)
        r=subprocess.run(['tesseract',p,'-','--psm','6','-c','tessedit_char_whitelist=0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/'],capture_output=True,text=True).stdout
        out.append(r.strip().replace('\n',' '))
    return g,out
gs=[c['guid'] for c in cards if c['kind']!='Custom_Tile' and c['set']!='bot']
if len(sys.argv)>1: gs=sys.argv[1:]
res={}
with ThreadPoolExecutor(4) as ex:
    for g,o in ex.map(ocr,gs): res[g]=o
json.dump(res,open('/home/user/src/ocr.json','w'),indent=0)
pat=re.compile(r'([123])([A-Z]{3})(\d+[A-Z]?X?)/(\d+)')
ok=0
for g,o in res.items():
    m=None
    for t in o:
        m=pat.search(t.replace(' ',''))
        if m: break
    if m: ok+=1
print(len(res),ok)
