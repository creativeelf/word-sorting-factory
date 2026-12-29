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
act(s,doctor,"night",{target:save?target.id:doctor.id});act(s,seer,"night",{target:wolf.id});host(s);assert.equal(s.scene,save?"dawn_safe":"dawn_horror");assert.equal(target.alive,save);assert.equal(view(s,seer.token).own.visions[0].wolf,true);assert.ok(!("visions" in view(s,s.hostToken)));assert.ok(!JSON.stringify(view(s,target.token)).includes("visions\":[{"))}});
test("wolf cannot attack pack, seer cannot self inspect, invalid auth",()=>{const s=setup();night(s);const w=s.players.find(p=>p.role==="wolf"),seer=s.players.find(p=>p.role==="seer");assert.throws(()=>act(s,w,"night",{target:w.id}),/pack/);assert.throws(()=>act(s,seer,"night",{target:seer.id}),/another/);assert.throws(()=>view(s,"fake"),/Unknown/);assert.throws(()=>act(s,w,"skip",{}),/isn't available/)});
test("tie runoff and tie again keeps all alive",()=>{const s=setup(6);night(s);vote(s);const [a,b,c,d,e,f]=s.players;for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])act(s,p,"vote",{target:x.id});assert.equal(s.phase,"runoff");assert.equal(s.runoff.length,2);
for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])act(s,p,"vote",{target:x.id});assert.equal(s.scene,"trial_none");assert.equal(s.players.filter(p=>p.alive).length,6)});
test("village win after lone wolf voted out, roles reveal only at finish",()=>{const s=setup(5);night(s);vote(s);const w=s.players.find(p=>p.role==="wolf");for(const p of s.players)act(s,p,"vote",{target:p===w?s.players.find(x=>x!==w).id:w.id});assert.equal(s.scene,"trial");host(s);assert.equal(s.scene,"village_win");host(s);assert.equal(s.phase,"finished");assert.ok(view(s,s.hostToken).players.every(p=>p.role));host(s,"reset");assert.equal(s.phase,"lobby");assert.ok(s.players.every(p=>!p.ready&&!p.role))});
test("wolves win at parity after night, no unnecessary discussion",()=>{const s=setup(7);night(s);const villagers=s.players.filter(p=>p.role!=="wolf");villagers.slice(0,2).forEach(p=>p.alive=false);const prey=villagers[2];for(const w of s.players.filter(p=>p.role==="wolf"))act(s,w,"night",{target:prey.id});host(s);assert.equal(s.scene,"dawn_horror");host(s);assert.equal(s.scene,"wolves_win")});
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

function assertPublicRolesHidden(v){
 assert.ok(v.players.every(p=>!("role" in p)),"public roster exposed a role");
 // Even old persisted events with role fields must be projected safely.
 for(const e of [v.sceneData,...v.history].filter(Boolean)){
  if(e.person)assert.ok(!("role" in e.person),"public single elimination exposed role");
  for(const p of e.people||[])assert.ok(!("role" in p),"public multi-elimination exposed role");
 }
}
test("living true wolves see private current pack choices including change and abstain only during hunt",()=>{
 const s=setup(10);night(s);
 const [a,b]=s.players.filter(p=>p.role==="wolf"),minion=s.players.find(p=>p.role==="minion"),targets=s.players.filter(p=>p.role==="villager"),[x,y]=targets;
 assert.deepEqual(view(s,a.token).own.packVotes,[{id:b.id,status:"pending",targetId:null}]);
 assert.deepEqual(view(s,b.token).own.packVotes,[{id:a.id,status:"pending",targetId:null}]);
 assert.ok(!("packVotes" in view(s,s.hostToken)));
 for(const p of s.players.filter(p=>p.role!=="wolf"))assert.ok(!("packVotes" in view(s,p.token).own));
 act(s,b,"night",{target:x.id});
 assert.deepEqual(view(s,a.token).own.packVotes,[{id:b.id,status:"target",targetId:x.id}]);
 act(s,b,"night",{target:y.id});assert.equal(view(s,a.token).own.packVotes[0].targetId,y.id);
 act(s,b,"night",{abstain:true});assert.deepEqual(view(s,a.token).own.packVotes,[{id:b.id,status:"abstained",targetId:null}]);
 assert.throws(()=>act(s,minion,"night",{abstain:true}),/Only a werewolf/);
 act(s,a,"night",{target:x.id});host(s);
 assert.equal(s.phase,"night_witch");assert.equal(s.hunt.victim,x.id);
 for(const p of s.players)assert.ok(!("packVotes" in view(s,p.token).own));
});
test("pack abstention is not a hunt target and dead wolves see no live pack votes",()=>{
 const s=setup(9);night(s);const [a,b]=s.players.filter(p=>p.role==="wolf");
 const prey=s.players.find(p=>p.role==="villager");act(s,a,"night",{abstain:true});act(s,b,"night",{abstain:true});host(s);
 assert.equal(s.hunt.victim,null);host(s);assert.equal(s.scene,"dawn_safe");
 const s2=setup(10);night(s2);const [x,y]=s2.players.filter(p=>p.role==="wolf"),target=s2.players.find(p=>p.role==="villager");
 y.alive=false;act(s2,x,"night",{target:target.id});
 assert.deepEqual(view(s2,x.token).own.packVotes,[]);
 assert.ok(!("packVotes" in view(s2,y.token).own));
 assert.throws(()=>act(s2,y,"night",{target:target.id}),/isn't available/);
 assert.ok(view(s2,y.token).own.pack.includes(x.id),"existing pack knowledge retained");
});
test("night attack and poison expose only names to all audiences; own role and private visions preserved",()=>{
 const s=setup(10);night(s);
 const [w1,w2]=s.players.filter(p=>p.role==="wolf"),witch=s.players.find(p=>p.role==="witch"),seer=s.players.find(p=>p.role==="seer"),prey=s.players.find(p=>p.role==="villager");
 act(s,w1,"night",{target:prey.id});act(s,w2,"night",{target:prey.id});act(s,seer,"night",{target:w1.id});host(s);
 act(s,witch,"witch",{rescue:false,poison:w1.id});host(s);
 assert.equal(s.scene,"dawn_attack_wolf");assert.equal(s.sceneData.people.length,2);assert.ok(!prey.alive&&!w1.alive);
 for(const t of [s.hostToken,...s.players.map(p=>p.token)]){
  const v=view(s,t);assertPublicRolesHidden(v);assert.deepEqual(v.sceneData.people.map(p=>p.id),[prey.id,w1.id]);
  assert.deepEqual(v.sceneData.people.map(p=>Object.keys(p).sort()),[["id","name"],["id","name"]]);
 }
 assert.equal(view(s,w1.token).own.role,"wolf");assert.equal(view(s,seer.token).own.visions[0].wolf,true);
 // Existing rooms saved by old engine might contain role attributes even in history.
 s.sceneData.people[0].role=prey.role;s.sceneData.person.role=prey.role;s.history.push({type:"vote",round:1,person:{id:witch.id,name:witch.name,role:witch.role},scores:{[witch.id]:5}});
 for(const t of [s.hostToken,...s.players.map(p=>p.token)])assertPublicRolesHidden(view(s,t));
 assert.equal(s.history.at(-1).person.role,"witch","projection must not mutate existing saved state");
});
test("banishment leaves role hidden during trial, victory cinematic and only reveals at final recap",()=>{
 const s=setup(5);night(s);vote(s);
 const wolf=s.players.find(p=>p.role==="wolf"),other=s.players.find(p=>p!==wolf);
 for(const p of s.players)act(s,p,"vote",{target:p===wolf?other.id:wolf.id});
 assert.equal(s.scene,"trial");assert.equal(s.sceneData.person.id,wolf.id);
 for(const t of [s.hostToken,...s.players.map(p=>p.token)])assertPublicRolesHidden(view(s,t));
 assert.equal(view(s,wolf.token).own.role,"wolf");
 host(s);assert.equal(s.scene,"village_win");
 for(const t of [s.hostToken,...s.players.map(p=>p.token)])assertPublicRolesHidden(view(s,t));
 host(s);assert.equal(s.phase,"finished");
 for(const t of [s.hostToken,...s.players.map(p=>p.token)]){
  const v=view(s,t);assert.equal(v.players.find(p=>p.id===wolf.id).role,"wolf");
  assert.ok(v.players.every(p=>p.role));
  assert.ok(!("role" in v.history.find(e=>e.type==="vote").person));
 }
});
test("protocol projection hides private pack votes and old role-bearing elimination events even on reconnect",async()=>{
 const s=setup(10);night(s);s.created=Date.now();s.deadline=Date.now()+120000;
 const [a,b]=s.players.filter(p=>p.role==="wolf"),minion=s.players.find(p=>p.role==="minion"),prey=s.players.find(p=>p.role==="villager");
 let storage={state:structuredClone(s),version:0};
 const store={load:async()=>structuredClone(storage),save:async(code,v,state)=>{if(storage.version!==v)return false;storage={state:structuredClone(state),version:v+1};return true}};
 const request=(t,op="poll",extra={})=>handle({rulesVersion:2,code:s.code,token:t,op,...extra},store);
 const action=await request(a.token,"action",{action:"night",data:{phaseId:s.phaseId,target:prey.id}});assert.ok(action.ok);
 const check=(await request(b.token)).view;assert.deepEqual(check.own.packVotes,[{id:a.id,status:"target",targetId:prey.id}]);
 const reconnect=(await request(b.token,"join",{name:"ignored"})).view;assert.deepEqual(reconnect.own.packVotes,check.own.packVotes);
 assert.ok(!("packVotes" in (await request(minion.token)).view.own));
 assert.equal((await request(s.hostToken)).view.own,null);
 storage.state.players.find(p=>p.id===prey.id).alive=false;
 storage.state.history.push({round:1,type:"night",person:{id:prey.id,name:prey.name,role:"villager"},people:[{id:prey.id,name:prey.name,role:"villager"}]});
 for(const t of [s.hostToken,...s.players.map(p=>p.token)]){
  const r=await request(t);assert.ok(r.ok);assertPublicRolesHidden(r.view);
 }
});

test("successful verdict lasts ten seconds and reveals closed daytime ballots only",()=>{
 const s=setup(5);night(s);vote(s);const [a,b,c,d,e]=s.players;
 act(s,a,"vote",{target:b.id});act(s,a,"vote",{target:c.id});act(s,b,"vote",{target:c.id});
 for(const tok of [s.hostToken,...s.players.map(p=>p.token)]){
  const v=view(s,tok);assert.equal(v.phase,"vote");assert.equal(v.sceneData,null);assert.ok(!("votes" in v));assert.ok(!v.history.some(x=>x.ballots));
 }
 act(s,d,"vote",{target:c.id});host(s);
 assert.equal(s.scene,"trial");assert.equal(s.deadline,t+10000);assert.equal(SCENES.trial_none.duration,6);
 assert.equal(tick(s,t+9999),false);
 const expected={kind:"vote",rows:[{voter:{id:a.id,name:a.name},target:{id:c.id,name:c.name}},{voter:{id:b.id,name:b.name},target:{id:c.id,name:c.name}},{voter:{id:c.id,name:c.name},target:null},{voter:{id:d.id,name:d.name},target:{id:c.id,name:c.name}},{voter:{id:e.id,name:e.name},target:null}]};
 for(const tok of [s.hostToken,...s.players.map(p=>p.token)]){
  const v=view(s,tok);assert.deepEqual(v.sceneData.ballots,[expected]);assert.deepEqual(v.history.at(-1).ballots,[expected]);assertPublicRolesHidden(v);
 }
 assert.equal(tick(s,t+10000),true);
});
test("runoff stores closed first round privately until final verdict; includes both rounds and no-vote seats",()=>{
 const s=setup(6);night(s);vote(s);const [a,b,c,d,e,f]=s.players;
 for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])act(s,p,"vote",{target:x.id});
 assert.equal(s.phase,"runoff");
 for(const tok of [s.hostToken,...s.players.map(p=>p.token)]){const v=view(s,tok);assert.ok(!("pendingDayBallot" in v));assert.ok(!v.history.at(-1).ballots);assert.equal(v.sceneData,null)}
 act(s,a,"vote",{target:b.id});act(s,b,"vote",{target:a.id});act(s,c,"vote",{target:b.id});act(s,d,"vote",{target:b.id});host(s);
 assert.equal(s.scene,"trial");assert.equal(s.sceneData.person.id,b.id);const r=view(s,s.hostToken).sceneData.ballots;
 assert.deepEqual(r.map(x=>x.kind),["vote","runoff"]);assert.equal(r[0].rows.length,6);assert.equal(r[1].rows.length,6);
 assert.equal(r[0].rows.find(x=>x.voter.id===c.id).target.id,a.id);assert.equal(r[1].rows.find(x=>x.voter.id===c.id).target.id,b.id);assert.equal(r[1].rows.find(x=>x.voter.id===e.id).target,null);
 assert.equal(s.pendingDayBallot,null);
 // Even if a historical copy contains private data, the projection remains name/ID only.
 s.sceneData.ballots[0].rows[0].voter.role=a.role;s.sceneData.ballots[0].rows[0].voter.token=a.token;s.sceneData.ballots[1].rows[0].target.role=b.role;
 for(const tok of [s.hostToken,...s.players.map(p=>p.token)]){const v=view(s,tok);assertPublicRolesHidden(v);for(const b of v.sceneData.ballots)for(const r of b.rows){assert.deepEqual(Object.keys(r.voter).sort(),["id","name"]);if(r.target)assert.deepEqual(Object.keys(r.target).sort(),["id","name"]);}}
});
test("legacy runoff without snapshot and no-banish verdict remain compatible",()=>{
 const s=setup(6);night(s);vote(s);const [a,b,c,d,e,f]=s.players;
 for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])act(s,p,"vote",{target:x.id});
 delete s.pendingDayBallot; // previously saved room, original ballots cannot be reconstructed
 host(s);assert.equal(s.scene,"trial_none");assert.equal(s.deadline,t+6000);const v=view(s,s.hostToken);assert.equal(v.sceneData.ballots.length,1);assert.equal(v.sceneData.ballots[0].kind,"runoff");assert.ok(v.sceneData.ballots[0].rows.every(r=>r.target===null));assert.ok(v.players.every(p=>p.alive));
});
test("night events never project injected ballot records, prior history remains valid",()=>{
 const s=setup(5);night(s);host(s);const v=s.history.at(-1);v.ballots=[{kind:"vote",rows:[{voter:s.players[0],target:s.players[1]}]}];
 for(const tok of [s.hostToken,...s.players.map(p=>p.token)])assert.ok(!("ballots" in view(s,tok).sceneData));
});

test("personalized dawn video routes only unambiguous wolf deaths, all other causes have safe fallback",()=>{
 for(const kind of ["wolf","poison","mixed","same","saved","none","legacy"]){
  const s=setup(10);if(kind==="legacy")delete s.cinematicVersion;night(s);
  const wolves=s.players.filter(p=>p.role==="wolf"),witch=s.players.find(p=>p.role==="witch"),doctor=s.players.find(p=>p.role==="doctor"),[a,b]=s.players.filter(p=>p.role==="villager");
  if(["wolf","mixed","same","saved","legacy"].includes(kind))for(const w of wolves)act(s,w,"night",{target:a.id});
  if(kind==="saved")act(s,doctor,"night",{target:a.id});host(s);
  if(kind==="poison"||kind==="same")act(s,witch,"witch",{rescue:false,poison:a.id});
  if(kind==="mixed")act(s,witch,"witch",{rescue:false,poison:b.id});
  host(s);
  const expected=kind==="wolf"?"dawn_horror":kind==="mixed"?"dawn_attack_wolf":["saved","none"].includes(kind)?"dawn_safe":"dawn_attack";
  assert.equal(s.scene,expected,kind);assert.equal(s.deadline,t+SCENES[expected].duration*1000);
  assert.equal(s.sceneData.people.length,kind==="mixed"?2:["saved","none"].includes(kind)?0:1);
  for(const tok of [s.hostToken,...s.players.map(p=>p.token)]){
   const v=view(s,tok);assertPublicRolesHidden(v);assert.ok(!("hunt" in v)&&!("cause" in v.sceneData)&&!("attacker" in v.sceneData));
  }
 }
 assert.equal(SCENES.dawn_horror.duration,14);assert.equal(SCENES.dawn_attack.duration,8);assert.equal(SCENES.dawn_attack_wolf.duration,8);
});
test("cinematic version is opt-in at room creation and old clients map unknown scene names safely",async()=>{
 const s=setup(5);night(s);const wolf=s.players.find(p=>p.role==="wolf"),target=s.players.find(p=>p.role==="villager");act(s,wolf,"night",{target:target.id});host(s);assert.equal(s.scene,"dawn_horror");s.created=Date.now();s.deadline=Date.now()+14000;
 let record={state:structuredClone(s),version:0};
 const store={load:async()=>structuredClone(record),save:async(c,v,state)=>{record={state:structuredClone(state),version:v+1};return true},create:async(c,state)=>{record={state:structuredClone(state),version:0};return true}};
 const req=(version)=>handle({op:"poll",code:s.code,token:s.hostToken,rulesVersion:2,...(version?{cinematicVersion:version}:{})},store);
 const newView=(await req(2)).view,oldView=(await req()).view;
 assert.equal(newView.scene,"dawn_horror");assert.equal(oldView.scene,"dawn_attack");assert.equal(newView.deadline,oldView.deadline);assert.deepEqual(newView.sceneData,oldView.sceneData);
 await handle({op:"create",rulesVersion:2},store);assert.equal(record.state.cinematicVersion,1);
 await handle({op:"create",rulesVersion:2,cinematicVersion:2},store);assert.equal(record.state.cinematicVersion,2);
});
