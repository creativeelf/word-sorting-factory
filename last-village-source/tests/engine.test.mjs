import test from "node:test";
import assert from "node:assert/strict";
import {newRoom,join,command,view,tick,botAct,token,SCENES} from "../web/engine.mjs";
import {handle} from "../web/protocol.mjs";
const t=1000000;
function setup(n=7){const s=newRoom("ABC234",token(),{},t);for(let i=0;i<n;i++){let p=join(s,"Player "+i,token(),t);command(s,p.token,"ready",{ready:true},t)}return s}
const host=(s,op="skip",data={})=>command(s,s.hostToken,op,{...data,phaseId:s.phaseId},t);
const act=(s,p,op,data)=>command(s,p.token,op,{...data,phaseId:s.phaseId},t);
function night(s){host(s,"start");host(s);host(s);host(s);assert.equal(s.phase,"night")}
function vote(s){host(s);host(s);host(s);assert.equal(s.phase,"vote")}
test("capacity and role distribution, host secrets absent for 5–10",()=>{for(let n=5;n<=10;n++){const s=setup(n);host(s,"start");assert.equal(s.players.filter(p=>p.role==="wolf").length,n>=7?2:1);assert.equal(s.players.filter(p=>p.role==="witch").length,n>=8?1:0);assert.equal(s.players.filter(p=>p.role==="minion").length,n>=9?1:0);const v=view(s,s.hostToken);assert.equal(v.own,null);assert.ok(v.players.every(p=>!p.role));assert.ok(!JSON.stringify(v).includes(s.players[0].token));for(const p of s.players){const pv=view(s,p.token);assert.equal(pv.own.role,p.role);assert.ok(pv.players.every(q=>!q.role));assert.ok(!JSON.stringify(pv).includes(s.hostToken))}}const s=setup(10);assert.throws(()=>join(s,"Extra"),/full/)});
test("night kill, protected victim, seer private result, no secret leaks",()=>{for(const save of [false,true]){const s=setup();night(s);const target=s.players.find(p=>p.role==="villager");for(const w of s.players.filter(p=>p.role==="wolf"))act(s,w,"night",{target:target.id});
const doctor=s.players.find(p=>p.role==="doctor"),seer=s.players.find(p=>p.role==="seer"),wolf=s.players.find(p=>p.role==="wolf");
act(s,doctor,"night",{target:save?target.id:doctor.id});act(s,seer,"night",{target:wolf.id});host(s);assert.equal(s.scene,save?"dawn_safe":"dawn_attack");assert.equal(target.alive,save);assert.equal(view(s,seer.token).own.visions[0].wolf,true);assert.ok(!("visions" in view(s,s.hostToken)));assert.ok(!JSON.stringify(view(s,target.token)).includes("visions\":[{"))}});
test("wolf cannot attack pack, seer cannot self inspect, invalid auth",()=>{const s=setup();night(s);const w=s.players.find(p=>p.role==="wolf"),seer=s.players.find(p=>p.role==="seer");assert.throws(()=>act(s,w,"night",{target:w.id}),/pack/);assert.throws(()=>act(s,seer,"night",{target:seer.id}),/another/);assert.throws(()=>view(s,"fake"),/Unknown/);assert.throws(()=>act(s,w,"skip",{}),/isn't available/)});
test("tie runoff and tie again keeps all alive",()=>{const s=setup(6);night(s);vote(s);const [a,b,c,d,e,f]=s.players;for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])act(s,p,"vote",{target:x.id});assert.equal(s.phase,"runoff");assert.equal(s.runoff.length,2);
for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])act(s,p,"vote",{target:x.id});assert.equal(s.scene,"trial_none");assert.equal(s.players.filter(p=>p.alive).length,6)});
test("village win after lone wolf voted out, roles reveal only at finish",()=>{const s=setup(5);night(s);vote(s);const w=s.players.find(p=>p.role==="wolf");for(const p of s.players)act(s,p,"vote",{target:p===w?s.players.find(x=>x!==w).id:w.id});assert.equal(s.scene,"trial");host(s);assert.equal(s.scene,"village_win");host(s);assert.equal(s.phase,"finished");assert.ok(view(s,s.hostToken).players.every(p=>p.role));host(s,"reset");assert.equal(s.phase,"lobby");assert.ok(s.players.every(p=>!p.ready&&!p.role))});
test("wolves win at parity after night, no unnecessary discussion",()=>{const s=setup(7);night(s);const villagers=s.players.filter(p=>p.role!=="wolf");villagers.slice(0,2).forEach(p=>p.alive=false);const prey=villagers[2];for(const w of s.players.filter(p=>p.role==="wolf"))act(s,w,"night",{target:prey.id});host(s);assert.equal(s.scene,"dawn_attack");host(s);assert.equal(s.scene,"wolves_win")});
test("timers pause resume extend, stale action rejected",()=>{const s=setup(5);host(s,"start");assert.ok(s.deadline>t);host(s,"pause");assert.equal(s.deadline,null);assert.equal(tick(s,t+999999),false);host(s,"resume");const before=s.deadline;host(s,"extend");assert.equal(s.deadline,before+30000);assert.equal(tick(s,s.deadline),true);assert.throws(()=>command(s,s.hostToken,"skip",{phaseId:s.phaseId-1},t),/phase has changed/)});
test("bot simulations terminate across 100 matches",()=>{for(let i=0;i<100;i++){const s=setup(5+i%6);host(s,"start");for(let step=0;step<200&&s.phase!=="finished";step++){const id=s.phaseId;for(const p of s.players){if(s.phaseId!==id)break;botAct(s,p,t)}if(s.phaseId===id)host(s)}assert.equal(s.phase,"finished")}});
test("protocol CAS join/private poll/malicious action",async()=>{const map=new Map();const store={create:async(c,s)=>{if(map.has(c))return false;map.set(c,{state:structuredClone(s),version:0});return true},load:async c=>structuredClone(map.get(c)),save:async(c,v,s)=>{if(map.get(c).version!==v)return false;map.set(c,{state:structuredClone(s),version:v+1});return true}};const h=await handle({op:"create"},store);assert.ok(h.ok);const code=h.session.code;const players=await Promise.all(Array.from({length:8},(_,i)=>handle({op:"join",code,name:"P"+i},store)));assert.ok(players.every(x=>x.ok));for(const p of players)assert.ok((await handle({op:"action",...p.session,action:"ready",data:{ready:true}},store)).ok);const start=await handle({op:"action",...h.session,action:"start"},store);assert.ok(start.ok);assert.equal(start.view.players.length,8);assert.ok(start.view.players.every(p=>!p.role));assert.ok(!(await handle({op:"poll",code,token:"guess"},store)).ok);assert.ok(!(await handle({op:"action",...players[0].session,action:"skip"},store)).ok);const reveal=await handle({op:"poll",...players[0].session},store);assert.ok(reveal.view.own.role);assert.ok(!JSON.stringify(reveal).includes(players[1].session.token));});

test("10-player hunt lock, private witch rescue + poison, minion knowledge, seer sees nonwolf",()=>{
  const s=setup(10);night(s);
  const wolf=s.players.find(p=>p.role==="wolf"),witch=s.players.find(p=>p.role==="witch"),minion=s.players.find(p=>p.role==="minion"),seer=s.players.find(p=>p.role==="seer"),doctor=s.players.find(p=>p.role==="doctor"),prey=s.players.find(p=>p.role==="villager");
  assert.deepEqual(view(s,minion.token).own.pack.sort(),s.players.filter(p=>p.role==="wolf").map(p=>p.id).sort());
  assert.ok(!view(s,wolf.token).own.pack.includes(minion.id));
  const initial=s.phaseId;
  for(const w of s.players.filter(p=>p.role==="wolf"))act(s,w,"night",{target:prey.id});
  act(s,seer,"night",{target:minion.id});act(s,doctor,"night",{target:wolf.id});
  assert.equal(s.deadline,t+40000);assert.equal(tick(s,t+39999),false);
  assert.equal(tick(s,t+40000),true);assert.equal(s.phase,"night_witch");assert.equal(s.deadline,t+60000);
  assert.equal(view(s,witch.token).own.huntVictim,prey.id);
  for(const p of s.players.filter(x=>x!==witch))assert.ok(!("huntVictim" in view(s,p.token).own));
  assert.ok(!("hunt" in view(s,s.hostToken)));
  assert.equal(view(s,seer.token).own.visions[0].wolf,false);
  assert.throws(()=>command(s,wolf.token,"night",{target:doctor.id,phaseId:initial},t+40000),/phase has changed/);
  assert.throws(()=>act(s,minion,"witch",{rescue:true,poison:wolf.id}),/isn't available/);
  assert.throws(()=>act(s,witch,"witch",{rescue:true,poison:witch.id}),/another/);
  act(s,witch,"witch",{rescue:true,poison:wolf.id});
  assert.equal(view(s,witch.token).own.witchAction.poison,wolf.id);
  assert.equal(s.phase,"night_witch");assert.equal(tick(s,t+59999),false);
  tick(s,t+60000);
  assert.equal(prey.alive,true);assert.equal(wolf.alive,false);assert.deepEqual(witch.potions,{rescue:false,poison:false});
  assert.deepEqual(s.sceneData.people.map(p=>p.id),[wolf.id]);
  assert.ok(!("huntVictim" in view(s,witch.token).own));
});
test("double deaths simultaneous; witch dies but poison takes effect, no leak of death cause",()=>{
  const s=setup(10);night(s);const witch=s.players.find(p=>p.role==="witch"),wolf=s.players.find(p=>p.role==="wolf");
  for(const w of s.players.filter(p=>p.role==="wolf"))act(s,w,"night",{target:witch.id});
  host(s);act(s,witch,"witch",{rescue:false,poison:wolf.id});host(s);
  assert.equal(wolf.alive,false);assert.equal(witch.alive,false);assert.equal(s.sceneData.people.length,2);
  assert.deepEqual(Object.keys(s.sceneData).sort(),["people","person","round","type"]);
});
test("fixed witch window persists when witch dead, no potions, no attack; minion parity and last wolf removal",()=>{
  const s=setup(9);night(s);const witch=s.players.find(p=>p.role==="witch"),wolves=s.players.filter(p=>p.role==="wolf"),minion=s.players.find(p=>p.role==="minion"),v=s.players.filter(p=>p.role!=="wolf"&&p.role!=="minion");
  witch.alive=false;host(s);assert.equal(s.phase,"night_witch");assert.throws(()=>act(s,witch,"witch",{rescue:false}),/isn't available/);host(s);assert.equal(s.scene,"dawn_safe");
  // Three faction members and three villagers => parity.
  v.slice(0,3).forEach(p=>p.alive=false);witch.alive=false;const rest=v.filter(p=>p.alive);while(rest.length>3)rest.pop().alive=false;
  host(s);assert.equal(s.scene,"wolves_win");
  const s2=setup(9);night(s2);const ww=s2.players.filter(p=>p.role==="wolf");ww.forEach(p=>p.alive=false);host(s2);host(s2);host(s2);assert.equal(s2.scene,"village_win");assert.ok(s2.players.find(p=>p.role==="minion").alive);
});
test("old room deck/clock and pre-update sessions continue unchanged",()=>{
  const s=setup(10);delete s.rulesVersion;night(s);assert.equal(s.players.some(p=>["witch","minion"].includes(p.role)),false);assert.equal(s.deadline,t+60000);host(s);assert.equal(s.scene,"dawn_safe");
});

test("v2 protocol CAS, reconnect and old client gate",async()=>{
 const map=new Map();const store={create:async(c,s)=>{if(map.has(c))return false;map.set(c,{state:structuredClone(s),version:0});return true},load:async c=>structuredClone(map.get(c)),save:async(c,v,s)=>{if(map.get(c).version!==v)return false;map.set(c,{state:structuredClone(s),version:v+1});return true}};
 const api=body=>handle({rulesVersion:2,...body},store),h=await api({op:"create"}),code=h.session.code;assert.equal(h.view.rulesVersion,2);
 const p=await Promise.all(Array.from({length:10},(_,i)=>api({op:"join",code,name:"Seat"+i})));assert.ok(p.every(x=>x.ok));
 assert.ok(!(await api({op:"poll",...p[0].session,rulesVersion:1})).ok);
 const a=(sess,action,data={})=>api({op:"action",...sess,action,data});
 const poll=async sess=>(await api({op:"poll",...sess})).view;
 for(const x of p)assert.ok((await a(x.session,"ready",{ready:true})).ok);
 await a(h.session,"start");
 const seats=await Promise.all(p.map(async x=>({session:x.session,own:(await poll(x.session)).own})));
 const witch=seats.find(x=>x.own.role==="witch"),prey=seats.find(x=>x.own.role==="villager");
 for(let i=0;i<3;i++)await a(h.session,"skip");
 let state=await poll(h.session);
 const results=await Promise.all(seats.filter(x=>x.own.role==="wolf").map(x=>a(x.session,"night",{target:prey.own.id,phaseId:state.phaseId})));assert.ok(results.every(x=>x.ok));
 await a(h.session,"skip");state=await poll(h.session);assert.equal(state.phase,"night_witch");assert.ok(!("hunt" in state));
 assert.equal((await poll(witch.session)).own.huntVictim,prey.own.id);assert.ok(!(await a(prey.session,"witch",{rescue:true,poison:null,phaseId:state.phaseId})).ok);
 assert.ok((await a(witch.session,"witch",{rescue:true,poison:null,phaseId:state.phaseId})).ok);
 const reconnect=await api({op:"join",...witch.session,name:"ignored"});assert.equal(reconnect.view.own.witchAction.rescue,true);
 await a(h.session,"skip");assert.equal((await poll(h.session)).scene,"dawn_safe");
 assert.equal((await poll(witch.session)).own.potions.rescue,false);
});
