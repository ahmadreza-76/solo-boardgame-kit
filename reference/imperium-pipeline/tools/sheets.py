import json,sys
from PIL import Image, ImageDraw, ImageFont
db=json.load(open('/home/user/src/cards_db.json'))
sel=[c for c in db if c.get('kind') is None and c['set'][0].isupper()]
sel.sort(key=lambda c:(c['set'],c['group'],c['name']))
W=300; cols=5; rows=8
try: font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13)
except: font=ImageFont.load_default()
def strip(c):
    im=Image.open(f"/home/user/src/crops/{c['img']}_f.png").convert('RGB')
    w,h=im.size
    top=im.crop((0,0,w,int(h*.2))); bot=im.crop((0,int(h*.86),w,h))
    top=top.resize((W,int(top.size[1]*W/w))); bot=bot.resize((W,int(bot.size[1]*W/w)))
    S=Image.new('RGB',(W,top.size[1]+bot.size[1]+34),'white')
    S.paste(top,(0,0)); S.paste(bot,(0,top.size[1]))
    d=ImageDraw.Draw(S)
    lab=f"#{c['n']} {c['name'][:26]} [{c['group'][:3]}]"
    lab2=f"{'/'.join(c['suits']) or '-'} st:{'/'.join(c['state']) or '-'} {'IN' if c['inplay'] else ''} vp:{c.get('vp','')} {','.join(c['icons'])}"
    d.text((3,top.size[1]+bot.size[1]+1),lab,fill='black',font=font)
    d.text((3,top.size[1]+bot.size[1]+17),lab2[:44],fill='blue',font=font)
    return S
for i,c in enumerate(sel): c['n']=i
per=cols*rows
for s in range(0,len(sel),per):
    chunk=[strip(c) for c in sel[s:s+per]]
    ch=chunk[0].size[1]
    G=Image.new('RGB',(W*cols,ch*rows),'white')
    for j,S in enumerate(chunk): G.paste(S,((j%cols)*W,(j//cols)*ch))
    G.save(f'/home/user/src/sheets/s{s//per:02d}.jpg',quality=85)
json.dump([(c['n'],c['id'],c['set'],c['name']) for c in sel],open('/home/user/src/sheets/index.json','w'))
print(len(sel), (len(sel)+per-1)//per)
