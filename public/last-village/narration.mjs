// Shared-screen narrator only. All cue keys derive from public phase/scene state.
// No media is instantiated on a player controller. An ended cue is never replayed
// by polling, votes, pause/resume, or same-phase redraws.
const CUES={
 lobby:["1_travelers.mp3",5.825],intro:["02_intro.mp3",7.654],
 roles:["03_fate.mp3",6.557],nightfall:["04_nightfall.mp3",6.139],
 night:["05_nightaction.mp3",6.452],night_witch:["06_nightCont.mp3",5.355],
 dawn_attack:["07_terriblenews.mp3",6.635],dawn_safe:["08_survive.mp3",4.388],
 discussion:["09_council.mp3",5.590],vote:["10_cast.mp3",5.277],
 runoff:["11_runoff.mp3",5.668],trial_result:["12_banishment.mp3",5.433],
 trial_none_result:["13_nobanish.mp3",4.702],village_win:["14_village.mp3",6.295],
 wolves_win:["15_wolfvic.mp3",6.217],finished:["16_finalrole.mp3",4.075]
};
export function narrationCue(view){
 if(!view)return null;
 let key=view.phase==="cinematic"?view.scene:view.phase;
 // Narrating the verdict film would disclose its result before the ledger.
 if(["trial_film","trial_none_film"].includes(key))return null;
 if(key==="trial")key="trial_result";
 if(key==="trial_none")key="trial_none_result";
 if(["dawn_horror","dawn_attack_wolf"].includes(key))key="dawn_attack";
 const a=CUES[key];return a?{key,file:a[0],duration:a[1]}:null;
}
export function createNarrator({makeAudio,mediaURL,initialEnabled=true,now=()=>Date.now(),onStatus=()=>{}}){
 let enabled=initialEnabled,audio=null,key=null,cue=null,v=null,skip=false,started=false,ended=false,blocked=false,failed=false,pending=false,epoch=0;
 function status(){return {enabled,blocked,failed,active:!!audio&&!audio.paused&&!ended,cue:cue?.key||null}}
 function emit(){onStatus(status())}
 function stop(remove=false){epoch++;pending=false;if(audio){audio.pause();audio.removeAttribute("src");audio.load();if(remove){audio.remove();audio=null}}}
 function ensureAudio(){if(audio)return audio;audio=makeAudio();audio.preload="auto";audio.volume=0.95;audio.loop=false;
   audio.addEventListener("ended",()=>{ended=true;emit()});
   audio.addEventListener("error",()=>{if(!audio?.getAttribute("src"))return;failed=true;pending=false;emit()});
   return audio;
 }
 function enoughTime(){
   if(!cue||!v)return false;
   if(v.deadline==null&&v.paused==null)return true;
   const seconds=(v.paused!=null?v.paused:v.deadline-now())/1000;
   return seconds>=cue.duration/1.15+.1;
 }
 function attempt(retry=false){
   if(!enabled||!cue||skip||ended||failed||pending||v?.paused!=null||blocked&&!retry)return;
   if(!started&&!enoughTime()){skip=true;emit();return}
   const a=ensureAudio();
   if(!a.getAttribute("src")){
     a.src=mediaURL(cue.file);
     // At the very shortest user-configured night window, use a small pitch-
     // preserving speed adjustment rather than truncating any spoken words.
     const remaining=v?.deadline==null?Infinity:(v.deadline-now())/1000;
     a.playbackRate=Math.max(1,Math.min(1.15,cue.duration/Math.max(.1,remaining-.1)));
     a.preservesPitch=true;
   }
   a.muted=!enabled;const e=epoch;pending=true;blocked=false;emit();
   let result;try{result=a.play()}catch(err){result=Promise.reject(err)}
   Promise.resolve(result).then(()=>{if(e!==epoch)return;started=true;pending=false;if(v?.paused!=null)a.pause();emit()})
   .catch(err=>{if(e!==epoch)return;pending=false;if(v?.paused!=null){emit();return}if(err?.name==="NotAllowedError"){blocked=true}else if(err?.name!=="AbortError"){failed=true}else{skip=true}emit()});
 }
 function sync(view,roomKey,{skipCurrent=false}={}){
   if(!view||!roomKey){if(key!==null){stop(true);key=null;cue=null;v=null;skip=started=ended=blocked=failed=false;emit()}return}
   const next=roomKey+":"+String(view.phaseId);v=view;
   if(next!==key){stop();key=next;cue=narrationCue(view);skip=skipCurrent;started=ended=blocked=failed=false;emit();if(cue)attempt();return}
   if(v.paused!=null){if(audio&&!audio.paused)audio.pause();return}
   if(!cue||skip||ended||failed||blocked||pending||!enabled)return;
   if(!started||audio?.paused)attempt()
 }
 function toggle(){
   if(enabled&&blocked){attempt(true);emit();return enabled}
   enabled=!enabled;if(audio)audio.muted=!enabled;
   if(enabled){if(audio&&!audio.paused){emit();return enabled}attempt(true)}
   emit();return enabled;
 }
 return {sync,toggle,status};
}
