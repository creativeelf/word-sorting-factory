import test from "node:test";
import assert from "node:assert/strict";
import {newRoom,join,command,view,tick,token,SCENES} from "../web/engine.mjs";
import {handle} from "../web/protocol.mjs";
const t=1_000_000;
function setup(n,version=2){
 const s=newRoom("ABC234",token(),{},t,2,2,version);
 for(let i=0;i<n;i++){const p=join(s,"Seat "+i,token(),t);command(s,p.token,"ready",{ready:true},t)}
 command(s,s.hostToken,"start",{},t);
 while(s.phase!=="vote")command(s,s.hostToken,"skip",{},t);
 return s;
}
const skip=(s,now=t)=>command(s,s.hostToken,"skip",{phaseId:s.phaseId},now);
const cast=(s,p,target,now=t)=>command(s,p.token,"vote",{target:target.id,phaseId:s.phaseId},now);
const allTokens=s=>[s.hostToken,...s.players.map(p=>p.token)];
function hide(s,before,expectedScene,dead){
 for(const tok of allTokens(s)){
  const v=view(s,tok);
  assert.equal(v.scene,expectedScene);
  assert.deepEqual(v.players.map(x=>[x.id,x.alive]),before);
  assert.equal(v.sceneData,null);assert.equal(v.winner,null);
  assert.ok(v.history.every(e=>e.type!=="vote"));
  assert.ok(!("pendingVerdict" in v)&&!("pendingDayBallot" in v)&&!("votes" in v));
  assert.ok(v.players.every(p=>!("role" in p)));
  if(dead&&tok===dead.token)assert.equal(v.own.alive,true);
 }
}
function revealed(s,victim,rounds){
 for(const tok of allTokens(s)){
  const v=view(s,tok);assert.equal(v.scene,victim?"trial_result":"trial_none_result");
  assert.deepEqual(v.sceneData.person,victim?{id:victim.id,name:victim.name}:null);
  assert.deepEqual(v.sceneData.ballots.map(b=>b.kind),rounds);
  assert.deepEqual(v.history.at(-1),v.sceneData);
  assert.equal(v.winner,null);
  assert.ok(v.players.every(p=>!("role" in p)));
  for(const b of v.sceneData.ballots)for(const row of b.rows){assert.deepEqual(Object.keys(row.voter).sort(),["id","name"]);if(row.target)assert.deepEqual(Object.keys(row.target).sort(),["id","name"])}
  if(victim){assert.equal(v.players.find(p=>p.id===victim.id).alive,false);if(tok===victim.token)assert.equal(v.own.alive,false)}
 }
}
test("verdict v2 film isolates final settlement for 5–10 seats then reveals once",()=>{
 for(let n=5;n<=10;n++){
  const s=setup(n);const victim=s.players.find(p=>p.role==="wolf"),other=s.players.find(p=>p!==victim),before=s.players.map(p=>[p.id,p.alive]);
  for(const p of s.players)cast(s,p,p===victim?other:victim);
  assert.equal(s.phase,"cinematic");assert.equal(s.scene,"trial_film");assert.equal(s.deadline,t+10000);
  assert.equal(victim.alive,false);assert.equal(s.pendingVerdict.person.id,victim.id);
  hide(s,before,"trial_film",victim);
  assert.throws(()=>cast(s,victim,other),/isn't available/);
  assert.equal(tick(s,t+9999),false);assert.equal(tick(s,t+10000),true);
  assert.equal(s.deadline,t+22000);revealed(s,victim,["vote"]);assert.equal(s.pendingVerdict,null);
  assert.equal(tick(s,t+21999),false);assert.equal(tick(s,t+22000),true);
  assert.equal(s.scene,n<7?"village_win":"nightfall");assert.equal(s.history.filter(e=>e.type==="vote").length,1);
 }
});
test("already-dead seat remains dead while newly banished own and public profiles remain neutral",()=>{
 const s=setup(6),[a,b,c,d,e,f]=s.players;a.alive=false;
 const before=s.players.map(p=>[p.id,p.alive]);for(const p of [b,c,d,e,f])cast(s,p,p===b?c:b);
 hide(s,before,"trial_film",b);assert.equal(view(s,a.token).own.alive,false);skip(s);revealed(s,b,["vote"]);
 assert.equal(view(s,s.hostToken).sceneData.ballots[0].rows.length,5);
});
test("two-round runaway tie ledger stays private then reveals final, and unresolved ballot is six plus twelve",()=>{
 for(const tied of [false,true]){
  const s=setup(6),[a,b,c,d,e,f]=s.players;
  for(const [p,x] of [[a,b],[b,a],[c,a],[d,a],[e,b],[f,b]])cast(s,p,x);
  assert.equal(s.phase,"runoff");assert.ok(!view(s,s.hostToken).history.at(-1).ballots);
  const before=s.players.map(p=>[p.id,p.alive]);
  for(const [p,x] of [[a,b],[b,a],[c,tied?a:b],[d,tied?a:b],[e,b],[f,b]])cast(s,p,x);
  hide(s,before,tied?"trial_none_film":"trial_film",tied?null:b);
  assert.equal(s.deadline,t+(tied?6000:10000));tick(s,s.deadline);
  revealed(s,tied?null:b,["vote","runoff"]);assert.equal(s.deadline,t+(tied?18000:22000));
 }
});
test("no votes closes as no banishment with all null targets and no newly dead",()=>{
 const s=setup(5),before=s.players.map(p=>[p.id,p.alive]);skip(s);
 hide(s,before,"trial_none_film");assert.equal(s.deadline,t+6000);tick(s,s.deadline);
 revealed(s,null,["vote"]);assert.equal(s.deadline,t+18000);
 assert.ok(view(s,s.hostToken).sceneData.ballots[0].rows.every(r=>r.target===null));
});
test("pause resume extend skip and reconnect share authoritative clock without early reveal",async()=>{
 const s=setup(5),[a,b,c,d,e]=s.players,before=s.players.map(p=>[p.id,p.alive]);
 for(const p of s.players)cast(s,p,p===a?b:a);
 command(s,s.hostToken,"pause",{},t+3000);assert.equal(s.deadline,null);assert.equal(s.paused,7000);
 assert.deepEqual(s.verdictFilmClock,{startedAt:null,elapsedMs:3000});assert.equal(tick(s,t+100000),false);
 hide(s,before,"trial_film",a);
 command(s,s.hostToken,"resume",{},t+20000);assert.equal(s.deadline,t+27000);
 assert.deepEqual(s.verdictFilmClock,{startedAt:t+20000,elapsedMs:3000});
 command(s,s.hostToken,"extend",{},t+21000);assert.equal(s.deadline,t+57000);
 assert.deepEqual(s.verdictFilmClock,{startedAt:t+20000,elapsedMs:3000});
 assert.equal(tick(s,t+56999),false);hide(s,before,"trial_film",a);
 skip(s,t+22000);revealed(s,a,["vote"]);assert.equal(s.deadline,t+34000);
 assert.ok(!("verdictFilmClock" in view(s,s.hostToken)));
 command(s,s.hostToken,"pause",{},t+23000);assert.equal(s.paused,11000);assert.equal(tick(s,t+99000),false);
 command(s,s.hostToken,"resume",{},t+24000);assert.equal(s.deadline,t+35000);skip(s,t+25000);assert.ok(!s.scene?.includes("trial"));
});
test("legacy room/client opt-in and mixed client projection do not change old games",async()=>{
 const legacy=setup(5,1);delete legacy.verdictVersion;const [a,b]=legacy.players;
 for(const p of legacy.players)cast(legacy,p,p===a?b:a);
 assert.equal(legacy.scene,"trial");assert.equal(view(legacy,a.token).own.alive,false);
 assert.equal(view(legacy,legacy.hostToken).sceneData.person.id,a.id);
 skip(legacy);assert.ok(!["trial_result","trial_none_result"].includes(legacy.scene));
 const s=setup(5),[x,y]=s.players;for(const p of s.players)cast(s,p,p===x?y:x);
 s.created=Date.now();s.deadline=Date.now()+120000;
 let record={state:structuredClone(s),version:0};const store={load:async()=>structuredClone(record),save:async(c,v,state)=>{if(v!==record.version)return false;record={state:structuredClone(state),version:v+1};return true},create:async(c,state)=>{record={state:structuredClone(state),version:0};return true}};
 const req=(token,v,op="poll",extra={})=>handle({op,code:s.code,token,rulesVersion:2,cinematicVersion:2,...(v?{verdictVersion:v}:{}),...extra},store);
 for(const v of [undefined,2]){
  for(const tok of allTokens(s)){const res=await req(tok,v);assert.ok(res.ok);assert.equal(res.view.scene,v===2?"trial_film":"trial");assert.equal(res.view.sceneData,null);assert.equal(res.view.players.find(p=>p.id===x.id).alive,true)}
  const reconnect=await req(x.token,v,"join",{name:"ignored"});assert.ok(reconnect.ok);assert.equal(reconnect.view.own.alive,true);
 }
 const next=await req(s.hostToken,2,"action",{action:"skip",data:{phaseId:record.state.phaseId}});assert.ok(next.ok);assert.equal(next.view.scene,"trial_result");
 const old=(await req(x.token,undefined)).view;assert.equal(old.scene,"trial");assert.equal(old.sceneData.person.id,x.id);assert.equal(old.own.alive,false);
 await handle({op:"create",rulesVersion:2,cinematicVersion:2},store);assert.equal(record.state.verdictVersion,1);
 await handle({op:"create",rulesVersion:2,cinematicVersion:2,verdictVersion:2},store);assert.equal(record.state.verdictVersion,2);
});
