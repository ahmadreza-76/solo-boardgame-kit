import json,re,hashlib,sys
exec(open('/home/user/tools/inv.py').read())
nations=json.load(open('/home/user/src/nations_cs.json'))
cards=[]
def add(c,**kw):
    im=img(c)
    if im is None and c['Name']=='Card' and c.get('_parent'):
        p=byguid[c['_parent']]; cid=c['CardID']; v=(p.get('CustomDeck') or {}).get(str(cid//100))
        if v: im=dict(face=h(v['FaceURL']),back=h(v['BackURL']),w=v['NumWidth'],hh=v['NumHeight'],i=cid%100,uniqueBack=v.get('UniqueBack'))
    if c['Name']=='Custom_Tile':
        ci=c['CustomImage']; im=dict(face=h(ci['ImageURL']),back=h(ci['ImageSecondaryURL']) if ci.get('ImageSecondaryURL') else None,w=1,hh=1,i=0,tile=True)
    e=dict(guid=c['GUID'],name=c.get('Nickname') or '',desc=c.get('Description') or '',tags=c.get('Tags') or [],img=im,kind=c['Name'])
    if c['Name']=='CardCustom':
        cd=c.get('CustomDeck') or {}
        v=list(cd.values())[0] if cd else None
        if v: e['img']=dict(face=h(v['FaceURL']),back=h(v['BackURL']),w=v['NumWidth'],hh=v['NumHeight'],i=0,uniqueBack=v.get('UniqueBack'))
    e.update(kw); cards.append(e)
for n,v in nations.items():
    for k,gs in v['cs'].items():
        if k=='power': continue
        for gi,g in enumerate(gs):
            grp=k
            if k=='nation': grp='accession' if gi==0 else 'nation'
            for c in cards_of(g): add(c,set=n,game=v['game'],group=grp)
sets={'classics':['93e9da', 'bba797', '88930c', 'e72244', '2023b4'],'legends':['6c2d49', '62d7bb', '4a29a7', 'b3e79a', '60385f'],'horizons':['2fc985', '5b1cb2', 'aeeb48', '737ba4', '10874d']}
gnames=['civilised','uncivilised','region','fame','tributary']
for s,gs in sets.items():
    for g,gn in zip(gs,gnames):
        for c in cards_of(g): add(c,set='commons-'+s,game=s,group=gn)
for c in cards_of('721bd6'): add(c,set='trade',game='horizons',group='traderoute')
for c in cards_of('10863e'): add(c,set='unrest',game='horizons',group='unrest')
for g in ['07c6ab']: add(byguid[g],set='fame',game='horizons',group='kingofkings')
add(byguid['3f4c0b'],set='merchant',game='horizons',group='merchant')
add(byguid['fbdfa7'],set='state',game='core',group='state')
for n,v in nations.items():
    add(byguid[v['power']],set=n,game=v['game'],group='power')
for c in cards_of('7900f1'): add(c,set='misc',game='core',group='reference')
for c in byguid['4ea683']['ContainedObjects']:
    if c.get('Nickname')=='Bot Cards':
        for b in c['ContainedObjects']: add(b,set='bot',game='solo',group='botstate')
json.dump(cards,open('/home/user/src/cards_raw.json','w'),indent=0)
print(len(cards))
from collections import Counter
print(Counter((c['set'] if not c['set'][0].isupper() else 'nation') for c in cards))
print(Counter(c['kind'] for c in cards))
print([c['name'] for c in cards if not c['img']])
