import test from "node:test";
import assert from "node:assert/strict";
import {newRoom,join,command,view,tick,token,SCENES} from "../web/engine.mjs";
import {handle} from "../web/protocol.mjs";
const T=1e6;
function setup(n,kind,version=2,cinematicVersion=2){
 const s=newRoom("ABC234",token(),{},T,2,cinematicVersion,2,version);
 for(let i=0;i<n;i++){const p=join(s,"Seat "+i,token(),T);command(s,p.token,"ready",{ready:true},T)}
 const skip=()=>command(s,s.hostToken,"skip",{},T);
 command(s,s.hostToken,"start",{},T);while(s.phase!=="night")skip();
 const w=s.players.filter(p=>p.role==="wolf"),witch=s.players.find(p=>p.role==="witch"),doctor=s.players.find(p=>p.role==="doctor");
 const [a,b]=s.players.filter(p=>p.role==="villager");
 const nohunt=["poison","none"].includes(kind);
 for(const p of w)command(s,p.token,"night",nohunt?{abstain:true}:{target:a.id},T);
 if(["protect","protectOverlap","protected"].includes(kind))command(s,doctor.token,"night",{target:a.id},T);
 skip();
 const poison=["wolf","protected","none","rescued"].includes(kind)?null:kind.toLowerCase().includes("overlap")?a.id:b.id;
 command(s,witch.token,"witch",{rescue:["rescue","rescueOverlap","rescued"].includes(kind),poison},T);
 skip();return {s,a,b,witch};
}
const all=s=>[s.hostToken,...s.players.map(p=>p.token)];
test("V16 cause-specific routing: 8–10 seats, unique poison death only, overlap excluded even on rescue/protection",()=>{
 for(let n=8;n<=10;n++)for(const [kind,expected] of Object.entries({poison:"dawn_witch",protect:"dawn_witch",rescue:"dawn_witch",wolf:"dawn_horror",mixed:"dawn_attack_wolf",overlap:"dawn_attack",protectOverlap:"dawn_attack",rescueOverlap:"dawn_attack",protected:"dawn_safe",rescued:"dawn_safe",none:"dawn_safe"})){
  const {s}=setup(n,kind);assert.equal(s.scene,expected,kind);if(expected==="dawn_witch")assert.equal(s.deadline,T+14000)
 }
 for(const [version,cinematic] of [[1,2],[2,1],[undefined,1]])assert.equal(setup(8,"poison",version,cinematic).s.scene,"dawn_attack");
});
test("Witch dawn has no pre-reveal scene event, fresh death marker, raw potion state or history; exact 10.85s, no duplicate",()=>{
 for(let n=8;n<=10;n++){
  const {s,b,witch}=setup(n,"poison");
  assert.equal(b.alive,false);assert.equal(s.deadline,T+SCENES.dawn_witch.duration*1000);
  for(const tok of all(s)){const v=view(s,tok);assert.equal(v.sceneData,null);assert.equal(v.history.length,0);assert.ok(v.players.every(p=>p.alive&&!("role" in p)));assert.ok(!("pendingWitchDawn" in v));assert.ok(!("hunt" in v)&&!("witchAction" in v));if(tok===b.token)assert.equal(v.own.alive,true);if(tok!==witch.token)assert.ok(!v.own?.potions)}
  assert.equal(tick(s,T+10849),false);assert.equal(tick(s,T+10850),true);assert.equal(tick(s,T+10851),false);
  for(const tok of all(s)){const v=view(s,tok);assert.deepEqual(v.sceneData,{round:1,type:"night",person:{id:b.id,name:b.name},people:[{id:b.id,name:b.name}]});assert.equal(v.history.length,1);assert.equal(v.players.find(p=>p.id===b.id).alive,false);assert.ok(v.players.every(p=>!("role" in p)))}
  assert.equal(tick(s,T+14000),true);assert.equal(s.history.length,1);
 }
});
test("Witch clock freezes on pause, resumes across extension, explicit skip safely publishes once",()=>{
 const {s,b}=setup(8,"poison");
 const host=(op,now)=>command(s,s.hostToken,op,{},now);
 host("pause",T+3500);assert.deepEqual(s.witchFilmClock,{startedAt:null,elapsedMs:3500});assert.equal(tick(s,T+20000),false);assert.ok(view(s,b.token).own.alive);
 host("resume",T+21000);host("extend",T+22000);assert.equal(s.deadline,T+61500);
 assert.equal(tick(s,T+28349),false);assert.equal(tick(s,T+28350),true);assert.equal(view(s,b.token).own.alive,false);
 host("skip",T+29000);assert.equal(s.history.length,1);assert.equal(view(s,s.hostToken).witchFilmClock,undefined);
 const early=setup(8,"poison").s;command(early,early.hostToken,"skip",{},T+10);assert.equal(early.history.length,1);assert.equal(early.pendingWitchDawn,null);
});
test("protocol legacy cached client gets neutral projection; opt-in create, reconnect after reveal",async()=>{
 const {s,b}=setup(8,"poison");const now=Date.now();s.created=now;s.deadline=now+100000;s.witchFilmClock={startedAt:now,elapsedMs:0};
 let rec={state:structuredClone(s),version:0};
 const store={load:async()=>structuredClone(rec),save:async(c,v,state)=>{if(v!==rec.version)return false;rec={state:structuredClone(state),version:v+1};return true},create:async(c,state)=>{rec={state:structuredClone(state),version:0};return true}};
 const req=(t,v,op="poll")=>handle({op,code:s.code,token:t,name:"ignored",rulesVersion:2,cinematicVersion:2,verdictVersion:2,...(v?{dawnWitchVersion:v}:{})},store);
 for(const tok of all(s)){const a=await req(tok);const b=await req(tok,2);assert.equal(a.view.scene,"dawn_attack");assert.equal(b.view.scene,"dawn_witch");assert.equal(a.view.sceneData,null);assert.equal(a.view.witchFilmClock,undefined);assert.equal(b.view.sceneData,null)}
 rec.state.witchFilmClock.elapsedMs=11000;
 const late=await req(b.token,2,"join");assert.equal(late.view.own.alive,false);assert.equal(late.view.sceneData.person.id,b.id);
 const old=await req(b.token);assert.equal(old.view.scene,"dawn_attack");assert.equal(old.view.own.alive,false);
 await handle({op:"create",rulesVersion:2,cinematicVersion:2},store);assert.equal(rec.state.dawnWitchVersion,1);
 await handle({op:"create",rulesVersion:2,cinematicVersion:2,dawnWitchVersion:2},store);assert.equal(rec.state.dawnWitchVersion,2);
});
