import test from "node:test";
import assert from "node:assert/strict";
import {narrationCue,createNarrator} from "../web/narration.mjs";
class FakeAudio{
 constructor(){this.paused=true;this.src="";this.count=0;this.currentTime=0;this.events={};this.muted=false}
 getAttribute(k){return this[k]||null}
 removeAttribute(k){this[k]=""}
 load(){}
 remove(){this.removed=true}
 addEventListener(k,f){this.events[k]=f}
 pause(){this.paused=true}
 play(){this.count++;if(this.deny){const e=Error("autoplay");e.name="NotAllowedError";return Promise.reject(e)}this.paused=false;return Promise.resolve()}
 complete(){this.paused=true;this.events.ended()}
}
const settle=async()=>{await Promise.resolve();await Promise.resolve()};
const state=(phaseId,phase,scene=null,paused=null,deadline=20000)=>({phaseId,phase,scene,paused,deadline});
test("all sixteen public cue mappings; no narration during sealed verdict film",()=>{
 const checks=[["lobby",null,"1_travelers"],["cinematic","intro","02_intro"],["roles",null,"03_fate"],["cinematic","nightfall","04_nightfall"],["night",null,"05_nightaction"],["night_witch",null,"06_nightCont"],["cinematic","dawn_horror","07_terriblenews"],["cinematic","dawn_safe","08_survive"],["discussion",null,"09_council"],["vote",null,"10_cast"],["runoff",null,"11_runoff"],["cinematic","trial_result","12_banishment"],["cinematic","trial_none_result","13_nobanish"],["cinematic","village_win","14_village"],["cinematic","wolves_win","15_wolfvic"],["finished",null,"16_finalrole"]];
 for(const [phase,scene,f] of checks)assert.equal(narrationCue({phase,scene}).file,f+".mp3");
 assert.equal(narrationCue({phase:"cinematic",scene:"dawn_witch"}),null);assert.equal(narrationCue({phase:"cinematic",scene:"trial_film"}),null);assert.equal(narrationCue({phase:"cinematic",scene:"trial_none_film"}),null);
 assert.equal(narrationCue({phase:"cinematic",scene:"trial"}).file,"12_banishment.mp3");
});
test("no host state no audio; phase plays once; poll, pause/resume, skip and leave",async()=>{
 let a,n=0;const player=createNarrator({makeAudio:()=>{n++;a=new FakeAudio;return a},mediaURL:f=>"/"+f,now:()=>0});
 player.sync(null,null);assert.equal(n,0);
 const v=state(1,"lobby",null,null,null);player.sync(v,"room");await settle();assert.equal(a.count,1);
 player.sync({...v},"room");player.sync(v,"room");assert.equal(a.count,1);
 const p=state(1,"lobby",null,12000,null);player.sync(p,"room");assert.equal(a.paused,true);
 player.sync(v,"room");await settle();assert.equal(a.count,2);
 a.complete();player.sync(v,"room");assert.equal(a.count,2);
 player.sync(state(2,"cinematic","intro"),"room");await settle();assert.equal(a.count,3);assert.equal(a.src,"/02_intro.mp3");
 player.sync(state(3,"cinematic","trial_film"),"room");assert.equal(a.src,"");assert.equal(a.paused,true);
 player.sync(state(4,"cinematic","trial_result"),"room");await settle();assert.equal(a.src,"/12_banishment.mp3");
 player.sync(null,null);assert.equal(a.removed,true);
});
test("host reconnect skips phase, then next phase narrated; mute and unmute do not replay",async()=>{
 let a,n=0;const player=createNarrator({makeAudio:()=>{n++;a=new FakeAudio;return a},mediaURL:f=>"/"+f,now:()=>0});
 player.sync(state(8,"night"),"room",{skipCurrent:true});player.sync(state(8,"night"),"room");assert.equal(n,0);
 player.sync(state(9,"night_witch"),"room");await settle();assert.equal(a.src,"/06_nightCont.mp3");assert.equal(a.count,1);
 player.toggle();assert.equal(a.muted,true);player.toggle();assert.equal(a.muted,false);assert.equal(a.count,1);
});
test("autoplay denial prompts explicit retry; no repeated automatic attempts",async()=>{
 let a;const player=createNarrator({makeAudio:()=>{a=new FakeAudio;a.deny=true;return a},mediaURL:f=>"/"+f,now:()=>0});
 player.sync(state(1,"discussion"),"room");await settle();assert.equal(player.status().blocked,true);
 player.sync(state(1,"discussion"),"room");assert.equal(a.count,1);
 a.deny=false;player.toggle();await settle();assert.equal(a.count,2);assert.equal(player.status().blocked,false);
});
test("short window uses modest pitch-preserving speed rather than cutting words; late phases skip",async()=>{
 let a;const player=createNarrator({makeAudio:()=>{a=new FakeAudio;return a},mediaURL:f=>"/"+f,now:()=>0});
 player.sync(state(1,"night_witch",null,null,5000),"room");await settle();assert.ok(a.playbackRate>1&&a.playbackRate<=1.15);assert.equal(a.preservesPitch,true);
 player.sync(state(2,"nightfall",null,null,2000),"room");assert.equal(a.src,"");
});
