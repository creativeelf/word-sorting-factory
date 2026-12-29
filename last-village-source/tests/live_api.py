import urllib.request,urllib.error,json,concurrent.futures,time,random
from pathlib import Path
import re
cfg=Path(__file__).resolve().parents[1].joinpath('web/config.js').read_text()
u=re.search(r'endpoint:"([^"]+)"',cfg).group(1);key=re.search(r'publishableKey:"([^"]+)"',cfg).group(1)
def api(body,allow=False):
 body={'rulesVersion':2,**body}
 req=urllib.request.Request(u,data=json.dumps(body).encode(),headers={'Content-Type':'application/json','Authorization':'Bearer '+key,'apikey':key,'Origin':'https://creativeelf.github.io'},method='POST')
 with urllib.request.urlopen(req,timeout=30) as r:
  assert r.headers.get('Access-Control-Allow-Origin')=='*';x=json.load(r)
 if not allow:assert x.get('ok'),x
 return x
h=api({'op':'create','settings':{'night':180,'discussion':600,'vote':120}});hs=h['session'];assert h['view']['own'] is None;print("Created live QA room",hs['code'],flush=True)
players=[]
# Simulate 10 independent join sessions arriving in staggered pairs.
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:players=list(ex.map(lambda k:api({'op':'join','code':hs['code'],'name':f'QA {k+1}'})['session'],range(10)))
assert len(set(x['token'] for x in players))==10
def action(sess,action,data={}):return api({'op':'action',**sess,'action':action,'data':data})
def poll(sess):return api({'op':'poll',**sess})['view']
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:list(ex.map(lambda sess:action(sess,'ready',{'ready':True}),players))
v=action(hs,'start')['view'];assert len(v['players'])==10;assert not any('role' in x for x in v['players'])
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:me=list(ex.map(lambda x:poll(x)['own'],players));assert sum(x['role']=='wolf' for x in me)==2;assert sum(x['role']=='seer' for x in me)==1;assert sum(x['role']=='witch' for x in me)==1;assert sum(x['role']=='minion' for x in me)==1
print('10 live seats with v2 role deck',flush=True)
assert not api({'op':'poll','code':hs['code'],'token':'invalid'},True)['ok']
assert not api({'op':'action',**players[0],'action':'skip'},True)['ok']
assert poll(players[0])['own']['role']==me[0]['role']
for i in range(8):
 v=poll(hs)
 if v['phase']=='night':break
 if v['phase'] not in ('cinematic','roles'):raise AssertionError(v['phase'])
 r=api({'op':'action',**hs,'action':'skip','data':{'phaseId':v['phaseId']}},True)
assert v['phase']=='night',v['phase']
wolf=next(x for x in me if x['role']=='wolf');prey=next(x for x in me if x['role']=='villager');witch=next(x for x in me if x['role']=='witch');minion=next(x for x in me if x['role']=='minion');assert set(minion['pack'])=={x['id'] for x in me if x['role']=='wolf'};assert minion['id'] not in wolf['pack']
def night_action(pair):
 sess,own=pair
 if own['role']=='wolf':target=prey['id']
 elif own['role']=='doctor':target=own['id']
 elif own['role']=='seer':target=minion['id']
 else:target=None
 action(sess,'night',{'target':target,'phaseId':v['phaseId']})
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:list(ex.map(night_action,zip(players,me)))
v=action(hs,'skip')['view'];print('Locked hunt and entered potion window',flush=True);assert v['phase']=='night_witch';assert not any('role' in p for p in v['players']);assert 'huntVictim' not in v
witch_session=next(sess for sess,own in zip(players,me) if own['role']=='witch')
# External test network can be slower than a real phone, especially when all
# privacy checks run sequentially. Act first, then extend the QA-only clock.
wv=action(witch_session,'witch',{'rescue':True,'poison':wolf['id'],'phaseId':v['phaseId']})['view']
assert wv['own']['huntVictim']==prey['id'];assert wv['own']['witchAction']=={'rescue':True,'poison':wolf['id']}
print("Live Witch rescue and poison accepted; locked target visible only privately",flush=True)
action(hs,'extend',{'phaseId':v['phaseId']})
def deny_witch(pair):
 sess,own=pair
 if own['role']!='witch':
  assert 'huntVictim' not in poll(sess)['own']
  assert not api({'op':'action',**sess,'action':'witch','data':{'rescue':True,'poison':wolf['id'],'phaseId':v['phaseId']}},True)['ok']
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:list(ex.map(deny_witch,zip(players,me)))
assert poll(witch_session)['own']['witchAction']=={'rescue':True,'poison':wolf['id']}
assert not api({'op':'poll',**witch_session,'rulesVersion':1},True)['ok']
v=action(hs,'skip')['view'];assert v['scene']=='dawn_attack';assert [x['id'] for x in v['sceneData']['people']]==[wolf['id']]
s=next(sess for sess,own in zip(players,me) if own['role']=='seer');assert poll(s)['own']['visions'][0]['wolf']==False
assert poll(witch_session)['own']['potions']=={'rescue':False,'poison':False}
assert next(x for x in v['players'] if x['id']==prey['id'])['alive']
assert not any('role' in p for p in poll(hs)['players'] if p['alive'])
print("Ten live players, private roles, Minion knowledge, Witch rescue+poison, seer nonwolf result, unauthorized seat and host actions verified.",flush=True)
# Prove client key cannot read private state.
req=urllib.request.Request(u.split('/functions/')[0]+'/rest/v1/werewolf_rooms?select=state',headers={'apikey':key,'Authorization':'Bearer '+key})
try:
 with urllib.request.urlopen(req,timeout=15) as r: assert json.load(r)==[]
except urllib.error.HTTPError as e:assert e.code in (401,403,404),e.code
print("Direct table access denied or empty.",flush=True)
