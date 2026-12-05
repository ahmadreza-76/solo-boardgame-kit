import json,re
import numpy as np
from PIL import Image
lib=json.load(open('/home/user/src/cardlib.json'))
cards=json.load(open('/home/user/src/cards_raw.json'))
banner=json.load(open('/home/user/src/banner.json'))
ocr=json.load(open('/home/user/src/ocr.json'))
pat=re.compile(r'([123])([A-Z]{3})(\d+[A-Z]?X?)/(\d+)')
def norm(s): return re.sub(r'[^a-z0-9]','',s.lower())
FIX={'Ubrest':'Unrest','Propserity':'Prosperity','Qaduf':'Shaduf','Ampitheatre':'Amphitheatre','Phoenecians':'Phoenicians','Monstary':'Monastery','Dark Rituual':'Dark Ritual','Great Mopsque of Djenne':'Great Mosque of Djenne','City of Aoudaghost':'City of Aoudaghost','Kushities':'Kushites','Jewellry':'Jewellery','Rupa Nui (Easter Island)':'Rapa Nui (Easter Island)','Maritime Spice Route (abbasids)':'Maritime Spice Route (Abbasids)','Guennuvar':'Gwenhwyfar','Mountains':'Mountain'}
libn={}
for k,v in lib.items():
    libn.setdefault(norm(k),[]).append((k,v))
    base=k.split(' (')[0]
    libn.setdefault('BASE:'+norm(base),[]).append((k,v))
def find(name,nation,game):
    cands=[name, f'{name} ({nation})', f'{name} ({game.capitalize()})']
    for c in cands:
        if norm(c) in libn: return libn[norm(c)][0]
    b=libn.get('BASE:'+norm(name.split(' (')[0]))
    if b:
        for k,v in b:
            if nation and nation.lower() in k.lower(): return k,v
        return b[0]
    return None,None
COL={'none':(164,171,165),'unrest':(209,17,23),'region':(240,192,11),'unciv':(45,171,40),'civ':(235,224,211),'trade':(128,55,28),'fame':(121,57,101),'trib':(9,123,172),'gadget':(229,125,166)}
def bcls(rgb):
    return min(COL,key=lambda k: sum((a-b)**2 for a,b in zip(COL[k],rgb)))
TAGSUIT={'Region':'region','Civilized':'civ','Uncivilized':'unciv','Unciviiied':'unciv','Tributary':'trib','Fame':'fame','Unrest':'unrest','Trade':'trade','Gadget':'gadget'}
ICON={'City':'city','Metropolis':'metro','Ocean':'ocean','Claw':'hunt','Water':'river','Grain':'fertile','Bag':'production','Knight':'knight','Mask':'mask','Scroll':'scroll','Miracle':'miracle','Merchant':'merchant','Attack':'attack','Long Walls':'longwalls','Voyaging':'voyaging','Island-Bound':'islebound','Corrupted':'corrupted','Summoned':'summoned'}
out=[];unmatched=[]
for c in cards:
    name=FIX.get(c['name'],c['name'])
    e=dict(id=c['guid'],name=name,set=c['set'],game=c['game'],group=c['group'],img=c['guid'])
    if c['kind']=='Custom_Tile' or c['set'] in('bot','misc','state','merchant'):
        e['kind']={'Custom_Tile':'power','bot':'botstate'}.get(c['kind'] if c['kind']=='Custom_Tile' else c['set'],c['set'])
        if c['set']=='bot': e['name']=c['name']
        out.append(e); continue
    nation=c['set'] if c['set'][0].isupper() else ''
    k,v=find(name,nation,c['game'])
    if k is None and c['name']!=name: k,v=find(c['name'],nation,c['game'])
    tags=v['tags'] if v else []
    if k is None: unmatched.append((c['set'],name))
    e['libkey']=k
    b=banner.get(c['guid']); bs=bcls(b) if b else 'none'
    suits=[TAGSUIT[t] for t in tags if t in TAGSUIT]
    if bs!='none' and bs not in suits: suits=[bs]+suits
    if bs=='none' and suits and 'unrest' not in suits:
        e['warn']=f'tag suits {suits} but grey banner'
    if name=='Unrest': suits=['unrest']
    e['suits']=list(dict.fromkeys(suits))
    e['banner']=bs
    st=[]
    if 'Empire' in tags: st.append('empire')
    if 'Barbarian' in tags: st.append('barb')
    e['state']=st
    e['inplay']='Pinned' in tags
    e['icons']=sorted(set(ICON[t] for t in tags if t in ICON))
    if v and v.get('vp') is not None:
        vp=v['vp']; e['vp']=int(vp) if re.fullmatch(r'-?\d+',vp) else vp
        if v.get('params'): e['vpParams']=[int(p) if re.fullmatch(r'-?\d+',p) else p for p in v['params']]
    if name=='Unrest': e['vp']=-2
    code=None
    for t in ocr.get(c['guid'],[]):
        m=pat.search(t.replace(' ',''))
        if m: code=''.join(m.groups()[:3])+'/'+m.group(4); break
    if code: e['code']=code
    for t in c['tags']:
        if t in('P3','P4'): e['players']=3 if t=='P3' else 4
    out.append(e)
json.dump(out,open('/home/user/src/cards_db.json','w'),indent=0)
print(len(out),'unmatched',len(unmatched)); print(unmatched)
print('warn',[(x['set'],x['name'],x['warn']) for x in out if x.get('warn')])
# ---- apply manual overrides (visual verification)
ov=json.load(open('/home/user/src/overrides.json'))
for e in out:
    for key in ('*|'+e['name'], e['set']+'|'+e['name'], 'id:'+e['id']):
        if key=='*|Prosperity' and e['set']=='Atlanteans': continue
        if key in ov:
            for f,val in ov[key].items():
                if val is None: e.pop(f,None)
                else: e[f]=val
json.dump(out,open('/home/user/src/cards_db.json','w'),indent=0)
print('overrides applied')
