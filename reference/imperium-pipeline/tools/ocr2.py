import json,subprocess,sys,re,os
from PIL import Image, ImageOps, ImageFilter
from concurrent.futures import ThreadPoolExecutor
cards=json.load(open('/home/user/src/cards_raw.json'))
prev=json.load(open('/home/user/src/ocr.json'))
pat=re.compile(r'([123])([A-Z]{3})(\d+[A-Z]?X?)/(\d+)')
def run(p,psm):
    return subprocess.run(['tesseract',p,'-','--psm',str(psm),'-c','tessedit_char_whitelist=0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/'],capture_output=True,text=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'}).stdout.strip().replace('\n',' ')
def ocr(g):
    im=Image.open(f'/home/user/src/crops/{g}_f.png').convert('L')
    W,H=im.size; outs=[]
    for (y0,y1) in [(0.925,0.975),(0.915,0.985),(0.935,0.97)]:
      for thr in (140,110,170):
        c=im.crop((int(W*0.04),int(H*y0),int(W*0.62),int(H*y1)))
        c=c.resize((c.size[0]*5,c.size[1]*5),Image.LANCZOS)
        c=c.point(lambda v: 0 if v>thr else 255)
        p=f'/tmp/claude-0/ocr/{g}_t.png'; c.save(p)
        for psm in (7,11):
            t=run(p,psm); outs.append(t)
            if pat.search(t.replace(' ','')): return g,outs
    return g,outs
gs=[g for g,o in prev.items() if not any(pat.search(t.replace(' ','')) for t in o)]
res={}
with ThreadPoolExecutor(4) as ex:
    for g,o in ex.map(ocr,gs): res[g]=o
for g,o in res.items(): prev[g]=prev[g]+o
json.dump(prev,open('/home/user/src/ocr.json','w'),indent=0)
print(len(gs), sum(1 for g,o in res.items() if any(pat.search(t.replace(' ','')) for t in o)))
