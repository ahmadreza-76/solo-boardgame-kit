import json,re,sys,hashlib
d=json.load(open('/home/user/src/tts.json'))
byguid={}
def walk(o,parent=None):
    o['_parent']=parent
    byguid[o['GUID']]=o
    for c in o.get('ContainedObjects',[]) or []:
        walk(c,o['GUID'])
for top in d['ObjectStates']: walk(top)
def h(u): return hashlib.md5(u.encode()).hexdigest()[:16]
def cards_of(g):
    o=byguid.get(g)
    if not o: return [('MISSING',g)]
    if o['Name'] in ('Card','CardCustom'): return [o]
    return [c for c in (o.get('ContainedObjects') or [])]
def img(c):
    cid=c.get('CardID')
    cd=c.get('CustomDeck') or {}
    if cid is None: return None
    k=str(cid//100); i=cid%100
    v=cd.get(k)
    if not v: return None
    return dict(face=h(v['FaceURL']),back=h(v['BackURL']),w=v['NumWidth'],hh=v['NumHeight'],i=i,uniqueBack=v.get('UniqueBack'))
