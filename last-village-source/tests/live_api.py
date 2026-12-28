import urllib.request,urllib.error,json,concurrent.futures,time,random
from pathlib import Path
import re
cfg=Path(__file__).resolve().parents[1].joinpath('web/config.js').read_text()
u=re.search(r'endpoint:"([^"]+)"',cfg).group(1);key=re.search(r'publishableKey:"([^"]+)"',cfg).group(1)
def api(body,allow=False):
 req=urllib.request.Request(u,data=json.dumps(body).encode(),headers={'Content-Type':'application/json','Authorization':'Bearer '+key,'apikey':key,'Origin':'https://creativeelf.github.io'},method='POST')
 with urllib.request.urlopen(req,timeout=30) as r:
  assert r.headers.get('Access-Control-Allow-Origin')=='*';x=json.load(r)
 if not allow:assert x.get('ok'),x
 return x
h=api({'op':'create'});hs=h['session'];assert h['view']['own'] is None;print("Created live QA room",hs['code'],flush=True)
players=[]
# Simulate 10 independent join sessions arriving in staggered pairs.
for i in range(0,10,2):
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
  players+=list(ex.map(lambda k:api({'op':'join','code':hs['code'],'name':f'QA {k+1}'})['session'],range(i,i+2)))
assert len(set(x['token'] for x in players))==10
def action(sess,action,data={}):return api({'op':'action',**sess,'action':action,'data':data})
def poll(sess):return api({'op':'poll',**sess})['view']
for i in range(0,10,2):
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(lambda sess:action(sess,'ready',{'ready':True}),players[i:i+2]))
v=action(hs,'start')['view'];assert len(v['players'])==10;assert not any('role' in x for x in v['players'])
me=[poll(x)['own'] for x in players];assert sum(x['role']=='wolf' for x in me)==2;assert sum(x['role']=='seer' for x in me)==1
assert not api({'op':'poll','code':hs['code'],'token':'invalid'},True)['ok']
assert not api({'op':'action',**players[0],'action':'skip'},True)['ok']
assert poll(players[0])['own']['role']==me[0]['role']
for i in range(3):
 v=action(hs,'skip')['view']
assert v['phase']=='night',v
wolf=next(x for x in me if x['role']=='wolf');prey=next(x for x in me if x['role']=='villager')
for sess,own in zip(players,me):
 if own['role']=='wolf':target=prey['id']
 elif own['role']=='doctor':target=prey['id']
 elif own['role']=='seer':target=wolf['id']
 else:target=None
 action(sess,'night',{'target':target,'phaseId':v['phaseId']})
v=action(hs,'skip')['view'];assert v['scene']=='dawn_safe',v['scene'];s=next(sess for sess,own in zip(players,me) if own['role']=='seer');assert poll(s)['own']['visions'][0]['wolf']
assert not any('role' in p for p in poll(hs)['players'])
print("Ten live players, private roles, healer save, seer results, unauthorized seat and host actions verified.",flush=True)
# Prove client key cannot read private state.
req=urllib.request.Request(u.split('/functions/')[0]+'/rest/v1/werewolf_rooms?select=state',headers={'apikey':key,'Authorization':'Bearer '+key})
try:
 with urllib.request.urlopen(req,timeout=15) as r: assert json.load(r)==[]
except urllib.error.HTTPError as e:assert e.code in (401,403,404),e.code
print("Direct table access denied or empty.",flush=True)
